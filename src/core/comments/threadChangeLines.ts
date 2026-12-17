/**
 * What of a rendered page holds a source line, as a named table (CR 602): the attributes the renderer
 * writes with a line number, and the identifiers (and the attributes that name them) built from a
 * line. The page renumbers exactly these when a thread-only change moves the lines; a test compares
 * a page changed in place with a fresh render, so a line-bearing attribute the renderer starts to
 * write and this table lacks is found there. Pure module: no host API, no DOM.
 */

import { mapLine, type LineShift } from "./threadChangeUpdate";

/** The attributes whose whole value is one source line. */
export const LINE_ATTRIBUTES: readonly string[] = [
  "data-line",
  "data-end-line",
  "data-okf-line",
  "data-okf-end-line",
  "data-okf-marker-line",
  "data-okf-marker-end-line",
  "data-okf-footnote-line",
  "data-okf-definition-line",
  "data-okf-label-line",
  "data-okf-picture-line",
  "data-okf-picture-end-line",
  "data-okf-frontmatter-end-line",
  "data-myst-checkbox-line",
  "data-myst-radio-line",
  "data-sphinx-source-line",
  "data-sphinx-source-end-line",
  // Made by the page from a mapped block, kept in step with it.
  "data-okf-list-item-line",
  "data-sphinx-insert-after-line",
];

/**
 * Attributes whose name speaks of a line that is not a source line, so no thread-only change moves
 * them: the number of a line inside a highlighted code block, the flag that block carries when it numbers its lines, and the flag of a one-line card part.
 */
const NOT_SOURCE_LINE_ATTRIBUTES: readonly string[] = ["data-line-number", "data-single-line", "data-myst-line-numbers"];

/** The attributes that hold an identifier made from a line, or a list of them. */
export const IDENTIFIER_ATTRIBUTES: readonly string[] = [
  "id", "aria-controls", "aria-labelledby", "aria-describedby", "aria-owns", "for", "data-myst-radio-group",
];

/** The CSS selector of the elements that can carry a line or an identifier made from one. */
export const LINE_BEARING_SELECTOR = [...LINE_ATTRIBUTES, "data-myst-radio-group"].map((name) => `[${name}]`).join(", ")
  + ", [id^='myst-tab'], [id^='myst-radio'], [aria-controls*='myst-'], [aria-labelledby*='myst-'], "
  + "[aria-describedby*='myst-'], [aria-owns*='myst-radio'], [for*='myst-radio']";

// `myst-tab-<line>-<n>`, `myst-tabpanel-<line>-<n>`, `myst-radio-<line>`, `myst-radio-group-<line>`, each
// with its optional `-label`.
const TAB_IDENTIFIER = /^(myst-tab(?:panel)?-)(\d+)(-\d+)$/u;
const RADIO_IDENTIFIER = /^(myst-radio(?:-group)?-)(\d+)((?:-label)?)$/u;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * The line of `value` (a decimal integer value of the attribute `name`) as the new text numbers it;
 * `undefined` when it is no line. The attributes that end in `end-line` hold the end of an element.
 */
export function renumberLine(value: string, lineMap: readonly LineShift[], name = ""): string | undefined {
  if (!/^[1-9]\d{0,8}$|^0$/u.test(value)) return undefined;
  return String(mapLine(lineMap, Number(value), name.endsWith("end-line")));
}

/** One identifier as the new text builds it; the same value when it holds no line. */
function renumberIdentifier(value: string, lineMap: readonly LineShift[]): string {
  const match = TAB_IDENTIFIER.exec(value) ?? RADIO_IDENTIFIER.exec(value);
  if (!match) return value;
  return `${match[1]}${mapLine(lineMap, Number(match[2]))}${match[3]}`;
}

/** An identifier attribute value: one identifier, or a space separated list of them. */
export function renumberIdentifierList(value: string, lineMap: readonly LineShift[]): string {
  return value.split(" ").map((entry) => renumberIdentifier(entry, lineMap)).join(" ");
}

const OPEN_TAG = /<[A-Za-z][^\s/>]*(?:"[^"]*"|'[^']*'|[^>"'])*>/gu;
const ATTRIBUTE = /(\s)([^\s"'<>/=]+)(\s*=\s*)(?:"([^"]*)"|'([^']*)')/gu;
/** An attribute name that speaks of a line and that the table of the page's renumbering does not know. */
const LINE_NAME = /(?:^|-)lines?(?:-|$)/u;

/** `html` with the line numbers and the identifiers made from a line as the new text builds them. */
export function renumberHtml(html: string, lineMap: readonly LineShift[]): string | undefined {
  let unknown = false;
  const done = html.replace(OPEN_TAG, (tag) => tag.replace(
    ATTRIBUTE,
    (whole: string, space: string, name: string, equals: string, double: string | undefined, single: string | undefined) => {
      const value = double ?? single ?? "";
      const quote = double !== undefined ? '"' : "'";
      const lower = name.toLowerCase();
      let moved: string | undefined;
      if (LINE_ATTRIBUTES.includes(lower)) {
        moved = renumberLine(value, lineMap, lower);
        if (moved === undefined) unknown = true;
      } else if (IDENTIFIER_ATTRIBUTES.includes(lower)) {
        moved = renumberIdentifierList(value, lineMap);
      } else if (LINE_NAME.test(lower) && lower.startsWith("data-") && !NOT_SOURCE_LINE_ATTRIBUTES.includes(lower)) {
        unknown = true;
      }
      return moved === undefined ? whole : `${space}${name}${equals}${quote}${moved}${quote}`;
    },
  ));
  return unknown ? undefined : done;
}
