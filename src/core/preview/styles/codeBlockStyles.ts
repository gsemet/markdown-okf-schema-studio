import { codeColorRules, DARK_CODE_SURFACE, DARK_LINE_NUMBER_COLOR } from "../../render/codeTheme";

const CONTENT = "#sphinx-myst-preview-content";
// The two page settings reach the page as attributes of the root element (see
// `applyCodeBlockSettings`). An absent attribute means the default, which is on for both.
const DARK_ON = 'html:not([data-okf-code-dark-background="false"])';
const DARK_OFF = 'html[data-okf-code-dark-background="false"]';
const NUMBERS_ON = 'html:not([data-okf-code-line-numbers="false"])';
const BOTH_ON = 'html:not([data-okf-code-dark-background="false"]):not([data-okf-code-line-numbers="false"])';

// Light blocks (dark background off) use the Light+ colours when the page itself is light.
const LIGHT_SCOPES = [
  `${DARK_OFF}[data-sphinx-preview-theme-mode="cream"] ${CONTENT} code.shiki`,
  `${DARK_OFF}[data-sphinx-preview-theme-mode="white"] ${CONTENT} code.shiki`,
  `${DARK_OFF}[data-sphinx-preview-theme-mode="current"] body:is(.vscode-light, .vscode-high-contrast-light) ${CONTENT} code.shiki`,
];

const OPEN_MARK = 'mark[data-okf-comment-thread]:not([data-okf-comment-resolved="true"])';
const DARK_COMMENT_TINT = "#2a1a00";
const LIGHT_COMMENT_TINT = "#fff1b8";

// The code blocks that keep the right margin: not the front matter YAML, the source or error text of
// a diagram, or the placeholder of an unknown directive.
// @implements_req SwRS-MDOKFSTUDIO-GFM-008
const CODE_PRE = `${CONTENT} pre:has(> code):not(.okf-value-yaml, .myst-diagram-source > pre, [class*="-error-details"] > pre, .myst-directive pre)`;
// What the block shows behind its text, so that a cover painted with it cannot be told from the block:
// its own colour, over the translucent tint around it (`--okf-code-overlay`: a quote, a card, a table
// row, a side-by-side pane), over the box that carries it (`--okf-code-container`: an admonition, an
// HTML frame), over the page. Each of those rules sets its variable next to its background.
const layer = (colour: string): string => `linear-gradient(${colour}, ${colour})`;
const COVER_BACKGROUND = [
  layer("var(--okf-code-surface)"),
  layer("var(--okf-code-overlay, transparent)"),
  layer("var(--okf-code-container, transparent)"),
  "var(--studio-editor-background, Canvas)",
].join(", ");
// @implements_req SwRS-MDOKFSTUDIO-MYST-002
// The styles of the options a code directive sets: the file name and the emphasized lines.
const DIFF_PRE = `${CODE_PRE}.myst-code-block-diff`;
const TINTED_DIFF_LINE = `${DIFF_PRE} .myst-code-line:is(.myst-diff-line-addition, .myst-diff-line-deletion, .myst-code-line-emphasized)`;

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-015
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-077
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-059
/**
 * Code blocks: the VS Code Dark+ token colours, the dark background and the line numbers.
 *
 * Part of the preview theme stylesheet (`PREVIEW_THEME_CSS`), joined after the content block rules
 * it refines. A token colour is a class (`sd-…` dark, `sl-…` light), never an inline style.
 */
