import"./chunk-YVSA2ZOB.js";var n=`
:root,
body {
  --studio-button-background: var(--vscode-button-background);
  --studio-button-border: var(--vscode-button-border);
  --studio-button-foreground: var(--vscode-button-foreground);
  --studio-button-hoverBackground: var(--vscode-button-hoverBackground);
  --studio-button-secondaryBackground: var(--vscode-button-secondaryBackground);
  --studio-button-secondaryForeground: var(--vscode-button-secondaryForeground);
  --studio-charts-blue: var(--vscode-charts-blue);
  --studio-charts-green: var(--vscode-charts-green);
  --studio-charts-orange: var(--vscode-charts-orange);
  --studio-charts-purple: var(--vscode-charts-purple);
  --studio-charts-red: var(--vscode-charts-red);
  --studio-charts-yellow: var(--vscode-charts-yellow);
  --studio-checkbox-background: var(--vscode-checkbox-background);
  --studio-descriptionForeground: var(--vscode-descriptionForeground);
  --studio-dropdown-background: var(--vscode-dropdown-background);
  --studio-dropdown-border: var(--vscode-dropdown-border);
  --studio-dropdown-foreground: var(--vscode-dropdown-foreground);
  --studio-editor-background: var(--vscode-editor-background);
  --studio-editor-findMatchHighlightBackground: var(--vscode-editor-findMatchHighlightBackground);
  --studio-editor-font-family: var(--vscode-editor-font-family);
  --studio-editor-font-size: var(--vscode-editor-font-size);
  --studio-editor-foreground: var(--vscode-editor-foreground);
  --studio-editorGutter-addedBackground: var(--vscode-editorGutter-addedBackground);
  --studio-editorHoverWidget-background: var(--vscode-editorHoverWidget-background);
  --studio-editorHoverWidget-border: var(--vscode-editorHoverWidget-border);
  --studio-editorHoverWidget-foreground: var(--vscode-editorHoverWidget-foreground);
  --studio-editorWarning-foreground: var(--vscode-editorWarning-foreground);
  --studio-editorWidget-background: var(--vscode-editorWidget-background);
  --studio-editorWidget-border: var(--vscode-editorWidget-border);
  --studio-editorWidget-foreground: var(--vscode-editorWidget-foreground);
  --studio-errorForeground: var(--vscode-errorForeground);
  --studio-focusBorder: var(--vscode-focusBorder);
  --studio-font-family: var(--vscode-font-family);
  --studio-foreground: var(--vscode-foreground);
  --studio-icon-foreground: var(--vscode-icon-foreground);
  --studio-input-background: var(--vscode-input-background);
  --studio-input-border: var(--vscode-input-border);
  --studio-input-foreground: var(--vscode-input-foreground);
  --studio-inputValidation-errorBackground: var(--vscode-inputValidation-errorBackground);
  --studio-inputValidation-errorBorder: var(--vscode-inputValidation-errorBorder);
  --studio-inputValidation-errorForeground: var(--vscode-inputValidation-errorForeground);
  --studio-list-activeSelectionBackground: var(--vscode-list-activeSelectionBackground);
  --studio-list-activeSelectionForeground: var(--vscode-list-activeSelectionForeground);
  --studio-list-hoverBackground: var(--vscode-list-hoverBackground);
  --studio-markdown-font-family: var(--vscode-markdown-font-family);
  --studio-markdown-font-size: var(--vscode-markdown-font-size);
  --studio-markdown-line-height: var(--vscode-markdown-line-height);
  --studio-panel-border: var(--vscode-panel-border);
  --studio-scrollbarSlider-background: var(--vscode-scrollbarSlider-background);
  --studio-scrollbarSlider-hoverBackground: var(--vscode-scrollbarSlider-hoverBackground);
  --studio-textBlockQuote-background: var(--vscode-textBlockQuote-background);
  --studio-textCodeBlock-background: var(--vscode-textCodeBlock-background);
  --studio-textLink-foreground: var(--vscode-textLink-foreground);
  --studio-toolbar-activeBackground: var(--vscode-toolbar-activeBackground);
  --studio-toolbar-hoverBackground: var(--vscode-toolbar-hoverBackground);
  --studio-widget-border: var(--vscode-widget-border);
  --studio-widget-shadow: var(--vscode-widget-shadow);
}

:root {
  color-scheme: light dark;
}

body {
  background: var(--studio-editor-background, Canvas);
  color: var(--studio-editor-foreground, CanvasText);
  margin: 0;
}

a {
  color: var(--studio-textLink-foreground, LinkText);
}

:where(a, button, input, select, textarea, summary, [tabindex="0"]):focus-visible {
  outline: 2px solid var(--studio-focusBorder, Highlight);
  outline-offset: 2px;
}

[data-sphinx-preview-status="success"] {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Title and message on two lines on status pages and on every banner except the one-line pending one. */
[data-sphinx-preview-status-page] [data-sphinx-preview-status] > strong,
[data-sphinx-preview-status-page] [data-sphinx-preview-status-message],
[data-sphinx-preview-status]:not([data-sphinx-preview-status="pending"]) > strong,
[data-sphinx-preview-status]:not([data-sphinx-preview-status="pending"]) [data-sphinx-preview-status-message] {
  display: block;
}

[data-sphinx-preview-status-page] [data-sphinx-preview-status-message],
[data-sphinx-preview-status]:not([data-sphinx-preview-status="pending"]) [data-sphinx-preview-status-message] {
  margin-block-start: 0.25em;
}

[data-sphinx-preview-current="true"] {
  outline: 2px solid var(--studio-editor-findMatchHighlightBackground, Highlight);
  outline-offset: 2px;
}

@media (forced-colors: active) {
  :where(a, button, input, select, textarea, summary, [tabindex="0"]):focus-visible,
  [data-sphinx-preview-current="true"] {
    outline: 2px solid Highlight;
  }
}

/* No transition at all (0s, not a tiny duration): with the default transition-property "all", a
   tiny duration would still start a transition on every style change, a theme switch included. */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
    transition-duration: 0s !important;
  }
}

:root {
  --sphinx-preview-font: var(--studio-markdown-font-family, var(--studio-font-family, -apple-system, BlinkMacSystemFont, "Segoe WPC", "Segoe UI", system-ui, sans-serif));
  --sphinx-preview-font-size: var(--studio-markdown-font-size, 14px);
  --sphinx-preview-line-height: var(--studio-markdown-line-height, 1.6);
  --sphinx-preview-content-max-width: 960px;
  /* Set by the runtime (toolbar Zoom - / +); text and column scale together. */
  --sphinx-preview-zoom: 1;
  --sphinx-preview-zoomed-font-size: calc(var(--sphinx-preview-font-size) * var(--sphinx-preview-zoom, 1));
  --sphinx-preview-column-width: calc(var(--sphinx-preview-content-max-width) * var(--sphinx-preview-zoom, 1));
  --sphinx-preview-controls-height: 116px;
  --sphinx-preview-content-gutter: clamp(16px, 8vw, 78px);
  --sphinx-preview-diff-addition: var(--studio-charts-green, #2da44e);
  --sphinx-preview-diff-deletion: var(--studio-charts-red, #cf222e);
  --sphinx-preview-scrollbar-thumb: var(--studio-scrollbarSlider-background, rgba(128, 128, 128, 0.4));
  --sphinx-preview-scrollbar-hover: var(--studio-scrollbarSlider-hoverBackground, rgba(128, 128, 128, 0.7));
}

body {
  --sphinx-preview-border: var(--studio-widget-border, var(--studio-panel-border, rgba(128, 128, 128, 0.35)));
}

* {
  scrollbar-color: var(--sphinx-preview-scrollbar-thumb) var(--studio-editor-background, Canvas);
}

::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}

::-webkit-scrollbar-track,
::-webkit-scrollbar-corner {
  background: var(--studio-editor-background, Canvas);
}

::-webkit-scrollbar-thumb {
  background: var(--sphinx-preview-scrollbar-thumb);
}

::-webkit-scrollbar-thumb:hover {
  background: var(--sphinx-preview-scrollbar-hover);
}

html[data-sphinx-preview-theme-mode="dark"],
html[data-sphinx-preview-theme-mode="dark"] body {
  color-scheme: dark;
  --sphinx-preview-band-shadow: rgba(0, 0, 0, 0.6);
  --sphinx-preview-scrollbar-thumb: #686868;
  --sphinx-preview-scrollbar-hover: #9e9e9e;
  --studio-editor-background: #1e1e1e;
  --studio-editor-foreground: #d4d4d4;
  --studio-foreground: #d4d4d4;
  --studio-editorWidget-background: #252526;
  --studio-editorWidget-foreground: #d4d4d4;
  --studio-editorWidget-border: #454545;
  --studio-dropdown-background: var(--studio-editorWidget-background);
  --studio-dropdown-foreground: var(--studio-editor-foreground);
  --studio-dropdown-border: var(--studio-editorWidget-border);
  --studio-icon-foreground: #d4d4d4;
  --studio-toolbar-hoverBackground: rgba(255, 255, 255, 0.1);
  --studio-input-background: #3c3c3c;
  --studio-input-foreground: #d4d4d4;
  --studio-input-border: #454545;
  --studio-button-background: #0e639c;
  --studio-button-foreground: #ffffff;
  --studio-errorForeground: #f48771;
  --sphinx-preview-issue-error-background: rgba(244, 135, 113, 0.14);
  --sphinx-preview-issue-warning: #cca700;
  --studio-descriptionForeground: #a8a8a8;
  --studio-textLink-foreground: #3794ff;
  --studio-focusBorder: #007fd4;
  --studio-editor-findMatchHighlightBackground: #ea5c0055;
  --studio-list-hoverBackground: rgba(255, 255, 255, 0.1);
  --studio-widget-border: #454545;
  --studio-editorHoverWidget-background: #252526;
  --studio-editorHoverWidget-foreground: #d4d4d4;
  --studio-editorHoverWidget-border: #454545;
  --studio-panel-border: #454545;
  --studio-textBlockQuote-background: #292929;
  --studio-textCodeBlock-background: #292929;
  --studio-button-secondaryBackground: #3a3d41;
  --studio-button-secondaryForeground: #d4d4d4;
  --studio-charts-blue: #75beff;
  --studio-charts-green: #89d185;
  --studio-charts-purple: #d3a0ff;
  --studio-charts-yellow: #e2c08d;
  --studio-charts-red: #f48771;
  --studio-charts-orange: #d18616;
}

html[data-sphinx-preview-theme-mode="white"],
html[data-sphinx-preview-theme-mode="white"] body {
  --sphinx-preview-band-shadow: rgba(0, 0, 0, 0.18);
  color-scheme: light;
  --sphinx-preview-scrollbar-thumb: #b3b3b3;
  --sphinx-preview-scrollbar-hover: #808080;
  --studio-editor-background: #ffffff;
  --studio-editor-foreground: #1f1f1f;
  --studio-foreground: #1f1f1f;
  --studio-editorWidget-background: #f3f3f3;
  --studio-editorWidget-foreground: #1f1f1f;
  --studio-editorWidget-border: #c8c8c8;
  --studio-dropdown-background: var(--studio-editorWidget-background);
  --studio-dropdown-foreground: var(--studio-editor-foreground);
  --studio-dropdown-border: var(--studio-editorWidget-border);
  --studio-icon-foreground: #333333;
  --studio-toolbar-hoverBackground: rgba(0, 0, 0, 0.08);
  --studio-input-background: #ffffff;
  --studio-input-foreground: #1f1f1f;
  --studio-input-border: #c8c8c8;
  --studio-button-background: #005fb8;
  --studio-button-foreground: #ffffff;
  --studio-errorForeground: #b5200d;
  --sphinx-preview-issue-error-background: rgba(181, 32, 13, 0.1);
  --sphinx-preview-issue-warning: var(--studio-charts-yellow);
  --studio-descriptionForeground: #5f5f5f;
  --studio-textLink-foreground: #006ab1;
  --studio-focusBorder: #005fb8;
  --studio-editor-findMatchHighlightBackground: #ffdf5d80;
  --studio-list-hoverBackground: rgba(0, 0, 0, 0.08);
  --studio-widget-border: #c8c8c8;
  --studio-editorHoverWidget-background: #f3f3f3;
  --studio-editorHoverWidget-foreground: #1f1f1f;
  --studio-editorHoverWidget-border: #c8c8c8;
  --studio-panel-border: #e5e5e5;
  --studio-textBlockQuote-background: #f3f3f3;
  --studio-textCodeBlock-background: #f0f0f0;
  --studio-button-secondaryBackground: #ededed;
  --studio-button-secondaryForeground: #333333;
  --studio-charts-blue: #005fb8;
  --studio-charts-green: #16825d;
  --studio-charts-purple: #652d90;
  --studio-charts-yellow: #8f6100;
  --studio-charts-red: #b5200d;
  --studio-charts-orange: #a65e00;
}

html[data-sphinx-preview-theme-mode="cream"],
html[data-sphinx-preview-theme-mode="cream"] body {
  color-scheme: light;
  --sphinx-preview-band-shadow: rgba(43, 42, 39, 0.2);
  --sphinx-preview-scrollbar-thumb: #cfc5b2;
  --sphinx-preview-scrollbar-hover: #a89d89;
  --studio-editor-background: #f5f1e8;
  --studio-editor-foreground: #2b2a27;
  --studio-foreground: #2b2a27;
  --studio-descriptionForeground: #5e5850;
  --studio-textLink-foreground: #a14e32;
  --studio-focusBorder: #b05a3c;
  --studio-editor-findMatchHighlightBackground: #e6c36a80;
  --studio-list-hoverBackground: rgba(43, 42, 39, 0.07);
  --studio-widget-border: #d6cdbd;
  --studio-editorWidget-background: #fbf8f1;
  --studio-editorWidget-foreground: #2b2a27;
  --studio-editorWidget-border: #d6cdbd;
  --studio-dropdown-background: var(--studio-editorWidget-background);
  --studio-dropdown-foreground: var(--studio-editor-foreground);
  --studio-dropdown-border: var(--studio-editorWidget-border);
  --studio-editorHoverWidget-background: #ede6da;
  --studio-editorHoverWidget-foreground: #2b2a27;
  --studio-editorHoverWidget-border: #d6cdbd;
  --studio-panel-border: #e2dacb;
  --studio-textBlockQuote-background: #efe9dd;
  --studio-textCodeBlock-background: #ede6da;
  --studio-icon-foreground: #4a463d;
  --studio-toolbar-hoverBackground: rgba(43, 42, 39, 0.09);
  --studio-input-background: #fbf8f1;
  --studio-input-foreground: #2b2a27;
  --studio-input-border: #cfc5b2;
  --studio-button-background: #9a4a2a;
  --studio-button-foreground: #ffffff;
  --studio-button-secondaryBackground: #e8e0d2;
  --studio-button-secondaryForeground: #3a372f;
  --studio-errorForeground: #b3261e;
  --sphinx-preview-issue-error-background: rgba(179, 38, 30, 0.12);
  --sphinx-preview-issue-warning: var(--studio-charts-yellow);
  --studio-charts-blue: #2f6690;
  --studio-charts-green: #34703f;
  --studio-charts-purple: #6b4a8a;
  --studio-charts-yellow: #7d5500;
  --studio-charts-red: #ae3a2a;
  --studio-charts-orange: #94500c;
}

[data-sphinx-preview-toolbar] {
  position: fixed;
  inset-block-start: 12px;
  inset-inline-end: 14px;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 14px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-icon-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
}

[data-sphinx-preview-toolbar-row] {
  display: flex;
  align-items: center;
  gap: 2px;
}

/* Rows 2 to 4: the collapse button of row 1 hides them (the hidden attribute removes them from
   the Tab order as well). */
[data-sphinx-preview-toolbar-more] {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

[data-sphinx-preview-toolbar-more][hidden] {
  display: none;
}

/* The rows unroll and roll up as one block (height and fade). Everything sits under the mark the
   runtime sets just before it changes 'hidden', so a page that loads with the rows open never
   animates them. 'display' and the starting style let the hidden state animate too. */
[data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating] {
  overflow: hidden;
  interpolate-size: allow-keywords;
  transition: height var(--sphinx-preview-motion, 160ms) var(--sphinx-preview-motion-ease, ease),
    opacity var(--sphinx-preview-motion, 160ms) var(--sphinx-preview-motion-ease, ease),
    display var(--sphinx-preview-motion, 160ms) allow-discrete;
}

[data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating][hidden] {
  height: 0;
  opacity: 0;
}

[data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating]:not([hidden]) {
  animation: sphinx-preview-toolbar-unroll var(--sphinx-preview-motion, 160ms) var(--sphinx-preview-motion-ease, ease);
}

@keyframes sphinx-preview-toolbar-unroll {
  from { height: 0; opacity: 0; }
}

/* Shown by the runtime when a render stays pending; fixed and pointer-transparent, so no content moves. */
[data-sphinx-preview-pending-overlay] {
  position: fixed;
  inset-block-start: 160px;
  inset-inline-end: 14px;
  z-index: 1099;
  box-sizing: border-box;
  max-width: min(320px, calc(100vw - 28px));
  padding: 6px 10px;
  border: 1px solid var(--studio-editorWidget-border, var(--sphinx-preview-border));
  border-radius: 6px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
  font-size: 12px;
  line-height: 1.4;
  pointer-events: none;
}

/* Below the toolbar: four rows, or one row when rows 2 to 4 are collapsed. */
html[data-sphinx-preview-toolbar-state="collapsed"]:not([data-sphinx-preview-toolbar-hint]) [data-sphinx-preview-pending-overlay] {
  inset-block-start: 62px;
}

[data-sphinx-preview-pending-overlay] > strong,
[data-sphinx-preview-pending-overlay] > span {
  display: block;
  overflow-wrap: anywhere;
}

/* CR 050: the conf.py warnings of a successful render. Absolute in the 40px gap above the first
   element, left of the floating toolbar: it takes no room in the flow, so showing or closing it
   moves no content and no scroll-sync anchor, and it scrolls away with the top of the page (the
   sticky band is never covered). One line; the text ends in an ellipsis in a very narrow pane. */
[data-sphinx-preview-warning-banner] {
  position: absolute;
  inset-block-start: 6px;
  inset-inline-start: 14px;
  z-index: 1098;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: calc(100% - 14px - var(--sphinx-preview-warning-banner-reserve));
  height: 30px;
  padding-block: 0;
  padding-inline: 8px 2px;
  border: 1px solid var(--studio-editorWidget-border, var(--sphinx-preview-border));
  border-inline-start: 3px solid var(--sphinx-preview-warning-accent);
  border-radius: 6px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-foreground, var(--studio-editor-foreground, CanvasText));
  font-family: var(--studio-font-family, var(--sphinx-preview-font));
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  /* Widest toolbar row, expanded or collapsed (4 buttons of 30px, 2px gaps, 3px padding, 1px border)
     + 14px margin + 4px clearance + 4px slack. */
  --sphinx-preview-warning-banner-reserve: calc(4 * 30px + 3 * 2px + 8px + 14px + 8px);
  --sphinx-preview-warning-accent: color-mix(in srgb, var(--studio-charts-yellow, #bf8803) 75%, var(--studio-editor-foreground, CanvasText));
}

[data-sphinx-preview-warning-icon] {
  flex: none;
  width: 14px;
  height: 14px;
  background: var(--sphinx-preview-warning-accent);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1.1 15.5 14.6H.5L8 1.1Zm0 3.1L3.1 13.1h9.8L8 4.2ZM7.3 6.8h1.4v3.4H7.3V6.8Zm0 4.2h1.4v1.4H7.3V11Z'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1.1 15.5 14.6H.5L8 1.1Zm0 3.1L3.1 13.1h9.8L8 4.2ZM7.3 6.8h1.4v3.4H7.3V6.8Zm0 4.2h1.4v1.4H7.3V11Z'/%3E%3C/svg%3E") center / contain no-repeat;
}

[data-sphinx-preview-warning-text] {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

[data-sphinx-preview-warning-banner] button {
  flex: none;
  height: 24px;
  margin: 0;
  padding-block: 0;
  padding-inline: 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--studio-textLink-foreground, LinkText);
  font: inherit;
  cursor: pointer;
}

[data-sphinx-preview-warning-banner] button:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.16));
}

[data-sphinx-preview-warning-banner] [data-sphinx-preview-warning-close] {
  width: 24px;
  padding: 0;
  color: inherit;
  font-size: 16px;
  line-height: 1;
}

@media (forced-colors: active) {
  [data-sphinx-preview-warning-banner] {
    border-color: CanvasText;
  }

  [data-sphinx-preview-warning-icon] {
    background: CanvasText;
  }
}

[data-sphinx-preview-toolbar] button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

[data-sphinx-preview-toolbar] button[hidden] {
  display: none;
}

[data-sphinx-preview-toolbar] button:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

[data-sphinx-preview-toolbar] button[aria-pressed="true"] {
  background: var(--studio-button-background, #0e639c);
  color: var(--studio-button-foreground, #ffffff);
}

[data-sphinx-preview-toolbar] button[aria-pressed="true"]:focus-visible {
  outline: none;
}

[data-sphinx-preview-toolbar] button > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

[data-sphinx-preview-code-copy] {
  position: fixed;
  z-index: 1050;
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  padding: 0;
  border: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.45));
  border-radius: 4px;
  background: var(--studio-editorWidget-background, #252526);
  color: var(--studio-icon-foreground, var(--studio-editor-foreground, inherit));
  cursor: pointer;
}

[data-sphinx-preview-code-copy][hidden] {
  display: none;
}

[data-sphinx-preview-code-copy]:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

[data-sphinx-preview-code-copy]:focus-visible,
#sphinx-myst-preview-content pre[tabindex]:focus-visible {
  outline: 2px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 1px;
}

[data-sphinx-preview-code-copy] > svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

[data-sphinx-preview-toolbar] button:disabled {
  cursor: not-allowed;
}

[data-sphinx-preview-toolbar] button:disabled > svg {
  opacity: 0.5;
}

[data-sphinx-preview-toolbar] button[data-tooltip],
.sphinx-preview-table-menu button[data-tooltip],
.sphinx-preview-edit-palette > button[data-tooltip] {
  position: relative;
}

[data-sphinx-preview-toolbar] button[data-tooltip]::after,
.sphinx-preview-table-menu button[data-tooltip]::after,
.sphinx-preview-edit-palette > button[data-tooltip]::after {
  position: absolute;
  inset-block-start: calc(100% + 8px);
  inset-inline-start: 50%;
  z-index: 1300;
  width: max-content;
  max-width: min(240px, calc(100vw - 16px));
  padding: 5px 8px;
  border: 1px solid var(--studio-editorHoverWidget-border, var(--studio-widget-border, currentColor));
  border-radius: 4px;
  background: var(--studio-editorHoverWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editorHoverWidget-foreground, var(--studio-editor-foreground, CanvasText));
  content: attr(data-tooltip);
  font-size: 11px;
  font-weight: 400;
  line-height: 1.3;
  text-align: start;
  white-space: normal;
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -3px);
  transition: none;
}

[data-sphinx-preview-toolbar] button[data-tooltip]::after {
  inset-inline-start: auto;
  inset-inline-end: 0;
  transform: none;
}

[data-sphinx-preview-toolbar] button[data-tooltip]:hover::after,
[data-sphinx-preview-toolbar] button[data-tooltip]:focus-visible::after {
  transform: none;
}

/* One slide-in for every tooltip bubble (main toolbar, edit palette, table menu): from 6 px to the
   left of its place, fading in. It uses 'translate', which adds to each bubble's own 'transform'.
   Reduced motion turns it off (end of the Motion section of propertiesStyles). */
@keyframes sphinx-preview-tooltip-in {
  from { opacity: 0; translate: -6px 0; }
  to { opacity: 1; translate: 0 0; }
}

.sphinx-preview-table-menu button[data-tooltip]::after,
.sphinx-preview-table-menu button[data-tooltip]:hover::after,
.sphinx-preview-table-menu button[data-tooltip]:focus-visible::after {
  position: fixed;
  inset-block-start: var(--sphinx-preview-controls-height);
  inset-inline-start: 8px;
  transform: none;
}

[data-sphinx-preview-toolbar] button[data-tooltip]:hover::after,
[data-sphinx-preview-toolbar] button[data-tooltip]:focus-visible::after,
.sphinx-preview-table-menu button[data-tooltip]:hover::after,
.sphinx-preview-table-menu button[data-tooltip]:focus-visible::after,
.sphinx-preview-edit-palette > button[data-tooltip]:hover::after,
.sphinx-preview-edit-palette > button[data-tooltip]:focus-visible::after {
  visibility: visible;
  opacity: 1;
  animation: sphinx-preview-tooltip-in var(--sphinx-preview-motion-fast, 120ms) var(--sphinx-preview-motion-ease, ease);
}

/* Tooltip bubble (shared rules in pageChromeStyles): centred under the button and sliding in like the
   other tooltips (sphinx-preview-tooltip-in). It is not rendered until the button is hovered or focused (a hidden bubble would
   still widen the page near the bar's right edge); the first buttons align to the bar's start edge so
   the bubble stays inside. */
.sphinx-preview-edit-palette > button[data-tooltip] {
  --sphinx-preview-edit-tooltip-x: -50%;
}

.sphinx-preview-edit-palette > button[data-tooltip]:nth-child(-n+4) {
  --sphinx-preview-edit-tooltip-x: 0px;
}

.sphinx-preview-edit-palette > button[data-tooltip]::after {
  display: none;
  transform: translate(var(--sphinx-preview-edit-tooltip-x), 0);
  transition: none;
}

.sphinx-preview-edit-palette > button[data-tooltip]:nth-child(-n+4)::after {
  inset-inline-start: 0;
}

.sphinx-preview-edit-palette > button[data-tooltip]:hover::after,
.sphinx-preview-edit-palette > button[data-tooltip]:focus-visible::after {
  display: block;
}

/* Fixed, out of flow: showing or resizing the band never moves the content (scroll anchoring R8).
   One line per heading level, cut with an ellipsis: the band is never taller than the depth. */
[data-sphinx-preview-sticky-headings] {
  position: fixed;
  inset-block-start: 0;
  inset-inline: 0;
  z-index: 999;
  box-sizing: border-box;
  width: 100%;
  max-width: calc(100% - var(--sphinx-preview-toc-reserve, 0px));
  margin: 0;
  padding-block: 0 4px;
  padding-inline: max(var(--sphinx-preview-content-gutter), calc((100% - var(--sphinx-preview-toc-reserve, 0px) - var(--sphinx-preview-column-width)) / 2 + var(--sphinx-preview-content-gutter)));
  padding-inline-end: max(var(--sphinx-preview-content-gutter), calc((100% - var(--sphinx-preview-toc-reserve, 0px) - var(--sphinx-preview-column-width)) / 2 + var(--sphinx-preview-content-gutter)), calc(var(--sphinx-preview-toolbar-width, 0px) - var(--sphinx-preview-toc-reserve, 0px)));
  border: 0;
  border-bottom: 1px solid var(--sphinx-preview-border);
  border-radius: 0;
  background: var(--studio-editor-background, Canvas);
  color: var(--studio-editor-foreground, CanvasText);
  font-family: var(--sphinx-preview-font);
  font-size: calc(var(--sphinx-preview-zoomed-font-size) + 2px);
  font-weight: 700;
  line-height: var(--sphinx-preview-line-height);
  white-space: pre;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}

/* A soft shadow under the band while content scrolls under it. A box-shadow takes no layout space
   (no shift of the content or the reading offset) and the band is below the toolbar (z-index). It
   appears and disappears at once, so there is no motion to reduce. */
[data-sphinx-preview-sticky-headings][data-scrolled-under] {
  box-shadow: 0 6px 8px -5px var(--sphinx-preview-band-shadow, rgba(0, 0, 0, 0.28));
}

/* The runtime owns scroll anchoring; browser scroll anchoring would fight it. */
html,
body {
  overflow-anchor: none;
}

[data-sphinx-preview-sticky-headings][hidden] {
  display: none;
}

/* A plain click on a link edits its block too (CR 217): the link shows the text cursor of the block.
   The page marks only those links (linkEditing.ts); every other link keeps its pointer. */
html[data-sphinx-preview-edit-mode="on"] [data-sphinx-source-file][data-sphinx-source-file],
html[data-sphinx-preview-edit-mode="on"] a[data-sphinx-preview-link-edits="true"] {
  cursor: text;
}

/* Edit mode: the stretched overlay of a linked card no longer catches the pointer, so the part of
   the card under it (title, header, body, footer) decides what opens (CR 217). */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .myst-grid-card-link::after {
  pointer-events: none;
}

[data-sphinx-preview-editing="true"] {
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

html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-block-selected="true"] {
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

.sphinx-preview-insert-point {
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

/* The block actions follow what moved last: while the keyboard selection owns them, the hovered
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

/* The delete button: the down arrow ends at 2.6em (1.2em + its 1.4em width). */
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

[data-okf-blank-runs] {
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

.sphinx-preview-insert-point--start {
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

.sphinx-preview-block-editor {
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

[data-sphinx-preview-table-cell-selected="true"] {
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

/* CR 168: positioned (no offset, so still in the flow) with a z-index above the row and column handle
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

/* CR 034: while its table scrolls, the runtime translates the bar down to just under the sticky band
   or the preview controls (never past the table's bottom); nothing is laid out again, so the text
   stays where it is. The menu is not translated otherwise. */
.sphinx-preview-table-menu[data-sphinx-table-menu-stuck="true"] {
  position: relative;
  z-index: 3;
  transform: translateY(var(--sphinx-preview-table-menu-shift, 0px));
}

.sphinx-preview-table-menu button {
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
   between two buttons of the same group (Col + and Col \u2212). */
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

/* Row handles of a pipe table or a list-table (the column handles follow below): the mark of the list editor sits just left of the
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
/* The handles of list items: the mark of the list editor just left of the list, or of the outermost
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

/* Type picker (the caret on an alert or admonition type): a badge before each type. */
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

/* Table cell bar: the inline buttons of the palette join the row and column buttons. */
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

/* The / command menu: a floating list at the caret, above the toolbar (1100) and the palette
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

.sphinx-preview-table-menu > .sphinx-preview-link-panel {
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

/* The Edit figure button floats over the hovered figure in edit mode (placed by the page script). */
.sphinx-preview-figure-edit-button {
  position: fixed;
  z-index: 20;
  padding: 2px 8px;
  border: 1px solid var(--studio-button-border, var(--sphinx-preview-border));
  border-radius: 4px;
  background: var(--studio-button-background, Highlight);
  color: var(--studio-button-foreground, HighlightText);
  font: 0.8em var(--studio-font-family, system-ui, sans-serif);
  cursor: pointer;
}

.sphinx-preview-figure-edit-button[hidden] {
  display: none;
}

html:not([data-sphinx-preview-edit-mode="on"]) .sphinx-preview-figure-edit-button {
  display: none;
}

.sphinx-preview-frontmatter-menu {
  position: static;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  width: auto;
  max-width: 100%;
  margin: 4px 0 0;
  padding: 3px;
  overflow: visible;
  border: 1px solid var(--studio-widget-border, var(--sphinx-preview-border));
  border-radius: 18px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-icon-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.2);
}

.sphinx-preview-frontmatter-menu button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: auto;
  height: 30px;
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.sphinx-preview-frontmatter-menu button:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

.sphinx-preview-frontmatter-menu button:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -2px;
}

.sphinx-preview-frontmatter-menu button > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
}

.sphinx-preview-frontmatter-menu button:disabled {
  cursor: default;
  opacity: 0.55;
}

.sphinx-preview-frontmatter-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: 4px;
  padding-inline-start: 4px;
  border-inline-start: 1px solid var(--sphinx-preview-border);
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}

.sphinx-preview-frontmatter-menu button > .sphinx-preview-frontmatter-menu-label {
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}

.sphinx-preview-frontmatter-picker[hidden] {
  display: none;
}

.sphinx-preview-frontmatter-picker select,
.sphinx-preview-frontmatter-picker input {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  height: 30px;
  padding: 2px 6px;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 3px;
  background: var(--studio-input-background, var(--studio-editor-background, Canvas));
  color: var(--studio-input-foreground, var(--studio-editor-foreground, CanvasText));
  font: inherit;
}

[data-okf-frontmatter-editor] > select[data-okf-empty-select="true"] {
  color: var(--studio-descriptionForeground, GrayText);
}

html[data-sphinx-preview-edit-mode="on"] [data-okf-edit-cell] {
  cursor: pointer;
}

html[data-sphinx-preview-edit-mode="on"] [data-okf-edit-cell]:hover {
  background: var(--studio-list-hoverBackground, rgba(128, 128, 128, 0.12));
}

html[data-sphinx-preview-edit-mode="on"] [data-okf-edit-cell]:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -2px;
}

html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-table-cell-selected="true"] {
  outline: 2px solid var(--studio-focusBorder, Highlight);
  outline-offset: -2px;
}

[data-okf-frontmatter-editor] {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--studio-editor-foreground, CanvasText);
}

[data-okf-editing="true"] {
  vertical-align: top;
}

[data-okf-key-editing="true"] {
  min-width: 0;
}

[data-okf-key-editing="true"] > .okf-name-cell,
[data-okf-editing="true"] > [data-okf-value-display] {
  display: none !important;
}

[data-okf-frontmatter-editor] > input[list],
[data-okf-frontmatter-editor] > input:not([type="checkbox"]),
[data-okf-frontmatter-editor] > select,
[data-okf-frontmatter-editor] > textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  padding: 2px 4px;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  color: var(--studio-editor-foreground, CanvasText);
  font: inherit;
}

[data-okf-frontmatter-editor] > input[type="checkbox"] {
  margin: 0;
}

.okf-value-checkbox {
  margin: 0;
  vertical-align: middle;
  accent-color: var(--studio-checkbox-background, var(--studio-focusBorder, currentColor));
}

.okf-boolean-value {
  margin-left: 0.35em;
  vertical-align: middle;
}

.okf-value-checkbox[aria-disabled="true"] {
  pointer-events: none;
}

.okf-list-editor {
  display: block;
  padding: 0.2em 0;
  font: inherit;
  line-height: inherit;
}

.okf-list-editor-items {
  display: grid;
  gap: 0.2em;
}

.okf-list-editor-item {
  position: relative;
  display: grid;
  grid-template-columns: 1.5em minmax(0, 1fr) 1.5em;
  align-items: center;
  gap: 0.4em;
  min-height: 1.8em;
  padding-inline: 0.2em;
}

.okf-list-editor-item[data-okf-list-dragging="true"] {
  opacity: 0.45;
}

.okf-list-editor-item[data-okf-list-drop]::after {
  position: absolute;
  inset-inline: 0;
  height: 2px;
  background: var(--studio-focusBorder, Highlight);
  pointer-events: none;
  content: "";
}

.okf-list-editor-item[data-okf-list-drop="before"]::after {
  top: -0.1em;
}

.okf-list-editor-item[data-okf-list-drop="after"]::after {
  bottom: -0.1em;
}

.okf-list-editor-handle,
.okf-list-editor-remove,
.okf-list-editor-add {
  box-sizing: border-box;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--studio-descriptionForeground, GrayText);
  font: inherit;
}

.okf-list-editor-null,
.okf-frontmatter-null {
  display: block;
  padding: 0.1em 0.25em;
  border: 0;
  background: transparent;
  color: var(--studio-textLink-foreground, var(--studio-descriptionForeground, GrayText));
  cursor: pointer;
  font: inherit;
  font-size: 0.88em;
  text-align: left;
  text-decoration: underline;
}

.okf-list-editor-null {
  margin: 0.1em 0 0 1.45em;
}

.okf-frontmatter-null {
  margin: 0.15em 0 0 0.25em;
}

.okf-list-editor-handle,
.okf-list-editor-remove {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: 1.5em;
  height: 1.5em;
  padding: 0;
  cursor: grab;
}

.okf-list-editor-handle::before {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 5px 0 currentColor, 0 5px currentColor, 5px 5px currentColor,
    0 10px currentColor, 5px 10px currentColor;
  content: "";
}

.okf-list-editor-handle:active {
  cursor: grabbing;
}

.okf-list-editor-remove {
  cursor: pointer;
}

.okf-list-editor-remove::before,
.okf-list-editor-remove::after {
  position: absolute;
  width: 0.8em;
  height: 1px;
  background: currentColor;
  content: "";
}

.okf-list-editor-remove::before {
  transform: rotate(45deg);
}

.okf-list-editor-remove::after {
  transform: rotate(-45deg);
}

.okf-list-editor-handle:hover,
.okf-list-editor-remove:hover,
.okf-list-editor-add:hover,
.okf-list-editor-null:hover,
.okf-frontmatter-null:hover {
  color: var(--studio-foreground, currentColor);
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.12));
}

.okf-list-editor-handle:focus-visible,
.okf-list-editor-remove:focus-visible,
.okf-list-editor-add:focus-visible,
.okf-list-editor-null:focus-visible,
.okf-frontmatter-null:focus-visible,
.okf-list-editor-input:focus-visible {
  outline: 1px solid var(--studio-focusBorder, Highlight);
  outline-offset: -1px;
}

.okf-list-editor-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 1.8em;
  padding: 0.15em 0.35em;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 2px;
  outline: none;
  background: var(--studio-editor-background, Canvas);
  color: var(--studio-editor-foreground, CanvasText);
  font: inherit;
  line-height: inherit;
}

.okf-list-editor-input:focus {
  border-color: var(--studio-focusBorder, Highlight);
}

.okf-list-editor-add {
  margin: 0.25em 0 0 1.45em;
  padding: 0.1em 0.25em;
  color: var(--studio-textLink-foreground, var(--studio-descriptionForeground, GrayText));
  cursor: pointer;
  font-size: 0.88em;
  text-align: left;
}

.okf-list-editor [disabled] {
  cursor: default;
  opacity: 0.65;
}

[data-okf-frontmatter-key-status]:empty {
  display: none;
}

[data-okf-frontmatter-editor] > textarea {
  min-height: 1.6em;
  max-height: none;
  resize: none;
  font-family: var(--studio-editor-font-family, monospace);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: hidden;
}

[data-okf-frontmatter-editor] > textarea:not([data-okf-text-value]) {
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: var(--studio-editor-font-size, 0.95em);
  tab-size: 4;
}

[data-okf-frontmatter-editor] > textarea[data-okf-text-value] {
  font-family: inherit;
}

.sphinx-preview-frontmatter-editor [role="status"] {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.sphinx-preview-frontmatter-editor [role="status"][data-visible="true"] {
  position: static;
  width: auto;
  height: auto;
  margin: 4px 0 0;
  overflow: visible;
  clip-path: none;
  white-space: normal;
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.9em;
}

.sphinx-preview-frontmatter-editor [role="status"][data-visible="true"][data-state="error"] {
  display: flex;
  align-items: flex-start;
  gap: 0.4em;
  margin: 3px 0 0;
  padding: 3px 6px;
  border: 1px solid var(--studio-inputValidation-errorBorder, rgba(190, 45, 45, 0.55));
  border-radius: 3px;
  background: var(--studio-inputValidation-errorBackground, rgba(235, 80, 80, 0.12));
  color: var(--studio-inputValidation-errorForeground, var(--studio-errorForeground, #a12626));
  font-size: 0.78em;
  line-height: 1.3;
}

.sphinx-preview-frontmatter-editor [role="status"][data-visible="true"][data-state="error"]::before {
  content: "!";
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 1.25em;
  height: 1.25em;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 0.85em;
  font-weight: 700;
  line-height: 1;
}

.sphinx-preview-frontmatter-editor [role="status"][data-visible="true"][data-state="warning"] {
  color: var(--studio-editorWarning-foreground, #bf8803);
  font-size: 0.78em;
  line-height: 1.3;
}

[data-sphinx-preview-theme-toggle] svg {
  display: none;
}

[data-sphinx-preview-theme-toggle][data-theme-mode="current"] [data-theme-icon="current"],
[data-sphinx-preview-theme-toggle][data-theme-mode="dark"] [data-theme-icon="dark"],
[data-sphinx-preview-theme-toggle][data-theme-mode="white"] [data-theme-icon="white"],
[data-sphinx-preview-theme-toggle][data-theme-mode="cream"] [data-theme-icon="cream"] {
  display: block;
}

[data-sphinx-preview-toolbar-collapse] svg {
  display: none;
}

[data-sphinx-preview-toolbar-collapse][aria-expanded="true"] [data-collapse-icon="hide"],
[data-sphinx-preview-toolbar-collapse][aria-expanded="false"] [data-collapse-icon="show"] {
  display: block;
}

[data-sphinx-preview-width-toggle] svg {
  display: none;
}

[data-sphinx-preview-width-toggle][data-width-mode="margin"] [data-width-icon="margin"],
[data-sphinx-preview-width-toggle][data-width-mode="auto"] [data-width-icon="auto"],
[data-sphinx-preview-width-toggle][data-width-mode="full"] [data-width-icon="full"] {
  display: block;
}

/* TOC column (runtime-created nav, filled by the page script). Off by default; when open and the
   pane is at least 760px wide it takes 240px plus a 16px gap from the right of the pane, so the
   content and the sticky band narrow by 256px. Narrower panes show a rail instead (below). */
nav[data-sphinx-preview-toc] {
  display: none;
}

[data-sphinx-preview-toc-rail] {
  display: none;
}

/* Narrow pane, TOC on: a thin rail on the right with one tick per heading. Hover or focus on the
   rail opens the column as an overlay above the text (the page script sets the overlay attribute,
   closes it 300 ms after the pointer and the focus left, or on Escape). The overlay appears at once,
   with no animation, so prefers-reduced-motion needs no special case. */
@media (max-width: 759px) {
  /* The content leaves the 16px of the rail free (the overlay floats above the text and reserves nothing more). */
  html[data-sphinx-preview-toc="open"] {
    --sphinx-preview-toc-reserve: 16px;
  }

  html[data-sphinx-preview-toc="open"] body {
    padding-inline-end: var(--sphinx-preview-toc-reserve);
  }

  html[data-sphinx-preview-toc="open"] [data-sphinx-preview-toc-rail] {
    position: fixed;
    inset-block-start: var(--sphinx-preview-toc-top, 96px);
    inset-block-end: 16px;
    inset-inline-end: 0;
    z-index: 1000;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: flex-end;
    gap: 2px;
    width: 16px;
    overflow: hidden;
    padding: 4px 3px;
    border-radius: 8px 0 0 8px;
    background: color-mix(in srgb, var(--studio-editor-background, Canvas) 85%, transparent);
    cursor: pointer;
  }

  html[data-sphinx-preview-toc="open"] [data-sphinx-preview-toc-rail]:focus-visible {
    outline: 1px solid var(--studio-focusBorder, Highlight);
  }

  [data-sphinx-preview-toc-rail] button[data-sphinx-preview-toc-tick] {
    flex: none;
    box-sizing: border-box;
    width: calc(10px - var(--sphinx-preview-toc-depth, 0) * 2px);
    min-width: 4px;
    height: 3px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: color-mix(in srgb, var(--studio-editor-foreground, CanvasText) 45%, transparent);
    cursor: pointer;
  }

  [data-sphinx-preview-toc-rail] button[data-sphinx-preview-toc-tick]:hover,
  [data-sphinx-preview-toc-rail] button[data-sphinx-preview-toc-tick]:focus-visible {
    background: var(--studio-editor-foreground, CanvasText);
  }

  [data-sphinx-preview-toc-rail] button[data-sphinx-preview-toc-tick][data-sphinx-preview-toc-tick-current] {
    background: var(--studio-focusBorder, Highlight);
    height: 4px;
  }

  html[data-sphinx-preview-toc="open"] nav[data-sphinx-preview-toc][data-sphinx-preview-toc-overlay="open"] {
    position: fixed;
    /* 40px lower than the column top: clear of the open tooltip of the TOC button. */
    inset-block-start: calc(var(--sphinx-preview-toc-top, 96px) + 40px);
    inset-block-end: 16px;
    inset-inline-end: 16px;
    z-index: 1001;
    box-sizing: border-box;
    display: block;
    width: min(240px, calc(100% - 32px));
    overflow-y: auto;
    padding: 8px 6px;
    border: 1px solid var(--sphinx-preview-border);
    border-radius: 8px;
    background: var(--studio-editor-background, Canvas);
    color: var(--studio-editor-foreground, CanvasText);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
    font-family: var(--sphinx-preview-font);
    font-size: 13px;
    line-height: 1.35;
  }
}

@media (min-width: 760px) {
  html[data-sphinx-preview-toc="open"] {
    --sphinx-preview-toc-reserve: 256px;
  }

  html[data-sphinx-preview-toc="open"] body {
    padding-inline-end: var(--sphinx-preview-toc-reserve);
  }

  html[data-sphinx-preview-toc="open"] nav[data-sphinx-preview-toc] {
    position: fixed;
    inset-block-start: var(--sphinx-preview-toc-top, 96px);
    inset-block-end: 16px;
    inset-inline-end: 16px;
    z-index: 1000;
    box-sizing: border-box;
    display: block;
    width: 240px;
    overflow-y: auto;
    padding: 8px 6px;
    border: 1px solid var(--sphinx-preview-border);
    border-radius: 8px;
    background: var(--studio-editor-background, Canvas);
    color: var(--studio-editor-foreground, CanvasText);
    font-family: var(--sphinx-preview-font);
    font-size: 13px;
    line-height: 1.35;
  }
}

nav[data-sphinx-preview-toc] ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

nav[data-sphinx-preview-toc] li {
  display: flex;
  align-items: flex-start;
  margin: 0;
  padding-inline-start: calc(var(--sphinx-preview-toc-depth, 0) * 12px);
}

nav[data-sphinx-preview-toc] li[hidden] {
  display: none;
}

/* Entries without sub-entries line up with the ones that have a twisty. */
nav[data-sphinx-preview-toc] li:not([data-sphinx-preview-toc-parent]) {
  padding-inline-start: calc(var(--sphinx-preview-toc-depth, 0) * 12px + 20px);
}

nav[data-sphinx-preview-toc] li button[data-sphinx-preview-toc-twisty] {
  flex: none;
  width: 20px;
  padding: 3px 0;
  text-align: center;
  opacity: 0.75;
}

nav[data-sphinx-preview-toc] li button[data-sphinx-preview-toc-twisty]::before {
  content: "\\25BE";
}

nav[data-sphinx-preview-toc] li button[data-sphinx-preview-toc-twisty][aria-expanded="false"]::before {
  content: "\\25B8";
}

/* The section at the reading line: a tint of the text colour plus a bar, readable in the light,
   dark and cream themes alike. */
nav[data-sphinx-preview-toc] li[data-sphinx-preview-toc-current] > button:not([data-sphinx-preview-toc-twisty]) {
  background: color-mix(in srgb, currentColor 14%, transparent);
  border-radius: 0;
  box-shadow: inset 3px 0 0 var(--studio-focusBorder, Highlight);
  font-weight: 600;
}

nav[data-sphinx-preview-toc] li button {
  display: block;
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 3px 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;
}

nav[data-sphinx-preview-toc] li button:hover,
nav[data-sphinx-preview-toc] li button:focus-visible {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.18));
}

nav[data-sphinx-preview-toc] [data-sphinx-preview-toc-empty] {
  margin: 0;
  padding: 3px 6px;
  opacity: 0.7;
}

/* Full width: no column limit. A large pixel width keeps the sticky band padding math valid. The side
   margin is the 16 px gutter a table keeps when it breaks out in Auto, so both modes line up. */
html[data-sphinx-preview-width="full"] {
  --sphinx-preview-column-width: 100000px;
  --sphinx-preview-content-gutter: 16px;
}

/* Auto: a table, figure, image or code block wider than the column breaks out, centred on the
   available area (pane minus the TOC column and gutters), never wider than it. The runtime sets the extra width and the centring shift; an element under
   edit keeps the column width. */
html[data-sphinx-preview-width="auto"] #sphinx-myst-preview-content > [data-sphinx-preview-wide]:not([data-sphinx-preview-editing="true"]) {
  box-sizing: border-box;
  width: calc(100% + var(--sphinx-preview-breakout, 0px));
  max-width: none;
  margin-inline-start: calc(var(--sphinx-preview-breakout, 0px) / -2 + var(--sphinx-preview-breakout-shift, 0px));
  margin-inline-end: 0;
}

/* The runtime lifts the column cap for a moment to read the natural width of a wide table; it also
   lifts the row-handle cap (edit mode), else the measure would depend on its own result. */
html[data-sphinx-preview-width="auto"] #sphinx-myst-preview-content :where(table, .table-wrapper)[data-sphinx-preview-measuring] {
  max-width: none !important;
}

/* Auto: a cell of a token column (inline code, a number, a date, at most three words) never wraps
   and is as wide as its widest cell, without the 5em floor of the other columns. */
html[data-sphinx-preview-width="auto"] #sphinx-myst-preview-content :where(th, td)[data-sphinx-preview-token] {
  min-width: 0;
  white-space: nowrap;
}

/* Tables and figures narrower than the column are centred in every width mode, at their own
   width. The caption is a centred paragraph inside the figure; code blocks stay left. */
#sphinx-myst-preview-content > table,
#sphinx-myst-preview-content > .table-wrapper {
  margin-inline: auto;
}

#sphinx-myst-preview-content > p[data-sphinx-preview-figure] {
  text-align: center;
}

html, body {
  font-family: var(--sphinx-preview-font);
  font-size: var(--sphinx-preview-zoomed-font-size);
  line-height: var(--sphinx-preview-line-height);
}

/* Shibuya centres content in a narrow column; the preview pane is already narrow. */
body :where(.sy-page, .sy-container, .sy-main, .sy-body, article) {
  display: block;
  max-width: none;
  width: auto;
  min-height: 0;
  margin: 0;
  padding-inline: 0;
  grid-template-columns: none;
}

#sphinx-myst-preview-content {
  /* Contains the first element's top margin, so the column itself never moves. */
  display: flow-root;
  box-sizing: border-box;
  width: 100%;
  max-width: var(--sphinx-preview-column-width, 960px);
  margin-inline: auto;
  padding: 0 var(--sphinx-preview-content-gutter) min(80vh, max(24px, calc(100vh - var(--sphinx-preview-reading-offset, 0px) - 40px)));
}

/* The content root takes the focus (tabindex -1) when the margin is clicked or the window comes back;
   the page as a whole never shows a focus ring, the selected block does. */
#sphinx-myst-preview-content:focus,
#sphinx-myst-preview-content:focus-visible {
  outline: none;
}

/* Long words and bare URLs wrap instead of widening the page; code blocks keep their own scroll. */
#sphinx-myst-preview-content :is(p, li, dd, dt, td, th, blockquote, h1, h2, h3, h4, h5, h6, figcaption, summary, a) {
  overflow-wrap: anywhere;
}

.sphinx-preview-table-menu button,
.sphinx-preview-frontmatter-menu button {
  flex-shrink: 0;
}

.sphinx-preview-frontmatter-menu button[data-tooltip]::after {
  content: none;
}

.sphinx-preview-table-menu,
.sphinx-preview-frontmatter-menu {
  box-sizing: border-box;
  white-space: nowrap;
}

#sphinx-myst-preview-content .caption-number::after {
  content: "\\00a0";
}

/* Match the preview-wide font reset's ID specificity so it cannot override
  the OKF table sizing rules. */
#sphinx-myst-preview-content [data-okf-properties] {
  margin: 0 0 1.5em;
  padding: 0;
  border: none;
  background: none;
  font-size: 0.85em;
}

#sphinx-myst-preview-content :where(p, li, dd, dt, td, th, blockquote, figcaption, .caption-text) {
  font-family: var(--sphinx-preview-font);
  font-size: var(--sphinx-preview-zoomed-font-size);
  line-height: var(--sphinx-preview-line-height);
}

#sphinx-myst-preview-content :where(h1, h2, h3, h4, h5, h6) {
  font-family: var(--sphinx-preview-font);
  font-weight: 600;
  line-height: 1.25;
  margin: 1.6em 0 0.6em;
  color: var(--studio-editor-foreground, CanvasText);
}

#sphinx-myst-preview-content h1 {
  font-size: 2em;
  margin-top: 0.6em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--sphinx-preview-border);
}

#sphinx-myst-preview-content h2 {
  font-size: 1.5em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--sphinx-preview-border);
}

#sphinx-myst-preview-content h3 { font-size: 1.25em; }
#sphinx-myst-preview-content h4 { font-size: 1em; }

/* CR 143: folding. The chevron hangs in the left margin of a heading that has a section; it shows
   on hover, on focus and while the section is folded. The blocks of a folded section are
   hidden="until-found" (the browser find still reaches their text and opens the section), so
   their own spacing is dropped: only the heading and the next heading are left. */
#sphinx-myst-preview-content > :is(h1, h2, h3, h4, h5, h6)[data-okf-fold] {
  position: relative;
}

#sphinx-myst-preview-content [data-okf-fold-toggle] {
  position: absolute;
  top: 0.04em;
  left: -1.5em;
  box-sizing: border-box;
  width: 1.2em;
  height: 1.2em;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--studio-descriptionForeground, #717171);
  font-size: 1em;
  line-height: 1;
  opacity: 0;
  cursor: pointer;
  user-select: none;
}

#sphinx-myst-preview-content [data-okf-fold-toggle]::before {
  content: "";
  display: block;
  box-sizing: border-box;
  width: 0.4em;
  height: 0.4em;
  margin: 0 auto 0.15em;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg);
}

#sphinx-myst-preview-content [data-okf-fold="closed"] > [data-okf-fold-toggle]::before {
  margin: 0 auto 0 0.3em;
  transform: rotate(-45deg);
}

#sphinx-myst-preview-content :is(h1, h2, h3, h4, h5, h6):hover > [data-okf-fold-toggle],
#sphinx-myst-preview-content :is(h1, h2, h3, h4, h5, h6):focus-within > [data-okf-fold-toggle],
#sphinx-myst-preview-content [data-okf-fold="closed"] > [data-okf-fold-toggle] {
  opacity: 1;
}

#sphinx-myst-preview-content [data-okf-fold-toggle]:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.2));
  color: var(--studio-editor-foreground, CanvasText);
}

/* A heading that carries an anchor icon in the margin: the chevron sits left of it. */
#sphinx-myst-preview-content :is(h1, h2, h3, h4, h5, h6):has(.okf-anchor) > [data-okf-fold-toggle] {
  left: -2.9em;
}

#sphinx-myst-preview-content > [data-okf-folded] {
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  height: 0 !important;
  min-height: 0 !important;
}

/*
 * The first-element gap: whatever opens the page starts 40px below the top. This is a margin on
 * the first child, not padding on the column, so the column's own top never moves. It follows
 * every rule above that sets a top margin (headings, the properties table, blocks).
 */
#sphinx-myst-preview-content > :first-child {
  margin-top: 40px;
}

/*
 * The hidden markers of a review thread are not the first element: the block after them is. The page
 * marks it (firstBlockMark.ts), as a rule on its place would restyle every block at each insertion.
 */
#sphinx-myst-preview-content > [data-okf-first-block] {
  margin-top: 40px;
}

#sphinx-myst-preview-content p,
#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor {
  margin: 0 0 1em;
}

#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor-host {
  margin: 0 0 1em;
}

/* The host carries the spacing (and the first-element clearance) of the frame it wraps. */
#sphinx-myst-preview-content .sphinx-preview-block-editor-host > .sphinx-preview-block-editor {
  margin: 0;
}

/* The frame reserves the distance the sticky palette rides down (a block near the top of the page):
   its top margin collapses with the bar's 3px, so the first lines start below the bar. */
#sphinx-myst-preview-content .sphinx-preview-block-editor-host > .sphinx-preview-block-editor {
  margin-top: var(--sphinx-preview-palette-reserve, 0px);
}

/*
 * Every first element starts 40px below the top. Only an interactive first element that sits under
 * the floating toolbar moves: an open first-block editor gives up the width the toolbar covers
 * (--sphinx-preview-first-inset, its inline-end margin) and keeps the 40px; the Start writing
 * button, a leading properties table, and a first-block editor in a pane too narrow to be narrowed
 * add the runtime's clearance, which is 0 whenever nothing overlaps.
 */
#sphinx-myst-preview-content > [data-okf-properties]:first-child,
#sphinx-myst-preview-content .sphinx-preview-block-editor--first,
#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor--first,
#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor-host.sphinx-preview-block-editor--first,
#sphinx-myst-preview-content .sphinx-preview-insert-point--first {
  margin-top: calc(40px + var(--sphinx-preview-first-clearance, 0px));
}

#sphinx-myst-preview-content > [data-okf-properties]:first-child,
#sphinx-myst-preview-content .sphinx-preview-block-editor--first,
#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor--first,
#sphinx-myst-preview-content p[data-sphinx-preview-editing="true"] + .sphinx-preview-block-editor-host.sphinx-preview-block-editor--first {
  margin-inline-end: var(--sphinx-preview-first-inset, 0px);
}

/*
 * An invisible float at the start of the column, the size of the part of the toolbar inside it at the
 * top of the document (published by the runtime, 0 when the toolbar sits beside the column, when an
 * interactive first element has its own remedy, or when the first block is a box). A pseudo-element:
 * :first-child rules and the 40px gap still apply to the first block, and it never takes a click.
 * Physical right, like the toolbar and the runtime's measure.
 */
#sphinx-myst-preview-content::before {
  content: "";
  float: right;
  width: var(--sphinx-preview-toolbar-float-width, 0px);
  height: var(--sphinx-preview-toolbar-float-height, 0px);
  pointer-events: none;
}

/*
 * Only running text wraps around it. Every other top-level block (a table, figure, code block,
 * admonition, aside, blockquote, details, grid, tab set, diagram, math block, block editor frame or
 * its host, an image-only paragraph, a rule) would be narrowed or shifted as a whole beside the
 * float, so it starts below the toolbar's reach. The list names what stays, not what moves, so a new
 * kind of box is covered: paragraphs, headings, lists, definition lists, and the blocks that are no
 * box (edit-mode insert points, label anchor rows, comment chips, hidden and folded blocks); clearing
 * an empty one would push the text after it down too.
 */
main#sphinx-myst-preview-content:not([data-okf-aligned-float]) > :not(p:not([data-sphinx-preview-figure]), h1, h2, h3, h4, h5, h6, ul, ol, dl, [hidden], [data-okf-folded], .sphinx-preview-insert-point, .okf-anchor-row, div.okf-comment) {
  clear: right;
}

/*
 * A document with an image, figure or table aligned left or right (anywhere) keeps the layout it had
 * before: no float, and no box clears (a box would clear the aligned float too, wherever it is, and a
 * per-block "comes after an aligned float" test costs too much in a long document). The content root
 * carries an attribute while there is one (core/preview/alignedFloat.ts): a :has() on the root would
 * restyle the whole document at every change inside it.
 */
main#sphinx-myst-preview-content[data-okf-aligned-float]::before {
  display: none;
}

#sphinx-myst-preview-content :where(ul, ol) {
  padding-inline-start: 2em;
}

/* The indent of a list is on its own starting side. An item of the other direction (an Arabic item
   in an English list) has its bullet on the other side, so it gets the indent there too. The lists of
   the properties table draw their own dash inside the item. */
#sphinx-myst-preview-content :is(ul, ol):not(.okf-list-preview):dir(ltr) > li:dir(rtl),
#sphinx-myst-preview-content :is(ul, ol):not(.okf-list-preview):dir(rtl) > li:dir(ltr) {
  margin-inline-start: 2em;
}

/* A block that stays left-to-right in a right-to-left item (code, a table) stays on the left too. An
   aligned figure or picture keeps its own margins: the gap between a float and the text beside it. */
#sphinx-myst-preview-content li:dir(rtl) > [dir="ltr"]:where(:not(:is(img, figure):is(.align-left, .align-right))) {
  margin-right: auto;
}

#sphinx-myst-preview-content li:dir(rtl) > img[dir="ltr"] {
  display: block;
}

/* Code and formulas read left to right in right-to-left text too, else their punctuation moves. */
#sphinx-myst-preview-content :is(pre, code, .math, .math-inline, .math-display):dir(rtl) {
  direction: ltr;
  unicode-bidi: isolate;
}

#sphinx-myst-preview-content li {
  margin: 0.2em 0;
}

/* List items wrap their content in paragraphs, whose body margin would double-space them. */
#sphinx-myst-preview-content li > p {
  margin-bottom: 0.3em;
}

#sphinx-myst-preview-content li > p:last-child {
  margin-bottom: 0;
}

/* Checkbox markers ([ ] / [x]) render as real checkboxes that toggle the source. */
#sphinx-myst-preview-content input.myst-checkbox {
  width: 1em;
  height: 1em;
  margin: 0;
  margin-inline-end: 0.35em;
  vertical-align: -0.125em;
  accent-color: var(--studio-focusBorder, #007fd4);
  cursor: pointer;
}

#sphinx-myst-preview-content input.myst-checkbox:disabled {
  cursor: default;
}

#sphinx-myst-preview-content input.myst-checkbox[aria-busy="true"] {
  cursor: progress;
}

#sphinx-myst-preview-content input.myst-checkbox:focus-visible {
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 2px;
}

/* Radio choice markers (( ) / (x)) render as round controls drawn like the checkboxes: the ring
   is the text colour at half strength (readable on every theme, where the input border token is
   too faint on Cream), the selected ring and dot the focus accent the checkboxes use. */
#sphinx-myst-preview-content .myst-radio {
  display: inline-block;
  box-sizing: border-box;
  width: 1em;
  height: 1em;
  margin: 0;
  margin-inline-end: 0.35em;
  vertical-align: -0.125em;
  border: 1px solid color-mix(in srgb, currentColor 55%, transparent);
  border-radius: 50%;
  background: var(--studio-input-background, var(--studio-editor-background, Canvas));
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-radio[aria-checked="true"] {
  border-color: var(--studio-focusBorder, #007fd4);
  background: radial-gradient(circle, var(--studio-focusBorder, #007fd4) 0 38%, transparent 42%),
    var(--studio-input-background, var(--studio-editor-background, Canvas));
}

#sphinx-myst-preview-content .myst-radio[aria-disabled="true"] {
  cursor: default;
  opacity: 0.6;
}

#sphinx-myst-preview-content .myst-radio[aria-busy="true"] {
  cursor: progress;
}

#sphinx-myst-preview-content .myst-radio:focus-visible {
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 2px;
}

/* The reason of a refused toggle, shown next to its box for a few seconds. */
#sphinx-myst-preview-content .myst-checkbox-refusal {
  margin-inline-end: 0.5em;
  padding: 1px 6px;
  border: 1px solid var(--studio-editorWarning-foreground, var(--studio-charts-yellow, #b89500));
  border-radius: 3px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground, CanvasText));
  font-size: 0.85em;
}

/* A link to a missing or blocked target keeps its look; this small icon follows it. */
#sphinx-myst-preview-content .sphinx-preview-link-warning {
  margin-inline-start: 0.25em;
  color: var(--studio-editorWarning-foreground, var(--studio-charts-yellow, #b89500));
  font-size: 0.85em;
  cursor: help;
  user-select: none;
}

#sphinx-myst-preview-content .sphinx-preview-link-warning::before {
  content: "\\26A0";
}

/* Task list items show the checkbox in the bullet gutter, as GitHub does. */
#sphinx-myst-preview-content li.task-list-item {
  list-style: none;
}

#sphinx-myst-preview-content li.task-list-item > p:first-child > input.myst-checkbox:first-child {
  margin-inline-start: -1.4em;
}

/* Bulleted radio choice items show the radio in the bullet gutter too (after the empty group
   element of a group that is only a part of its list). Ordered items keep their numbers, which a
   plan may cite ("option 2"), and show the radio after the number. */
#sphinx-myst-preview-content ul > li.myst-radio-item {
  list-style: none;
}

#sphinx-myst-preview-content ul > li.myst-radio-item > p:first-child > .myst-radio:first-child,
#sphinx-myst-preview-content ul > li.myst-radio-item > p:first-child > .myst-radio-group:first-child + .myst-radio {
  margin-inline-start: -1.4em;
}

/* Comment and TODO chips: gray for an HTML comment, green for TODO. The chip never changes the line
   height; the comment text lives in a hidden body that expansion reveals. */
#sphinx-myst-preview-content .okf-chip {
  display: inline-block;
  box-sizing: border-box;
  margin: 0 0.15em;
  padding: 0 0.5em;
  border: 1px solid var(--studio-widget-border, rgba(128, 128, 128, 0.4));
  border-radius: 0.75em;
  background: var(--studio-editorWidget-background, rgba(128, 128, 128, 0.12));
  color: var(--studio-descriptionForeground, #717171);
  font-family: var(--studio-editor-font-family, monospace);
  font-size: 0.78em;
  font-weight: 600;
  line-height: 1.4;
  vertical-align: baseline;
  white-space: nowrap;
  cursor: pointer;
}

#sphinx-myst-preview-content .okf-chip--todo {
  border-color: var(--studio-charts-green, #16825d);
  background: color-mix(in srgb, var(--studio-charts-green, #16825d) 16%, transparent);
  color: var(--studio-charts-green, #16825d);
}

/* Inline thread: a green chip led by a speech bubble; the bubble is a mask, so it takes the chip
   color in every theme. */
#sphinx-myst-preview-content .okf-chip--thread {
  border-color: var(--studio-charts-green, #16825d);
  background: color-mix(in srgb, var(--studio-charts-green, #16825d) 16%, transparent);
  color: var(--studio-charts-green, #16825d);
}

#sphinx-myst-preview-content .okf-chip--thread::before {
  content: "";
  display: inline-block;
  width: 1em;
  height: 1em;
  margin-inline-end: 0.35em;
  vertical-align: -0.15em;
  background-color: currentColor;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linejoin='round'%3E%3Cpath d='M4 4h16v12H10l-5 4v-4H4z'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linejoin='round'%3E%3Cpath d='M4 4h16v12H10l-5 4v-4H4z'/%3E%3C/svg%3E") center / contain no-repeat;
}

#sphinx-myst-preview-content .okf-chip:focus-visible {
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 1px;
}

#sphinx-myst-preview-content div.okf-comment {
  margin: 0.4em 0;
  line-height: 1.4;
}

#sphinx-myst-preview-content .okf-comment-body[hidden] {
  display: none;
}

/* An opened comment reads like an admonition: accent bar, tinted panel and a title (Comment or
   TODO) taken from the comment kind. The text is a plain text node, so line breaks are kept. */
#sphinx-myst-preview-content .okf-comment > .okf-comment-body:not([hidden]) {
  --sphinx-preview-accent: var(--studio-descriptionForeground, #717171);
  display: block;
  margin: 0.4em 0;
  padding: 0.6em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-inline-start: 4px solid var(--sphinx-preview-accent);
  border-radius: 0;
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  background: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
  color: var(--studio-editor-foreground, CanvasText);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="todo"] > .okf-comment-body:not([hidden]) {
  --sphinx-preview-accent: var(--studio-charts-green, #16825d);
}

#sphinx-myst-preview-content .okf-comment > .okf-comment-body:not([hidden])::before {
  content: "Comment";
  display: block;
  margin-bottom: 0.3em;
  color: var(--sphinx-preview-accent);
  font-weight: 600;
  white-space: normal;
}

#sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="todo"] > .okf-comment-body:not([hidden])::before {
  content: "TODO";
}

/* Edit mode titles an opened comment with the literal tag that produced it, in code font
   (<!-- --> or <!-- TODO -->); read mode keeps the words Comment and TODO. */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .okf-comment > .okf-comment-body[data-okf-tag]:not([hidden])::before {
  content: attr(data-okf-tag);
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.9em;
}

/* An open thread: one entry per message, then the reply box and Delete. The message text is a text
   node, so its line breaks are kept; the body itself wraps normally. */
#sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="thread"] > .okf-comment-body:not([hidden]) {
  --sphinx-preview-accent: var(--studio-charts-green, #16825d);
  white-space: normal;
}

#sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="thread"] > .okf-comment-body:not([hidden])::before {
  content: "Thread";
}

#sphinx-myst-preview-content .okf-thread-message + .okf-thread-message {
  margin-top: 0.6em;
  padding-top: 0.5em;
  border-top: 1px solid var(--sphinx-preview-border);
}

#sphinx-myst-preview-content .okf-thread-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2em 0.8em;
  align-items: baseline;
}

#sphinx-myst-preview-content .okf-thread-author {
  font-weight: 600;
}

#sphinx-myst-preview-content .okf-thread-date {
  color: var(--studio-descriptionForeground, #717171);
  font-size: 0.85em;
}

#sphinx-myst-preview-content .okf-thread-text {
  margin-top: 0.2em;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .okf-thread-actions {
  margin-top: 0.8em;
  padding-top: 0.6em;
  border-top: 1px solid var(--sphinx-preview-border);
}

#sphinx-myst-preview-content .okf-thread-actions textarea {
  box-sizing: border-box;
  display: block;
  width: 100%;
  min-height: 3.6em;
  padding: 0.4em 0.5em;
  border: 1px solid var(--studio-input-border, var(--sphinx-preview-border));
  border-radius: 3px;
  background: var(--studio-input-background, transparent);
  color: var(--studio-input-foreground, inherit);
  font: inherit;
  resize: vertical;
}

#sphinx-myst-preview-content .okf-thread-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  align-items: center;
  margin-top: 0.5em;
}

#sphinx-myst-preview-content .okf-thread-buttons button {
  padding: 0.25em 0.8em;
  border: 1px solid var(--studio-button-border, transparent);
  border-radius: 2px;
  background: var(--studio-button-background, #0e639c);
  color: var(--studio-button-foreground, #fff);
  font: inherit;
  cursor: pointer;
}

#sphinx-myst-preview-content .okf-thread-buttons button[data-okf-thread-delete] {
  background: var(--studio-button-secondaryBackground, rgba(128, 128, 128, 0.2));
  color: var(--studio-button-secondaryForeground, inherit);
}

#sphinx-myst-preview-content .okf-thread-buttons button:disabled {
  opacity: 0.5;
  cursor: default;
}

#sphinx-myst-preview-content .okf-thread-buttons button:focus-visible,
#sphinx-myst-preview-content .okf-thread-actions textarea:focus-visible {
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 1px;
}

#sphinx-myst-preview-content .okf-thread-status {
  color: var(--studio-errorForeground, #f14c4c);
  font-size: 0.9em;
}

/* Incoming-change mark: a green bar for each block changed since the last commit. All bars sit in
   one column at the inline start of the page, whatever the indentation of the block, with square
   ends and the full height of the block. They are drawn in a layer after the content (placed by the
   page script from the block boxes), so no block, neighbour or text edge moves and no ancestor
   clips a bar. */
[data-sphinx-preview-change-layer] {
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  height: 0;
  margin: 0;
  padding: 0;
  pointer-events: none;
  user-select: none;
}

[data-sphinx-preview-change-layer] > span {
  position: absolute;
  inset-inline-start: 8px;
  width: 3px;
  border-radius: 0;
  background: var(--studio-editorGutter-addedBackground, #2ea043);
}

/* Removed-lines marker (CR 463): a red triangle in the same column, between the blocks around the lines
   removed since the last commit, in the removed colour of the side-by-side diff. The span itself is
   transparent (a clip would cut its tooltip), the triangle is its ::before. */
[data-sphinx-preview-change-layer] > span[data-removed] {
  width: 8px;
  background: transparent;
}

[data-sphinx-preview-change-layer] > span[data-removed]::before {
  position: absolute;
  inset: 0;
  background: var(--studio-errorForeground, #f14c4c);
  clip-path: polygon(0 0, 100% 50%, 0 100%);
  content: "";
}

/* Tooltip of a bar or marker (the page's tooltip bubble look, shared rules in pageChromeStyles): shown
   only while the pointer is over the bar itself, just above its top so it never covers the block's
   first line (a removed-lines marker has its own place, below). It goes away with the layer (Diff off) and edit mode never shows it. A click on the bar
   opens the diff card of its block. */
[data-sphinx-preview-change-layer] > span[data-tooltip] {
  cursor: pointer;
  pointer-events: auto;
}

[data-sphinx-preview-change-layer] > span[data-tooltip]::after {
  position: absolute;
  inset-block-end: calc(100% + 4px);
  inset-inline-start: 0;
  z-index: 1300;
  width: max-content;
  padding: 5px 8px;
  border: 1px solid var(--studio-editorHoverWidget-border, var(--studio-widget-border, currentColor));
  border-radius: 4px;
  background: var(--studio-editorHoverWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editorHoverWidget-foreground, var(--studio-editor-foreground, CanvasText));
  content: attr(data-tooltip);
  font-size: 11px;
  font-weight: 400;
  line-height: 1.3;
  white-space: nowrap;
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
}

/* The marker sits in the gap between two blocks: its bubble goes beside it, centred on the gap, so that
   it covers the text of neither the block above nor the block below. */
[data-sphinx-preview-change-layer] > span[data-removed]::after {
  inset-block-start: 50%;
  inset-block-end: auto;
  inset-inline-start: calc(100% + 6px);
  margin-block-start: -13px;
}

[data-sphinx-preview-change-layer] > span[data-tooltip]:hover::after {
  visibility: visible;
  opacity: 1;
  animation: sphinx-preview-tooltip-in var(--sphinx-preview-motion-fast, 120ms) var(--sphinx-preview-motion-ease, ease);
}

html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-change-layer] > span {
  pointer-events: none;
}

html[data-sphinx-preview-edit-mode="on"] [data-sphinx-preview-change-layer] > span::after {
  display: none;
}

/* Side-by-side diff of changed blocks (CR 147). The Side-by-side button turns each block changed since
   the last commit into a card: the block as it was on the left, as it is on the right, the removed and
   added words marked. The page script puts the cards in front of the blocks and hides those; the
   attribute on <html> switches both off at once, and edit mode never shows them. */
html[data-sphinx-preview-sbs="off"] [data-okf-sbs-card]:not([data-okf-sbs-single]),
html[data-sphinx-preview-edit-mode="on"] [data-okf-sbs-card] {
  display: none;
}

/* CR 463: a click on a change bar shows the card of that block only, whatever the Side-by-side button. */
html[data-sphinx-preview-sbs="on"]:not([data-sphinx-preview-edit-mode="on"]) [data-okf-sbs-replaced],
html:not([data-sphinx-preview-edit-mode="on"]) [data-okf-sbs-replaced="single"] {
  display: none;
}

[data-okf-sbs-card] {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  margin-block: 0.6em;
  border: 1px solid var(--studio-panel-border, rgba(128, 128, 128, 0.35));
  border-radius: 4px;
  overflow: hidden;
}

[data-okf-sbs-side] {
  position: relative;
  min-width: 0;
  padding: 1.2em 0.8em 0.4em;
  overflow-x: auto;
}

[data-okf-sbs-side]:empty {
  min-height: 2.6em;
}

[data-okf-sbs-side]::before {
  content: attr(data-okf-sbs-label);
  position: absolute;
  inset-block-start: 0.3em;
  inset-inline-start: 0.8em;
  font-size: 0.65em;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--studio-descriptionForeground, currentColor);
  opacity: 0.8;
}

[data-okf-sbs-side="base"] {
  background: color-mix(in srgb, var(--studio-errorForeground, #f14c4c) 8%, transparent);
  --okf-code-overlay: color-mix(in srgb, var(--studio-errorForeground, #f14c4c) 8%, transparent);
  border-inline-end: 1px solid var(--studio-panel-border, rgba(128, 128, 128, 0.35));
}

[data-okf-sbs-side="current"] {
  background: color-mix(in srgb, var(--studio-editorGutter-addedBackground, #2ea043) 8%, transparent);
  --okf-code-overlay: color-mix(in srgb, var(--studio-editorGutter-addedBackground, #2ea043) 8%, transparent);
}

[data-okf-sbs-side] > :first-child {
  margin-block-start: 0;
}

[data-okf-sbs-side] > :last-child {
  margin-block-end: 0;
}

[data-okf-sbs-word="removed"] {
  background: color-mix(in srgb, var(--studio-errorForeground, #f14c4c) 32%, transparent);
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

[data-okf-sbs-word="added"] {
  background: color-mix(in srgb, var(--studio-editorGutter-addedBackground, #2ea043) 32%, transparent);
  text-decoration: underline;
  text-decoration-thickness: 1px;
}

@media (max-width: 560px) {
  [data-okf-sbs-card] {
    grid-template-columns: minmax(0, 1fr);
  }

  [data-okf-sbs-side="base"] {
    border-inline-end: 0;
    border-block-end: 1px solid var(--studio-panel-border, rgba(128, 128, 128, 0.35));
  }
}

/* A document with no comparison with its last commit: while the mode is on, one line at the top of the
   content says so, in the look of the card labels. Edit mode and the mode off never show it. */
[data-okf-sbs-unavailable] {
  margin-block: 0 0.8em;
  font-size: 0.8em;
  letter-spacing: 0.04em;
  color: var(--studio-descriptionForeground, currentColor);
  opacity: 0.85;
}

html[data-sphinx-preview-sbs="off"] [data-okf-sbs-unavailable],
html[data-sphinx-preview-edit-mode="on"] [data-okf-sbs-unavailable] {
  display: none;
}

/* preview.showIncomingChanges off: the Side-by-side button goes with the Diff button. */
html[data-okf-incoming-changes="false"] [data-sphinx-preview-sbs-toggle] {
  display: none;
}

/* Review comments: a highlighted quote (or a badge on its block) opens a popover with the thread.
   The popover is out of the flow. A highlight or a badge can move blocks: a highlight can wrap its
   line anew, a badge below a block is in the flow, and either counts for :last-child rules, as a
   badge inside a block does. */
#sphinx-myst-preview-content mark[data-okf-comment-thread] {
  background: var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  color: inherit;
  border-radius: 2px;
  cursor: pointer;
}

#sphinx-myst-preview-content mark[data-okf-comment-thread][data-okf-comment-resolved="true"] {
  background: transparent;
  text-decoration: underline dotted;
  text-decoration-color: var(--studio-descriptionForeground, currentColor);
}

/* An image of the quoted passage, or a whole code block, has no text to color: an outline, which
   moves nothing, frames it. */
#sphinx-myst-preview-content img[data-okf-comment-thread],
#sphinx-myst-preview-content pre[data-okf-comment-thread] {
  outline: 4px solid var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  outline-offset: 1px;
  cursor: pointer;
}

#sphinx-myst-preview-content img[data-okf-comment-thread][data-okf-comment-resolved="true"],
#sphinx-myst-preview-content pre[data-okf-comment-thread][data-okf-comment-resolved="true"] {
  outline: 2px dotted var(--studio-descriptionForeground, currentColor);
}

#sphinx-myst-preview-content img[data-okf-comment-thread]:focus-visible,
#sphinx-myst-preview-content pre[data-okf-comment-thread]:focus-visible {
  outline: 2px solid var(--studio-focusBorder, Highlight);
}

/* The frames of a picture comment, saved or being drawn, in layers after the content: no picture
   moves, and a copy or an export of the content sees none. */
[data-okf-comment-frames],
[data-okf-comment-drafts] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 4;
}

[data-okf-comment-frame],
[data-okf-comment-outline],
[data-okf-comment-draft] {
  position: absolute;
  box-sizing: border-box;
  cursor: pointer;
}

[data-okf-comment-frame],
[data-okf-comment-draft] {
  border: 4px solid var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
}

[data-okf-comment-draft] {
  cursor: crosshair;
}

[data-okf-comment-outline] {
  outline: 4px solid var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  outline-offset: 1px;
}

[data-okf-comment-frame][data-okf-comment-resolved="true"] {
  border: 2px dotted var(--studio-descriptionForeground, currentColor);
}

[data-okf-comment-outline][data-okf-comment-resolved="true"] {
  outline: 2px dotted var(--studio-descriptionForeground, currentColor);
}

[data-okf-comment-frame]:focus-visible,
[data-okf-comment-outline]:focus-visible {
  outline: 2px solid var(--studio-focusBorder, Highlight);
}

[data-okf-draft-remove] {
  position: absolute;
  top: -10px;
  right: -10px;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--studio-focusBorder, #007fd4);
  border-radius: 50%;
  background: var(--studio-editor-background, #fff);
  color: var(--studio-editor-foreground, #000);
  font-size: 14px;
  line-height: 18px;
  cursor: pointer;
}

/* The highlights of the elements of a diagram, in a layer of their own: a box or a subgraph has
   the border of a frame, an arrow a wide stroke along its line, and its label. */
[data-okf-comment-elements] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 4;
}

[data-okf-comment-element] {
  position: absolute;
  box-sizing: border-box;
  cursor: pointer;
}

[data-okf-comment-element="box"],
[data-okf-comment-element="subgraph"] {
  border: 4px solid var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
}

[data-okf-comment-element="box"][data-okf-comment-resolved="true"],
[data-okf-comment-element="subgraph"][data-okf-comment-resolved="true"] {
  border: 2px dotted var(--studio-descriptionForeground, currentColor);
}

/* A press beside the line of an arrow goes to what is under it. */
[data-okf-comment-element="arrow"] {
  overflow: hidden;
  pointer-events: none;
}

[data-okf-comment-element="arrow"] svg {
  position: absolute;
  max-width: none;
  overflow: visible;
}

[data-okf-comment-element="arrow"] path {
  fill: none;
  stroke: var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  stroke-width: 12px;
  pointer-events: stroke;
}

[data-okf-comment-element="arrow"] rect {
  fill: var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  pointer-events: all;
}

[data-okf-comment-element="arrow"][data-okf-comment-resolved="true"] path {
  stroke: var(--studio-descriptionForeground, currentColor);
  stroke-width: 2px;
  stroke-dasharray: 2 3;
}

[data-okf-comment-element="arrow"][data-okf-comment-resolved="true"] rect {
  fill: none;
  stroke: var(--studio-descriptionForeground, currentColor);
  stroke-width: 2px;
  stroke-dasharray: 2 3;
  vector-effect: non-scaling-stroke;
}

[data-okf-comment-element]:focus-visible {
  outline: 2px solid var(--studio-focusBorder, Highlight);
}

/* The outline of an element of a diagram under the pointer, or picked: it takes no press, so the
   click goes to the drawing or to the highlight under it. */
[data-okf-comment-pick] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 4;
  pointer-events: none;
}

[data-okf-comment-pick-outline] {
  position: absolute;
  box-sizing: border-box;
}

[data-okf-comment-pick-outline="box"],
[data-okf-comment-pick-outline="subgraph"] {
  border: 2px dotted var(--studio-focusBorder, #007fd4);
}

[data-okf-comment-pick-outline="arrow"] {
  overflow: hidden;
}

[data-okf-comment-pick-outline="arrow"] svg {
  position: absolute;
  max-width: none;
  overflow: visible;
}

[data-okf-comment-pick-outline="arrow"] path,
[data-okf-comment-pick-outline="arrow"] rect {
  fill: none;
  stroke: var(--studio-focusBorder, #007fd4);
  stroke-width: 2px;
  stroke-dasharray: 2 2;
  vector-effect: non-scaling-stroke;
}

html[data-sphinx-preview-comments="off"] [data-okf-comment-elements],
html[data-okf-show-comments="false"] [data-okf-comment-elements],
html[data-sphinx-preview-comments="off"] [data-okf-comment-pick],
html[data-okf-show-comments="false"] [data-okf-comment-pick],
html[data-sphinx-preview-comments="off"] [data-okf-comment-frames],
html[data-okf-show-comments="false"] [data-okf-comment-frames],
html[data-sphinx-preview-comments="off"] [data-okf-comment-drafts],
html[data-okf-show-comments="false"] [data-okf-comment-drafts],
html[data-sphinx-preview-comments="off"] [data-okf-comment-handles],
html[data-okf-show-comments="false"] [data-okf-comment-handles] {
  display: none;
}

#sphinx-myst-preview-content [data-okf-comment-badged] {
  position: relative;
}

#sphinx-myst-preview-content button[data-okf-comment-badge] {
  position: absolute;
  top: 0;
  right: 0;
  width: 14px;
  height: 14px;
  padding: 0;
  margin: 0;
  border: 1px solid var(--studio-focusBorder, #007fd4);
  border-radius: 7px 7px 7px 0;
  background: var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
  cursor: pointer;
}

#sphinx-myst-preview-content button[data-okf-comment-badge][data-okf-comment-badge-after] {
  position: static;
  display: block;
  margin-left: auto;
}

#sphinx-myst-preview-content button[data-okf-comment-badge][data-okf-comment-resolved="true"] {
  opacity: 0.4;
}

[data-okf-comment-popover] {
  position: fixed;
  z-index: 50;
  box-sizing: border-box;
  max-height: 50vh;
  overflow-y: auto;
  padding: 8px 10px;
  border: 1px solid var(--studio-editorWidget-border, var(--studio-focusBorder, #454545));
  border-radius: 0;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground));
  box-shadow: 0 2px 8px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
  font-size: 0.9em;
}

[data-okf-comment-popover] [data-okf-comment-state] {
  margin-bottom: 6px;
  font-style: italic;
}

[data-okf-comment-popover] [data-okf-comment-entry] + [data-okf-comment-entry] {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.4));
}

[data-okf-comment-popover] [data-okf-comment-head] {
  display: flex;
  gap: 8px;
  justify-content: space-between;
}

/* The date is smaller, not faded: fading takes the text under the 4.5:1 contrast. */
[data-okf-comment-popover] [data-okf-comment-head] span {
  color: var(--studio-descriptionForeground, inherit);
  font-size: 0.9em;
}

[data-okf-comment-popover] [data-okf-comment-body] {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

[data-okf-comment-popover] [data-okf-comment-target] {
  font-style: italic;
}

/* Comment button of a text selection, the box that writes a comment, and the reply box (T43). */
button[data-okf-comment-create] {
  position: fixed;
  z-index: 50;
  padding: 2px 10px;
  border: 1px solid var(--studio-button-border, transparent);
  border-radius: 3px;
  background: var(--studio-button-background);
  color: var(--studio-button-foreground);
  box-shadow: 0 2px 6px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
  font: inherit;
  font-size: 0.85em;
  cursor: pointer;
}

button[data-okf-comment-create]:hover {
  background: var(--studio-button-hoverBackground, var(--studio-button-background));
}

/* "Set target": the secondary button beside the Comment button, and why it changed nothing. */
div[data-okf-comment-retarget] {
  position: fixed;
  z-index: 50;
  max-width: calc(100vw - 16px);
  font-size: 0.85em;
  text-align: right;
}

div[data-okf-comment-retarget] button {
  padding: 2px 10px;
  border: 1px solid var(--studio-button-border, var(--studio-focusBorder, transparent));
  border-radius: 3px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground));
  box-shadow: 0 2px 6px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}

div[data-okf-comment-retarget] button[disabled] {
  cursor: default;
}

div[data-okf-comment-retarget] [data-okf-comment-error] {
  max-width: 16em;
  margin-top: 4px;
  padding: 2px 6px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-errorForeground, #f48771);
  text-align: left;
  overflow-wrap: anywhere;
}

/* The grips of a code target: an empty element at each end of the highlight, drawn out of the flow
   so that no character of the code moves. */
#sphinx-myst-preview-content span[data-okf-comment-grip] {
  position: relative;
  user-select: none;
}

#sphinx-myst-preview-content span[data-okf-comment-grip]::before {
  content: "";
  position: absolute;
  z-index: 2;
  top: -0.1em;
  left: -5px;
  box-sizing: border-box;
  width: 10px;
  height: 1.4em;
  border-right: 4px solid transparent;
  border-left: 4px solid transparent;
  background: var(--studio-focusBorder, #007fd4);
  background-clip: padding-box;
  cursor: ew-resize;
  touch-action: none;
}

#sphinx-myst-preview-content span[data-okf-comment-grip]::after {
  content: "";
  position: absolute;
  z-index: 2;
  left: -4px;
  width: 8px;
  height: 8px;
  border-radius: 4px;
  background: var(--studio-focusBorder, #007fd4);
  pointer-events: none;
}

#sphinx-myst-preview-content span[data-okf-comment-grip="start"]::after {
  top: -0.5em;
}

#sphinx-myst-preview-content span[data-okf-comment-grip="end"]::after {
  top: 1.1em;
}

/* The grips of a comment on text: an element of their own over the content, at each end of the
   highlight (no text node of the page is split). */
span[data-okf-comment-text-grip] {
  position: absolute;
  z-index: 3;
  box-sizing: border-box;
  width: 6px;
  min-height: 1em;
  margin-left: -3px;
  border-radius: 3px;
  background: var(--studio-focusBorder, #007fd4);
  cursor: ew-resize;
  user-select: none;
  touch-action: none;
}

html[data-okf-comment-text-dragging],
html[data-okf-comment-text-dragging] * {
  cursor: ew-resize !important;
  user-select: none;
}

/* While a grip is dragged the popover leaves the text under the pointer to be seen. */
html[data-okf-comment-text-dragging] [data-okf-comment-popover] {
  visibility: hidden;
}

/* While a grip is dragged the pointer reads the text under it, not the grip that follows it (a grip is
   outside the block, so its place under the pointer would read as a pointer outside the block). */
html[data-okf-comment-text-dragging] span[data-okf-comment-text-grip] {
  pointer-events: none;
}

/* While a grip is dragged the popover leaves the code under it to be seen and read by the pointer. */
html[data-okf-grip-dragging],
html[data-okf-grip-dragging] * {
  cursor: ew-resize !important;
  user-select: none;
}

html[data-okf-grip-dragging] [data-okf-comment-popover] {
  visibility: hidden;
}

html[data-okf-grip-dragging] #sphinx-myst-preview-content span[data-okf-comment-grip]::before {
  pointer-events: none;
}

/* The frames of the open thread that can be changed: eight grips and, above, a remove control around
   each, in a layer over the frames. */
[data-okf-comment-handles] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 5;
}

[data-okf-comment-frame][data-okf-frame-edited] {
  outline: 2px solid var(--studio-focusBorder, #007fd4);
  cursor: move;
  touch-action: none;
}

[data-okf-frame-handles] {
  position: absolute;
  pointer-events: none;
}

[data-okf-frame-grip] {
  position: absolute;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  border: 1px solid var(--studio-editor-background, #fff);
  background: var(--studio-focusBorder, #007fd4);
  pointer-events: auto;
  touch-action: none;
}

[data-okf-frame-grip="nw"], [data-okf-frame-grip="n"], [data-okf-frame-grip="ne"] { top: -5px; }
[data-okf-frame-grip="w"], [data-okf-frame-grip="e"] { top: calc(50% - 5px); }
[data-okf-frame-grip="sw"], [data-okf-frame-grip="s"], [data-okf-frame-grip="se"] { bottom: -5px; }
[data-okf-frame-grip="nw"], [data-okf-frame-grip="w"], [data-okf-frame-grip="sw"] { left: -5px; }
[data-okf-frame-grip="n"], [data-okf-frame-grip="s"] { left: calc(50% - 5px); }
[data-okf-frame-grip="ne"], [data-okf-frame-grip="e"], [data-okf-frame-grip="se"] { right: -5px; }
[data-okf-frame-grip="nw"], [data-okf-frame-grip="se"] { cursor: nwse-resize; }
[data-okf-frame-grip="ne"], [data-okf-frame-grip="sw"] { cursor: nesw-resize; }
[data-okf-frame-grip="n"], [data-okf-frame-grip="s"] { cursor: ns-resize; }
[data-okf-frame-grip="w"], [data-okf-frame-grip="e"] { cursor: ew-resize; }

[data-okf-frame-remove] {
  position: absolute;
  right: 8px;
  bottom: calc(100% + 6px);
  width: 18px;
  height: 18px;
  padding: 0;
  border: 1px solid var(--studio-focusBorder, #007fd4);
  border-radius: 50%;
  background: var(--studio-editor-background, #fff);
  color: var(--studio-editor-foreground, #000);
  font-size: 13px;
  line-height: 16px;
  pointer-events: auto;
  cursor: pointer;
}

/* While a frame is moved, resized or drawn the popover leaves the picture to be seen. */
html[data-okf-frame-dragging] {
  user-select: none;
}

html[data-okf-frame-dragging] [data-okf-comment-popover] {
  visibility: hidden;
}

[data-okf-comment-compose] {
  position: fixed;
  z-index: 51;
  box-sizing: border-box;
  width: min(320px, calc(100vw - 16px));
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  padding: 8px 10px;
  border: 1px solid var(--studio-editorWidget-border, var(--studio-focusBorder, #454545));
  border-radius: 0;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground));
  box-shadow: 0 2px 8px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
  font-size: 0.9em;
}

[data-okf-comment-compose] [data-okf-comment-quote] {
  max-height: 4.5em;
  margin-bottom: 6px;
  overflow: hidden;
  color: var(--studio-descriptionForeground, inherit);
  font-style: italic;
  overflow-wrap: anywhere;
}

[data-okf-comment-compose] textarea,
[data-okf-comment-popover] textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 3.2em;
  resize: vertical;
  padding: 4px 6px;
  border: 1px solid var(--studio-input-border, rgba(128, 128, 128, 0.5));
  background: var(--studio-input-background);
  color: var(--studio-input-foreground);
  font: inherit;
}

[data-okf-comment-compose] textarea::placeholder,
[data-okf-comment-popover] textarea::placeholder,
#sphinx-myst-preview-content .okf-thread-actions textarea::placeholder {
  color: var(--studio-descriptionForeground, inherit);
  opacity: 1;
}

[data-okf-comment-compose] textarea:focus,
[data-okf-comment-popover] textarea:focus {
  outline: 1px solid var(--studio-focusBorder);
  outline-offset: -1px;
}

[data-okf-comment-compose] [data-okf-comment-actions],
[data-okf-comment-popover] [data-okf-comment-actions],
[data-okf-comment-popover] [data-okf-comment-reply] {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

[data-okf-comment-popover] [data-okf-comment-reply] {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.4));
}

/* The popover of a thread that is gone starts with the reply: no message above it to separate. */
[data-okf-comment-popover] [data-okf-comment-reply]:first-child {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

[data-okf-comment-popover] [data-okf-comment-reply] textarea {
  flex: 1 1 100%;
}

/* "Discard / Keep editing" under a changed draft: it replaces window.confirm, which a webview lacks. */
[data-okf-comment-compose] [data-okf-comment-discard],
[data-okf-comment-popover] [data-okf-comment-discard] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}

[data-okf-comment-compose] button,
[data-okf-comment-popover] [data-okf-comment-actions] button,
[data-okf-comment-popover] [data-okf-comment-reply] button,
[data-okf-comment-popover] [data-okf-comment-discard] button {
  padding: 2px 10px;
  border: 1px solid var(--studio-button-border, transparent);
  border-radius: 3px;
  background: var(--studio-button-secondaryBackground, rgba(128, 128, 128, 0.25));
  color: var(--studio-button-secondaryForeground, inherit);
  font: inherit;
  cursor: pointer;
}

[data-okf-comment-compose] button[data-okf-comment-compose-save],
[data-okf-comment-compose] button[data-okf-comment-select-again],
[data-okf-comment-popover] button[data-okf-comment-select-again],
[data-okf-comment-popover] button[data-okf-comment-reply-send] {
  background: var(--studio-button-background);
  color: var(--studio-button-foreground);
}

/* Resolve / Reopen, Delete and its question in the thread popover (T44). */
[data-okf-comment-popover] [data-okf-comment-thread-actions] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.4));
}

[data-okf-comment-popover] [data-okf-comment-thread-actions] button {
  padding: 2px 10px;
  border: 1px solid var(--studio-button-border, transparent);
  border-radius: 3px;
  background: var(--studio-button-secondaryBackground, rgba(128, 128, 128, 0.25));
  color: var(--studio-button-secondaryForeground, inherit);
  font: inherit;
  cursor: pointer;
}

[data-okf-comment-popover] [data-okf-comment-thread-actions] button[disabled] {
  opacity: 0.5;
  cursor: default;
}

[data-okf-comment-popover] [data-okf-comment-thread-actions] button[data-okf-comment-delete-yes] {
  background: var(--studio-button-background);
  color: var(--studio-button-foreground);
}

/* Why a comment or a reply was not written: the text stays above it, to edit or to place again. */
[data-okf-comment-compose] [data-okf-comment-error],
[data-okf-comment-popover] [data-okf-comment-action-error],
[data-okf-comment-popover] [data-okf-comment-error] {
  flex: 1 1 100%;
  color: var(--studio-errorForeground, #f48771);
  overflow-wrap: anywhere;
}

/* The "Orphaned comments" box (T44) follows the content element, outside the patched HTML. Its top
   margin cancels the content's bottom padding, so it sits in that empty space: the scrollable
   height of the page only grows when the box is taller than the padding, and the end of the
   document, the first-element gap and the insert points of the content are untouched. The box
   passes pointer events through; only its entries take them. */
[data-okf-orphans] {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--sphinx-preview-column-width, 960px);
  margin: calc(-1 * min(80vh, max(24px, calc(100vh - var(--sphinx-preview-reading-offset, 0px) - 40px)))) auto 0;
  padding: 0 var(--sphinx-preview-content-gutter) 16px;
  pointer-events: none;
}

[data-okf-orphans] [data-okf-orphans-title] {
  margin-bottom: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.4));
  font-weight: 600;
}

[data-okf-orphans] button[data-okf-comment-orphan] {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: 4px;
  padding: 4px 8px;
  border: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.4));
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  pointer-events: auto;
}

[data-okf-orphans] [data-okf-orphan-quote] {
  display: block;
  font-style: italic;
  overflow-wrap: anywhere;
}

[data-okf-orphans] [data-okf-orphan-meta] {
  display: block;
  color: var(--studio-descriptionForeground, inherit);
  font-size: 0.9em;
  overflow-wrap: anywhere;
}

/* Toolbar Diff button off: the marks go away at once; the host stops sending ranges. */
html[data-sphinx-preview-incoming="off"] [data-sphinx-preview-change-layer] {
  display: none;
}

/* preview.showIncomingChanges off: the Diff button is not offered. The markup stays the same. */
html[data-okf-incoming-changes="false"] [data-sphinx-preview-diff-toggle] {
  display: none;
}

/* preview.showComments off: the gray comment chips go away at once, without a new render. TODO
   chips stay. */
html[data-okf-show-comments="false"] #sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="comment"] {
  display: none;
}

/* Toolbar Comments button off: same hiding as the setting (gray and thread chips, TODO chips stay),
   kept per workspace. The button itself is not offered when the setting is off. */
html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="comment"],
html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="thread"] {
  display: none;
}

html[data-okf-show-comments="false"] [data-sphinx-preview-comments-toggle] {
  display: none;
}

/* The thread chips are hidden with the gray ones. */
html[data-okf-show-comments="false"] #sphinx-myst-preview-content .okf-comment[data-okf-comment-kind="thread"] {
  display: none;
}

html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content img[data-okf-comment-thread],
html[data-okf-show-comments="false"] #sphinx-myst-preview-content img[data-okf-comment-thread],
html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content pre[data-okf-comment-thread],
html[data-okf-show-comments="false"] #sphinx-myst-preview-content pre[data-okf-comment-thread] {
  outline: none;
  cursor: inherit;
}

/* A code block stays a tab stop of its own (it can be copied) with its own focus ring. */
html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content pre[data-okf-comment-thread]:focus-visible,
html[data-okf-show-comments="false"] #sphinx-myst-preview-content pre[data-okf-comment-thread]:focus-visible {
  outline: 2px solid var(--studio-focusBorder, #007fd4);
  outline-offset: 1px;
}

/* Comments hidden (the Comments button off, or preview.showComments off): every review mark goes.
   A highlight keeps its quoted text as plain text; badges and the Orphaned comments box are not
   shown. The page script lets clicks and keys on them through and takes highlights out of the Tab
   order. */
html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content mark[data-okf-comment-thread],
html[data-okf-show-comments="false"] #sphinx-myst-preview-content mark[data-okf-comment-thread] {
  background: transparent;
  color: inherit;
  border-radius: 0;
  text-decoration: none;
  cursor: inherit;
}

html[data-sphinx-preview-comments="off"] #sphinx-myst-preview-content button[data-okf-comment-badge],
html[data-okf-show-comments="false"] #sphinx-myst-preview-content button[data-okf-comment-badge],
html[data-sphinx-preview-comments="off"] [data-okf-orphans],
html[data-okf-show-comments="false"] [data-okf-orphans] {
  display: none;
}

#sphinx-myst-preview-content img {
  max-width: 100%;
  height: auto;
}

/* The align attribute GitHub honours on README blocks. */
#sphinx-myst-preview-content :is(div, p, center, h1, h2, h3, h4, h5, h6)[align="center"], #sphinx-myst-preview-content center { text-align: center; }
#sphinx-myst-preview-content :is(div, p, h1, h2, h3, h4, h5, h6)[align="left"] { text-align: left; }
#sphinx-myst-preview-content :is(div, p, h1, h2, h3, h4, h5, h6)[align="right"] { text-align: right; }
#sphinx-myst-preview-content :is(div, p, h1, h2, h3, h4, h5, h6)[align="justify"] { text-align: justify; }

/* A picture with colour-scheme sources follows the preview theme: the light image and the fallback
   in a light page, the dark image in a dark page. */
#sphinx-myst-preview-content img.okf-theme-dark { display: none; }
#sphinx-myst-preview-content picture[data-okf-themes~="light"] img.okf-theme-fallback { display: none; }
html[data-sphinx-preview-theme-mode="dark"] #sphinx-myst-preview-content img.okf-theme-light,
html[data-sphinx-preview-theme-mode="current"] body:is(.vscode-dark, .vscode-high-contrast) #sphinx-myst-preview-content img.okf-theme-light { display: none; }
html[data-sphinx-preview-theme-mode="dark"] #sphinx-myst-preview-content img.okf-theme-dark,
html[data-sphinx-preview-theme-mode="current"] body:is(.vscode-dark, .vscode-high-contrast) #sphinx-myst-preview-content img.okf-theme-dark { display: inline; }
html[data-sphinx-preview-theme-mode="dark"] #sphinx-myst-preview-content picture[data-okf-themes~="light"] img.okf-theme-fallback,
html[data-sphinx-preview-theme-mode="current"] body:is(.vscode-dark, .vscode-high-contrast) #sphinx-myst-preview-content picture[data-okf-themes~="light"] img.okf-theme-fallback { display: inline; }
html[data-sphinx-preview-theme-mode="dark"] #sphinx-myst-preview-content picture[data-okf-themes~="dark"] img.okf-theme-fallback,
html[data-sphinx-preview-theme-mode="current"] body:is(.vscode-dark, .vscode-high-contrast) #sphinx-myst-preview-content picture[data-okf-themes~="dark"] img.okf-theme-fallback { display: none; }

/* Edit mode shows an HTML block like an admonition, titled with its literal opening tag. */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .okf-html-block[data-okf-tag] {
  --sphinx-preview-accent: var(--studio-descriptionForeground, #717171);
  margin: 0.4em 0;
  padding: 0.6em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-inline-start: 4px solid var(--sphinx-preview-accent);
  background: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
  --okf-code-container: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
  --okf-code-overlay: initial;
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .okf-html-block[data-okf-tag]::before {
  content: attr(data-okf-tag);
  display: block;
  margin-bottom: 0.3em;
  color: var(--sphinx-preview-accent);
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.9em;
  font-weight: 600;
  text-align: start;
  overflow-wrap: anywhere;
}

/* Read mode: the nested list of links; a document without headings shows nothing. */
#sphinx-myst-preview-content nav.okf-toc { margin: 0.6em 0; }
#sphinx-myst-preview-content nav.okf-toc ul { margin: 0.2em 0; padding-inline-start: 1.4em; }
/* An entry of the other direction than its list has its bullet on the other side. */
#sphinx-myst-preview-content nav.okf-toc ul:dir(ltr) > li:dir(rtl),
#sphinx-myst-preview-content nav.okf-toc ul:dir(rtl) > li:dir(ltr) { margin-inline-start: 1.4em; }
#sphinx-myst-preview-content nav.okf-toc.okf-toc--empty { display: none; }

/* Edit mode shows the block like an admonition, titled with its literal marker; the list is not
   shown, only the marker is the source. */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content nav.okf-toc[data-okf-tag] {
  --sphinx-preview-accent: var(--studio-descriptionForeground, #717171);
  display: block;
  margin: 0.4em 0;
  padding: 0.6em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-inline-start: 4px solid var(--sphinx-preview-accent);
  background: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content nav.okf-toc[data-okf-tag]::before {
  content: attr(data-okf-tag);
  display: block;
  color: var(--sphinx-preview-accent);
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.9em;
  font-weight: 600;
  text-align: start;
}

html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content nav.okf-toc > ul { display: none; }

/* CR 050: an image written inside a paragraph is part of its line of text: the line runs through
   its middle, so a tall image does not read as a picture above the text. A paragraph holding only
   an image is a figure (centred block, data-sphinx-preview-figure) and keeps the default. */
#sphinx-myst-preview-content p:not([data-sphinx-preview-figure]) img {
  vertical-align: middle;
}

#sphinx-myst-preview-content figure {
  margin: 1.4em 0;
  text-align: center;
}

/* Figure and image alignment (MyST :align:) and size (:width:, applied by the page script from
   data-okf-width). A figure floats beside the text; a lone image is centred or floats too. A
   floating figure gets the width itself and its image fills it, so percentages stay relative to the
   column. */
#sphinx-myst-preview-content img.align-center {
  display: block;
  margin-inline: auto;
}

#sphinx-myst-preview-content :is(img, figure).align-left {
  float: left;
  max-width: 100%;
  margin: 0.3em 1.4em 0.8em 0;
}

#sphinx-myst-preview-content :is(img, figure).align-right {
  float: right;
  max-width: 100%;
  margin: 0.3em 0 0.8em 1.4em;
}

#sphinx-myst-preview-content figure > img.align-left,
#sphinx-myst-preview-content figure > img.align-right {
  float: none;
  margin: 0;
}

#sphinx-myst-preview-content figure:is(.align-left, .align-right) > img[data-okf-width] {
  width: 100%;
}

/* Top-level headings clear images, figures and tables aligned left or right (MyST :align:, HTML
   align), never the toolbar float (CONTENT_LAYOUT_CSS): such a page has none. One test of the
   column's own attribute (core/preview/alignedFloat.ts), not a scan of each heading's earlier
   siblings (too slow in a long document) nor a :has() on the column (it restyles the document at
   every change inside it). */
main#sphinx-myst-preview-content[data-okf-aligned-float] > :is(h1, h2, h3, h4, h5, h6) {
  clear: both;
}

/* The anchor icon of a (label)= target: it hangs in the left margin of the labelled block, so the
   text does not move, and stays faint until hovered. Without a paragraph or heading to hold it, it
   sits in a zero-height row before the block. */
#sphinx-myst-preview-content .okf-anchor {
  display: inline-block;
  box-sizing: border-box;
  width: 1.1em;
  margin-inline: -1.5em 0.4em;
  color: var(--studio-descriptionForeground, #717171);
  font-size: 0.8em;
  font-style: normal;
  font-weight: 400;
  line-height: 1;
  text-align: center;
  vertical-align: baseline;
  opacity: 0.55;
  user-select: none;
}

#sphinx-myst-preview-content .okf-anchor::before {
  content: "\\2693\\FE0E";
}

#sphinx-myst-preview-content .okf-anchor:hover {
  opacity: 1;
}

/* In edit mode the icon renames its label. */
:root[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content .okf-anchor {
  cursor: pointer;
}

[data-okf-label-rename] {
  position: fixed;
  z-index: 1060;
  display: grid;
  gap: 4px;
  box-sizing: border-box;
  width: min(22em, calc(100vw - 16px));
  padding: 6px;
  border: 1px solid var(--studio-editorWidget-border, rgba(128, 128, 128, 0.45));
  border-radius: 4px;
  background: var(--studio-editorWidget-background, #252526);
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground, inherit));
  box-shadow: 0 2px 8px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
}

[data-okf-label-rename] > input {
  box-sizing: border-box;
  width: 100%;
  padding: 3px 6px;
  border: 1px solid var(--studio-input-border, rgba(128, 128, 128, 0.45));
  background: var(--studio-input-background, transparent);
  color: var(--studio-input-foreground, inherit);
  font: inherit;
}

[data-okf-label-rename] > input:focus {
  outline: 1px solid var(--studio-focusBorder, #007fd4);
  outline-offset: -1px;
}

[data-okf-label-rename-status][data-visible="false"] {
  display: none;
}

[data-okf-label-rename-status] {
  font-size: 0.9em;
  color: var(--studio-descriptionForeground, inherit);
}

#sphinx-myst-preview-content .okf-anchor-row {
  position: relative;
  height: 0;
  margin: 0;
}

#sphinx-myst-preview-content .okf-anchor-row > .okf-anchor {
  position: absolute;
  top: 0.7em;
  inset-inline-start: -1.5em;
  margin: 0;
}

/* The MyST writer emits figure captions as a trailing paragraph, not a figcaption. */
#sphinx-myst-preview-content figcaption,
#sphinx-myst-preview-content figure > p:last-child {
  margin-top: 0.6em;
  margin-bottom: 0;
  color: var(--studio-descriptionForeground, inherit);
  font-size: 0.9em;
  font-style: italic;
  text-align: center;
}

/* A captioned MyST code-block is a figure around the code: the code stays left-aligned like a
   plain fence and the caption becomes a title bar joined to the top of the block (same width and
   border, square joint). The caption follows the code in the markup; order draws it first. */
#sphinx-myst-preview-content figure:has(> pre) {
  display: flex;
  flex-direction: column;
  margin: 1em 0;
  text-align: left;
}

#sphinx-myst-preview-content figure:has(> pre) > figcaption {
  order: -1;
  margin: 0;
  padding: 0.35em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-bottom: 0;
  border-radius: 4px 4px 0 0;
  background: linear-gradient(rgba(128, 128, 128, 0.12), rgba(128, 128, 128, 0.12)), var(--studio-textCodeBlock-background, rgba(128, 128, 128, 0.15));
  color: var(--studio-editor-foreground, inherit);
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.85em;
  font-style: normal;
  text-align: left;
  overflow-wrap: anywhere;
}

#sphinx-myst-preview-content figure:has(> pre) > figcaption > p {
  margin: 0;
  font: inherit;
}

#sphinx-myst-preview-content figure:has(> pre) > pre {
  margin: 0;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
}

/* Admonitions: tinted panel with a thick accent bar, matching VS Code alert styling. */
#sphinx-myst-preview-content :where(.admonition, div[class*="admonition-"], .attention, .caution, .danger, .error, .hint, .important, .note, .seealso, .tip, .tips, .warning) {
  --sphinx-preview-accent: var(--studio-textLink-foreground, #4488dd);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM7.25 6.9h1.5v4.6h-1.5V6.9ZM8 4a.95.95 0 1 1 0 1.9A.95.95 0 0 1 8 4Z'/%3E%3C/svg%3E");
  display: block;
  margin: 1.2em 0;
  padding: 0.85em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-inline-start: 4px solid var(--sphinx-preview-accent);
  /* Fallback first: themes without color-mix still get a panel distinct from the page. */
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  background: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
  --okf-code-container: color-mix(in srgb, var(--sphinx-preview-accent) 14%, var(--studio-editor-background, Canvas));
  --okf-code-overlay: initial;
  color: var(--studio-editor-foreground, CanvasText);
  overflow: auto;
}

#sphinx-myst-preview-content :where(.admonition, .attention, .caution, .danger, .error, .hint, .important, .note, .seealso, .tip, .tips, .warning) > :where(.admonition-title, p.admonition-title) {
  display: flex;
  align-items: center;
  gap: 0.45em;
  margin: 0 0 0.5em;
  padding: 0;
  border: 0;
  background: none;
  color: var(--sphinx-preview-accent);
  font-weight: 600;
  font-size: 1em;
  line-height: var(--sphinx-preview-line-height);
}

/* The badge is a mask, not an image, so it takes the accent colour of its callout. */
#sphinx-myst-preview-content :where(.admonition-title, p.admonition-title)::before {
  content: "";
  flex: none;
  width: 1.05em;
  height: 1.05em;
  background-color: currentColor;
  -webkit-mask: var(--sphinx-preview-icon) no-repeat center / contain;
  mask: var(--sphinx-preview-icon) no-repeat center / contain;
}

#sphinx-myst-preview-content :where(.admonition, .attention, .caution, .danger, .error, .hint, .important, .note, .seealso, .tip, .tips, .warning) > :last-child {
  margin-bottom: 0;
}

#sphinx-myst-preview-content .admonition.simple {
  padding: 0.45em 0 0.45em 1em;
  border: 0;
  border-inline-start: 3px solid var(--sphinx-preview-accent);
  background: none;
  --okf-code-container: inherit;
  --okf-code-overlay: inherit;
  overflow: visible;
}

#sphinx-myst-preview-content .admonition.no-icon > :where(.admonition-title, p.admonition-title)::before {
  display: none;
}

/* A dropdown shows its state at the right of the title: a chevron pointing right when closed, down when open. */
#sphinx-myst-preview-content details.admonition > summary.admonition-title {
  cursor: pointer;
  list-style: none;
}

#sphinx-myst-preview-content details.admonition > summary.admonition-title::-webkit-details-marker {
  display: none;
}

#sphinx-myst-preview-content details.admonition > summary.admonition-title::after {
  content: "";
  flex: none;
  box-sizing: border-box;
  width: 0.5em;
  height: 0.5em;
  margin-inline: auto 0.3em;
  border-inline-end: 2px solid currentColor;
  border-block-end: 2px solid currentColor;
  transform: rotate(-45deg);
  transition: transform 0.15s ease;
}

#sphinx-myst-preview-content details.admonition[open] > summary.admonition-title::after {
  transform: rotate(45deg);
}

#sphinx-myst-preview-content .note {
  --sphinx-preview-accent: var(--studio-charts-blue, #3794ff);
}

#sphinx-myst-preview-content .seealso {
  --sphinx-preview-accent: var(--studio-charts-blue, #3794ff);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM7.4 4.9 6.34 5.96 8.38 8l-2.04 2.04L7.4 11.1 10.5 8 7.4 4.9Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content :where(.tip, .tips, .hint, .versionadded) {
  --sphinx-preview-accent: var(--studio-charts-green, #89d185);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1a4.4 4.4 0 0 0-2.65 7.92c.35.27.55.63.55 1v.58h4.2v-.58c0-.37.2-.73.55-1A4.4 4.4 0 0 0 8 1ZM5.9 11.9h4.2v1.2H5.9v-1.2Zm.5 2.3h3.2a1.6 1.6 0 0 1-3.2 0Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content .important {
  --sphinx-preview-accent: var(--studio-charts-purple, #b180d7);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1.2 10.06 5.6 14.8 6.32l-3.44 3.42.82 4.86L8 12.3l-4.18 2.28.82-4.86L1.2 6.32 5.94 5.6 8 1.2Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content :where(.warning, .attention, .versionchanged) {
  --sphinx-preview-accent: var(--studio-charts-yellow, #cca700);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1.1 15.5 14.6H.5L8 1.1Zm0 3.1L3.1 13.1h9.8L8 4.2ZM7.3 6.8h1.4v3.4H7.3V6.8Zm0 4.2h1.4v1.4H7.3V11Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content .caution {
  --sphinx-preview-accent: var(--studio-charts-red, #f14c4c);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M5 1h6l4 4v6l-4 4H5l-4-4V5l4-4Zm.62 1.5L2.5 5.62v4.76l3.12 3.12h4.76l3.12-3.12V5.62L10.38 2.5H5.62ZM7.3 4.6h1.4v4.2H7.3V4.6Zm0 5.2h1.4v1.4H7.3V9.8Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content :where(.danger, .error, .deprecated) {
  --sphinx-preview-accent: var(--studio-charts-red, #f14c4c);
  --sphinx-preview-icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23fff' fill-rule='evenodd' d='M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Zm2.6 1.84L8 6.94 5.4 4.34 4.34 5.4 6.94 8 4.34 10.6 5.4 11.66 8 9.06l2.6 2.6 1.06-1.06L9.06 8l2.6-2.6-1.06-1.06Z'/%3E%3C/svg%3E");
}

#sphinx-myst-preview-content blockquote {
  margin: 1em 0;
  padding: 0.25em 1em;
  border-inline-start: 4px solid var(--sphinx-preview-border);
  border-radius: 0 4px 4px 0;
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  --okf-code-overlay: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  color: var(--studio-descriptionForeground, inherit);
}

/*
 * Structural styling for code, tables and rules.
 *
 * These used to come from the Sphinx theme stylesheet. The preview renders the buffer
 * on its own now, so the only stylesheet in the page is this one.
 */
#sphinx-myst-preview-content :where(code, pre, samp, kbd) {
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.92em;
}

/* A keyboard key (kbd element): a hairline cap derived from the text colour. */
#sphinx-myst-preview-content kbd {
  padding: 0.05em 0.4em;
  border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
  border-bottom-width: 2px;
  border-radius: 0.3em;
}

/*
 * Inline code is a quiet pill: a tint and a hairline derived from the text colour, so it sits on
 * any page colour (current theme, dark, white, cream) without a hard-coded box. Sizes are in em
 * so the span scales inside headings, and vertical padding never grows the line box.
 */
#sphinx-myst-preview-content :not(pre) > code {
  padding: 0.1em 0.35em;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  border-radius: 4px;
  background: rgba(128, 128, 128, 0.14);
  background: color-mix(in srgb, currentColor 8%, transparent);
  font-size: 0.875em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  overflow-wrap: break-word;
}

#sphinx-myst-preview-content :is(td, th) > code {
  padding: 0.05em 0.3em;
}

html[data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content :not(pre) > code,
html[data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content :not(pre) > code {
  color: var(--studio-textLink-foreground, #006ab1);
}

#sphinx-myst-preview-content pre {
  margin: 1em 0;
  padding: 0.9em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-textCodeBlock-background, rgba(128, 128, 128, 0.15));
  color: var(--studio-editor-foreground, inherit);
  overflow-x: auto;
  line-height: 1.45;
}

#sphinx-myst-preview-content pre > code {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  font-size: 1em;
  color: inherit;
  white-space: pre;
}

#sphinx-myst-preview-content pre.myst-code-block-diff {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

#sphinx-myst-preview-content .myst-code-filename {
  display: block;
  margin-bottom: 0.65em;
  color: var(--studio-descriptionForeground, inherit);
  font-size: 0.85em;
  white-space: normal;
}

#sphinx-myst-preview-content .myst-code-line {
  position: relative;
  display: block;
  min-height: 1.45em;
}

#sphinx-myst-preview-content .myst-code-line-emphasized {
  background: color-mix(in srgb, var(--studio-editor-findMatchHighlightBackground, #ea5c0055) 35%, transparent);
  --okf-code-tint: color-mix(in srgb, var(--studio-editor-findMatchHighlightBackground, #ea5c0055) 35%, transparent);
}

#sphinx-myst-preview-content :where(.myst-diff-line-addition, .myst-diff-line-deletion) {
  box-sizing: border-box;
  width: 100%;
}

#sphinx-myst-preview-content .myst-diff-line-addition {
  border-inline-start: 3px solid var(--sphinx-preview-diff-addition);
  background: color-mix(in srgb, var(--sphinx-preview-diff-addition) 18%, transparent);
  --okf-code-tint: color-mix(in srgb, var(--sphinx-preview-diff-addition) 18%, transparent);
}

#sphinx-myst-preview-content .myst-diff-line-deletion {
  border-inline-start: 3px solid var(--sphinx-preview-diff-deletion);
  background: color-mix(in srgb, var(--sphinx-preview-diff-deletion) 18%, transparent);
  --okf-code-tint: color-mix(in srgb, var(--sphinx-preview-diff-deletion) 18%, transparent);
}

#sphinx-myst-preview-content .myst-code-cell-output {
  margin: 0 0 1em;
  padding: 0.55em 0.8em;
  border-inline-start: 3px solid var(--studio-descriptionForeground, #808080);
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  color: var(--studio-descriptionForeground, inherit);
  font-style: italic;
}

#sphinx-myst-preview-content .myst-mermaid-diagram {
  min-height: 1.5em;
  overflow-x: auto;
  font-family: var(--studio-editor-font-family, monospace);
  text-align: start;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-mermaid-image {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
}

@media (forced-colors: active) {
  #sphinx-myst-preview-content .myst-mermaid-image {
    forced-color-adjust: none;
    background: var(--studio-editor-background);
  }
}

#sphinx-myst-preview-content details.myst-mermaid-source {
  display: none;
  margin-top: 0.75em;
  text-align: start;
}

#sphinx-myst-preview-content .myst-mermaid-source summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-mermaid-error {
  color: var(--studio-errorForeground, #f14c4c);
  text-align: start;
}

#sphinx-myst-preview-content .myst-mermaid-error > p {
  margin: 0 0 0.25em;
  font-style: italic;
}

#sphinx-myst-preview-content .myst-mermaid-error-details {
  margin-bottom: 0.5em;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-mermaid-error-details summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-mermaid-error-details pre {
  margin: 0.4em 0 0;
  padding: 0.5em 0.75em;
  overflow-x: auto;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-textCodeBlock-background);
  color: var(--studio-editor-foreground);
  font-family: var(--studio-editor-font-family, monospace);
  font-style: normal;
  white-space: pre-wrap;
}

/* Charts (Vega-Lite, Vega) are drawn like Mermaid diagrams: one contained live SVG, the source and
   the error in place. */
#sphinx-myst-preview-content .myst-vega-diagram {
  min-height: 1.5em;
  overflow-x: auto;
  font-family: var(--studio-editor-font-family, monospace);
  text-align: start;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-vega-view {
  display: block;
  white-space: normal;
  text-align: center;
}

#sphinx-myst-preview-content .myst-vega-view > svg {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
}

/* @implements_req SwRS-MDOKFSTUDIO-DIAG-020: the source is the document itself; it shows only when the chart fails. */
#sphinx-myst-preview-content details.myst-vega-source {
  display: none;
  margin-top: 0.75em;
  text-align: start;
}

#sphinx-myst-preview-content .myst-vega-source summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-vega-error {
  color: var(--studio-errorForeground, #f14c4c);
  text-align: start;
}

#sphinx-myst-preview-content .myst-vega-error > p {
  margin: 0 0 0.25em;
  font-style: italic;
}

#sphinx-myst-preview-content .myst-vega-error-details {
  margin-bottom: 0.5em;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-vega-error-details summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-vega-error-details pre {
  margin: 0.4em 0 0;
  padding: 0.5em 0.75em;
  overflow-x: auto;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-textCodeBlock-background);
  color: var(--studio-editor-foreground);
  font-family: var(--studio-editor-font-family, monospace);
  font-style: normal;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-plantuml-diagram {
  min-height: 1.5em;
  overflow-x: auto;
  font-family: var(--studio-editor-font-family, monospace);
  text-align: start;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-plantuml-image {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
}

#sphinx-myst-preview-content details.myst-plantuml-source {
  display: none;
  margin-top: 0.75em;
  text-align: start;
}

#sphinx-myst-preview-content .myst-plantuml-source summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
  font-size: 0.9em;
}

/* A source panel shows only when the figure fails to render: the render state of the diagram before
   it says so, in the preview and in the export, which copies the state. A sibling selector, not a
   :has() on the figure. */
#sphinx-myst-preview-content .myst-mermaid-diagram:is([data-render-state="error"], [data-render-state="unavailable"]) ~ details.myst-mermaid-source,
#sphinx-myst-preview-content .myst-plantuml-diagram:is([data-render-state="error"], [data-render-state="unavailable"]) ~ details.myst-plantuml-source,
#sphinx-myst-preview-content .myst-vega-diagram:is([data-render-state="error"], [data-render-state="unavailable"]) ~ details.myst-vega-source {
  display: block;
}

#sphinx-myst-preview-content .myst-plantuml-error {
  color: var(--studio-errorForeground, #f14c4c);
  font-style: italic;
}

/* Diagrams of registered kinds: one drawn image, the source and the error in place. */
#sphinx-myst-preview-content .myst-diagram {
  min-height: 1.5em;
  overflow-x: auto;
  font-family: var(--studio-editor-font-family, monospace);
  text-align: start;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content a.myst-diagram-file {
  display: block;
  color: inherit;
  text-decoration: none;
}

#sphinx-myst-preview-content :is(.myst-diagram-image, .myst-diagram > svg) {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
}

/* A floating figure takes the requested width itself, and its drawing fills it. */
#sphinx-myst-preview-content figure.myst-diagram-figure:is(.align-left, .align-right) .myst-diagram :is(img, svg)[data-okf-width] {
  width: 100%;
  height: auto;
}

#sphinx-myst-preview-content details.myst-diagram-source {
  display: none;
  margin-top: 0.75em;
  text-align: start;
}

#sphinx-myst-preview-content .myst-diagram-source summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
  font-size: 0.9em;
}

/* The source panel shows only when the diagram is not drawn: its render state says so, in the preview
   and in the export, which copies the state. A file diagram's state is inside the link before it. */
#sphinx-myst-preview-content .myst-diagram:is([data-render-state="error"], [data-render-state="unavailable"]) ~ details.myst-diagram-source,
#sphinx-myst-preview-content a.myst-diagram-file:has(> .myst-diagram:is([data-render-state="error"], [data-render-state="unavailable"])) ~ details.myst-diagram-source {
  display: block;
}

#sphinx-myst-preview-content .myst-diagram-error {
  color: var(--studio-errorForeground, #f14c4c);
  text-align: start;
}

#sphinx-myst-preview-content .myst-diagram-error > p {
  margin: 0 0 0.25em;
  font-style: italic;
}

#sphinx-myst-preview-content .myst-diagram-error-details {
  margin-bottom: 0.5em;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-diagram-error-details summary {
  color: var(--studio-descriptionForeground, inherit);
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-diagram-error-details pre {
  margin: 0.4em 0 0;
  padding: 0.5em 0.75em;
  overflow-x: auto;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-textCodeBlock-background);
  color: var(--studio-editor-foreground);
  font-family: var(--studio-editor-font-family, monospace);
  font-style: normal;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content .myst-diagram-file-message {
  color: var(--studio-errorForeground, #f14c4c);
  font-style: italic;
}

/* The field over a box or an arrow of a diagram whose text is edited, outside the content. */
[data-okf-diagram-text] {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  z-index: 1050;
}

[data-okf-diagram-text-field] {
  position: absolute;
  box-sizing: border-box;
}

[data-okf-diagram-text-field] > input {
  box-sizing: border-box;
  width: 100%;
  padding: 3px 6px;
  border: 1px solid var(--studio-focusBorder, #007fd4);
  background: var(--studio-input-background, var(--studio-editor-background, Field));
  color: var(--studio-input-foreground, var(--studio-editor-foreground, FieldText));
  font: inherit;
  text-align: center;
}

[data-okf-diagram-text-reason] {
  margin-top: 2px;
  padding: 3px 6px;
  border: 1px solid var(--studio-inputValidation-errorBorder, #be1100);
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Field));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground, FieldText));
  font-size: 0.9em;
}

[data-okf-diagram-text-reason][hidden] {
  display: none;
}


@media (forced-colors: active) {
  #sphinx-myst-preview-content .myst-diff-line-addition {
    border-inline-start-color: Highlight;
    background: Highlight;
    color: HighlightText;
  }

  #sphinx-myst-preview-content .myst-diff-line-deletion {
    border-inline-start-color: Mark;
    background: Mark;
    color: MarkText;
  }

  #sphinx-myst-preview-content :where(.myst-diff-line-addition, .myst-diff-line-deletion) :where(*) {
    color: inherit;
  }
}


/* A wide table scrolls inside its own box instead of widening the whole preview. */
#sphinx-myst-preview-content :where(table, .table-wrapper) {
  display: block;
  width: max-content;
  max-width: 100%;
  margin: 1.2em 0;
  border-collapse: collapse;
  overflow-x: auto;
}

/* A table that scrolls sideways keeps short identifiers whole and shades the overflow edges. */
#sphinx-myst-preview-content table[data-sphinx-table-overflow="true"] :where(th, td)[data-sphinx-short-cell="true"] {
  white-space: nowrap;
}

#sphinx-myst-preview-content table[data-sphinx-table-overflow="true"] {
  background:
    linear-gradient(to right, var(--studio-editor-background, Canvas) 30%, transparent) left center / 2rem 100% no-repeat local,
    linear-gradient(to left, var(--studio-editor-background, Canvas) 30%, transparent) right center / 2rem 100% no-repeat local,
    radial-gradient(farthest-side at 0 50%, color-mix(in srgb, var(--studio-editor-foreground, var(--studio-foreground, CanvasText)) 35%, transparent), transparent) left center / 1rem 100% no-repeat scroll,
    radial-gradient(farthest-side at 100% 50%, color-mix(in srgb, var(--studio-editor-foreground, var(--studio-foreground, CanvasText)) 35%, transparent), transparent) right center / 1rem 100% no-repeat scroll;
}

#sphinx-myst-preview-content :where(th, td) {
  padding: 0.4em 0.8em;
  border: 1px solid var(--sphinx-preview-border);
  text-align: start;
  vertical-align: top;
}

/* A column never narrows below 5em of text, so a table with many columns keeps whole words in its
   cells ("document", "parse") instead of breaking them letter by letter. A table that then no
   longer fits the column uses the wide-table behaviour (breakout in Auto, scroll otherwise). The
   frontmatter properties table sizes its own columns. In edit mode the larger cell minimum below
   (8em) wins. */
#sphinx-myst-preview-content table:not(.okf-properties) :where(th, td) {
  min-width: 5em;
}

/* A short identifier (one word, up to 24 characters) never splits inside a cell, wide table or not:
   the global overflow-wrap: anywhere would otherwise break "Coverage" or "OPS-1042" letter by letter
   when the columns are squeezed. The cell keeps the word whole, so the table grows and then breaks
   out in Auto or scrolls. */
#sphinx-myst-preview-content table :where(th, td)[data-sphinx-short-cell="true"] {
  white-space: nowrap;
}

#sphinx-myst-preview-content th {
  font-weight: 600;
}

/* The heading, the even rows and the hovered row are translucent tints of theme tokens: a VS Code
   theme is followed, and the overflow shading of a table that scrolls sideways shows through them.
   The tints sit on the row, under the cells, so the handles, the cell ring and the change bars stay
   above them. The frontmatter properties table keeps no background. */
#sphinx-myst-preview-content table:not(.okf-properties) th {
  background: color-mix(in srgb, var(--studio-focusBorder, Highlight) 24%, transparent);
  --okf-code-overlay: color-mix(in srgb, var(--studio-focusBorder, Highlight) 24%, transparent);
}

#sphinx-myst-preview-content table:not(.okf-properties) tbody tr:nth-child(even) {
  background: color-mix(in srgb, var(--studio-editor-foreground, CanvasText) 3%, transparent);
  --okf-code-overlay: color-mix(in srgb, var(--studio-editor-foreground, CanvasText) 3%, transparent);
}

#sphinx-myst-preview-content table:not(.okf-properties) tbody tr:hover {
  background: color-mix(in srgb, var(--studio-focusBorder, Highlight) 12%, transparent);
  --okf-code-overlay: color-mix(in srgb, var(--studio-focusBorder, Highlight) 12%, transparent);
}

#sphinx-myst-preview-content :where(th, td)[align="left"] { text-align: left; }
#sphinx-myst-preview-content :where(th, td)[align="center"] { text-align: center; }
#sphinx-myst-preview-content :where(th, td)[align="right"] { text-align: right; }
#sphinx-myst-preview-content table[align="center"] { margin-inline: auto; }
#sphinx-myst-preview-content table[align="right"] {
  margin-inline-start: auto;
  margin-inline-end: 0;
}

/* A {list-table} cell holds a paragraph: it adds no space of its own, so the rows are as tall as a pipe table's. */
#sphinx-myst-preview-content :where(th, td) > p:first-child { margin-top: 0; }
#sphinx-myst-preview-content :where(th, td) > p:last-child { margin-bottom: 0; }

/* A table with :widths: (a colgroup) fills the column and splits it by those widths. */
#sphinx-myst-preview-content table:has(> colgroup) {
  display: table;
  width: 100%;
}

/* The line is 1px, but the box is 25px tall (12px of padding on each side, painted transparent), so a
   click near the line lands on the rule and opens its editor. The margin gives the padding back. */
#sphinx-myst-preview-content hr {
  box-sizing: content-box;
  height: 1px;
  margin: calc(2em - 12px) 0;
  padding: 12px 0;
  border: 0;
  background: var(--sphinx-preview-border);
  background-clip: content-box;
}

#sphinx-myst-preview-content dt {
  margin-top: 1em;
  font-weight: 600;
}

#sphinx-myst-preview-content dd {
  margin: 0.3em 0 0 1.5em;
}

#sphinx-myst-preview-content :where(cite, .citation-reference, a.reference.internal) {
  font-style: normal;
}

/* Constructs that only a project-wide build can resolve, shown as inert placeholders. */
#sphinx-myst-preview-content .myst-unresolved {
  color: var(--studio-descriptionForeground, inherit);
}

#sphinx-myst-preview-content .myst-notebook-output {
  display: inline-block;
  max-width: 100%;
  padding: 0.1em 0.3em;
  border: 1px dashed var(--sphinx-preview-border);
  overflow-wrap: anywhere;
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-cite {
  padding: 0 0.15em;
  border-bottom: 1px dotted currentColor;
  cursor: help;
}

/* MyST {grid}: the column count follows the pane width (container queries), one column when narrow. */
#sphinx-myst-preview-content .myst-grid {
  container-type: inline-size;
  margin: 1.2em 0;
}

#sphinx-myst-preview-content .myst-grid-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1em;
}

#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-1 {
  grid-template-columns: repeat(1, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-2 {
  grid-template-columns: repeat(2, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-3 {
  grid-template-columns: repeat(3, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-4 {
  grid-template-columns: repeat(4, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-5 {
  grid-template-columns: repeat(5, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-6 {
  grid-template-columns: repeat(6, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-7 {
  grid-template-columns: repeat(7, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-8 {
  grid-template-columns: repeat(8, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-9 {
  grid-template-columns: repeat(9, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-10 {
  grid-template-columns: repeat(10, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-11 {
  grid-template-columns: repeat(11, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-12 {
  grid-template-columns: repeat(12, minmax(var(--myst-grid-track-min, 0px), 1fr));
}
#sphinx-myst-preview-content .myst-grid-row.myst-grid-xs-auto {
  grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
}
@container (min-width: 480px) {
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-1 {
    grid-template-columns: repeat(1, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-2 {
    grid-template-columns: repeat(2, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-3 {
    grid-template-columns: repeat(3, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-4 {
    grid-template-columns: repeat(4, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-5 {
    grid-template-columns: repeat(5, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-6 {
    grid-template-columns: repeat(6, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-7 {
    grid-template-columns: repeat(7, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-8 {
    grid-template-columns: repeat(8, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-9 {
    grid-template-columns: repeat(9, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-10 {
    grid-template-columns: repeat(10, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-11 {
    grid-template-columns: repeat(11, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-12 {
    grid-template-columns: repeat(12, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-sm-auto {
    grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
  }
}
@container (min-width: 640px) {
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-1 {
    grid-template-columns: repeat(1, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-2 {
    grid-template-columns: repeat(2, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-3 {
    grid-template-columns: repeat(3, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-4 {
    grid-template-columns: repeat(4, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-5 {
    grid-template-columns: repeat(5, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-6 {
    grid-template-columns: repeat(6, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-7 {
    grid-template-columns: repeat(7, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-8 {
    grid-template-columns: repeat(8, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-9 {
    grid-template-columns: repeat(9, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-10 {
    grid-template-columns: repeat(10, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-11 {
    grid-template-columns: repeat(11, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-12 {
    grid-template-columns: repeat(12, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-md-auto {
    grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
  }
}
@container (min-width: 800px) {
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-1 {
    grid-template-columns: repeat(1, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-2 {
    grid-template-columns: repeat(2, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-3 {
    grid-template-columns: repeat(3, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-4 {
    grid-template-columns: repeat(4, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-5 {
    grid-template-columns: repeat(5, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-6 {
    grid-template-columns: repeat(6, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-7 {
    grid-template-columns: repeat(7, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-8 {
    grid-template-columns: repeat(8, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-9 {
    grid-template-columns: repeat(9, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-10 {
    grid-template-columns: repeat(10, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-11 {
    grid-template-columns: repeat(11, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-12 {
    grid-template-columns: repeat(12, minmax(var(--myst-grid-track-min, 0px), 1fr));
  }
  #sphinx-myst-preview-content .myst-grid-row.myst-grid-lg-auto {
    grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
  }
}

#sphinx-myst-preview-content .myst-grid-item {
  min-width: 0;
}

#sphinx-myst-preview-content .myst-grid-item > :first-child {
  margin-top: 0;
}

#sphinx-myst-preview-content .myst-grid-item > :last-child {
  margin-bottom: 0;
}

#sphinx-myst-preview-content .myst-grid-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 6px;
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  --okf-code-overlay: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
  color: var(--studio-editor-foreground, inherit);
}

#sphinx-myst-preview-content .myst-grid-card-title {
  padding: 0.7em 1em 0;
  font-weight: 600;
}

#sphinx-myst-preview-content .myst-grid-card-header,
#sphinx-myst-preview-content .myst-grid-card-footer {
  padding: 0.5em 1em;
  border-color: var(--sphinx-preview-border);
  border-style: solid;
  border-width: 0;
  color: var(--studio-descriptionForeground, inherit);
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-grid-card-header {
  border-bottom-width: 1px;
}

#sphinx-myst-preview-content .myst-grid-card-footer {
  border-top-width: 1px;
}

#sphinx-myst-preview-content .myst-grid-card-body {
  flex: 1 1 auto;
  padding: 0.7em 1em;
}

#sphinx-myst-preview-content .myst-grid-card-body > :first-child,
#sphinx-myst-preview-content .myst-grid-card-header > :first-child,
#sphinx-myst-preview-content .myst-grid-card-footer > :first-child {
  margin-top: 0;
}

#sphinx-myst-preview-content .myst-grid-card-body > :last-child,
#sphinx-myst-preview-content .myst-grid-card-header > :last-child,
#sphinx-myst-preview-content .myst-grid-card-footer > :last-child {
  margin-bottom: 0;
}

/* The whole card is the click target of its link. */
#sphinx-myst-preview-content .myst-grid-card-link::after {
  content: "";
  position: absolute;
  inset: 0;
}

/* MyST standalone {card}: the grid card look, in the flow of the page. */
#sphinx-myst-preview-content .myst-card {
  margin: 1.2em 0;
}

/* MyST {tab-set}: a tab bar, one panel shown at a time. */
#sphinx-myst-preview-content .myst-tab-set {
  margin: 1.2em 0;
}

#sphinx-myst-preview-content .myst-tab-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2em;
  border-bottom: 1px solid var(--sphinx-preview-border);
}

#sphinx-myst-preview-content .myst-tab {
  margin: 0 0 -1px;
  padding: 0.45em 0.9em;
  border: 1px solid transparent;
  border-radius: 6px 6px 0 0;
  background: transparent;
  color: var(--studio-descriptionForeground, inherit);
  font: inherit;
  font-size: 0.95em;
  cursor: pointer;
}

#sphinx-myst-preview-content .myst-tab:hover {
  color: var(--studio-editor-foreground, inherit);
}

#sphinx-myst-preview-content .myst-tab[aria-selected="true"] {
  border-color: var(--sphinx-preview-border);
  border-bottom-color: var(--studio-editor-background, Canvas);
  color: var(--studio-editor-foreground, inherit);
  font-weight: 600;
}

#sphinx-myst-preview-content .myst-tab:focus-visible {
  outline: 2px solid var(--studio-focusBorder, currentColor);
  outline-offset: -2px;
}

#sphinx-myst-preview-content .myst-tab-panel {
  padding: 0.8em 1em;
  border: 1px solid var(--sphinx-preview-border);
  border-top: 0;
  border-radius: 0 0 6px 6px;
}

#sphinx-myst-preview-content .myst-tab-panel[hidden] {
  display: none;
}

#sphinx-myst-preview-content .myst-tab-panel > :first-child {
  margin-top: 0;
}

#sphinx-myst-preview-content .myst-tab-panel > :last-child {
  margin-bottom: 0;
}

/* MyST {toctree}: a list of links to the referenced documents. */
#sphinx-myst-preview-content .myst-toctree {
  margin: 1.2em 0;
}

#sphinx-myst-preview-content .myst-toctree-hidden {
  display: none;
}

#sphinx-myst-preview-content .myst-toctree-caption {
  margin: 0 0 0.4em;
  font-size: 0.85em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--studio-descriptionForeground, inherit);
}

#sphinx-myst-preview-content .myst-toctree-list {
  margin: 0;
  padding-left: 1.4em;
}

#sphinx-myst-preview-content .myst-toctree-missing {
  border-bottom: 1px dashed var(--studio-charts-orange, #d18616);
  color: var(--studio-charts-orange, #d18616);
  cursor: help;
}

#sphinx-myst-preview-content .myst-toctree-missing::before {
  content: "\\26A0\\FE0E\\00A0";
}

#sphinx-myst-preview-content .myst-directive {
  margin: 1.2em 0;
  padding: 0.6em 0.9em;
  border: 1px dashed var(--sphinx-preview-border);
  background: var(--studio-textBlockQuote-background, rgba(128, 128, 128, 0.08));
}

#sphinx-myst-preview-content .myst-directive-name {
  margin: 0;
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.9em;
}

#sphinx-myst-preview-content .myst-directive pre {
  margin: 0.5em 0 0;
  white-space: pre-wrap;
}

#sphinx-myst-preview-content :where(.math-inline, .math-display) {
  font-family: var(--studio-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
}

#sphinx-myst-preview-content .math-display {
  margin: 1em 0;
  text-align: center;
}

/* The hover detail of a chart mark: the legend label size (0.93em of the body), the editor colours. */
.myst-vega-tooltip {
  position: fixed;
  z-index: 1070;
  box-sizing: border-box;
  max-width: min(32em, 90vw);
  padding: 4px 8px;
  border: 1px solid var(--sphinx-preview-border);
  border-radius: 4px;
  background: var(--studio-editor-background);
  color: var(--studio-editor-foreground);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  font-family: var(--sphinx-preview-font);
  font-size: 0.93em;
  line-height: 1.35;
  pointer-events: none;
  overflow-wrap: anywhere;
}

.myst-vega-tooltip[hidden] {
  display: none;
}

.myst-vega-tooltip-key {
  margin-inline-end: 0.5em;
  color: var(--studio-descriptionForeground);
}

.myst-vega-tooltip-value {
  font-weight: bold;
}

html[data-sphinx-preview-theme-mode="dark"] .myst-vega-tooltip,
html[data-sphinx-preview-theme-mode="current"] body:is(.vscode-dark, .vscode-high-contrast) .myst-vega-tooltip {
  border-color: var(--studio-descriptionForeground);
}

#sphinx-myst-preview-content figure.myst-svg-figure {
  --surface: var(--studio-textCodeBlock-background, var(--studio-editorWidget-background, transparent));
  --background: var(--studio-textCodeBlock-background, var(--studio-editorWidget-background, transparent));
  --bg: var(--studio-textCodeBlock-background, var(--studio-editorWidget-background, transparent));
  --border: var(--studio-panel-border, var(--studio-widget-border, currentColor));
  --text: var(--studio-editor-foreground, currentColor);
  --foreground: var(--studio-editor-foreground, currentColor);
  --fg: var(--studio-editor-foreground, currentColor);
  --muted: var(--studio-descriptionForeground, currentColor);
  --accent: var(--studio-textLink-foreground, currentColor);
  --primary: var(--studio-textLink-foreground, currentColor);
  --red: var(--studio-charts-red, currentColor);
  --green: var(--studio-charts-green, currentColor);
  --blue: var(--studio-charts-blue, currentColor);
  --orange: var(--studio-charts-orange, currentColor);
  margin: 1em 0;
  color: var(--studio-editor-foreground, inherit);
  text-align: center;
}

#sphinx-myst-preview-content figure.myst-svg-figure > svg {
  display: block;
  max-width: 100%;
  height: auto;
  margin-inline: auto;
  overflow: hidden;
}

#sphinx-myst-preview-content .okf-frontmatter-value {
  font: inherit;
  color: inherit;
}

#sphinx-myst-preview-content code.okf-frontmatter-missing {
  color: var(--studio-foreground, inherit);
  background: color-mix(in srgb, var(--studio-editorWarning-foreground, var(--studio-charts-yellow, #b89500)) 18%, transparent);
  border-bottom: 2px dashed var(--studio-editorWarning-foreground, var(--studio-charts-yellow, #b89500));
}

/* The card being edited keeps room for its text box; the other cards of the row give way. */
#sphinx-myst-preview-content .myst-grid-row:has(.myst-grid-item .sphinx-preview-block-editor) {
  --myst-grid-track-min: auto;
}

#sphinx-myst-preview-content .myst-grid-item:has(.sphinx-preview-block-editor) {
  min-width: 24em;
}

/* The palette may leave the card: it must not be clipped by the card's rounded border. */
#sphinx-myst-preview-content .myst-grid-card:has(.sphinx-preview-block-editor-host) {
  overflow: visible;
}

#sphinx-myst-preview-content .myst-grid-card .sphinx-preview-block-editor {
  min-width: min(100%, 18em);
}

/* In a card the palette stays in the flow, above the text box (a stuck bar would ride down over it),
   so the frame needs no room for a bar that rides down. */
#sphinx-myst-preview-content .myst-grid-card .sphinx-preview-block-editor-host > .sphinx-preview-edit-palette {
  position: relative;
  inset-block-start: auto;
  z-index: 3;
  max-width: min(100cqw, calc(100% + 4em));
  max-height: min(9em, 30vh);
  margin: 0 0 4px;
}

#sphinx-myst-preview-content .myst-grid-card .sphinx-preview-block-editor-host > .sphinx-preview-edit-palette:not(:has(> .sphinx-preview-edit-palette-menu)) {
  overflow-y: auto;
}

#sphinx-myst-preview-content .myst-grid-card .sphinx-preview-block-editor-host > .sphinx-preview-block-editor {
  margin-top: 0;
}

#sphinx-myst-preview-content .admonition:has(.sphinx-preview-block-editor-host) {
  overflow: visible;
}

:is(blockquote, aside, details, figure, dd, li, .myst-card, .myst-grid-item, .admonition) > .sphinx-preview-blank-lines {
  box-sizing: border-box;
  width: auto;
  min-width: 0;
  max-width: 100%;
  margin-left: 0;
  margin-right: 0;
}

:is(blockquote, aside, details, figure, dd, li, .myst-card, .myst-grid-item, .admonition) > .sphinx-preview-blank-lines:first-child {
  margin-top: 0.3em;
}

:is(blockquote, aside, details, figure, dd, li, .myst-card, .myst-grid-item, .admonition) > .sphinx-preview-blank-lines:last-child {
  margin-bottom: 0.3em;
}

/* Dark background (preview.codeBlocks.darkBackground, on by default): every code block is a Dark+
   editor surface in every preview theme. Inline code keeps its own look. */
html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) {
  border-color: rgba(255, 255, 255, 0.14);
  background: #1e1e1e;
  color: #d4d4d4;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) .myst-code-filename {
  color: #9d9d9d;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) {
  padding: 0.9em 0;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) .myst-code-filename {
  padding-inline: 1em;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) .myst-code-line-emphasized {
  background: rgba(255, 255, 255, 0.14);
  --okf-code-tint: rgba(255, 255, 255, 0.14);
}

/* The passage of a review comment in a code block: an amber underline, and a tint only where it
   keeps the 4.5:1 contrast of the token colours (no lighter than the dark code background, no
   darker than a light one). The text-highlight colour of the host would not keep it. */
#sphinx-myst-preview-content pre mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"]) {
  background: transparent;
  text-decoration: underline 2px var(--studio-editorWarning-foreground, #cca700);
  text-underline-offset: 3px;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"]) {
  background: #2a1a00;
}

html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"]),
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"]),
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"]) {
  background: #fff1b8;
}

/* Token colours and font styles. */
#sphinx-myst-preview-content code.shiki .shk-italic { font-style: italic; }
#sphinx-myst-preview-content code.shiki .shk-bold { font-weight: 700; }
#sphinx-myst-preview-content code.shiki .shk-underline { text-decoration: underline; }
#sphinx-myst-preview-content code.shiki .shk-strike { text-decoration: line-through; }
#sphinx-myst-preview-content code.shiki .sd-4ec9b0 { color: #4ec9b0; }
#sphinx-myst-preview-content code.shiki .sd-4fc1ff { color: #4fc1ff; }
#sphinx-myst-preview-content code.shiki .sd-569cd6 { color: #569cd6; }
#sphinx-myst-preview-content code.shiki .sd-6796e6 { color: #6796e6; }
#sphinx-myst-preview-content code.shiki .sd-6a9955 { color: #6a9955; }
#sphinx-myst-preview-content code.shiki .sd-8080c0 { color: #8080c0; }
#sphinx-myst-preview-content code.shiki .sd-8082a8 { color: #8082a8; }
#sphinx-myst-preview-content code.shiki .sd-858585 { color: #858585; }
#sphinx-myst-preview-content code.shiki .sd-9cdcfe { color: #9cdcfe; }
#sphinx-myst-preview-content code.shiki .sd-b5cea8 { color: #b5cea8; }
#sphinx-myst-preview-content code.shiki .sd-c586c0 { color: #c586c0; }
#sphinx-myst-preview-content code.shiki .sd-c8c8c8 { color: #c8c8c8; }
#sphinx-myst-preview-content code.shiki .sd-ce9178 { color: #ce9178; }
#sphinx-myst-preview-content code.shiki .sd-d16969 { color: #d16969; }
#sphinx-myst-preview-content code.shiki .sd-d4d4d4 { color: #d4d4d4; }
#sphinx-myst-preview-content code.shiki .sd-d7ba7d { color: #d7ba7d; }
#sphinx-myst-preview-content code.shiki .sd-dcdcaa { color: #dcdcaa; }
#sphinx-myst-preview-content code.shiki .sd-f44747 { color: #f44747; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-000000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-000000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-000000 { color: #000000; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-000080,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-000080,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-000080 { color: #000080; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-0000ff,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-0000ff,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-0000ff { color: #0000ff; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-001080,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-001080,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-001080 { color: #001080; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-0069b5,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-0069b5,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-0069b5 { color: #0069b5; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-007800,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-007800,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-007800 { color: #007800; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-0451a5,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-0451a5,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-0451a5 { color: #0451a5; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-08764d,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-08764d,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-08764d { color: #08764d; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-217087,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-217087,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-217087 { color: #217087; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-795e26,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-795e26,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-795e26 { color: #795e26; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-800000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-800000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-800000 { color: #800000; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-811f3f,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-811f3f,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-811f3f { color: #811f3f; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-9f5050,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-9f5050,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-9f5050 { color: #9f5050; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-a31515,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-a31515,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-a31515 { color: #a31515; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-ac00d7,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-ac00d7,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-ac00d7 { color: #ac00d7; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-c12e2e,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-c12e2e,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-c12e2e { color: #c12e2e; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-ce0000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-ce0000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-ce0000 { color: #ce0000; }
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="cream"] #sphinx-myst-preview-content code.shiki .sl-d10000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="white"] #sphinx-myst-preview-content code.shiki .sl-d10000,
html[data-okf-code-dark-background="false"][data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) #sphinx-myst-preview-content code.shiki .sl-d10000 { color: #d10000; }

/* Line numbers (preview.codeBlocks.lineNumbers, on by default): a block of two lines or more is
   numbered; the MyST :linenos: option numbers it whatever the setting says. The number is
   generated content, so neither a selection nor the copy button picks it up. */
#sphinx-myst-preview-content code[data-myst-line-numbers="true"] .myst-code-line,
html:not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content code[data-myst-auto-numbers="true"] .myst-code-line {
  padding-inline-start: 4ch;
}

#sphinx-myst-preview-content code[data-myst-line-numbers="true"][data-myst-line-digits="4"] .myst-code-line,
html:not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content code[data-myst-auto-numbers="true"][data-myst-line-digits="4"] .myst-code-line {
  padding-inline-start: 5ch;
}

#sphinx-myst-preview-content code[data-myst-line-numbers="true"] .myst-code-line::before,
html:not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content code[data-myst-auto-numbers="true"] .myst-code-line::before {
  position: absolute;
  inset-inline-start: 0;
  width: 3ch;
  color: var(--studio-descriptionForeground, #808080);
  content: attr(data-line-number);
  text-align: end;
  user-select: none;
  -webkit-user-select: none;
}

#sphinx-myst-preview-content code[data-myst-line-numbers="true"][data-myst-line-digits="4"] .myst-code-line::before,
html:not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content code[data-myst-auto-numbers="true"][data-myst-line-digits="4"] .myst-code-line::before {
  width: 4ch;
}

/* A diff block has no padding of its own (its lines run edge to edge); on the dark background the
   lines carry the inset instead. */
html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) .myst-code-line {
  padding-inline: 1em;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) code[data-myst-line-numbers="true"] .myst-code-line,
html:not([data-okf-code-dark-background="false"]):not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line {
  padding-inline-start: calc(1em + 4ch);
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) code[data-myst-line-numbers="true"] .myst-code-line::before,
html:not([data-okf-code-dark-background="false"]):not([data-okf-code-line-numbers="false"]) #sphinx-myst-preview-content pre.myst-code-block-diff:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line::before {
  inset-inline-start: 1em;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) code[data-myst-line-numbers="true"] .myst-code-line::before,
html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line::before {
  color: #9d9d9d;
}

/* The right margin of a code block (1em), at every horizontal scroll position. A scroll box clips at
   its border, not at its padding, so a cover the colour of the block is held against the right
   border, over the right padding: the text goes under it, and at the end of the scroll the longest
   line stops against it. The second column of the grid is the room a long line takes beyond the
   block, so that one cover spans the whole height of the block and nothing else of it moves. The file
   name spans both columns: held in the first one, it would widen a block that shrinks to its content
   (a table cell, a flex item). A name wider than a block that scrolls therefore stays on one line and
   goes under the cover too. */
:where(#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)):where(:not([hidden])) {
  display: grid;
  grid-template-columns: 100% auto;
  align-content: start;
}

:where(#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)) > .myst-code-filename {
  grid-column: 1 / -1;
  grid-row: 1;
}

:where(#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)) > code {
  grid-column: 1 / -1;
  grid-row: 2;
}

#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)::after {
  content: "";
  grid-column: 1 / -1;
  grid-row: 1 / 3;
  justify-self: end;
  position: sticky;
  right: -1em;
  width: 1em;
  margin-right: -1em;
  background: linear-gradient(var(--okf-code-surface), var(--okf-code-surface)), linear-gradient(var(--okf-code-overlay, transparent), var(--okf-code-overlay, transparent)), linear-gradient(var(--okf-code-container, transparent), var(--okf-code-container, transparent)), var(--studio-editor-background, Canvas);
  pointer-events: none;
}

/* A diff block has no right padding: its cover is at its edge and its lines end with the margin. */
#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff {
  isolation: isolate;
}

#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff::after {
  right: 0;
  margin-right: 0;
}

#sphinx-myst-preview-content .myst-code-block-diff .myst-code-line {
  padding-inline-end: 1em;
}

/* The lines of a diff block are coloured to the border: the cover of a coloured line takes its colour. */
#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff .myst-code-line:is(.myst-diff-line-addition, .myst-diff-line-deletion, .myst-code-line-emphasized)::after {
  content: "";
  display: block;
  position: sticky;
  right: 0;
  z-index: 1;
  width: 1em;
  height: 1.45em;
  margin: -1.45em -1em 0 auto;
  background: linear-gradient(var(--okf-code-tint, transparent), var(--okf-code-tint, transparent)), linear-gradient(var(--okf-code-surface), var(--okf-code-surface)), linear-gradient(var(--okf-code-overlay, transparent), var(--okf-code-overlay, transparent)), linear-gradient(var(--okf-code-container, transparent), var(--okf-code-container, transparent)), var(--studio-editor-background, Canvas);
  pointer-events: none;
}

#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre) {
  --okf-code-surface: var(--studio-textCodeBlock-background, rgba(128, 128, 128, 0.15));
}

#sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff {
  --okf-code-surface: transparent;
}

html:not([data-okf-code-dark-background="false"]) #sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre) {
  --okf-code-surface: #1e1e1e;
}

@media (forced-colors: active) {
  #sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)::after,
  #sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff .myst-code-line:is(.myst-diff-line-addition, .myst-diff-line-deletion, .myst-code-line-emphasized)::after {
    background: Canvas;
  }

  #sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff .myst-code-line.myst-diff-line-addition::after {
    background: Highlight;
  }

  #sphinx-myst-preview-content pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre).myst-code-block-diff .myst-code-line.myst-diff-line-deletion::after {
    background: Mark;
  }
}

/* OKF frontmatter properties table (Obsidian-like, 2 or 3 columns). Lean:
   no outer border, no backgrounds, all cells transparent except the title.
   Id-scoped so it outranks the preview-wide :where() font reset above. */
#sphinx-myst-preview-content [data-okf-properties] .okf-properties td,
#sphinx-myst-preview-content [data-okf-properties] .okf-properties th {
  font-size: inherit;
  line-height: var(--sphinx-preview-line-height);
}

[data-okf-properties] .okf-properties-title {
  display: block;
  margin: 0.75em 0 0.5em;
  padding: 0;
  font-family: inherit;
  font-size: 1em;
  font-weight: 600;
  background: none;
  color: var(--studio-descriptionForeground, #6e6e6e);
}

[data-okf-properties] [data-okf-badge] {
  margin-inline-start: 0.5em;
  font-size: 0.85em;
  font-weight: normal;
  color: inherit;
}

[data-okf-properties] button[data-okf-badge] {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.85em;
  font-weight: normal;
  color: inherit;
  cursor: pointer;
}

[data-okf-properties] [data-okf-badge]:focus-visible {
  outline: 1px solid var(--studio-focusBorder, currentColor);
  outline-offset: 2px;
}

#sphinx-myst-preview-content [data-okf-properties] [data-okf-issue-highlight="true"] {
  outline: 2px solid var(--studio-errorForeground, #f14c4c);
  outline-offset: -2px;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-properties {
  display: table;
  width: 100%;
  border-collapse: collapse;
  background: none;
}

@media (max-width: 640px) {
  #sphinx-myst-preview-content,
  #sphinx-myst-preview-content [data-okf-properties] {
    min-width: 0;
    max-width: 100%;
  }

  #sphinx-myst-preview-content [data-okf-properties] .okf-properties {
    table-layout: fixed;
  }

  #sphinx-myst-preview-content [data-okf-properties] .okf-properties th,
  #sphinx-myst-preview-content [data-okf-properties] .okf-properties td,
  #sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link,
  #sphinx-myst-preview-content [data-okf-properties] .okf-type-label {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  #sphinx-myst-preview-content [data-okf-properties] .okf-name-cell {
    min-width: 0;
    max-width: 100%;
    flex-wrap: wrap;
  }

  #sphinx-myst-preview-content [data-okf-properties] .okf-link-with-details {
    flex-wrap: wrap;
  }
}

[data-okf-properties] .okf-properties th {
  text-align: left;
  vertical-align: top;
  font-weight: 500;
  padding: 0.25em 0.5em;
  border: none;
  background: none;
}

[data-okf-properties] .okf-properties td {
  padding: 0.25em 0.5em;
  border: none;
  background: none;
}

/* The key column fits its keys (CR 109): a key never breaks inside a word, the column takes the
   width of the longest key up to 40% of the table, a longer key ends with an ellipsis (a key of
   more than 24 characters carries its full name as tooltip), the header label "Names" stays whole and the value column wraps in the
   rest. The preview-wide overflow-wrap: anywhere would otherwise shrink the column to one letter.
   The section is the size container that 40cqw measures (a table box cannot be one). */
[data-okf-properties] {
  container-type: inline-size;
}

[data-okf-properties] .okf-properties tbody th[scope="row"]:not([colspan]) {
  width: 1%;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-properties tbody th:not([colspan]) .okf-name-cell {
  max-width: calc(40cqw - 2em);
}

#sphinx-myst-preview-content [data-okf-properties] .okf-properties .okf-name-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow-wrap: normal;
}

/* The key column is as wide as its longest key, which can be shorter than the "Names" label of the
   header: the label never breaks inside the word either. */
#sphinx-myst-preview-content [data-okf-properties] .okf-properties thead th:first-child {
  white-space: nowrap;
  overflow-wrap: normal;
}

[data-okf-properties] .okf-properties-docs th,
[data-okf-properties] .okf-properties-docs td.okf-doc {
  color: var(--studio-descriptionForeground, inherit);
}

[data-okf-properties] .okf-properties-docs th {
  white-space: nowrap;
}

/* Description cells: smaller text than name/value, but a consistent header. */
#sphinx-myst-preview-content [data-okf-properties] td.okf-doc {
  font-size: 0.88em;
  line-height: 1.45;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-missing-required {
  margin: 0.5em 0 0;
  color: var(--studio-errorForeground, #f14c4c);
  font-size: 0.9em;
  font-weight: 600;
}

/* Issues. A whole-document error or warning row spans the table and wraps its message. It takes the
   colour of its severity on a tinted background of it, and so does the name cell of a field row with
   an error or a warning, whose value gets a wavy underline in that colour (the value text keeps its
   own colour). Info rows keep the plain look. The key column keeps its wrapping rules.
   The --sphinx-preview-issue-* colours are set by the Dark, White and Cream palettes only
   (pageChromeStyles): in the Current mode the field rows and the warning rows read the theme tokens. */
#sphinx-myst-preview-content [data-okf-properties] .okf-info-row.okf-error th,
#sphinx-myst-preview-content [data-okf-properties] .okf-info-row.okf-warning th {
  white-space: normal;
  overflow-wrap: anywhere;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-info-row.okf-error th {
  color: var(--studio-errorForeground, #f14c4c);
  background: var(--studio-inputValidation-errorBackground, rgba(235, 80, 80, 0.12));
}

#sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field].okf-error > th {
  color: var(--studio-errorForeground, #f14c4c);
  background: var(--sphinx-preview-issue-error-background, var(--studio-inputValidation-errorBackground, rgba(235, 80, 80, 0.12)));
}

#sphinx-myst-preview-content [data-okf-properties] .okf-info-row.okf-warning th,
#sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field].okf-warning > th {
  color: var(--sphinx-preview-issue-warning, var(--studio-editorWarning-foreground, #bf8803));
  /* Fallback first: an engine without color-mix() drops the second declaration. */
  background: rgba(191, 136, 3, 0.14);
  background: color-mix(in srgb, var(--sphinx-preview-issue-warning, var(--studio-editorWarning-foreground, #bf8803)) 14%, transparent);
}

/* The severity background above is set under an id, so it outranks the hover highlight of the edit
   cells: a marked name cell takes the same highlight under the pointer and keeps its text colour. */
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field].okf-error > th[data-okf-edit-cell]:hover,
html[data-sphinx-preview-edit-mode="on"] #sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field].okf-warning > th[data-okf-edit-cell]:hover {
  background: var(--studio-list-hoverBackground, rgba(128, 128, 128, 0.12));
}

#sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field] > td.okf-error {
  text-decoration: underline wavy var(--studio-errorForeground, #f14c4c);
  text-underline-offset: 0.2em;
}

#sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field] > td.okf-warning {
  text-decoration: underline wavy var(--sphinx-preview-issue-warning, var(--studio-editorWarning-foreground, #bf8803));
  text-underline-offset: 0.2em;
}

/* The underline marks the value shown: the cell would draw it on the open editor and its menu too. */
#sphinx-myst-preview-content [data-okf-properties] tr[data-okf-field] > td[data-okf-editing="true"] {
  text-decoration: none;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-properties thead th {
  font-size: 0.9em;
  font-weight: 600;
  color: var(--studio-descriptionForeground, inherit);
  border-bottom: 1px solid var(--sphinx-preview-border);
  padding-bottom: 0.4em;
  background: rgba(128, 128, 128, 0.12);
}

#sphinx-myst-preview-content [data-okf-properties] .okf-properties thead th:last-child {
  /* Keep the header labels aligned with the shrunken description column. */
  font-size: 0.88em;
}

html[data-okf-descriptions-collapsed="true"] #sphinx-myst-preview-content [data-okf-properties] .okf-properties-docs thead th:last-child,
html[data-okf-descriptions-collapsed="true"] #sphinx-myst-preview-content [data-okf-properties] .okf-properties-docs tbody td.okf-doc {
  display: none;
}

[data-okf-properties] .okf-column-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 24px;
}

[data-okf-properties] .okf-description-restore {
  display: none;
}

html[data-okf-descriptions-collapsed="true"] [data-okf-properties] .okf-description-restore {
  display: inline-flex;
}

[data-okf-description-toggle] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  vertical-align: middle;
}

[data-okf-description-toggle]:hover {
  background: var(--studio-list-hoverBackground, rgba(128, 128, 128, 0.12));
}

[data-okf-description-toggle] .okf-description-expand,
html[data-okf-descriptions-collapsed="true"] .okf-description-collapse {
  display: none;
}

html[data-okf-descriptions-collapsed="true"] [data-okf-description-toggle] .okf-description-expand {
  display: inline;
}

/* The frontmatter toggle sits beside the title; it points down (\u25BC) when expanded and right (\u25B6) when collapsed. */
[data-okf-frontmatter-toggle] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: 0;
  margin-inline-start: 0.5em;
  padding: 0;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font-size: 1em;
  cursor: pointer;
  vertical-align: middle;
}

[data-okf-frontmatter-toggle]:hover {
  background: var(--studio-list-hoverBackground, rgba(128, 128, 128, 0.12));
}

[data-okf-frontmatter-toggle] .okf-frontmatter-expand,
html[data-okf-frontmatter-collapsed="true"] .okf-frontmatter-collapse {
  display: none;
}

html[data-okf-frontmatter-collapsed="true"] [data-okf-frontmatter-toggle] .okf-frontmatter-expand {
  display: inline;
}

/* The header stays; the table and the missing-required note fold away. */
html[data-okf-frontmatter-collapsed="true"] #sphinx-myst-preview-content [data-okf-properties] .okf-properties,
html[data-okf-frontmatter-collapsed="true"] #sphinx-myst-preview-content [data-okf-properties] .okf-missing-required {
  display: none;
}

/* Type icon at the left of the name cell; a fixed-width slot keeps every
   field name vertically aligned even for unknown or missing types. */
#sphinx-myst-preview-content [data-okf-properties] .okf-name-cell {
  display: inline-flex;
  align-items: center;
  gap: 0.45em;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-type-label {
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.84em;
  font-weight: 400;
  white-space: nowrap;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-display {
  display: block;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-preview {
  display: grid;
  gap: 0.08em;
  margin: 0;
  padding: 0;
  list-style: none;
  font: inherit;
  line-height: inherit;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-preview li {
  position: relative;
  padding-inline-start: 1em;
  overflow-wrap: anywhere;
  font: inherit;
  line-height: inherit;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-preview li::before {
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  color: var(--studio-descriptionForeground, GrayText);
  content: "-";
  font-weight: 600;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-more,
#sphinx-myst-preview-content [data-okf-properties] .okf-list-empty {
  color: var(--studio-descriptionForeground, GrayText);
  font-size: 0.88em;
}

.sphinx-preview-link-tooltip {
  position: fixed;
  z-index: 10000;
  box-sizing: border-box;
  width: max-content;
  max-width: min(480px, calc(100vw - 16px));
  padding: 8px 10px;
  border: 1px solid var(--studio-editorHoverWidget-border, var(--studio-widget-border, #808080));
  border-radius: 3px;
  background: var(--studio-editorHoverWidget-background, var(--studio-editor-background, #f3f3f3));
  color: var(--studio-editorHoverWidget-foreground, var(--studio-editor-foreground, #333333));
  box-shadow: 0 2px 8px var(--studio-widget-shadow, rgba(0, 0, 0, 0.2));
  font-family: var(--studio-font-family, sans-serif);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  overflow: auto;
  pointer-events: none;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link {
  border-bottom: 1px solid currentColor;
  cursor: pointer;
  text-decoration: none;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-with-details {
  display: flex;
  align-items: baseline;
  gap: 0.6em;
  min-width: 0;
  max-width: 100%;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-excerpt,
#sphinx-myst-preview-content [data-okf-properties] .okf-link-line {
  color: var(--studio-descriptionForeground, GrayText);
  font-style: italic;
  font-size: 0.9em;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-line {
  flex: none;
  white-space: nowrap;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-excerpt {
  flex: 1;
  width: 0;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-invalid {
  border-bottom-style: wavy;
  color: var(--studio-errorForeground, #f14c4c);
  cursor: help;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-unavailable {
  border-bottom-style: dotted;
  color: var(--studio-descriptionForeground, GrayText);
  cursor: help;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending {
  border-bottom: 0;
}

/* The pending link is an anchor so that it can be followed, but it keeps the look it had as plain
   text: the cell's colour for its text, underline and spinner, in every theme and state (an anchor
   takes the link colour of the page and of the host's webview styles, and an outline on mouse
   focus). Only the keyboard focus ring below is new. */
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending,
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:link,
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:visited,
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:hover,
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:active,
#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:focus {
  color: inherit;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link.okf-link-pending:focus:not(:focus-visible) {
  outline: none;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-pending-text {
  border-bottom: 1px solid currentColor;
  text-decoration: none;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-link-spinner {
  display: inline-block;
  width: 0.72em;
  height: 0.72em;
  margin-inline-start: 0.35em;
  border: 0.12em solid currentColor;
  border-inline-end-color: transparent;
  border-radius: 50%;
  vertical-align: -0.08em;
  animation: okf-link-spin 0.7s linear infinite;
  text-decoration: none;
}

@keyframes okf-link-spin {
  to { transform: rotate(360deg); }
}

#sphinx-myst-preview-content [data-okf-properties] .okf-frontmatter-link:focus-visible {
  outline: 1px solid var(--studio-focusBorder, currentColor);
  outline-offset: 2px;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-list-more {
  display: inline-block;
  margin-top: 0.1em;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-type-icon {
  flex: 0 0 1em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1em;
  height: 1em;
  line-height: 1;
  overflow: hidden;
  color: var(--studio-descriptionForeground, inherit);
  opacity: 0.85;
}

#sphinx-myst-preview-content [data-okf-properties] .okf-type-icon svg {
  display: block;
  width: 1em;
  height: 1em;
  min-width: 1em;
  min-height: 1em;
  max-width: 1em;
  max-height: 1em;
}

/*
 * Motion (CR 046): short, opacity-led effects that never move the layout.
 * - Editors, bars and menus appear softly (@starting-style), only after a pointer or key press:
 *   the runtime sets data-sphinx-preview-motion="on" then and takes it back for a content patch,
 *   so a page that loads, restores an editor or follows the editor's scrolling shows no motion.
 * - A block an editor gives back fades back in (data-sphinx-preview-edit-closed).
 * - A theme switch from the toolbar fades the colours (data-sphinx-preview-theme-switching).
 * - Blocks an outside change or an undo updated glow once (data-sphinx-preview-updated).
 * The table bar never transitions transform: it moves with transform while its table scrolls.
 * prefers-reduced-motion: reduce turns every one of them off (end of this section).
 */
:root {
  --sphinx-preview-motion-fast: 120ms;
  --sphinx-preview-motion: 160ms;
  --sphinx-preview-motion-theme: 200ms;
  --sphinx-preview-motion-glow: 600ms;
  --sphinx-preview-motion-ease: cubic-bezier(0.2, 0, 0, 1);
}

html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-block-editor, .sphinx-preview-table-cell-editor, [data-okf-frontmatter-editor]) {
  transition: opacity var(--sphinx-preview-motion) var(--sphinx-preview-motion-ease);
}

html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-edit-palette, .sphinx-preview-table-menu, .sphinx-preview-frontmatter-menu) {
  transition: opacity var(--sphinx-preview-motion-fast) var(--sphinx-preview-motion-ease);
}

html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-edit-palette-menu, .sphinx-preview-slash-menu, .sphinx-preview-frontmatter-picker) {
  transition: opacity var(--sphinx-preview-motion-fast) var(--sphinx-preview-motion-ease),
    translate var(--sphinx-preview-motion-fast) var(--sphinx-preview-motion-ease);
}

@starting-style {
  html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-block-editor, .sphinx-preview-table-cell-editor, [data-okf-frontmatter-editor]) {
    opacity: 0.35;
  }

  html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-edit-palette, .sphinx-preview-table-menu, .sphinx-preview-frontmatter-menu) {
    opacity: 0;
  }

  html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-edit-palette-menu, .sphinx-preview-slash-menu, .sphinx-preview-frontmatter-picker) {
    opacity: 0;
    translate: 0 -3px;
  }
}

[data-sphinx-preview-edit-closed="true"] {
  animation: sphinx-preview-edit-closed var(--sphinx-preview-motion) var(--sphinx-preview-motion-ease);
}

@keyframes sphinx-preview-edit-closed {
  from { opacity: 0.35; }
}

html[data-sphinx-preview-theme-switching="true"],
html[data-sphinx-preview-theme-switching="true"] body,
html[data-sphinx-preview-theme-switching="true"] body * {
  transition: background-color var(--sphinx-preview-motion-theme) ease,
    color var(--sphinx-preview-motion-theme) ease,
    border-color var(--sphinx-preview-motion-theme) ease,
    outline-color var(--sphinx-preview-motion-theme) ease,
    fill var(--sphinx-preview-motion-theme) ease,
    stroke var(--sphinx-preview-motion-theme) ease;
}

/* A translucent wash of the focus colour: the text stays readable on every theme mode, and the
   block's own background (code, tables, callouts) comes back as the glow fades. */
#sphinx-myst-preview-content [data-sphinx-preview-updated="true"] {
  --sphinx-preview-update-glow: color-mix(in srgb, var(--studio-focusBorder, Highlight) 24%, transparent);
  animation: sphinx-preview-update-glow var(--sphinx-preview-motion-glow) ease-out;
}

@keyframes sphinx-preview-update-glow {
  from {
    background-color: var(--sphinx-preview-update-glow);
    box-shadow: 0 0 0 4px var(--sphinx-preview-update-glow);
  }
}

@media (prefers-reduced-motion: reduce) {
  html[data-sphinx-preview-motion="on"] :is(.sphinx-preview-block-editor, .sphinx-preview-table-cell-editor, [data-okf-frontmatter-editor], .sphinx-preview-edit-palette, .sphinx-preview-table-menu, .sphinx-preview-frontmatter-menu, .sphinx-preview-edit-palette-menu, .sphinx-preview-slash-menu, .sphinx-preview-frontmatter-picker),
  html[data-sphinx-preview-theme-switching="true"],
  html[data-sphinx-preview-theme-switching="true"] body,
  html[data-sphinx-preview-theme-switching="true"] body *,
  [data-sphinx-preview-edit-closed="true"],
  #sphinx-myst-preview-content [data-sphinx-preview-updated="true"] {
    animation: none !important;
    transition: none !important;
  }

  /* The toolbar motion of pageChromeStyles: the tooltip slide-in and the unroll of rows 2 to 4. */
  [data-sphinx-preview-toolbar] button[data-tooltip]::after,
  .sphinx-preview-table-menu button[data-tooltip]::after,
  .sphinx-preview-edit-palette > button[data-tooltip]::after,
  [data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating] {
    animation: none !important;
    transition: none !important;
  }
}

::highlight(studio-find) {
  background-color: var(--studio-editor-findMatchHighlightBackground, rgba(234, 92, 0, 0.33));
}

::highlight(studio-find-current) {
  background-color: var(--sphinx-find-current-background, #f5a54d);
  color: #1b1b1b;
}

[data-sphinx-preview-find] {
  position: fixed;
  inset-block-start: var(--sphinx-find-top, 56px);
  inset-inline-end: 14px;
  z-index: 1090;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: min(420px, calc(100vw - 28px));
  padding: 6px;
  border: 1px solid var(--sphinx-preview-border, var(--studio-widget-border, rgba(128, 128, 128, 0.4)));
  border-radius: 8px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background, Canvas));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground, CanvasText));
  box-shadow: 0 2px 9px rgba(0, 0, 0, 0.25);
  font: 13px/1.4 var(--studio-font-family, system-ui, sans-serif);
}

[data-sphinx-preview-find][hidden] {
  display: none;
}

[data-sphinx-preview-find] [data-find-row] {
  display: flex;
  align-items: center;
  gap: 2px;
}

[data-sphinx-preview-find] [data-find-row][hidden] {
  display: none;
}

[data-sphinx-preview-find] [data-find-row="replace"] {
  padding-inline-start: 26px;
}

[data-sphinx-preview-find] input {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  padding: 2px 6px;
  border: 1px solid var(--studio-input-border, rgba(128, 128, 128, 0.5));
  border-radius: 4px;
  background: var(--studio-input-background, var(--studio-editor-background, Canvas));
  color: var(--studio-input-foreground, var(--studio-editor-foreground, CanvasText));
  font: inherit;
}

[data-sphinx-preview-find] input[aria-invalid="true"] {
  border-color: var(--studio-inputValidation-errorBorder, #be1100);
}

[data-sphinx-preview-find] input:disabled {
  opacity: 0.5;
}

[data-sphinx-preview-find] button {
  display: grid;
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--studio-icon-foreground, inherit);
  cursor: pointer;
}

[data-sphinx-preview-find] button:hover {
  background: var(--studio-toolbar-hoverBackground, rgba(128, 128, 128, 0.25));
}

[data-sphinx-preview-find] button[aria-pressed="true"] {
  background: var(--studio-button-background, #0e639c);
  color: var(--studio-button-foreground, #ffffff);
}

[data-sphinx-preview-find] button[aria-disabled="true"] {
  opacity: 0.45;
  cursor: not-allowed;
}

[data-sphinx-preview-find] button[aria-disabled="true"]:hover {
  background: transparent;
}

[data-sphinx-preview-find] button > svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

[data-sphinx-preview-find] [data-find-toggle-replace] > svg {
  transition: transform 0.12s ease;
}

[data-sphinx-preview-find][data-replace="open"] [data-find-toggle-replace] > svg {
  transform: rotate(90deg);
}

[data-sphinx-preview-find] [data-find-count] {
  flex: 0 0 auto;
  min-width: 64px;
  padding-inline: 4px;
  text-align: center;
  white-space: nowrap;
  color: var(--studio-descriptionForeground, inherit);
}

[data-sphinx-preview-find] [data-find-note] {
  padding-inline: 4px;
  color: var(--studio-descriptionForeground, inherit);
}

[data-sphinx-preview-find] [data-find-note]:empty {
  display: none;
}

@media (forced-colors: active) {
  ::highlight(studio-find) {
    background-color: Mark;
    color: MarkText;
  }

  ::highlight(studio-find-current) {
    background-color: Highlight;
    color: HighlightText;
  }
}

.sphinx-preview-line-marker {
  --sphinx-preview-line-marker: var(--studio-focusBorder, #0078d4);
  position: absolute;
  z-index: 1;
  box-sizing: border-box;
  pointer-events: none;
  background: color-mix(in srgb, var(--sphinx-preview-line-marker) 16%, transparent);
  border-inline-start: 2px solid var(--sphinx-preview-line-marker);
}

.sphinx-preview-line-marker-arrow {
  position: absolute;
  inset-block-start: 50%;
  /* In the left margin of the text: the content gutter minus the arrow (9px) and a gap (4px), so
     the arrow never covers the line's first characters. */
  inset-inline-start: max(1px, calc(var(--sphinx-preview-content-gutter, 16px) - 13px));
  width: 0;
  height: 0;
  transform: translateY(-50%);
  border-block: 6px solid transparent;
  border-inline-start: 9px solid var(--sphinx-preview-line-marker);
}

/* Edit mode: the list item handle and the row handle sit just left of the text (1.5em wide, above
   the marker), so the arrow moves one handle (and a 6px margin) further left and never meets them.
   In a narrow pane (gutter 16px) the max(1px, ...) clamp still applies. */
html[data-sphinx-preview-edit-mode="on"] .sphinx-preview-line-marker-arrow {
  inset-inline-start: max(1px, calc(var(--sphinx-preview-content-gutter, 16px) - 13px - 1.5em - 6px));
}

@media (forced-colors: active) {
  .sphinx-preview-line-marker {
    --sphinx-preview-line-marker: Highlight;
    background: transparent;
    border-block: 1px solid Highlight;
  }
}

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
`;export{n as default};
