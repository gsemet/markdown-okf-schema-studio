import { DEFAULT_PREVIEW_CONTENT_WIDTH } from "../../configuration/previewConfiguration";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** The highlights of the elements of a diagram, a part of the stylesheet below. */
const DIAGRAM_ELEMENT_CSS = `/* The highlights of the elements of a diagram, in a layer of their own: a box or a subgraph has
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

`;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-091
/** The outline of the element under the pointer or picked, a part of the stylesheet below. */
const DIAGRAM_PICK_CSS = `/* The outline of an element of a diagram under the pointer, or picked: it takes no press, so the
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

`;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-002
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
/** Review comment highlights, badges, popover, comment box and reply box; their text colors keep the 4.5:1 contrast on every theme. */
export const COMMENT_REVIEW_POPOVER_CSS = `/* Review comments: a highlighted quote (or a badge on its block) opens a popover with the thread.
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

${DIAGRAM_ELEMENT_CSS}${DIAGRAM_PICK_CSS}html[data-sphinx-preview-comments="off"] [data-okf-comment-elements],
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

/* The tooltip of a picked element of a diagram: Comment, Edit and what a double-click does. */
div[data-okf-diagram-tooltip] {
  position: fixed;
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: max-content;
  white-space: nowrap;
  user-select: none;
}

div[data-okf-diagram-tooltip] > div {
  display: flex;
  gap: 4px;
}

div[data-okf-diagram-tooltip] button[data-okf-comment-create] {
  position: static;
}

div[data-okf-diagram-tooltip] button[data-okf-diagram-edit] {
  padding: 2px 10px;
  border: 1px solid var(--studio-button-border, var(--studio-focusBorder, transparent));
  border-radius: 3px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground));
  box-shadow: 0 2px 6px var(--studio-widget-shadow, rgba(0, 0, 0, 0.36));
  font: inherit;
  font-size: 0.85em;
  cursor: pointer;
}

div[data-okf-diagram-tooltip] > span {
  padding: 0 4px;
  border-radius: 3px;
  background: var(--studio-editorWidget-background, var(--studio-editor-background));
  color: var(--studio-editorWidget-foreground, var(--studio-editor-foreground));
  font-size: 0.75em;
}

/* "Set target": the secondary button beside the tooltip, and why it changed nothing. */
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

`;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-011
/** The Orphaned comments box. */
export const COMMENT_ORPHAN_BOX_CSS = `/* The "Orphaned comments" box (T44) follows the content element, outside the patched HTML. Its top
   margin cancels the content's bottom padding, so it sits in that empty space: the scrollable
   height of the page only grows when the box is taller than the padding, and the end of the
   document, the first-element gap and the insert points of the content are untouched. The box
   passes pointer events through; only its entries take them. */
[data-okf-orphans] {
  box-sizing: border-box;
  width: 100%;
  max-width: var(--sphinx-preview-column-width, ${DEFAULT_PREVIEW_CONTENT_WIDTH}px);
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

`;
