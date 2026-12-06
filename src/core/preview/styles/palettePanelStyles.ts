/**
 * The edition palette, panels: the link panel and the figure form, under the palette in the flow of
 * the editor frame.
 *
 * Part of `EDIT_PALETTE_CSS` (`./editPaletteStyles.ts`), last, after the `/` command menu: moving a
 * rule to another part changes the cascade.
 */
export const PALETTE_PANEL_CSS = `.sphinx-preview-table-menu > .sphinx-preview-link-panel {
  flex: 1 1 100%;
  margin: 2px 0 0;
}

/* Link panel: Text and URL fields under the palette, in the flow of the editor frame. */
.sphinx-preview-link-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 6px 8px;
  box-sizing: border-box;
  width: max-content;
  max-width: 100%;
  margin: 0 0 6px;
  padding: 6px 8px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 8px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editor-foreground, CanvasText);
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
  font-family: var(--studio-font-family, system-ui, sans-serif);
  font-size: 0.85em;
}

.sphinx-preview-link-panel-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sphinx-preview-link-panel-row > input {
  box-sizing: border-box;
  width: 16em;
  max-width: 100%;
  padding: 3px 6px;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 4px;
  background: var(--studio-input-background, var(--studio-editor-background, Canvas));
  color: var(--studio-input-foreground, var(--studio-editor-foreground, CanvasText));
  font: inherit;
}

.sphinx-preview-link-panel-row > input:focus {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -1px;
}

.sphinx-preview-link-panel-actions {
  display: flex;
  gap: 4px;
}

.sphinx-preview-link-panel-actions > button {
  padding: 3px 10px;
  border: 1px solid var(--studio-button-border, var(--sphinx-preview-border));
  border-radius: 4px;
  background: var(--studio-button-secondaryBackground, transparent);
  color: var(--studio-button-secondaryForeground, inherit);
  font: inherit;
  cursor: pointer;
}

.sphinx-preview-link-panel-actions > button[data-link-action="insert"],
.sphinx-preview-link-panel-actions > button[data-directive-action="insert"] {
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
}

.sphinx-preview-link-panel > [data-directive-status]:not(:empty) { flex: 1 1 100%; color: var(--studio-errorForeground, #c62828); }

.sphinx-preview-link-panel-actions > button:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: 1px;
}

/* Figure form: the figure's options under the palette, in the flow of the editor frame. */
.sphinx-preview-figure-panel {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
  align-items: start;
  gap: 6px 10px;
  box-sizing: border-box;
  width: 100%;
  margin: 0 0 6px;
  padding: 8px;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 8px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editor-foreground, CanvasText);
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
  font-family: var(--studio-font-family, system-ui, sans-serif);
  font-size: 0.85em;
}

.sphinx-preview-figure-panel-title {
  grid-column: 1 / -1;
  font-weight: 600;
}

.sphinx-preview-figure-panel-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sphinx-preview-figure-panel-row[data-figure-row="source"],
.sphinx-preview-figure-panel-row[data-figure-row="caption"],
.sphinx-preview-figure-panel-row[data-figure-row="legend"] {
  grid-column: 1 / -1;
}

.sphinx-preview-figure-panel-control {
  display: flex;
  gap: 4px;
  min-width: 0;
}

.sphinx-preview-figure-panel-control > :first-child {
  flex: 1 1 auto;
}

.sphinx-preview-figure-panel input,
.sphinx-preview-figure-panel textarea,
.sphinx-preview-figure-panel select {
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
  padding: 3px 6px;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 4px;
  background: var(--studio-input-background, var(--studio-editor-background, Canvas));
  color: var(--studio-input-foreground, var(--studio-editor-foreground, CanvasText));
  font: inherit;
}

.sphinx-preview-figure-panel textarea {
  resize: vertical;
}

.sphinx-preview-figure-panel [aria-invalid="true"] {
  border-color: var(--studio-inputValidation-errorBorder, #be1100);
}

.sphinx-preview-figure-panel input:focus,
.sphinx-preview-figure-panel textarea:focus,
.sphinx-preview-figure-panel select:focus {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -1px;
}

.sphinx-preview-figure-panel-error {
  color: var(--studio-errorForeground, #be1100);
}

.sphinx-preview-figure-panel-error[hidden] {
  display: none;
}

.sphinx-preview-figure-panel-actions {
  grid-column: 1 / -1;
  display: flex;
  gap: 4px;
}

.sphinx-preview-figure-panel button {
  padding: 3px 10px;
  border: 1px solid var(--studio-button-border, var(--sphinx-preview-border));
  border-radius: 4px;
  background: var(--studio-button-secondaryBackground, transparent);
  color: var(--studio-button-secondaryForeground, inherit);
  font: inherit;
  cursor: pointer;
}

.sphinx-preview-figure-panel button[data-figure-action="apply"] {
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
}

.sphinx-preview-figure-panel button:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: 1px;
}
`;
