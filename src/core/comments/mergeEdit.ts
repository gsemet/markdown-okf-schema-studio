/**
 * An edit made on a text, applied to another version of that text: what `edited` changes in `base` is
 * written into `current`, when each place of the edit is certain by the rule of `followPassage.ts`.
 * A place is one changed line, or one run of lines added or removed. Two different lines are two
 * places; the same line, or lines added at the same point, are the same place.
 *
 * Pure module: no DOM and no host API.
 */

import { alignLines, certainPlace, isBlankLine, textLines } from "./followPassage";

/** The lines `from..to` of the old text (0-based, `to` excluded) became `lines`. */
interface Change {
  from: number;
  to: number;
  lines: string[];
}

/** A part of both texts left to compare: old lines `a..b` and new lines `c..d`, ends excluded. */
type Segment = [a: number, b: number, c: number, d: number];

/** The longest run of `pairs` (ascending on their old index) whose new indexes ascend too. */
function ascending(pairs: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const tails: number[] = [];
  const previous: number[] = [];
  pairs.forEach(([, place], index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (pairs[tails[middle]!]![1] < place) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? tails[low - 1]! : -1;
    tails[low] = index;
  });
  const run: Array<[number, number]> = [];
  for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]!) run.push(pairs[index]!);
  return run.reverse();
}

/** The lines written once on each side of a segment, as `[old index, new index]`, in a common order. */
function commonLines(old: readonly string[], current: readonly string[], [a, b, c, d]: Segment): Array<[number, number]> {
  const seen = new Map<string, { old: number; current: number; at: number; place: number }>();
  const entry = (line: string) => {
    let found = seen.get(line);
    if (!found) seen.set(line, found = { old: 0, current: 0, at: 0, place: 0 });
    return found;
  };
  for (let index = a; index < b; index += 1) {
    const found = entry(old[index]!);
    found.old += 1;
    found.at = index;
  }
  for (let index = c; index < d; index += 1) {
    const found = entry(current[index]!);
    found.current += 1;
    found.place = index;
  }
  const pairs: Array<[number, number]> = [];
  for (const [line, found] of seen) {
    if (!isBlankLine(line) && found.old === 1 && found.current === 1) pairs.push([found.at, found.place]);
  }
  return ascending(pairs.sort((one, other) => one[0] - other[0]));
}

/** The changes that make `current` of `old`, in the order of the old lines. */
function changes(old: readonly string[], current: readonly string[]): Change[] {
  const found: Change[] = [];
  const left: Segment[] = [[0, old.length, 0, current.length]];
  while (left.length > 0) {
    let [a, b, c, d] = left.pop()!;
    while (a < b && c < d && old[a] === current[c]) {
      a += 1;
      c += 1;
    }
    while (a < b && c < d && old[b - 1] === current[d - 1]) {
      b -= 1;
      d -= 1;
    }
    if (a === b && c === d) continue;
    const common = commonLines(old, current, [a, b, c, d]);
    if (common.length === 0) {
      found.push({ from: a, to: b, lines: current.slice(c, d) });
      continue;
    }
    for (const [at, place] of common) {
      left.push([a, at, c, place]);
      a = at + 1;
      c = place + 1;
    }
    left.push([a, b, c, d]);
  }
  found.sort((one, other) => one.from - other.from || one.to - other.to);
  // Lines added next to blank lines could be read at several points: they are read at the highest one,
  // right after the content they were added to.
  let floor = 0;
  for (const change of found) {
    while (
      change.from === change.to && change.from > floor
      && isBlankLine(old[change.from - 1]!) && change.lines.at(-1) === old[change.from - 1]
    ) {
      change.lines.unshift(change.lines.pop()!);
      change.from -= 1;
      change.to -= 1;
    }
    floor = change.to;
  }
  return found;
}

/**
 * The first and last point where lines that were only added can be read to have been added: next to
 * lines like theirs, the same result is written by adding them higher or lower.
 */
