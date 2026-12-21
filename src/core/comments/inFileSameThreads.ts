/**
 * Whether a placement left every other thread of a document as it was. A new thread, or the markers
 * of a thread that move, must not change the block text, the messages and their IDs, the order, the
 * text between the markers, the resolved state or the orphan reason of another thread (offsets may
 * shift). Pure module: it reads threads already read.
 */

import type { DocumentThread } from "./inFileThreads";

/** The text between the first start marker and the first end marker of a thread, if it has both. */
function between(source: string, thread: DocumentThread, placedId: string): string | undefined {
  const start = thread.starts[0];
  const end = thread.ends[0];
  if (!start || !end || start.end > end.start) return undefined;
  const id = placedId.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const own = new RegExp(`<!--\\s*COMMENT:${id}:(?:(?:start|end)\\s*-->|thread(?:(?!-->)[\\s\\S])*-->)`, "gu");
  // The markers and the block of the placed thread may stand inside the passage of another one: they are not its text,
  // and the line break that puts one on a line of its own is white space.
  return source.slice(start.end, end.start).replace(own, "").replace(/\s+/gu, " ");
}

/** What a reader finds of a thread that a placement must keep. */
function kept(source: string, thread: DocumentThread, placedId: string): string {
  return JSON.stringify([
    thread.id,
    source.slice(thread.block.start, thread.block.end),
    thread.comments,
    thread.resolved,
    thread.reason ?? null,
    between(source, thread, placedId) ?? null,
  ]);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * True when the threads of `after` other than `placedId`, read in `afterText`, are those of `before`,
 * read in `beforeText`, in the same order.
 */
export function sameOtherThreads(
  beforeText: string,
  before: readonly DocumentThread[],
  afterText: string,
  after: readonly DocumentThread[],
  placedId: string,
): boolean {
  const once = before.filter((thread) => thread.id !== placedId);
  const twice = after.filter((thread) => thread.id !== placedId);
  return once.length === twice.length
    && once.every((thread, index) => kept(beforeText, thread, placedId) === kept(afterText, twice[index]!, placedId));
}
