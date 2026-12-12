/**
 * Scroll sync and anchoring: the page measures its mapped blocks into a line ↔ y map, keeps one
 * scroll anchor (owned by the page or by the text editor), re-applies it after every layout change,
 * follows the text editor (`sourceScroll`), leads it on a user scroll (`previewScroll`), and saves
 * the panel state. See anchorPolicy.ts and docs/scroll-anchoring.md.
 */

import type { AnchorPoint } from "../../core/scroll/anchorPolicy";
import { measureLineTops } from "../modules/lineTops";
import { watchShownContent } from "../modules/shownContent";
import { normalizeSourcePath } from "./mappedBlocks";
import {
  MAPPINGS_SELECTOR,
  type BlockEdit,
  type LayoutEntry,
  type PageRuntime,
  type PanelStateSnapshot,
  type PinFields,
  type ScrollCore,
} from "./pageRuntime";

/**
 * How long after the last input of the reader (wheel, touch, scroll bar, autoscroll, scrolling key)
 * a scroll that comes with a height change counts as the reader's. Chromium's smooth scroll of one
 * key press lasts about 160 ms (ArrowDown 142 ms, PageDown 154 ms, End 159 ms, Space 157 ms, measured
 * in Chromium 156 started with --enable-smooth-scrolling), and each further wheel tick or key
 * repeat restarts the mark: 400 ms keeps the whole smooth scroll inside it, and no more, so a layout
 * change that follows a reader's last input by longer is still taken as the layout's.
 */
const READER_INPUT_MARK_MS = 400;

/** Keys that scroll the page when the focus is not on something that uses them. */
const SCROLLING_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

/** Elements that use the scrolling keys themselves when they have the focus (a checkbox is an input). */
const KEY_USERS = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "SUMMARY"]);

