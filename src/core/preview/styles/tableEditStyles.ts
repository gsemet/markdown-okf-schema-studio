/**
 * Edit mode: the table editing rules, the cell text box, the table bar and its buttons, and the row
 * and column handles.
 *
 * Part of `EDIT_MODE_CSS` (`./editModeStyles.ts`), after the block editor and before the list item
 * handles: moving a rule to another part changes the cascade.
 */

// @implements_req SwRS-MDOKFSTUDIO-TABLE-003
/** The table cell text box. */
const CELL_EDITOR_CSS = `[data-sphinx-preview-table-cell-selected="true"] {
  position: relative;
  z-index: 2;
}

/* In edit mode every table cell keeps a usable width (an empty new column stays clickable) and the
   cell being edited is wide enough to type in: 300 px, or the room of the table's box when the pane
   is narrower (the runtime writes it on the cell, see modules/cellEditorRoom.ts), never under 8em.
   Without the property the edited cell keeps 300 px. The rendered (read) view is unchanged. */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content table :where(th, td) {
  min-width: 8em;
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content table :where(th, td)[data-sphinx-preview-table-cell-selected="true"] {
  min-width: max(8em, min(300px, var(--sphinx-preview-cell-editor-room, 300px)));
}

/* The rendered cell content keeps its width (so columns do not move) but no height: the editor
   below is in the flow and the cell grows with the field and its buttons. */
[data-sphinx-table-cell-content="true"] {
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
}

/* contain: inline-size keeps the editor out of the column width calculation. */
.sphinx-preview-table-cell-editor {
  position: relative;
  z-index: 3;
  display: block;
  contain: inline-size;
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--studio-editor-foreground, CanvasText);
}

/* Font family, size and line-height come from the block editor rule above. */
.sphinx-preview-table-cell-editor textarea {
  height: auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--studio-editor-foreground, CanvasText);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: hidden;
  resize: none;
}

.sphinx-preview-table-cell-editor .sphinx-preview-block-editor-actions {
  justify-content: flex-start;
  margin-block-start: 4px;
  gap: 4px;
}

.sphinx-preview-table-cell-editor [data-sphinx-preview-table-cell-hint] {
  flex: 0 1 auto;
  min-width: 0;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.85em;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.sphinx-preview-table-cell-editor .sphinx-preview-block-editor-buttons {
  flex: 0 1 auto;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  margin-inline-start: 0;
}

.sphinx-preview-table-cell-editor .sphinx-preview-block-editor-buttons button {
  min-width: 0;
  max-width: 100%;
  padding: 1px 6px;
  overflow: hidden;
  font-size: 0.8em;
  line-height: 1.4;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-TABLE-009
// @implements_req SwRS-MDOKFSTUDIO-TABLE-028
/** The table bar above the table. */
const TABLE_MENU_CSS = `/* CR 168: positioned (no offset, so still in the flow) with a z-index above the row and column handle
   layer (2): a handle that lands on a button, because it was placed before the bar grew or wrapped or
   because the table sits right of the bar, never takes the press. */
.sphinx-preview-table-menu {
  position: relative;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  margin: 0 0 6px;
  padding: 3px;
  width: max-content;
  /* The runtime sets the inset when the bar opens under the floating preview controls at the top of
     the page: the bar then wraps left of them. */
  max-width: calc(100% - var(--sphinx-preview-table-menu-inset, 0px));
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 18px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-icon-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
}

`;

// @implements_req SwRS-MDOKFSTUDIO-TABLE-011
/** The table bar rides down with a tall table. */
const TABLE_MENU_STUCK_CSS = `/* CR 034: while its table scrolls, the runtime translates the bar down to just under the sticky band
   or the preview controls (never past the table's bottom); nothing is laid out again, so the text
   stays where it is. The menu is not translated otherwise. */
.sphinx-preview-table-menu[data-sphinx-table-menu-stuck="true"] {
  position: relative;
  z-index: 3;
  transform: translateY(var(--sphinx-preview-table-menu-shift, 0px));
}

`;

// @implements_req SwRS-MDOKFSTUDIO-TABLE-009
/** The buttons of the table bar. */
const TABLE_MENU_BUTTONS_CSS = `.sphinx-preview-table-menu button {
  display: inline-flex;
  align-items: center;
  width: auto;
  height: 30px;
  min-height: 30px;
  gap: 4px;
  padding: 0 8px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  font-size: 0.85em;
  cursor: pointer;
}

.sphinx-preview-table-menu button:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-table-menu button:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -2px;
}

.sphinx-preview-table-menu button > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

/* One rule per group: before the first button of the column group and before the table group, never
   between two buttons of the same group (Col + and Col −). */
