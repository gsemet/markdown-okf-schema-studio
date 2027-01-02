/**
 * The host events of the preview manager: file and dependency changes below a session's root,
 * conf.py events, the filename-stem watchers of workspace roots, and the document, editor,
 * settings, trust, folder and theme events the host forwards. Each turns into work on the sessions
 * concerned, through the manager's controllers. Host-neutral, like the manager: the VS Code
 * activation (`src/host-vscode/activation.ts`) forwards the events here.
 */

import * as path from "../core/path/hostPath";
import { isWithin } from "../core/path/isWithin";

import { FRONTMATTER_CONFIGURATION_SECTION } from "../core/configuration/frontmatterConfiguration";
import { PLANTUML_CONFIGURATION_SECTION } from "../core/configuration/plantUmlConfiguration";
import { PREVIEW_CONFIGURATION_SECTION, readPreviewConfiguration } from "../core/configuration/previewConfiguration";
import { planMarkerRepair } from "../core/comments/inFileRepair";
import { invalidateStemIndex } from "../core/frontmatter/fileLinks";
import { invalidateConfCache, locateConfFor } from "../core/myst/confLocator";
import { isOutsideChange, isTypingChange, touchesSelection } from "../core/preview/updatedRanges";
import type { BlockRangeChange } from "../core/state/blockRange";
import type { TextEdit } from "../core/edits/textEdit";
import { isUnchangedSave } from "../core/state/editLock";
import type { DocumentChange, HostDocument } from "../host-api/documentStore";
import type { Disposable } from "../host-api/events";
import type { SettingsChange } from "../host-api/settings";
import type { PairedEditor } from "../host-api/textEditors";
import type { FileWatcher } from "../host-api/watcher";
import type { WorkspaceFolderInfo } from "../host-api/workspaceInfo";
import type { PreviewManager } from "./previewManager";
import type { PreviewSession } from "./previewSession";
import { IGNORED_LINK_ROOT_CODE, readStudioConfiguration } from "./restrictedSettings";
import { isDocumentEligible } from "./sessionDocuments";
import { fireAndForget } from "../host-api/logger";

/** A file the host renamed or moved; `local` when both paths are files of the local file system. */
export interface RenamedFile {
  oldPath: string;
  newPath: string;
  local: boolean;
}

// Directories that churn constantly during builds; watching them would cost far more
// than the preview could ever gain from them.
const IGNORED_WATCH_SEGMENTS = new Set([
  ".git",
  ".venv",
  ".vscode-test",
  "_build",
  "dist",
  "htmlcov",
  "node_modules",
  "out",
  "output",
  "public",
  "tmp",
]);

/**
 * Whether a file event sits below a build or tool folder of the watched root. Only the segments
 * below the root count, so a root stored under such a folder still refreshes; a path outside the
 * root is read whole.
 */
function isIgnoredWatchPath(filePath: string, root: string): boolean {
  const relative = path.relative(root, filePath);
  const inside = relative !== "" && isWithin(root, filePath);
  return (inside ? relative : filePath).split(path.sep).some((segment) => IGNORED_WATCH_SEGMENTS.has(segment));
}

function sameFile(canonicalPath: (filePath: string) => string, a: string | undefined, b: string): boolean {
  return a !== undefined && canonicalPath(a) === canonicalPath(b);
}

interface StemRootWatcher {
  watcher: FileWatcher;
  subscriptions: Disposable[];
}

/** The host events of one {@link PreviewManager} (its `events`). */
export class HostEvents {
  /** One `.md` watcher per workspace root: it keeps the filename-stem index of links current. */
  /** The conf.py events run one after the other (see `onConfFileEvent`). */
  private confEvents: Promise<void> = Promise.resolve();

  private readonly stemRootWatchers = new Map<string, StemRootWatcher>();

  /** The canonical shown path of each session, with the path it was resolved from. */
  private readonly activePaths = new WeakMap<PreviewSession, { raw: string; canonical: string }>();

  public constructor(private readonly manager: PreviewManager) {}

  // ---------------------------------------------------------------------------------------------
  // Files and dependencies
  // ---------------------------------------------------------------------------------------------

