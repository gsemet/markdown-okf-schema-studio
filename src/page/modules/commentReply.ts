/**
 * The typed reply of the thread popover (commentThreads.ts), kept as a draft (commentDrafts.ts): its
 * sending, its answers, and what the popover shows once its thread is gone, which is the text,
 * "Select again" and Cancel.
 */

import { COMMENT_THREAD_REMOVED_ALERT } from "../../core/protocol/commentMessages";
import type { CommentDraft, CommentDrafts } from "./commentDrafts";
import { commentAlert, commentButton, linesRect, REPLY_CANCEL, SELECT_AGAIN } from "./commentEditorParts";
import { POPOVER } from "./commentPlan";
import { MAX_TEXT } from "./commentThreadData";

export const REPLY_INPUT = "data-okf-comment-reply-input";
export const REPLY_SEND = "data-okf-comment-reply-send";
const ANSWER_TIMEOUT_MS = 15000;

/** The thread a reply is typed for: the host's ID and the lines it stands on. */
export interface ReplyThread {
  threadId: string;
  line: number;
  endLine: number;
}

export function createCommentReplies(
  document: Document,
  window: Window & typeof globalThis,
  options: {
    drafts: CommentDrafts;
    send?: (threadId: string, body: string, boxId: string) => void;
    repaint(): void;
  },
) {
  const { drafts } = options;
  // The replies whose answer is waited for now; after the timeout a late answer still counts.
  const timers = new Map<string, number>();

  const stopWaiting = (draft: CommentDraft): void => {
    window.clearTimeout(timers.get(draft.boxId));
    timers.delete(draft.boxId);
  };

  const wait = (draft: CommentDraft): void => {
    stopWaiting(draft);
    timers.set(draft.boxId, window.setTimeout(() => {
      timers.delete(draft.boxId);
      if (draft.sent === undefined) return;
      draft.error = "No answer from the editor. Your text is kept: try Reply again.";
      drafts.save(draft);
      options.repaint();
    }, ANSWER_TIMEOUT_MS));
  };

  const pending = (threadId: string): boolean => {
    const draft = drafts.replyTo(threadId);
    return draft?.sent !== undefined && timers.has(draft.boxId);
  };

  /** The text of the reply box changed; nothing is kept for a box nothing was typed in. */
  const typed = (thread: ReplyThread, text: string): CommentDraft | undefined => {
    const held = drafts.replyTo(thread.threadId);
    if (!held && text.trim() === "") return undefined;
    const draft = held ?? drafts.create("reply", { ...thread });
    draft.text = text;
    if (thread.line > 0) Object.assign(draft, { line: thread.line, endLine: thread.endLine });
    drafts.save(draft);
    return draft;
  };

  const send = (thread: ReplyThread, text: string): boolean => {
    const body = text.trim();
    if (body === "" || body.length > MAX_TEXT || !options.send || pending(thread.threadId)) return false;
    const draft = typed(thread, text)!;
    delete draft.error;
    draft.sent = body;
    draft.hosted = true;
    drafts.save(draft);
    wait(draft);
    options.send(thread.threadId, body, draft.boxId);
    return true;
  };

  /** A popover opened on a reply whose answer is still to come waits for it. */
  const resume = (draft: CommentDraft): void => {
    if (draft.sent !== undefined && !timers.has(draft.boxId)) wait(draft);
  };

  /** The waiting reply a `previewCommentResult` answers. */
  const answeredBy = (message: { threadId?: unknown; boxId?: unknown }): CommentDraft | undefined =>
    drafts.replies().find((draft) => draft.sent !== undefined
      && (message.boxId === undefined ? draft.threadId === message.threadId : draft.boxId === message.boxId));

  const discard = (threadId: string): void => {
    const draft = drafts.replyTo(threadId);
    if (!draft) return;
    stopWaiting(draft);
    drafts.drop(draft);
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** A new list of threads: a thread that comes back after it was gone takes its reply back. */
  const posted = (threadIds: ReadonlySet<string>): void => {
    for (const draft of drafts.replies()) {
      if (!threadIds.has(draft.threadId!)) draft.absent = true;
      else if (draft.absent) {
        delete draft.absent;
        delete draft.conflict;
      } else continue;
      drafts.save(draft);
    }
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
  /** The popover of a reply whose thread is gone: the text, why, "Select again" and Cancel. */
  const gone = (draft: CommentDraft): Element => {
    const root = document.createElement("div");
    root.setAttribute(POPOVER, draft.threadId!);
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Comment thread");
    const reply = document.createElement("div");
    reply.setAttribute("data-okf-comment-reply", "true");
    const input = document.createElement("textarea");
    input.setAttribute(REPLY_INPUT, "true");
    input.setAttribute("maxlength", String(MAX_TEXT));
    input.setAttribute("rows", "2");
    input.setAttribute("aria-label", "Reply to this thread");
    input.setAttribute("placeholder", "Reply");
    (input as HTMLTextAreaElement).value = draft.text;
    reply.appendChild(input);
    root.appendChild(reply);
    const waiting = pending(draft.threadId!);
    // While the answer is still to come, nothing says yet that the reply was not sent.
    if (!waiting) root.appendChild(commentAlert(document, draft.conflict ?? COMMENT_THREAD_REMOVED_ALERT));
    const actions = document.createElement("div");
    actions.setAttribute("data-okf-comment-actions", "true");
    const again = commentButton(document, "Select again", SELECT_AGAIN);
    if (waiting) again.setAttribute("disabled", "true");
    actions.appendChild(again);
    actions.appendChild(commentButton(document, "Cancel", REPLY_CANCEL));
    root.appendChild(actions);
    return root;
  };

  /** Where the popover of a thread without a place goes: by the lines the thread was on. */
  const anchor = (thread: { line?: number; endLine?: number }): Element => {
    const rect = linesRect(document, thread.line ?? 1, thread.endLine ?? thread.line ?? 1);
    return { getBoundingClientRect: rect } as unknown as Element;
  };

  return { pending, typed, send, resume, answeredBy, stopWaiting, discard, posted, gone, anchor };
}
