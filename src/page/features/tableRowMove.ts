/**
 * Moves the body rows and the columns of a pipe table or a MyST list-table in edit mode. Each body
 * row shows the handle of the frontmatter list editor just left of the table, outside it and
 * centred on its row; each column shows the same mark, turned, just above the table, outside its
 * cells and centred on its column. Dragging a handle onto another row or column (anywhere over the
 * table or its handle strip: the marker shows on the nearest gap and follows the pointer), or Alt+Up
 * and Alt+Down (Alt+Left and Alt+Right for a column) on the focused handle, moves it. The handles live
 * in a layer of their own over the page (a table scrolls sideways and would clip a handle placed
 * inside it), placed from the rectangles of the rows and header cells; a table that leaves no room
 * on its left is pushed right. The page asks the host for the table source, moves the row or the
 * column on the source and saves the whole table as one edit (one undo step), without opening a
 * cell editor. While a cell editor of the same pipe table is open, the move is made on its model
 * and saved with it, so a handle never refuses a drag.
 */

import { blockEditFitsMessage } from "../../core/protocol/editLimits";
import type { PreviewEditSourceMessage } from "../../core/protocol/hostToPage";
import { containedTable } from "../modules/tableInContainer";
import { elementsWithin } from "../modules/elementsWithin";
import type { BlockEdit, PageRuntime, TableRowMove } from "./pageRuntime";

/** How long a move waits for the host source before the handle is usable again. */
const MOVE_TIMEOUT_MS = 5000;

/** What a handle moves: a body row of the table, or a column of it. */
type Axis = "row" | "column";

/** A move waiting for the source of its table. */
interface PendingMove {
  editId: string;
  line: number;
  endLine: number;
  axis: Axis;
  from: number;
  to: number;
  listTable: boolean;
  timer: number;
}

// The handle of each body row and of each column, with the table it moves and the row or header
// cell it is centred on, and the style last written on it (a handle is written only when its
// place changed).
interface HandleEntry {
  handle: HTMLElement; axis: Axis; index: number; element: HTMLElement; table: HTMLTableElement;
  shown: { display: string; left?: string; top?: string };
}
// The handles of one table, kept across a content patch while the table has the same row elements
// and the same header cells in the same order.
interface TableHandles {
  table: HTMLTableElement;
  rows: HTMLElement[];
  headers: HTMLElement[];
  entries: HandleEntry[];
  // The geometry the table had when it was last found pushed (see `position`), or undefined.
  pushedGeometry: string | undefined;
}

