/**
 * The one rule about a single tilde that every reader of strikethrough in the page applies, as
 * `scripts/myst-patches.mjs` does for the renderer: a run of exactly one tilde with a letter or a
 * digit (any script, `\p{L}` or `\p{N}`) right before it and right after it is plain text, so
 * `5~10 and 20~30` stays as written. It is a difference from GFM, declared on the CFM page. Two
 * tildes keep the GFM rule, and `~x~` still strikes wherever it stands. Pure module.
 */

const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;

function codePointBefore(text: string, index: number): string | undefined {
  if (index <= 0) return undefined;
  const low = text.charCodeAt(index - 1);
  return low >= 0xdc00 && low <= 0xdfff && index >= 2 ? text.slice(index - 2, index) : text[index - 1];
}

function codePointAt(text: string, index: number): string | undefined {
  const point = text.codePointAt(index);
  return point === undefined ? undefined : String.fromCodePoint(point);
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-014
/**
 * Whether the tilde at `index` is a run of exactly one tilde glued between two letters or digits,
 * which neither opens nor closes a strike.
 */
export function isGluedSingleTilde(text: string, index: number): boolean {
  if (text[index] !== "~" || text[index - 1] === "~" || text[index + 1] === "~") return false;
  const before = codePointBefore(text, index);
  const after = codePointAt(text, index + 1);
  return before !== undefined && after !== undefined && LETTER_OR_DIGIT.test(before) && LETTER_OR_DIGIT.test(after);
}
