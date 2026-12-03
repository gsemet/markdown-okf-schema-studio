/**
 * The review threads a Markdown document holds, on the host side: what the page is told about them,
 * and the one path every change of them takes into the editor buffer. Nothing here writes a file.
 */

import { readThreadSource } from "../../core/comments/inFileSource";
import { sourceLines, type TextEdit } from "../../core/edits/textEdit";
import type { PostedCommentThread } from "../../core/protocol/hostToPage";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import type { DocumentStore, HostDocument } from "../../host-api/documentStore";
import type { PreviewSession } from "../previewSession";
import { applyWrittenEdits, isDocumentEligible } from "../sessionDocuments";

const OPEN_EDIT = "Save or cancel the open Markdown edit before changing a thread.";
export const DOCUMENT_CHANGED = "The document changed meanwhile. Try again.";
const NOT_APPLIED = "VS Code could not apply the change.";
export const UNSAVED_DOCUMENT = "save the document first.";

export type CommentOutcome = { ok: true } | { ok: false; reason: string };

/** The edits of one action, or why it cannot run. */
export type PlannedComment = { edits: readonly TextEdit[] } | { refused: string };

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-227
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
    return {
      id: thread.id,
      anchor: { line, endLine: Math.max(line, lineAt(end)), quote: "", prefix: "", suffix: "" },
      resolved: thread.resolved,
      createdAt: thread.comments[0]?.createdAt ?? "",
      comments: thread.comments,
      source: "document",
      orphaned: thread.reason !== undefined,
      ...(thread.reason ? { reason: thread.reason } : {}),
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

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-228
/**
 * Plans on the current text and applies the edits as one undo step, leaving the document unsaved.
 * Refused while a Markdown edit is open, when the text moved between the plan and the apply, and
 * when VS Code does not write the change (a read-only file).
 */
export async function editDocument(
  documents: DocumentStore,
  preview: PreviewSession,
  plan: (document: HostDocument, source: string) => Promise<PlannedComment>,
): Promise<CommentOutcome> {
  const document = commentDocument(preview);
  if (typeof document === "string") return { ok: false, reason: document };
  const revision = document.revision;
  const planned = await plan(document, document.getText());
  if ("refused" in planned) return { ok: false, reason: planned.refused };
  const current = commentDocument(preview);
  if (typeof current === "string") return { ok: false, reason: current };
  if (current.id !== document.id || current.revision !== revision) return { ok: false, reason: DOCUMENT_CHANGED };
  const applied = await applyWrittenEdits(documents, current, planned.edits, { ownUndoStep: true });
  return applied ? { ok: true } : { ok: false, reason: NOT_APPLIED };
}
