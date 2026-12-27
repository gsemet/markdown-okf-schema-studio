/**
 * The cost of the four scans of the renderer that a very long line, or thousands of consecutive labels,
 * slowed down (CR 693). The cost is counted in characters tried or nodes read, not in time: for each
 * character or label of the input, the count must not grow with the size of the input.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { splitIntoRenderChunks } from "../../../src/core/render/incrementalRender";
import { normalizeAnchors } from "../../../src/core/render/mystInlineTransforms";
import type { MystNode } from "../../../src/core/render/mystNode";
import { assertSameCost, triedCharacters } from "./backtrackingCounter";

/** The split of the document into lines: V8 runs it at every position, whatever the expression. */
const LINE_BREAKS = /\r\n|\r|\n/u.source;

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
  const { result, tried } = triedCharacters(long, () => splitIntoRenderChunks(markdown, 1), LINE_BREAKS);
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
