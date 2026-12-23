/**
 * Scroll sync and anchoring: the page measures the mapped blocks of its measured zone (features/blockLayout.ts)
 * into a line ↔ y map, keeps one
 * scroll anchor (owned by the page or by the text editor), re-applies it after every layout change,
 * follows the text editor (`sourceScroll`), leads it on a user scroll (`previewScroll`), and saves
 * the panel state. See anchorPolicy.ts and docs/scroll-anchoring.md.
 */

import type { AnchorPoint } from "../../core/scroll/anchorPolicy";
import type { ContentChange } from "../modules/contentChange";
import { trackOpenDisclosures } from "../modules/openDisclosures";
import { createBlockLayout } from "./blockLayout";
import {
  MAPPINGS_SELECTOR,
  type BlockEdit,
  type LayoutEntry,
  type PageRuntime,
  type PanelStateSnapshot,
  type PinFields,
  type ScrollCore,
} from "./pageRuntime";
import { DRAFTS_STATE_KEY } from "../modules/commentDrafts";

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
  let anchorMap: AnchorPoint[] = [];
  let expectedScroll: { top: number; until: number } | undefined;
  let lastPostedLine: number | undefined;
  let frame: number | undefined;
  // A scroll the page made on purpose (`ownScroll`) is not reported yet.
  let ownReportDue = false;
  // Blocks were seen moved and measured ahead of the settling pass: for the pass, they still moved.
  let movedAhead = false;
  // When the reader last used an input that scrolls the page (`performance.now()`, so a test's clock can end it).
  let readerInputAt: number | undefined;
  let sourceScrollSequence = 0;
  // The text of the selection, kept while the selection and what it covers stay as they are.
  let keptSelection: { text: string | undefined; ends: unknown[] } | undefined;
  const forgetSelectionText = (): void => { keptSelection = undefined; };
  // The open dropdowns, read again only when one was added, removed, opened or closed.
  const disclosures = trackOpenDisclosures(document, window.MutationObserver);
  // Capture: the selection inside a text box announces itself on the box.
  document.addEventListener?.("selectionchange", forgetSelectionText, true);
  // The mapped blocks and the geometry of the measured zone. It also watches the content: a change of
  // it, or of what it shows, can change the text of an unmoved selection.
  const blocks = createBlockLayout(rt, { onContentChange: forgetSelectionText });
  // Who is told when the measured zone changes (see `ScrollCore.onZoneChange`).
  const zoneListeners: Array<() => void> = [];

  // @implements_req SwRS-MDOKFSTUDIO-WORK-019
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
    const details = disclosures.indices();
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
      ...(details.length ? { openDisclosures: [...details] } : {}),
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
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-075
      ...((host.getState?.() as { viewToolbarHintShown?: unknown } | undefined)?.viewToolbarHintShown === true
        ? { viewToolbarHintShown: true } : {}),
    };
    // The typed comment texts stay in the saved state; the message to the host does not carry them.
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
    const drafts = (host.getState?.() as { [DRAFTS_STATE_KEY]?: unknown } | undefined)?.[DRAFTS_STATE_KEY];
    const saved = drafts === undefined ? snapshot : { ...snapshot, [DRAFTS_STATE_KEY]: drafts };
    if (throttled) rt.pageHost.setStateThrottled(saved);
    else host.setState?.(saved);
    return snapshot;
  }

  // The block the editor's selection marks, so the next mark clears it without a search of the page.
  let markedElement: HTMLElement | undefined;
  function clearMarkedSourceLine(): void {
    const element = markedElement;
    markedElement = undefined;
    if (!element) return;
    element.removeAttribute?.("data-sphinx-preview-current");
    // The line marker owns `aria-current` on its block while it shows (features/lineMarker.ts).
    if (!element.getAttribute?.("data-sphinx-line-marker")) element.removeAttribute?.("aria-current");
  }

  // The block that contains the line (the innermost one when blocks nest); a line between two
  // blocks, or outside every block, takes the block with the nearest edge.
  function entryForLine(sourceLine: number): LayoutEntry | undefined {
    return blocks.entryForLine(sourceLine);
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-062
  function markSourceLine(sourceLine: number): void {
    clearMarkedSourceLine();
    if (!settings.markEditorSelection || !Number.isFinite(sourceLine) || blocks.list().length === 0) return;
    const nearest = blocks.elementForLine(sourceLine);
    nearest?.setAttribute?.("data-sphinx-preview-current", "true");
    nearest?.setAttribute?.("aria-current", "location");
    markedElement = nearest;
  }

  function maxScrollTop(): number {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  // The page measures the zone around a position before it reads the map there (docs/scroll-anchoring.md, R3).
  function ensureZone(scrollTop: number, y?: number): void {
    if (blocks.ensure(scrollTop, y)) {
      anchorMap = buildAnchorMap();
      zoneListeners.forEach((listener) => listener());
    }
  }

  function lineAtScroll(scrollTop: number): number | undefined {
    ensureZone(scrollTop);
    return anchorPolicy.lineAtScrollTop(anchorMap, scrollTop, readingOffset());
  }

  function scrollAtLine(sourceLine: number): number | undefined {
    const y = blocks.topOfLine(sourceLine);
    if (y === undefined) ensureZone(0);
    else ensureZone(anchorPolicy.scrollTopForY(y, readingOffset(), maxScrollTop()), y);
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
          // @implements_req SwRS-MDOKFSTUDIO-EDIT-077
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

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-035
  function blockPinFields(edit: BlockEdit): PinFields {
    const line = edit.insertAfterLine !== undefined
      ? Math.max(1, edit.insertAfterLine + 1)
      : edit.line;
    const table = edit.selectedCell?.closest?.("table");
    // The edition palette pushed the frame up (paletteShift) to keep the text still: the
    // element comes back where the frame stood before that.
    return pinFields(line, table || edit.renderedTarget || edit.target, edit.host ?? edit.element, edit.paletteShift ?? 0);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-015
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
      ? blocks.pinEntryFor(pin.line)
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
    return anchorPolicy.buildAnchorMap(blocks.entries().map((entry) => ({
      top: entry.top,
      height: entry.height,
      line: entry.sourceLine,
      endLine: entry.endLine ?? entry.sourceLine,
      ...(entry.lineTops ? { lineTops: entry.lineTops } : {}),
    })));
  }

  function measure(): void {
    blocks.measure(window.scrollY);
    anchorMap = buildAnchorMap();
    rt.parts.stickyBand.refreshReadingOffset();
    zoneListeners.forEach((listener) => listener());
  }

  function measureIfMoved(): void {
    if (!blocks.moved()) return;
    movedAhead = true;
    measure();
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  // The blocks did not move, only their numbers: what the page holds as a line follows them.
  function remapLines(map: (line: number) => number): void {
    // A line can be fractional (a position inside a line): the whole part moves, the fraction stays.
    const moved = (value: number): number => {
      const whole = Math.floor(value);
      return map(whole) + (value - whole);
    };
    blocks.remapLines(map);
    anchorMap = buildAnchorMap();
    if (state.anchor) state.anchor = { ...state.anchor, line: moved(state.anchor.line) };
    if (lastPostedLine !== undefined) lastPostedLine = moved(lastPostedLine);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-019
  function postScroll(): void {
    frame = undefined;
    movedAhead = false;
    rt.parts.stickyBand.updateStickyHeadings(true);
    // A tall frame's bar sticks under the band: follow the band it just updated (CR 123).
    if (state.activeBlockEdit?.host) rt.editorChrome.syncPaletteSticky(state.activeBlockEdit);
    rt.parts.tocColumn.track();
    const scrollTop = window.scrollY;
    if (expectedScroll && Date.now() <= expectedScroll.until
      && Math.abs(scrollTop - expectedScroll.top) <= 2) return;
    expectedScroll = undefined;
    // User scroll: the preview now owns the anchor.
    reportScroll();
  }

  // Takes the line at the reading line as the preview's anchor, saves the state and tells the host.
  // `known`: the line was read already, when the page made the scroll.
  function reportScroll(known?: number): void {
    ownReportDue = false;
    const scrollTop = window.scrollY;
    const line = known ?? lineAtScroll(scrollTop);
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
    supersedeOwnScroll();
  }

  // The reader or a later request moves the page: that says where it goes, and what is reported.
  function supersedeOwnScroll(): void {
    ownReportDue = false;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
  // A scroll the page makes on purpose takes the anchor at once, so the settling pass of a height
  // change made just before or after keeps it instead of re-applying the anchor of before. A scroll
  // that moves nothing keeps nothing: what the layout scrolled in the same frame stays the layout's.
  function ownScroll(run: () => void): void {
    const before = window.scrollY;
    run();
    if (window.scrollY === before) return;
    // The line of the new position is read on the layout of now.
    measureIfMoved();
    const line = lineAtScroll(window.scrollY);
    if (line === undefined) return;
    state.anchor = { line, owner: "preview" };
    if (state.editAnchor?.element) {
      const viewportTop = state.editAnchor.element.getBoundingClientRect().top;
      if (Number.isFinite(viewportTop)) state.editAnchor.viewportTop = viewportTop;
    }
    // The scroll event of this scroll is not the echo of an earlier one of the page, and a scroll of
    // the text editor still waiting for its frame is older.
    expectedScroll = undefined;
    sourceScrollSequence += 1;
    ownReportDue = true;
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

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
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

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-023
  // Keeps short identifiers whole in a table that scrolls sideways and flags the overflow so the
  // stylesheet can draw edge shadows. Attributes are written only when the value changes, so the
  // ResizeObserver never loops. All the cells are marked first, then every table is measured, then
  // the flags are written, so a page of many tables lays out once, not once per table (issue 420).
  const shortCellMarkedTables = new WeakSet<Element>();
  function markWideTables(change?: ContentChange): void {
    // A patch of a delta: the tables of the blocks it made; the others kept their verdict.
    const found = change && !change.whole
      ? change.added.flatMap((root) => [
        ...(root.matches?.("table") ? [root] : []),
        ...Array.from(root.querySelectorAll("table")),
      ])
      : Array.from(document.querySelectorAll("#sphinx-myst-preview-content table"));
    const tables = found.filter((table) => !table.closest("[data-okf-properties]"));
    tables.forEach((table) => {
      if (shortCellMarkedTables.has(table)) return;
      shortCellMarkedTables.add(table);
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
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-022
  function stabilizeLayout(): void {
    if (layoutPending) return;
    layoutPending = true;
    window.requestAnimationFrame(() => {
      layoutPending = false;
      let readerScroll = false;
      if (frame !== undefined) {
        const changed = blocks.moved() || movedAhead;
        // @implements_req SwRS-MDOKFSTUDIO-WORK-020
        // Blocks moved and a scroll is pending: with a reader's input just before, the scroll is the
        // reader's and is kept (reported below, once the new layout is measured). Without one it was
        // caused by the layout (a clamp) and the stored anchor is re-applied.
        // Rule (a), measured in Chromium 156: the browser's position is kept and becomes the
        // anchor, so the content is shifted by the height change `h` once (36 px for a 36 px paragraph)
        // and a smooth scroll runs to its end. Re-applying the anchor plus the reader's own movement
        // (rule b) shifts nothing and did not cut a smooth key scroll, but it is a scroll made by the
        // page, and its effect on a smooth wheel or touch scroll cannot be measured there (a Playwright
        // wheel is not animated), so the rule that makes no scroll of its own is kept.
        readerScroll = changed && !ownReportDue && readerIsScrolling();
        if (!changed) postScroll();
        else if (!readerScroll) frame = undefined;
      }
      movedAhead = false;
      state.activeBlockEdit?.resizeTextarea?.();
      state.activeFrontmatterEdit?.resizeTextarea?.();
      markWideTables();
      rt.parts.widthMode.update();
      measure();
      if (readerScroll) postScroll();
      // The line read when the page scrolled: with an editor open, applying the anchor reads it again,
      // and the editor may hide the block there by now.
      const ownLine = state.anchor?.line;
      applyAnchor();
      if (ownReportDue) {
        // The page's own scroll is settled: it is reported here, and its scroll event is dropped.
        frame = undefined;
        expectedScroll = { top: window.scrollY, until: Date.now() + 500 };
        reportScroll(ownLine);
      }
      rt.parts.stickyBand.updateStickyHeadings();
      rt.parts.tocColumn.remeasure();
      rt.parts.incomingChanges.layout();
      rt.bus.emit("layoutMeasured", undefined);
    });
  }

  // Scrolls silently so a document position sits at the reading line, and takes its line as the
  // anchor (the page does not post `previewScroll`: the request came from the host).
  // @implements_req SwRS-MDOKFSTUDIO-WORK-033
  function revealPositionSilently(documentY: number, sourceLine: number): void {
    supersedeOwnScroll();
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
    supersedeOwnScroll();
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
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-038
  function revealElement(target: Element): void {
    // Unfolding, or a height change not settled yet: the line is read on the layout of now.
    if (rt.parts.headingFold.reveal(target)) measure();
    else measureIfMoved();
    const rectangle = target.getBoundingClientRect?.();
    if (!rectangle) return;
    revealAt(anchorPolicy.scrollTopForY(rectangle.top + window.scrollY, readingOffset(), maxScrollTop()));
  }

  return {
    stateSnapshot,
    lineAtScroll,
    maxScrollTop,
    programmaticScroll,
    ownScroll,
    applyAnchor,
    beginEditAnchor,
    anchorField,
    frontmatterPinFields,
    blockPinFields,
    restoreState,
    openDisclosures: () => disclosures.indices(),
    disclosuresChanged: () => disclosures.changed(),
    measure,
    measureIfMoved,
    nearElements: () => blocks.entries().map((entry) => entry.element),
    onZoneChange: (listener) => { zoneListeners.push(listener); },
    remapLines,
    stabilizeLayout,
    markWideTables,
    settleBlockList: () => blocks.settle(),
    blockListChanged: (change, wasCurrent) => blocks.contentChanged(change, wasCurrent),
    keepReadingLine,
    revealElement,
    entryForLine,
    revealPositionSilently,
    // @implements_req SwRS-MDOKFSTUDIO-WORK-018
    followSourceScroll(message) {
      markSourceLine(Number(message.selectionLine ?? message.line));
      if (!settings.scrollPreviewWithEditor && message.reveal !== true) return;
      const line = Number(message.line);
      if (!Number.isFinite(line) || line < 1) return;
      lastPostedLine = anchorPolicy.editorTopLine(line);
      // The editor leads: its first visible line is the anchor.
      state.anchor = { line, owner: "editor" };
      supersedeOwnScroll();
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
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-060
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
        ? blocks.entryContaining(fragmentSourceLine)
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
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-038
      // A target inside a folded section unfolds it first, then the layout is measured again, as it is
      // after a height change not settled yet.
      if (rt.parts.headingFold.reveal(target)) measure();
      else measureIfMoved();
      const rectangle = target.getBoundingClientRect?.();
      if (!rectangle) return;
      const mappedScrollTop = mappedEntry && Number.isInteger(fragmentSourceLine)
        ? scrollAtLine(fragmentSourceLine)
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
