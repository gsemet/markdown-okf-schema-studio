/**
 * The elements of the box a new comment is written in (commentCompose.ts): the quote, the text area
 * and Save / Cancel, or "Select again" / Cancel with an alert once the comment cannot be saved.
 */

import type { CommentDraft } from "./commentDrafts";
import { DISCARD } from "./commentEditorBehaviour";
import { commentAlert, commentButton, SELECT_AGAIN } from "./commentEditorParts";

export const BOX = "data-okf-comment-compose";
export const INPUT = "data-okf-comment-compose-input";
export const SAVE = "data-okf-comment-compose-save";
export const CANCEL = "data-okf-comment-compose-cancel";
export const MAX_BODY = 10000;

export function buildCommentBox(document: Document, draft: CommentDraft): { root: Element; actions: Element } {
  const root = document.createElement("div");
  root.setAttribute(BOX, "true");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "New comment");
  const quote = document.createElement("div");
  quote.setAttribute("data-okf-comment-quote", "true");
  quote.textContent = draft.quote ?? "";
  const input = document.createElement("textarea");
  input.setAttribute(INPUT, "true");
  input.setAttribute("maxlength", String(MAX_BODY));
  input.setAttribute("rows", "3");
  input.setAttribute("aria-label", "Comment");
  input.setAttribute("placeholder", "Write a comment");
  (input as HTMLTextAreaElement).value = draft.text;
  const actions = document.createElement("div");
  actions.setAttribute("data-okf-comment-actions", "true");
  actions.appendChild(commentButton(document, "Save", SAVE));
  actions.appendChild(commentButton(document, "Cancel", CANCEL));
  root.appendChild(quote);
  root.appendChild(input);
  root.appendChild(actions);
  return { root, actions };
}

/** The alert of the box, over its buttons (over the question while it replaces them); "" takes it away. */
export function setBoxAlert(document: Document, root: Element, actions: Element, text: string): void {
  let line = root.querySelector("[data-okf-comment-error]");
  if (text === "") {
    line?.remove();
    return;
  }
  if (!line) {
    line = commentAlert(document, text);
    root.insertBefore(line, actions.parentNode === root ? actions : root.querySelector(`[${DISCARD}]`));
  }
  line.textContent = text;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/** What the answers received say: "Select again" takes the place of Save once it cannot be saved. */
export function paintCommentBox(document: Document, root: Element, actions: Element, draft: CommentDraft): void {
  const save = actions.querySelector(`[${SAVE}]`);
  if (draft.conflict !== undefined && save) {
    actions.insertBefore(commentButton(document, "Select again", SELECT_AGAIN), save);
    save.remove();
  }
  setBoxAlert(document, root, actions, draft.conflict ?? draft.error ?? "");
}
