import type { TextRetarget } from "../../core/comments/textRetarget";
import { MARK } from "./commentPlan";
import type { PageCommentThread } from "./commentThreadData";
import { after, ANSWER_TIMEOUT_MS, before, installGripDrag, within } from "./gripDrag";
import { selectionBetween } from "./selectionBetween";
import { pointAfter, pointBefore, textBlockOf, textUnits, unitIndexAt, visibleAt, type TextUnits } from "./textUnits";

/**
 * Dragging the start or the end of a comment written on text (CR 629). A thread whose markers hold the
 * text of one block (`retarget: "text"`) shows two grips, one at each end of its highlight, while the
 * pointer is on the highlight or on a grip, while its popover is open and while its highlight has the
 * keyboard focus. A drag moves one grip to the character under the pointer, in the same block of text
 * and never past the other end; the highlight follows the pointer (the plan takes the dragged passage
 * instead of the markers, `commentPlan.ts`); the release sends the new passage once, as the selection
 * of a new comment, and the host moves the two markers. The grips are elements of their own, laid over
 * the content: no text node of the page is split, and the text, the layout and the focus do not change.
 * Escape drops a drag. Nothing is offered while the preview cannot write, the Studio is read-only or
 * the comments are hidden. The pointer plumbing and the wait for the answer are those of
 * `codeRetarget.ts` (`gripDrag.ts`).
 */

export const TEXT_GRIP = "data-okf-comment-text-grip";
const DRAGGING = "data-okf-comment-text-dragging";
const NO_ANSWER = "No answer from the editor. Nothing changed here: try again.";
const NOT_PLACED = "The comment cannot be placed here.";

type End = "start" | "end";
type Place = { from: number; to: number };
interface Grip {
  element: HTMLElement;
  end: End;
  key: string;
}

