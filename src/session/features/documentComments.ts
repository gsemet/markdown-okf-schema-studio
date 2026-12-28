/**
 * The review threads a Markdown document holds, on the host side: what the page is told about them,
 * and the one path every change of them takes into the editor buffer. Nothing here writes a file.
 */

import { DOCUMENT_CHANGED, type PlannedComment } from "../../core/comments/plannedComment";
import type { ThreadChangeUpdate } from "../../core/comments/threadChangeUpdate";
import type { PlacedRender } from "../../core/comments/inFilePlacement";
import { threadUpdate } from "../../core/comments/commentJobs";
import { writtenLines, type WrittenLines } from "../../core/comments/threadChangeDiagnostics";
import { readThreadSource, type ThreadSource } from "../../core/comments/inFileSource";
import type { DocumentThread } from "../../core/comments/inFileThreads";
import { applyTextEdits, sourceLines } from "../../core/edits/textEdit";
import type { PostedCommentThread } from "../../core/protocol/hostToPage";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import type { DocumentStore, HostDocument } from "../../host-api/documentStore";
import type { PreviewSession } from "../previewSession";
import { applyWrittenEdits, isDocumentEligible } from "../sessionDocuments";
import { OWN_EDIT_ECHO_MS } from "./scrollSync";

const OPEN_EDIT = "Save or cancel the open Markdown edit before changing a thread.";
const NOT_APPLIED = "VS Code could not apply the change.";
export const UNSAVED_DOCUMENT = "save the document first.";

/**
 * `unchanged`: the action asked for what the document already holds, so nothing was written.
 * `conflict`: the passage of a new comment, or the thread of a reply, is gone or in doubt.
 */
export type CommentOutcome = { ok: true; unchanged?: true } | { ok: false; reason: string; conflict?: true };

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
/**
 * The threads of `source` as the page gets them, in the order of their blocks. `read` reads them of
 * the text: in a comment job where a worker runs, on the host otherwise.
 */
export async function postedDocumentThreads(
  source: string,
  read: (source: string) => Promise<ThreadSource> = readThreadSource,
): Promise<PostedCommentThread[]> {
  const { threads } = await read(source);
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
  const update = hold ? threadUpdate(source, planned) : undefined;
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
