/**
 * The host's own messages inside the page: notices, the modal question and the file picker of a host
 * that has no window of its own for them (the web host). Reads the neutral `--studio-*` tokens, so the
 * light and dark themes apply.
 */

// @implements_req SwRS-MDOKFSTUDIO-TRUST-099
export const HOST_DIALOG_CSS = `
[data-studio-notices] {
  position: fixed;
  inset-block-end: 12px;
  inset-inline: 12px;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  pointer-events: none;
}

[data-studio-notice] {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  max-width: min(560px, 100%);
  padding: 8px 12px;
  border: 1px solid var(--studio-widget-border, var(--studio-editorWidget-border, #888));
  border-inline-start-width: 4px;
  border-radius: 4px;
  background: var(--studio-editorWidget-background, Canvas);
  color: var(--studio-editorWidget-foreground, CanvasText);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
  pointer-events: auto;
}

[data-studio-notice][data-severity="warning"] {
  border-inline-start-color: var(--sphinx-preview-issue-warning, #cca700);
}

[data-studio-notice][data-severity="error"] {
  border-inline-start-color: var(--studio-errorForeground, #f14c4c);
}

[data-studio-notice] [data-studio-notice-text] {
  flex: 1 1 200px;
  overflow-wrap: anywhere;
}

[data-studio-notice] button,
[data-studio-dialog] button {
  font: inherit;
  padding: 2px 10px;
  border: 1px solid var(--studio-widget-border, #888);
  border-radius: 2px;
  background: var(--studio-button-secondaryBackground, transparent);
  color: var(--studio-button-secondaryForeground, inherit);
  cursor: pointer;
}

[data-studio-dialog] button[data-studio-primary] {
  background: var(--studio-button-background, #0e639c);
  color: var(--studio-button-foreground, #fff);
}

[data-studio-dialog-backdrop] {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
}

[data-studio-dialog] {
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
  width: min(480px, calc(100vw - 24px));
  max-height: calc(100vh - 24px);
  padding: 14px 16px;
  border: 1px solid var(--studio-widget-border, #888);
  border-radius: 6px;
  background: var(--studio-editorWidget-background, Canvas);
  color: var(--studio-editorWidget-foreground, CanvasText);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}

[data-studio-dialog] [data-studio-dialog-title] {
  margin: 0;
  font-weight: 600;
}

[data-studio-dialog] [data-studio-dialog-buttons] {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

[data-studio-dialog] [data-studio-picker-folder] {
  color: var(--studio-descriptionForeground, inherit);
  overflow-wrap: anywhere;
}

[data-studio-dialog] [data-studio-picker-search] {
  font: inherit;
  padding: 3px 6px;
  border: 1px solid var(--studio-input-border, #888);
  background: var(--studio-input-background, Canvas);
  color: var(--studio-input-foreground, CanvasText);
}

[data-studio-dialog] [data-studio-picker-entries] {
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: auto;
  max-height: 50vh;
  border: 1px solid var(--studio-widget-border, #888);
}

[data-studio-dialog] [data-studio-picker-entries] button {
  display: block;
  width: 100%;
  border: 0;
  border-radius: 0;
  text-align: start;
  background: transparent;
  color: inherit;
}

[data-studio-dialog] [data-studio-picker-entries] button:hover {
  background: var(--studio-list-hoverBackground, rgba(128, 128, 128, 0.25));
}

[data-studio-dialog] [data-studio-picker-error] {
  color: var(--studio-errorForeground, #f14c4c);
}
`;
