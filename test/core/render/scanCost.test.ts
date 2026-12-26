/**
 * The cost of two scans of the renderer (CR 686): the ids given to the anchor icons of the labels, and
 * the raw HTML tags of a line. The cost is counted in characters read, not in time: for each character
 * of the input, the count must not grow with the size of the input.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { isDeepStrictEqual } from "node:util";

import { splitIntoRenderChunks } from "../../../src/core/render/incrementalRender";
import { resolveAnchorIds } from "../../../src/core/render/mystInlineTransforms";

const originalExec = RegExp.prototype.exec;
const originalIncludes = String.prototype.includes;
const originalIndexOf = String.prototype.indexOf;

/** The characters read for each character of the input, at a size and at twice that size. */
function assertSameCost(t: TestContext, sizes: readonly [number, number], costs: readonly [number, number]): void {
  const [small, large] = costs;
  t.diagnostic(`characters read per character of input: ${small.toFixed(2)} at ${sizes[0]}, ${large.toFixed(2)} at ${sizes[1]}`);
  assert.ok(small > 0 && large > 0, "the reads are counted");
  assert.ok(large <= small * 1.1, `the cost per character grows with the size: ${small.toFixed(2)} then ${large.toFixed(2)}`);
}

/** The characters `includes`, `indexOf` and `exec` read while `run` runs: up to the match, else to the end. */
function searchReads<Result>(run: () => Result): { result: Result; read: number } {
  let read = 0;
  const search = <Found>(original: (needle: string, from?: number) => Found) =>
    function (this: string, needle: string, from = 0): Found {
      const at = originalIndexOf.call(this, needle, from);
      read += (at < 0 ? this.length : at + needle.length) - from;
      return original.call(this, needle, from);
    };
  try {
    String.prototype.includes = search(originalIncludes);
    String.prototype.indexOf = search(originalIndexOf);
    RegExp.prototype.exec = function (this: RegExp, input: string): RegExpExecArray | null {
      const from = this.global || this.sticky ? this.lastIndex : 0;
      const found = originalExec.call(this, input);
      read += (found ? found.index + found[0].length : input.length) - from;
      return found;
    };
    const result = run();
    return { result, read };
  } finally {
    String.prototype.includes = originalIncludes;
    String.prototype.indexOf = originalIndexOf;
    RegExp.prototype.exec = originalExec;
  }
}

/**
 * The characters each `exec` on `line` (or on a start of it) reads while `run` runs. One call hides the
 * whole cost of an expression that reads far at each start position, so each attempt of the call is run
 * again alone, by a sticky copy: it reads the length of its match on the line closed by `>`, or 1.
 * `matches` holds what the counted calls found, each match with its groups.
 */
function attemptReads<Result>(line: string, run: () => Result): { result: Result; read: number; matches: string[][] } {
  let read = 0;
  const matches: string[][] = [];
  try {
    RegExp.prototype.exec = function (this: RegExp, input: string): RegExpExecArray | null {
      const from = this.global || this.sticky ? this.lastIndex : 0;
      const found = originalExec.call(this, input);
      // Calls on the whole document are left out: `split` calls `exec` at every position.
      if (input === "" || !line.startsWith(input)) return found;
      const attempt = new RegExp(this.source, `${[...this.flags].filter((flag) => flag !== "g" && flag !== "y").join("")}y`);
      const closed = `${input}>`;
      for (let at = from; at < (found ? found.index : input.length); at += 1) {
        attempt.lastIndex = at;
        read += originalExec.call(attempt, closed)?.[0].length ?? 1;
      }
      if (found) {
        read += found[0].length;
        matches.push([...found]);
      }
      return found;
    };
    const result = run();
    return { result, read, matches };
  } finally {
    RegExp.prototype.exec = originalExec;
  }
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S5
test("CR 686: giving the anchor icons their ids reads no more of each character for 200 labels than for 100", (t) => {
  const cost = (count: number): number => {
    const names = Array.from({ length: count }, (_, index) => `label-${index}`);
    const page = names.map((name) => `<p><span data-okf-anchor-id="${name}"></span>text</p>\n`).join("");
    const labels = new Set(names);
    const { result, read } = searchReads(() => resolveAnchorIds(page, labels));
    assert.equal(result, names.map((name) => `<p><span id="${name}"></span>text</p>\n`).join(""));
    return read / page.length;
  };
  assertSameCost(t, [100, 200], [cost(100), cost(200)]);
});

/** A long document that is cut into chunks, with `line` in the middle of it. */
function around(line: string): string {
  const filler = Array.from({ length: 700 }, (_, index) => {
    if (index % 4 === 0) return `## Heading ${index}`;
    return index % 4 === 2 ? "Some words of a paragraph, long enough." : "";
  }).join("\n");
  return `${filler}\n\n${line}\n\n${filler}\n`;
}

// The line starts with a closed tag: on a line with no `>` at all, a guard on the whole line would be enough.
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S18
test("CR 686: reading the tags of a line reads no more of each character for 400 tags never closed than for 200", (t) => {
  const starts = (markdown: string): number[] | undefined =>
    splitIntoRenderChunks(markdown, 1)?.map((chunk) => chunk.startLine);
  const expected = starts(around("A short line."));
  assert.ok(expected !== undefined && expected.length > 10, "the document is cut into chunks");
  const cost = (count: number): number => {
    const line = `<br> ${"<a ".repeat(count)}`;
    const markdown = around(line);
    const { result, read, matches } = attemptReads(line, () => starts(markdown));
    assert.deepEqual(result, expected);
    // Other expressions read the line too: only the tag expression finds `<br>` with these three groups.
    assert.ok(matches.some((match) => isDeepStrictEqual(match, ["<br>", "", "br", ""])),
      "the calls of the tag expression on the long line are counted");
    return read / line.length;
  };
  assertSameCost(t, [200, 400], [cost(200), cost(400)]);
});
