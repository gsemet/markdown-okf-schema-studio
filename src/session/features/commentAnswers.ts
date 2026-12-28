/**
 * How a comment action of the page ends: the warning the reader gets when it failed, the result the
 * page is told, and what the box it came from keeps of it for a page that reloads.
 */

import { commentFailureReason, CommentsFileError } from "../../core/comments/commentFailures";
import { COMMENTS_OFF } from "../../core/comments/inFileFormat";
import { COMMENT_THREAD_REMOVED_ALERT, type CommentOutcomeFields } from "../../core/protocol/commentMessages";
import { RenderCanceledError } from "../../core/render/renderPipeline";
import { fireAndForget } from "../../host-api/logger";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import { commentBox, startBoxAction } from "./commentBoxes";
import type { CommentOutcome } from "./documentComments";

export type CommentKind = "create" | "reply" | "resolve" | "delete" | "retarget";

/** What the warning of a failed action says it could not do. */
export type CommentAction = "save the comment" | "send the reply" | "resolve the thread" | "reopen the thread"
  | "delete the thread" | "move the comment";

/** What an answer needs of the message it answers. */
export type CommentRequest = { documentId: string; boxId?: string };

/** `silent`: a message the page never sends; the answer goes without a warning. */
export type ActionOutcome = CommentOutcome & { silent?: true };

export const THREAD_GONE = "the thread no longer exists";

/** The fields of a result that the box keeps and the page is told. */
function outcomeFields(outcome: CommentOutcome, threadId: string | undefined): CommentOutcomeFields {
  return {
    ok: outcome.ok,
    ...(outcome.ok ? {} : { reason: outcome.reason, ...(outcome.conflict ? { conflict: true as const } : {}) }),
    ...(threadId !== undefined ? { threadId } : {}),
  };
}

/** Tells the page how a create or a reply ended; the text stays in the page until ok is true. */
function postResult(
  manager: PreviewManager,
  preview: PreviewSession,
  message: CommentRequest,
  kind: CommentKind,
  threadId: string | undefined,
  outcome: CommentOutcome,
): void {
  const stage = preview.stage;
  if (!stage || preview.disposed) return;
  const result = {
    ...outcomeFields(outcome, threadId),
    ...(outcome.ok && outcome.unchanged ? { unchanged: true as const } : {}),
    kind,
  };
  preview.probe.lastCommentResult = result;
  fireAndForget(manager.host.logger, preview.postToPage({
    type: "previewCommentResult",
    ...result,
    ...(message.boxId !== undefined ? { boxId: message.boxId } : {}),
    // The document of the request: the box or the thread it names still waits, whatever the render.
    documentId: message.documentId,
    revision: revisionOfStage(stage),
    requestId: stage.requestId,
  }), "postToPage");
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/**
 * Runs one action of the page and answers it. A failed action is warned about with what it could not
 * do; the raw error of a file goes to the log only, since it can name a path.
 */
export async function answerComment(
  manager: PreviewManager,
  preview: PreviewSession,
  message: CommentRequest,
  { kind, threadId, action }: { kind: CommentKind; threadId: string | undefined; action: CommentAction },
  run: () => Promise<ActionOutcome>,
): Promise<void> {
  const { boxId, documentId } = message;
  const done = boxId === undefined ? undefined : startBoxAction(commentBox(preview.comments.boxes, boxId, documentId));
  let outcome: ActionOutcome;
  try {
    // With the setting off neither the document nor the comments file is touched.
    outcome = preview.configuration.showComments ? await run() : { ok: false, reason: COMMENTS_OFF };
  } catch (error) {
    // @implements_req SwRS-MDOKFSTUDIO-WORK-004
    // Canceled: the preview closed while its comment work waited. Nothing is said.
    if (error instanceof RenderCanceledError) {
      outcome = { ok: false, reason: error.message, silent: true };
    } else {
      manager.host.logger.error("A review comment action failed.", error instanceof CommentsFileError ? error.error : error);
      outcome = { ok: false, reason: commentFailureReason(error) };
    }
  }
  if (kind === "reply" && !outcome.ok && outcome.reason === `${THREAD_GONE}.`) {
    outcome = { ok: false, reason: COMMENT_THREAD_REMOVED_ALERT, conflict: true };
  }
  // A refused action: the user is told, and the page keeps what was typed.
  if (!outcome.ok && !outcome.silent) {
    fireAndForget(manager.host.logger, manager.host.ui.showWarning(`Could not ${action}: ${outcome.reason}`), "showWarning");
  }
  done?.(outcomeFields(outcome, threadId));
  postResult(manager, preview, message, kind, threadId, outcome);
}
