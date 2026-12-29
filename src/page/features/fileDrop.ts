/**
 * Files dragged from the VS Code Explorer onto the preview in edit mode (CR 146). While they are
 * over the page, the insertion bar nearest to the pointer shows a drop marker; dropped, their
 * `file:` addresses go to the host, which writes one relative link or image per file as a new block
 * after that bar's line. Nothing happens when a block editor is open (its text box keeps the
 * browser's own drop), outside edit mode, or for a drag that carries no files. A drop the host
 * refuses says why in a notice by the bar that took it (CR-743).
 */

import { carriesFiles, droppedFileUris, nearestPointIndex } from "../modules/dropFiles";
import type { FileDrop, PageRuntime } from "./pageRuntime";
import { editInFlight } from "./detachedSaveState";

const MARKER_CLASS = "sphinx-preview-insert-point--drop";
const NOTICE_CLASS = "sphinx-preview-drop-notice";
const NOTICE_MS = 6000;
/** The room kept between a notice at a window edge and that edge, in CSS pixels. */
const EDGE_GAP = 8;

/** One drop, and what finds its bar again when the host answers or the bars are built again. */
interface Drop {
  /** Sent to the host, which echoes it in its answer: a later drop may be answered first. */
  id: number;
  bar: HTMLElement;
  /** The block above the bar, when the bar has one. */
  block: Element | undefined;
  line: number;
  /** The bar's place among those of its line: the bars among included blocks share one line. */
  rank: number;
}

