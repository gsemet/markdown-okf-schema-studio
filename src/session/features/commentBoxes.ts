/**
 * The host side of the comment boxes of the page (see `core/protocol/commentMessages.ts`): the text
 * each open box was opened on, how its last Save or Reply ended, and the answer to a reloaded page
 * that asks where its box goes.
 */

import type { CommentJobResults } from "../../core/comments/commentJobs";
import { type PagePassage, placeOf } from "../../core/comments/commentPassage";
import {
  COMMENT_PASSAGE_UNSURE_ALERT,
  type CommentOutcomeFields,
  type PreviewCommentBoxLocateResultMessage,
} from "../../core/protocol/commentMessages";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import { RenderCanceledError, type RenderStage } from "../../core/render/renderPipeline";
import { fireAndForget, type Logger } from "../../host-api/logger";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";

/** What the host keeps of one box, from the first message that names it until its close. */
export interface CommentBox {
  documentId: string;
  /** The text of the render a new-comment box was opened on; absent when the host does not hold it. */
  text?: string;
  /** The diagram files that render drew. */
  files?: Readonly<Record<string, string>>;
  /** How its last Save or Reply ended; absent while none did. */
  outcome?: CommentOutcomeFields;
  /** The Save or Reply that runs. */
  running?: symbol;
}

/** A text a render of the preview showed. */
interface ShownText {
  documentId: string;
  revision: number;
  text: string;
  files?: Readonly<Record<string, string>>;
  /** The first and the last render request that showed these. */
  requests: [first: number, last: number];
}

/** The boxes of one preview, and the texts of its last renders: a box can open one render behind. */
export interface CommentBoxes {
  boxes: Map<string, CommentBox>;
  shown: ShownText[];
}

/** The most boxes kept; the oldest goes, and its comment is then judged by today's rule. */
const MAX_BOXES = 32;
/** How many texts of the last renders are kept for a box that opens late. */
const MAX_SHOWN_TEXTS = 4;

export const createCommentBoxes = (): CommentBoxes => ({ boxes: new Map(), shown: [] });

/** Whether two renders drew the same diagram files. */
const sameFiles = (left: Readonly<Record<string, string>> = {}, right: Readonly<Record<string, string>> = {}): boolean => {
  const paths = Object.keys(left);
  return paths.length === Object.keys(right).length && paths.every((path) => left[path] === right[path]);
};

/** Keeps the text of the render `stage`, the newest one of the preview. */
export function rememberShownText({ shown }: CommentBoxes, stage: RenderStage | undefined): void {
  if (!stage || typeof stage.sourceText !== "string") return;
  const next: ShownText = {
    documentId: stage.activeDocumentIdentity, revision: revisionOfStage(stage), text: stage.sourceText,
    requests: [stage.requestId, stage.requestId],
  };
  const last = shown.at(-1);
  // A file that did not change keeps the texts already held, not a second copy of them.
  const files = sameFiles(last?.files, stage.diagramFiles) ? last?.files : stage.diagramFiles;
  if (files) next.files = files;
  if (last && last.documentId === next.documentId && last.revision === next.revision && last.text === next.text
    && last.files === next.files) {
    last.requests[1] = Math.max(last.requests[1], stage.requestId);
    return;
  }
  shown.push(next);
  if (shown.length > MAX_SHOWN_TEXTS) shown.shift();
}

/** The box `boxId` of the document `documentId`, created when the host holds none. */
export function commentBox({ boxes }: CommentBoxes, boxId: string, documentId: string): CommentBox {
  const held = boxes.get(boxId);
  if (held?.documentId === documentId) return held;
  const box: CommentBox = { documentId };
  boxes.delete(boxId);
  boxes.set(boxId, box);
  if (boxes.size > MAX_BOXES) boxes.delete(boxes.keys().next().value!);
  return box;
}

