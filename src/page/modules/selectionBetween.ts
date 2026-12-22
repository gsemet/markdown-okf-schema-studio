import { MAX_SELECTION_TEXT, type CommentSelection, type SelectionEdge } from "../../core/comments/inFileFormat";
import type { RawCopyEdge } from "../../core/mapping/rawCopy";
import { RawCopyTree, type RawCopyPoint } from "../../core/mapping/rawCopyTree";
import { domTree, isPageChrome } from "../features/rawCopy";

const CONTENT_ID = "sphinx-myst-preview-content";

/** One end of a selection as the host reads it: the mapped element's lines and rendered text, and the offset in it. */
const edgeOf = (edge: RawCopyEdge): SelectionEdge | undefined => {
  const frame = edge.frames[edge.frames.length - 1];
  if (!frame || edge.clamp !== undefined) return undefined;
  // A word of a title the source writes: the opening line of the container and the title's own text, so
  // that the selection is placed in the title and the thread gets its grips (CR-653).
  if (edge.opening && edge.title && edge.title.text.length <= MAX_SELECTION_TEXT) {
    return { line: frame.line, endLine: frame.line, text: edge.title.text, offset: Math.max(0, Math.min(edge.title.offset, edge.title.text.length)) };
  }
  const readable = edge.text.length <= MAX_SELECTION_TEXT;
  return {
    line: frame.line,
    endLine: Math.max(frame.line, frame.endLine),
    text: readable ? edge.text : "",
    offset: readable ? Math.max(0, Math.min(edge.offset, edge.text.length)) : 0,
  };
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-014
/** The range selection from `first` to `last` (points of the page), or none when an end cannot be read. */
export function selectionBetween(
  document: Document,
  first: RawCopyPoint<Node>,
  last: RawCopyPoint<Node>,
): Extract<CommentSelection, { kind: "range" }> | undefined {
  const content = document.getElementById?.(CONTENT_ID) ?? document.body;
  const tree = new RawCopyTree<Node>(domTree, content, isPageChrome);
  const start = edgeOf(tree.edge(first, "start"));
  const end = edgeOf(tree.edge(last, "end"));
  return start && end && end.endLine >= start.line ? { kind: "range", start, end } : undefined;
}
