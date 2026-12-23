/**
 * The edit of a canvas writer applied again, when the file is no longer the version it was made on:
 * `mergeEdit` writes what the writer changed into the file, a reply to a thread the file answered
 * too is added after those replies, and a result that breaks a thread is given up.
 */

import { serializeComment, type ThreadComment } from "../../core/comments/inFileFormat";
import { readThreadSource } from "../../core/comments/inFileSource";
import { editableThread, lineEnding, planReply, type DocumentThread } from "../../core/comments/inFileThreads";
import { mergeEdit } from "../../core/comments/mergeEdit";
import { applyTextEdits } from "../../core/edits/textEdit";

interface Reply {
  threadId: string;
  comment: ThreadComment;
}

/** The writer's replies to threads the file answered too, and where the sent text holds each. */
interface Replies {
  replies: Reply[];
  cuts: Array<{ start: number; end: number }>;
}

const threadsOf = async (text: string): Promise<DocumentThread[]> => (await readThreadSource(text)).threads;

/** The thread of `id` an action may change, else `undefined`. */
function thread(threads: readonly DocumentThread[], id: string): DocumentThread | undefined {
  const found = editableThread(threads, id);
  return found && !("refused" in found) ? found : undefined;
}

const holds = (found: DocumentThread, comment: ThreadComment): boolean => found.comments.some((other) => other.id === comment.id);

/** Those replies, `undefined` when one cannot be found in the sent text. */
async function repliesToBoth(base: string, edited: string, current: string): Promise<Replies | undefined> {
  const before = await threadsOf(base);
  const disk = await threadsOf(current);
  const eol = lineEnding(edited);
  const replies: Reply[] = [];
  const cuts: Replies["cuts"] = [];
  for (const written of await threadsOf(edited)) {
    const old = thread(before, written.id);
    const now = thread(disk, written.id);
    if (!old || !now || now.comments.every((comment) => holds(old, comment))) continue;
    for (const comment of written.comments.filter((comment) => !holds(old, comment))) {
      const element = serializeComment(comment, eol) + eol;
      const start = edited.indexOf(element, written.block.start);
      if (start < 0 || start >= written.block.end) return undefined;
      cuts.push({ start, end: start + element.length });
      replies.push({ threadId: written.id, comment });
    }
  }
  return { replies, cuts };
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-044
/**
 * The merge of a writer and a file that both replied to a thread: the writer's replies are taken out
 * of the sent text, the rest is merged, then each reply is added after those of the file.
 */
async function mergeWithReplies(base: string, edited: string, current: string, { replies, cuts }: Replies): Promise<string | undefined> {
  let merged = mergeEdit(base, applyTextEdits(edited, cuts.map((cut) => ({ ...cut, text: "" }))), current);
  for (const { threadId, comment } of replies) {
    if (merged === undefined) return undefined;
    const found = thread(await threadsOf(merged), threadId);
    if (!found) return undefined;
    if (holds(found, comment)) continue;
    const edits = planReply(merged, found, comment);
    merged = "refused" in edits ? undefined : applyTextEdits(merged, edits);
  }
  return merged;
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-044
/**
 * `current` with the writer's edit of `base` into `edited`, else `undefined`: a place of the edit is
 * not certain, or the result would hold an invalid or orphaned thread that neither the file nor the
 * writer's text holds.
 */
export async function applyAgain(base: string, edited: string, current: string): Promise<string | undefined> {
  // Replies of both to one thread are told apart first: a plain merge may read the two additions at
  // different lines, and then write the writer's before the file's.
  const both = await repliesToBoth(base, edited, current);
  if (!both) return undefined;
  const merged = both.replies.length === 0 ? mergeEdit(base, edited, current) : await mergeWithReplies(base, edited, current, both);
  if (merged === undefined) return undefined;
  const known = new Set([...await threadsOf(current), ...await threadsOf(edited)].filter((found) => found.reason).map((found) => found.id));
  return (await threadsOf(merged)).some((found) => found.reason && !known.has(found.id)) ? undefined : merged;
}
