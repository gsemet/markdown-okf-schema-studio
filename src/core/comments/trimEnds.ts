/**
 * Removes the end of a string by walking back from it. A `[ \t]+$` or `\n+$` expression is tried at
 * every position of a long run that does not end the string, which takes a time that grows with the
 * square of the run. Pure module.
 */

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-029
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-031
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** `value` without its trailing spaces and tabs. Other white space stays, unlike with `trimEnd`. */
export function trimBlankEnd(value: string): string {
  let end = value.length;
  while (end > 0 && (value[end - 1] === " " || value[end - 1] === "\t")) end -= 1;
  return value.slice(0, end);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-029
/** `value` without its trailing `\n` characters. */
export function trimLineFeedEnd(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "\n") end -= 1;
  return value.slice(0, end);
}
