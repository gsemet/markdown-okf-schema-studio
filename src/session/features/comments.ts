/**
 * The comments controller: the review comment threads of the shown document, those its text holds
 * (`documentComments.ts`) and those still in `<name>.comments.json` next to it, which is only read.
 * It posts both to the page, writes what the reader creates, answers, resolves and deletes into the
 * document (a thread of the file moves there on its first reply or state change), keeps the lines of
 * the file's threads on their text while the document is edited, and moves the file with a renamed
 * document.
 */

import * as path from "../../core/path/hostPath";

import { reanchorThreads, shiftThreadLines, toLineChanges } from "../../core/comments/anchoring";
import { resolveAuthor } from "../../core/comments/author";
import {
  addReply,
  deleteThread,
  MAX_SIDECAR_BYTES,
  MAX_THREADS,
  normalizeBody,
  parseSidecar,
  setResolved,
  sidecarNameFor,
  type CommentThread,
} from "../../core/comments/commentModel";
import { createCommentStore, hashText, newId } from "../../core/comments/commentStore";
import { COMMENTS_OFF, type ThreadComment } from "../../core/comments/inFileFormat";
import { planJsonMove } from "../../core/comments/inFileMove";
import { onlyPassage, planNewThread } from "../../core/comments/inFilePlacement";
import { readThreadSource } from "../../core/comments/inFileSource";
import type { ThreadActionKind } from "../../core/comments/threadOnlyChange";
import { editableThread, planDelete, planReply, planResolve, type DocumentThread } from "../../core/comments/inFileThreads";
import { COMMENTS_CONFIGURATION_SECTION, readCommentsConfiguration } from "../../core/configuration/commentsConfiguration";
import type { DocumentChange } from "../../host-api/documentStore";
import type { PostedCommentThread } from "../../core/protocol/hostToPage";
import type { Revision } from "../../core/protocol/revision";
import { isFileNotFound } from "../../host-api/fileSystem";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import type { MystRenderContext } from "../../core/render/mystRenderer";
import type { RenderStage } from "../../core/render/renderPipeline";
import type { PageMessageRouter } from "../pageMessages";
import type { RenamedFile } from "../hostEvents";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession, SessionProbe } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import { fireAndForget } from "../../host-api/logger";
import {
  commentDocument,
  DOCUMENT_CHANGED,
  editDocument,
  postedDocumentThreads,
  placedTargetBlock,
  planCodeRetarget,
  UNSAVED_DOCUMENT,
  type CommentOutcome,
  type PlannedComment,
} from "./documentComments";
import { placementContextOf } from "./placementContext";
import { planTextRetarget } from "./textComments";
import { planImageRetarget, planImageThread, type ShownAddresses } from "./imageComments";

/** A thread of the comments file as the page gets it. */
type FileThread = CommentThread & { orphaned: boolean };

/** Comment threads of one page (owned by the comments controller). */
export interface CommentsState {
  /** Debounce timer of the threads (T42). */
  timer?: ReturnType<typeof setTimeout>;
  /** Watch on the sidecar file `<name>.comments.json` of the shown document, and its path. */
  watch?: { path: string; watcher: { dispose(): void }; subscriptions: Array<{ dispose(): void }> };
  /** The page may show threads (some were posted and not cleared since the page loaded). */
  shown: boolean;
  /** JSON of the threads last posted to the loaded page; reset when the page reports ready. */
  posted?: string;
  /** Sidecar text already reported as invalid, so the warning appears once per content. */
  warned?: string;
  /** The threads of the comments file last read, kept for a read that fails. */
  json?: { sidecar: string; threads: FileThread[] };
  /** Counts reads of the sidecar; a read overtaken by a newer one posts nothing. */
  seq: number;
  /**
   * T45: the threads as the page shows them. Built from the sidecar text with hash `diskHash`: the
   * anchors are checked against the document text (re-anchoring) and then follow the edits in memory
   * (`shiftThreadLines`). Never written. Dropped when the sidecar changes or the document reloads.
   */
  view?: { diskHash: string; threads: CommentThread[]; orphaned: Set<string>; revision?: Revision;
    /** An undo or a redo happened: the next post checks every thread again, from the lines followed. */
    recheck?: boolean };
  /** Hash of the sidecar text our own last comment write produced: the view's lines are valid for it. */
  hintHash?: string;
}