.sphinx-preview-table-menu :is([data-sphinx-table-group="row"] + [data-sphinx-table-group="column"],
  [data-sphinx-table-group="column"] + [data-sphinx-table-group="table"]) {
  position: relative;
  margin-inline-start: 4px;
}

.sphinx-preview-table-menu :is([data-sphinx-table-group="row"] + [data-sphinx-table-group="column"],
  [data-sphinx-table-group="column"] + [data-sphinx-table-group="table"])::before {
  position: absolute;
  inset-block: 6px;
  inset-inline-start: -4px;
  width: 1px;
  background: var(--sphinx-preview-border);
  content: "";
}

/* The id selector beats the paragraph margin, which would push the text above the buttons' centre. */
#sphinx-myst-preview-content .sphinx-preview-table-menu [data-sphinx-preview-edit-status] {
  align-self: center;
  margin: 0 4px;
  line-height: 1.2;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.85em;
}

.sphinx-preview-table-menu [data-sphinx-preview-edit-status]:empty {
  display: none;
}

.sphinx-preview-table-menu button:disabled {
  cursor: default;
  opacity: 0.55;
}

`;

/** Row and column handles of a table. */
const TABLE_HANDLES_CSS = `/* Row handles of a pipe table or a list-table (the column handles follow below): the mark of the list editor sits just left of the
   table, outside it and centred on its row. A table scrolls sideways (overflow), so the handles live
   in a layer of their own at the page origin; the runtime sets each handle's left and top. A table
   with no room on its left is pushed right by the width of a handle. */
[data-okf-row-handle-layer] {
  position: absolute;
  inset: 0 auto auto 0;
  width: 0;
  height: 0;
  z-index: 2;
}

[data-okf-row-handle-layer] .okf-table-row-handle {
  position: absolute;
  margin: 0;
  transform: translate(-100%, -50%);
}

/* The dots of the mark hang down and right from their centre: lift them so they centre on the row. */
[data-okf-row-handle-layer] .okf-table-row-handle::before {
  transform: translate(-2.5px, -5px);
}

/* Column handles: the same mark, turned, just above the table and centred on its column. The runtime
   sets each handle's left (the middle of the header cell) and top (the top of the table). */
[data-okf-row-handle-layer] .okf-table-col-handle {
  position: absolute;
  width: 1.5em;
  height: 1em;
  margin: 0;
  transform: translate(-50%, -100%);
}

/* Two rows of three dots hang down and right from their centre: lift them to centre on the handle. */
[data-okf-row-handle-layer] .okf-table-col-handle::before {
  box-shadow: 5px 0 currentColor, 10px 0 currentColor, 0 5px currentColor, 5px 5px currentColor,
    10px 5px currentColor;
  transform: translate(-5px, -2.5px);
}

/* The bar of a cell editor sits right above its table: leave the handles room between them. */
html[data-sphinx-preview-edit-mode="on"] .sphinx-preview-table-menu:has(+ [data-okf-col-handles], + * [data-okf-col-handles]) {
  margin-bottom: 22px;
}

#sphinx-myst-preview-content table[data-okf-row-shift="true"] {
  width: max-content !important;
  max-width: calc(100% - 2.2em) !important;
  margin-inline-start: 2.2em !important;
  margin-inline-end: 0 !important;
}

/* Whole words: a narrow column breaks at spaces, the table scrolls sideways instead. */
#sphinx-myst-preview-content table[data-okf-row-handles="true"] :where(th, td) {
  overflow-wrap: normal;
  word-break: normal;
}

#sphinx-myst-preview-content tr[data-okf-row-dragging="true"] {
  opacity: 0.45;
}

#sphinx-myst-preview-content tr[data-okf-row-drop="before"] > :is(td, th) {
  box-shadow: inset 0 2px 0 var(--studio-focusBorder, Highlight);
}

#sphinx-myst-preview-content tr[data-okf-row-drop="after"] > :is(td, th) {
  box-shadow: inset 0 -2px 0 var(--studio-focusBorder, Highlight);
}

#sphinx-myst-preview-content :is(td, th)[data-okf-col-dragging="true"] {
  opacity: 0.45;
}

#sphinx-myst-preview-content :is(td, th)[data-okf-col-drop="before"] {
  box-shadow: inset 2px 0 0 var(--studio-focusBorder, Highlight);
}

#sphinx-myst-preview-content :is(td, th)[data-okf-col-drop="after"] {
  box-shadow: inset -2px 0 0 var(--studio-focusBorder, Highlight);
}
`;

export const TABLE_EDIT_CSS = [
  CELL_EDITOR_CSS,
  TABLE_MENU_CSS,
  TABLE_MENU_STUCK_CSS,
  TABLE_MENU_BUTTONS_CSS,
  TABLE_HANDLES_CSS,
].join("");
