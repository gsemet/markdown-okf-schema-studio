/**
 * The plans of a new target of a thread on a passage of code or on an element of a diagram, and the
 * ranks a new thread of those kinds takes between its markers. Nothing here writes.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import { renderMyst, type MystRenderContext } from "../render/mystRenderer";
import { type CodeTarget, findCodeTarget } from "./codeTarget";
import { findFileElements } from "./diagramFileElements";
import { type DiagramTarget, isTargetElement } from "./diagramTarget";
import { planRetarget } from "./inFileFormat";
import { readThreadSource } from "./inFileSource";
import { editableThread } from "./inFileThreads";
import { DOCUMENT_CHANGED, type PlannedComment } from "./plannedComment";
import { codesBeforeMarker, diagramsBeforeMarker } from "./shownCode";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/**
 * The rank, among the code blocks between the markers of a thread just planned, of the block the
 * page's target names, when its passage stands there at its positions; else none. The page counts
 * the rank in one of its elements: the code that element holds ahead of the start marker comes off.
 * No other block is looked at, so a passage never moves to another block with the same text.
 */
export async function placedTargetBlock(
  source: string,
  edits: readonly TextEdit[],
  threadId: string,
  context?: MystRenderContext,
): Promise<number | undefined> {
  const written = applyTextEdits(source, edits);
  const { threads } = await readThreadSource(written);
  const thread = threads.find((candidate) => candidate.id === threadId);
  if (thread?.target?.kind !== "code") return undefined;
  const target = thread.target;
  const block = target.block - codesBeforeMarker((await renderMyst(written, context)).html, threadId);
  const code = thread.codes?.[block - 1];
  return code !== undefined && findCodeTarget(code, target)?.exact ? block : undefined;
}

/** Whether the thread `threadId` of `written` names the element of `target`, at its positions, in a diagram. */
export async function standsOnElement(
  written: string,
  threadId: string,
  target: DiagramTarget,
  context?: MystRenderContext,
): Promise<boolean> {
  const read = await findFileElements(written, await readThreadSource(written), context);
  const thread = read.threads.find((candidate) => candidate.id === threadId);
  return isTargetElement(thread?.element, target);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/**
 * The rank, among the diagrams between the markers of a thread just planned, of the diagram the
 * page's target names. The page counts the rank in one of its elements: the diagrams that element
 * holds ahead of the start marker come off.
 */
export async function placedDiagramRank(
  source: string,
  edits: readonly TextEdit[],
  threadId: string,
  target: DiagramTarget,
  context?: MystRenderContext,
): Promise<number> {
  return target.diagram - diagramsBeforeMarker((await renderMyst(applyTextEdits(source, edits), context)).html, threadId);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
/**
 * The edit that gives the thread `threadId` the element `target` of a diagram between its markers,
 * when that element stands there today and the thread may take it: a thread on an element, found or
 * not, or one without a target whose markers wrap that diagram and nothing else.
 */
export async function planDiagramRetarget(
  source: string,
  threadId: string,
  target: DiagramTarget,
  context?: MystRenderContext,
): Promise<PlannedComment> {
  const thread = editableThread((await readThreadSource(source)).threads, threadId);
  if (thread === undefined) return { refused: DOCUMENT_CHANGED };
  if ("refused" in thread) return thread;
  // A thread on a passage of code or on a picture never takes an element.
  if (thread.target ? thread.target.kind !== "diagram" : !thread.loneDiagram) return { refused: DOCUMENT_CHANGED };
  const edits = planRetarget(source, thread.block, target);
  return await standsOnElement(applyTextEdits(source, edits), threadId, target, context)
    ? { edits, change: { thread, kind: "retarget" } }
    : { refused: DOCUMENT_CHANGED };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
/**
 * The edit that gives the thread `threadId` the code target `target`, when the passage stands at its
 * positions in that code block between the markers today and the thread may take it there; else the
 * refusal, and no edit.
 */
export async function planCodeRetarget(source: string, threadId: string, target: CodeTarget): Promise<PlannedComment> {
  const thread = editableThread((await readThreadSource(source)).threads, threadId);
  if (thread === undefined) return { refused: DOCUMENT_CHANGED };
  if ("refused" in thread) return thread;
  // Markers inside a line, an orphan, or no target on markers around more than a code block. A thread
  // on a picture or on an element of a diagram never takes a code passage.
  if ((thread.target && thread.target.kind !== "code")
    || !thread.retarget || thread.retarget === "text" || (!thread.target && thread.retarget === "content")) {
    return { refused: DOCUMENT_CHANGED };
  }
  const edits = planRetarget(source, thread.block, target);
  // The code blocks between the markers are read of a thread with a target: the text as written has one.
  const written = (await readThreadSource(applyTextEdits(source, edits))).threads.find((one) => one.id === threadId);
  const code = written?.codes?.[target.block - 1];
  return code !== undefined && findCodeTarget(code, target)?.exact
    ? { edits, change: { thread, kind: "retarget" } }
    : { refused: DOCUMENT_CHANGED };
}