  // @implements_req SwRS-MDOKFSTUDIO-WORK-011
  /** A file below the session's root changed: re-render when the page shows or depends on it. */
  public refreshReferencedPath(session: PreviewSession, filePath: string, canonical?: string): void {
    if (session.disposed || isIgnoredWatchPath(filePath, session.workspaceRoot)) {
      return;
    }
    // A file the finished renders may have read changed: a render of the same revision is stale.
    this.manager.sharedRenders.invalidate();
    const candidate = canonical ?? this.manager.canonicalPath(filePath);
    if (!this.concerns(session, filePath, candidate)) {
      return;
    }
    if (candidate === this.canonicalActivePath(session)) {
      session.probe.activePathChanges += 1;
      if (session.document
        && session.status !== "missing-source"
        && this.manager.sourceAvailable(session)
        && ["success", "recovery"].includes(
          (session.status === "pending" ? session.shownStatus : session.status) ?? "")
        && isUnchangedSave({
          isActiveDocument: true,
          documentVersion: session.document.revision,
          stageVersion: session.stage?.activeDocumentIdentity === session.documentUri
            ? session.stage.activeDocumentRevision
            : undefined,
        })) {
        // A save of the buffer that is already rendered changes nothing on screen (PERF-06).
        return;
      }
      if (this.manager.sourceAvailable(session) && session.document) {
        // The first page reads the buffer; a change of the buffer queues its own render.
        this.manager.rendering.renderUnlessFirstPageComes(session, () => {
          this.manager.edits.deferWhileEditing(session, "render", () => this.manager.rendering.refreshOpenDocument(session));
        });
      } else {
        this.manager.rendering.setMissingSource(session);
      }
      return;
    }
    if (session.document && this.manager.frontmatter.watchesLinkedTarget(session, candidate)) {
      // Per-target watchers arm asynchronously; the folder watch backs them up (debounced).
      this.manager.frontmatter.invalidateLinks(session);
      this.manager.frontmatter.scheduleLinkEnrichment(session, session.documentUri, session.document.revision);
    }
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
    if (session.plantUml.includeWatch.has(candidate)) {
      // The page draws its built-in PlantUML diagrams itself: tell it to read their files again.
      this.manager.edits.deferWhileEditing(session, "plantuml-includes", () => this.manager.plantUml.notifyIncludesChanged(session));
    }
    if (!session.queue.dependsOn(filePath) || !session.document || !this.manager.sourceAvailable(session)) {
      return;
    }
    this.manager.edits.deferWhileEditing(session, "render", () => this.manager.rendering.refreshOpenDocument(session, true));
  }

  /**
   * Whether a change of `canonical` can matter to the session: it is the shown file, a linked
   * target, a PlantUML include or a dependency of the last render. Answered from sets computed
   * once (no file system call), so a change of a file nothing depends on costs the session nothing.
   */
  private concerns(session: PreviewSession, filePath: string, canonical: string): boolean {
    return canonical === this.canonicalActivePath(session)
      || this.manager.frontmatter.watchesLinkedTarget(session, canonical)
      || session.plantUml.includeWatch.has(canonical)
      || session.queue.dependsOn(filePath, canonical);
  }

