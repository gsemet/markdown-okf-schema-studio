/**
 * The cost of thousands of footnotes (CR 729): the move of the notes to the end of the document by the
 * patched markdown-it-footnote, and the search of the label line of each definition. The cost is counted
 * in elements copied or lines read, not in time: for each note, the count must not grow with the number
 * of notes. Both results are compared with the former ones.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import MarkdownIt from "markdown-it";

import { footnoteLabelLines } from "../../../src/core/render/mystFootnotes";
import type { MystNode } from "../../../src/core/render/mystNode";
import { assertSameCost } from "./backtrackingCounter";

type Plugin = (md: MarkdownIt) => void;

/**
 * The package as the run loads it, patched, and as it is on disk: the file read from node_modules and
 * loaded from a `data:` address is not patched, and it imports nothing.
 */
async function footnotePlugins(): Promise<{ patched: Plugin; unpatched: Plugin }> {
  const file = path.resolve(__dirname, "../../../../node_modules/markdown-it-footnote/index.mjs");
  const address = `data:text/javascript;base64,${fs.readFileSync(file).toString("base64")}`;
  const load = async (specifier: string): Promise<Plugin> => ((await import(specifier)) as { default: Plugin }).default;
  const plugins = { patched: await load("markdown-it-footnote"), unpatched: await load(address) };
  assert.notEqual(String(plugins.patched), String(plugins.unpatched), "the package under test is patched");
  return plugins;
}

const notes = (count: number): string => Array.from({ length: count },
  (_, index) => `Text ${index}[^n${index}].\n\n[^n${index}]: Note ${index}.\n`).join("\n");

/** The elements `concat` copies while `source` is parsed, per note. */
function copiedPerNote(plugin: Plugin, count: number): number {
  const parser = new MarkdownIt().use(plugin);
  const source = notes(count);
  const original = Array.prototype.concat;
  let copied = 0;
  let tokens;
  try {
    Array.prototype.concat = function (this: unknown[], ...args: unknown[]): unknown[] {
      const result = (original as (...items: unknown[]) => unknown[]).apply(this, args);
      copied += result.length;
      return result;
    } as typeof original;
    tokens = parser.parse(source, {});
  } finally {
    Array.prototype.concat = original;
  }
  assert.equal(tokens.filter((token) => token.type === "footnote_open").length, count);
  // Every note also gives one token at least to the list it is appended to.
  return (copied + tokens.length) / count;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S5
test("CR 729: the footnotes rule copies as little for each note of 400 as for each of 200", async (t) => {
  const { patched } = await footnotePlugins();
  assertSameCost(t, "tokens copied per note", [copiedPerNote(patched, 200), copiedPerNote(patched, 400)]);
});

/** A generator of texts and choices that is the same on every run. */
function random(seed: number) {
  let state = seed;
  const below = (limit: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % limit;
  };
  const joined = (choices: readonly string[], most: number): string =>
    Array.from({ length: 1 + below(most) }, () => choices[below(choices.length)]!).join("");
  return { below, joined };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S5
test("CR 729: the tokens of the footnotes are those of the unpatched package", async () => {
  const { patched, unpatched } = await footnotePlugins();
  const parsers = [unpatched, patched].map((plugin) => new MarkdownIt().use(plugin));
  const pieces = [
    "text ", "[^a]", "[^a]", "[^b]", "[^c]", "^[in line]", "\n", "\n", "\n\n", "[^a]: ", "[^b]: ", "[^c]: ", "    ",
    "- ", "> ", "# ", "```\n", "**", "[link](x)", "\t",
  ];
  let noted = 0;
  for (let seed = 1; seed <= 4_000; seed += 1) {
    const source = random(seed).joined(pieces, 40);
    const [expected, result] = parsers.map((parser) => JSON.stringify(parser.parse(source, {})));
    assert.equal(result, expected, JSON.stringify(source));
    if (expected!.includes("\"footnote_open\"")) noted += 1;
  }
  assert.ok(noted > 500, `${noted} texts with a note`);
});

const definition = (label: string, line: number): MystNode => ({
  type: "footnoteDefinition",
  identifier: label.toLowerCase(),
  label,
  children: [{ type: "paragraph", position: { start: { line }, end: { line } }, children: [] }],
});

/** The source lines read for each of `count` definitions written in a list, whose label line is not found. */
function linesReadPerDefinition(count: number): number {
  const sourceLines = Array.from({ length: count }, (_, index) => `- [^n${index}]: Note ${index}.`);
  let read = 0;
  const counted = new Proxy(sourceLines, {
    get: (target, key, receiver) => {
      if (typeof key === "string" && String(Number(key)) === key) read += 1;
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  const root: MystNode = { type: "root", children: sourceLines.map((_, index) => definition(`n${index}`, index + 1)) };
  assert.equal(footnoteLabelLines(root, counted).size, 0);
  return read / count;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S10
test("CR 729: finding the label lines of 400 definitions reads as many lines for each as for 200", (t) => {
  assertSameCost(t, "lines read per definition", [linesReadPerDefinition(200), linesReadPerDefinition(400)]);
});

/** The label lines as they were found before CR 729: the lines above each definition, one by one. */
function formerLabelLines(definitions: readonly MystNode[], sourceLines: readonly string[]): Map<string, number> {
  const lines = new Map<string, number>();
  for (const node of definitions) {
    const identifier = node.identifier?.toLowerCase();
    const bodyLine = node.children?.find((child) => child.position?.start?.line !== undefined)?.position?.start?.line;
    if (identifier === undefined || bodyLine === undefined || lines.has(identifier)) continue;
    const written = (node.label ?? node.identifier ?? "").replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const label = new RegExp(`^ {0,3}\\[\\^${written}\\]:`, "iu");
    for (let line = Math.min(bodyLine, sourceLines.length); line >= 1; line -= 1) {
      if (label.test(sourceLines[line - 1]!)) {
        lines.set(identifier, line);
        break;
      }
    }
  }
  return lines;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S10
test("CR 729: the label lines of footnotes are those found by reading the lines above each definition", () => {
  const labels = ["a", "A", "b", "a.b", "a]b", "x*", "σ", "ς", "Σ", "ss", "ß", "ẞ", "s", "ſ", "k", "K", "1"];
  const openings = ["", "", " ", "   ", "    ", "- ", "> "];
  let found = 0;
  for (let seed = 1; seed <= 3_000; seed += 1) {
    const { below } = random(seed);
    const pick = (choices: readonly string[]): string => choices[below(choices.length)]!;
    const sourceLines = Array.from({ length: below(12) }, () => (below(4) === 0
      ? "text"
      : `${pick(openings)}[^${pick(labels)}]${below(6) === 0 ? "" : ":"} note`));
    const definitions = Array.from({ length: below(8) }, () => definition(pick(labels), 1 + below(14)));
    const expected = formerLabelLines(definitions, sourceLines);
    const result = footnoteLabelLines({ type: "root", children: definitions }, sourceLines);
    assert.deepEqual([...result], [...expected], JSON.stringify({ sourceLines, definitions }));
    found += expected.size;
  }
  assert.ok(found > 1_000, `${found} label lines found`);
});
