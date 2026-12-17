/**
 * Renumbers the attributes of an HTML text that hold a source line, an identifier made from a line, a
 * block number or a math style class, when a cached chunk moves in the document. Only the attributes
 * named below are read, and only inside start tags: the same words in a paragraph, a code block, a
 * comment, a title or any other attribute are content and stay as written.
 *
 * Pure module: no host API, no DOM. The text is the one a serializer wrote (`rehype-stringify` or
 * `parse5`): attribute values in double quotes, `"` and `&` escaped in them, `<` escaped in text.
 */

import { IDENTIFIER_ATTRIBUTES, LINE_ATTRIBUTES } from "../comments/threadChangeLines";

/** What moved: the lines (and the identifiers made from a line), the block numbers, the math style classes. */
export interface AttributeShift {
  readonly lines?: number;
  readonly blocks?: number;
  /** Math style classes to rename, by old class. */
  readonly mathClasses?: ReadonlyMap<string, string>;
}

const LINE_NAMES: ReadonlySet<string> = new Set(LINE_ATTRIBUTES);
const IDENTIFIER_NAMES: ReadonlySet<string> = new Set(IDENTIFIER_ATTRIBUTES);
const BLOCK_ATTRIBUTE = "data-sphinx-preview-block";

// A comment is skipped whole; a start tag is read with its quoted values, which may hold `>`.
const COMMENT_OR_START_TAG = /<!--[\s\S]*?-->|<[A-Za-z][^\s/>]*(?:\s+[^\s=>]+(?:="[^"]*")?)*\s*\/?>/gu;
const ATTRIBUTE = /(\s)([^\s=>]+)="([^"]*)"/gu;
const TAB_IDENTIFIER = /^(myst-tab(?:panel)?-)(\d+)(-\d+)$/u;
const RADIO_IDENTIFIER = /^(myst-radio(?:-group)?-)(\d+)((?:-label)?)$/u;
const BLOCK_VALUE = /^source-block-(\d+)$/u;
const WHOLE_NUMBER = /^\d+$/u;

function shiftIdentifier(token: string, lines: number): string {
  const match = TAB_IDENTIFIER.exec(token) ?? RADIO_IDENTIFIER.exec(token);
  return match ? `${match[1]}${Number(match[2]) + lines}${match[3]}` : token;
}

// @implements_req SwRS-MDOKFSTUDIO-MDEXT-005
/**
 * An identifier attribute value (one identifier, or a space separated list such as the `aria-owns` of
 * a radio group) with the line of each tab and radio identifier moved by `lines`; the other tokens
 * stay as written. The page renumbers a block it keeps with this, and the key of that block follows
 * through {@link shiftAttributes}: both read the same tokens.
 */
export function shiftIdentifierList(value: string, lines: number): string {
  if (lines === 0 || !value.includes("myst-")) return value;
  return value.split(" ").map((token) => shiftIdentifier(token, lines)).join(" ");
}

function shiftValue(name: string, value: string, shift: AttributeShift): string {
  const lines = shift.lines ?? 0;
  if (lines !== 0) {
    if (LINE_NAMES.has(name)) return WHOLE_NUMBER.test(value) ? String(Number(value) + lines) : value;
    if (IDENTIFIER_NAMES.has(name)) return shiftIdentifierList(value, lines);
  }
  const blocks = shift.blocks ?? 0;
  if (blocks !== 0 && name === BLOCK_ATTRIBUTE) {
    const match = BLOCK_VALUE.exec(value);
    return match ? `source-block-${Number(match[1]) + blocks}` : value;
  }
  if (shift.mathClasses !== undefined && name === "class") {
    return value.split(" ").map((token) => shift.mathClasses!.get(token) ?? token).join(" ");
  }
  return value;
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
/** `html` with the attributes of its start tags renumbered as `shift` says; the same text when nothing moved. */
export function shiftAttributes(html: string, shift: AttributeShift): string {
  if (html === "") return html;
  if (!shift.lines && !shift.blocks && (shift.mathClasses === undefined || shift.mathClasses.size === 0)) return html;
  return html.replace(COMMENT_OR_START_TAG, (token) => {
    if (token.startsWith("<!--")) return token;
    return token.replace(ATTRIBUTE, (_whole, space: string, name: string, value: string) =>
      `${space}${name}="${shiftValue(name, value, shift)}"`);
  });
}
