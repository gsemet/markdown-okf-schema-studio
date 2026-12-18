/**
 * The move of the two edges of a thread written on text, on the host side (CR 629): the plan of the
 * session for a `previewCommentRetarget` message that carries a passage. Nothing here writes.
 */

import { onlyPassage, selectionOffsets } from "../../core/comments/inFilePlacement";
import { planTextMove } from "../../core/comments/inFileTextMove";
import { readThreadSource } from "../../core/comments/inFileSource";
import { editableThread } from "../../core/comments/inFileThreads";
import type { TextRetarget } from "../../core/comments/textRetarget";
import type { MystRenderContext } from "../../core/render/mystRenderer";
import { DOCUMENT_CHANGED, type PlannedComment } from "./documentComments";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
/**
 * The edits that move the markers of the thread `threadId` to the passage of `target`, or the
 * refusal. A passage of an older page is trusted only where its text is found once.
 */
export async function planTextRetarget(
  source: string,
  threadId: string,
  target: TextRetarget,
  stale: boolean,
  context: MystRenderContext | undefined,
): Promise<PlannedComment> {
  const thread = editableThread((await readThreadSource(source)).threads, threadId);
  if (thread === undefined) return { refused: DOCUMENT_CHANGED };
  if ("refused" in thread) return thread;
  if (thread.retarget !== "text" || thread.target) return { refused: DOCUMENT_CHANGED };
  if (stale && !(selectionOffsets(source, target.selection) && onlyPassage(source, target.selection))) {
    return { refused: DOCUMENT_CHANGED };
  }
  const moved = await planTextMove(source, thread, target.selection, context, DOCUMENT_CHANGED);
  if ("refused" in moved) return moved;
  return { edits: moved.edits, ...(moved.rendered ? { rendered: moved.rendered, moved: true as const } : {}) };
}