/** The row moves of a page. */
export function installTableRowMove(rt: PageRuntime): TableRowMove {
  const { document, window, context, host, state } = rt;
  const kept = new Map<HTMLTableElement, TableHandles>();
  // Every handle of the page, in the order of the tables (the keyboard order of the layer).
  const entries: HandleEntry[] = [];
  // The rows and cells that already carry the drag listeners: a table the page kept in place across
  // a render must not get them twice.
  const bound = new WeakSet<Element>();
  let layer: HTMLElement | undefined;
  let positionFrame = false;
  let observing = false;
  let zoneBound = false;
  let pending: PendingMove | undefined;
  let dragged: { axis: Axis; index: number; table: HTMLTableElement } | undefined;
  let dropTarget: { axis: Axis; index: number; table: HTMLTableElement } | undefined;
  let dropBefore = false;
  // After a move the page renders anew: the handle of the moved row or column takes the focus
  // back, so the keyboard move can be repeated.
  // The save is posted: the rows on the page are stale until the render of the edit arrives.
  let settleTimer: number | undefined;
  let focusAfterRender: { line: number; axis: Axis; index: number } | undefined;

  const cellOf = (row: Element | undefined, column: number): HTMLTableCellElement | undefined =>
    (row as HTMLTableRowElement | undefined)?.cells?.[column];

  // The table is a {list-table}: inside a figure, its cells hold paragraphs.
  function isListTable(table: HTMLTableElement, headerCount: number): boolean {
    if (table.parentElement?.tagName !== "FIGURE") return false;
    // The first child of the cell that is not a row handle.
    const content = Array.from(cellOf(table.rows?.[headerCount] ?? table.rows?.[0], 0)?.children ?? [])
      .find((child) => child.getAttribute("data-okf-row-handle") === null);
    return content?.tagName === "P";
  }

  // The rows that never move: the header rows of the rendered table (one for a pipe table).
  function headerCount(table: HTMLTableElement): number {
    const head = table.tHead?.rows?.length;
    return typeof head === "number" && head > 0 ? head : 1;
  }

  // A pipe table or a {list-table} that is a mapped block of its own, outside an include and the
  // properties table. An HTML table and a captioned {table} are not offered.
  function mappedTable(table: HTMLTableElement): boolean {
    if (table.getAttribute("data-sphinx-source-line") === null) return false;
    if (table.closest("[data-okf-properties]") || rt.blocks.isIncludedBlock(table)) return false;
    const rows = table.rows;
    if (!rows || rows.length < 1) return false;
    const header = headerCount(table);
    if (table.parentElement?.tagName === "FIGURE") return isListTable(table, header);
    return !Array.from(cellOf(rows[header], 0)?.children ?? []).some((child) => child.tagName === "P");
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-002
  // With at least two body rows.
  function movableRows(table: HTMLTableElement): boolean {
    return mappedTable(table) && table.rows.length >= headerCount(table) + 2;
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-004
  // With at least two columns.
  function movableColumns(table: HTMLTableElement): boolean {
    return mappedTable(table) && (table.rows[0]?.cells?.length ?? 0) >= 2;
  }

  function bodyRows(table: HTMLTableElement): HTMLTableRowElement[] {
    return Array.from(table.rows).slice(headerCount(table));
  }

  function columnCells(table: HTMLTableElement, column: number): HTMLTableCellElement[] {
    return Array.from(table.rows).map((row) => cellOf(row, column)).filter((cell) => cell !== undefined);
  }

  const dropAttribute = (axis: Axis): string => (axis === "row" ? "data-okf-row-drop" : "data-okf-col-drop");
  const dragAttribute = (axis: Axis): string => (axis === "row" ? "data-okf-row-dragging" : "data-okf-col-dragging");

  // The elements that show a drag of `axis` at `index`: the row, or the cells of the column.
  function dragElements(axis: Axis, table: HTMLTableElement, index: number): Element[] {
    if (axis === "row") return table.rows[index] ? [table.rows[index]!] : [];
    return columnCells(table, index);
  }

  function clearDropIndicator(): void {
    if (dropTarget) {
      dragElements(dropTarget.axis, dropTarget.table, dropTarget.index)
        .forEach((element) => element.removeAttribute(dropAttribute(dropTarget!.axis)));
    }
    dropTarget = undefined;
  }

  function finishDrag(): void {
    if (dragged) {
      dragElements(dragged.axis, dragged.table, dragged.index)
        .forEach((element) => element.removeAttribute(dragAttribute(dragged!.axis)));
    }
    dragged = undefined;
    clearDropIndicator();
  }

  // The open cell editor of this table, when it has its table model: a move then edits that model
  // and saves it with the editor's own text, instead of asking the host for the source.
  function cellEditOf(table: HTMLTableElement): BlockEdit | undefined {
    const edit = state.activeBlockEdit;
    if (!edit || edit.finishing || !edit.tableModel || !edit.selectedCell || typeof edit.originalText !== "string") {
      return undefined;
    }
    return edit.selectedCell.closest?.("table") === table ? edit : undefined;
  }

  function busy(table?: HTMLTableElement): boolean {
    if (!state.editMode || state.activeFrontmatterEdit || state.detachedSave || pending !== undefined || settleTimer !== undefined) {
      return true;
    }
    return Boolean(state.activeBlockEdit) && !(table && cellEditOf(table));
  }

  function postEditClosed(editId: string): void {
    rt.blockEditor.postEditClosed(editId);
  }

  function endPending(): void {
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pending = undefined;
  }

  function armSettle(): void {
    settleTimer = window.setTimeout(() => {
      settleTimer = undefined;
    }, MOVE_TIMEOUT_MS);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-002
  // @implements_req SwRS-MDOKFSTUDIO-TABLE-004
  // The move inside the open cell editor: its model is moved and the whole editor is saved (final).
  function moveInCellEditor(edit: BlockEdit, axis: Axis, from: number, to: number): boolean {
    const tools = rt.tools.tableTools;
    const model = edit.tableModel!;
    // The text typed in the cell is part of the table that moves.
    if (edit.tableInput && edit.tableRowIndex !== undefined && edit.tableColumnIndex !== undefined) {
      const modelRow = model.rows[edit.tableRowIndex === 0 ? 0 : edit.tableRowIndex + 1];
      if (modelRow) modelRow[edit.tableColumnIndex] = edit.tableInput.value;
    }
    edit.convertedText = undefined;
    const moved = axis === "row" ? tools.moveRow(model, from, to) : tools.moveColumn(model, from, to);
    if (moved === undefined) return false;
    focusAfterRender = { line: edit.line, axis, index: to };
    armSettle();
    rt.blockEditor.postBlockEditSave(true);
    return true;
  }

  // Asks the host for the source of the table; the move happens when it arrives.
  function requestMove(table: HTMLTableElement, axis: Axis, from: number, to: number): boolean {
    const header = headerCount(table);
    const limit = axis === "row" ? table.rows.length : (table.rows[0]?.cells?.length ?? 0);
    if (from < (axis === "row" ? header : 0) || to < (axis === "row" ? header : 0) || to >= limit || from >= limit) {
      return false;
    }
    if (busy(table) || from === to) return false;
    const cellEdit = cellEditOf(table);
    if (cellEdit) return moveInCellEditor(cellEdit, axis, from, to);
    const { line, endLine } = rt.blocks.blockRange(table);
    if (!Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(endLine) || endLine < line) return false;
    const editId = context.requestId + "-" + (++state.editSequence);
    pending = {
      editId, line, endLine, axis, from, to, listTable: isListTable(table, header),
      timer: window.setTimeout(() => {
        if (pending?.editId === editId) {
          pending = undefined;
          postEditClosed(editId);
        }
      }, MOVE_TIMEOUT_MS),
    };
    host.postMessage({
      type: "previewEditOpen",
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      editId,
      line,
      endLine,
    });
    return true;
  }

  // The text of the table once the move is done, or undefined when the source is refused.
  function movedText(move: PendingMove, original: string): string | undefined {
    const tools = rt.tools.tableTools;
    if (move.listTable) {
      return move.axis === "row"
        ? tools.moveListTableRow(original, move.from, move.to)
        : tools.moveListTableColumn(original, move.from, move.to);
    }
    // @implements_req SwRS-MDOKFSTUDIO-TABLE-021
    // A table inside a quote or an admonition: its lines carry the container prefix, kept on the way back.
    const located = tools.parse(original) ? undefined : containedTable(original, 0, 1);
    const model = tools.parse(located ? located.tableText : original);
    if (!model) return undefined;
    if (located) model.container = { write: located.write };
    const moved = move.axis === "row"
      ? tools.moveRow(model, move.from, move.to)
      : tools.moveColumn(model, move.from, move.to);
    return moved === undefined ? undefined : tools.serialize(model);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-002
  // @implements_req SwRS-MDOKFSTUDIO-TABLE-004
  function receiveSource(message: PreviewEditSourceMessage): boolean {
    const move = pending;
    if (!move || message.editId !== move.editId) return false;
    endPending();
    if (typeof message.error === "string" || typeof message.originalText !== "string") {
      postEditClosed(move.editId);
      return true;
    }
    const editedText = movedText(move, message.originalText);
    if (editedText === undefined || editedText === message.originalText) {
      postEditClosed(move.editId);
      return true;
    }
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-071
    // A table over the message cap is not moved: the host would refuse the save.
    if (!blockEditFitsMessage(message.originalText, editedText)) {
      postEditClosed(move.editId);
      return true;
    }
    focusAfterRender = { line: move.line, axis: move.axis, index: move.to };
    armSettle();
    host.postMessage({
      type: "previewEditSave",
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      editId: move.editId,
      line: move.line,
      endLine: move.endLine,
      originalText: message.originalText,
      editedText,
      final: true,
      ...rt.scroll.anchorField(),
    });
    // The page holds no editor for this edit: page updates need not wait for it to close.
    postEditClosed(move.editId);
    return true;
  }

  // Shows the line before or after the row or column `index`: where the dragged one would land.
  function showDrop(table: HTMLTableElement, axis: Axis, index: number, before: boolean): void {
    clearDropIndicator();
    if (!dragged || index === dragged.index || (axis === "row" && index < headerCount(table))) return;
    if (dragElements(axis, table, index).length === 0) return;
    dropBefore = before;
    dropTarget = { axis, index, table };
    dragElements(axis, table, index).forEach((element) =>
      element.setAttribute(dropAttribute(axis), before ? "before" : "after"));
  }

  // Marks where the dragged row or column would land: a line before or after the target.
  function updateDropIndicator(event: DragEvent, table: HTMLTableElement, axis: Axis, index: number): void {
    if (!dragged || dragged.axis !== axis || dragged.table !== table) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const target = dragElements(axis, table, index)[0];
    if (!target) {
      clearDropIndicator();
      return;
    }
    const rectangle = target.getBoundingClientRect();
    let before: boolean;
    if (axis === "row") {
      before = typeof event.clientY === "number"
        ? event.clientY < rectangle.top + rectangle.height / 2
        : dragged.index > index;
    } else {
      before = typeof event.clientX === "number"
        ? event.clientX < (rectangle.left ?? 0) + (rectangle.width ?? 0) / 2
        : dragged.index > index;
    }
    showDrop(table, axis, index, before);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-002
  // @implements_req SwRS-MDOKFSTUDIO-TABLE-004
  // The row or column of the dragged table that the pointer is nearest, anywhere over the table or
  // its handle strip (left of the table for a row, above it for a column): the drop zone of a
  // handle. A row is read on the vertical axis, a column on the horizontal one; the half of the
  // row or column decides before or after. Undefined outside the zone, over the header rows (a row
  // never lands in them) or when the event carries no pointer position.
  function zoneTarget(event: DragEvent): { index: number; before: boolean } | undefined {
    if (!dragged || typeof event.clientX !== "number" || typeof event.clientY !== "number") return undefined;
    const { axis, table } = dragged;
    const box = table.getBoundingClientRect();
    const x = event.clientX;
    const y = event.clientY;
    const within = axis === "row"
      ? x >= box.left - HANDLE_SPACE && x <= box.left + (box.width ?? 0) && y >= box.top && y <= box.top + (box.height ?? 0)
      : x >= box.left && x <= box.left + (box.width ?? 0) && y >= box.top - HANDLE_SPACE && y <= box.top + (box.height ?? 0);
    if (!within) return undefined;
    const elements = axis === "row" ? bodyRows(table) : Array.from(table.rows[0]?.cells ?? []);
    const start = (rectangle: DOMRect): number => (axis === "row" ? rectangle.top : rectangle.left);
    const size = (rectangle: DOMRect): number => (axis === "row" ? rectangle.height : rectangle.width) ?? 0;
    const position = axis === "row" ? y : x;
    // The last row or cell that starts at or before the pointer; the first one when it is before all.
    let found = -1;
    elements.forEach((element, order) => {
      if (start(element.getBoundingClientRect()) <= position) found = order;
    });
    if (found < 0) {
      if (axis === "row") return undefined;
      found = 0;
    }
    const element = elements[found]!;
    const rectangle = element.getBoundingClientRect();
    const index = axis === "row" ? (element as HTMLTableRowElement).rowIndex : (element as HTMLTableCellElement).cellIndex;
    return { index, before: position < start(rectangle) + size(rectangle) / 2 };
  }

  // The drag over the page outside the rows and cells that handle it themselves: the marker follows
  // the pointer over the handle strip and the gaps of the table, and goes when the pointer leaves.
  function dragOverZone(event: DragEvent): void {
    if (!dragged) return;
    const target = zoneTarget(event);
    if (!target) {
      clearDropIndicator();
      return;
    }
    event.preventDefault?.();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    showDrop(dragged.table, dragged.axis, target.index, target.before);
  }

  function dropInZone(event: DragEvent): void {
    if (!dragged) return;
    const target = zoneTarget(event);
    if (!target) return;
    event.preventDefault?.();
    commitDrop(dragged.table, dragged.axis, target.index, target.before);
  }

  function drop(event: DragEvent, table: HTMLTableElement, axis: Axis, index: number): void {
    if (!dragged || dragged.axis !== axis || dragged.table !== table) return;
    updateDropIndicator(event, table, axis, index);
    commitDrop(table, axis, index, dropBefore);
  }

  // Ends the drag and, when a marker shows, moves the dragged row or column to it.
  function commitDrop(table: HTMLTableElement, axis: Axis, index: number, before: boolean): void {
    if (!dragged) return;
    showDrop(table, axis, index, before);
    const moved = dragged;
    const target = dropTarget;
    finishDrag();
    if (!target) return;
    // The index the row or column has once it left its place and sits before or after the target.
    let to = target.index + (before ? 0 : 1);
    if (moved.index < to) to -= 1;
    requestMove(table, axis, moved.index, to);
  }

  function moveByKey(table: HTMLTableElement, axis: Axis, from: number, step: number): void {
    const to = from + step;
    if (axis === "row" && to < headerCount(table)) return;
    requestMove(table, axis, from, to);
  }

  // Alt+Left and Alt+Right on the handle of a column (the row handle reads Alt+Up and Alt+Down).
  function columnChordStep(event: KeyboardEvent): number | undefined {
    if (event.isComposing || event.shiftKey || !event.altKey || event.ctrlKey || event.metaKey) return undefined;
    if (event.getModifierState?.("AltGraph") === true) return undefined;
    return event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : undefined;
  }

  function startDrag(event: DragEvent, table: HTMLTableElement, axis: Axis, element: HTMLElement): void {
    if (busy(table)) {
      event.preventDefault?.();
      return;
    }
    const index = axis === "row"
      ? (element as HTMLTableRowElement).rowIndex
      : (element as HTMLTableCellElement).cellIndex;
    dragged = { axis, index, table };
    dragElements(axis, table, index).forEach((item) => item.setAttribute(dragAttribute(axis), "true"));
    event.dataTransfer?.setData?.("text/plain", axis === "row" ? "table-row" : "table-column");
    event.dataTransfer?.setDragImage?.(element, 12, 12);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  }

  function createHandle(
    table: HTMLTableElement, axis: Axis, element: HTMLElement, index: number,
  ): HandleEntry {
    const row = axis === "row";
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "okf-list-editor-handle " + (row ? "okf-table-row-handle" : "okf-table-col-handle");
    handle.setAttribute(row ? "data-okf-row-handle" : "data-okf-col-handle", "true");
    handle.setAttribute("contenteditable", "false");
    handle.setAttribute("aria-label", row ? "Move table row" : "Move table column");
    handle.setAttribute("title", row
      ? "Drag to move row (Alt+Up, Alt+Down)" : "Drag to move column (Alt+Left, Alt+Right)");
    handle.setAttribute("draggable", "true");
    handle.setAttribute(row ? "data-okf-row" : "data-okf-col", String(index));
    handle.setAttribute(row ? "data-okf-row-table" : "data-okf-col-table",
      table.getAttribute("data-sphinx-source-line") ?? "");
    handle.addEventListener("keydown", (event) => {
      const direction = row ? rt.blockMoves.moveChordDirection(event, false) : undefined;
      const step = row ? (direction === undefined ? undefined : direction === "up" ? -1 : 1) : columnChordStep(event);
      if (step === undefined) return;
      event.preventDefault?.();
      event.stopPropagation?.();
      if (event.repeat && pending) return;
      // The element can have been replaced by a render since: the handle moves what it was made for.
      moveByKey(table, axis, row ? (element as HTMLTableRowElement).rowIndex : (element as HTMLTableCellElement).cellIndex, step);
    });
    handle.addEventListener("dragstart", (event) => startDrag(event, table, axis, element));
    handle.addEventListener("dragend", finishDrag);
    return { handle, axis, index, element, table, shown: { display: "" } };
  }

  // The drop targets: every row for a row move, every cell for a column move, bound once; and the
  // page, for the pointer over the handle strip or a gap of the table.
  function bindDropTargets(table: HTMLTableElement): void {
    // The drop zone of a handle: the whole table and its handle strip, not only its rows and cells.
    if (!zoneBound) {
      zoneBound = true;
      document.addEventListener("dragover", dragOverZone);
      document.addEventListener("drop", dropInZone);
    }
    for (const row of Array.from(table.rows)) {
      if (!bound.has(row)) {
        bound.add(row);
        row.addEventListener("dragover", (event) => updateDropIndicator(event, table, "row", row.rowIndex));
        row.addEventListener("drop", (event) => drop(event, table, "row", row.rowIndex));
      }
      for (const cell of Array.from(row.cells ?? [])) {
        if (bound.has(cell)) continue;
        bound.add(cell);
        cell.addEventListener("dragover", (event) => updateDropIndicator(event, table, "column", cell.cellIndex));
        cell.addEventListener("drop", (event) => drop(event, table, "column", cell.cellIndex));
      }
    }
  }

  // The room a handle needs left of its table: its width and a gap.
  const HANDLE_SPACE = 32;
  // Half the width of a column handle: its centre stays this far inside the visible box of the table.
  const COLUMN_HANDLE_MARGIN = 11;

  const SHIFT = "data-okf-row-shift";

  // What decides, for a table found pushed, that it is still pushed: the boxes of the table and of its
  // parent, which give where the table would sit without the push. A table found pushed with the same
  // geometry is pushed still, and its attribute is not written. The attribute is also found again
  // after a width mode change (`reposition`), whose breakout moves the unpushed left edge without
  // moving the pushed one.
  function pushGeometry(table: HTMLTableElement, box: DOMRect): string {
    const parent = table.parentElement?.getBoundingClientRect();
    return [box.left, box.width, parent?.left, parent?.width].join("|");
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-027
  // Writes a handle's style only when it differs from what the handle holds.
  function show(entry: HandleEntry, name: "display" | "left" | "top", value: string): void {
    if (entry.shown[name] === value) return;
    entry.shown[name] = value;
    entry.handle.style.setProperty(name, value);
  }

  // Puts every row handle just left of its table, centred on its row, and every column handle just
  // above its table, centred on its column. A table that leaves less room than a handle needs is
  // pushed right (an attribute the stylesheet reads), so the handle never leaves the pane. A table
  // that is hidden (it is being edited as raw Markdown) shows no handle. Absolute page coordinates:
  // the layer sits at the page origin.
  // Every box is read before any handle is written, so a page of many tables lays out twice (once
  // for the push, once for the handles) instead of once per handle (issue 420).
  // @implements_req SwRS-MDOKFSTUDIO-TABLE-027
  // The push is decided on the table laid out without it (its left edge less than the handle space
  // from the left of the pane). A table that is not pushed is measured as it is; a table that is
  // pushed and has the geometry it had when it was found pushed stays pushed with no write; a pushed
  // table whose geometry changed gets the attribute removed, its edge read and the attribute set
  // again if it is still pushed, as before.
  function position(): void {
    positionFrame = false;
    // The handles are hidden by CSS with edit mode off: nothing to place until it is on again.
    if (!state.editMode) return;
    const scrollX = window.scrollX || 0;
    const scrollY = window.scrollY || 0;
    const rowTables = Array.from(kept.values()).filter((record) => record.rows.length > 0);
    const decide = rowTables.filter((record) => record.table.getAttribute(SHIFT) === null
      || record.pushedGeometry === undefined
      || record.pushedGeometry !== pushGeometry(record.table, record.table.getBoundingClientRect()));
    decide.forEach((record) => {
      if (record.table.getAttribute(SHIFT) !== null) record.table.removeAttribute(SHIFT);
    });
    const pushed = decide.filter((record) => record.table.getBoundingClientRect().left < HANDLE_SPACE);
    pushed.forEach((record) => record.table.setAttribute(SHIFT, "true"));
    const tableBoxes = new Map<HTMLTableElement, DOMRect>();
    const boxes = entries.map(({ axis, index, element, table }) => {
      let tableBox = tableBoxes.get(table);
      if (!tableBox) {
        tableBox = table.getBoundingClientRect();
        tableBoxes.set(table, tableBox);
      }
      const box = (axis === "column" ? cellOf(table.rows[0], index) : element)?.getBoundingClientRect();
      return { tableBox, box };
    });
    rowTables.forEach((record) => {
      record.pushedGeometry = record.table.getAttribute(SHIFT) === null
        ? undefined : pushGeometry(record.table, tableBoxes.get(record.table)!);
    });
    entries.forEach((entry, at) => {
      const { axis } = entry;
      const { tableBox, box } = boxes[at]!;
      const hidden = !box || tableBox.height === 0;
      show(entry, "display", hidden ? "none" : "");
      if (!box) return;
      if (axis === "row") {
        show(entry, "left", Math.round(tableBox.left + scrollX - 4) + "px");
        show(entry, "top", Math.round(box.top + scrollY + box.height / 2) + "px");
      } else {
        // A table wider than the pane scrolls sideways: the handle of a column that has scrolled out
        // of the visible box is hidden, and one half in view stays inside it (never beyond the pane).
        const visibleLeft = tableBox.left;
        const visibleRight = tableBox.left + (tableBox.width ?? 0);
        const cellLeft = box.left ?? 0;
        const cellRight = cellLeft + (box.width ?? 0);
        if (cellRight <= visibleLeft + COLUMN_HANDLE_MARGIN || cellLeft >= visibleRight - COLUMN_HANDLE_MARGIN) {
          show(entry, "display", "none");
          return;
        }
        const centre = Math.max(visibleLeft + COLUMN_HANDLE_MARGIN,
          Math.min((cellLeft + cellRight) / 2, visibleRight - COLUMN_HANDLE_MARGIN));
        show(entry, "left", Math.round(centre + scrollX) + "px");
        show(entry, "top", Math.round(box.top + scrollY - 2) + "px");
      }
    });
  }

  function schedulePosition(): void {
    if (positionFrame || entries.length === 0) return;
    positionFrame = true;
    window.requestAnimationFrame(position);
  }

  const same = (a: readonly Element[], b: readonly Element[]): boolean =>
    a.length === b.length && a.every((element, at) => element === b[at]);

  // The attribute of an element, written only when its value differs.
  function setIfChanged(element: Element, name: string, value: string): void {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }

  // Takes the handles of a table off the page.
  function dropHandles(record: TableHandles): void {
    record.entries.forEach((entry) => entry.handle.remove());
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-027
  // Brings the handles of the page up to date: none when edit mode is off. A table that has the
  // same rows and header cells as when its handles were made keeps them (the same elements, in the
  // same layer): only what changed is written.
  function refresh(scope?: readonly Element[], blurFocused = true): void {
    if (settleTimer !== undefined) {
      window.clearTimeout(settleTimer);
      settleTimer = undefined;
    }
    const content = document.getElementById?.("sphinx-myst-preview-content");
    const wanted: TableHandles[] = [];
    const dropped: TableHandles[] = [];
    // With a scope, the handles are those of the tables of these blocks (the ones built near the view).
    const tables = scope ? elementsWithin<HTMLTableElement>(scope, "table")
      : Array.from(document.querySelectorAll<HTMLTableElement>("#sphinx-myst-preview-content table"));
    tables.forEach((table) => {
      const rowHandles = state.editMode && movableRows(table);
      const columnHandles = state.editMode && movableColumns(table);
      if (rowHandles || columnHandles) {
        bindDropTargets(table);
        const rows = rowHandles ? bodyRows(table) : [];
        const headers = columnHandles ? Array.from(table.rows[0]!.cells) : [];
        const line = table.getAttribute("data-sphinx-source-line") ?? "";
        let record = kept.get(table);
        if (record && same(record.rows, rows) && same(record.headers, headers)) {
          // Only the source line can have moved.
          record.entries.forEach((entry) =>
            setIfChanged(entry.handle, entry.axis === "row" ? "data-okf-row-table" : "data-okf-col-table", line));
        } else {
          if (record) dropped.push(record);
          record = {
            table, rows, headers, pushedGeometry: undefined,
            entries: [
              ...rows.map((row) => createHandle(table, "row", row, (row as HTMLTableRowElement).rowIndex)),
              ...headers.map((cell, column) => createHandle(table, "column", cell, column)),
            ],
          };
          kept.set(table, record);
        }
        wanted.push(record);
      } else {
        const old = kept.get(table);
        if (old) {
          dropped.push(old);
          kept.delete(table);
        }
      }
      if (rowHandles) {
        setIfChanged(table, "data-okf-row-handles", "true");
      } else {
        if (table.getAttribute("data-okf-row-handles") !== null) table.removeAttribute("data-okf-row-handles");
        if (table.getAttribute(SHIFT) !== null) table.removeAttribute(SHIFT);
      }
      if (columnHandles) {
        setIfChanged(table, "data-okf-col-handles", "true");
      } else if (table.getAttribute("data-okf-col-handles") !== null) {
        table.removeAttribute("data-okf-col-handles");
      }
    });
    // The tables that left the page.
    kept.forEach((record, table) => {
      if (wanted.includes(record)) return;
      dropped.push(record);
      kept.delete(table);
      // A table out of the scope (or whose block left) has no handle, so it has none of the marks either.
      if (scope && table.isConnected !== false) {
        ["data-okf-row-handles", "data-okf-col-handles", SHIFT].forEach((name) => {
          if (table.getAttribute(name) !== null) table.removeAttribute(name);
        });
      }
    });
    entries.length = 0;
    wanted.forEach((record) => record.entries.forEach((entry) => entries.push(entry)));
    // With no handle left the layer goes and takes them along; otherwise each dropped one is taken off.
    if (entries.length > 0) dropped.forEach(dropHandles);
    syncLayer();
    if (entries.length > 0) {
      // In the next frame, with the page's other layout work: a patch of a page of many tables does
      // not lay it out again for the handles (issue 423). The frame runs before the next paint.
      schedulePosition();
      if (!observing && content && typeof ResizeObserver !== "undefined") {
        observing = true;
        new ResizeObserver(schedulePosition).observe(content);
        window.addEventListener("resize", schedulePosition, { passive: true });
        // A table that scrolls sideways moves its header cells under the column handles.
        document.addEventListener("scroll", (event) => {
          if ((event.target as Element | null)?.tagName === "TABLE") schedulePosition();
        }, { capture: true, passive: true });
      }
    }
    let target: HandleEntry | undefined;
    if (focusAfterRender && state.editMode) {
      const { line, axis, index } = focusAfterRender;
      focusAfterRender = undefined;
      target = entries.find((entry) => Number(entry.table.getAttribute("data-sphinx-source-line")) === line
        && entry.axis === axis && entry.index === index);
    }
    // A handle that held the focus lost it when the handles were built again: a kept one that still
    // holds it lets it go, unless the move that came back names it.
    const active = document.activeElement;
    if (active && blurFocused) entries.find((entry) => entry.handle === active && entry !== target)?.handle.blur?.();
    target?.handle.focus?.({ preventScroll: true });
  }

  // The layer of the handles of the page: kept while a handle exists, the handles in the order of
  // `entries`. A handle already in place is not moved (moving it would blur it).
  function syncLayer(): void {
    if (entries.length === 0) {
      layer?.remove();
      layer = undefined;
      return;
    }
    const fresh = !layer;
    if (!layer) {
      layer = document.createElement("div");
      layer.setAttribute("data-okf-row-handle-layer", "true");
    }
    const children = layer.children;
    entries.forEach(({ handle }, at) => {
      if (children[at] !== handle) layer!.insertBefore(handle, children[at] ?? null);
    });
    if (fresh || !layer.parentNode) document.body.appendChild(layer);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TABLE-002
  // @implements_req SwRS-MDOKFSTUDIO-TABLE-004
  // The width mode lets a table break out of the column, or takes it back, after the handles were
  // placed: they follow the table's real box again, at once.
  function reposition(): void {
    // The breakout moved the table: where it would sit without the push is not known any more.
    kept.forEach((record) => { record.pushedGeometry = undefined; });
    if (entries.length > 0) position();
  }

  return { refresh, reposition, receiveSource };
}
