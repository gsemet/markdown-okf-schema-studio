/**
 * The move of a thread of a `.comments.json` file into its document: the markers go to the passage
 * its anchor finds today, and its thread block keeps every message. A thread whose passage is not
 * found is appended at the end of the document without markers, so it stays orphaned. Pure module.
 */

import { applyTextEdits, sourceLines, type TextEdit } from "../edits/textEdit";
import { reanchorThreads } from "./anchoring";
import type { CommentAnchor, CommentThread } from "./commentModel";
import { isThreadId, type ThreadComment } from "./inFileFormat";
import type { MystRenderContext } from "../render/mystRenderer";
import { CANNOT_PLACE_COMMENT, planNewThread, type NewThread, type PlacedRender } from "./inFilePlacement";
import { readThreadSource } from "./inFileSource";
import { findThreadComments, planAppend } from "./inFileThreads";
import { outermostComments } from "./overlappingComments";
import { newId } from "./commentStore";

/** The longest passage of the source a quote is searched in. */
const MAX_SEARCHED = 20_000;

/** Characters of Markdown that render nothing around the words of a quote. */
const SYNTAX = /[\s*_~`[\]]/u;

/** The end of the match of `wanted` that starts at `from`, else -1. */
function matchAt(text: string, from: number, wanted: readonly string[]): number {
  let index = from;
  for (let next = 0; next < wanted.length;) {
    if (index >= text.length) return -1;
    const char = String.fromCodePoint(text.codePointAt(index)!);
    if (char === wanted[next]) {
      next += 1;
      index += char.length;
      continue;
    }
    // The destination of a link, the marks of emphasis and code, a quote marker at a line start.
    const target = char === "]" && text[index + 1] === "(" ? text.indexOf(")", index + 2) : -1;
    if (target >= 0) index = target + 1;
    else if (SYNTAX.test(char) || (char === ">" && /(?:^|\n)[ \t>]*$/u.test(text.slice(Math.max(0, index - 40), index)))) {
      index += char.length;
    } else return -1;
  }
  return index;
}

const plain = (value: string): string => value.replace(/[\s*_~`[\]>]/gu, "");

/** The source offsets of the quote of `anchor` in its lines; undefined when absent or ambiguous. */
function quoteRange(source: string, anchor: CommentAnchor): { start: number; end: number } | undefined {
  const wanted = Array.from(anchor.quote.replace(/\s+/gu, ""));
  if (wanted.length === 0) return undefined;
  const lines = sourceLines(source);
  if (anchor.line > lines.count) return undefined;
  const base = lines.start(anchor.line - 1);
  const text = source.slice(base, Math.min(lines.end(Math.min(anchor.endLine, lines.count) - 1), base + MAX_SEARCHED));
  const found: Array<{ start: number; end: number }> = [];
  for (let at = text.indexOf(wanted[0]!); at >= 0; at = text.indexOf(wanted[0]!, at + 1)) {
    const end = matchAt(text, at, wanted);
    if (end >= 0) found.push({ start: base + at, end: base + end });
  }
  if (found.length <= 1) return found[0];
  const fitting = found.filter((range) =>
    plain(source.slice(base, range.start)).endsWith(plain(anchor.prefix))
    && plain(source.slice(range.end, range.end + 200)).startsWith(plain(anchor.suffix)));
  return fitting.length === 1 ? fitting[0] : undefined;
}

/** The messages of a JSON thread as a thread block can hold them: usable IDs, UTC dates. */
function blockComments(thread: CommentThread): ThreadComment[] {
  return thread.comments.map((comment) => ({
    id: isThreadId(comment.id) ? comment.id : newId("c_"),
    author: comment.author,
    createdAt: comment.createdAt.endsWith("Z") ? comment.createdAt : new Date(comment.createdAt).toISOString(),
    body: comment.body,
  }));
}

/** The ID the moved thread gets: its own, unless the format cannot hold it or the document uses it. */
function movedId(source: string, id: string): string {
  // The body of an outer comment holds those of the inner ones.
  const taken = outermostComments(findThreadComments(source)).some((comment) => comment.body.includes(`COMMENT:${id}:`));
  return isThreadId(id) && !taken ? id : newId("t_");
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-049
/**
 * The edits that write `thread` (with the effect of the action already applied) into `source`. The
 * result is read again before it is returned: a document that would swallow the thread refuses.
 */
export async function planJsonMove(
  source: string,
  thread: CommentThread,
  context?: MystRenderContext,
): Promise<{ edits: TextEdit[]; rendered?: PlacedRender } | { refused: string }> {
  const moved: NewThread = { id: movedId(source, thread.id), resolved: thread.resolved, comments: blockComments(thread) };
  const outcome = reanchorThreads(source, [thread]);
  if (outcome.orphaned.has(thread.id)) {
    const edits = planAppend(source, moved);
    const read = await readThreadSource(applyTextEdits(source, edits));
    const made = read.threads.find((found) => found.id === moved.id);
    return made?.reason === "both markers are missing" ? { edits } : { refused: CANNOT_PLACE_COMMENT };
  }
  const anchor = outcome.threads[0]!.anchor;
  const range = quoteRange(source, anchor);
  const placed = await planNewThread(source, range
    ? { kind: "offsets", ...range }
    : { kind: "block", line: anchor.line, endLine: anchor.endLine }, moved, context);
  return "refused" in placed ? { refused: placed.refused } : { edits: placed.edits, rendered: placed.rendered };
}
