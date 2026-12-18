/**
 * The nine HTML tags that GFM (the "Disallowed Raw HTML" extension) shows as text: `title`, `textarea`,
 * `style`, `xmp`, `iframe`, `noembed`, `noframes`, `script` and `plaintext`. The Studio shows the tag
 * itself, exactly as written, as text; what is between the tags follows the ordinary rules. Both raw
 * HTML readers (`mystRawHtml.ts` and the raw table code of `mystTables.ts`) use this one list.
 *
 * The rule that can be observed: a tag shown as text reaches the page as escaped text, and no element
 * of these names is left in the rendered page, in the page after the sanitizer, in the HTML export or
 * after an incremental update (a raw table turns the tag into text before parse5 reads it, so it never
 * reads the tag as an element). The sanitizer stays the second barrier.
 */

import { TagScanner } from "./htmlTagScan";

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-012
// @implements_req SwRS-MDOKFSTUDIO-GFM-017
export const DISALLOWED_HTML_TAGS: ReadonlySet<string> = new Set([
  "title", "textarea", "style", "xmp", "iframe", "noembed", "noframes", "script", "plaintext",
]);

/** Whether a tag name (in any letter case) is one of the nine. */
export function isDisallowedHtmlTag(name: string): boolean {
  return DISALLOWED_HTML_TAGS.has(name.toLowerCase());
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-017
/**
 * `value` with the first `<` of each opening or closing tag of the nine names replaced by `&lt;`, as
 * the GFM tagfilter does. A raw HTML parser then reads the tag as text, instead of as an element that
 * it may read in a special way (`textarea`, `title`, `xmp` and `plaintext` swallow what follows).
 * Comments and quoted attribute values are not read as tags.
 */
export function neutraliseDisallowedHtml(value: string): string {
  if (!/<\/?(?:title|textarea|style|xmp|iframe|noembed|noframes|script|plaintext)/iu.test(value)) return value;
  const scanner = new TagScanner(value);
  let result = "";
  let copied = 0;
  for (let tag = scanner.next(0); tag; tag = scanner.next(tag.index + tag.text.length)) {
    const name = tag.closing ?? tag.opening;
    if (name === undefined || !isDisallowedHtmlTag(name)) continue;
    result += `${value.slice(copied, tag.index)}&lt;`;
    copied = tag.index + 1;
  }
  return result + value.slice(copied);
}
