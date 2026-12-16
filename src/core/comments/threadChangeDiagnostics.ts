/**
 * Where the diagnostics of a render go when a comment action is applied in place (CR 617). A diagnostic
 * names a line of the text it was rendered from: an action that writes lines elsewhere moves it with
 * the text (the line map of its update), and an action that writes the line itself leaves no proof
 * that a render of the new text gives the same diagnostic. Pure module: no host API.
 */

import { sourceLines, type TextEdit } from "../edits/textEdit";
import { lineAt } from "./threadOnlyChange";
import { mapLine, type LineShift } from "./threadChangeUpdate";

/** A 1-based, inclusive range of lines of the text before an action. */
export interface WrittenLines {
  first: number;
  last: number;
}

/**
 * The lines of `before` the edits write: those a replacement or a deletion touches, and the one an
 * insertion lands in. Whole lines inserted beside a line (the new thread block, a marker line) write
 * none of the lines around them.
 */
export function writtenLines(before: string, edits: readonly TextEdit[]): WrittenLines[] {
  const lines = sourceLines(before);
  const written: WrittenLines[] = [];
  for (const edit of edits) {
    const first = lineAt(lines, edit.start);
    if (edit.end > edit.start) {
      written.push({ first, last: lineAt(lines, edit.end - 1) });
      continue;
    }
    const wholeLinesAfter = edit.start === lines.start(first - 1) && /[\r\n]$/u.test(edit.text);
    const wholeLinesBefore = edit.start === lines.end(first - 1) && /^[\r\n]/u.test(edit.text);
    if (!wholeLinesAfter && !wholeLinesBefore) written.push({ first, last: first });
  }
  return written;
}

/**
 * The diagnostics with the lines the new text gives them, or `undefined` when one stands in the lines
 * the action writes. One that names no line, or a line the action does not write, is the diagnostic a
 * render of the new text gives, at the line the map says.
 */
export function shiftDiagnosticLines<T extends { line?: number }>(
  diagnostics: readonly T[],
  lineMap: readonly LineShift[],
  written: readonly WrittenLines[],
): T[] | undefined {
  const shifted: T[] = [];
  for (const diagnostic of diagnostics) {
    const { line } = diagnostic;
    if (line === undefined) {
      shifted.push(diagnostic);
      continue;
    }
    if (written.some((range) => line >= range.first && line <= range.last)) return undefined;
    const moved = mapLine(lineMap, line);
    shifted.push(moved === line ? diagnostic : { ...diagnostic, line: moved });
  }
  return shifted;
}
