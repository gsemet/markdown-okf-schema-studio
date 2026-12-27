/**
 * The cost of the scans of wiki links and citations on a very long line (CR 701). The cost is counted in
 * characters read, not in time: for each character of the line, the count must not grow with the line.
 * The two tests of the citations rule run the patched package, as the bundle does: the test run loads
 * scripts/register-myst-patches.mjs.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import MarkdownIt from "markdown-it";

import { expandWikiLinks } from "../../../src/core/render/mystInlineTransforms";
import type { MystNode } from "../../../src/core/render/mystNode";
import { assertSameCost, originalExec, triedCharacters } from "./backtrackingCounter";

/**
 * The characters that the expression of the wiki links reads from each place it tries, without the `]]`
 * it ends on if it has one. One call tries many places, so counting calls would hide the whole cost.
 */
function wikiCost(size: number): number {
  const line = "[".repeat(size);
  const tree: MystNode = { type: "paragraph", children: [{ type: "text", value: line }] };
  let read = 0;
  try {
    RegExp.prototype.exec = function (this: RegExp, input: string): RegExpExecArray | null {
      const from = this.global || this.sticky ? this.lastIndex : 0;
      const found = originalExec.call(this, input);
      if (input === line) {
        const opening = new RegExp(this.source.replace(/\\\]\\\]$/u, ""), `${this.flags.replace(/[gy]/gu, "")}y`);
        for (let start = from; start <= (found?.index ?? input.length); start += 1) {
          opening.lastIndex = start;
          read += originalExec.call(opening, input)?.[0].length ?? 0;
        }
      }
      return found;
    };
    expandWikiLinks(tree);
  } finally {
    RegExp.prototype.exec = originalExec;
  }
  assert.deepEqual(tree.children, [{ type: "text", value: line }], "the text stays as written");
  return read / size;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-004#S4
test("CR 701: finding the wiki links of `[` repeated reads as much per character for 400 of them as for 200", (t) => {
  assertSameCost(t, "characters read per character", [wikiCost(200), wikiCost(400)]);
});

const STRING_READS = ["match", "search", "includes", "indexOf", "startsWith"] as const;
const EXPRESSION_READS = ["test", "exec"] as const;

type Reading = (this: unknown, ...args: unknown[]) => unknown;

/** The length of the texts given to the string and expression methods while `scan` runs. */
function lengthsRead<Result>(scan: () => Result): { result: Result; read: number } {
  let read = 0;
  const strings = String.prototype as unknown as Record<string, Reading>;
  const expressions = RegExp.prototype as unknown as Record<string, Reading>;
  const originals = [
    ...STRING_READS.map((name) => ({ target: strings, name, method: strings[name]!, ofSubject: true })),
    ...EXPRESSION_READS.map((name) => ({ target: expressions, name, method: expressions[name]!, ofSubject: false })),
  ];
  try {
    for (const { target, name, method, ofSubject } of originals) {
      target[name] = function (this: unknown, ...args: unknown[]): unknown {
        read += ((ofSubject ? this : args[0]) as string).length;
        return method.apply(this, args);
      };
    }
    const result = scan();
    return { result, read };
  } finally {
    for (const { target, name, method } of originals) target[name] = method;
  }
}

/** What the citations rule reads for each character of `line`: what the parser reads with it, less without. */
async function addressCheckCost(line: string): Promise<number> {
  const { citationsPlugin } = await import("markdown-it-myst");
  const parser = new MarkdownIt().use(citationsPlugin);
  const plain = new MarkdownIt();
  const cited = lengthsRead(() => parser.parse(line, {}));
  const uncited = lengthsRead(() => plain.parse(line, {}));
  assert.deepEqual(cited.result, uncited.result, "the line holds no citation");
  return (cited.read - uncited.read) / line.length;
}

for (const unit of ["[^", "["]) {
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S4
  test(`CR 701: the address check of the citations rule reads as much per character for 400 characters of \`${unit}\` repeated as for 200`, async (t) => {
    assertSameCost(t, "characters read per character", [
      await addressCheckCost(unit.repeat(200 / unit.length)),
      await addressCheckCost(unit.repeat(400 / unit.length)),
    ]);
  });
}

/** The characters of a long key, followed by a line break, that the expressions of the rule try. */
async function keyCost(size: number): Promise<number> {
  const { citationsPlugin } = await import("markdown-it-myst");
  const parser = new MarkdownIt().use(citationsPlugin);
  const key = "a".repeat(size);
  const source = `[@${key}\n b] and [@seen]`;
  // The inline rules alone: the other steps of the parser read the text once, whatever the citations rule does.
  const { result, tried } = triedCharacters(key, () => {
    const tokens: ReturnType<typeof parser.parseInline> = [];
    parser.inline.parse(source, parser, {}, tokens);
    return tokens;
  });
  assert.deepEqual(
    result.filter((token) => token.type === "cite").map((token) => [token.meta.kind, token.meta.label]),
    [["narrative", key], ["parenthetical", "seen"]],
  );
  return tried / size;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S4
test("CR 701: a citation key followed by a line break is read as often for 400 characters as for 200", async (t) => {
  assertSameCost(t, "characters tried per character", [await keyCost(200), await keyCost(400)]);
});