  /** The canonical path of the shown file, resolved again only when the path itself changes. */
  private canonicalActivePath(session: PreviewSession): string {
    const raw = this.manager.activePathOf(session);
    const cached = this.activePaths.get(session);
    if (cached?.raw === raw) {
      return cached.canonical;
    }
    const canonical = this.manager.canonicalPath(raw);
    this.activePaths.set(session, { raw, canonical });
    return canonical;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-014
  /** The missing source came back: render it again. */
  public recoverMissingSource(session: PreviewSession): void {
    if (!this.manager.sourceAvailable(session)) {
      return;
    }
    const document = session.document ?? this.manager.host.documents.get(session.documentUri);
    if (document) {
      session.document = document;
      fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, document), "refreshPreviewDocument");
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-MYST-028
  /**
   * A conf.py event refreshes only the previews whose governing conf.py is that file, before or
   * after the event (a created or deleted file can change which one governs). Other previews and
   * unrelated conf.py files are left alone; an open block edit defers the refresh.
   */
  public onConfFileEvent(filePath: string): Promise<void> {
    // One event at a time: the before / invalidate / after order of an event must not interleave with another's.
    const run = this.confEvents.then(() => this.refreshForConfFileEvent(filePath));
    this.confEvents = run.then(() => undefined, () => undefined);
    return run;
  }

  private async refreshForConfFileEvent(filePath: string): Promise<void> {
    const candidates = [...this.manager.sessions()].filter(
      (session) => session.document && !session.disposed && !isIgnoredWatchPath(filePath, session.workspaceRoot));
    if (candidates.length === 0) {
      return;
    }
    const files = this.manager.host.files;
    const locate = (session: PreviewSession): Promise<string | undefined> =>
      locateConfFor(files, this.manager.pathOf(session.document!), session.workspaceRoot);
    const before = new Map<PreviewSession, string | undefined>();
    for (const session of candidates) {
      before.set(session, await locate(session));
    }
    invalidateConfCache();
    this.manager.sharedRenders.invalidate();
    for (const session of candidates) {
      if (session.disposed) continue;
      if (sameFile(this.manager.canonicalPath, before.get(session), filePath)
        || sameFile(this.manager.canonicalPath, await locate(session), filePath)) {
        this.manager.edits.deferWhileEditing(session, "render", () => this.manager.rendering.refreshOpenDocument(session, true));
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-014
  /** Watches the Markdown files of a workspace root for the filename-stem index of links. */
  public watchStemRoot(root: string): void {
    const canonicalRoot = this.manager.canonicalPath(root);
    if (this.stemRootWatchers.has(canonicalRoot)) return;
    const watcher = this.manager.host.watcher.watch(canonicalRoot, "**/*.md");
    const invalidate = (): void => {
      invalidateStemIndex(canonicalRoot);
      // The links of every preview may resolve to another file now.
      this.manager.frontmatter.invalidateAllLinks();
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-058
      this.manager.links.dropKeptSearches();
    };
    const subscriptions = [
      // Only a file that appears or disappears changes a filename stem: saving one does not.
      watcher.onDidCreate(invalidate),
      watcher.onDidDelete(invalidate),
    ];
    this.stemRootWatchers.set(canonicalRoot, { watcher, subscriptions });
  }

  /** Whether {@link watchStemRoot} watches this root: a Markdown file that appears or disappears there is reported. */
  public watchesStemRoot(root: string): boolean {
    return this.stemRootWatchers.has(this.manager.canonicalPath(root));
  }

  /** Stops watching a workspace root (see {@link watchStemRoot}). */
  public unwatchStemRoot(root: string): void {
    const canonicalRoot = this.manager.canonicalPath(root);
    const entry = this.stemRootWatchers.get(canonicalRoot);
    if (!entry) return;
    for (const subscription of entry.subscriptions) {
      subscription.dispose();
    }
    entry.watcher.dispose();
    this.stemRootWatchers.delete(canonicalRoot);
  }

  /** Stops watching every workspace root. */
  public disposeStemRootWatchers(): void {
    for (const root of this.stemRootWatchers.keys()) {
      this.unwatchStemRoot(root);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Host events
  // ---------------------------------------------------------------------------------------------

  // @implements_req SwRS-MDOKFSTUDIO-WORK-010
  /** The text of a document changed (any document, any change: the store's own edits included). */
  public onDocumentChanged(event: DocumentChange): void {
    if (event.changes.length === 0) {
      return;
    }
    const outside = this.noteOutsideChange(event);
    this.clearLineMarkersOf(event);
    this.manager.scroll.shiftAnchorsForEdits(event);
    this.manager.comments.shiftForEdits(event);
    this.refreshPreview(event.document, event.changes.map((change) => ({
      rangeOffset: change.start,
      rangeLength: change.length,
      text: change.text,
    })), outside);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-040
  /**
   * An edit of the document the side preview marks removes the marker: from the text editor the page
   * is told to clear it; an edit the page itself applied already removed it there (the page clears
   * the marker when it posts an edit), so the host only forgets it.
   */
  private clearLineMarkersOf(event: DocumentChange): void {
    const pageEdit = this.manager.host.documents.isApplying(event.document.id);
    for (const session of this.manager.sessions()) {
      if (!session.followsActiveEditor || session.scroll.markedLine?.documentId !== event.document.id) continue;
      if (pageEdit) session.scroll.markedLine = undefined;
      else this.manager.scroll.clearLineMarker(session, event.document.id);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-017
  /**
   * Records a change made outside the preview (or an undo / redo) on the previews of its document.
   * The writer typing does not glow; every other change does (see `isTypingChange`). VS Code
   * reports the keystroke after the change it caused, so a change that touches a cursor with no
   * keystroke yet stays pending until the patch that shows it. Returns true only for a change that is
   * certainly outside: an undecided one may be the writer's first keystroke, so it does not count.
   */
  private noteOutsideChange(event: DocumentChange): boolean {
    const key = event.document.id;
    const reason = event.reason === "undo" ? 1 : event.reason === "redo" ? 2 : undefined;
    const editors = this.manager.host.editors;
    const spans = event.changes.map((change) => ({ startLine: change.startLine, endLine: change.endLine, text: change.text }));
    const selections = editors.selectionsOf?.(key) ?? [];
    const lastKeystroke = editors.lastKeystrokeAt?.();
    const now = Date.now();
    const typing = isTypingChange(spans, selections, lastKeystroke === undefined ? undefined : now - lastKeystroke);
    const undecided = reason === undefined && !typing && !this.manager.host.documents.isApplying(key)
      && touchesSelection(spans, selections);
    const outside = isOutsideChange(reason as 1 | 2, this.manager.host.documents.isApplying(key), typing);
    if (!outside) return false;
    for (const session of this.manager.sessions()) {
      if (session.documentUri !== key) continue;
      if (undecided) session.page.pendingOutsideChange = { version: event.document.revision, at: now };
      else session.page.outsideChangeVersion = event.document.revision;
    }
    return !undecided;
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-019
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-032
  private refreshPreview(document: HostDocument, changes?: readonly BlockRangeChange[], outside = false): void {
    // The path of a document no preview shows is resolved once for all the sessions, on demand.
    let foreign: { path: string; canonical: string } | undefined;
    for (const session of this.manager.sessions()) {
      if (document.id === session.documentUri) {
        if (session.edits.active?.applying) {
          continue;
        }
        // An outside change over the table of an open cell editor shows the buffer at once (TABLE-119).
        if (changes) this.manager.edits.releaseCellEditorOnOutsideChange(session, changes, outside);
        const edit = session.edits.active;
        if (edit) {
          if (changes && this.manager.sourceAvailable(session) && this.manager.edits.trackOutsideChange(session, edit, changes)) {
            // The block moved with the change, or the conflict was reported: the editor stays open
            // and the render waits for it (STAB-03, STAB-06).
            this.manager.frontmatter.refresh(session, document);
            this.manager.edits.deferWhileEditing(session, "render", () => this.manager.rendering.refreshOpenDocument(session));
            continue;
          }
          // @implements_req SwRS-MDOKFSTUDIO-EDIT-034
          // A final save met a change from outside: the text is not written, the writer gets it back.
          if (edit.finalRequested && this.manager.edits.keepTextOnOutsideChange(session, edit)) {
            this.manager.frontmatter.refresh(session, document);
            continue;
          }
          this.manager.edits.releaseActiveBlockEdit(session, true);
        }
        if (this.manager.threadChanges.tryApply(session, document)) {
          // A thread-only change of a comment action: the page takes it in place, nothing renders (CR 602).
          this.manager.frontmatter.refresh(session, document);
          continue;
        }
        if (this.manager.sourceAvailable(session)) {
          this.manager.frontmatter.refresh(session, document);
          fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, document), "refreshPreviewDocument");
        } else {
          this.manager.rendering.setMissingSource(session);
        }
      } else {
        foreign ??= { path: this.manager.pathOf(document), canonical: this.manager.canonicalPath(this.manager.pathOf(document)) };
        this.refreshReferencedPath(session, foreign.path, foreign.canonical);
      }
    }
  }

  /**
   * A document was saved. A linked target saved in the editor: the refresh its edits triggered read
   * the file before the save wrote it, and the file watchers can lag behind or miss the write. Only
   * the link enrichment is scheduled; a dependency (an include) is re-rendered by its watcher as before.
   */
  public onDocumentSaved(document: HostDocument): void {
    const saved = this.manager.canonicalPath(this.manager.pathOf(document));
    for (const session of this.manager.sessions()) {
      if (!session.disposed && session.document && document.id !== session.documentUri
        && this.manager.frontmatter.watchesLinkedTarget(session, saved)) {
        this.manager.frontmatter.invalidateLinks(session);
        this.manager.frontmatter.scheduleLinkEnrichment(session, session.documentUri, session.document.revision);
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-055
  /**
   * A Markdown document is about to be saved: the edits that move its old misplaced thread start
   * markers (see `planMarkerRepair`), which the host applies before it writes the file. None when the
   * source holds none, or with `preview.showComments` off (the save goes on unchanged, with no
   * message). No preview needs to be open, and the workspace trust is not asked, as for thread writes.
   */
  public async onDocumentWillSave(document: HostDocument): Promise<TextEdit[]> {
    const text = document.getText();
    if (!text.includes("COMMENT:")) return [];
    const { showComments } = readPreviewConfiguration(this.manager.host.settings.section(PREVIEW_CONFIGURATION_SECTION));
    if (!showComments) return [];
    try {
      return await planMarkerRepair(text);
    } catch (error) {
      // A repair that fails never blocks the save.
      this.manager.host.logger.error("The comment marker repair failed.", error);
      return [];
    }
  }

  /** A document was closed: its problems go unless a live preview still shows it. */
  public onDocumentClosed(documentId: string): void {
    this.manager.diagnostics.clear(documentId);
  }

  /** Files were renamed or moved: comments files follow, previews of a renamed source stop. */
  public onFilesRenamed(files: readonly RenamedFile[]): void {
    fireAndForget(this.manager.host.logger, this.manager.comments.moveSidecars(files), "moveSidecars");
    this.manager.sharedRenders.invalidate();
    // A renamed folder moves files that no watcher of files reports.
    this.manager.links.dropKeptSearches();
    for (const session of this.manager.sessions()) {
      const activePath = this.manager.activePathOf(session);
      for (const file of files) {
        if (this.manager.canonicalPath(file.oldPath) === this.manager.canonicalPath(activePath)) {
          this.manager.rendering.setMissingSource(session, "The active Markdown source was renamed or deleted.");
          continue;
        }
      }
      if (!session.document || !this.manager.sourceAvailable(session)) {
        continue;
      }
      const dependencyRenamed = files.some((file) =>
        session.queue.dependsOn(file.oldPath)
        || session.queue.dependsOn(file.newPath));
      if (dependencyRenamed) {
        fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, session.document), "refreshPreviewDocument");
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-023
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-001
  /**
   * Workspace folders were added or removed (the Agents window mounts the folder of the active
   * agent session this way): stem watchers follow, previews of a removed folder get restricted reads on
   * the same panel, and previews of a file in an added folder get full reads.
   */
  public onFoldersChanged(added: readonly WorkspaceFolderInfo[], removed: readonly WorkspaceFolderInfo[]): void {
    for (const folder of added) {
      this.watchStemRoot(folder.path);
    }
    for (const folder of removed) {
      this.unwatchStemRoot(folder.path);
    }
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-058
    this.manager.links.dropKeptSearches();
    if (removed.length > 0) {
      this.manager.demoteSessionsOf(new Set(removed.map((folder) => folder.id)));
    }
    if (added.length > 0) {
      this.manager.promoteRestrictedSessions();
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-001
  /** The user granted trust: open previews become writable and the incoming changes can be read. */
  public onTrustGranted(): void {
    this.manager.refreshTrust();
    for (const session of this.manager.sessions()) this.manager.incoming.schedule(session, 0);
  }

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-007
  // @implements_req SwRS-MDOKFSTUDIO-FM-002
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-017
  /** Settings changed: the previews read theirs again and update the page. */
  public onSettingsChanged(event: SettingsChange): void {
    const { host } = this.manager;
    this.manager.sharedRenders.invalidate();
    if (this.manager.sessions().size === 0
      || (!event.affects(PREVIEW_CONFIGURATION_SECTION)
        && !event.affects(PLANTUML_CONFIGURATION_SECTION)
        && !event.affects(FRONTMATTER_CONFIGURATION_SECTION))) {
      return;
    }
    for (const session of this.manager.sessions()) {
      const plantUmlConfigurationChanged = event.affects(PLANTUML_CONFIGURATION_SECTION);
      let hiddenCommentsChanged = false;
      if (event.affects(PREVIEW_CONFIGURATION_SECTION)) {
        // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
        const hidden = JSON.stringify(session.configuration.hiddenComments);
        session.configuration = readPreviewConfiguration(host.settings.section(PREVIEW_CONFIGURATION_SECTION));
        hiddenCommentsChanged = JSON.stringify(session.configuration.hiddenComments) !== hidden;
        // The switch needs no re-render: the open page follows it at once.
        this.manager.view.postShowComments(session);
        // Off posts no thread, on posts them again.
        this.manager.comments.schedule(session, 0);
        this.manager.incoming.schedule(session, 0);
      }
      if (plantUmlConfigurationChanged || event.affects(FRONTMATTER_CONFIGURATION_SECTION)) {
        // Every setting a repository must not set is read again, with the level it came from.
        const studio = readStudioConfiguration(host, session.documentUri);
        if (plantUmlConfigurationChanged) {
          session.plantUmlConfiguration = studio.plantUmlConfiguration;
          session.plantUmlEngineSettings = studio.plantUmlEngineSettings;
        }
        if (event.affects(FRONTMATTER_CONFIGURATION_SECTION)) {
          session.frontmatterConfiguration = studio.frontmatterConfiguration;
        }
        session.rootSources = studio.rootSources;
        // The roots found outside the workspace by the last render stay until the next render finds them again.
        session.settingsDiagnostics = [
          ...studio.diagnostics,
          ...session.settingsDiagnostics.filter((diagnostic) => diagnostic.code === IGNORED_LINK_ROOT_CODE),
        ];
      }
      // Re-run the whole pipeline so the table reflects state and settings.
      const document = host.editors.active()?.document ?? session.document;
      if (document && document.id === session.documentUri) {
        this.manager.frontmatter.refresh(session, document);
      }
      if (hiddenCommentsChanged) {
        this.renderWithNewHiddenComments(session);
      } else if (plantUmlConfigurationChanged && document && document.id === session.documentUri) {
        fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, document), "refreshPreviewDocument");
      } else {
        const lastGood = session.queue.getState().lastGood;
        // The last render predates a thread-only change the page took in place (the queue keeps the
        // html of the text before it): showing it again would take the change away.
        if (lastGood && (session.webview.outdated || session.page.renderPredatesThreadChange) && document && document.id === session.documentUri) {
          // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
          // Render the current text.
          fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, document), "refreshPreviewDocument");
        } else if (lastGood) {
          fireAndForget(this.manager.host.logger, this.manager.rendering.updatePreview(session, lastGood), "Showing the last render");
        }
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
  /**
   * The list of hidden comments changed. The render writes the chips, so the preview renders its own
   * document again (the active editor may be another file, `settings.json` for one). An open block
   * editor keeps its text: the render waits until it closes. A hidden preview renders when shown.
   */
  private renderWithNewHiddenComments(session: PreviewSession): void {
    this.manager.edits.deferWhileEditing(session, "hidden-comments-render", () => {
      if (session.disposed || !session.document) return;
      fireAndForget(this.manager.host.logger, this.manager.rendering.refreshPreviewDocument(session, session.document), "refreshPreviewDocument");
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-007
  /** The active editor changed: the side preview follows a Markdown document. */
  public onActiveEditorChanged(editor: PairedEditor | undefined): void {
    this.onActiveDocumentChanged(editor?.document);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-007
  /**
   * The document to follow changed: the real file of the active text diff, or the active editor's
   * document. The side preview switches to an eligible Markdown document (the same document is a no-op).
   */
  public onActiveDocumentChanged(document: HostDocument | undefined): void {
    const session = this.manager.latest((candidate) => candidate.followsActiveEditor);
    if (!session || !session.followsActiveEditor || !document) {
      return;
    }
    if (!isDocumentEligible(document)) {
      // Like the built-in Markdown preview: keep the last Markdown document while another kind of
      // editor is active.
      return;
    }
    this.manager.switchAfterFlush(session, document);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-038
  // @implements_req SwRS-MDOKFSTUDIO-WORK-039
  /**
   * A text editor jumped to a 1-based line of a Markdown document. Only the side preview that
   * follows the editor marks it; the line waits on the session for the page that shows that
   * document (the jump and the switch of document arrive in either order). With scroll sync on the
   * editor leads and the page scrolls only when the line is off screen; with it off the page scrolls
   * the line to the reading line.
   */
  public onEditorJumped(documentId: string, line: number): void {
    const session = this.manager.latest((candidate) => candidate.followsActiveEditor);
    if (!session || session.disposed) {
      return;
    }
    this.manager.scroll.requestJumpMarker(session, documentId, line);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-018
  /** The visible editors changed: each page learns whether its document has an editor beside it. */
  public onVisibleEditorsChanged(): void {
    for (const session of this.manager.sessions()) {
      this.manager.scroll.notifyPairing(session);
    }
  }

  /** An editor scrolled: its pages follow (see {@link ScrollSyncController.syncEditorToPreview}). */
  public onVisibleRangesChanged(editor: PairedEditor): void {
    this.manager.scroll.syncEditorToPreview(editor);
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-027
  /** The color theme changed: each page learns its kind. */
  public onThemeChanged(): void {
    for (const session of this.manager.sessions()) {
      this.manager.view.notifyTheme(session);
    }
  }
}
