/**
 * What the host knows of a preview page it built: where the content container's inner HTML is, and
 * the page's shell key. The planner (`contentPatch.ts`) decides a patch from two descriptions without
 * parsing either page; a page without a true description is analyzed as before (CR-601).
 *
 * A description carries the page text it describes. It is used only against that same text, so an
 * edit of the host's record that did not update the description makes it unusable, never wrong.
 * Pure module: no host API, no DOM.
 */

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
// @implements_req SwRS-MDOKFSTUDIO-WORK-016

import { ALIGNED_FLOAT_ATTRIBUTE } from "./alignedFloat";
import { STANDALONE_THEME_ATTRIBUTE, STANDALONE_THEME_BODY_CLASSES } from "./standaloneTheme";

export interface PageDescription {
  /** The page text this description is true of. */
  readonly html: string;
  /** Offset of the first character after the opening tag of the content container. */
  readonly contentStart: number;
  /** Offset of the closing tag of the content container. */
  readonly contentEnd: number;
  /**
   * The page without its content, its status region, the text of the runtime scripts and of the
   * standalone theme, the theme class of `body`, the container's aligned-float attribute and its
   * nonces. Keys are comparable with other description keys only.
   */
  readonly key: string;
}

/** A page text and what is known of it. */
export interface DescribedPage {
  html: string;
  description?: PageDescription;
}

const NONCE_PLACEHOLDER = "NONCE";

// @implements_req SwRS-MDOKFSTUDIO-TRUST-007
/** `html` with its nonces replaced by a constant, so that two renders of one shell compare equal. */
export function normalizeNonces(html: string): string {
  return html
    .replace(/(\snonce=")[^"]*"/giu, `$1${NONCE_PLACEHOLDER}"`)
    .replace(/'nonce-[^'"\s;]*'/gu, `'nonce-${NONCE_PLACEHOLDER}'`);
}

/** The description of `html` when it is true of exactly that text, else undefined. */
export function trueDescription(html: string, description: PageDescription | undefined): PageDescription | undefined {
  return description !== undefined && description.html === html ? description : undefined;
}

/** What the planner takes of a record: its description when true, else its text (analyzed). */
export function pageForPlan(page: DescribedPage): string | PageDescription {
  return trueDescription(page.html, page.description) ?? page.html;
}

/** The inner HTML of the content container, as the description says. */
export function describedContent(description: PageDescription): string {
  return description.html.slice(description.contentStart, description.contentEnd);
}

const STATUS_REGION = /<aside\b[^>]*\bdata-sphinx-preview-status\b[^>]*>[\s\S]*?<\/aside>/giu;
const THEME_TOKENS = new RegExp(`(<style\\b[^>]*\\b${STANDALONE_THEME_ATTRIBUTE}\\b[^>]*>)[\\s\\S]*?(?=</style>)`, "giu");
const RUNTIME_SCRIPT = /(<script\b[^>]*\bdata-sphinx-preview-(?:scroll-sync|runtime-context)\b[^>]*>)[\s\S]*?(?=<\/script>)/giu;
const BODY_OPENING = /<body(\s[^>]*)?>/iu;
const ALIGNED_FLOAT = new RegExp(`\\s${ALIGNED_FLOAT_ATTRIBUTE}(?:="[^"]*")?`, "gu");

/** The attributes of `body` without the class of a standalone theme (the page switches it itself). */
function withoutThemeClass(attributes: string): string {
  return attributes.replace(/(\s)class="([^"]*)"/iu, (whole, space: string, value: string) => {
    const kept = value.split(/\s+/u).filter((name) => name !== "" && !STANDALONE_THEME_BODY_CLASSES.includes(name));
    return kept.length === 0 ? "" : `${space}class="${kept.join(" ")}"`;
  });
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-032
/**
 * The key of a page's shell: `before` and `after` are the text before and after the content
 * container's opening tag `openingTag` and its content (so `after` starts with the closing tag).
 */
export function shellKeyOf(before: string, openingTag: string, after: string): string {
  const shell = `${before}${openingTag.replace(ALIGNED_FLOAT, "")}${after}`
    .replace(STATUS_REGION, "")
    .replace(THEME_TOKENS, "$1")
    .replace(RUNTIME_SCRIPT, "$1")
    .replace(BODY_OPENING, (_opening, attributes: string | undefined) => `<body${withoutThemeClass(attributes ?? "")}>`);
  return normalizeNonces(shell);
}

/** How many characters before the content the edits of a record are checked for. */
const CONTEXT_CHECK = 48;

/**
 * A context window of a page text, comparable whatever its nonces: the nonces inside it are
 * replaced, and a nonce the window cuts at its start or at its end is dropped (a window of a page
 * that was just given another nonce must not differ for that reason alone).
 */
function contextWindow(text: string, from: number, to: number): string {
  return normalizeNonces(text.slice(from, to))
    .replace(/(\snonce=")[^"]*$/iu, `$1${NONCE_PLACEHOLDER}"`)
    .replace(/^[^\s"'<>]*"(?=[\s>/])/u, "");
}

/**
 * The description of `edited`, the text of `page` after an edit that changed nothing from the
 * content container's opening tag to its closing tag and moved it by `shift` characters; the
 * edited page has the same shell key. Undefined when the edited text does not show the content at
 * the moved place (the description is then dropped, and the page analyzed when planned).
 */
export function redescribe(
  page: DescribedPage,
  edited: string,
  shift: number,
  /** How much the content's length changed; when absent, the content must be unchanged. */
  contentChange?: number,
): PageDescription | undefined {
  const description = trueDescription(page.html, page.description);
  if (description === undefined) return undefined;
  const start = description.contentStart + shift;
  const end = description.contentEnd + shift + (contentChange ?? 0);
  if (start < CONTEXT_CHECK || end < start || end > edited.length) return undefined;
  const sameBefore = contextWindow(edited, start - CONTEXT_CHECK, start)
    === contextWindow(description.html, description.contentStart - CONTEXT_CHECK, description.contentStart);
  const sameContent = contentChange !== undefined
    || edited.slice(start, end) === description.html.slice(description.contentStart, description.contentEnd);
  const sameAfter = contextWindow(edited, end, end + CONTEXT_CHECK)
    === contextWindow(description.html, description.contentEnd, description.contentEnd + CONTEXT_CHECK);
  return sameBefore && sameContent && sameAfter
    ? { html: edited, contentStart: start, contentEnd: end, key: description.key }
    : undefined;
}

/** An edit of a record's text: the characters from `start` to `end` replaced by `replacement`. */
export interface TextEdit {
  start: number;
  end: number;
  replacement: string;
}

/**
 * The description of `edited`, the page's text after `edits` (offsets in the page's text). It stays
 * true when every edit lies inside the content container (its inner HTML, the boundaries included):
 * the shell is untouched and only the content changed.
 */
export function redescribeAfterContentEdits(
  page: DescribedPage,
  edits: readonly TextEdit[],
  edited: string,
): PageDescription | undefined {
  const description = trueDescription(page.html, page.description);
  if (description === undefined) return undefined;
  let change = 0;
  for (const edit of edits) {
    if (edit.start < description.contentStart || edit.end > description.contentEnd) return undefined;
    change += edit.replacement.length - (edit.end - edit.start);
  }
  if (edited.length - page.html.length !== change) return undefined;
  return redescribe(page, edited, 0, change);
}
