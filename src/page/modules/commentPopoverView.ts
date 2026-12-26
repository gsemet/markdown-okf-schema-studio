/**
 * The elements of the thread popover (commentThreads.ts) and its place in the window. Thread content
 * is untrusted: every string goes through `textContent` or `setAttribute`, never as markup.
 */

import type { PageCommentThread } from "./commentThreadData";
import { MAX_TEXT } from "./commentThreadData";
import { floatingTop } from "./commentEditorBehaviour";
import { commentButton } from "./commentEditorParts";
import { POPOVER } from "./commentPlan";
import { REPLY_INPUT, REPLY_SEND } from "./commentReply";

export const ACTIONS = "data-okf-comment-thread-actions";
const ACTION_ERROR = "data-okf-comment-action-error";

const formatDate = (iso: string): string => {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  try {
    return new Date(time).toLocaleString();
  } catch {
    return iso;
  }
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-013
// @implements_req SwRS-MDOKFSTUDIO-TRUST-001
/** The popover of `thread`: its state, its messages, the row of its actions and its reply box. */
export function buildThreadPopover(
  document: Document, thread: PageCommentThread, parts: { actions: boolean; reply: boolean; typed: string },
): Element {
  const root = document.createElement("div");
  root.setAttribute(POPOVER, thread.id);
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Comment thread");
  if (thread.resolved) root.setAttribute("data-okf-comment-resolved", "true");
  if (thread.resolved) {
    const state = document.createElement("div");
    state.setAttribute("data-okf-comment-state", "resolved");
    state.textContent = "Resolved";
    root.appendChild(state);
  }
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-060
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-071
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-090
  if (thread.targetNotFound) {
    const line = document.createElement("div");
    line.setAttribute("data-okf-comment-target", "not-found");
    line.textContent = {
      image: "Target not found: the framed image is no longer here.",
      code: "Target not found: the commented passage is no longer in this code block.",
      diagram: "Target not found: the commented element is no longer in this diagram.",
    }[thread.target?.kind ?? "code"];
    root.appendChild(line);
  }
  for (const comment of thread.comments) {
    const item = document.createElement("div");
    item.setAttribute("data-okf-comment-entry", "true");
    const head = document.createElement("div");
    head.setAttribute("data-okf-comment-head", "true");
    const author = document.createElement("strong");
    author.textContent = comment.author;
    const date = document.createElement("span");
    date.textContent = formatDate(comment.createdAt);
    head.appendChild(author);
    head.appendChild(date);
    const body = document.createElement("div");
    body.setAttribute("data-okf-comment-body", "true");
    body.textContent = comment.body;
    item.appendChild(head);
    item.appendChild(body);
    root.appendChild(item);
  }
  if (parts.actions) {
    const row = document.createElement("div");
    row.setAttribute(ACTIONS, "true");
    root.appendChild(row);
  }
  if (parts.reply) {
    const reply = document.createElement("div");
    reply.setAttribute("data-okf-comment-reply", "true");
    const input = document.createElement("textarea");
    input.setAttribute(REPLY_INPUT, "true");
    input.setAttribute("maxlength", String(MAX_TEXT));
    input.setAttribute("rows", "2");
    input.setAttribute("aria-label", "Reply to this thread");
    input.setAttribute("placeholder", "Reply");
    if (parts.typed !== "") (input as HTMLTextAreaElement).value = parts.typed;
    reply.appendChild(input);
    reply.appendChild(commentButton(document, "Reply", REPLY_SEND));
    root.appendChild(reply);
  }
  return root;
}

/** Fills the row of the actions: Resolve / Reopen and Delete, or the Delete question, and an alert. */
export function paintThreadActions(
  document: Document,
  row: Element,
  state: { confirming: boolean; busy: boolean; resolve: boolean; remove: boolean; resolved: boolean; message: string },
): void {
  const button = (label: string, attribute: string): Element => {
    const element = commentButton(document, label, attribute);
    if (state.busy) element.setAttribute("disabled", "true");
    return element;
  };
  row.textContent = "";
  if (state.confirming) {
    const ask = document.createElement("span");
    ask.setAttribute("data-okf-comment-confirm", "true");
    ask.textContent = "Delete thread?";
    row.appendChild(ask);
    row.appendChild(button("Yes", "data-okf-comment-delete-yes"));
    row.appendChild(button("No", "data-okf-comment-delete-no"));
  } else {
    if (state.resolve) row.appendChild(button(state.resolved ? "Reopen" : "Resolve", "data-okf-comment-resolve"));
    if (state.remove) row.appendChild(button("Delete", "data-okf-comment-delete"));
  }
  if (state.message !== "") {
    const line = document.createElement("div");
    line.setAttribute(ACTION_ERROR, "true");
    line.setAttribute("role", "alert");
    line.textContent = state.message;
    row.appendChild(line);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-037
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-072
/**
 * Puts the popover next to `target`, inside the window. `framing`: the picture whose frames can be
 * changed; it is left whole within reach, the popover going beside it, else above or below it.
 */
export function positionPopover(
  window: Window & typeof globalThis,
  popover: Element,
  target: Element,
  framing: { left: number; top: number; right: number; bottom: number } | undefined,
): void {
  const rectangle = framing ?? target.getBoundingClientRect();
  const width = Math.min(360, Math.max(200, (window.innerWidth || 800) - 16));
  const beside = framing !== undefined && framing.right + 8 + width <= (window.innerWidth || 800);
  const left = beside ? framing.right + 8
    : Math.max(8, Math.min(rectangle.left, (window.innerWidth || 800) - width - 8));
  const style = (popover as HTMLElement).style;
  // Before the height is read: it depends on the width.
  style.setProperty("width", `${width}px`);
  style.setProperty("left", `${left}px`);
  style.setProperty("max-height", "");
  if (framing && !beside) {
    // Room above or below the picture that the popover can scroll in: it does not cover the picture.
    const room = Math.max(framing.top, (window.innerHeight || 600) - framing.bottom) - 14;
    if (room >= 96 && (popover.getBoundingClientRect?.().height ?? 0) > room) style.setProperty("max-height", `${room}px`);
  }
  const viewport = window.innerHeight || 600;
  // Beside a picture in view, it goes up as far as it takes to stay inside the window.
  const top = beside && rectangle.bottom >= 0 && rectangle.top <= viewport
    ? Math.max(8, Math.min(rectangle.top, viewport - (popover.getBoundingClientRect?.().height ?? 0) - 8))
    : floatingTop(popover, rectangle, viewport);
  style.setProperty("top", `${top}px`);
}
