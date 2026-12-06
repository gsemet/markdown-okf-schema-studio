import { PALETTE_PANEL_CSS } from "./palettePanelStyles";
import { PALETTE_PICKER_CSS } from "./palettePickerStyles";

// @implements_req SwRS-MDOKFSTUDIO-PALETTE-021
/** The pill bar, its placement and sticking, and its popover menus. */
const PALETTE_BAR_CSS = `
/* Edition palette: the pill bar of an open block editor (placed on top of the frame, see below). */
.sphinx-preview-edit-palette {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  box-sizing: border-box;
  width: max-content;
  max-width: 100%;
  margin: 0 0 6px;
  padding: 3px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 18px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-icon-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
  font-family: var(--studio-font-family, system-ui, sans-serif);
  line-height: 1.2;
}

/*
 * Edition palette: the pill bar on top of an open block editor, attached to the frame's top edge.
 * The host holds the bar and the frame; the bar sticks to the top of the viewport (below the sticky
 * band and, where it overlaps the bar, the floating toolbar) while a tall frame scrolls, and stays
 * inside the host, so it leaves with the frame. The host takes the margins the bare frame had.
 */
.sphinx-preview-block-editor-host {
  margin: 0;
}

.sphinx-preview-block-editor-host > .sphinx-preview-edit-palette {
  position: sticky;
  inset-block-start: calc(max(var(--sphinx-preview-reading-offset, 0px), var(--sphinx-preview-toolbar-bottom, 0px)) + 4px);
  z-index: 3;
  margin: 0 0 3px;
}

/* The first block's editor keeps its palette in the 40px place: nothing is above it, so the sticky
   band's reading offset does not apply, and the toolbar's edge only when the frame did not give up
   the width under the toolbar (the variable is 0 then). */
.sphinx-preview-block-editor-host.sphinx-preview-block-editor--first > .sphinx-preview-edit-palette {
  inset-block-start: calc(var(--sphinx-preview-first-bar-bottom, var(--sphinx-preview-toolbar-bottom, 0px)) + 4px);
}

/* A frame taller than the pane (CR 123): its bar sticks at the top of the reading area, under the
   sticky band as it shows (the runtime sets its bottom, following the band), when none of its buttons
   shares columns with the floating toolbar; the text scrolls under it. Not in short panes, where the bar stays in the flow. */
@media (min-height: 521px) {
  .sphinx-preview-block-editor-host[data-sphinx-palette-top="true"]:not([data-sphinx-palette-static="true"]) > .sphinx-preview-edit-palette {
    inset-block-start: calc(var(--sphinx-preview-palette-top, 0px) + 4px);
  }
}

/* Short panes, and a palette that would take over 40% of the viewport (set by the runtime), keep
   the bar in the flow (relative: its popovers stay anchored to it): a stuck bar would cover the text.
   A narrow pane keeps the sticky bar: it wraps onto more rows inside the pane (CR 034). */
@media (max-height: 520px) {
  .sphinx-preview-block-editor-host > .sphinx-preview-edit-palette {
    position: relative;
    inset-block-start: auto;
  }
}

.sphinx-preview-block-editor-host[data-sphinx-palette-static="true"] > .sphinx-preview-edit-palette {
  position: relative;
  inset-block-start: auto;
}

/* The first block's own rule above is more specific: the short-pane and static cases win again. */
@media (max-height: 520px) {
  .sphinx-preview-block-editor-host.sphinx-preview-block-editor--first > .sphinx-preview-edit-palette {
    inset-block-start: auto;
  }
}

.sphinx-preview-block-editor-host.sphinx-preview-block-editor--first[data-sphinx-palette-static="true"] > .sphinx-preview-edit-palette {
  inset-block-start: auto;
}

.sphinx-preview-edit-palette > select.sphinx-preview-edit-palette-mode {
  flex-shrink: 0;
  box-sizing: border-box;
  height: 26px;
  margin-inline: 2px 6px;
  padding: 0 4px;
  border: 1px solid var(--studio-dropdown-border, var(--sphinx-preview-border));
  border-radius: 13px;
  background: var(--studio-dropdown-background, transparent);
  color: var(--studio-dropdown-foreground, inherit);
  font: inherit;
  font-size: 0.8em;
  cursor: pointer;
}

.sphinx-preview-edit-palette > button {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: auto;
  min-width: 30px;
  height: 30px;
  min-height: 30px;
  gap: 2px;
  padding: 0 7px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  font-size: 0.85em;
  cursor: pointer;
}

.sphinx-preview-edit-palette > button:hover,
.sphinx-preview-edit-palette-menu > button:hover,
.sphinx-preview-edit-palette-menu > button[data-active="true"] {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-edit-palette > button:active {
  background: var(--studio-toolbar-activeBackground, rgba(128, 128, 128, 0.35));
}

.sphinx-preview-edit-palette > button[aria-expanded="true"] {
  background: var(--studio-toolbar-activeBackground, rgba(128, 128, 128, 0.35));
}

.sphinx-preview-edit-palette > button[data-edit-group-start="true"] {
  margin-inline-start: 4px;
}

.sphinx-preview-edit-palette > button[data-edit-group-start="true"]::before {
  position: absolute;
  inset-block: 6px;
  inset-inline-start: -4px;
  width: 1px;
  background: var(--sphinx-preview-border);
  content: "";
}

.sphinx-preview-edit-palette > button > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.sphinx-preview-edit-palette > button > svg.sphinx-preview-edit-palette-caret {
  width: 10px;
  height: 10px;
}

.sphinx-preview-edit-palette-glyph {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.15em;
  line-height: 1;
}

.sphinx-preview-edit-palette-glyph[data-glyph="bold"] {
  font-weight: 800;
}

.sphinx-preview-edit-palette-glyph[data-glyph="italic"] {
  font-style: italic;
}

.sphinx-preview-edit-palette-glyph[data-glyph="strikethrough"] {
  text-decoration: line-through;
}

.sphinx-preview-edit-palette-menu {
  position: absolute;
  inset-block-start: calc(100% + 4px);
  inset-inline-start: 0;
  z-index: 1300;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 9em;
  max-width: 100%;
  max-height: 15em;
  overflow-y: auto;
  padding: 3px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 8px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editor-foreground, CanvasText);
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.25);
}

.sphinx-preview-edit-palette-menu[data-edit-popover-at="caret"] {
  max-width: none;
}

.sphinx-preview-edit-palette-menu > button {
  display: block;
  flex: none;
  width: 100%;
  padding: 4px 10px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font-size: 0.85em;
  text-align: start;
  white-space: nowrap;
  cursor: pointer;
}

`;

