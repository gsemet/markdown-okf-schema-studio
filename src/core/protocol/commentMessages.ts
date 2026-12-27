/**
 * The review comment part of the page and host protocol: the threads and results the host posts
 * (re-exported by `hostToPage.ts`), and what both sides share about a comment box that outlives a
 * change of the document. The messages of the page are in `pageToHostMessages.ts`. Pure module: no
 * host API, no DOM, no Node built-ins.
 *
 * A comment box (the box of a new comment, or the reply editor of a thread) has an id the page
 * gives it. The host keeps, per id, the text of the render the box was opened on and how its last
 * Save or Reply ended, from the first message that names the id until `previewCommentBoxClose`.
 */

import { isCodeTarget, type CodeTarget } from "../comments/codeTarget";
import type { CommentThread } from "../comments/commentModel";
import { type DiagramTarget, isDiagramTarget, type PostedDiagramTarget } from "../comments/diagramTarget";
import { MAX_SELECTION_TEXT, type CommentSelection } from "../comments/inFileFormat";
import { isImageTargetRequest, type ImageTarget, type ImageTargetRequest } from "../comments/imageTarget";
import type { MovedStatusDiagnostic, ThreadChangeUpdate } from "../comments/threadChangeUpdate";
import { isBoundedString, isSourceLine } from "./envelope";
import type { RenderMessage } from "./hostToPage";

/** The longest id of a comment box. */
const MAX_COMMENT_BOX_ID_LENGTH = 100;
/** The longest reason a locate answer carries. */
const MAX_REASON_LENGTH = 2000;

export const isCommentBoxId = (value: unknown): value is string =>
  isBoundedString(value, MAX_COMMENT_BOX_ID_LENGTH) && value !== "";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/** The alert of a comment whose passage changed or disappeared while it was written. */
export const COMMENT_PASSAGE_CHANGED_ALERT = "This passage changed while you were writing. Your text is kept.";
/** The alert of a comment whose passage cannot be told apart for sure any more. */
export const COMMENT_PASSAGE_UNSURE_ALERT =
  "The document changed and this passage can no longer be found for sure. Your text is kept.";
/** The alert of a reply whose thread was removed. */
export const COMMENT_THREAD_REMOVED_ALERT = "This thread was removed. Your reply was not sent.";

const isLineRange = (value: Record<string, unknown>): boolean =>
  isSourceLine(value.line) && isSourceLine(value.endLine) && (value.endLine as number) >= (value.line as number);

