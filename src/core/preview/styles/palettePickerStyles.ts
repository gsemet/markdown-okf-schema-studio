/**
 * The edition palette, pickers: the type picker, the size grid of the Table button, the emoji
 * picker, the reference and citation lists and the colour picker.
 *
 * Part of `EDIT_PALETTE_CSS` (`./editPaletteStyles.ts`), after the pill bar and before the table
 * cell bar: moving a rule to another part changes the cascade.
 */
export const PALETTE_PICKER_CSS = `/* Type picker (the caret on an alert or admonition type): a badge before each type. */
.sphinx-preview-edit-palette-menu > button[data-edit-type-icon]::before {
  content: "";
  display: inline-block;
  width: 1em;
  height: 1em;
  margin-inline-end: 0.55em;
  vertical-align: -0.15em;
  background: currentColor;
  -webkit-mask: var(--sphinx-edit-type-icon) center / contain no-repeat;
  mask: var(--sphinx-edit-type-icon) center / contain no-repeat;
}

/* Size grid of the Table button: 9 x 9 cells, the hovered rectangle from the top left is lit. */
.sphinx-preview-edit-palette-menu[data-edit-popover="grid"] {
  min-width: 0;
  padding: 6px;
  overflow: visible;
}

.sphinx-preview-edit-grid {
  display: grid;
  grid-template-columns: repeat(9, 16px);
  gap: 2px;
}

.sphinx-preview-edit-grid-cell {
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 2px;
  background: transparent;
  cursor: pointer;
}

.sphinx-preview-edit-grid-cell[data-grid-on="true"] {
  border-color: var(--studio-focusBorder, #007fd4);
  background: color-mix(in srgb, var(--studio-focusBorder, #007fd4) 45%, transparent);
}

.sphinx-preview-edit-grid-label {
  margin-top: 5px;
  font-size: 0.8em;
  text-align: center;
  color: var(--studio-descriptionForeground, inherit);
}

/* Emoji picker: filter field and categories as button grids, inside the frame. */
.sphinx-preview-edit-palette-menu[data-edit-popover="emoji"] {
  width: 19em;
  max-height: 18em;
  padding: 6px;
  overflow: hidden;
}

.sphinx-preview-edit-emoji-filter {
  box-sizing: border-box;
  flex: none;
  width: 100%;
  margin: 0 0 4px;
  padding: 3px 6px;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 5px;
  background: var(--studio-input-background, transparent);
  color: var(--studio-input-foreground, inherit);
  font: inherit;
  font-size: 0.85em;
}

.sphinx-preview-edit-emoji-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

.sphinx-preview-edit-emoji-heading {
  margin: 4px 2px 2px;
  font-size: 0.72em;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--studio-descriptionForeground, inherit);
}

.sphinx-preview-edit-emoji-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 1px;
}

.sphinx-preview-edit-emoji-grid > button {
  padding: 2px 0;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font-size: 1.15em;
  line-height: 1.4;
  cursor: pointer;
}

.sphinx-preview-edit-emoji-grid > button:hover,
.sphinx-preview-edit-emoji-grid > button:focus-visible {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-edit-emoji-grid > button[hidden],
.sphinx-preview-edit-emoji-heading[hidden] {
  display: none;
}

/* Reference and citation lists: a filter field and the host's entries, inside the frame. */
.sphinx-preview-edit-palette-menu[data-edit-popover="choices"] {
  width: 22em;
  max-width: 100%;
  max-height: 16em;
  padding: 6px;
  overflow: hidden;
}

.sphinx-preview-edit-choice-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
}

.sphinx-preview-edit-choice-list > button {
  padding: 3px 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.85em;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.sphinx-preview-edit-choice-list > button:hover,
.sphinx-preview-edit-choice-list > button:focus-visible {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-edit-choice-list > button[hidden] {
  display: none;
}

.sphinx-preview-edit-choice-note {
  padding: 3px 6px;
  font-size: 0.8em;
  color: var(--studio-descriptionForeground, inherit);
}

/* Colour picker (Colour button) and the colour-code swatch button. */
.sphinx-preview-edit-palette > button[hidden] {
  display: none;
}

.sphinx-preview-edit-palette-swatch {
  display: inline-block;
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  border: 1px solid var(--studio-icon-foreground, currentColor);
  border-radius: 4px;
}

.sphinx-preview-edit-palette-menu[data-edit-popover="color"] {
  width: 15em;
  max-width: 100%;
  max-height: none;
  padding: 6px;
  overflow: visible;
}

.sphinx-preview-edit-color-tabs {
  display: flex;
  gap: 2px;
  margin-bottom: 6px;
}

.sphinx-preview-edit-color-tabs > button,
.sphinx-preview-edit-color-remove {
  flex: 1 1 0;
  padding: 3px 6px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 5px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.8em;
  cursor: pointer;
}

.sphinx-preview-edit-color-tabs > button[aria-selected="true"] {
  border-color: var(--studio-focusBorder, #007fd4);
  background: color-mix(in srgb, var(--studio-focusBorder, #007fd4) 25%, transparent);
}

.sphinx-preview-edit-color-tabs > button:hover,
.sphinx-preview-edit-color-remove:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-edit-color-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
  margin-bottom: 6px;
}

.sphinx-preview-edit-color-grid > button {
  box-sizing: border-box;
  aspect-ratio: 1;
  min-width: 0;
  padding: 0;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  cursor: pointer;
}

.sphinx-preview-edit-color-grid > button:hover,
.sphinx-preview-edit-color-grid > button:focus-visible {
  outline: 2px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 1px;
}

.sphinx-preview-edit-color-hex[aria-invalid="true"] {
  border-color: var(--studio-inputValidation-errorBorder, #be1100);
}

.sphinx-preview-edit-color-remove {
  width: 100%;
  margin-top: 2px;
}

`;
