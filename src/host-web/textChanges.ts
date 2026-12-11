/**
 * Small text helpers of the web host: the one edit that turns a text into another, and the line of
 * an offset. Pure, no host API, no DOM, no Node built-ins.
 */

import type { TextEdit } from "../core/edits/textEdit";

const isHighSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number): boolean => code >= 0xdc00 && code <= 0xdfff;

/**
 * The single edit that turns `previous` into `next`: the text between their common beginning and
 * their common end is replaced. Undefined when the texts are the same. A surrogate pair is never cut.
 */
export function replacementEdit(previous: string, next: string): TextEdit | undefined {
  if (previous === next) return undefined;
  const limit = Math.min(previous.length, next.length);
  let prefix = 0;
  while (prefix < limit && previous.charCodeAt(prefix) === next.charCodeAt(prefix)) prefix += 1;
  if (prefix > 0 && isHighSurrogate(previous.charCodeAt(prefix - 1))) prefix -= 1;
  let suffix = 0;
  while (
    suffix < limit - prefix
    && previous.charCodeAt(previous.length - 1 - suffix) === next.charCodeAt(next.length - 1 - suffix)
  ) suffix += 1;
  if (suffix > 0 && isLowSurrogate(previous.charCodeAt(previous.length - suffix))) suffix -= 1;
  return { start: prefix, end: previous.length - suffix, text: next.slice(prefix, next.length - suffix) };
}

/** The zero-based line of `offset` in `text` (lines split as an editor does: LF, CRLF or CR). */
export function lineAtOffset(text: string, offset: number): number {
  return (text.slice(0, offset).match(/\r\n|\n|\r/gu) ?? []).length;
}
