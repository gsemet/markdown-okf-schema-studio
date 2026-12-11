/**
 * Moving the target of a comment on a code block: the grips at both ends of the highlight of the open
 * thread, and the "Set target" button of a selection in a code block. Both send the thread ID and the
 * new target to the host, which writes the document; the page only previews a dragged end.
 */

import { codeTargetAt, type CodeTarget } from "../../core/comments/codeTarget";
import { MAX_BODY_LENGTH } from "../../core/comments/commentModel";
import { caretOffset, codePassage, codesBetween, codeText } from "./codeSelection";
import { MARK } from "./commentPlan";
import { codeTarget, type PageCodeTarget, type PageCommentThread } from "./commentThreadData";

/** The attributes of the two elements the page adds; the export and a copy leave them out. */
export const GRIP = "data-okf-comment-grip";
export const RETARGET = "data-okf-comment-retarget";
/** On `<html>` while a grip is dragged: the pointer then reaches the code under the popover. */
const DRAGGING = "data-okf-grip-dragging";
const CONTENT_ID = "sphinx-myst-preview-content";
const ANSWER_TIMEOUT_MS = 15000;
// A click collapses the selection before a second click selects a word: the thread is kept that long.
const FORGET_MS = 500;
// Where "Set target" sits beside the Comment button, whose left it is given.
const GAP = 6;
const COMMENT_WIDTH = 90;
const ROOM_ON_THE_LEFT = 120;

type End = "start" | "end";

/** A grip in the page, and the two halves of the text node it cut, if it cut one. */
interface Grip {
  element: Element;
  cut?: { head: Node; tail: Node };
}

const textNodes = (node: Node): Node[] =>
  (node.nodeType === 3 ? [node] : Array.from(node.childNodes).flatMap(textNodes));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
/**
 * Puts a grip in `code` before the character at offset `at` (`start`), or after the character before
 * it (`end`), whatever highlight holds that character; at an end of a highlight, outside it.
 */
function putGrip(document: Document, code: Element, end: End, at: number): Grip | undefined {
  let passed = 0;
  for (const node of textNodes(code)) {
    const value = node.nodeValue ?? "";
    const index = at - passed;
    passed += value.length;
    if (end === "start" ? index >= value.length : index > value.length) continue;
    const element = document.createElement("span");
    element.setAttribute(GRIP, end);
    element.setAttribute("aria-hidden", "true");
    const parent = node.parentNode as Element;
    if (index > 0 && index < value.length) {
      const tail = document.createTextNode(value.slice(index));
      node.nodeValue = value.slice(0, index);
      parent.insertBefore(tail, node.nextSibling);
      parent.insertBefore(element, tail);
      return { element, cut: { head: node, tail } };
    }
    const edge = end === "start" ? !node.previousSibling : !node.nextSibling;
    const beside = edge && parent.hasAttribute(MARK) ? parent : node;
    beside.parentNode!.insertBefore(element, end === "start" ? beside : beside.nextSibling);
    return { element };
  }
  return undefined;
}

// An offset between the two halves of a character outside the BMP moves out of it.
const insidePair = (text: string, at: number): boolean =>
  /[\udc00-\udfff]/u.test(text.charAt(at)) && /[\ud800-\udbff]/u.test(text.charAt(at - 1));
const before = (text: string, at: number): number => (insidePair(text, at) ? at - 1 : at);
const after = (text: string, at: number): number => (insidePair(text, at) ? at + 1 : at);
const within = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
/**
 * The passage [from, to) of `text`, the content of a code block, once `end` is dragged to the offset
 * `at`: it stays in the block, holds one character or more and 10 000 UTF-16 code units or fewer,
 * and the dragged end does not sit on a line break.
 */
export function draggedPassage(text: string, from: number, to: number, end: End, at: number): { from: number; to: number } {
  if (end === "start") {
    const last = before(text, to - 1);
    let next = within(after(text, at), after(text, Math.max(0, to - MAX_BODY_LENGTH)), last);
    while (next < last && text[next] === "\n") next += 1;
    return { from: next, to };
  }
  const first = after(text, from + 1);
  let next = within(after(text, at), first, before(text, Math.min(text.length, from + MAX_BODY_LENGTH)));
  while (next > first && text[next - 1] === "\n") next -= 1;
  return { from, to: next };
}