/** The file drop of a page. */
export function installFileDrop(rt: PageRuntime): FileDrop {
  const { document, state, host, context } = rt;
  const { window } = rt;
  let marked: HTMLElement | undefined;
  let dropCount = 0;
  /** The drops the host has not answered. */
  const sent = new Map<number, Drop>();
  let notice: { drop: Drop; element: HTMLElement } | undefined;
  let noticeTimer: number | undefined;

  function clearMarker(): void {
    if (marked) marked.className = marked.className.split(" ").filter((name) => name !== MARKER_CLASS).join(" ");
    marked = undefined;
  }

  function accepts(event: DragEvent): boolean {
    return state.editMode && !editInFlight(state) && !state.activeFrontmatterEdit && carriesFiles(event.dataTransfer);
  }

  /** The insertion bar nearest to the pointer, or undefined when the page has none. */
  function nearestPoint(clientY: number): HTMLElement | undefined {
    const points = rt.insertPoints.points();
    const index = nearestPointIndex(points.map((point) => point.getBoundingClientRect().top), clientY);
    return points[index];
  }

  function removeNotice(): void {
    window.clearTimeout(noticeTimer);
    notice?.element.remove();
    notice = undefined;
  }

  const lineOf = (point: HTMLElement): number => Number(point.getAttribute("data-sphinx-insert-after-line"));

  /**
   * The bar of a drop: the same element, else (the bars were built again) the bar of the same block,
   * else the bar at the same place among those of its line, else the last one at or above its line.
   */
  function barOf(drop: Drop): HTMLElement | undefined {
    const points = rt.insertPoints.points();
    if (points.includes(drop.bar)) return drop.bar;
    const ofBlock = drop.block
      && points.find((point) => rt.insertPoints.moves.get(point)?.block === drop.block);
    return ofBlock
      || points.filter((point) => lineOf(point) === drop.line)[drop.rank]
      || points.filter((point) => lineOf(point) <= drop.line).at(-1)
      || points[0];
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-075
  /**
   * A bar outside the window (files dropped on a block taller than it), or a notice the toolbar or
   * the heading band would cover: the notice goes to the window edge nearest to the bar, without a
   * scroll. It stays a child of the bar, so it keeps the text size of the content.
   */
  function keepInView(element: HTMLElement, point: HTMLElement): void {
    // Back beside the bar first: a notice that moved with its bar was placed for another view.
    element.style.position = element.style.left = element.style.top = element.style.bottom = "";
    const box = element.getBoundingClientRect();
    if (box.top >= rt.editorChrome.toolbarUsableTop(box) && box.bottom <= window.innerHeight) return;
    const atTop = point.getBoundingClientRect().top < window.innerHeight / 2;
    element.style.position = "fixed";
    element.style.left = Math.max(0, box.left) + "px";
    element.style.top = "auto";
    if (!atTop) {
      element.style.bottom = EDGE_GAP + "px";
      return;
    }
    // Measured again: a fixed box may be wider, and so share columns with the toolbar.
    const usableTop = rt.editorChrome.toolbarUsableTop(element.getBoundingClientRect());
    element.style.top = Math.max(EDGE_GAP, usableTop) + "px";
  }

  return {
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-075
    receiveResult(message) {
      const drop = message.dropId === undefined ? undefined : sent.get(message.dropId);
      if (!drop) return;
      sent.delete(drop.id);
      // An earlier drop accepted late does not take away what a later one was refused for.
      if (message.ok === true && notice && drop.id < notice.drop.id) return;
      removeNotice();
      if (message.ok === true || typeof message.reason !== "string") return;
      const point = barOf(drop);
      if (!point) return;
      const element = document.createElement("span");
      element.className = NOTICE_CLASS;
      // The selection status already announces the reason: screen readers do not read it twice.
      element.setAttribute("aria-hidden", "true");
      element.textContent = "Drop refused: " + message.reason;
      point.appendChild(element);
      keepInView(element, point);
      notice = { drop, element };
      noticeTimer = window.setTimeout(removeNotice, NOTICE_MS);
    },
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-075
    barsRefreshed() {
      if (!notice) return;
      const { drop, element } = notice;
      const holder = element.parentElement;
      if (holder && rt.insertPoints.points().includes(holder)) return;
      const point = barOf(drop);
      // No bar at all (edit mode off): the next refresh places it, if its time is not over.
      if (!point) return;
      drop.bar = point;
      point.appendChild(element);
      // After the render has put the scroll back: the view to keep it in is that one.
      window.requestAnimationFrame(() => keepInView(element, point));
    },
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-075
    bindEvents() {
      const over = (event: DragEvent): void => {
        if (!accepts(event)) return;
        event.preventDefault?.();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
        const point = nearestPoint(event.clientY);
        if (point === marked) return;
        clearMarker();
        if (point) point.className += " " + MARKER_CLASS;
        marked = point;
      };
      document.addEventListener("dragenter", over);
      document.addEventListener("dragover", over);
      document.addEventListener("dragleave", (event) => {
        // Leaving the window (no element under the pointer) takes the marker away.
        if (event.relatedTarget === null || event.relatedTarget === undefined) clearMarker();
      });
      document.addEventListener("dragend", clearMarker);
      document.addEventListener("drop", (event) => {
        if (!accepts(event)) {
          clearMarker();
          return;
        }
        event.preventDefault?.();
        const point = nearestPoint(event.clientY);
        const uris = droppedFileUris(event.dataTransfer);
        clearMarker();
        if (!point || uris.length === 0) return;
        const afterLine = Number(point.getAttribute("data-sphinx-insert-after-line"));
        if (!Number.isSafeInteger(afterLine) || afterLine < 0) return;
        const move = rt.insertPoints.moves.get(point);
        const id = ++dropCount;
        const rank = rt.insertPoints.points().filter((other) => lineOf(other) === afterLine).indexOf(point);
        sent.set(id, { id, bar: point, block: move?.block, line: afterLine, rank });
        const top = move?.block.getBoundingClientRect?.().top;
        host.postMessage({
          type: "previewDropFiles",
          documentId: context.documentId,
          revision: context.revision,
          requestId: context.requestId,
          insertAfterLine: afterLine,
          dropId: id,
          uris,
          ...(move ? { pinLine: rt.blocks.blockRange(move.block).line } : {}),
          ...(top !== undefined && Number.isFinite(top) && Math.abs(top) <= 100000 ? { pinViewportTop: top } : {}),
        });
      });
    },
  };
}
