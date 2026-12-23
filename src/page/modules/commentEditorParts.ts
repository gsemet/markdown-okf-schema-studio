/** Elements and places the comment box and the thread popover share. */

/** "Select again": the text waits for the next comment box. */
export const SELECT_AGAIN = "data-okf-comment-select-again";
/** The Cancel of a popover whose thread is gone. */
export const REPLY_CANCEL = "data-okf-comment-reply-cancel";
/** The Comments button of the toolbar (commentsToggle.ts): a press on it is not a press outside. */
export const COMMENTS_TOGGLE = "data-sphinx-preview-comments-toggle";

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function commentButton(document: Document, label: string, attribute: string): Element {
  const element = document.createElement("button");
  element.setAttribute("type", "button");
  element.setAttribute(attribute, "true");
  element.textContent = label;
  return element;
}

export function commentAlert(document: Document, text: string): Element {
  const line = document.createElement("div");
  line.setAttribute("data-okf-comment-error", "true");
  line.setAttribute("role", "alert");
  line.textContent = text;
  return line;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/**
 * Where the source lines `line` to `endLine` are shown now: the innermost mapped block of each line,
 * else the last one before it.
 */
export function linesRect(document: Document, line: number, endLine: number): () => Rect {
  const blockOf = (at: number): Element | undefined => {
    let inner: Element | undefined;
    let size = Number.POSITIVE_INFINITY;
    let before: Element | undefined;
    for (const element of Array.from(document.querySelectorAll("[data-line]"))) {
      const start = Number(element.getAttribute("data-line"));
      const end = Math.max(start, Number(element.getAttribute("data-end-line")) || start);
      if (start <= at && at <= end && end - start <= size) {
        inner = element;
        size = end - start;
      } else if (end < at) before = element;
    }
    return inner ?? before;
  };
  let first: Element | undefined;
  let last: Element | undefined;
  return () => {
    if (!first?.isConnected || !last?.isConnected) {
      first = blockOf(line);
      last = blockOf(endLine) ?? first;
    }
    if (!first || !last) return { left: 8, top: 8, right: 328, bottom: 8 };
    const top = first.getBoundingClientRect();
    return { left: top.left, top: top.top, right: top.right, bottom: last.getBoundingClientRect().bottom };
  };
}
