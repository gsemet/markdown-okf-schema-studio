/**
 * The cost of the four scans of the renderer that a very long line, or thousands of consecutive labels,
 * slowed down (CR 693). The cost is counted in characters tried or nodes read, not in time: for each
 * character or label of the input, the count must not grow with the size of the input.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { splitIntoRenderChunks } from "../../../src/core/render/incrementalRender";
import { normalizeAnchors } from "../../../src/core/render/mystInlineTransforms";
import type { MystNode } from "../../../src/core/render/mystNode";

const originalExec = RegExp.prototype.exec;

/** The cost per unit at a size and at twice that size must be the same. */
function assertSameCost(t: TestContext, unit: string, costs: readonly [number, number]): void {
  const [small, large] = costs;
  t.diagnostic(`${unit}: ${small.toFixed(2)} at the size, ${large.toFixed(2)} at twice the size`);
  assert.ok(small > 0 && large > 0, "the reads are counted");
  assert.ok(large <= small * 1.1, `${unit} grows with the size: ${small.toFixed(2)} then ${large.toFixed(2)}`);
}

/** Matches from `at`, then calls `next` with the end; the end of the whole match, or -1. */
type Piece = (at: number, next: (at: number) => number) => number;

/**
 * A small backtracking matcher for the expressions of the chunk cut: it tries what a backtracking engine
 * tries and tells `tried` each character it tests. It refuses the syntax it does not know.
 */