/** A fresh {@link CommentsState}. */
export function createCommentsState(): CommentsState {
  return { shown: false, seq: 0 };
}

const COMMENTS_DEBOUNCE_MS = 150;
/** How many of the last waits for the Git user name the probe keeps. */
const AUTHOR_WAIT_SAMPLES = 50;
/** The sidecar exists (or may) but could not be read; not the same as "there is none". */
const UNREADABLE: unique symbol = Symbol("unreadable sidecar");

type CommentKind = "create" | "reply" | "resolve" | "delete" | "retarget";

const GONE = "the thread no longer exists";

function sidecarOf(documentPath: string): string {
  return path.join(path.dirname(documentPath), sidecarNameFor(path.basename(documentPath)));
}

/** Reads the Git user name and notes on the probe how long the write waited for it (perf-547). */
async function timedGitName(probe: SessionProbe, read: () => Promise<string | undefined>): Promise<string | undefined> {
  const started = performance.now();
  try {
    return await read();
  } finally {
    const waits = (probe.authorWaitsMs ??= []);
    waits.push(performance.now() - started);
    if (waits.length > AUTHOR_WAIT_SAMPLES) waits.shift();
  }
}

/** Review comment threads of the previews. */
export class CommentsController {
  /** The per-file queue of every comment write (read latest, apply, serialize, write). */
  private readonly store = createCommentStore({
    read: (file) => this.readSidecarText(file),
    write: async (file, text) => {
      await this.manager.host.files.writeFile(file, new TextEncoder().encode(text));
    },
    isSymbolicLink: (file) => this.manager.host.files.isSymbolicLink(file),
    rename: (from, to) => this.manager.host.files.rename(from, to, { overwrite: true }),
    remove: (file) => this.manager.host.files.delete(file),
  });

  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handlers of the page's comment messages. */
  public register(router: PageMessageRouter): void {
    router.on("previewCommentCreate", (message, preview) => this.handleCreate(preview, message));
    router.on("previewCommentReply", (message, preview) => this.handleReply(preview, message));
    router.on("previewCommentResolve", (message, preview) => this.handleResolve(preview, message));
    router.on("previewCommentDelete", (message, preview) => this.handleDelete(preview, message));
    router.on("previewCommentRetarget", (message, preview) => this.handleRetarget(preview, message));
  }