/** The table cell bar: the inline buttons of the palette join the row and column buttons. */
const PALETTE_CELL_BAR_CSS = `/* Table cell bar: the inline buttons of the palette join the row and column buttons. */
.sphinx-preview-table-menu-separator {
  align-self: stretch;
  flex: none;
  width: 1px;
  margin: 6px 4px;
  background: var(--sphinx-preview-border);
}

/* The rule and the cell formatting group form one flex item, so they wrap together. */
.sphinx-preview-table-menu-cell-group {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  min-width: 0;
}

.sphinx-preview-edit-palette.sphinx-preview-edit-palette-in-bar {
  flex: 0 1 auto;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.sphinx-preview-edit-palette-in-bar .sphinx-preview-edit-palette-menu {
  max-width: min(22em, calc(100vw - 32px));
}

.sphinx-preview-edit-palette-in-bar .sphinx-preview-edit-palette-menu > button {
  height: auto;
  min-height: 0;
}

`;

// @implements_req SwRS-MDOKFSTUDIO-PALETTE-252
/** The `/` command menu, a floating list at the caret. */
const PALETTE_SLASH_MENU_CSS = `/* The / command menu: a floating list at the caret, above the toolbar (1100) and the palette
   popovers (1300). Positioned by the runtime (top/left/max-height from the caret rectangle). */
.sphinx-preview-slash-menu {
  position: fixed;
  z-index: 1400;
  box-sizing: border-box;
  width: min(23em, calc(100vw - 16px));
  max-height: 320px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 8px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editor-foreground, CanvasText);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
  font-family: var(--studio-font-family, system-ui, sans-serif);
  font-size: 13px;
  line-height: 1.3;
}

.sphinx-preview-slash-heading {
  padding: 6px 8px 2px;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.82em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.sphinx-preview-slash-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: 5px;
  cursor: pointer;
}

.sphinx-preview-slash-option[data-active="true"] {
  background: var(--studio-list-activeSelectionBackground, rgba(128, 128, 128, 0.3));
  color: var(--studio-list-activeSelectionForeground, inherit);
}

.sphinx-preview-slash-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
}

.sphinx-preview-slash-icon > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.sphinx-preview-slash-icon > svg.sphinx-preview-edit-palette-caret {
  display: none;
}

.sphinx-preview-slash-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sphinx-preview-slash-category,
.sphinx-preview-slash-shortcut {
  flex: none;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.85em;
  white-space: nowrap;
}

.sphinx-preview-slash-none {
  padding: 6px 8px;
  color: var(--studio-descriptionForeground, GrayText);
}

.sphinx-preview-slash-live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (forced-colors: active) {
  .sphinx-preview-slash-menu {
    border: 1px solid CanvasText;
    background: Canvas;
    color: CanvasText;
  }

  .sphinx-preview-slash-option[data-active="true"] {
    outline: 2px solid Highlight;
    background: Highlight;
    color: HighlightText;
  }

  .sphinx-preview-slash-option[data-active="true"] .sphinx-preview-slash-category,
  .sphinx-preview-slash-option[data-active="true"] .sphinx-preview-slash-shortcut {
    color: HighlightText;
  }
}

`;

/**
 * The edition palette: the pill bar, its popovers, the table cell bar and the `/` menu, kept here;
 * the pickers (`./palettePickerStyles.ts`) and the link and figure panels (`./palettePanelStyles.ts`)
 * are parts of their own.
 *
 * Part of the preview theme stylesheet (`PREVIEW_THEME_CSS`, `../previewStyles.ts`), which joins
 * the parts in cascade order: moving a rule to another part changes the cascade.
 */
export const EDIT_PALETTE_CSS = [
  PALETTE_BAR_CSS,
  PALETTE_PICKER_CSS,
  PALETTE_CELL_BAR_CSS,
  PALETTE_SLASH_MENU_CSS,
  PALETTE_PANEL_CSS,
].join("");