export function installCodeRetarget(
  document: Document,
  window: Window & typeof globalThis,
  deps: {
    /** Absent on a preview that cannot write: nothing is offered. */
    send?: (threadId: string, target: CodeTarget) => void;
    thread(key: string): PageCommentThread | undefined;
    /** The thread whose popover is open. */
    openId(): string | undefined;
    hidden(): boolean;
    /** Places the threads again, each through `shown`, `dragged` first, and keeps the popover. */
    replace(): void;
    /** What a grip waits for, or was refused, changed: the popover is painted again. */
    repaint(): void;
  },
): {
  /** The thread as the page shows it: at the dragged place until the host answers. */
  shown(thread: PageCommentThread): PageCommentThread;
  /** The thread shown at a dragged place: it takes its text before the others, so it is all highlighted. */
  dragged(): string | undefined;
  clearGrips(): void;
  paintGrips(): void;
  /** The selection the Comment button is shown for (`left` and `top` are the button's), or none. */
  selected(at?: { range: Range; left: number; top: number }): void;
  /** Shows, moves or removes "Set target" after the threads or the popover changed. */
  paint(): void;
  /** The popover opened: "Set target" applies to its thread. */
  opened(): void;
  /** The popover closes; `why` is absent when it is only built again. */
  closed(threadId: string | undefined, why?: string): void;
  /** Drops a drag without sending; false when none was running. */
  cancelDrag(): boolean;
  pending(key: string | undefined): boolean;
  /** Why the last drag of a grip of the thread changed nothing. */
  alert(key: string | undefined): string;
  dismiss(): void;
  result(message: { threadId?: unknown; ok?: unknown; reason?: unknown }): boolean;
} {
  type Place = { from: number; to: number };
  /** A dragged passage of a thread, shown while its thread still holds the passage it had. */
  let moved: { key: string; was: Place; now: Place } | undefined;
  let drag: { key: string; end: End; code: Element; block: number } | undefined;
  let pending: { key: string; hostId: string; grip: boolean; timer?: number } | undefined;
  let refused: { key: string; grip: boolean; reason: string } | undefined;
  let grips: Grip[] = [];
  let control: Element | undefined;
  let selection: { range: Range; left: number; top: number } | undefined;
  // The thread of the popover a press outside closed: "Set target" stays offered for it.
  let kept: string | undefined;
  let forgetting: number | undefined;
  let pressed = false;
  let swallow = false;

  const shownTarget = (key: string): PageCodeTarget | undefined => {
    const thread = deps.thread(key);
    return thread && codeTarget(thread);
  };
  const samePlace = (target: PageCodeTarget | undefined, place: Place): boolean =>
    target?.from === place.from && target.to === place.to;

  const shown = (thread: PageCommentThread): PageCommentThread =>
    (moved && thread.id === moved.key && samePlace(codeTarget(thread), moved.was)
      ? { ...thread, target: { ...codeTarget(thread)!, ...moved.now } } : thread);

  const waiting = (): boolean => pending?.timer !== undefined;

  // The last grip first: it may have cut a half of the text the first one cut.
  const clearGrips = (): void => {
    for (const { element, cut } of grips.reverse()) {
      element.remove();
      if (!cut || cut.head.nextSibling !== cut.tail) continue;
      cut.head.nodeValue = (cut.head.nodeValue ?? "") + (cut.tail.nodeValue ?? "");
      cut.tail.parentNode!.removeChild(cut.tail);
    }
    grips = [];
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
  // Grips only where the markers wrap the code block itself, on a found target, popover open.
  const paintGrips = (): void => {
    clearGrips();
    const key = deps.openId();
    const thread = key === undefined ? undefined : deps.thread(key);
    if (!deps.send || deps.hidden() || !thread || thread.retarget !== "codeBlock" || thread.orphaned === true
      || thread.targetNotFound || codeTarget(thread)?.from === undefined) return;
    const place = codeTarget(shown(thread))!;
    const content = document.getElementById?.(CONTENT_ID) ?? document.body;
    const code = codesBetween(content, thread.id)[place.block - 1];
    if (!code) return;
    // At the ends of the passage itself: an earlier thread can highlight a part of it.
    for (const [end, at] of [["start", place.from!], ["end", place.to!]] as const) {
      const grip = putGrip(document, code, end, at);
      if (grip) grips.push(grip);
    }
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-242
  /** The target "Set target" would send for the selection, and its thread; none when not offered. */
  const offer = (): { thread: PageCommentThread; target: CodeTarget } | undefined => {
    const key = deps.openId() ?? kept;
    const thread = key === undefined ? undefined : deps.thread(key);
    if (!deps.send || !selection || deps.hidden() || !thread?.retarget || thread.orphaned === true) return undefined;
    const content = document.getElementById?.(CONTENT_ID) ?? null;
    const passage = codePassage(selection.range, window.getSelection?.()?.toString() ?? "", content);
    if (!passage) return undefined;
    const block = codesBetween(content ?? document.body, thread.id).indexOf(passage.code) + 1;
    return block < 1 ? undefined : { thread, target: { ...passage.target, block } };
  };

  const alertLine = (): void => {
    if (!control) return;
    let line = control.querySelector("[data-okf-comment-error]");
    if (!refused || refused.grip) {
      line?.remove();
      return;
    }
    if (!line) {
      line = document.createElement("div");
      line.setAttribute("data-okf-comment-error", "true");
      line.setAttribute("role", "alert");
      control.appendChild(line);
    }
    line.textContent = refused.reason;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-242
  // The button stays while its answer is awaited and while its refusal shows, whatever the selection.
  const paint = (): void => {
    const offered = offer() !== undefined;
    const answering = (waiting() && !pending!.grip) || (refused?.grip === false && !deps.hidden());
    if (!offered && !answering) {
      control?.remove();
      control = undefined;
      if (refused && !refused.grip) refused = undefined;
      return;
    }
    let button = control?.querySelector("button");
    if (!control || !button) {
      control = document.createElement("div");
      control.setAttribute(RETARGET, "true");
      button = document.createElement("button");
      button.setAttribute("type", "button");
      button.textContent = "Set target";
      control.appendChild(button);
      document.body.appendChild(control);
    }
    if (waiting() || !offered) button.setAttribute("disabled", "true");
    else button.removeAttribute("disabled");
    alertLine();
    if (!selection) return;
    const room = selection.left >= ROOM_ON_THE_LEFT;
    const style = (control as HTMLElement).style;
    style.setProperty("left", `${room ? selection.left - GAP : selection.left + COMMENT_WIDTH + GAP}px`);
    style.setProperty("top", `${selection.top}px`);
    style.setProperty("transform", room ? "translateX(-100%)" : "none");
  };

  const fail = (reason: string): void => {
    refused = { key: pending!.key, grip: pending!.grip, reason };
    if (pending!.grip) {
      moved = undefined;
      deps.replace();
      deps.repaint();
    }
    paint();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-242
  const send = (thread: PageCommentThread, target: CodeTarget, grip: boolean): void => {
    const mine = { key: thread.id, hostId: thread.hostId ?? thread.id, grip, timer: undefined as number | undefined };
    mine.timer = window.setTimeout(() => {
      if (pending !== mine) return;
      mine.timer = undefined;
      fail("No answer from the editor. Nothing changed here: try again.");
    }, ANSWER_TIMEOUT_MS);
    pending = mine;
    refused = undefined;
    deps.send!(mine.hostId, target);
    deps.repaint();
    paint();
  };

  const stopDrag = (): void => {
    drag = undefined;
    document.documentElement?.removeAttribute(DRAGGING);
    // The click that follows a release is not a click on the highlight under the pointer.
    swallow = true;
    window.setTimeout(() => { swallow = false; }, 0);
  };

  const cancelDrag = (): boolean => {
    if (!drag) return false;
    stopDrag();
    if (moved) {
      moved = undefined;
      deps.replace();
    }
    return true;
  };

  const startDrag = (grip: Element): void => {
    const key = deps.openId();
    const thread = key === undefined ? undefined : deps.thread(key);
    const target = thread && codeTarget(thread);
    const code = grip.closest("code");
    if (!thread || !code || waiting() || target?.from === undefined || target.to === undefined) return;
    const place = { from: target.from, to: target.to };
    drag = { key: thread.id, end: grip.getAttribute(GRIP) === "start" ? "start" : "end", code, block: target.block };
    moved = { key: thread.id, was: place, now: place };
    document.documentElement?.setAttribute(DRAGGING, "true");
  };

  // The offset in the block of the character under the pointer; above it its start, below it its end.
  const offsetAt = (code: Element, x: number, y: number): number | undefined => {
    const box = code.getBoundingClientRect();
    if (y < box.top) return 0;
    if (y > box.bottom) return codeText(code).length;
    const at = within(x, box.left + 1, box.right - 1);
    const from = document as unknown as {
      caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?(x: number, y: number): Range | null;
    };
    if (typeof from.caretPositionFromPoint === "function") {
      const caret = from.caretPositionFromPoint(at, y);
      return caret ? caretOffset(code, caret.offsetNode, caret.offset) : undefined;
    }
    const caret = from.caretRangeFromPoint?.(at, y);
    return caret ? caretOffset(code, caret.startContainer, caret.startOffset) : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
  const dragTo = (x: number, y: number): void => {
    if (!drag || !moved) return;
    const at = offsetAt(drag.code, x, y);
    if (at === undefined) return;
    const next = draggedPassage(codeText(drag.code), moved.now.from, moved.now.to, drag.end, at);
    if (next.from === moved.now.from && next.to === moved.now.to) return;
    moved = { ...moved, now: next };
    deps.replace();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-241
  const release = (): void => {
    if (!drag || !moved) return;
    const { key, code, block } = drag;
    const thread = deps.thread(key);
    stopDrag();
    const { was, now } = moved;
    if (!thread || (now.from === was.from && now.to === was.to)) {
      moved = undefined;
      deps.replace();
      return;
    }
    send(thread, codeTargetAt(codeText(code), block, now.from, now.to), true);
  };

  const collapsed = (): boolean => {
    const current = window.getSelection?.();
    return !current || current.rangeCount === 0 || current.isCollapsed;
  };
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-242
  const forgetSoon = (): void => {
    if (kept === undefined) return;
    if (forgetting !== undefined) window.clearTimeout(forgetting);
    forgetting = window.setTimeout(() => {
      forgetting = undefined;
      if (pressed || !collapsed()) return;
      kept = undefined;
      paint();
    }, FORGET_MS);
  };

  const onElement = (event: Event, selector: string): Element | null =>
    (event.target instanceof Element ? event.target.closest(selector) : null);
  const stop = (event: Event): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  document.addEventListener("pointerdown", (event) => {
    const grip = onElement(event, `[${GRIP}]`);
    if (grip) {
      if (((event as PointerEvent).button ?? 0) !== 0) return;
      // No text selection starts, and no other handler of the page takes the press.
      stop(event);
      startDrag(grip);
    } else if (!onElement(event, `[${RETARGET}]`)) {
      pressed = true;
      // A press elsewhere dismisses the refusal of "Set target".
      if (refused && !refused.grip) {
        refused = undefined;
        paint();
      }
    }
  }, true);
  document.addEventListener("mousedown", (event) => {
    if (onElement(event, `[${GRIP}], [${RETARGET}]`)) event.preventDefault();
  }, true);
  document.addEventListener("pointermove", (event) => {
    const { clientX, clientY, buttons } = event as PointerEvent;
    // The button was released where the page heard nothing of it.
    if (buttons === 0) release();
    else dragTo(clientX, clientY);
  }, true);
  const released = (): void => {
    release();
    pressed = false;
    forgetSoon();
  };
  document.addEventListener("pointerup", released, true);
  document.addEventListener("mouseup", released, true);
  document.addEventListener("dragend", released, true);
  document.addEventListener("pointercancel", () => { cancelDrag(); pressed = false; }, true);
  window.addEventListener?.("blur", () => { cancelDrag(); pressed = false; });
  document.addEventListener("selectionchange", () => { if (!pressed) forgetSoon(); });
  document.addEventListener("click", (event) => {
    if (swallow || onElement(event, `[${GRIP}]`)) {
      swallow = false;
      stop(event);
      return;
    }
    if (!onElement(event, `[${RETARGET}]`)) return;
    stop(event);
    const found = onElement(event, "button") && !waiting() ? offer() : undefined;
    if (found) send(found.thread, found.target, false);
  }, true);
  document.addEventListener("dblclick", (event) => { if (onElement(event, `[${GRIP}]`)) stop(event); }, true);

  return {
    shown,
    dragged: () => (moved && samePlace(shownTarget(moved.key), moved.was) ? moved.key : undefined),
    clearGrips,
    paintGrips,
    selected(at) {
      selection = at;
      paint();
    },
    paint,
    opened() {
      kept = undefined;
      paintGrips();
      paint();
    },
    closed(threadId, why) {
      clearGrips();
      if (why === undefined) return;
      cancelDrag();
      refused = undefined;
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-218
      // A press outside keeps "Set target" offered for the thread; any other close ends it.
      kept = why.startsWith("pointerdown outside") || why === "discarded" ? threadId : undefined;
      paint();
    },
    cancelDrag,
    pending: (key) => waiting() && pending!.key === key,
    alert: (key) => (refused?.grip && refused.key === key ? refused.reason : ""),
    dismiss() {
      if (refused?.grip) refused = undefined;
    },
    result(message) {
      if (!pending || message.threadId !== pending.hostId) return false;
      if (pending.timer !== undefined) window.clearTimeout(pending.timer);
      pending.timer = undefined;
      if (message.ok !== true) {
        fail(typeof message.reason === "string" && message.reason !== ""
          ? message.reason.slice(0, 500) : "The change was not saved.");
        pending = undefined;
        return true;
      }
      const { grip, key } = pending;
      pending = undefined;
      refused = undefined;
      if (grip) {
        // The highlight stays where it was dragged until the threads are posted again.
        const thread = deps.thread(key);
        if (thread && moved && samePlace(codeTarget(thread), moved.was)) thread.target = { ...codeTarget(thread)!, ...moved.now };
        moved = undefined;
        deps.repaint();
      } else {
        window.getSelection?.()?.removeAllRanges?.();
        selection = undefined;
        kept = undefined;
      }
      paint();
      return true;
    },
  };
}