function points(old: readonly string[], { from, lines }: Change): [number, number] {
  let up = 0;
  while (up < from && old[from - up - 1] === lines[lines.length - 1 - (up % lines.length)]) up += 1;
  let down = 0;
  while (from + down < old.length && old[from + down] === lines[down % lines.length]) down += 1;
  return [from - up, from + down];
}

/** Whether lines added by `one` and by `other` may have been added at the same point of `old`. */
function samePoint(old: readonly string[], one: Change, other: Change): boolean {
  if (other.from <= one.to && one.from <= other.to) return true;
  // A change that replaces lines is at those lines; lines only added may be read at several points.
  if (one.from < one.to || other.from < other.to) return false;
  const [first, last] = points(old, one);
  const [top, bottom] = points(old, other);
  return top <= last && first <= bottom;
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-044
/**
 * `current` with what `edited` changes in `base`, else `undefined`: a place of the edit changed in
 * `current` too, lines were added there at the same point, or the place cannot be told for sure. The
 * lines kept keep their line endings; the lines written take those of `current`.
 */
export function mergeEdit(base: string, edited: string, current: string): string | undefined {
  if (current === base) return edited;
  const old = textLines(base);
  const next = textLines(edited);
  const disk = textLines(current);
  const alignment = alignLines(old.lines, disk.lines);
  const additions = changes(old.lines, disk.lines).filter((change) => change.lines.length > change.to - change.from);

  const places: Array<{ from: number; to: number; lines: string[]; toEnd: boolean }> = [];
  for (const change of changes(old.lines, next.lines)) {
    const count = change.to - change.from;
    // Lines of both texts in the same number are each a place of their own.
    const parts = count === change.lines.length
      ? change.lines.map((line, index) => ({ from: change.from + index, to: change.from + index + 1, lines: [line] }))
      : [change];
    for (const part of parts) {
      // Lines added: none may have been added in `current` at a point of this place.
      if (part.lines.length > part.to - part.from && additions.some((other) => samePoint(old.lines, part, other))) {
        return undefined;
      }
      let from: number | undefined;
      let to: number | undefined;
      if (part.from < part.to) {
        from = certainPlace(alignment, part.from, part.to - 1);
        to = from === undefined ? undefined : from + part.to - part.from;
      } else {
        // Between two lines: one of them, or an end of the document, tells where the point is.
        const before = part.from === 0 ? -1 : certainPlace(alignment, part.from - 1, part.from - 1);
        const after = part.from === old.lines.length ? disk.lines.length : certainPlace(alignment, part.from, part.from);
        from = before === undefined ? after : before + 1;
        to = from;
      }
      if (from === undefined || to === undefined) return undefined;
      places.push({ from, to, lines: part.lines, toEnd: part.to === old.lines.length });
    }
  }

  const eol = disk.eols.find((found) => found !== "") ?? next.eols.find((found) => found !== "") ?? "\n";
  const lines: string[] = [];
  const eols: string[] = [];
  let kept = 0;
  let finalEol = disk.eols.at(-1) ?? "";
  const keep = (end: number): void => {
    for (; kept < end; kept += 1) {
      lines.push(disk.lines[kept]!);
      eols.push(disk.eols[kept]!);
    }
  };
  for (const place of places.sort((one, other) => one.from - other.from || one.to - other.to)) {
    if (place.from < kept) return undefined;
    keep(place.from);
    for (const line of place.lines) {
      lines.push(line);
      eols.push(eol);
    }
    kept = place.to;
    // The edit reaches the end of the document: it says whether a line ending ends it.
    if (place.toEnd && place.to === disk.lines.length) finalEol = next.eols.at(-1) === "" ? "" : eol;
  }
  keep(disk.lines.length);
  return lines.map((line, index) => line + (index === lines.length - 1 ? finalEol : eols[index] || eol)).join("");
}
