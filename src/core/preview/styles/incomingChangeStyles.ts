// @implements_req SwRS-MDOKFSTUDIO-REVIEW-220
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-221
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-222
/** Incoming-change marks and the side-by-side diff cards. */
export const COMMENT_INCOMING_CHANGE_CSS = `/* Incoming-change mark: a green bar for each block changed since the last commit. All bars sit in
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

`;