const isSelectionEdge = (edge: unknown): boolean => {
  if (typeof edge !== "object" || edge === null) return false;
  const value = edge as Record<string, unknown>;
  return isLineRange(value) && isBoundedString(value.text, MAX_SELECTION_TEXT)
    && Number.isSafeInteger(value.offset) && (value.offset as number) >= 0
    && (value.offset as number) <= (value.text as string).length;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/** The passage of a new comment: two ends of a selection, or a range of whole source lines. */
export const isCommentSelection = (selection: unknown): boolean => {
  if (typeof selection !== "object" || selection === null) return false;
  const value = selection as Record<string, unknown>;
  if (value.kind === "block") return isLineRange(value);
  return value.kind === "range" && isSelectionEdge(value.start) && isSelectionEdge(value.end)
    && (value.end as { endLine: number }).endLine >= (value.start as { line: number }).line;
};

/**
 * A review thread as the page gets it: kept in the Markdown file (`document`) or read from its
 * `.comments.json` file (`json`). An orphaned thread of the document says why.
 */
export type PostedCommentThread = CommentThread & {
  source: "document" | "json";
  orphaned?: boolean;
  reason?: string;
  /**
   * The target of an anchored thread of the document. A code block passage: the rank of the code
   * block between its markers, and where the passage is in the content of that block (absent: not
   * found). Frames on a picture: the target as the file holds it. An element of a diagram: the rank
   * of the diagram between the markers and the name the drawing gives the element (absent: not found).
   */
  target?: { kind: "code"; block: number; from?: number; to?: number } | ImageTarget | PostedDiagramTarget;
  targetNotFound?: boolean;
  /**
   * The thread's code target can be set: its markers stand on lines of their own around a code
   * block that no other block holds, around a code block inside such a block, or around other
   * content. Sent for a thread with a target or on a code block.
   */
  retarget?: "codeBlock" | "innerCodeBlock" | "content" | "text";
  /** The thread has no target and its markers wrap one picture and nothing else. */
  wrapsOnePicture?: true;
  /** Set on a thread without a target whose markers wrap one diagram and nothing else: it can take an element of it. */
  wrapsOneDiagram?: true;
};

/** The review comment threads of the document (T42), orphaned ones flagged. */
export interface PreviewCommentsMessage extends RenderMessage<"previewComments"> {
  threads: readonly PostedCommentThread[];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * A comment action changed nothing of the page but its comments: the page moves to `newRevision`
 * in place (its source lines renumbered, markers removed and added) and places `threads`. The
 * message is addressed to the render the page shows; the page answers `previewThreadChangeApplied`
 * or `previewThreadChangeRefused` with the same new revision.
 */
export interface PreviewThreadChangeMessage extends RenderMessage<"previewThreadChange"> {
  newRevision: number;
  update: ThreadChangeUpdate;
  threads: readonly PostedCommentThread[];
  /** The lines of the status region whose line number the action moved; absent when none did. */
  movedDiagnostics?: readonly MovedStatusDiagnostic[];
}

/** How a Save or a Reply of a comment box ended, or any other comment action. */
export interface CommentOutcomeFields {
  ok: boolean;
  /** Why not; with `conflict` it is the whole alert of the box, one of the alerts above or a refusal of its own. */
  reason?: string;
  /**
   * The passage or the thread is gone or in doubt: the box keeps its text and offers to select
   * again or to cancel, not to save. Set on a refused create or reply only.
   */
  conflict?: true;
  threadId?: string;
}

/**
 * How a comment create, reply, resolve, delete or retarget ended. Addressed to the shown document,
 * whatever its render: the box or the thread it names is still the one waiting.
 */
export interface PreviewCommentResultMessage extends RenderMessage<"previewCommentResult">, CommentOutcomeFields {
  /** A retarget of a text thread that left both markers where they were: nothing was written. */
  unchanged?: true;
  kind: string;
  /** The `boxId` of the create or reply answered, when it named one. */
  boxId?: string;
}

/** Where the passage of a comment box is in the render the page shows now. */
export interface CommentBoxPlace {
  /** The source lines the passage stands on now. */
  line: number;
  endLine: number;
  /** The selection with its new lines, when the text of its elements is as it was read. */
  selection?: CommentSelection;
  /**
   * For a passage of a code block, its positions as they are now; for frames on a picture, its
   * lines and rank as they are now, with the frames and the address as the page sent them; for an
   * element of a diagram, its rank and positions as they are now.
   */
  target?: CodeTarget | ImageTargetRequest | DiagramTarget;
}

/**
 * The answer to `previewCommentBoxLocate`. A new comment box gets `place`, or `conflict` with its
 * alert in `reason`, unless `outcome` says it was saved; a reply editor gets neither.
 */
export interface PreviewCommentBoxLocateResultMessage extends RenderMessage<"previewCommentBoxLocateResult"> {
  boxId: string;
  place?: CommentBoxPlace;
  conflict?: true;
  reason?: string;
  /** How the last Save or Reply of the box ended. */
  outcome?: CommentOutcomeFields;
  /** A Save or Reply of the box is still running: its `previewCommentResult` follows. */
  pending?: true;
}

const isOptionalFlag = (value: unknown): boolean => value === undefined || value === true;
const isOptionalReason = (value: unknown): boolean => value === undefined || isBoundedString(value, MAX_REASON_LENGTH);

const isPlace = (place: unknown): boolean => {
  if (typeof place !== "object" || place === null) return false;
  const value = place as Record<string, unknown>;
  return isLineRange(value) && (value.selection === undefined || isCommentSelection(value.selection))
    && (value.target === undefined || isCodeTarget(value.target) || isImageTargetRequest(value.target)
      || isDiagramTarget(value.target));
};

const isOutcome = (outcome: unknown): boolean => {
  if (typeof outcome !== "object" || outcome === null) return false;
  const value = outcome as Record<string, unknown>;
  return typeof value.ok === "boolean" && isOptionalReason(value.reason) && isOptionalFlag(value.conflict)
    && (value.threadId === undefined || typeof value.threadId === "string");
};

/** The page's check of the fields a `previewCommentResult` adds for a comment box. */
export const isValidCommentResult = (message: Readonly<Record<string, unknown>>): boolean =>
  isOptionalFlag(message.conflict) && (message.boxId === undefined || isCommentBoxId(message.boxId));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/** The page's check of a `previewCommentBoxLocateResult`. */
export const isValidBoxLocateResult = (message: Readonly<Record<string, unknown>>): boolean =>
  isCommentBoxId(message.boxId)
  && (message.place === undefined || isPlace(message.place))
  && isOptionalFlag(message.conflict) && isOptionalReason(message.reason)
  && (message.outcome === undefined || isOutcome(message.outcome))
  && isOptionalFlag(message.pending);
