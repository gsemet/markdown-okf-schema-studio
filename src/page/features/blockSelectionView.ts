/**
 * Block selection in edit mode: a contiguous run of top-level body blocks, built with Shift+click
 * and Shift+Arrow. The model is `modules/blockSelection.ts`; this part reads the blocks from the
 * page, marks them and announces the count. Copy, cut and paste of whole blocks as Markdown
 * (Cmd/Ctrl+C, +X, +V) send source lines to the host, which owns the clipboard and the edit.
 */

import { isApplePlatform } from "../pageSettings";
import type { BlockSelectionView, PageRuntime, PendingBlockSelection, SelectionAnchor } from "./pageRuntime";
import { editInFlight } from "./detachedSaveState";
import { installStructuralNavigationView } from "./structuralNavigationView";

/** The selection view of a page. */
export function installBlockSelectionView(rt: PageRuntime): BlockSelectionView {
  const { document, window, context, host, state } = rt;
  const { blockSelection } = rt.tools;
  let selectionElements: Element[] = [];
  // The anchor and a pending selection are remembered by position among the body blocks, with the
  // block count they were read at: a line number goes stale when an edit adds or removes lines,
  // and a different block count means the ordinal no longer names the same block.
  let selectionAnchor: SelectionAnchor | undefined;
  let selectionStatus: HTMLElement | undefined;
  let blocksFlight: { timer: number } | undefined;
  let selectionNoticeTimer: number | undefined;

  function syncSelectionModel(): HTMLElement[] {
    const blocks = rt.blocks.selectableBlocks();
    blockSelection.setBlocks(blocks.map((block) => ({
      ...rt.blocks.blockRange(block),
      included: rt.blocks.isIncludedBlock(block),
    })));
    return blocks;
  }

  function ensureSelectionStatus(): HTMLElement {
    if (!selectionStatus) {
      selectionStatus = document.createElement("div");
      selectionStatus.className = "sphinx-preview-selection-status";
      selectionStatus.setAttribute("role", "status");
      selectionStatus.setAttribute("aria-live", "polite");
      document.body?.appendChild(selectionStatus);
    }
    return selectionStatus;
  }

  function announceSelection(count: number): void {
    if (!selectionStatus && count === 0) return;
    ensureSelectionStatus().textContent = count === 0 ? "" : count + (count === 1 ? " block selected" : " blocks selected");
  }

  const structural = installStructuralNavigationView(rt, {
    selectTopLevel(index) {
      const blocks = syncSelectionModel();
      blockSelection.clear();
      selectAmong(blocks, undefined, index);
      rememberSelectionAnchor(blocks[index]);
    },
    announce(text) {
      ensureSelectionStatus().textContent = text;
    },
  });

  function renderBlockSelection(blocks: HTMLElement[]): void {
    structural.reset();
    selectionElements.forEach((element) => element.removeAttribute("data-sphinx-preview-block-selected"));
    selectionElements = blockSelection.indices()
      .map((index) => blocks[index])
      .filter((block): block is HTMLElement => Boolean(block))
      .map((block) => block.closest?.("pre") || block);
    selectionElements.forEach((element) => element.setAttribute("data-sphinx-preview-block-selected", "true"));
    announceSelection(selectionElements.length);
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-020
    // A selection that just moved owns the block actions; none left gives them back to the pointer.
    const root = document.documentElement;
    if (selectionElements.length > 0) root?.setAttribute?.("data-sphinx-preview-actions-owner", "keyboard");
    else root?.removeAttribute?.("data-sphinx-preview-actions-owner");
    rt.blockMoves.updateMoveLabels(blocks);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-026
  // A selection that waits for a save (pendingBlockSelection) survives the patch that clears the
  // old one; every other reason to clear drops it too.
  function clearBlockSelection(keepPending = false): void {
    if (!keepPending) state.pendingBlockSelection = undefined;
    const hadBlank = rt.blankLines.selected() !== undefined;
    if (hadBlank) rt.blankLines.select(undefined);
    if (!blockSelection.isActive() && selectionElements.length === 0 && !hadBlank) return;
    blockSelection.clear();
    renderBlockSelection([]);
  }

  // The anchor is named by position among the body blocks, which takes every block of the page: it is
  // read when something uses it, or when a content patch is about to replace the blocks, not when an
  // editor opens (SwRS-MDOKFSTUDIO-EDIT-139).
  let rememberedBlock: { block: Element | undefined } | undefined;
  function rememberSelectionAnchor(block: Element | undefined): void {
    rememberedBlock = { block };
    selectionAnchor = undefined;
  }

  function settleSelectionAnchor(): void {
    if (!rememberedBlock) return;
    const { block } = rememberedBlock;
    rememberedBlock = undefined;
    const blocks = rt.blocks.selectableBlocks();
    const element = block?.closest ? rt.insertPoints.blockOfTarget(block) : block;
    const index = blocks.indexOf(element as HTMLElement);
    selectionAnchor = index >= 0 ? { index, count: blocks.length } : undefined;
  }

  // The block the free end of the selection sits on: gets the focus so the keyboard (and a screen
  // reader) follows it.
  function focusSelectionEnd(blocks: HTMLElement[], scroll = true): void {
    const anchorIndex = blockSelection.anchorIndex;
    const free = blockSelection.startIndex === anchorIndex ? blockSelection.endIndex : blockSelection.startIndex;
    const block = blocks[free!];
    if (!block) return;
    block.setAttribute("tabindex", "-1");
    if (scroll) rt.scroll.ownScroll(() => block.scrollIntoView?.({ block: "nearest", inline: "nearest" }));
    block.focus?.({ preventScroll: true });
  }

  // Shift+click without an open editor: select from the anchor to the clicked block.
  // `scroll` false keeps the page where it is: a block left selected by a closing editor is already
  // where the reader saw it.
  function selectBlocksNow(anchor: SelectionAnchor | undefined, targetIndex: number, scroll = true): void {
    selectAmong(syncSelectionModel(), anchor, targetIndex, scroll);
  }

  // The same for a caller that has just read `blocks` into the selection model: no second read.
  function selectAmong(blocks: HTMLElement[], anchor: SelectionAnchor | undefined, targetIndex: number,
    scroll = true): void {
    if (!(targetIndex >= 0 && targetIndex < blocks.length)) return;
    rt.blankLines.select(undefined);
    if (!blockSelection.isActive()) {
      const known = anchor && anchor.count === blocks.length && anchor.index < blocks.length;
      blockSelection.setAnchor(known ? anchor.index : targetIndex);
    }
    if (!blockSelection.extendTo(targetIndex)) {
      renderBlockSelection(blocks);
      return;
    }
    renderBlockSelection(blocks);
    window.getSelection?.()?.removeAllRanges?.();
    focusSelectionEnd(blocks, scroll);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-025
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
  function selectBlocksTo(node: Element): void {
    const block = rt.insertPoints.blockOfTarget(node);
    if (!block || block.getAttribute("data-okf-properties") !== null) return;
    if (state.activeFrontmatterEdit) return;
    const blocks = rt.blocks.selectableBlocks();
    const targetIndex = blocks.indexOf(block);
    settleSelectionAnchor();
    const anchor = blockSelection.isActive() ? undefined : selectionAnchor;
    const edit = state.activeBlockEdit;
    if (edit) {
      // The open editor is saved first; the blocks are selected once its patch is in. The edit
      // may add or remove lines, so the blocks are named by position, not by line.
      if (edit.finishing || rt.blockEditor.postBlockEditSave(true)) {
        state.pendingBlockSelection = { anchor, targetIndex, count: blocks.length };
        return;
      }
      if (state.activeBlockEdit) rt.blockEditor.closeBlockEdit(true);
    }
    selectBlocksNow(anchor, targetIndex);
  }

  // Applied on the first patch after the save. When the edit changed the number of blocks the
  // positions no longer name the same blocks: nothing is selected rather than something else.
  function applyPendingBlockSelection(): void {
    const pending = state.pendingBlockSelection;
    state.pendingBlockSelection = undefined;
    if (!pending || !state.editMode || editInFlight(state)) return;
    if (pending.blank) {
      selectBlankAfterDelete(pending.blank);
      return;
    }
    const count = rt.blocks.selectableBlocks().length;
    if (pending.afterDelete) {
      selectAfterDelete(pending, count);
      return;
    }
    if (count !== pending.count) return;
    selectBlocksNow(pending.anchor, pending.targetIndex, pending.quiet !== true);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-052
  // After a blank line was removed: the blank-line block of the same line number in the same run (the
  // next blank line took its number), else the one just above it in that run, else nothing is selected,
  // so a further Delete or Backspace posts nothing.
  function selectBlankAfterDelete(deleted: NonNullable<PendingBlockSelection["blank"]>): void {
    const inRun = rt.blankLines.blocks().map((block) => ({ block, run: rt.blankLines.runOf(block)! }))
      .filter(({ run }) => run.first === deleted.first && run.itemLine === deleted.itemLine
        && run.containerLine === deleted.containerLine);
    const next = inRun.find(({ run }) => run.line === deleted.line) ?? inRun.find(({ run }) => run.line === deleted.line - 1);
    if (next) selectBlank(next.block, false);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
  // The block that took the deleted block's place is selected, else the one above; with no block
  // left the Start writing button gets the focus.
  function selectAfterDelete(pending: PendingBlockSelection, count: number): void {
    if (count > pending.count) return;
    if (count === 0) {
      const start = rt.insertPoints.points().find((point) =>
        point.className.split(" ").includes("sphinx-preview-insert-point--start"));
      start?.querySelector?.<HTMLElement>("button")?.focus?.({ preventScroll: true });
      return;
    }
    selectBlocksNow(undefined, Math.min(pending.targetIndex, count - 1), pending.quiet !== true);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
  /** True while a delete waits for its render: a second one would name lines that moved. */
  function deleteWaitsForRender(): boolean {
    const pending = state.pendingBlockSelection;
    return pending?.afterDelete === true && Date.now() - (pending.at ?? 0) < 5000;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
  /** Sends the delete of the blocks `startIndex`.. (`range`) and remembers where the selection goes. */
  function postDelete(blocks: HTMLElement[], startIndex: number, range: { line: number; endLine: number }): boolean {
    if (blocksFlight || deleteWaitsForRender()) return false;
    const first = blocks[startIndex];
    postBlocksMessage("previewBlocksDelete", { line: range.line, endLine: range.endLine },
      first?.closest?.("pre") || first);
    state.pendingBlockSelection = {
      anchor: undefined, targetIndex: startIndex, count: blocks.length, quiet: true, afterDelete: true, at: Date.now(),
    };
    return true;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-052
  /** Sends the delete of one blank line; the blank-line block now at its place (else the one above) gets the selection. */
  function requestDeleteBlankLines(block: HTMLElement): boolean {
    const run = rt.blankLines.runOf(block);
    if (!run || !state.editMode || editInFlight(state) || state.activeFrontmatterEdit) return false;
    if (blocksFlight || deleteWaitsForRender()) return false;
    const blocks = syncSelectionModel();
    postBlocksMessage("previewBlankRunDelete", { line: run.line, endLine: run.line }, block);
    state.pendingBlockSelection = {
      anchor: undefined,
      targetIndex: 0,
      count: blocks.length,
      quiet: true,
      afterDelete: true,
      at: Date.now(),
      blank: {
        line: run.line,
        first: run.first,
        ...(run.itemLine !== undefined ? { itemLine: run.itemLine } : {}),
        ...(run.containerLine !== undefined ? { containerLine: run.containerLine } : {}),
      },
    };
    return true;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
  /**
   * The one dispatch of Delete and Backspace: the selected blocks go. Nothing without a block
   * selection, and nothing while the structural cursor is below the top level.
   */
  function deleteSelection(): boolean {
    const blank = rt.blankLines.selected();
    if (blank) return requestDeleteBlankLines(blank);
    if (!blockSelection.isActive() || structural.isBelowTopLevel()) return false;
    const blocks = syncSelectionModel();
    const range = blockSelection.range();
    return range !== undefined && postDelete(blocks, blockSelection.startIndex!, range);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
  function requestDeleteBlock(block: HTMLElement): boolean {
    if (!state.editMode || editInFlight(state) || state.activeFrontmatterEdit) return false;
    const blocks = syncSelectionModel();
    if (blockSelection.isActive() && blocks[blockSelection.endIndex!] === block) {
      const range = blockSelection.range();
      return range !== undefined && postDelete(blocks, blockSelection.startIndex!, range);
    }
    const index = blocks.indexOf(block);
    return index >= 0 && postDelete(blocks, index, rt.blocks.blockRange(block));
  }

  function showSelectionNotice(text: string): void {
    ensureSelectionStatus().textContent = text;
    window.clearTimeout(selectionNoticeTimer);
    selectionNoticeTimer = window.setTimeout(() => announceSelection(selectionElements.length), 4000);
  }

  function clipboardKey(event: KeyboardEvent): "c" | "x" | "v" | undefined {
    if (event.isComposing || event.shiftKey || event.altKey) return undefined;
    const apple = isApplePlatform();
    if (!(apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return undefined;
    const key = event.key && event.key !== "Unidentified" ? String(event.key).toLowerCase()
      : (event.code === "KeyC" ? "c" : event.code === "KeyX" ? "x" : event.code === "KeyV" ? "v" : "");
    return key === "c" || key === "x" || key === "v" ? key : undefined;
  }

  function postBlocksMessage(type: string, fields: Record<string, unknown>, element?: Element | null): void {
    const top = element?.getBoundingClientRect?.().top;
    host.postMessage({
      type,
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      ...fields,
      ...(type !== "previewBlocksCopy" && top !== undefined && Number.isFinite(top) && Math.abs(top) <= 100000
        ? { pinViewportTop: top } : {}),
    });
    blocksFlight = { timer: window.setTimeout(() => { blocksFlight = undefined; }, 5000) };
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
  // The block that gets the selection on the first Up or Down: the first one that reaches into the
  // viewport, that is the block nearest its top. Included blocks never join a selection.
  function topVisibleIndex(blocks: HTMLElement[]): number {
    const usable = blocks.map((block, index) => ({ block, index }))
      .filter(({ block }) => !rt.blocks.isIncludedBlock(block));
    const visible = usable.find(({ block }) => {
      const rect = block.getBoundingClientRect();
      return (rect.bottom ?? rect.top + rect.height) > 0;
    });
    return (visible ?? usable[0])?.index ?? -1;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-049
  // A blank-line block is the current stop: only the blank-line blocks and the body blocks, by line.
  function selectBlank(block: HTMLElement, scroll = true): void {
    if (blockSelection.isActive()) {
      blockSelection.clear();
      renderBlockSelection([]);
    }
    rt.blankLines.select(block, scroll);
    ensureSelectionStatus().textContent = "Blank line selected";
    document.documentElement?.setAttribute?.("data-sphinx-preview-actions-owner", "keyboard");
  }

  interface Stop {
    block: HTMLElement;
    index: number;
    blank: boolean;
    line: number;
    endLine: number;
  }

  function stops(blocks: HTMLElement[]): Stop[] {
    const list: Stop[] = blocks.map((block, index) => ({ block, index, blank: false, ...rt.blocks.blockRange(block) }))
      .filter((stop) => !rt.blocks.isIncludedBlock(stop.block));
    rt.blankLines.blocks().forEach((block) => {
      const run = rt.blankLines.runOf(block);
      if (run) list.push({ block, index: -1, blank: true, ...run });
    });
    // On equal lines a body block comes before the blank-line blocks it holds (the sort is stable).
    return list.sort((a, b) => a.line - b.line || Number(a.blank) - Number(b.blank));
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-050
  /**
   * The stop next to `from` (a blank-line block, or the free end of the block selection), in the
   * order of the first lines: a list is followed by the blank-line blocks inside it, then by the
   * block after it. `skipBlank` passes over the blank-line blocks.
   */
  function neighbourStop(blocks: HTMLElement[], delta: number, from: HTMLElement | undefined, skipBlank = false): Stop | undefined {
    const all = stops(blocks);
    let currentBlock = from;
    if (!currentBlock && blockSelection.isActive()) {
      const free = blockSelection.startIndex === blockSelection.anchorIndex ? blockSelection.endIndex! : blockSelection.startIndex!;
      currentBlock = blocks[free];
    }
    if (!currentBlock) return undefined;
    // By position in the sorted stops, never by line: a container and the blank-line block that
    // starts on its first line have the same line.
    const position = all.findIndex((stop) => stop.block === currentBlock);
    if (position < 0) return undefined;
    for (let index = position + delta; index >= 0 && index < all.length; index += delta) {
      if (!skipBlank || !all[index].blank) return all[index];
    }
    return undefined;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-050
  // Plain Up / Down: without a selection the block nearest the top of the viewport is selected; with
  // one, the selection collapses onto the neighbour of its free end (skipping included blocks).
  function stepSelection(delta: number, fromBlank?: HTMLElement): void {
    const blocks = syncSelectionModel();
    const blank = fromBlank ?? rt.blankLines.selected();
    if (blank || (blockSelection.isActive() && rt.blankLines.blocks().length > 0)) {
      const next = neighbourStop(blocks, delta, blank);
      if (!next) return;
      if (next.blank) {
        selectBlank(next.block);
        return;
      }
      blockSelection.clear();
      selectAmong(blocks, undefined, next.index);
      rememberSelectionAnchor(blocks[next.index]);
      return;
    }
    if (blocks.length === 0) return;
    let target: number;
    if (blockSelection.isActive()) {
      const free = blockSelection.startIndex === blockSelection.anchorIndex ? blockSelection.endIndex! : blockSelection.startIndex!;
      target = free;
      for (let next = free + delta; next >= 0 && next < blocks.length; next += delta) {
        if (!rt.blocks.isIncludedBlock(blocks[next])) {
          target = next;
          break;
        }
      }
    } else {
      target = topVisibleIndex(blocks);
    }
    if (target < 0) return;
    blockSelection.clear();
    selectAmong(blocks, undefined, target);
    rememberSelectionAnchor(blocks[target]);
  }

  /**
   * True for a key target that is the page itself: the document, its body or the content root
   * (`<main tabindex="-1">`, which a click on the margin or a window that comes back focuses).
   */
  function isPageTarget(target: EventTarget | null): boolean {
    return !(target instanceof Element) || target === document.body || target === document.documentElement
      || target === document.getElementById?.("sphinx-myst-preview-content");
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
  // The window or the tab comes back with the page itself holding the focus: the selection is
  // restored (its block, else the last one the keyboard selected, else the block nearest the top of
  // the viewport) and the focus moves to that block, so Up / Down carry on and the page never shows
  // the focus ring. A focus on a toolbar button, a block or an editor is left alone.
  function restoreBlockSelection(): void {
    if (!state.editMode || editInFlight(state) || state.activeFrontmatterEdit) return;
    if (document.visibilityState === "hidden") return;
    if (!isPageTarget(document.activeElement ?? null)) return;
    const blocks = syncSelectionModel();
    if (blocks.length === 0) return;
    if (blockSelection.isActive()) {
      focusSelectionEnd(blocks, false);
      return;
    }
    settleSelectionAnchor();
    const remembered = selectionAnchor && selectionAnchor.count === blocks.length
      && selectionAnchor.index < blocks.length && !rt.blocks.isIncludedBlock(blocks[selectionAnchor.index])
      ? selectionAnchor.index : undefined;
    const target = remembered ?? topVisibleIndex(blocks);
    if (target < 0) return;
    selectBlocksNow(undefined, target, false);
    rememberSelectionAnchor(blocks[target]);
  }

  /**
   * The target of a plain key (no modifier) that the block selection may take: edit mode with no
   * editor open, on a block, the edit-mode toggle or the page itself. `focused` is the top-level
   * block the key target sits in. Undefined when the key is not ours.
   */
  function plainKeyTarget(event: KeyboardEvent): { focused: HTMLElement | undefined; blank?: HTMLElement } | undefined {
    if (!state.editMode || event.isComposing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return undefined;
    if (editInFlight(state) || state.activeFrontmatterEdit || event.defaultPrevented) return undefined;
    const target = event.target;
    const toggle = target instanceof Element && target === rt.editModeButton;
    if (!toggle && ownsKeys(target, "[data-sphinx-preview-block-editor], [data-okf-properties], [data-okf-frontmatter-editor]", true)) return undefined;
    const blank = rt.blankLines.blockOfTarget(target);
    if (blank) return { focused: undefined, blank };
    const focused = target instanceof Element ? rt.insertPoints.blockOfTarget(target) : undefined;
    if (!toggle && !focused && !isPageTarget(target)) return undefined;
    return { focused };
  }

  /** True for a key target that keeps its own keys (a text box, a field, an editor, the properties). */
  function ownsKeys(target: EventTarget | null, selector: string, contentEditable: boolean): boolean {
    return target instanceof Element
      && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
        || (contentEditable && (target as HTMLElement).isContentEditable)
        || Boolean(target.closest(selector)));
  }

  return {
    syncSelectionModel,
    renderBlockSelection,
    clearBlockSelection,
    rememberSelectionAnchor,
    settleSelectionAnchor,
    selectBlocksNow,
    selectBlocksTo,
    applyPendingBlockSelection,
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
    finishEditorWithSelection(kind, action) {
      const edit = state.activeBlockEdit;
      const blocks = rt.blocks.selectableBlocks();
      const element = edit && !edit.selectedCell && edit.insertAfterLine === undefined
        ? rt.insertPoints.blockOfTarget(edit.renderedTarget || edit.target) : undefined;
      const index = element ? blocks.indexOf(element) : -1;
      action();
      if (!edit || index < 0) return;
      const waiting = state.activeBlockEdit === edit
        || (kind === "cancel" && edit.hasAutosavedChange === true);
      if (state.activeBlockEdit !== edit) selectBlocksNow(undefined, index, false);
      // An emptied block that the host deletes: the selection goes to the block that took its place.
      const deleting = kind === "save" && edit.deleteWhenEmpty === true && (edit.lastPostedText ?? "x").trim() === "";
      if (waiting) {
        state.pendingBlockSelection = {
          anchor: undefined, targetIndex: index, count: blocks.length, quiet: true,
          ...(deleting ? { afterDelete: true, at: Date.now() } : {}),
        };
      }
    },
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-029
    requestDeleteBlock,
    requestDeleteBlankLines,
    receiveBlocksResult(message) {
      if (blocksFlight) window.clearTimeout(blocksFlight.timer);
      blocksFlight = undefined;
      if (message.ok === true) {
        if (message.op === "copy") showSelectionNotice("Copied as Markdown");
        // A delete keeps its selection until the render: the patch selects the block that took the place.
        else if (message.op !== "delete" && message.op !== "delete-blank-lines") clearBlockSelection();
        return;
      }
      if ((message.op === "delete" || message.op === "delete-blank-lines") && state.pendingBlockSelection?.afterDelete) state.pendingBlockSelection = undefined;
      if (typeof message.reason === "string") showSelectionNotice(message.reason);
    },
    bindKeys() {
      // Shift+Arrow on a focused block or on a selection extends or shrinks it. Alt+Arrow (move) and
      // the Ctrl/Cmd chords are other gestures; the text box, fields and the property table keep
      // their own keys.
      document.addEventListener("keydown", (event) => {
        if (!state.editMode || event.isComposing || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        if (editInFlight(state) || state.activeFrontmatterEdit) return;
        const target = event.target;
        if (ownsKeys(target, "[data-sphinx-preview-block-editor], [data-okf-properties], [data-okf-frontmatter-editor]", true)) return;
        const blank = blockSelection.isActive() ? undefined
          : rt.blankLines.blockOfTarget(target) ?? rt.blankLines.selected();
        if (blank) {
          // A blank-line block never joins a selection: Shift+Arrow starts one on its neighbour.
          const blocks = syncSelectionModel();
          event.preventDefault?.();
          event.stopPropagation?.();
          const next = neighbourStop(blocks, event.key === "ArrowUp" ? -1 : 1, blank, true);
          if (!next) return;
          rt.blankLines.select(undefined);
          blockSelection.extendBy(0, next.index);
          renderBlockSelection(blocks);
          rememberSelectionAnchor(blocks[next.index]);
          focusSelectionEnd(blocks);
          return;
        }
        const focused = target instanceof Element ? rt.insertPoints.blockOfTarget(target) : undefined;
        // With a selection the keys are ours only on a block, an insertion bar or the page itself:
        // toolbar buttons and menus keep their arrow keys.
        if (!focused && target instanceof Element && !isPageTarget(target)
          && !target.closest(".sphinx-preview-insert-point")) return;
        const blocks = syncSelectionModel();
        if (!blockSelection.isActive() && (!focused || focused.getAttribute("data-okf-properties") !== null)) return;
        const index = focused ? blocks.indexOf(focused) : -1;
        if (!blockSelection.isActive() && index < 0) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        blockSelection.extendBy(event.key === "ArrowUp" ? -1 : 1, index);
        renderBlockSelection(blocks);
        if (blockSelection.isActive()) {
          rememberSelectionAnchor(blocks[blockSelection.anchorIndex!]);
          focusSelectionEnd(blocks);
        }
      });

      // @implements_req SwRS-MDOKFSTUDIO-EDIT-038
      // Structural keys: Right goes down a level, Left and Escape up, the arrows walk table cells.
      // Registered before the plain-key listener and the page input, so Enter on a cell is ours.
      document.addEventListener("keydown", (event) => {
        if (!/^(Arrow(Left|Right|Up|Down)|Escape|Enter)$/.test(event.key) || !plainKeyTarget(event)) return;
        if (!structural.handleKey(event)) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        event.stopImmediatePropagation?.();
      });

      // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
      // Keyboard-only editing: plain Up / Down move the block selection, Enter opens the selected
      // block (the Enter of a focused block is the page input's; this one covers a page that lost
      // the focus to the body). The edit-mode toggle may hold the focus right after it was pressed.
      document.addEventListener("keydown", (event) => {
        const keyed = plainKeyTarget(event);
        if (!keyed) return;
        const { focused, blank } = keyed;
        const arrow = event.key === "ArrowUp" || event.key === "ArrowDown";
        if (!arrow && event.key !== "Enter") return;
        if (arrow) {
          event.preventDefault?.();
          event.stopPropagation?.();
          stepSelection(event.key === "ArrowUp" ? -1 : 1, blank);
          return;
        }
        // @implements_req SwRS-MDOKFSTUDIO-EDIT-051
        const opening = blank ?? (focused ? undefined : rt.blankLines.selected());
        if (opening) {
          if (event.target instanceof Element && event.target.closest("button")) return;
          event.preventDefault?.();
          event.stopPropagation?.();
          rt.blankLines.open(opening);
          return;
        }
        if (focused || !blockSelection.isActive()) return;
        const blocks = syncSelectionModel();
        const free = blockSelection.startIndex === blockSelection.anchorIndex ? blockSelection.endIndex : blockSelection.startIndex;
        const block = blocks[free!];
        if (!block) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        rt.editMode.openMappedEditor(block, block);
      });

      window.addEventListener("focus", restoreBlockSelection);
      document.addEventListener("visibilitychange", restoreBlockSelection);

      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || (!blockSelection.isActive() && !rt.blankLines.selected())) return;
        if (ownsKeys(event.target, "[data-sphinx-preview-block-editor], [data-okf-frontmatter-editor]", false)) return;
        event.preventDefault?.();
        clearBlockSelection();
      });

      // @implements_req SwRS-MDOKFSTUDIO-EDIT-028
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-030
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-023
      // With a block selection Cmd/Ctrl+C and +X send its source lines to the host; Cmd/Ctrl+V
      // pastes after the selection or after the block of a focused "+" bar.
      document.addEventListener("keydown", (event) => {
        const key = clipboardKey(event);
        if (!key || !state.editMode || editInFlight(state) || state.activeFrontmatterEdit) return;
        const target = event.target;
        if (ownsKeys(target, "[data-sphinx-preview-block-editor], [data-okf-properties], [data-okf-frontmatter-editor]", true)) return;
        const blocks = syncSelectionModel();
        const range = blockSelection.isActive() ? blockSelection.range() : undefined;
        const point = target instanceof Element ? target.closest(".sphinx-preview-insert-point") : null;
        const blank = range ? undefined : rt.blankLines.blockOfTarget(target) ?? rt.blankLines.selected();
        const blankRun = blank ? rt.blankLines.runOf(blank) : undefined;
        if (key !== "v" && !range) return;
        if (key === "v" && !range && !point && !blankRun) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        if (blocksFlight) return;
        if (key === "v" && blank && blankRun) {
          // @implements_req SwRS-MDOKFSTUDIO-EDIT-051
          postBlocksMessage("previewBlocksPaste", {
            insertAfterLine: blankRun.line - 1,
            replaceBlankRun: {
              line: blankRun.line,
              endLine: blankRun.line,
              ...(blankRun.itemLine !== undefined ? { itemLine: blankRun.itemLine } : {}),
              ...(blankRun.containerLine !== undefined ? { containerLine: blankRun.containerLine } : {}),
            },
          }, blank);
          return;
        }
        if (key === "c" && range) {
          postBlocksMessage("previewBlocksCopy", { line: range.line, endLine: range.endLine });
        } else if (key === "x" && range) {
          postBlocksMessage("previewBlocksCut", { line: range.line, endLine: range.endLine },
            blocks[blockSelection.startIndex!]?.closest?.("pre") || blocks[blockSelection.startIndex!]);
        } else if (key === "v") {
          const move = point ? rt.insertPoints.moves.get(point) : undefined;
          if (!range && move && rt.blocks.isIncludedBlock(move.block)) {
            showSelectionNotice("Text cannot be pasted next to a block that comes from an included file.");
            return;
          }
          const anchorBlock = range ? blocks[blockSelection.endIndex!] : move?.block;
          const afterLine = range ? range.endLine : Number(point!.getAttribute("data-sphinx-insert-after-line"));
          if (!Number.isSafeInteger(afterLine) || afterLine < 0) return;
          postBlocksMessage("previewBlocksPaste", {
            insertAfterLine: afterLine,
            ...(anchorBlock ? { pinLine: rt.blocks.blockRange(anchorBlock).line } : {}),
          }, anchorBlock?.closest?.("pre") || anchorBlock);
        }
      });

      // @implements_req SwRS-MDOKFSTUDIO-EDIT-048
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-004
      // Delete and Backspace delete the selected blocks. Only a block selection owns them: a merely
      // focused block, a focused button or link, a text box, the properties table and an open editor
      // keep their keys.
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Delete" && event.key !== "Backspace") return;
        const keyed = plainKeyTarget(event);
        if (!keyed || (!blockSelection.isActive() && !rt.blankLines.selected())) return;
        const target = event.target;
        if (target instanceof Element && target.closest("button, a, summary, .sphinx-preview-insert-point")) return;
        // A blank-line block that is only focused keeps its keys: it never deletes other blocks.
        if (keyed.blank && keyed.blank !== rt.blankLines.selected()) return;
        if (keyed.focused && blockSelection.isActive()) {
          const blocks = syncSelectionModel();
          if (!blockSelection.indices().some((index) => blocks[index] === keyed.focused)) return;
        }
        event.preventDefault?.();
        event.stopPropagation?.();
        deleteSelection();
      });

      // Shift+mousedown on a block would extend the browser's text selection under the block
      // selection; edit mode already turns a click into an edit, so the native range adds nothing.
      document.addEventListener("mousedown", (event) => {
        if (!state.editMode || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        if (!(target instanceof Element)
          || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)
          || target.closest("a")
          || target.closest("[data-okf-properties], [data-sphinx-preview-block-editor], .sphinx-preview-insert-point")) return;
        if (!rt.insertPoints.blockOfTarget(target)) return;
        event.preventDefault?.();
      });
    },
  };
}