export function installTextRetarget(
  document: Document,
  window: Window & typeof globalThis,
  deps: {
    /** Absent on a preview that cannot write: nothing is offered. */
    send?: (threadId: string, target: TextRetarget) => void;
    thread(key: string): PageCommentThread | undefined;
    /** The thread whose popover is open. */
    openId(): string | undefined;
    hidden(): boolean;
    /** The Studio is read-only now. */
    readOnly(): boolean;
    /** The reply box of the open popover holds a typed reply. */
    typedReply(): boolean;
    /** Opens the popover of a thread, instead of the one that is open. */
    openThread(key: string): void;
    /** Places the threads again, each through `shown`, `dragged` first, and keeps the popover. */
    replace(): void;
    /** What a grip waits for, or was refused, changed: the popover is painted again. */
    repaint(): void;
    hostId(key: string): string;
  },
): {
  /** The thread as the page shows it: at the dragged passage until the host answers. */
  shown(thread: PageCommentThread): PageCommentThread;
  /** The thread shown at a dragged passage: it takes its text before the others. */
  dragged(): string | undefined;
  clearGrips(): void;
  paintGrips(): void;
  /** Drops a drag without sending; false when none was running. */
  cancelDrag(): boolean;
  pending(key: string | undefined): boolean;
  /** Why the last drag of a grip of the thread changed nothing. */
  alert(key: string | undefined): string;
  dismiss(): void;
  /** The popover closes; `why` is absent when it is only built again. */
  closed(threadId: string | undefined, why?: string): void;
  /** The host posted the threads. */
  threadsPosted(): void;
  /** The Studio mode changed. */
  modeChanged(): void;
  result(message: { threadId?: unknown; ok?: unknown; reason?: unknown; unchanged?: unknown }): boolean;
} {
  let grips: Grip[] = [];
  let drag: { key: string; end: End; block: Element; was: Place } | undefined;
  /** The dragged passage, shown from the first move until the answer (and the post that follows it). */
  let moved: { key: string; block: Element; was: Place; now: Place; awaitingPost?: true } | undefined;
  let pending: { key: string; hostId: string; posted: boolean; timer?: number } | undefined;
  let refused: { key: string; reason: string } | undefined;
  let hovered: string | undefined;
  let focused: string | undefined;
  let pointerFocus = false;

  const waiting = (): boolean => pending?.timer !== undefined;
  const offered = (key: string | undefined): key is string => {
    const thread = key === undefined ? undefined : deps.thread(key);
    return !!deps.send && !deps.hidden() && !deps.readOnly() && thread?.retarget === "text" && thread.orphaned !== true;
  };
  const marksOf = (key: string): Element[] =>
    Array.from(document.querySelectorAll(`[${MARK}]`)).filter((mark) => mark.getAttribute(MARK) === key);

  /** The block of the highlight of `key`, its units, and its passage in them. */
  const passageOf = (key: string): { block: Element; found: TextUnits; at: Place } | undefined => {
    const marks = marksOf(key);
    const block = textBlockOf(marks[0] ?? null);
    if (!block || marks.some((mark) => textBlockOf(mark) !== block)) return undefined;
    const found = textUnits(block);
    const unitOf = (mark: Element, last: boolean) => {
      const inside = found.units.filter((unit) => (unit.kind === "text" ? mark.contains(unit.node) : unit.element === mark));
      return inside[last ? inside.length - 1 : 0];
    };
    const first = unitOf(marks[0]!, false);
    const last = unitOf(marks[marks.length - 1]!, true);
    if (!first || !last) return undefined;
    return { block, found, at: { from: first.at, to: last.at + (last.kind === "text" ? last.node.length : 1) } };
  };

  const clearGrips = (): void => {
    for (const { element } of grips) element.remove();
    grips = [];
  };

  /** Where the edge of a highlight is: the left of its first character, the right of its last, or of a picture. */
  const edgeRect = (key: string, end: End): { left: number; top: number; height: number } | undefined => {
    const marks = marksOf(key);
    const mark = end === "start" ? marks[0] : marks[marks.length - 1];
    if (!mark) return undefined;
    const nodes: Text[] = [];
    const gather = (node: Node): void => {
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3 && (child as Text).length > 0) nodes.push(child as Text);
        else if (child.nodeType === 1) gather(child);
      }
    };
    gather(mark);
    let rect: { left: number; right: number; top: number; height: number } | undefined;
    if (nodes.length === 0) {
      rect = mark.getBoundingClientRect();
    } else {
      const node = end === "start" ? nodes[0]! : nodes[nodes.length - 1]!;
      const range = document.createRange();
      const width = end === "start" ? after(node.data, 1) : node.length - before(node.data, node.length - 1);
      range.setStart(node, end === "start" ? 0 : node.length - width);
      range.setEnd(node, end === "start" ? width : node.length);
      const rects = range.getClientRects?.();
      rect = (rects && rects.length > 0 ? rects[0] : range.getBoundingClientRect?.()) as DOMRect | undefined;
    }
    if (!rect) return undefined;
    return { left: end === "start" ? rect.left : rect.right, top: rect.top, height: rect.height };
  };

  const placeGrip = (grip: Grip): void => {
    const rect = edgeRect(grip.key, grip.end);
    if (!rect) return;
    grip.element.style.setProperty("left", `${rect.left + (window.scrollX || 0)}px`);
    grip.element.style.setProperty("top", `${rect.top + (window.scrollY || 0)}px`);
    grip.element.style.setProperty("height", `${rect.height}px`);
  };

  /** The threads that show grips: the dragged one alone, else the open one, the hovered one, the focused one. */
  const wanted = (): string[] => {
    if (drag) return [drag.key];
    const keys = [deps.openId(), hovered, focused].filter(offered);
    return keys.filter((key, index) => keys.indexOf(key) === index && marksOf(key).length > 0);
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
  const paintGrips = (): void => {
    clearGrips();
    for (const key of wanted()) {
      for (const end of ["start", "end"] as const) {
        const element = document.createElement("span");
        element.setAttribute(TEXT_GRIP, end);
        element.setAttribute("aria-hidden", "true");
        document.body.appendChild(element);
        const grip = { element, end, key };
        grips.push(grip);
        placeGrip(grip);
      }
    }
  };

  const shown = (thread: PageCommentThread): PageCommentThread =>
    (moved && thread.id === moved.key && moved.block.isConnected !== false
      ? { ...thread, textRange: { block: moved.block, from: moved.now.from, to: moved.now.to } } : thread);

  /** The highlight goes back to the passage between the markers. */
  const back = (): void => {
    if (!moved) return;
    moved = undefined;
    deps.replace();
  };

  const caretAt = (x: number, y: number): { node: Node; offset: number } | undefined => {
    const doc = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const position = doc.caretPositionFromPoint?.(x, y);
    if (position) return { node: position.offsetNode, offset: position.offset };
    const range = doc.caretRangeFromPoint?.(x, y);
    return range ? { node: range.startContainer, offset: range.startOffset } : undefined;
  };

  // Installed below, once the handlers it calls exist.
  let gripDrag: ReturnType<typeof installGripDrag>;

  const fail = (key: string, reason: string): void => {
    refused = { key, reason };
    back();
    const open = deps.openId();
    // Another popover that holds a typed reply stays as it is: the alert shows when this one opens.
    if (open !== key && (open === undefined || !deps.typedReply())) deps.openThread(key);
    deps.repaint();
    paintGrips();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
  /** The passage the dragged end of `drag` takes when the pointer is at (x, y). */
  const dragTo = (x: number, y: number): void => {
    if (!drag || !moved) return;
    const { block } = drag;
    const found = textUnits(block);
    const caret = caretAt(x, y);
    if (!caret) return;
    const box = block.getBoundingClientRect();
    let at: number;
    if (!block.contains(caret.node)) {
      // In another block, another cell, or outside the text: the limit of the block on that side.
      at = y < box.top || (y <= box.bottom && x < box.left) ? found.own.from : found.own.to;
    } else {
      at = within(unitIndexAt(document, block, found, caret.node, caret.offset), found.own.from, found.own.to);
    }
    const { text } = found;
    let next: Place = moved.now;
    if (drag.end === "start") {
      let last = -1;
      for (let index = moved.now.to - 1; index >= found.own.from; index -= 1) {
        const start = before(text, index);
        if (visibleAt(found, start)) { last = start; break; }
      }
      if (last >= 0) next = { from: within(before(text, at), found.own.from, last), to: moved.now.to };
    } else {
      let first = -1;
      for (let index = moved.now.from; index < found.own.to; index += 1) {
        if (visibleAt(found, index)) { first = index + (text.codePointAt(index)! > 0xffff ? 2 : 1); break; }
      }
      if (first >= 0) next = { from: moved.now.from, to: within(after(text, at), first, found.own.to) };
    }
    if (next.from === moved.now.from && next.to === moved.now.to) return;
    moved = { ...moved, now: next };
    deps.replace();
    paintGrips();
  };

  const stopDrag = (): void => {
    drag = undefined;
    gripDrag.end();
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
  const release = (): void => {
    if (!drag || !moved) return;
    const { key, block } = drag;
    stopDrag();
    const { was, now } = moved;
    if (now.from === was.from && now.to === was.to) {
      back();
      paintGrips();
      return;
    }
    const found = textUnits(block);
    const first = pointBefore(found, now.from);
    const last = pointAfter(found, now.to - 1);
    const selection = first && last ? selectionBetween(document, first, last) : undefined;
    if (!selection || !deps.send || !deps.thread(key)) {
      back();
      paintGrips();
      return;
    }
    const mine = { key, hostId: deps.hostId(key), posted: false, timer: undefined as number | undefined };
    mine.timer = window.setTimeout(() => {
      if (pending !== mine) return;
      mine.timer = undefined;
      fail(key, NO_ANSWER);
    }, ANSWER_TIMEOUT_MS);
    pending = mine;
    refused = undefined;
    deps.send(mine.hostId, { kind: "text", selection });
    deps.repaint();
    paintGrips();
  };

  const cancelDrag = (): boolean => {
    if (!drag) return false;
    stopDrag();
    back();
    paintGrips();
    return true;
  };

  const press = (element: Element): void => {
    const grip = grips.find((one) => one.element === element);
    if (!grip || waiting() || !offered(grip.key)) return;
    const found = passageOf(grip.key);
    if (!found) return;
    drag = { key: grip.key, end: grip.end, block: found.block, was: found.at };
    moved = { key: grip.key, block: found.block, was: found.at, now: found.at };
    refused = undefined;
    gripDrag.begin();
  };

  gripDrag = installGripDrag(document, window, {
    attribute: TEXT_GRIP,
    dragging: DRAGGING,
    press,
    move: dragTo,
    release,
    cancel: () => { cancelDrag(); },
  });

  const keyOf = (target: EventTarget | null): string | undefined => {
    if (!(target instanceof Element)) return undefined;
    const mark = target.closest(`[${MARK}]`);
    if (mark) return mark.getAttribute(MARK) ?? undefined;
    const grip = target.closest(`[${TEXT_GRIP}]`);
    return grip ? grips.find((one) => one.element === grip)?.key : undefined;
  };
  const hover = (key: string | undefined): void => {
    if (drag || key === hovered) return;
    hovered = key;
    paintGrips();
  };
  document.addEventListener("pointerover", (event) => hover(keyOf(event.target)));
  document.addEventListener("pointerout", (event) => { if (!(event as PointerEvent).relatedTarget) hover(undefined); });
  document.addEventListener("pointerdown", () => { pointerFocus = true; }, true);
  document.addEventListener("keydown", () => { pointerFocus = false; }, true);
  // The keyboard focus on the highlight, not the focus a click left there.
  document.addEventListener("focusin", (event) => {
    const target = event.target;
    const key = target instanceof Element ? target.closest(`[${MARK}]`)?.getAttribute(MARK) ?? undefined : undefined;
    let visible = !pointerFocus;
    try {
      if (target instanceof Element) visible = target.matches(":focus-visible");
    } catch {
      // No :focus-visible here: the last input says.
    }
    focused = key !== undefined && visible ? key : undefined;
    paintGrips();
  });
  document.addEventListener("focusout", () => {
    if (focused === undefined) return;
    focused = undefined;
    paintGrips();
  });

  return {
    shown,
    dragged: () => moved?.key,
    clearGrips,
    paintGrips,
    cancelDrag,
    pending: (key) => waiting() && pending!.key === key,
    alert: (key) => (refused && refused.key === key ? refused.reason : ""),
    dismiss() {
      refused = undefined;
    },
    closed(threadId, why) {
      if (why !== undefined && refused?.key === threadId) refused = undefined;
      paintGrips();
    },
    threadsPosted() {
      if (pending) pending.posted = true;
      if (moved?.awaitingPost) moved = undefined;
    },
    modeChanged() {
      if (deps.readOnly()) {
        cancelDrag();
        clearGrips();
      } else paintGrips();
    },
    result(message) {
      if (!pending || message.threadId !== pending.hostId) return false;
      const mine = pending;
      const late = mine.timer === undefined;
      if (!late) window.clearTimeout(mine.timer);
      pending = undefined;
      if (message.ok !== true) {
        fail(mine.key, typeof message.reason === "string" && message.reason !== "" ? message.reason.slice(0, 500) : NOT_PLACED);
        return true;
      }
      refused = undefined;
      if (message.unchanged === true || mine.posted || late) back();
      else if (moved) moved.awaitingPost = true;
      deps.repaint();
      paintGrips();
      return true;
    },
  };
}
