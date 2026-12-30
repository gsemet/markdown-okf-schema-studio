/**
 * The text of a diagram as the PlantUML JAR draws it, once its preprocessor has run: one line of the
 * source may be drawn as several, and each may hold a command of its own. Used by the second reading
 * of the file-read check (`plantUmlStrictReads.ts`).
 *
 * This module must not import `vscode`.
 */

/** What the drawing of a text replaces: line breaks, escaped characters and the marks PlantUML keeps for them. */
const DRAWN_MARK = /\\[nrlt\\]|%\w+\s*\([^()]*\)|[\ue00a\ue100-\ue103\ue110\ue121]/gu;
const MAY_CHANGE = /[\\%\ue000-\ue121]/u;
/** The characters PlantUML hides from the marks of a text, and may show again later. */
const HIDDEN = /[\ue000-\ue0ff]/gu;

function drawnMark(mark: string): string {
  if (mark === "\\t") {
    return "\t";
  }
  if (mark === "\\\\" || mark === "\ue110") {
    return "\\";
  }
  return mark === "\ue121" ? "" : "\n";
}

const shownAgain = (character: string): string => String.fromCharCode(character.charCodeAt(0) - 0xE000);

/** The lines a text is drawn as, with its hidden characters as they are and shown again; a call may give a line break too. */
export function drawnPieces(text: string): string[] {
  if (!MAY_CHANGE.test(text)) {
    return [text];
  }
  const pieces = text.replace(DRAWN_MARK, drawnMark).split("\n");
  return [...pieces, ...pieces.filter((piece) => piece.search(HIDDEN) >= 0).map((piece) => piece.replace(HIDDEN, shownAgain))];
}