function backtracking(source: string, flags: string, input: string, tried: (at: number) => void) {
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

/** The split of the document into lines: V8 runs it at every position, whatever the expression. */
const LINE_BREAKS = /\r\n|\r|\n/u.source;

/**
 * The characters of `run` that the expressions try while `scan` runs. Every expression that reads a text
 * holding `run` goes through the matcher above, the split into lines apart.
 */
function triedCharacters<Result>(run: string, scan: () => Result): { result: Result; tried: number } {
  let tried = 0;
  try {
    RegExp.prototype.exec = function (this: RegExp, input: string): RegExpExecArray | null {
      const at = input.indexOf(run);
      if (at < 0 || this.source === LINE_BREAKS) return originalExec.call(this, input);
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

const DEFINITION = "[far]: https://example.org/far";

/** A document of over 16,384 characters and 120 lines, cut into chunks, with `line` in its middle. */
function around(line: string, definition: boolean): string {
  const filler = Array.from({ length: 700 }, (_, index) => {
    if (index % 4 === 0) return `## Heading ${index}`;
    return index % 4 === 2 ? "Some words of a paragraph, long enough to fill the page." : "";
  }).join("\n");
  const use = definition ? "Use [far] here.\n\n" : "";
  const end = definition ? `\n${DEFINITION}\n` : "";
  return `${use}${filler}\n\n${line}\n\n${filler}\n${end}`;
}

interface Scanned {
  readonly line: (run: string) => string;
  readonly run: (size: number) => string;
  readonly definition: boolean;
  /** What the long line says, without its run, when it defines a label. */
  readonly short?: string;
}

/** The cost of cutting the document with `line(size)`, per character of the run that makes the line long. */
function cutCost(size: number, { line, run, definition, short }: Scanned): number {
  const long = run(size);
  assert.equal(long.length, size);
  const expected = splitIntoRenderChunks(around(short ?? "A short line.", definition), 1);
  assert.ok(expected !== undefined && expected.length > 10, "the document is cut into chunks");
  assert.equal(expected.filter((chunk) => chunk.numbered).length, short === undefined ? 0 : 1, "the label is read");
  const markdown = around(line(long), definition);
  assert.ok(markdown.length > 16_384 && markdown.split("\n").length >= 120, "the document is really scanned");
  const { result, tried } = triedCharacters(long, () => splitIntoRenderChunks(markdown, 1));
  assert.ok(result !== undefined, "the document with the long line is cut into chunks");
  assert.deepEqual(result.map((chunk) => chunk.startLine), expected.map((chunk) => chunk.startLine));
  assert.deepEqual(result.map((chunk) => chunk.definitions), expected.map((chunk) => chunk.definitions));
  assert.deepEqual(result.map((chunk) => chunk.numbered), expected.map((chunk) => chunk.numbered));
  if (definition) assert.equal(result[0]!.definitions, `\n\n${DEFINITION}\n`, "the definition is given where it is used");
  return tried / size;
}

const LINES = [
  { name: "`[^` repeated", line: (run: string) => run, run: (size: number) => "[^".repeat(size / 2), definition: false },
  {
    name: "a `:name:` line with a long run of spaces",
    // The reference needs the label `a b` of the line: without it, the document is not cut.
    line: (run: string) => `:name: a${run}b\n\n{ref}\`a b\``,
    short: ":name: a b\n\n{ref}`a b`",
    run: (size: number) => " ".repeat(size),
    definition: false,
  },
  { name: "`[` repeated", line: (run: string) => run, run: (size: number) => "[".repeat(size), definition: true },
];

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S20
for (const scanned of LINES) {
  test(`CR 693: cutting a document tries each character of ${scanned.name} as often for 400 of them as for 200`, (t) => {
    assertSameCost(t, "characters tried per character", [cutCost(200, scanned), cutCost(400, scanned)]);
  });
}

/** `root` with every node and children list counting what is read from it, the lists written later too. */
function counting(root: MystNode): { tree: MystNode; reads: () => number } {
  let reads = 0;
  const counted = new WeakSet<object>();
  const isIndex = (key: string | symbol): boolean => typeof key === "string" && String(Number(key)) === key;
  const list = (nodes: MystNode[]): MystNode[] => {
    if (counted.has(nodes)) return nodes;
    const proxy = new Proxy(nodes, {
      get: (target, key, receiver) => {
        if (isIndex(key)) reads += 1;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    counted.add(proxy);
    return proxy;
  };
  const node = (value: MystNode): MystNode => {
    if (value.children) value.children = list(value.children.map(node));
    return new Proxy(value, {
      get: (target, key, receiver) => {
        reads += 1;
        return Reflect.get(target, key, receiver) as unknown;
      },
      set: (target, key, written, receiver) =>
        Reflect.set(target, key, Array.isArray(written) ? list(written as MystNode[]) : written, receiver),
    });
  };
  return { tree: node(root), reads: () => reads };
}

const FOLLOWING: Record<string, (count: number) => MystNode> = {
  "a paragraph": () => ({ type: "paragraph", children: [{ type: "text", value: "Text." }] }),
  // A title that is as long as the run: reading its text again for each label shows in the count.
  "a heading": (count) => ({
    type: "heading",
    depth: 2,
    children: Array.from({ length: count }, (): MystNode => ({ type: "text", value: "Title " })),
  }),
  "a list": () => ({ type: "list", children: [{ type: "listItem", children: [] }] }),
};

/** The nodes read for each of `count` consecutive labels before `following`, the icons checked. */
function labelCost(count: number, following: (count: number) => MystNode): number {
  const names = Array.from({ length: count }, (_, index) => `label-${index}`);
  const block = following(count);
  const { tree, reads } = counting({
    type: "root",
    children: [...names.map((label): MystNode => ({ type: "mystTarget", label })), block],
  });
  assert.deepEqual([...normalizeAnchors(tree)], names);
  const cost = reads() / count;
  const icon = (node: MystNode): unknown => (node.data?.hProperties as Record<string, unknown> | undefined)?.["data-okf-label"];
  if (block.type === "list") {
    const rows = tree.children!;
    assert.equal(rows.length, 2 * count + 1);
    assert.deepEqual(
      names.map((_, index) => [rows[2 * index]!.type, rows[2 * index + 1]!.label]),
      names.map((name) => ["okfAnchorRow", name]),
    );
  } else {
    const placed = tree.children![count]!.children!.slice(0, count);
    assert.deepEqual(placed.map(icon), [...names].reverse());
  }
  return cost;
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S6
for (const [name, following] of Object.entries(FOLLOWING)) {
  test(`CR 693: placing the icons of 400 consecutive labels before ${name} reads as much per label as for 200`, (t) => {
    assertSameCost(t, "nodes read per label", [labelCost(200, following), labelCost(400, following)]);
  });
}
