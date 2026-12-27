/**
 * The texts typed in the comment editors of the page (the box of a new comment, the reply field of a
 * thread popover), kept until they are saved or discarded. The box and the popover are views of them.
 *
 * Every draft is in the saved state of the page, so it survives a render that replaces the page. A
 * freshly loaded page asks the host where the passage of each draft of its document is
 * (`previewCommentBoxLocate`) and how its last Save ended, then shows one editor at a time; a draft
 * that is hidden, folded by "Select again" or waiting behind another editor stays here.
 */

import type { CodeTarget } from "../../core/comments/codeTarget";
import type { DiagramTarget } from "../../core/comments/diagramTarget";
import type { ImageFrame, ImageTargetRequest } from "../../core/comments/imageTarget";
import type { CommentSelection } from "../../core/comments/inFileFormat";
import {
  COMMENT_PASSAGE_UNSURE_ALERT, COMMENT_THREAD_REMOVED_ALERT,
  type CommentBoxPlace, type CommentOutcomeFields,
} from "../../core/protocol/commentMessages";

/** The key of the drafts in the saved state of the page. */
export const DRAFTS_STATE_KEY = "commentDrafts";
const LOCATE_TIMEOUT_MS = 15000;
/** How long the threads of a freshly loaded page may follow the answer to a locate. */
const THREADS_GRACE_MS = 1000;
const MAX_REASON = 500;

export interface CommentDraft {
  boxId: string;
  documentId: string;
  kind: "comment" | "reply";
  text: string;
  /** The host knows the box and has to hear that it is closed. */
  hosted?: true;
  /** Was in conflict once: Cancel asks before it drops the text. */
  kept?: true;
  /** Folded by "Select again", waiting for the next box of its document, the lowest first. */
  folded?: number;
  /** Why it cannot be saved: the editor offers "Select again". */
  conflict?: string;
  /** A refusal that keeps Save. */
  error?: string;
  /** The body of the Save or Reply whose answer is waited for. */
  sent?: string;
  /** A new comment, as its box was opened. */
  quote?: string;
  selection?: CommentSelection;
  target?: CodeTarget | ImageTargetRequest | DiagramTarget;
  /** The frames on the picture now. */
  frames?: ImageFrame[];
  revision?: number;
  /** A reply: the host's ID of its thread and the lines the thread was on. */
  threadId?: string;
  line?: number;
  endLine?: number;
  /** The thread of the reply was not in a posted list. */
  absent?: true;
}

/** How the drafts of one kind are shown. */
export interface DraftView {
  isOpen(): boolean;
  /** Opens the editor of a kept draft; false when it cannot now. */
  show(draft: CommentDraft): boolean;
  /** The answer to a locate changed a draft whose editor may be open. */
  changed?(draft: CommentDraft): void;
}

export interface CommentDrafts {
  use(kind: CommentDraft["kind"], view: DraftView): void;
  /** Whether comments are hidden, by the toolbar button or by the setting. */
  hidden(): boolean;
  /** A new draft of the shown document; kept from its first `save`. */
  create(kind: CommentDraft["kind"], fields: Partial<CommentDraft>): CommentDraft;
  save(draft: CommentDraft): void;
  /** Saved, discarded or closed empty: the text goes, and the host hears that the box is closed. */
  drop(draft: CommentDraft): void;
  /** "Select again": the text waits for the next comment box of its document. */
  fold(draft: CommentDraft): void;
  /** The oldest folded text of the shown document, taken out of the store. */
  takeFolded(): CommentDraft | undefined;
  /** The kept reply of a thread of the shown document. */
  replyTo(threadId: string): CommentDraft | undefined;
  /** The reply drafts of the shown document. */
  replies(): CommentDraft[];
  /** The host answered the Save or Reply of `draft`. */
  settle(draft: CommentDraft, outcome: AnswerFields): void;
  /** An answer for a box no editor shows; true when a draft was waiting for it. */
  answered(message: AnswerFields): boolean;
  /** Asks the host where the passage of a box is and how its last Save ended. */
  locate(draft: CommentDraft): void;
  located(message: LocateAnswer): void;
  /** Where the host said the passage of a box is. */
  place(boxId: string): CommentBoxPlace | undefined;
  /** The threads of a freshly loaded page had time to arrive after the box was located. */
  settled(boxId: string): boolean;
  /** A page was loaded: locates the boxes of its document. */
  resume(): void;
  /** Opens the editor of the first kept draft that can be shown, when no editor is open. */
  restore(): void;
  /** `restore` once the running event is over, when a draft waits for an editor. */
  restoreLater(): void;
}