/** The scroll core of a page. */
export function installScrollCore(rt: PageRuntime): ScrollCore {
  const { document, window, context, host, settings, anchorPolicy, state } = rt;
  const parts = (): PageRuntime["parts"] => rt.parts;
  const readingOffset = (): number => rt.parts.stickyBand.readingOffset();
  let layout: LayoutEntry[] = [];
  let anchorMap: AnchorPoint[] = [];
  let expectedScroll: { top: number; until: number } | undefined;
  let lastPostedLine: number | undefined;
  let frame: number | undefined;
  // When the reader last used an input that scrolls the page (`performance.now()`, so a test's clock can end it).
  let readerInputAt: number | undefined;
  let sourceScrollSequence = 0;
  // The text of the selection, kept while the selection and what it covers stay as they are.
  let keptSelection: { text: string | undefined; ends: unknown[] } | undefined;
  const forgetSelectionText = (): void => { keptSelection = undefined; };
  // Capture: the selection inside a text box announces itself on the box.
  document.addEventListener?.("selectionchange", forgetSelectionText, true);
  // A change of the content, or of what it shows, can change the text of an unmoved selection.
  watchShownContent(document, forgetSelectionText);

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-108
  // `reuse`: a scroll reports many times over the same selection, which is turned into text once.
  function selectionText(reuse: boolean): string | undefined {
    const selection = window.getSelection?.();
    const ends = [selection?.anchorNode, selection?.anchorOffset, selection?.focusNode, selection?.focusOffset];
    if (reuse && keptSelection?.ends.every((end, index) => end === ends[index])) return keptSelection.text;
    const text = selection?.toString?.().slice(0, 4096) || undefined;
    keptSelection = { text, ends };
    return text;
  }

  function stateSnapshot(line: number | undefined, throttled = false): PanelStateSnapshot {
    const details = Array.from(document.querySelectorAll("details"))
      .map((element, index) => element.open ? index : undefined)
      .filter((index): index is number => index !== undefined);
    const active = document.activeElement;
    const focusedBlockId = active?.closest?.(MAPPINGS_SELECTOR)?.getAttribute(
      "data-sphinx-preview-block",
    ) || undefined;
    const selectedText = selectionText(throttled);
    const { themeMode, anchorMode, viewControls, widthMode, tocColumn, chipToggle, headingFold } = parts();
    const snapshot: PanelStateSnapshot = {
      documentId: context.documentId,
      sourceFile: context.activeSourceFile,
      sourceLine: line === undefined ? undefined : anchorPolicy.editorTopLine(line),
      scrollTop: Math.max(0, window.scrollY),
      ...(focusedBlockId ? { focusedBlockId } : {}),
      ...(selectedText ? { selectedText } : {}),
      ...(details.length ? { openDisclosures: details } : {}),
      ...(state.pendingBlockNavigation ? { pendingBlockNavigation: state.pendingBlockNavigation } : {}),
      ...(state.pendingMoveSelection ? { pendingMoveSelection: state.pendingMoveSelection } : {}),
      ...(state.pendingFrontmatterEdit ? { pendingFrontmatterEdit: state.pendingFrontmatterEdit } : {}),
      ...(state.pendingFrontmatterEdit && state.pendingEditOpenedIn !== undefined
        ? { pendingFrontmatterEditOpenedIn: state.pendingEditOpenedIn } : {}),
      previewThemeMode: themeMode.mode(),
      anchorToEditor: anchorMode.anchored(),
      editMode: state.editMode,
      paletteMode: state.paletteMode,
      descriptionsCollapsed: state.descriptionsCollapsed,
      viewZoom: viewControls.zoom(),
      viewWidthMode: widthMode.mode(),
      viewToc: tocColumn.open(),
      tocCollapsed: tocColumn.collapsed(),
      ...(Object.keys(headingFold.state()).length > 0 ? { headingFolds: headingFold.state() } : {}),
      expandedChips: chipToggle.expanded(),
      // Kept across snapshots: this panel already showed the toolbar load hint (toolbarCollapse.ts).
      // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-130
      ...((host.getState?.() as { viewToolbarHintShown?: unknown } | undefined)?.viewToolbarHintShown === true
        ? { viewToolbarHintShown: true } : {}),
    };
    if (throttled) rt.pageHost.setStateThrottled(snapshot);
    else host.setState?.(snapshot);
    return snapshot;
  }

  function isVisible(element: Element, rectangle: DOMRect): boolean {
    const style = window.getComputedStyle?.(element);
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    const clientRects = element.getClientRects?.();
    if (clientRects && clientRects.length === 0) return false;
    return rectangle.height > 0;
  }

  function parseMappings(): LayoutEntry[] {
    return Array.from(document.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR))
      .map((element, domOrder): LayoutEntry | undefined => {
        const sourceFile = element.getAttribute("data-sphinx-source-file");
        const sourceLine = element.getAttribute("data-sphinx-source-line");
        const documentId = element.getAttribute("data-sphinx-preview-document");
        const parsedSourceLine = sourceLine ? Number(sourceLine) : Number.NaN;
        if (!sourceFile || !sourceLine || !documentId || documentId !== context.documentId
          || normalizeSourcePath(sourceFile) !== normalizeSourcePath(context.activeSourceFile)
          || !/^[1-9]\d*$/.test(sourceLine)
          || !Number.isSafeInteger(parsedSourceLine)) {
          return undefined;
        }
        const rectangle = element.getBoundingClientRect();
        if (!isVisible(element, rectangle)) return undefined;
        const parsedEndLine = Number(element.getAttribute("data-sphinx-source-end-line"));
        const endLine = Number.isSafeInteger(parsedEndLine) && parsedEndLine > parsedSourceLine
          ? parsedEndLine
          : parsedSourceLine;
        const lineTops = measureLineTops(document, window, element, parsedSourceLine, endLine);
        return {
          element,
          sourceLine: parsedSourceLine,
          endLine,
          ...(lineTops ? { lineTops } : {}),
          top: rectangle.top + window.scrollY,
          height: rectangle.height,
          domOrder,
        };
      })
      .filter((mapping): mapping is LayoutEntry => mapping !== undefined)
      .sort((left, right) => left.top - right.top || left.sourceLine - right.sourceLine);
  }

  function clearMarkedSourceLine(): void {
    document.querySelectorAll(MAPPINGS_SELECTOR).forEach((element) => {
      element.removeAttribute?.("data-sphinx-preview-current");
      // The line marker owns `aria-current` on its block while it shows (features/lineMarker.ts).
      if (!element.getAttribute?.("data-sphinx-line-marker")) element.removeAttribute?.("aria-current");
    });
  }

  // The block that contains the line (the innermost one when blocks nest); a line between two
  // blocks, or outside every block, takes the block with the nearest edge.
  function entryForLine(sourceLine: number): LayoutEntry | undefined {
    const distance = (entry: LayoutEntry): number =>
      sourceLine < entry.sourceLine
        ? entry.sourceLine - sourceLine
        : Math.max(0, sourceLine - entry.endLine);
    return layout.reduce<LayoutEntry | undefined>((best, candidate) => {
      if (!best) return candidate;
      const gap = distance(candidate) - distance(best);
      return gap < 0 || (gap === 0 && candidate.sourceLine > best.sourceLine) ? candidate : best;
    }, undefined);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-128
  function markSourceLine(sourceLine: number): void {
    clearMarkedSourceLine();
    if (!settings.markEditorSelection || !Number.isFinite(sourceLine) || !layout.length) return;
    const nearest = entryForLine(sourceLine);
    nearest?.element?.setAttribute?.("data-sphinx-preview-current", "true");
    nearest?.element?.setAttribute?.("aria-current", "location");
  }

  function maxScrollTop(): number {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function lineAtScroll(scrollTop: number): number | undefined {
    return anchorPolicy.lineAtScrollTop(anchorMap, scrollTop, readingOffset());
  }

  function scrollAtLine(sourceLine: number): number | undefined {
    return anchorPolicy.scrollTopForLine(anchorMap, sourceLine, readingOffset(), maxScrollTop());
  }

  // Programmatic scrolls are silent: the resulting scroll event is recognized and dropped.
  function programmaticScroll(top: number): void {
    expectedScroll = { top, until: Date.now() + 500 };
    if (Math.abs(window.scrollY - top) >= 0.5) window.scrollTo({ top, behavior: "auto" });
  }

  // Re-applies the anchor after any layout change instead of re-deriving it from the scroll.
  function applyAnchor(): void {
    if (state.editAnchor?.element) {
      const viewportTop = state.editAnchor.element.getBoundingClientRect().top;
      if (!Number.isFinite(viewportTop)) return;
      const target = Math.max(0, Math.min(
        maxScrollTop(),
        window.scrollY + viewportTop - state.editAnchor.viewportTop,
      ));
      const scrollBefore = window.scrollY;
      programmaticScroll(target);
      const line = lineAtScroll(target);
      if (line !== undefined) state.anchor = { line, owner: state.anchor?.owner ?? "preview" };
      // Re-check only when the toolbar first appears or changes size (a wrapping status line,
      // a resize), so a deliberate user scroll or a cell switch never makes the page jump.
      const editing = state.activeBlockEdit;
      if (editing?.tableMenu && editing.selectedCell) {
        const barHeight = editing.tableMenu.getBoundingClientRect?.()?.height;
        if (barHeight !== editing.tableMenuHeight) {
          editing.tableMenuHeight = barHeight;
          rt.editorChrome.revealTableToolbar(editing.tableMenu, editing.selectedCell);
        }
      } else if (editing?.palette && editing.textarea) {
        const barHeight = editing.palette.element.getBoundingClientRect?.()?.height;
        if (barHeight !== editing.paletteHeight) {
          // The bar grew or shrank by a wrapped row (a button appearing, a new entry): the scroll that kept
          // the text still is part of the shift closing the editor gives back.
          if (editing.paletteHeight !== undefined && !editing.selectedCell) {
            editing.paletteShift = (editing.paletteShift ?? 0) + (window.scrollY - scrollBefore);
          }
          editing.paletteHeight = barHeight;
          rt.editorChrome.syncPaletteSticky(editing);
          rt.editorChrome.reservePaletteClearance(editing);
          // @implements_req SwRS-MDOKFSTUDIO-PALETTE-021
          // A frame taller than the viewport whose bar sticks on its own line under the band as shown
          // (data-sphinx-palette-top) is not revealed: that line is above the reading offset by design,
          // and the page never scrolls up to bring the first lines below the bar (CR 123).
          if (editing.host?.getAttribute?.("data-sphinx-palette-top") !== "true") {
            rt.editorChrome.revealTableToolbar(editing.palette.element, editing.textarea);
          }
        }
      }
      return;
    }
    if (!state.anchor) return;
    // Past the last mapped block every scroll reads as the last line: keep the reader's scroll.
    const current = lineAtScroll(window.scrollY);
    if (current !== undefined && Math.abs(current - state.anchor.line) < 1e-3) return;
    const target = scrollAtLine(state.anchor.line);
    if (target !== undefined) programmaticScroll(target);
  }

  function beginEditAnchor(element: Element | undefined): void {
    const viewportTop = element?.getBoundingClientRect?.().top;
    state.editAnchor = element && viewportTop !== undefined && Number.isFinite(viewportTop)
      ? { element, viewportTop } : undefined;
  }

  function anchorField(): { anchorLine?: number } {
    return state.anchor ? { anchorLine: state.anchor.line } : {};
  }

  // Final saves carry the edited element's source line and viewport top, so the render that
  // follows can put the element back at the same screen position (rule R7). A hidden rendered
  // element has an empty rect; the editor element then stands in for it.
  function pinFields(line: number, element: Element | null | undefined, fallback?: Element,
    fallbackOffset = 0): PinFields {
    let rect = element?.getBoundingClientRect?.();
    let offset = 0;
    if (!rect || !(rect.height > 0)) {
      rect = fallback?.getBoundingClientRect?.();
      offset = fallbackOffset;
    }
    const top = (rect?.top as number) + offset;
    if (!Number.isSafeInteger(line) || line < 1 || !Number.isFinite(top) || Math.abs(top) > 100000) {
      return {};
    }
    return { pinLine: line, pinViewportTop: top };
  }

  function frontmatterPinFields(cell: Element | undefined): PinFields {
    const properties = cell?.closest?.("[data-okf-properties]")
      || document.querySelector?.("[data-okf-properties]");
    return pinFields(1, properties);
  }

  // @implements_req SwRS-MDOKFSTUDIO-BLOCK-228
  function blockPinFields(edit: BlockEdit): PinFields {
    const line = edit.insertAfterLine !== undefined
      ? Math.max(1, edit.insertAfterLine + 1)
      : edit.line;
    const table = edit.selectedCell?.closest?.("table");
    // The edition palette pushed the frame up (paletteShift) to keep the text still: the
    // element comes back where the frame stood before that.
    return pinFields(line, table || edit.renderedTarget || edit.target, edit.host ?? edit.element, edit.paletteShift ?? 0);
  }

  function pinEntryFor(line: number): LayoutEntry | undefined {
    let best: LayoutEntry | undefined;
    for (const entry of layout) {
      if (entry.sourceLine === line) return entry;
      if (entry.sourceLine <= line && (!best || entry.sourceLine >= best.sourceLine)) best = entry;
    }
    return best;
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-069
  function restoreState(): void {
    const initial = context.initialState;
    let disclosuresOpened = false;
    if (initial?.openDisclosures?.length) {
      Array.from(document.querySelectorAll("details")).forEach((element, index) => {
        if (initial.openDisclosures!.includes(index) && !element.open) {
          element.open = true;
          disclosuresOpened = true;
        }
      });
    }
    if (disclosuresOpened) measure();
    const pin = context.initialPin;
    const pinEntry = pin && Number.isFinite(pin.line) && Number.isFinite(pin.viewportTop)
      ? pinEntryFor(pin.line)
      : undefined;
    const initialLine = context.initialAnchor ?? initial?.sourceLine;
    if (pinEntry && pin) {
      const target = Math.max(0, Math.min(maxScrollTop(), pinEntry.top - pin.viewportTop));
      programmaticScroll(target);
      state.anchor = { line: lineAtScroll(target) ?? pinEntry.sourceLine, owner: "preview" };
      state.pinApplied = true;
    } else if (initialLine !== undefined) {
      state.anchor = { line: initialLine, owner: "preview" };
    } else if (initial?.scrollTop !== undefined) {
      const line = lineAtScroll(Math.max(0, Math.min(maxScrollTop(), initial.scrollTop)));
      if (line !== undefined) state.anchor = { line, owner: "preview" };
    }
    if (!pinEntry) applyAnchor();
    if (initial?.focusedBlockId) {
      const focused = Array.from(document.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR))
        .find((element) => element.getAttribute("data-sphinx-preview-block") === initial.focusedBlockId);
      focused?.focus?.({ preventScroll: true });
    }
  }

  function buildAnchorMap(): AnchorPoint[] {
    return anchorPolicy.buildAnchorMap(layout.map((entry) => ({
      top: entry.top,
      height: entry.height,
      line: entry.sourceLine,
      endLine: entry.endLine ?? entry.sourceLine,
      ...(entry.lineTops ? { lineTops: entry.lineTops } : {}),
    })));
  }

  function measure(): void {
    layout = parseMappings();
    anchorMap = buildAnchorMap();
    rt.parts.stickyBand.refreshReadingOffset();
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-257
  // The blocks did not move, only their numbers: what the page holds as a line follows them.
  function remapLines(map: (line: number) => number): void {
    // A line can be fractional (a position inside a line): the whole part moves, the fraction stays.
    const moved = (value: number): number => {
      const whole = Math.floor(value);
      return map(whole) + (value - whole);
    };
    layout = layout.map((entry) => ({ ...entry, sourceLine: map(entry.sourceLine), endLine: map(entry.endLine) }));
    anchorMap = buildAnchorMap();
    if (state.anchor) state.anchor = { ...state.anchor, line: moved(state.anchor.line) };
    if (lastPostedLine !== undefined) lastPostedLine = moved(lastPostedLine);
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-108
  function postScroll(): void {
    frame = undefined;
    rt.parts.stickyBand.updateStickyHeadings(true);
    // A tall frame's bar sticks under the band: follow the band it just updated (CR 123).
    if (state.activeBlockEdit?.host) rt.editorChrome.syncPaletteSticky(state.activeBlockEdit);
    rt.parts.tocColumn.track();
    const scrollTop = window.scrollY;
    if (expectedScroll && Date.now() <= expectedScroll.until
      && Math.abs(scrollTop - expectedScroll.top) <= 2) return;
    expectedScroll = undefined;
    // User scroll: the preview now owns the anchor.
    const line = lineAtScroll(scrollTop);
    if (line === undefined) return;
    state.anchor = { line, owner: "preview" };
    if (state.editAnchor?.element) {
      const viewportTop = state.editAnchor.element.getBoundingClientRect().top;
      if (Number.isFinite(viewportTop)) state.editAnchor.viewportTop = viewportTop;
    }
    const snapshot = stateSnapshot(line, true);
    const sourceLine = anchorPolicy.editorTopLine(line);
    const leadsEditor = rt.parts.anchorMode.anchored() && settings.scrollEditorWithPreview && sourceLine !== lastPostedLine;
    if (leadsEditor) lastPostedLine = sourceLine;
    (leadsEditor ? host.postMessage : rt.pageHost.postStateMessageThrottled)({
      type: leadsEditor ? "previewScroll" : "previewState",
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      line: sourceLine,
      anchorLine: line,
      scrollTop: snapshot.scrollTop,
      ...(snapshot.focusedBlockId ? { focusedBlockId: snapshot.focusedBlockId } : {}),
      ...(snapshot.selectedText ? { selectedText: snapshot.selectedText } : {}),
      ...(snapshot.openDisclosures ? { openDisclosures: snapshot.openDisclosures } : {}),
      descriptionsCollapsed: state.descriptionsCollapsed,
      frontmatterCollapsed: state.frontmatterCollapsed,
    });
  }

  function readerIsScrolling(): boolean {
    return readerInputAt !== undefined && window.performance.now() - readerInputAt <= READER_INPUT_MARK_MS;
  }

  function markReaderInput(): void {
    readerInputAt = window.performance.now();
  }

  // A key that scrolls the page, unless it is used where it is pressed: in a text field, a
  // contenteditable, a select, on a button or a summary (space or an arrow toggles or moves
  // something there and may change the height instead), or already used by the page. The target of
  // a key event is the element that has the focus.
  function keyScrollsPage(event: KeyboardEvent): boolean {
    if (event.defaultPrevented || !SCROLLING_KEYS.has(event.key)) return false;
    const target = event.target as HTMLElement | null;
    return !(target?.isContentEditable || (target?.tagName !== undefined && KEY_USERS.has(target.tagName)));
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-119
  // The inputs that scroll the page: a scroll that follows one within READER_INPUT_MARK_MS is the reader's.
  function bindReaderInput(): void {
    const root = document.documentElement;
    window.addEventListener("wheel", markReaderInput, { passive: true });
    window.addEventListener("touchstart", markReaderInput, { passive: true });
    window.addEventListener("touchmove", markReaderInput, { passive: true });
    // The press on the page's scroll bar: its target is the root element, beyond the content's width.
    window.addEventListener("pointerdown", (event) => {
      if (event.target === root && event.clientX >= root.clientWidth) markReaderInput();
    }, { passive: true });
    // The middle button starts the autoscroll.
    window.addEventListener("mousedown", (event) => {
      if (event.button === 1 && !event.defaultPrevented) markReaderInput();
    }, { passive: true });
    window.addEventListener("keydown", (event) => {
      if (keyScrollsPage(event)) markReaderInput();
    }, { passive: true });
  }

  function scheduleScroll(): void {
    // A layout pass may handle the scroll first (stabilizeLayout); the frame then has nothing to do.
    if (frame === undefined) frame = window.requestAnimationFrame(() => { if (frame !== undefined) postScroll(); });
  }

  // @implements_req SwRS-MDOKFSTUDIO-LAYOUT-032
  // Keeps short identifiers whole in a table that scrolls sideways and flags the overflow so the
  // stylesheet can draw edge shadows. Attributes are written only when the value changes, so the
  // ResizeObserver never loops. All the cells are marked first, then every table is measured, then
  // the flags are written, so a page of many tables lays out once, not once per table (issue 420).
  function markWideTables(): void {
    const tables = Array.from(document.querySelectorAll("#sphinx-myst-preview-content table"))
      .filter((table) => !table.closest("[data-okf-properties]"));
    tables.forEach((table) => {
      table.querySelectorAll("th, td").forEach((cell) => {
        if (cell.getAttribute("data-sphinx-short-cell") !== null) return;
        if (/^\S{1,24}$/u.test((cell.textContent ?? "").trim())) {
          cell.setAttribute("data-sphinx-short-cell", "true");
        }
      });
    });
    const overflowing = tables.map((table) => table.scrollWidth > table.clientWidth + 1);
    tables.forEach((table, index) => {
      if (overflowing[index] !== (table.getAttribute("data-sphinx-table-overflow") === "true")) {
        if (overflowing[index]) table.setAttribute("data-sphinx-table-overflow", "true");
        else table.removeAttribute("data-sphinx-table-overflow");
      }
    });
  }

  // One pending frame serves every call made before it runs: an image load, a resize and the
  // content observer in the same tick measure once, not once each.
  let layoutPending = false;
  // @implements_req SwRS-MDOKFSTUDIO-LAYOUT-023
  function stabilizeLayout(): void {
    if (layoutPending) return;
    layoutPending = true;
    window.requestAnimationFrame(() => {
      layoutPending = false;
      let readerScroll = false;
      if (frame !== undefined) {
        const changed = layout.some((entry) => {
          const rectangle = entry.element.getBoundingClientRect();
          return Math.abs(rectangle.top + window.scrollY - entry.top) > 0.5
            || Math.abs(rectangle.height - entry.height) > 0.5;
        });
        // @implements_req SwRS-MDOKFSTUDIO-LIFE-119
        // Blocks moved and a scroll is pending: with a reader's input just before, the scroll is the
        // reader's and is kept (reported below, once the new layout is measured). Without one it was
        // caused by the layout (a clamp) and the stored anchor is re-applied.
        // Rule (a), measured in Chromium 156: the browser's position is kept and becomes the
        // anchor, so the content is shifted by the height change `h` once (36 px for a 36 px paragraph)
        // and a smooth scroll runs to its end. Re-applying the anchor plus the reader's own movement
        // (rule b) shifts nothing and did not cut a smooth key scroll, but it is a scroll made by the
        // page, and its effect on a smooth wheel or touch scroll cannot be measured there (a Playwright
        // wheel is not animated), so the rule that makes no scroll of its own is kept.
        readerScroll = changed && readerIsScrolling();
        if (!changed) postScroll();
        else if (!readerScroll) frame = undefined;
      }
      state.activeBlockEdit?.resizeTextarea?.();
      state.activeFrontmatterEdit?.resizeTextarea?.();
      markWideTables();
      rt.parts.widthMode.update();
      measure();
      if (readerScroll) postScroll();
      applyAnchor();
      rt.parts.stickyBand.updateStickyHeadings();
      rt.parts.tocColumn.remeasure();
      rt.parts.incomingChanges.layout();
      rt.bus.emit("layoutMeasured", undefined);
    });
  }

  // Scrolls silently so a document position sits at the reading line, and takes its line as the
  // anchor (the page does not post `previewScroll`: the request came from the host).
  // @implements_req SwRS-MDOKFSTUDIO-LIFE-178
  function revealPositionSilently(documentY: number, sourceLine: number): void {
    programmaticScroll(anchorPolicy.scrollTopForY(documentY, readingOffset(), maxScrollTop()));
    state.anchor = { line: lineAtScroll(window.scrollY) ?? sourceLine, owner: "preview" };
  }

  // Zoom changes layout only: keep the source line at the reading line across it.
  function keepReadingLine(): void {
    if (!state.anchor) {
      const line = lineAtScroll(window.scrollY);
      if (line !== undefined) state.anchor = { line, owner: "preview" };
    }
    stabilizeLayout();
  }

  // Scrolls to a document position and takes it as the new anchor (navigation, TOC entries).
  function revealAt(targetTop: number): void {
    programmaticScroll(targetTop);
    const line = lineAtScroll(targetTop);
    if (line === undefined) return;
    state.anchor = { line, owner: "preview" };
    const sourceLine = anchorPolicy.editorTopLine(line);
    if (rt.parts.anchorMode.anchored() && settings.scrollEditorWithPreview && sourceLine !== lastPostedLine) {
      lastPostedLine = sourceLine;
      host.postMessage({
        type: "previewScroll",
        documentId: context.documentId,
        revision: context.revision,
        requestId: context.requestId,
        line: sourceLine,
        anchorLine: line,
        scrollTop: targetTop,
      });
    }
  }

  // Puts an element at the reading line, below the sticky heading band.
  // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-006
  function revealElement(target: Element): void {
    if (rt.parts.headingFold.reveal(target)) measure();
    const rectangle = target.getBoundingClientRect?.();
    if (!rectangle) return;
    revealAt(anchorPolicy.scrollTopForY(rectangle.top + window.scrollY, readingOffset(), maxScrollTop()));
  }

  return {
    stateSnapshot,
    lineAtScroll,
    maxScrollTop,
    programmaticScroll,
    applyAnchor,
    beginEditAnchor,
    anchorField,
    frontmatterPinFields,
    blockPinFields,
    restoreState,
    measure,
    remapLines,
    stabilizeLayout,
    markWideTables,
    keepReadingLine,
    revealElement,
    entryForLine,
    revealPositionSilently,
    // @implements_req SwRS-MDOKFSTUDIO-LIFE-100
    followSourceScroll(message) {
      markSourceLine(Number(message.selectionLine ?? message.line));
      if (!settings.scrollPreviewWithEditor && message.reveal !== true) return;
      const line = Number(message.line);
      if (!Number.isFinite(line) || line < 1) return;
      lastPostedLine = anchorPolicy.editorTopLine(line);
      // The editor leads: its first visible line is the anchor.
      state.anchor = { line, owner: "editor" };
      const sequence = ++sourceScrollSequence;
      window.requestAnimationFrame(() => {
        if (sequence !== sourceScrollSequence) return;
        if (state.editAnchor?.element) {
          measure();
          const target = scrollAtLine(line);
          if (target !== undefined) {
            programmaticScroll(target);
            state.editAnchor.viewportTop = state.editAnchor.element.getBoundingClientRect().top;
          }
          return;
        }
        applyAnchor();
      });
    },
    // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-117
    navigateToAnchor(message) {
      const value = typeof message.value === "string" ? message.value : "";
      const decodeFragment = (fragment: string): string | undefined => {
        let decoded = fragment;
        try {
          for (let attempt = 0; attempt < 4; attempt += 1) {
            const next = decodeURIComponent(decoded);
            if (next === decoded) return decoded;
            decoded = next;
          }
        } catch {
          return undefined;
        }
        return /%[\da-f]{2}/iu.test(decoded) ? undefined : decoded;
      };
      const fragmentSourceLine = Number(message.sourceLine ?? (message as { line?: unknown }).line);
      const mappedEntry = Number.isInteger(fragmentSourceLine) && fragmentSourceLine > 0
        ? layout.find((entry) => fragmentSourceLine >= entry.sourceLine
          && fragmentSourceLine <= (entry.endLine ?? entry.sourceLine))
        : undefined;
      const mappedTarget = mappedEntry?.element;
      const decodedValue = value.startsWith("#") ? decodeFragment(value.slice(1)) : undefined;
      if (!decodedValue && !mappedTarget) return;
      const target = mappedTarget
        ?? (decodedValue ? document.getElementById?.(decodedValue) : undefined)
        ?? (decodedValue?.startsWith("^")
          ? document.getElementById?.(decodedValue.slice(1))
          : undefined);
      if (!target) return;
      // @implements_req SwRS-MDOKFSTUDIO-TOOLBAR-006
      // A target inside a folded section unfolds it first, then the layout is measured again.
      if (rt.parts.headingFold.reveal(target)) measure();
      const rectangle = target.getBoundingClientRect?.();
      if (!rectangle) return;
      const mappedScrollTop = mappedEntry && Number.isInteger(fragmentSourceLine)
        ? anchorPolicy.scrollTopForLine(anchorMap, fragmentSourceLine, readingOffset(), maxScrollTop())
        : undefined;
      const targetTop = mappedScrollTop ?? anchorPolicy.scrollTopForY(
        rectangle.top + window.scrollY,
        readingOffset(),
        maxScrollTop(),
      );
      revealAt(targetTop);
    },
    bindWindow() {
      bindReaderInput();
      window.addEventListener("scroll", scheduleScroll, { passive: true });
      window.addEventListener("resize", stabilizeLayout, { passive: true });
      window.visualViewport?.addEventListener("resize", stabilizeLayout, { passive: true });
    },
    observeContent() {
      if (typeof ResizeObserver !== "undefined") {
        const previewContent = document.getElementById?.("sphinx-myst-preview-content");
        if (previewContent) new ResizeObserver(stabilizeLayout).observe(previewContent);
      }
    },
  };
}
