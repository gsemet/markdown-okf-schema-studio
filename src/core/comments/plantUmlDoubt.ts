/**
 * Whether an included text can have drawn an element of a PlantUML diagram (CR 733, CR 763): the
 * engine marks what an included file draws with a line of that file, and nothing says which file. The
 * page asks it of the texts it gave the built-in engine. The host asks it of the texts a PlantUML JAR
 * or command reads, and gives the page the lines in doubt, never the texts.
 *
 * Pure module with no host API and no DOM.
 */

import type { PlantUmlShape } from "./plantUmlShape";

/** Whether an element of these names, drawn from this line, is in doubt. */
export type PlantUmlDoubt = (row: number, names: readonly string[]) => boolean;

const DEFINITION = /^[ \t]*!(?:unquoted[ \t]+)?(?:define|definelong|procedure|function)[ \t]+(\$?[\p{L}\p{N}_]+)/u;
const COMPUTED = /\$[\p{L}_]|%[\p{L}_]+\(|(?<![\p{L}\p{N}_])[\p{L}_][\p{L}\p{N}_]*\(/u;

/** The name a text writes for the path of a box or a group, or for the end of a link. */
export const writtenName = (path: string): string =>
  /^(?:start|end):/u.test(path) ? "[*]" : path.slice(path.lastIndexOf(".") + 1);

/** What the included texts hold on one line: something that may draw any name, or a name. */
function included(macros: ReadonlySet<string>, texts: readonly string[]) {
  const files = texts.map((text) => text.split(/\r\n|\r|\n/u));
  const defined = new Set(macros);
  for (const lines of files) {
    for (const line of lines) {
      const name = DEFINITION.exec(line)?.[1];
      if (name !== undefined) defined.add(name);
    }
  }
  const some = (row: number, test: (line: string) => boolean): boolean =>
    files.some((lines) => lines[row] !== undefined && test(lines[row]));
  return {
    anything: (row: number): boolean => some(row, (line) =>
      COMPUTED.test(line) || (line.match(/[$\p{L}\p{N}_]+/gu) ?? []).some((word) => defined.has(word))),
    named: (row: number, name: string): boolean => some(row, (line) => line.includes(name)),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** The doubt of a diagram whose included `texts` are all at hand. */
export function doubtedByTexts(macros: ReadonlySet<string>, texts: readonly string[]): PlantUmlDoubt {
  const { anything, named } = included(macros, texts);
  return (row, names) => anything(row) || names.some((name) => named(row, name));
}

/** The names the diagram writes on each of its lines, each told by its place among them, sorted. */
function placesByRow(shape: PlantUmlShape): Map<number, Map<string, number>> {
  const rows = new Map<number, Set<string>>();
  const add = (row: number, paths: readonly string[]): void => {
    const names = rows.get(row) ?? new Set<string>();
    rows.set(row, names);
    for (const path of paths) names.add(writtenName(path));
  };
  for (const one of [shape, shape.asGraph]) {
    if (!one) continue;
    for (const { row, path } of [...one.boxes, ...one.groups]) add(row, [path]);
    for (const { row, ends } of [...one.messages, ...one.links]) add(row, ends);
  }
  return new Map([...rows].map(([row, names]) => [row, new Map([...names].sort().map((name, place) => [name, place]))]));
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-019
/**
 * What the host gives the page for the doubt of `shape`, numbers only: `ROW` for a line in doubt as a
 * whole, `ROW.PLACE` for one of the names the diagram writes on that line.
 */
export function doubtedRows(shape: PlantUmlShape, texts: readonly string[]): string {
  const { anything, named } = included(shape.macros, texts);
  return [...placesByRow(shape)].flatMap(([row, places]) => anything(row)
    ? [`${row}`]
    : [...places].flatMap(([name, place]) => (named(row, name) ? [`${row}.${place}`] : []))).join(" ");
}

/** The doubt the host wrote with {@link doubtedRows} for the same source. */
export function doubtedByRows(shape: PlantUmlShape, value: string): PlantUmlDoubt {
  const doubted = new Set(value.split(" "));
  const rows = placesByRow(shape);
  return (row, names) => doubted.has(`${row}`)
    || names.some((name) => doubted.has(`${row}.${rows.get(row)?.get(name)}`));
}
