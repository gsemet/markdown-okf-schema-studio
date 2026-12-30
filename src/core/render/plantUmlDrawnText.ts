/**
 * The text of a diagram as the PlantUML JAR draws it, once its preprocessor has run: one line of the
 * source may be drawn as several, and each may hold a command of its own. Used by the second reading
 * of the file-read check (`plantUmlStrictReads.ts`).
 *
 * This module must not import `vscode`.
 */

/** What the drawing of a text replaces: line breaks, escaped characters and the marks PlantUML keeps for them. */
const DRAWN_MARK = /\\[nrlt\\]|%\w+\s*\([^()]*\)|[\ue00a\ue100-\ue103\ue110\ue121]/gu;
const MAY_CHANGE = /[\\%\ue00a\ue100-\ue121]/u;

function drawnMark(mark: string): string {
  if (mark === "\\t") {
    return "\t";
  }
  if (mark === "\\\\" || mark === "\ue110") {
    return "\\";
  }
  return mark === "\ue121" ? "" : "\n";
}

/** The lines a text is drawn as; a call may give a line break too. */
export const drawnPieces = (text: string): string[] =>
  MAY_CHANGE.test(text) ? text.replace(DRAWN_MARK, drawnMark).split("\n") : [text];
