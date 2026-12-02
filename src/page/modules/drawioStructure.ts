/**
 * A scan of a file for the XML mistakes that are certain: a text that is not XML, a tag left open, an
 * end tag that closes another element, an element never closed. The browser's XML parser reports a
 * mistake by building an error document with two inline `style` attributes, and the page's policy
 * refuses (and reports) both: the scan answers first, so a file that is plainly not draw.io is an
 * error of the drawing without a violation. A mistake the scan does not see (an unknown entity, a
 * repeated attribute) still goes to the parser, which reports it as before.
 */

const NAME = /^[^\s/>]+/u;

// @implements_req SwRS-MDOKFSTUDIO-DIAG-142
/** A message for the first certain mistake in `text`, or undefined when the scan sees none. */
export function structureProblem(text: string): string | undefined {
  const source = text.replace(/^﻿/u, "");
  if (!/^\s*</u.test(source)) return "the text does not start with an XML element.";
  const open: string[] = [];
  let position = 0;
  for (;;) {
    const start = source.indexOf("<", position);
    if (start < 0) break;
    const skipped = skippedMarkup(source, start);
    if (skipped === "unterminated") return "a comment, a processing instruction or a CDATA section is not closed.";
    if (skipped === "left") return undefined;
    if (skipped !== undefined) {
      position = skipped;
      continue;
    }
    const end = source[start + 1] === "/" ? source.indexOf(">", start) : endOfStartTag(source, start);
    if (end < 0) return "a tag is not closed.";
    const body = source.slice(start + 1, end);
    if (body.startsWith("/")) {
      const name = body.slice(1).trim();
      const expected = open.pop();
      if (expected !== name) return expected === undefined ? `the end tag </${name}> closes nothing.` : `the end tag </${name}> does not close <${expected}>.`;
    } else if (!body.endsWith("/")) {
      open.push(NAME.exec(body)?.[0] ?? "");
    }
    position = end + 1;
  }
  return open.length === 0 ? undefined : `the element <${open[open.length - 1]}> is not closed.`;
}

/**
 * Where the scan resumes after the markup at `start` that holds no element (a comment, a CDATA
 * section, a processing instruction), "unterminated" when it never ends, "left" for a declaration
 * (a document type) the scan does not follow, and undefined for a tag.
 */
function skippedMarkup(source: string, start: number): number | "unterminated" | "left" | undefined {
  for (const [opening, closing] of [["<!--", "-->"], ["<![CDATA[", "]]>"], ["<?", "?>"]] as const) {
    if (!source.startsWith(opening, start)) continue;
    const end = source.indexOf(closing, start + opening.length);
    return end < 0 ? "unterminated" : end + closing.length;
  }
  return source.startsWith("<!", start) ? "left" : undefined;
}

/** The index of the `>` that ends the start tag at `start`: one inside an attribute value does not. */
function endOfStartTag(source: string, start: number): number {
  let quote = "";
  for (let index = start + 1; index < source.length; index += 1) {
    const char = source[index]!;
    if (quote !== "") {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === ">") return index;
  }
  return -1;
}