  /** True when an editor holds the file `filePath` with unsaved changes. */
  private dirtyInEditor(filePath: string): boolean {
    const { documents } = this.manager.host;
    const open = documents.get(documents.idOf(filePath));
    return open?.path !== undefined && open.isDirty;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-004
  /**
   * Reads the sidecar of a document; undefined when there is none. A read that fails for any other
   * reason (busy, denied, interrupted) is {@link UNREADABLE}: the file may well exist, so it must not
   * be taken for "no comments".
   */
  private async readSidecar(sidecar: string): Promise<string | typeof UNREADABLE | undefined> {
    const { files } = this.manager.host;
    try {
      const stat = await files.stat(sidecar);
      if (stat.size > MAX_SIDECAR_BYTES) {
        // Not read: the parser reports the size problem from a stub of the right length.
        return " ".repeat(MAX_SIDECAR_BYTES + 1);
      }
      return new TextDecoder().decode(await files.readFile(sidecar));
    } catch (error) {
      return isFileNotFound(error) ? undefined : UNREADABLE;
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
  /**
   * Tells the page the review comment threads of the shown document: those of its text, then those of
   * `<name>.comments.json` whose ID the document does not use. With none nothing is posted, unless
   * threads shown earlier must go; with `preview.showComments` off none is ever posted. Stale ids are
   * dropped by the page.
   */
  private async post(preview: PreviewSession): Promise<void> {
    const stage = preview.stage;
    if (preview.disposed || !stage || !preview.documentUri.startsWith("file:")) return;
    const state = preview.comments;
    const sequence = ++state.seq;
    const current = (): boolean => !preview.disposed && preview.stage === stage && sequence === state.seq;
    if (!preview.configuration.showComments) {
      this.unwatchSidecar(state);
      state.view = undefined;
      state.json = undefined;
      this.tell(preview, stage, []);
      return;
    }
    const threads = await this.collect(preview, stage, current);
    if (threads) this.tell(preview, stage, threads);
  }

  /**
   * The threads the page shows for the text `shown` of the stage (the stage's own text by default);
   * undefined when there is nothing to tell now: the text read is not the shown one (its render posts
   * them), a newer read overtook this one, or the file could not be read and no thread is known.
   */
  private async collect(
    preview: PreviewSession,
    stage: RenderStage,
    current: () => boolean,
    shown: string = stage.sourceText,
    /** `shown` is the text of the document itself (a thread-only update): it is not read again. */
    isDocumentText = false,
  ): Promise<PostedCommentThread[] | undefined> {
    const state = preview.comments;
    const documentPath = stage.activeDocumentPath;
    const sidecar = sidecarOf(documentPath);
    this.watchSidecar(preview, sidecar);
    const text = await this.readSidecar(sidecar);
    if (!current()) return undefined;
    const last = state.json?.sidecar === sidecar ? state.json.threads : undefined;
    const file = text === UNREADABLE ? last : await this.fileThreads(preview, sidecar, text, current);
    if (!current()) return undefined;
    const documentText = isDocumentText ? shown : await this.currentDocumentText(documentPath);
    // Threads of a text the page does not show yet wait: the render of that text posts them. A failed
    // render shows no newer text, so its threads are told on the page that stays.
    if (documentText !== undefined && typeof shown === "string" && documentText !== shown
      && preview.status !== "stale") return undefined;
    const own = documentText === undefined ? [] : await postedDocumentThreads(documentText);
    if (!current()) return undefined;
    // A failed read says nothing about the threads of the file: with nothing else to tell, the page
    // keeps what it shows (an open popover included) until a read succeeds.
    // Without such a read, a view that moved while it was read has scheduled a newer post.
    if (file === undefined && (text !== UNREADABLE || own.length === 0)) return undefined;
    const ids = new Set(own.map((thread) => thread.id));
    return [
      ...own,
      ...(file ?? []).filter((thread) => !ids.has(thread.id)).map((thread) => ({ ...thread, source: "json" as const })),
    ];
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /**
   * The threads a page that shows `stage` with the text `shown` gets (a thread-only update carries
   * them); undefined when they cannot be told now. `stillCurrent` ends a read that a change overtook.
   */
  public threadsFor(preview: PreviewSession, stage: RenderStage, shown: string, stillCurrent: () => boolean): Promise<PostedCommentThread[] | undefined> {
    return this.collect(preview, stage, () => !preview.disposed && stillCurrent(), shown, true);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /** The page was told `threads` with an update: the next post of the same threads tells nothing. */
  public noteTold(preview: PreviewSession, threads: PostedCommentThread[]): void {
    const state = preview.comments;
    state.posted = JSON.stringify(threads);
    state.shown = threads.length > 0;
    preview.probe.commentPosts += 1;
    preview.probe.lastComments = threads;
  }

  private tell(preview: PreviewSession, stage: RenderStage, threads: PostedCommentThread[]): void {
    const state = preview.comments;
    if (threads.length === 0 && !state.shown) return;
    // The same threads again (every render asks): nothing to tell the page.
    const serialized = JSON.stringify(threads);
    if (state.posted === serialized) return;
    state.posted = serialized;
    state.shown = threads.length > 0;
    preview.probe.commentPosts += 1;
    preview.probe.lastComments = threads;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewComments",
      threads,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-022
  /** The threads of the comments file with the sidecar text `text` (none when there is no file). */
  private async fileThreads(
    preview: PreviewSession,
    sidecar: string,
    text: string | undefined,
    current: () => boolean,
  ): Promise<FileThread[] | undefined> {
    const state = preview.comments;
    const documentPath = preview.stage!.activeDocumentPath;
    const hash = text === undefined ? undefined : hashText(text);
    const recheckAll = state.view?.recheck === true;
    let stored: CommentThread[] = [];
    if (text !== undefined) {
      const parsed = parseSidecar(text);
      stored = parsed.threads;
      if (parsed.errors.length > 0 && state.warned !== text) {
        state.warned = text;
        this.warn(`The review comments file ${path.basename(sidecar)} is not valid and is ignored: ${parsed.errors[0]}.`);
      }
    }
    // T45: the page gets the live anchors. Same sidecar text as the last time: the in-memory view that
    // followed the edits. New or changed text: check every anchor against the document (re-anchoring).
    let live = stored;
    let orphaned = new Set<string>();
    if (stored.length === 0 || hash === undefined) {
      state.view = undefined;
    } else if (state.view?.diskHash === hash) {
      const view = state.view;
      live = view.threads;
      orphaned = view.orphaned;
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-039
      // An orphan whose quote returned (an undo, a paste, a retyped word) is placed again. Only while
      // one exists and only when the text changed since the view was built: anchored threads keep
      // following the edits without any check. After an undo or a redo every thread is checked again,
      // starting from the lines followed in memory.
      const revision = this.openRevision(documentPath);
      if (recheckAll || (orphaned.size > 0 && revision !== view.revision)) {
        const documentText = await this.currentDocumentText(documentPath);
        // The view changed while the text was read (an edit shifted it): that edit scheduled a new post.
        if (!current() || state.view !== view) return undefined;
        if (documentText !== undefined) {
          const outcome = reanchorThreads(documentText, recheckAll ? live : live.filter((thread) => orphaned.has(thread.id)));
          const found = new Map(outcome.threads.map((thread) => [thread.id, thread]));
          live = live.map((thread) => found.get(thread.id) ?? thread);
          orphaned = recheckAll ? outcome.orphaned
            : new Set(live.map((thread) => thread.id).filter((id) => outcome.orphaned.has(id)));
          state.view = { diskHash: view.diskHash, threads: live, orphaned, revision };
        }
      }
    } else {
      // Taken before the text is read: an edit during the read leaves the view older than the buffer.
      const revision = this.openRevision(documentPath);
      const documentText = await this.currentDocumentText(documentPath);
      if (!current()) return undefined;
      if (documentText !== undefined) {
        // After one of our own writes of the file the lines followed in memory are the better start;
        // after any other change of the file the stored lines are.
        const known = state.hintHash === hash ? state.view?.threads : undefined;
        const hints = new Map((known ?? []).map((thread) => [thread.id, thread.anchor]));
        const start = stored.map((thread) => {
          const hint = hints.get(thread.id);
          return hint ? { ...thread, anchor: { ...thread.anchor, line: hint.line, endLine: hint.endLine } } : thread;
        });
        const outcome = reanchorThreads(documentText, start);
        live = outcome.threads;
        orphaned = outcome.orphaned;
      }
      state.view = { diskHash: hash, threads: live, orphaned, revision };
    }
    const threads = live.map((thread) => ({ ...thread, orphaned: orphaned.has(thread.id) }));
    state.json = { sidecar, threads };
    return threads;
  }

  /** The revision of the open buffer of the document; undefined when the host holds none. */
  private openRevision(documentPath: string): Revision | undefined {
    const { documents } = this.manager.host;
    const open = documents.get(documents.idOf(documentPath));
    return open?.path !== undefined ? open.revision : undefined;
  }

  /** The text of the document: the open buffer when there is one, else the file (bounded size). */
  private async currentDocumentText(documentPath: string): Promise<string | undefined> {
    const { documents, files } = this.manager.host;
    const open = documents.get(documents.idOf(documentPath));
    if (open?.path !== undefined) return open.getText();
    try {
      if ((await files.stat(documentPath)).size > 8 * 1024 * 1024) return undefined;
      return new TextDecoder().decode(await files.readFile(documentPath));
    } catch {
      return undefined;
    }
  }

  /**
   * A change of a shown document: its own threads are read again, and the lines of the threads of the
   * comments file follow the edits in memory (T45). Nothing is written while typing.
   */
  public shiftForEdits(event: DocumentChange): void {
    const documentIdentity = event.document.id;
    for (const preview of this.manager.sessions()) {
      if (preview.documentUri !== documentIdentity) continue;
      const view = preview.comments.view;
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-019
      // The dirty flag of a change event is the state before the change (VS Code reports the flip in a
      // later event without contents), so an undo back to the saved text still says "dirty". An undo or
      // a redo flagged dirty shifts the lines followed, then checks every thread again from them; one
      // flagged clean drops them like any clean change, and the stored lines are the start.
      if (view && event.document.isDirty) {
        // Contents of one event are all in the coordinates of the text before it, in any order.
        const changes = toLineChanges(event.changes.map((change) => ({
          range: { start: { line: change.startLine }, end: { line: change.endLine } },
          text: change.text,
        })));
        const shifted = { ...view, threads: shiftThreadLines(view.threads, changes) };
        // An undo or a redo: the lines followed are the start, every thread is checked again by the next post.
        preview.comments.view = event.reason === undefined ? shifted : { ...shifted, recheck: true };
      } else if (view) {
        // A clean document changed (a reload from disk, a revert, a clean-flagged undo): check again.
        preview.comments.view = undefined;
      }
      this.schedule(preview);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-023
  /**
   * T45: a renamed or moved document takes its comments file along and names itself in it. Nothing
   * is overwritten: when the new comments file exists, or the old one is not valid, belongs to another
   * document or has unsaved changes in an editor, it stays where it is and a warning says so.
   */
  public async moveSidecars(renames: readonly RenamedFile[]): Promise<void> {
    const { files, ui } = this.manager.host;
    for (const { oldPath, newPath, local } of renames) {
      if (!local) continue;
      const oldName = path.basename(oldPath);
      const newName = path.basename(newPath);
      if (oldName.endsWith(".comments.json")) continue;
      const oldSidecar = path.join(path.dirname(oldPath), sidecarNameFor(oldName));
      const newSidecar = path.join(path.dirname(newPath), sidecarNameFor(newName));
      if (oldSidecar === newSidecar) continue;
      try {
        if ((await files.stat(newPath)).kind === "directory") continue;
        const oldText = await this.readSidecarText(oldSidecar);
        if (oldText === undefined) continue;
        const parsed = parseSidecar(oldText);
        if (parsed.errors.length === 0 && parsed.document !== oldName) continue;
        const keep = (reason: string): void => {
          fireAndForget(this.manager.host.logger, ui.showWarning(
            `The review comments of ${oldName} stay in ${path.basename(oldSidecar)}: ${reason}`,
          ), "showWarning");
        };
        if (parsed.errors.length > 0) {
          keep("that file is not valid.");
          continue;
        }
        if (await this.readSidecarText(newSidecar) !== undefined) {
          keep(`${path.basename(newSidecar)} already exists.`);
          continue;
        }
        if (this.dirtyInEditor(oldSidecar)) {
          keep("it has unsaved changes in an editor.");
          continue;
        }
        await files.rename(oldSidecar, newSidecar, { overwrite: false });
        await this.store.update(newSidecar, newName, (threads) => threads, { renameDocument: true });
      } catch (error) {
        this.manager.host.logger.error("Failed to move the review comments with the renamed document.", error);
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
  /** Releases the three subscriptions, then the watcher, of the sidecar watch (if any). */
  private unwatchSidecar(state: CommentsState): void {
    const watch = state.watch;
    state.watch = undefined;
    if (!watch) return;
    watch.subscriptions.forEach((subscription) => subscription.dispose());
    watch.watcher.dispose();
  }

  /** Posts again when the sidecar is created, changed or deleted. */
  private watchSidecar(preview: PreviewSession, sidecar: string): void {
    const state = preview.comments;
    if (state.watch?.path === sidecar) return;
    this.unwatchSidecar(state);
    const watcher = this.manager.host.watcher.watch(path.dirname(sidecar), path.basename(sidecar));
    const refresh = (): void => this.schedule(preview, COMMENTS_DEBOUNCE_MS);
    const subscriptions = [watcher.onDidCreate(refresh), watcher.onDidChange(refresh), watcher.onDidDelete(refresh)];
    state.watch = { path: sidecar, watcher, subscriptions };
  }

  /** Posts the threads after `delay` (debounced). */
  public schedule(preview: PreviewSession, delay = COMMENTS_DEBOUNCE_MS): void {
    if (preview.disposed) return;
    const state = preview.comments;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      state.timer = undefined;
      fireAndForget(this.manager.host.logger, this.post(preview), "Showing the review comments");
    }, delay);
  }

  /** The text of a sidecar, undefined when there is none; any other failure is thrown. */
  private async readSidecarText(file: string): Promise<string | undefined> {
    const { files } = this.manager.host;
    try {
      await files.stat(file);
    } catch (error) {
      if (isFileNotFound(error)) return undefined;
      throw error;
    }
    return new TextDecoder().decode(await files.readFile(file));
  }

  private warn(message: string): void {
    fireAndForget(this.manager.host.logger, this.manager.host.ui.showWarning(message), "showWarning");
  }

  /** A refused action: the user is told, and the page keeps what was typed. */
  private refuse(reason: string): CommentOutcome {
    this.warn(`The comment was not saved: ${reason}`);
    return { ok: false, reason };
  }

  /** Applies one action to the document, as one undo step; the threads follow with the change. */
  private async changeDocument(
    preview: PreviewSession,
    plan: (source: string, revision: Revision) => Promise<PlannedComment>,
  ): Promise<CommentOutcome> {
    const outcome = await editDocument(this.manager.host.documents, preview,
      (document, source) => plan(source, document.revision), this.manager.threadChanges.hold);
    return outcome.ok ? outcome : this.refuse(outcome.reason);
  }

  /** The author of a new message of the document `documentId`. */
  private author(preview: PreviewSession, documentId: string): Promise<string> {
    const { host } = this.manager;
    return resolveAuthor({
      setting: readCommentsConfiguration(host.settings.section(COMMENTS_CONFIGURATION_SECTION, documentId)).authorName,
      gitName: () => timedGitName(preview.probe, () => host.vcs.userName(documentId)),
      osUserName: () => host.paths.userName(),
    });
  }

  /** A new message by the author of the preview's document, or the refusal of the action. */
  private async newComment(preview: PreviewSession, body: string): Promise<ThreadComment | string> {
    const document = commentDocument(preview);
    if (typeof document === "string") return document;
    const author = await this.author(preview, document.id);
    return { id: newId("c_"), author, createdAt: new Date().toISOString(), body };
  }

  /** True when the text of the shown document holds a thread block with this ID. */
  private async inDocument(preview: PreviewSession, threadId: string): Promise<boolean> {
    const stage = preview.stage;
    if (!stage) return false;
    const text = await this.currentDocumentText(stage.activeDocumentPath);
    return text !== undefined && (await readThreadSource(text)).threads.some((thread) => thread.id === threadId);
  }

  /** Changes the thread block (and markers) of the document thread `threadId`. */
  private changeThread(
    preview: PreviewSession,
    threadId: string,
    kind: ThreadActionKind,
    plan: (source: string, thread: DocumentThread) => ReturnType<typeof planReply>,
  ): Promise<CommentOutcome> {
    return this.changeDocument(preview, async (source) => {
      const thread = editableThread((await readThreadSource(source)).threads, threadId);
      if (thread === undefined) return { refused: `${GONE}.` };
      if ("refused" in thread) return thread;
      const edits = plan(source, thread);
      return "refused" in edits ? edits : { edits, change: { thread, kind } };
    });
  }

  /** The comments file of the preview's document, when it may be written, else the refusal. */
  private writableSidecar(preview: PreviewSession): { sidecar: string; name: string } | { refused: string } {
    const stage = preview.stage;
    if (preview.disposed || !stage || !preview.documentUri.startsWith("file:")) return { refused: UNSAVED_DOCUMENT };
    const sidecar = sidecarOf(stage.activeDocumentPath);
    if (this.dirtyInEditor(sidecar)) {
      return { refused: `${path.basename(sidecar)} has unsaved changes in an editor; save or close it first.` };
    }
    return { sidecar, name: path.basename(stage.activeDocumentPath) };
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
  /**
   * Removes the thread `threadId` from the comments file, through the per-file queue (read latest,
   * apply, serialize, write). The file stays, with an empty list, when its last thread goes. The
   * watcher event of our own write finds the same threads.
   */
  private async removeFromFile(preview: PreviewSession, threadId: string): Promise<CommentOutcome> {
    const file = this.writableSidecar(preview);
    if ("refused" in file) return { ok: false, reason: file.refused };
    const result = await this.store.update(file.sidecar, file.name, (threads) => deleteThread(threads, threadId) ?? GONE);
    if (!result.ok) return { ok: false, reason: `${result.reason}.` };
    preview.comments.hintHash = result.hash;
    await this.post(preview);
    return { ok: true };
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-049
  /**
   * The first reply or state change of a thread of the comments file: the thread, with that effect,
   * is written into the document, and only once that edit is applied it is removed from the file.
   */
  private async moveToDocument(
    preview: PreviewSession,
    threadId: string,
    change: (threads: CommentThread[]) => CommentThread[] | undefined,
  ): Promise<CommentOutcome> {
    const file = this.writableSidecar(preview);
    if ("refused" in file) return this.refuse(file.refused);
    if (await this.manager.host.files.isSymbolicLink(file.sidecar)) {
      return this.refuse("the comments file is a symbolic link and is left untouched.");
    }
    const text = await this.readSidecarText(file.sidecar);
    const parsed = text === undefined ? undefined : parseSidecar(text);
    if (parsed && parsed.errors.length > 0) {
      return this.refuse(`the comments file is not valid (${parsed.errors[0]}) and is left untouched.`);
    }
    const stored = parsed?.threads.find((thread) => thread.id === threadId);
    if (!stored) return this.refuse(`${GONE}.`);
    // The lines followed in memory are where the search for the quote starts.
    const hint = preview.comments.view?.threads.find((thread) => thread.id === threadId)?.anchor;
    const changed = change([hint ? { ...stored, anchor: { ...stored.anchor, line: hint.line, endLine: hint.endLine } } : stored]);
    if (!changed) return this.refuse("the thread has too many comments.");
    const moved = await this.changeDocument(preview, async (source) => planJsonMove(source, changed[0]!, await this.placementContext(preview)));
    if (!moved.ok) return moved;
    const removed = await this.removeFromFile(preview, threadId);
    if (!removed.ok) {
      this.warn(`The comment is now in the document, but its entry stays in ${path.basename(file.sidecar)}: ${removed.reason}`);
    }
    return { ok: true };
  }

  /** Tells the page how a create or a reply ended; the text stays in the page until ok is true. */
  private postResult(
    preview: PreviewSession,
    kind: CommentKind,
    threadId: string | undefined,
    outcome: CommentOutcome,
  ): void {
    const stage = preview.stage;
    if (!stage || preview.disposed) return;
    const result = {
      ok: outcome.ok,
      ...(outcome.ok ? (outcome.unchanged ? { unchanged: true as const } : {}) : { reason: outcome.reason }),
      kind,
      ...(threadId !== undefined ? { threadId } : {}),
    };
    preview.probe.lastCommentResult = result;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewCommentResult",
      ...result,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-016
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-050
  private async answer(
    preview: PreviewSession,
    kind: CommentKind,
    threadId: string | undefined,
    run: () => Promise<CommentOutcome>,
  ): Promise<void> {
    let outcome: CommentOutcome;
    try {
      // With the setting off neither the document nor the comments file is touched.
      outcome = preview.configuration.showComments ? await run() : this.refuse(COMMENTS_OFF);
    } catch (error) {
      outcome = this.refuse(error instanceof Error ? error.message : String(error));
    }
    this.postResult(preview, kind, threadId, outcome);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-013
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-051
  private handleCreate(preview: PreviewSession, message: PageMessageOf<"previewCommentCreate">): Promise<void> {
    const body = normalizeBody(message.body);
    return this.answer(preview, "create", undefined, async () => {
      if (body === undefined) return { ok: false, reason: "the comment is empty or too long." };
      const comment = await this.newComment(preview, body);
      if (typeof comment === "string") return this.refuse(comment);
      return this.changeDocument(preview, async (source, revision) => {
        const context = await this.placementContext(preview);
        if ((await readThreadSource(source)).threads.length >= MAX_THREADS) {
          return { refused: "the document holds too many threads." };
        }
        const { target } = message;
        const unplaced = { id: newId("t_"), resolved: false, comments: [comment] };
        if (target?.kind === "image") {
          return planImageThread(this.shownAddresses(preview), source, target, unplaced, message.revision !== revision, context);
        }
        const thread = { ...unplaced, target };
        let placed = await planNewThread(source, message.selection, thread, context);
        // A selection of an older render is only trusted where its exact text is still found at its
        // lines and nowhere else: it never moves to another passage.
        if (message.revision !== revision && !(placed.exact && onlyPassage(source, message.selection))) {
          return { refused: DOCUMENT_CHANGED };
        }
        // The text of a code target must be at its positions in that block of the document today.
        if (thread.target && "edits" in placed) {
          const block = await placedTargetBlock(source, placed.edits, thread.id, context);
          if (block === undefined) return { refused: DOCUMENT_CHANGED };
          if (block !== thread.target.block) {
            placed = await planNewThread(source, message.selection, { ...thread, target: { ...thread.target, block } }, context);
          }
        }
        return placed;
      });
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-017
  private handleReply(preview: PreviewSession, message: PageMessageOf<"previewCommentReply">): Promise<void> {
    const body = normalizeBody(message.body);
    const threadId = typeof message.threadId === "string" ? message.threadId : undefined;
    return this.answer(preview, "reply", threadId, async () => {
      if (threadId === undefined || body === undefined) return { ok: false, reason: "the reply is empty or too long." };
      const comment = await this.newComment(preview, body);
      if (typeof comment === "string") return this.refuse(comment);
      if (await this.inDocument(preview, threadId)) {
        return this.changeThread(preview, threadId, "reply", (source, thread) => planReply(source, thread, comment));
      }
      const { id: commentId, author, createdAt } = comment;
      return this.moveToDocument(preview, threadId, (threads) =>
        addReply(threads, threadId, { commentId, author, body, now: new Date(createdAt) }));
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-017
  private handleResolve(preview: PreviewSession, message: PageMessageOf<"previewCommentResolve">): Promise<void> {
    const threadId = typeof message.threadId === "string" ? message.threadId : undefined;
    const resolved = message.resolved === true;
    return this.answer(preview, "resolve", threadId, async () => {
      if (threadId === undefined) return { ok: false, reason: "the thread is unknown." };
      if (await this.inDocument(preview, threadId)) {
        return this.changeThread(preview, threadId, "resolve", (source, thread) => planResolve(source, thread, resolved));
      }
      return this.moveToDocument(preview, threadId, (threads) => setResolved(threads, threadId, resolved));
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-017
  private handleDelete(preview: PreviewSession, message: PageMessageOf<"previewCommentDelete">): Promise<void> {
    const threadId = typeof message.threadId === "string" ? message.threadId : undefined;
    return this.answer(preview, "delete", threadId, async () => {
      if (threadId === undefined) return { ok: false, reason: "the thread is unknown." };
      if (await this.inDocument(preview, threadId)) {
        return this.changeThread(preview, threadId, "delete", (source, thread) => planDelete(source, thread));
      }
      const removed = await this.removeFromFile(preview, threadId);
      return removed.ok ? removed : this.refuse(removed.reason);
    });
  }

  /** What the shown page was rendered with, for the placement check of a new comment. */
  private placementContext(preview: PreviewSession): Promise<MystRenderContext | undefined> {
    return Promise.resolve(placementContextOf(this.manager.host.files, preview));
  }

  /** What the preview knows about the addresses its page shows. */
  private shownAddresses(preview: PreviewSession): ShownAddresses {
    return {
      files: this.manager.host.files,
      documentPath: preview.stage!.activeDocumentPath,
      resources: preview.webview.resources ?? new Map<string, string>(),
    };
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-075
  /** Only a thread of the document takes a target; one of the comments file is not found there. */
  private handleRetarget(preview: PreviewSession, message: PageMessageOf<"previewCommentRetarget">): Promise<void> {
    const { threadId, target } = message;
    return this.answer(preview, "retarget", threadId, () => this.changeDocument(preview, async (source, revision) => {
      if (target.kind === "image") return planImageRetarget(this.shownAddresses(preview), source, threadId, target);
      if (target.kind === "text") {
        return planTextRetarget(source, threadId, target, message.revision !== revision, await this.placementContext(preview));
      }
      return planCodeRetarget(source, threadId, target);
    }));
  }

  /** Stops the timer and the sidecar watch of a preview. */
  public clear(preview: PreviewSession): void {
    const state = preview.comments;
    if (state.timer) clearTimeout(state.timer);
    state.timer = undefined;
    this.unwatchSidecar(state);
  }
}
