/**
 * The review threads a Markdown document holds, on the host side: what the page is told about them,
 * and the one path every change of them takes into the editor buffer. Nothing here writes a file.
 */

import { type CodeTarget, findCodeTarget } from "../../core/comments/codeTarget";
import { type DiagramTarget, isTargetElement } from "../../core/comments/diagramTarget";
import type { ThreadChangeUpdate } from "../../core/comments/threadChangeUpdate";
import type { PlacedRender } from "../../core/comments/inFilePlacement";
import { classifyCreate } from "../../core/comments/threadCreateChange";
import { classifyMove } from "../../core/comments/threadMoveChange";
import { writtenLines, type WrittenLines } from "../../core/comments/threadChangeDiagnostics";
import { classifyThreadChange, type ThreadActionKind } from "../../core/comments/threadOnlyChange";
import { planRetarget } from "../../core/comments/inFileFormat";
import { readThreadSource } from "../../core/comments/inFileSource";
import { type DocumentThread, editableThread } from "../../core/comments/inFileThreads";
import type { ImageTarget } from "../../core/comments/imageTarget";
import { codesBeforeMarker, diagramsBeforeMarker } from "../../core/comments/shownCode";
import { applyTextEdits, sourceLines, type TextEdit } from "../../core/edits/textEdit";
import type { PostedCommentThread } from "../../core/protocol/hostToPage";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import { renderMyst, type MystRenderContext } from "../../core/render/mystRenderer";
import type { DocumentStore, HostDocument } from "../../host-api/documentStore";
import type { PreviewSession } from "../previewSession";
import { applyWrittenEdits, isDocumentEligible } from "../sessionDocuments";
import { OWN_EDIT_ECHO_MS } from "./scrollSync";

const OPEN_EDIT = "Save or cancel the open Markdown edit before changing a thread.";
export const DOCUMENT_CHANGED = "The document changed meanwhile. Try again.";
const NOT_APPLIED = "VS Code could not apply the change.";
export const UNSAVED_DOCUMENT = "save the document first.";

/**
 * `unchanged`: the action asked for what the document already holds, so nothing was written.
 * `conflict`: the passage of a new comment, or the thread of a reply, is gone or in doubt.
 */
export type CommentOutcome = { ok: true; unchanged?: true } | { ok: false; reason: string; conflict?: true };

/** The thread an action changes and how: what the classifier of a thread-only change needs. */
export interface ThreadChange {
  thread: DocumentThread;
  kind: ThreadActionKind;
}

/**
 * The edits of one action, or why it cannot run. An action on a thread of the document names its
 * `change`, and one that writes a new thread the pages its placement check rendered (`rendered`), so
 * the session can take it for a change the page applies in place.
 */
export type PlannedComment =
  | {
    edits: readonly TextEdit[];
    change?: ThreadChange;
    rendered?: PlacedRender;
    /** The markers of a text thread move: `rendered` holds the page before (of the text as it is) and after. */
    moved?: true;
  }
  | { refused: string; conflict?: true };

/** A comment action's change the session may show without a render (CR 602). */
export interface ThreadChangeClaim {
  documentId: string;
  /** The text before the action and the text the action writes. */
  before: string;
  after: string;
  update: ThreadChangeUpdate;
  /** The lines of `before` the action writes: a diagnostic on one of them forces a render. */
  written: readonly WrittenLines[];
}

