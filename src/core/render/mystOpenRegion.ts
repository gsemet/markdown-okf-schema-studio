/**
 * What one reading of the lines after an open fence tells `mystUnclosedFences.ts`, without
 * parsing them: which lines open a fence that is left open, where to end each piece it parses, and
 * which lines a piece cut there needs after it to read as it does in the whole text. Pure module.
 */

// The two fence lines follow the parser's own rules for the root of a text: at most three spaces
// before the markers, and nothing but spaces and tabs after those of a closing line.
const OPENING_LINE = /^ {0,3}(`{3,}|:{3,}|~{3,})/u;
const CLOSING_LINE = /^ {0,3}(`{3,}|:{3,}|~{3,})[ \t]*$/u;
export const ATX_HEADING = /^ {0,3}#{1,6}(?:[ \t]|$)/u;
const MATH_ENVIRONMENT = /\\(begin|end)\{([^}]*)\}/gu;

export interface OpenRegion {
  /**
   * True when the fence a line opens at the root of a text has no closing line and a heading
   * follows it.
   */
  isOpen(line: number): boolean;
  /** The last line that may end the label of a definition, 0 when there is none. */
  readonly lastDefinition: number;
  /**
   * The last line of the piece that starts after `cursor`, once a piece of `rejected` lines showed
   * no open fence (0 for the first try): a line that opens a fence left open, else the end of the
   * region. A piece is at most about twice as long as the text before the open fence it looks for.
   */
  nextCut(cursor: number, rejected: number): number;
  /**
   * Lines to parse after a piece cut at `cut`: they stay inside a fence opened there, and close
   * what opened before it and runs further (math, front matter), which then holds that line.
   */
  closingLines(cursor: number, cut: number): string[];
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-029
/** Reads the lines `start + 1` to `end` once. */
export function scanOpenRegion(text: (line: number) => string, start: number, end: number): OpenRegion {
  const cuts: number[] = [];
  const open = new Set<number>();
  const longestClosing = new Map<string, number>();
  const dollarClosing = new Map<number, string>();
  const environmentEnd = new Map<string, number>();
  let lastDefinition = 0;
  let dashes = 0;
  let dollar: string | undefined;
  let heading = false;
  for (let line = end; line > start; line -= 1) {
    const raw = text(line);
    const value = raw.trimEnd();
    const fence = OPENING_LINE.exec(raw)?.[1];
    if (fence !== undefined && heading && (longestClosing.get(fence[0]!) ?? 0) < fence.length) {
      cuts.push(line);
      open.add(line);
    }
    const closing = CLOSING_LINE.exec(raw)?.[1];
    if (closing !== undefined) {
      longestClosing.set(closing[0]!, Math.max(longestClosing.get(closing[0]!) ?? 0, closing.length));
    }
    heading ||= ATX_HEADING.test(raw);
    // A `$$` block ends on a line that ends with `$$`, maybe labelled, before the next blank line.
    if (dollar !== undefined) dollarClosing.set(line, dollar);
    if (value === "") dollar = undefined;
    else if (/\$\$(?:\s*\([^)$]+\))?$/u.test(value)) dollar = value;
    if (value === "---" && dashes === 0) dashes = line;
    for (const [, kind, name] of value.matchAll(MATH_ENVIRONMENT)) {
      if (kind === "end" && !environmentEnd.has(name!)) environmentEnd.set(name!, line);
    }
    if (lastDefinition === 0 && value.includes("]:")) lastDefinition = line;
  }
  cuts.reverse();

  /** The number of cuts at or before `line`. */
  const upTo = (line: number): number => {
    let low = 0;
    let high = cuts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (cuts[middle]! <= line) low = middle + 1;
      else high = middle;
    }
    return low;
  };

  return {
    isOpen: (line) => open.has(line),
    lastDefinition,
    nextCut(cursor, rejected) {
      const next = upTo(cursor + rejected);
      const furthest = upTo(cursor + 2 * rejected) - 1;
      return cuts[Math.max(next, furthest)] ?? end;
    },
    closingLines(cursor, cut) {
      // One body line: a directive cut at its opening line would otherwise miss a required body.
      const lines = ["x"];
      const math = dollarClosing.get(cut);
      if (math !== undefined) lines.push(math);
      if (text(cursor + 1).trimEnd() === "---" && dashes > cut) lines.push("---");
      for (let line = cursor + 1; environmentEnd.size > 0 && line <= cut; line += 1) {
        for (const [, kind, name] of text(line).matchAll(MATH_ENVIRONMENT)) {
          if (kind === "begin" && (environmentEnd.get(name!) ?? 0) > cut) lines.push(`\\end{${name}}`);
        }
      }
      return lines;
    },
  };
}
