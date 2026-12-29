/**
 * The cost of the reading of dollar amounts on a very long line (CR 729). The cost is counted in
 * characters read by the string methods, not in time: for each character of the line, the count must
 * not grow with the line. The text returned is compared with the one of the former reading.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { prepareDollarAmounts } from "../../../src/core/render/mystInlineTransforms";
import { assertSameCost } from "./backtrackingCounter";
import { formerPrepareDollarAmounts } from "./formerDollarAmounts";

type Reading = (this: string, ...args: unknown[]) => unknown;

/** The characters each string method reads, from the length of its text, its result and its arguments. */
const READS: Record<string, (length: number, result: unknown, args: unknown[]) => number> = {
  charCodeAt: () => 1,
  startsWith: (_length, _result, [needle]) => (needle as string).length,
  slice: (_length, result) => (result as string).length,
  indexOf: (length, result, [needle, from = 0]) => ((result as number) < 0
    ? Math.max(0, length - (from as number))
    : (result as number) - (from as number) + (needle as string).length),
  lastIndexOf: (length, result, [needle, from = length]) => ((result as number) < 0
    ? Math.max(0, from as number)
    : Math.max(0, (from as number) - (result as number)) + (needle as string).length),
};

function charactersRead(scan: () => void): number {
  const strings = String.prototype as unknown as Record<string, Reading>;
  const originals = Object.keys(READS).map((name) => [name, strings[name]!] as const);
  let read = 0;
  try {
    for (const [name, original] of originals) {
      strings[name] = function (this: string, ...args: unknown[]): unknown {
        const result = original.apply(this, args);
        read += READS[name]!(this.length, result, args);
        return result;
      };
    }
    scan();
  } finally {
    for (const [name, original] of originals) strings[name] = original;
  }
  return read;
}

const filled = (unit: string, size: number): string => unit.repeat(Math.ceil(size / unit.length)).slice(0, size);

/** Runs of backticks, each shorter than the one before: none is closed by a run as long. */
function shorterRuns(size: number): string {
  const runs: string[] = [];
  for (let length = 1, total = 0; total < size; total += length + 1, length += 1) runs.push("`".repeat(length));
  return `a $ ${runs.reverse().join(" ")}`;
}

const LINES: Array<{ name: string; line: (size: number) => string }> = [
  { name: "a backtick, a space, `$`, a space", line: (size) => filled("` $ ", size) },
  { name: "`$`, a backtick, a space", line: (size) => filled("$` ", size) },
  { name: "`<a $`", line: (size) => filled("<a $", size) },
  { name: "`<a` after one `$`", line: (size) => `$ ${filled("<a", size)}` },
  { name: "one run of backticks inside the line", line: (size) => `a $ ${"`".repeat(size)}` },
  { name: "runs of backticks of decreasing length", line: shorterRuns },
];

// @tests_req SwRS-MDOKFSTUDIO-MYST-025#S3
for (const { name, line } of LINES) {
  test(`CR 729: reading the dollar amounts of ${name} reads each character as often at twice the size`, (t) => {
    const cost = (size: number): number => {
      const source = line(size);
      const expected = formerPrepareDollarAmounts(source);
      let result = "";
      const read = charactersRead(() => { result = prepareDollarAmounts(source); });
      assert.equal(result, expected, "the text is the one of the former reading");
      return read / source.length;
    };
    assertSameCost(t, "characters read per character", [cost(4_000), cost(8_000)]);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-025#S3
test("CR 729: the dollar amounts of ordinary and hostile texts are read as before", () => {
  const pieces = [
    "$", "$", "$", "$$", "`", "`", "``", "```", "````", "~", "~~~", "<", "<a", "</a", "<!--", "-->", ">", "<!", "<?",
    "\\", "\\\\", " ", " ", " ", "   ", "    ", "\n", "\n", "\r\n", "\t", "x", "5", "0", "(", ".", "price ",
  ];
  let state = 729;
  const below = (limit: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % limit;
  };
  let masked = 0;
  for (let run = 0; run < 40_000; run += 1) {
    const source = Array.from({ length: 1 + below(24) }, () => pieces[below(pieces.length)]!).join("");
    const expected = formerPrepareDollarAmounts(source);
    assert.equal(prepareDollarAmounts(source), expected, JSON.stringify(source));
    if (expected !== source) masked += 1;
  }
  assert.ok(masked > 5_000, `${masked} texts with a masked dollar`);
});