/** Holds a claim while the action is applied; the returned function releases it. */
export type ClaimHolder = (claim: ThreadChangeClaim) => () => void;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-060
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-071
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-090
/** What the page is told of a thread's target, found or not. */
function postedTarget(
  thread: DocumentThread,
  target: NonNullable<DocumentThread["target"]>,
): Pick<PostedCommentThread, "target" | "targetNotFound"> {
  if (target.kind === "image") return { target, ...(thread.pictureFound ? {} : { targetNotFound: true }) };
  if (target.kind === "diagram") {
    const { diagram, element } = target;
    const name = thread.element?.name;
    return {
      target: { kind: "diagram", diagram, element, ...(name === undefined ? {} : { name }) },
      ...(name === undefined ? { targetNotFound: true } : {}),
    };
  }
  const found = thread.found;
  return {
    target: { kind: "code", block: target.block, ...(found ? { from: found.from, to: found.to } : {}) },
    ...(found ? {} : { targetNotFound: true }),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-047
/** The threads of `source` as the page gets them, in the order of their blocks. */
export async function postedDocumentThreads(source: string): Promise<PostedCommentThread[]> {
  const { threads } = await readThreadSource(source);
  if (threads.length === 0) return [];
  const lines = sourceLines(source);
  /** The 1-based line of an offset. */
  const lineAt = (offset: number): number => {
    let low = 0;
    let high = lines.count - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (lines.start(middle) <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
  return threads.map((thread) => {
    const start = thread.starts[0]?.start ?? thread.ends[0]?.start ?? thread.block.start;
    const end = thread.ends[0]?.start ?? start;
    const line = lineAt(start);
    const { target, retarget } = thread;
    return {
      id: thread.id,
      anchor: { line, endLine: Math.max(line, lineAt(end)), quote: "", prefix: "", suffix: "" },
      resolved: thread.resolved,
      createdAt: thread.comments[0]?.createdAt ?? "",
      comments: thread.comments,
      source: "document",
      orphaned: thread.reason !== undefined,
      ...(thread.reason ? { reason: thread.reason } : {}),
      ...(target && !thread.reason ? postedTarget(thread, target) : {}),
      // Only such markers let a thread without a target take frames, or an element of a diagram.
      ...(thread.lonePicture ? { wrapsOnePicture: true as const } : {}),
      ...(thread.loneDiagram ? { wrapsOneDiagram: true as const } : {}),
      // A thread without a target takes one only where its markers wrap a code block.
      ...(retarget && (target || retarget !== "content") ? { retarget } : {}),
    };
  });
}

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

/** Whether the thread `threadId` of `written` names the element of `target`, at its positions, in a flowchart. */
export async function standsOnElement(written: string, threadId: string, target: DiagramTarget): Promise<boolean> {
  const thread = (await readThreadSource(written)).threads.find((candidate) => candidate.id === threadId);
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
export async function planDiagramRetarget(source: string, threadId: string, target: DiagramTarget): Promise<PlannedComment> {
  const thread = editableThread((await readThreadSource(source)).threads, threadId);
  if (thread === undefined) return { refused: DOCUMENT_CHANGED };
  if ("refused" in thread) return thread;
  // A thread on a passage of code or on a picture never takes an element.
  if (thread.target ? thread.target.kind !== "diagram" : !thread.loneDiagram) return { refused: DOCUMENT_CHANGED };
  const edits = planRetarget(source, thread.block, target);
  return await standsOnElement(applyTextEdits(source, edits), threadId, target)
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

/** The document of a preview a thread action may change, else the refusal. */
export function commentDocument(preview: PreviewSession): HostDocument | string {
  const stage = preview.stage;
  if (preview.disposed || !stage || !preview.documentUri.startsWith("file:")) return UNSAVED_DOCUMENT;
  if (preview.edits.active) return OPEN_EDIT;
  const document = preview.document;
  if (!document || document.id !== preview.documentUri || stage.activeDocumentIdentity !== document.id
    || !isDocumentEligible(document)) {
    return STALE_REQUEST;
  }
  return document;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
/**
 * Plans on the current text and applies the edits as one undo step, leaving the document unsaved.
 * A text that moved between the plan and the apply is planned on again, `attempts` times in all.
 * Refused while a Markdown edit is open, when the text still moved at the last attempt, and when
 * VS Code does not write the change (a read-only file).
 */
export async function editDocument(
  documents: DocumentStore,
  preview: PreviewSession,
  plan: (document: HostDocument, source: string) => Promise<PlannedComment>,
  hold?: ClaimHolder,
  attempts = 1,
): Promise<CommentOutcome> {
  const document = commentDocument(preview);
  if (typeof document === "string") return { ok: false, reason: document };
  const revision = document.revision;
  const source = document.getText();
  const planned = await plan(document, source);
  const current = commentDocument(preview);
  // What was planned on an older text, a refusal included, says nothing about the current one.
  if (attempts > 1 && typeof current !== "string" && current.id === document.id && current.revision !== revision) {
    return editDocument(documents, preview, plan, hold, attempts - 1);
  }
  if ("refused" in planned) {
    return { ok: false, reason: planned.refused, ...(planned.conflict ? { conflict: true as const } : {}) };
  }
  if (typeof current === "string") return { ok: false, reason: current };
  if (current.id !== document.id || current.revision !== revision) return { ok: false, reason: DOCUMENT_CHANGED };
  // Nothing to write (a move to the passage the thread holds): no change, no undo step.
  if (planned.edits.length === 0) return { ok: true, unchanged: true };
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  // The session shows a change of the thread alone without a render, while the change event of this
  // very edit reaches it: the claim is held until the edit is applied.
  const update = !hold ? undefined : planned.change
    ? classifyThreadChange({ before: source, edits: planned.edits, thread: planned.change.thread, kind: planned.change.kind })
    : planned.rendered && planned.moved ? classifyMove({ before: source, edits: planned.edits, rendered: planned.rendered })
      : planned.rendered ? classifyCreate({ before: source, edits: planned.edits, rendered: planned.rendered }) : undefined;
  const release = hold && update
    ? hold({
      documentId: current.id, before: source, after: applyTextEdits(source, planned.edits), update,
      written: writtenLines(source, planned.edits),
    })
    : undefined;
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-048
  // The text editor scrolls to the lines the action writes; the page must not follow that echo.
  preview.scroll.ownEditUntil = Infinity;
  try {
    const applied = await applyWrittenEdits(documents, current, planned.edits, { ownUndoStep: true });
    return applied ? { ok: true } : { ok: false, reason: NOT_APPLIED };
  } finally {
    preview.scroll.ownEditUntil = Date.now() + OWN_EDIT_ECHO_MS;
    release?.();
  }
}
