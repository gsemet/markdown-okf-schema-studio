import { COMMENT_INCOMING_CHANGE_CSS } from "./incomingChangeStyles";
import { COMMENT_ORPHAN_BOX_CSS, COMMENT_REVIEW_POPOVER_CSS } from "./reviewCommentStyles";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-026
/** Comment and TODO chips, the opened comment box and inline threads. */
const COMMENT_CHIP_CSS = `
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

`;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-027
/** The rules that hide the review marks with the Comments button or the showComments setting. */
const COMMENT_HIDDEN_MARKS_CSS = `/* Toolbar Diff button off: the marks go away at once; the host stops sending ranges. */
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

`;

/** Image fit inside the content. */
const COMMENT_IMAGE_CSS = `#sphinx-myst-preview-content img {
  max-width: 100%;
  height: auto;
}
`;

/**
 * Comments: comment and TODO chips, inline threads, incoming-change marks, review comment popovers,
 * the orphaned comments box and the toolbar and setting toggles that hide them.
 *
 * Part of the preview theme stylesheet (`PREVIEW_THEME_CSS`, `../previewStyles.ts`), which joins
 * the parts in cascade order: moving a rule to another part changes the cascade. The named parts
 * above and in `./incomingChangeStyles.ts` and `./reviewCommentStyles.ts` are joined in the order
 * of the former single constant, so the output is unchanged.
 */
export const COMMENT_CSS =
  COMMENT_CHIP_CSS
  + COMMENT_INCOMING_CHANGE_CSS
  + COMMENT_REVIEW_POPOVER_CSS
  + COMMENT_ORPHAN_BOX_CSS
  + COMMENT_HIDDEN_MARKS_CSS
  + COMMENT_IMAGE_CSS;