/** Marks a Save or a Reply of `box` as running; the returned function records how it ended. */
export function startBoxAction(box: CommentBox): (outcome: CommentOutcomeFields) => void {
  const running = Symbol("comment box action");
  box.running = running;
  box.outcome = undefined;
  return (outcome) => {
    if (box.running !== running) return;
    box.running = undefined;
    box.outcome = outcome;
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/** A new-comment box opened: keeps the text of the render its passage was read from. */
function openBox(preview: PreviewSession, message: PageMessageOf<"previewCommentBoxOpen">): void {
  const { boxId, documentId, revision, requestId } = message;
  const state = preview.comments.boxes;
  rememberShownText(state, preview.stage);
  // A second open of the same box replaces what was kept.
  state.boxes.delete(boxId);
  const box = commentBox(state, boxId, documentId);
  const ofRevision = state.shown.filter((one) => one.documentId === documentId && one.revision === revision);
  // A render of the same text can draw other diagram files: the one the page shows is asked first. A
  // passage read on an older revision than the page's render takes the newest text of that revision.
  const drawn = ofRevision.find(({ requests: [first, last] }) => first <= requestId && requestId <= last)
    ?? ofRevision.at(-1);
  box.text = drawn?.text;
  if (drawn?.files) box.files = drawn.files;
}

/** Plans where `passage` is in `source`, a text the box was not opened on (`box` holds the one it was). */
export type PassageLocator = (
  preview: PreviewSession,
  source: string,
  box: Pick<CommentBox, "text" | "files"> | undefined,
  passage: PagePassage,
) => Promise<CommentJobResults["locate"]>;

interface LocateTools {
  plan: PassageLocator;
  logger: Logger;
}

/** Where the passage of a box is in the text the page shows, or why it cannot be told. */
async function locatePassage(
  preview: PreviewSession,
  source: string,
  box: CommentBox | undefined,
  passage: PagePassage,
  { plan, logger }: LocateTools,
): Promise<Pick<PreviewCommentBoxLocateResultMessage, "place" | "conflict" | "reason">> {
  // The same text, and the same diagram files for an element: the passage is where the box was opened.
  if (box?.text === source && (passage.target?.kind !== "diagram" || sameFiles(box.files, preview.stage?.diagramFiles))) {
    return { place: placeOf(source, passage) };
  }
  try {
    return await plan(preview, source, box, passage);
  } catch (error) {
    // Canceled: the preview closed, and no answer is posted.
    if (!(error instanceof RenderCanceledError)) logger.error("The passage of a comment box could not be located.", error);
    return { conflict: true, reason: COMMENT_PASSAGE_UNSURE_ALERT };
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/**
 * A reloaded page asks about a box it kept: where its passage is now (a new-comment box) and how its
 * last Save or Reply ended.
 */
async function locate(
  preview: PreviewSession,
  message: PageMessageOf<"previewCommentBoxLocate">,
  tools: LocateTools,
): Promise<void> {
  const { logger } = tools;
  const { boxId, documentId, selection, target } = message;
  const stage = preview.stage;
  if (!stage || preview.disposed || typeof stage.sourceText !== "string") return;
  const found = preview.comments.boxes.boxes.get(boxId);
  const box = found?.documentId === documentId ? found : undefined;
  const passage = selection && !box?.outcome?.ok
    ? await locatePassage(preview, stage.sourceText, box, { selection, ...(target ? { target } : {}) }, tools)
    : {};
  if (preview.disposed) return;
  // Read now: a Save that ended meanwhile is told as an outcome.
  const outcome = box?.outcome;
  fireAndForget(logger, preview.postToPage({
    type: "previewCommentBoxLocateResult",
    documentId,
    revision: revisionOfStage(stage),
    requestId: stage.requestId,
    boxId,
    // A new comment that is saved has no box to place.
    ...(selection && outcome?.ok ? {} : passage),
    ...(outcome ? { outcome } : {}),
    ...(box?.running ? { pending: true as const } : {}),
  }), "postToPage");
}

/** Registers the handlers of the messages of the comment boxes. */
export function registerCommentBoxes(
  router: PageMessageRouter,
  plan: PassageLocator,
  logger: Logger,
): void {
  router.on("previewCommentBoxOpen", (message, preview) => openBox(preview, message));
  router.on("previewCommentBoxClose", (message, preview) => {
    preview.comments.boxes.boxes.delete(message.boxId);
  });
  router.on("previewCommentBoxLocate", (message, preview) => locate(preview, message, { plan, logger }));
}
