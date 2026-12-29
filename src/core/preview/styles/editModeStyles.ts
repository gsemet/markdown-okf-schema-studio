import { TABLE_EDIT_CSS } from "./tableEditStyles";

/** Scroll anchoring and the hidden sticky headings. */
const PAGE_BASE_CSS = `
/* The runtime owns scroll anchoring; browser scroll anchoring would fight it. */
html,
body {
  overflow-anchor: none;
}

[data-sphinx-preview-sticky-headings][hidden] {
  display: none;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-005
/** The text cursor over what a click opens for editing. */
const LINK_CLICK_CURSOR_CSS = `/* A plain click on a link edits its block too (CR 217): the link shows the text cursor of the block.
   The page marks only those links (linkEditing.ts); every other link keeps its pointer. */
html[data-sphinx-preview-edit-mode="on"] [data-sphinx-source-file][data-sphinx-source-file],
html[data-sphinx-preview-edit-mode="on"] a[data-sphinx-preview-link-edits="true"] {
  cursor: text;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
/** A linked card's overlay lets the part under the pointer decide what opens. */
const CARD_PART_OPENS_CSS = `/* Edit mode: the stretched overlay of a linked card no longer catches the pointer, so the part of
   the card under it (title, header, body, footer) decides what opens (CR 217). */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .myst-grid-card-link::after {
  pointer-events: none;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-006
// @implements_req SwRS-MDOKFSTUDIO-EDIT-005
/**
 * The dashed hover outline of what a click would edit, and the hidden block under an editor. An
 * edited item of an ordered list is collapsed, not removed from the layout: an element with
 * `display: none` leaves the list's numbering (Chromium numbers the items itself and ignores a
 * `counter-increment: list-item` on the editor), so the next items would lose one; collapsed and
 * invisible, it still counts, and the next items keep their source numbers.
 */
const EDIT_HOVER_OUTLINE_CSS = `[data-sphinx-preview-editing="true"] {
  display: none !important;
}

ol > li[data-sphinx-preview-editing="true"] {
  display: list-item !important;
  visibility: hidden !important;
  height: 0 !important;
  min-height: 0 !important;
  margin-block: 0 !important;
  padding-block: 0 !important;
  border-block-width: 0 !important;
  overflow: hidden !important;
}

html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-edit-hover="true"] {
  outline: 1px dashed var(--studio-focusBorder, Highlight);
  outline-offset: 3px;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-025
// @implements_req SwRS-MDOKFSTUDIO-EDIT-038
/** The ring of the keyboard block selection and its screen-reader status. */
const BLOCK_SELECTION_RING_CSS = `html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-block-selected="true"] {
  outline: 2px solid var(--studio-focusBorder, Highlight);
  outline-offset: 3px;
}

/* The table cell the keyboard selected: the same ring, drawn inside the cell so neighbours keep theirs. */
html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-cell-focus="true"] {
  outline: 2px solid var(--studio-focusBorder, Highlight);
  outline-offset: -2px;
}

/* Whichever moved last owns the block actions: after a pointer move the selection ring goes away. */
html[data-sphinx-preview-edit-mode="on"][data-sphinx-preview-actions-owner="pointer"] [data-sphinx-preview-block-selected="true"] {
  outline: none;
}

.sphinx-preview-selection-status {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-017
// @implements_req SwRS-MDOKFSTUDIO-EDIT-070
/** The insert point and its plus button after every body. */
const INSERT_POINT_CSS = `.sphinx-preview-insert-point {
  position: relative;
  height: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

html:not([data-sphinx-preview-edit-mode="on"]) .sphinx-preview-insert-point {
  display: none;
}

/* Files dragged from the Explorer: a line across the page where the links will land. */
.sphinx-preview-insert-point--drop::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: -2px;
  height: 4px;
  border-radius: 2px;
  background: var(--studio-focusBorder, Highlight);
  pointer-events: none;
}

.sphinx-preview-insert-point--drop button {
  opacity: 1;
}

.sphinx-preview-insert-point button {
  position: absolute;
  left: -1.6em;
  top: -0.8em;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 1.4em;
  height: 1.4em;
  padding: 0;
  border: 1px solid var(--studio-focusBorder, Highlight);
  border-radius: 50%;
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
  font: inherit;
  font-size: 0.9em;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
}

/* The page marks the bar of the hovered block (features/insertHover.ts): a hover rule that reaches the
   bar through a sibling combinator would make the browser check every mapped block on each patch. */
.sphinx-preview-insert-point[data-sphinx-insert-hover="true"] button,
.sphinx-preview-insert-point button:hover,
.sphinx-preview-insert-point button:focus-visible {
  opacity: 1;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-020
// @implements_req SwRS-MDOKFSTUDIO-EDIT-070
// @implements_req SwRS-MDOKFSTUDIO-EDIT-075
/** The up and down move buttons of an insert point, and the notices beside them. */
const MOVE_BUTTONS_CSS = `/* The block actions follow what moved last: while the keyboard selection owns them, the hovered
   block does not show them and the bar of the selection does. */
html[data-sphinx-preview-actions-owner="keyboard"]
  .sphinx-preview-insert-point[data-sphinx-insert-hover="true"]:not([data-sphinx-actions-shown="true"]) button:not(:hover):not(:focus-visible) {
  opacity: 0;
}

html[data-sphinx-preview-actions-owner="keyboard"] .sphinx-preview-insert-point[data-sphinx-actions-shown="true"] button {
  opacity: 1;
}

html[data-sphinx-preview-actions-owner="keyboard"] .sphinx-preview-insert-point[data-sphinx-actions-shown="true"] button.sphinx-preview-move:disabled {
  opacity: 0.5;
}

/* The move buttons sit right of the "+", touching it so the pointer never loses the bar. */
.sphinx-preview-insert-point button.sphinx-preview-move--up {
  left: -0.2em;
}

.sphinx-preview-insert-point button.sphinx-preview-move--down {
  left: 1.2em;
}

.sphinx-preview-insert-point button.sphinx-preview-move:disabled {
  cursor: default;
  background: var(--studio-button-secondaryBackground, GrayText);
  color: var(--studio-button-secondaryForeground, Canvas);
}

.sphinx-preview-insert-point[data-sphinx-insert-hover="true"] button.sphinx-preview-move:disabled,
.sphinx-preview-insert-point button.sphinx-preview-move:disabled:hover {
  opacity: 0.5;
}

html[data-sphinx-preview-block-editing="true"] .sphinx-preview-insert-point .sphinx-preview-move {
  display: none;
}

/* The reason of a refused move, and of a refused file drop (features/fileDrop.ts). */
.sphinx-preview-move-status,
.sphinx-preview-drop-notice {
  position: absolute;
  left: 4.2em;
  top: -0.9em;
  z-index: 2;
  max-width: 24em;
  padding: 2px 8px;
  border: 1px solid var(--studio-focusBorder, Highlight);
  border-radius: 3px;
  background: var(--studio-editorWidget-background, Canvas);
  color: var(--studio-editorWidget-foreground, CanvasText);
  font-size: 0.85em;
}

/* The bar of an empty document holds the "Start writing" button: the drop notice goes under it. */
.sphinx-preview-insert-point--start .sphinx-preview-drop-notice {
  left: 0;
  top: 100%;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-048
// @implements_req SwRS-MDOKFSTUDIO-EDIT-134
/**
 * The Delete block button of an insert point (`createDeleteBlockButton`), right of the down arrow
 * and touching it. The move status sits right of it (`left` above), so the two never overlap.
 */
const DELETE_BLOCK_BUTTON_CSS = `/* The delete button: the down arrow ends at 2.6em (1.2em + its 1.4em width). */
.sphinx-preview-insert-point button.sphinx-preview-delete {
  left: 2.6em;
}

html[data-sphinx-preview-block-editing="true"] .sphinx-preview-insert-point .sphinx-preview-delete {
  display: none;
}

/* In front of a horizontal rule, the buttons end above the zone where the rule takes clicks. A glyph's text box is
   taller than such a button and takes the pointer too, so it is cut at the outer edge of the border (1px past the
   padding box); the bottom padding lifts the glyph, which would else reach that edge. */
.sphinx-preview-insert-point[data-sphinx-before-rule] button.sphinx-preview-move,
.sphinx-preview-insert-point[data-sphinx-before-rule] button.sphinx-preview-delete {
  height: 0.8em;
  padding-bottom: 0.14em;
  overflow: clip;
  overflow-clip-margin: 1px;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
// @implements_req SwRS-MDOKFSTUDIO-EDIT-052
/**
 * The blank-line block of edit mode (`features/blankLines.ts`), one per shown blank line: a dashed bar with its label
 * and the Delete block button at its left edge. Hidden while its editor is open; the host's list never shows.
 */
const BLANK_LINES_BLOCK_CSS = `[data-okf-blank-runs] {
  display: none;
}

html:not([data-sphinx-preview-edit-mode="on"]) .sphinx-preview-blank-lines {
  display: none;
}

.sphinx-preview-blank-lines {
  position: relative;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  min-height: 1.8em;
  margin: 0.3em 0;
  padding: 0 0.6em 0 2.2em;
  border: 1px dashed var(--studio-descriptionForeground, GrayText);
  border-radius: 4px;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.85em;
  cursor: pointer;
}

.sphinx-preview-blank-lines::before {
  content: attr(data-okf-blank-label);
}

/* Blocks of one range stack with no gap. */
.sphinx-preview-blank-lines + .sphinx-preview-blank-lines {
  margin-top: 0;
  border-top-width: 0;
}
.sphinx-preview-blank-lines:has(+ .sphinx-preview-blank-lines) {
  margin-bottom: 0;
}

.sphinx-preview-blank-lines:hover,
.sphinx-preview-blank-lines:focus-visible {
  border-style: solid;
}

.sphinx-preview-blank-lines[data-sphinx-preview-editing="true"] {
  display: none;
}

.sphinx-preview-blank-lines button.sphinx-preview-delete {
  position: absolute;
  left: 0.3em;
  top: 50%;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 1.4em;
  height: 1.4em;
  margin-top: -0.7em;
  padding: 0;
  border: 1px solid var(--studio-focusBorder, Highlight);
  border-radius: 50%;
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
  font: inherit;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
}

.sphinx-preview-blank-lines:hover button.sphinx-preview-delete,
.sphinx-preview-blank-lines:focus-visible button.sphinx-preview-delete,
.sphinx-preview-blank-lines[data-sphinx-preview-block-selected="true"] button.sphinx-preview-delete,
.sphinx-preview-blank-lines button.sphinx-preview-delete:focus-visible {
  opacity: 1;
}

html[data-sphinx-preview-block-editing="true"] .sphinx-preview-blank-lines .sphinx-preview-delete {
  display: none;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-017
/** The insert point of an empty document. */
const START_POINT_CSS = `.sphinx-preview-insert-point--start {
  height: auto;
  margin: 0 0 1em;
}

.sphinx-preview-insert-point--start button {
  position: static;
  display: inline-flex;
  width: auto;
  height: auto;
  padding: 4px 12px;
  border-radius: 3px;
  font-size: 1em;
  opacity: 1;
}

#sphinx-myst-preview-content .sphinx-preview-insert-point--start [data-sphinx-preview-start-hint] {
  margin-block-start: 10px;
  line-height: 1.4;
}

/* The keyboard selection of an empty document: the ring of a selected block. */
html[data-sphinx-preview-edit-mode="on"] .sphinx-preview-insert-point--start button[data-sphinx-preview-start-selected="true"] {
  outline: 2px solid var(--studio-focusBorder, Highlight);
  outline-offset: 3px;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-008
/** The block editor with its status line, Done and Cancel. */
const BLOCK_EDITOR_CSS = `.sphinx-preview-block-editor {
  position: relative;
  z-index: 1;
  margin: 0;
  border: 1px solid var(--studio-focusBorder, Highlight);
  border-radius: 4px;
  padding: 6px 8px;
  background: var(--studio-editor-background, Canvas);
  color: inherit;
}

.sphinx-preview-table-cell-editor textarea,
.sphinx-preview-block-editor textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 1.5em;
  max-height: none;
  resize: none;
  padding: 0;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: calc(var(--studio-editor-font-size, 0.95em) - 1px);
  tab-size: 4;
  line-height: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: hidden;
}

.sphinx-preview-block-editor [data-sphinx-preview-edit-status]:empty {
  display: none;
}

.sphinx-preview-block-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  margin-block-start: 8px;
}

.sphinx-preview-block-editor-buttons {
  display: flex;
  flex: none;
  gap: 6px;
  margin-inline-start: auto;
}

/* The id selector beats the "#sphinx-myst-preview-content p" rule, whose bottom margin pushed the text up. */
#sphinx-myst-preview-content .sphinx-preview-block-editor .sphinx-preview-block-editor-actions [data-sphinx-preview-edit-status] {
  flex: 1 1 14em;
  align-self: center;
  min-width: 0;
  margin: 0;
  font-size: 0.75em;
  line-height: 1.4;
}

.sphinx-preview-block-editor-buttons button {
  min-width: 64px;
  padding: 4px 10px;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 3px;
  background: var(--studio-button-secondaryBackground, ButtonFace);
  color: var(--studio-button-secondaryForeground, ButtonText);
  cursor: pointer;
}

.sphinx-preview-block-editor-buttons button:first-child {
  border-color: transparent;
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
}

.sphinx-preview-block-editor [data-sphinx-preview-edit-status],
#sphinx-myst-preview-content .sphinx-preview-insert-point--start [data-sphinx-preview-start-hint] {
  margin: 6px 0 0;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.75em;
}

`;

/** Handles of list items. */
// @implements_req SwRS-MDOKFSTUDIO-EDIT-045
// @implements_req SwRS-MDOKFSTUDIO-EDIT-136
const LIST_ITEM_HANDLES_CSS = `/* The handles of list items: the mark of the list editor just left of the list, or of the outermost
   alert, quote or admonition around it, on the item's first line. They live in a layer of their own
   at the page origin; the runtime sets each handle's left and top. A list or container with no room
   on its left is pushed right by the width of a handle (no max-content width: a list or a container
   keeps its block width). */
html[data-sphinx-preview-edit-mode="on"] [data-okf-list-handle-layer] {
  position: absolute;
  inset: 0 auto auto 0;
  width: 0;
  height: 0;
  z-index: 2;
}

html[data-sphinx-preview-edit-mode="on"] [data-okf-list-handle-layer] .okf-list-item-handle {
  position: absolute;
  margin: 0;
  transform: translate(-100%, -50%);
}

/* The dots of the mark hang down and right from their centre: lift them so they centre on the line. */
html[data-sphinx-preview-edit-mode="on"] [data-okf-list-handle-layer] .okf-list-item-handle::before {
  transform: translate(-2.5px, -5px);
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content [data-okf-list-shift="true"] {
  max-width: calc(100% - 2.2em);
  margin-inline-start: 2.2em;
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content li[data-okf-list-item-dragging="true"] {
  opacity: 0.45;
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content li[data-okf-list-item-drop="before"] {
  box-shadow: inset 0 2px 0 var(--studio-focusBorder, Highlight);
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content li[data-okf-list-item-drop="after"] {
  box-shadow: inset 0 -2px 0 var(--studio-focusBorder, Highlight);
}
`;

/**
 * Edit mode: scroll anchoring, editable blocks, insert points and move buttons, the block editor
 * and the list item handles. The table cell editor, the table menu and the table handles come from
 * `./tableEditStyles.ts`.
 *
 * Part of the preview theme stylesheet (`PREVIEW_THEME_CSS`, `../previewStyles.ts`), which joins
 * the parts in cascade order: moving a rule to another part changes the cascade.
 */
export const EDIT_MODE_CSS = [
  PAGE_BASE_CSS,
  LINK_CLICK_CURSOR_CSS,
  CARD_PART_OPENS_CSS,
  EDIT_HOVER_OUTLINE_CSS,
  BLOCK_SELECTION_RING_CSS,
  INSERT_POINT_CSS,
  MOVE_BUTTONS_CSS,
  DELETE_BLOCK_BUTTON_CSS,
  BLANK_LINES_BLOCK_CSS,
  START_POINT_CSS,
  BLOCK_EDITOR_CSS,
  TABLE_EDIT_CSS,
  LIST_ITEM_HANDLES_CSS,
].join("");