export const CODE_BLOCK_CSS = `
/* Dark background (preview.codeBlocks.darkBackground, on by default): every code block is a Dark+
   editor surface in every preview theme. Inline code keeps its own look. */
${DARK_ON} ${CONTENT} pre:has(> code) {
  border-color: rgba(255, 255, 255, 0.14);
  background: ${DARK_CODE_SURFACE.background};
  color: ${DARK_CODE_SURFACE.foreground};
}

${DARK_ON} ${CONTENT} pre:has(> code) .myst-code-filename {
  color: ${DARK_LINE_NUMBER_COLOR};
}

${DARK_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) {
  padding: 0.9em 0;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
}

${DARK_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) .myst-code-filename {
  padding-inline: 1em;
}

${DARK_ON} ${CONTENT} pre:has(> code) .myst-code-line-emphasized {
  background: rgba(255, 255, 255, 0.14);
  --okf-code-tint: rgba(255, 255, 255, 0.14);
}

/* The passage of a review comment in a code block: an amber underline, and a tint only where it
   keeps the 4.5:1 contrast of the token colours (no lighter than the dark code background, no
   darker than a light one). The text-highlight colour of the host would not keep it. */
${CONTENT} pre ${OPEN_MARK} {
  background: transparent;
  text-decoration: underline 2px var(--studio-editorWarning-foreground, #cca700);
  text-underline-offset: 3px;
}

${DARK_ON} ${CONTENT} pre:has(> code) ${OPEN_MARK} {
  background: ${DARK_COMMENT_TINT};
}

${LIGHT_SCOPES.map((scope) => `${scope} ${OPEN_MARK}`).join(",\n")} {
  background: ${LIGHT_COMMENT_TINT};
}

/* Token colours and font styles. */
${CONTENT} code.shiki .shk-italic { font-style: italic; }
${CONTENT} code.shiki .shk-bold { font-weight: 700; }
${CONTENT} code.shiki .shk-underline { text-decoration: underline; }
${CONTENT} code.shiki .shk-strike { text-decoration: line-through; }
${codeColorRules(`${CONTENT} code.shiki`, LIGHT_SCOPES)}

/* Line numbers (preview.codeBlocks.lineNumbers, on by default): a block of two lines or more is
   numbered; the MyST :linenos: option numbers it whatever the setting says. The number is
   generated content, so neither a selection nor the copy button picks it up. */
${CONTENT} code[data-myst-line-numbers="true"] .myst-code-line,
${NUMBERS_ON} ${CONTENT} code[data-myst-auto-numbers="true"] .myst-code-line {
  padding-inline-start: 4ch;
}

${CONTENT} code[data-myst-line-numbers="true"][data-myst-line-digits="4"] .myst-code-line,
${NUMBERS_ON} ${CONTENT} code[data-myst-auto-numbers="true"][data-myst-line-digits="4"] .myst-code-line {
  padding-inline-start: 5ch;
}

${CONTENT} code[data-myst-line-numbers="true"] .myst-code-line::before,
${NUMBERS_ON} ${CONTENT} code[data-myst-auto-numbers="true"] .myst-code-line::before {
  position: absolute;
  inset-inline-start: 0;
  width: 3ch;
  color: var(--studio-descriptionForeground, #808080);
  content: attr(data-line-number);
  text-align: end;
  user-select: none;
  -webkit-user-select: none;
}

${CONTENT} code[data-myst-line-numbers="true"][data-myst-line-digits="4"] .myst-code-line::before,
${NUMBERS_ON} ${CONTENT} code[data-myst-auto-numbers="true"][data-myst-line-digits="4"] .myst-code-line::before {
  width: 4ch;
}

/* A diff block has no padding of its own (its lines run edge to edge); on the dark background the
   lines carry the inset instead. */
${DARK_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) .myst-code-line {
  padding-inline: 1em;
}

${DARK_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) code[data-myst-line-numbers="true"] .myst-code-line,
${BOTH_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line {
  padding-inline-start: calc(1em + 4ch);
}

${DARK_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) code[data-myst-line-numbers="true"] .myst-code-line::before,
${BOTH_ON} ${CONTENT} pre.myst-code-block-diff:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line::before {
  inset-inline-start: 1em;
}

${DARK_ON} ${CONTENT} pre:has(> code) code[data-myst-line-numbers="true"] .myst-code-line::before,
${DARK_ON} ${CONTENT} pre:has(> code) code[data-myst-auto-numbers="true"] .myst-code-line::before {
  color: ${DARK_LINE_NUMBER_COLOR};
}

/* The right margin of a code block (1em), at every horizontal scroll position. A scroll box clips at
   its border, not at its padding, so a cover the colour of the block is held against the right
   border, over the right padding: the text goes under it, and at the end of the scroll the longest
   line stops against it. The second column of the grid is the room a long line takes beyond the
   block, so that one cover spans the whole height of the block and nothing else of it moves. The file
   name spans both columns: held in the first one, it would widen a block that shrinks to its content
   (a table cell, a flex item). A name wider than a block that scrolls therefore stays on one line and
   goes under the cover too. */
:where(${CODE_PRE}):where(:not([hidden])) {
  display: grid;
  grid-template-columns: 100% auto;
  align-content: start;
}

:where(${CODE_PRE}) > .myst-code-filename {
  grid-column: 1 / -1;
  grid-row: 1;
}

:where(${CODE_PRE}) > code {
  grid-column: 1 / -1;
  grid-row: 2;
}

${CODE_PRE}::after {
  content: "";
  grid-column: 1 / -1;
  grid-row: 1 / 3;
  justify-self: end;
  position: sticky;
  right: -1em;
  width: 1em;
  margin-right: -1em;
  background: ${COVER_BACKGROUND};
  pointer-events: none;
}

/* A diff block has no right padding: its cover is at its edge and its lines end with the margin. */
${DIFF_PRE} {
  isolation: isolate;
}

${DIFF_PRE}::after {
  right: 0;
  margin-right: 0;
}

${CONTENT} .myst-code-block-diff .myst-code-line {
  padding-inline-end: 1em;
}

/* The lines of a diff block are coloured to the border: the cover of a coloured line takes its colour. */
${TINTED_DIFF_LINE}::after {
  content: "";
  display: block;
  position: sticky;
  right: 0;
  z-index: 1;
  width: 1em;
  height: 1.45em;
  margin: -1.45em -1em 0 auto;
  background: ${layer("var(--okf-code-tint, transparent)")}, ${COVER_BACKGROUND};
  pointer-events: none;
}

${CODE_PRE} {
  --okf-code-surface: var(--studio-textCodeBlock-background, rgba(128, 128, 128, 0.15));
}

${DIFF_PRE} {
  --okf-code-surface: transparent;
}

${DARK_ON} ${CODE_PRE} {
  --okf-code-surface: ${DARK_CODE_SURFACE.background};
}

@media (forced-colors: active) {
  ${CODE_PRE}::after,
  ${TINTED_DIFF_LINE}::after {
    background: Canvas;
  }

  ${DIFF_PRE} .myst-code-line.myst-diff-line-addition::after {
    background: Highlight;
  }

  ${DIFF_PRE} .myst-code-line.myst-diff-line-deletion::after {
    background: Mark;
  }
}
`;