export interface AnswerFields {
  kind?: unknown;
  ok?: unknown;
  reason?: unknown;
  conflict?: unknown;
  boxId?: unknown;
}

export interface LocateAnswer {
  revision?: number;
  boxId: string;
  place?: CommentBoxPlace;
  conflict?: true;
  reason?: string;
  outcome?: CommentOutcomeFields;
  pending?: true;
}

const isDraft = (value: unknown): value is CommentDraft => {
  const draft = value as CommentDraft | null;
  return typeof draft === "object" && draft !== null && typeof draft.boxId === "string" && draft.boxId !== ""
    && typeof draft.documentId === "string" && typeof draft.text === "string"
    && (draft.kind === "comment" || (draft.kind === "reply" && typeof draft.threadId === "string"));
};

const stateObject = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? value as Record<string, unknown> : {};

const newBoxId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const reasonOf = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value.slice(0, MAX_REASON) : undefined;

/** A text worth keeping: typed, or sent and not yet answered. */
export const hasText = (draft: CommentDraft): boolean => draft.text.trim() !== "" || draft.sent !== undefined;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
export function createCommentDrafts(
  document: Document,
  window: Window & typeof globalThis,
  options: {
    /** The saved state of the page; absent: the drafts live as long as the page. */
    state?: { getState?(): unknown; setState?(state: Record<string, unknown>): void };
    documentId?(): string;
    revision?(): number;
    post(type: string, fields: Record<string, unknown>): void;
  },
): CommentDrafts {
  const saved = stateObject(options.state?.getState?.())[DRAFTS_STATE_KEY];
  let list: CommentDraft[] = (Array.isArray(saved) ? saved.filter(isDraft) : []).map((draft) => ({ ...draft }));
  const documentId = (): string => options.documentId?.() ?? "";
  const views: Partial<Record<CommentDraft["kind"], DraftView>> = {};
  // Comment boxes and replies of a loaded page whose locate is not answered yet, with the fallback timer.
  const locating = new Map<string, number | undefined>(list.map((draft) => [draft.boxId, undefined]));
  const retried = new Set<string>();
  const places = new Map<string, CommentBoxPlace>();
  const late = new Set<string>();

  const persist = (): void => {
    if (!options.state?.setState) return;
    const state = { ...stateObject(options.state.getState?.()) };
    if (list.length === 0) delete state[DRAFTS_STATE_KEY];
    else state[DRAFTS_STATE_KEY] = list.map((draft) => ({ ...draft }));
    options.state.setState(state);
  };

  const hidden = (): boolean => {
    const root = document.documentElement;
    return root?.getAttribute("data-sphinx-preview-comments") === "off"
      || root?.getAttribute("data-okf-show-comments") === "false";
  };

  const save = (draft: CommentDraft): void => {
    const at = list.findIndex((one) => one.boxId === draft.boxId);
    if (at < 0) list.push(draft);
    else list[at] = draft;
    persist();
  };

  const forget = (draft: CommentDraft): void => {
    window.clearTimeout(locating.get(draft.boxId));
    locating.delete(draft.boxId);
    places.delete(draft.boxId);
    const before = list.length;
    list = list.filter((one) => one.boxId !== draft.boxId);
    if (list.length !== before) persist();
  };

  const closeOnHost = (draft: CommentDraft): void => {
    if (!draft.hosted) return;
    delete draft.hosted;
    options.post("previewCommentBoxClose", { boxId: draft.boxId });
  };

  const drop = (draft: CommentDraft): void => {
    forget(draft);
    closeOnHost(draft);
  };

  const waiting = (draft: CommentDraft): boolean =>
    draft.documentId === documentId() && draft.folded === undefined && hasText(draft);

  const restore = (): void => {
    if (hidden() || Object.values(views).some((view) => view.isOpen())) return;
    for (const draft of list) {
      if (!waiting(draft)) continue;
      // A box waits for its place; a popover opens on its thread as soon as the threads are there.
      if (draft.kind === "comment" && locating.has(draft.boxId)) continue;
      if (views[draft.kind]?.show(draft)) return;
    }
  };

  const settle = (draft: CommentDraft, outcome: AnswerFields): void => {
    const sent = draft.sent;
    delete draft.sent;
    delete draft.error;
    if (outcome.ok === true) {
      // A reply typed on after Reply was pressed stays.
      if (draft.kind === "reply" && draft.text.trim() !== "" && draft.text.trim() !== sent) save(draft);
      else {
        draft.text = "";
        drop(draft);
      }
      return;
    }
    const reason = reasonOf(outcome.reason);
    if (outcome.conflict === true) {
      draft.conflict = reason ?? (draft.kind === "reply" ? COMMENT_THREAD_REMOVED_ALERT : COMMENT_PASSAGE_UNSURE_ALERT);
      draft.kept = true;
    } else {
      draft.error = reason ?? (draft.kind === "reply" ? "The reply was not saved." : "The comment was not saved.");
    }
    save(draft);
  };

  const askPlace = (draft: CommentDraft): void => {
    draft.hosted = true;
    save(draft);
    options.post("previewCommentBoxLocate", {
      boxId: draft.boxId,
      ...(draft.kind === "comment" && draft.selection
        ? { selection: draft.selection, ...(draft.target ? { target: draft.target } : {}) } : {}),
    });
  };

  /** The answer came, or never will: the box can be shown. */
  const arrived = (draft: CommentDraft): void => {
    window.clearTimeout(locating.get(draft.boxId));
    locating.delete(draft.boxId);
    if (draft.kind === "reply") {
      window.setTimeout(() => {
        late.add(draft.boxId);
        restore();
      }, THREADS_GRACE_MS);
    }
  };

  const locate = (draft: CommentDraft): void => {
    places.delete(draft.boxId);
    window.clearTimeout(locating.get(draft.boxId));
    locating.set(draft.boxId, window.setTimeout(() => {
      // No answer: the text is shown where it was, with Save enabled.
      delete draft.sent;
      arrived(draft);
      save(draft);
      views[draft.kind]?.changed?.(draft);
      restore();
    }, LOCATE_TIMEOUT_MS));
    askPlace(draft);
  };

  return {
    use(kind, view) { views[kind] = view; },
    hidden,
    create: (kind, fields) => ({ text: "", ...fields, kind, boxId: newBoxId(), documentId: documentId() }),
    save,
    drop,
    fold(draft) {
      const order = Math.max(0, ...list.map((one) => one.folded ?? 0)) + 1;
      forget(draft);
      closeOnHost(draft);
      save({
        boxId: draft.boxId, documentId: draft.documentId, kind: "comment", text: draft.text, kept: true, folded: order,
      });
    },
    takeFolded() {
      const oldest = list.filter((one) => one.documentId === documentId() && one.folded !== undefined)
        .sort((first, second) => first.folded! - second.folded!)[0];
      if (oldest) forget(oldest);
      return oldest;
    },
    replyTo: (threadId) => list.find((one) => one.kind === "reply" && one.threadId === threadId
      && one.documentId === documentId()),
    replies: () => list.filter((one) => one.kind === "reply" && one.documentId === documentId()),
    settle,
    answered(message) {
      const draft = list.find((one) => one.boxId === message.boxId);
      if (!draft || draft.sent === undefined) return false;
      settle(draft, message);
      restore();
      return true;
    },
    locate,
    located(message) {
      const draft = list.find((one) => one.boxId === message.boxId);
      if (!draft || !locating.has(draft.boxId)) return;
      // Lines of a render the page has left: asked once more.
      const revision = options.revision?.();
      if (revision !== undefined && message.revision !== undefined && message.revision < revision
        && !retried.has(draft.boxId)) {
        retried.add(draft.boxId);
        locate(draft);
        return;
      }
      retried.delete(draft.boxId);
      arrived(draft);
      if (draft.sent !== undefined) {
        if (message.outcome) settle(draft, message.outcome);
        else if (!message.pending) delete draft.sent;
      }
      if (!list.includes(draft)) {
        views[draft.kind]?.changed?.(draft);
        restore();
        return;
      }
      if (draft.kind === "comment") {
        if (message.conflict) {
          draft.conflict = reasonOf(message.reason) ?? COMMENT_PASSAGE_UNSURE_ALERT;
          draft.kept = true;
        }
        if (message.place) places.set(draft.boxId, message.place);
      }
      save(draft);
      views[draft.kind]?.changed?.(draft);
      restore();
    },
    place: (boxId) => places.get(boxId),
    settled: (boxId) => late.has(boxId),
    resume() {
      for (const draft of [...list]) {
        if (draft.documentId !== documentId()) continue;
        if (!hasText(draft)) drop(draft);
        else if (draft.folded === undefined) locate(draft);
      }
    },
    restore,
    restoreLater() {
      if (list.some(waiting)) window.setTimeout(restore, 0);
    },
  };
}
