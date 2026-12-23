/**
 * The texts a `{toctree}` reads: an entry with its own title, and the first heading of a target.
 * Each is read in time proportional to its length. Pure: no I/O.
 */

/** A character that no title and no heading of one line may hold. */
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/u;
/** The start of a level-1 ATX heading. */
const ATX_OPENING = /^ {0,3}#[ \t]+/u;

const isBlank = (char: string | undefined): boolean => char === " " || char === "\t";

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
/** The title and the document of an entry written `Title <document>`, else undefined; `entry` is trimmed. */
export function explicitTitle(entry: string): { name: string; title: string } | undefined {
  if (!entry.endsWith(">")) return undefined;
  const open = entry.lastIndexOf("<");
  if (open <= 0) return undefined;
  const name = entry.slice(open + 1, -1);
  if (name === "" || name.includes(">")) return undefined;
  const title = entry.slice(0, open).trimEnd();
  return LINE_TERMINATOR.test(title) ? undefined : { name: name.trim(), title: title.trim() };
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
/** The text of a level-1 ATX heading line, without its closing `#` run, else undefined. */
export function atxHeading(line: string): string | undefined {
  const opening = ATX_OPENING.exec(line);
  if (!opening) return undefined;
  const rest = line.slice(opening[0].length);
  if (LINE_TERMINATOR.test(rest)) return undefined;
  let end = rest.length;
  while (isBlank(rest[end - 1])) end -= 1;
  let hashes = end;
  while (rest[hashes - 1] === "#") hashes -= 1;
  // A `#` run closes the heading only with a blank before it.
  if (hashes < end && isBlank(rest[hashes - 1])) {
    end = hashes;
    while (isBlank(rest[end - 1])) end -= 1;
  }
  return rest.slice(0, end);
}

/** `heading` without the `{#id}` that ends it after a blank. */
function withoutHeadingId(heading: string): string {
  const trimmed = heading.trimEnd();
  if (!trimmed.endsWith("}")) return heading;
  // The id holds no `}`: it opens after the `}` before the last one.
  const from = trimmed.lastIndexOf("}", trimmed.length - 2) + 1;
  for (let at = trimmed.indexOf("{#", from); at >= 0; at = trimmed.indexOf("{#", at + 1)) {
    if (/\s/u.test(trimmed.charAt(at - 1))) return trimmed.slice(0, at).trimEnd();
  }
  return heading;
}

/** `text` with each link `[label](target)` replaced by its label. */
function withoutLinks(text: string): string {
  let result = "";
  let copied = 0;
  let open = text.indexOf("[");
  while (open >= 0) {
    const close = text.indexOf("]", open + 1);
    if (close < 0) break;
    if (text[close + 1] !== "(") {
      open = text.indexOf("[", close + 1);
      continue;
    }
    const end = text.indexOf(")", close + 2);
    if (end < 0) break;
    result += text.slice(copied, open) + text.slice(open + 1, close);
    copied = end + 1;
    open = text.indexOf("[", copied);
  }
  return result + text.slice(copied);
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
/** The plain text of a heading: no id, no link target, no code or emphasis marks. */
export function cleanHeading(raw: string): string {
  return withoutLinks(withoutHeadingId(raw))
    .replace(/`([^`]*)`/gu, "$1")
    .replace(/[*_~]/gu, "")
    .trim();
}
