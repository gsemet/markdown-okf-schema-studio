/**
 * Counts the characters that expressions read, for the cost tests of long lines: the cost is a count,
 * not a time.
 */
import * as assert from "node:assert/strict";
import type { TestContext } from "node:test";

export const originalExec = RegExp.prototype.exec;

/** The cost per unit at a size and at twice that size must be the same. */
export function assertSameCost(t: TestContext, unit: string, costs: readonly [number, number]): void {
  const [small, large] = costs;
  t.diagnostic(`${unit}: ${small.toFixed(2)} at the size, ${large.toFixed(2)} at twice the size`);
  assert.ok(small > 0 && large > 0, "the reads are counted");
  assert.ok(large <= small * 1.1, `${unit} grows with the size: ${small.toFixed(2)} then ${large.toFixed(2)}`);
}

/** Matches from `at`, then calls `next` with the end; the end of the whole match, or -1. */
type Piece = (at: number, next: (at: number) => number) => number;

/**
 * A small backtracking matcher for the expressions of the renderer: it tries what a backtracking engine
 * tries and tells `tried` each character it tests. It refuses the syntax it does not know.
 */
export function backtracking(source: string, flags: string, input: string, tried: (at: number) => void) {
  const captures: Array<string | undefined> = [];
  const single = [...flags].filter((flag) => flag !== "g" && flag !== "y").join("");
  assert.ok(!flags.includes("m"), `flags ${flags}`);
  let read = 0;

  const character = (atom: string): ((at: number) => number) => {
    const one = new RegExp(`^(?:${atom})`, single);
    return (at) => {
      if (at >= input.length) return 0;
      tried(at);
      const found = originalExec.call(one, String.fromCodePoint(input.codePointAt(at)!));
      return found ? found[0].length : 0;
    };
  };

  const alternatives = (): Piece => {
    const branches = [sequence()];
    while (source[read] === "|") {
      read += 1;
      branches.push(sequence());
    }
    return (at, next) => {
      for (const branch of branches) {
        const end = branch(at, next);
        if (end >= 0) return end;
      }
      return -1;
    };
  };

  const sequence = (): Piece => {
    const terms: Piece[] = [];
    while (read < source.length && source[read] !== "|" && source[read] !== ")") terms.push(term());
    return terms.reduceRight<Piece>(
      (rest, piece) => (at, next) => piece(at, (end) => rest(end, next)),
      (at, next) => next(at),
    );
  };

  const quantifier = (): { min: number; max: number; lazy: boolean } | undefined => {
    const mark = source[read];
    let min = mark === "+" ? 1 : 0;
    let max = mark === "?" ? 1 : Infinity;
    if (mark === "{") {
      const close = source.indexOf("}", read);
      const [low, high] = source.slice(read + 1, close).split(",");
      min = Number(low);
      max = high === undefined ? min : high === "" ? Infinity : Number(high);
      read = close;
    } else if (mark !== "*" && mark !== "+" && mark !== "?") {
      return undefined;
    }
    read += 1;
    const lazy = source[read] === "?";
    if (lazy) read += 1;
    return { min, max, lazy };
  };

  const group = (): Piece => {
    const opening = ["(?:", "(?=", "(?!"].find((start) => source.startsWith(start, read)) ?? "(";
    assert.ok(opening !== "(" || source[read + 1] !== "?", `group ${source.slice(read)}`);
    read += opening.length;
    const number = opening === "(" ? captures.push(undefined) - 1 : -1;
    const inner = alternatives();
    read += 1;
    if (opening === "(?:") return inner;
    if (opening !== "(") {
      return (at, next) => (inner(at, (end) => end) >= 0) === (opening === "(?=") ? next(at) : -1;
    }
    return (at, next) => inner(at, (end) => {
      const before = captures[number];
      captures[number] = input.slice(at, end);
      const result = next(end);
      if (result < 0) captures[number] = before;
      return result;
    });
  };

  /** One character: repeated in a loop, so that a long run does not nest calls. */
  const repeatedCharacter = (width: (at: number) => number, min: number, max: number, lazy: boolean): Piece =>
    (at, next) => {
      const ends = [at];
      for (let end = at, count = 0; ; count += 1) {
        if (lazy && count >= min) {
          const result = next(end);
          if (result >= 0) return result;
        }
        const step = count < max ? width(end) : 0;
        if (step === 0) break;
        end += step;
        ends.push(end);
      }
      if (lazy) return -1;
      for (let count = ends.length - 1; count >= min; count -= 1) {
        const result = next(ends[count]!);
        if (result >= 0) return result;
      }
      return -1;
    };

  const repeatedGroup = (atom: Piece, min: number, max: number, lazy: boolean): Piece => {
    const from = (count: number, at: number, next: (at: number) => number): number => {
      const more = (): number => count < max ? atom(at, (end) => end === at ? -1 : from(count + 1, end, next)) : -1;
      if (count < min) return more();
      const first = lazy ? next(at) : more();
      return first >= 0 ? first : lazy ? more() : next(at);
    };
    return (at, next) => from(0, at, next);
  };

  const term = (): Piece => {
    const char = source[read]!;
    if (char === "^" || char === "$") {
      read += 1;
      return (at, next) => at === (char === "^" ? 0 : input.length) ? next(at) : -1;
    }
    if (char === "(") {
      const atom = group();
      const counts = quantifier();
      return counts ? repeatedGroup(atom, counts.min, counts.max, counts.lazy) : atom;
    }
    let end = read + 1;
    if (char === "\\") {
      assert.ok(!"bBkpPuxc0123456789".includes(source[end]!), `escape ${source.slice(read)}`);
      end += 1;
    } else if (char === "[") {
      while (source[end] !== "]") end += source[end] === "\\" ? 2 : 1;
      end += 1;
    }
    const width = character(source.slice(read, end));
    read = end;
    const counts = quantifier() ?? { min: 1, max: 1, lazy: false };
    return repeatedCharacter(width, counts.min, counts.max, counts.lazy);
  };

  const whole = alternatives();
  assert.equal(read, source.length, `not read whole: ${source}`);
  return (start: number): RegExpExecArray | null => {
    captures.fill(undefined);
    const end = whole(start, (at) => at);
    if (end < 0) return null;
    return Object.assign([input.slice(start, end), ...captures], { index: start, input }) as RegExpExecArray;
  };
}

/**
 * The characters of `run` that the expressions try while `scan` runs. Every expression that reads a text
 * holding `run` goes through the matcher above, `skipped` apart.
 */
export function triedCharacters<Result>(run: string, scan: () => Result, skipped?: string): { result: Result; tried: number } {
  let tried = 0;
  try {
    RegExp.prototype.exec = function (this: RegExp, input: string): RegExpExecArray | null {
      const at = input.indexOf(run);
      if (at < 0 || this.source === skipped) return originalExec.call(this, input);
      const match = backtracking(this.source, this.flags, input, (position) => {
        if (position >= at && position < at + run.length) tried += 1;
      });
      const stateful = this.global || this.sticky;
      for (let start = stateful ? this.lastIndex : 0; start <= input.length; start += 1) {
        const found = match(start);
        if (found) {
          if (stateful) this.lastIndex = start + found[0].length;
          return found;
        }
        if (this.sticky) break;
      }
      if (stateful) this.lastIndex = 0;
      return null;
    };
    const result = scan();
    return { result, tried };
  } finally {
    RegExp.prototype.exec = originalExec;
  }
}
