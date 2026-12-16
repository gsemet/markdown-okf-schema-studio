/**
 * The context tag split (`repairGroupedContextTagHtml`) splits the pairs around one HTML block with
 * one parse where it can. It is checked here against the plain algorithm, kept as the reference: one
 * parse of the lines inside each pair. Both must build the same tree, positions included.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";

import { html as parse5Html } from "parse5";

import { offsetNodeLines } from "../../../src/core/render/mystBlockTransforms";
import { loadEngine, MYST_PARSE_OPTIONS, type MystEngine } from "../../../src/core/render/mystEngine";
import { isContextTagOpenLine, repairGroupedContextTagHtml } from "../../../src/core/render/mystContextTags";
import { expandGithubAlertsWithLines, mapAlertSourceLines } from "../../../src/core/render/mystGithubAlerts";
import type { MystNode } from "../../../src/core/render/mystNode";

type Parse = MystEngine["mystParse"];

const HTML_TAG_NAMES = new Set(Object.values(parse5Html.TAG_NAMES).map((name) => name.toLowerCase()));

function referencePair(first: string, last: string): boolean {
  const name = /^<\/([a-z][a-z0-9_-]*)>$/u.exec(last)?.[1];
  return name !== undefined && !HTML_TAG_NAMES.has(name) && isContextTagOpenLine(first) && first === `<${name}>`;
}

function referenceSplit(node: MystNode, mystParse: Parse, depth: number): MystNode[] | undefined {
  if (depth >= 256 || node.type !== "html" || node.value === undefined) return undefined;
  const lines = node.value.split(/\r?\n/u);
  if (lines.length < 3 || !referencePair(lines[0]!, lines.at(-1)!)) return undefined;
  const sourceLine = node.position?.start?.line;
  const endLine = node.position?.end?.line
    ?? (sourceLine === undefined ? undefined : sourceLine + lines.length - 1);
  const expanded = expandGithubAlertsWithLines(lines.slice(1, -1).join("\n"));
  const body = mystParse(expanded.text, MYST_PARSE_OPTIONS);
  mapAlertSourceLines(body, expanded);
  referenceRepair(body, mystParse, depth + 1);
  if (sourceLine !== undefined) offsetNodeLines(body, sourceLine);
  return [
    { type: "html", value: lines[0], position: sourceLine === undefined ? undefined : { start: { line: sourceLine } } },
    ...(body.children ?? []),
    { type: "html", value: lines.at(-1), position: endLine === undefined ? undefined : { end: { line: endLine } } },
  ];
}

function referenceRepair(node: MystNode, mystParse: Parse, depth = 0): void {
  if (!node.children) return;
  const children: MystNode[] = [];
  for (const child of node.children) {
    const replacement = referenceSplit(child, mystParse, depth);
    if (replacement) {
      children.push(...replacement);
    } else {
      referenceRepair(child, mystParse, depth);
      children.push(child);
    }
  }
  node.children = children;
}

/** Asserts that both algorithms build the same tree from `root`; true when they split a block of it. */
function same(root: MystNode, mystParse: Parse, label: string): boolean {
  const expected = structuredClone(root);
  referenceRepair(expected, mystParse);
  const actual = structuredClone(root);
  repairGroupedContextTagHtml(actual, mystParse);
  assert.deepStrictEqual(actual, expected, label);
  return !isDeepStrictEqual(actual, root);
}

/** A tree whose only block is the raw HTML `value`, from line `start` when it has a position. */
function block(value: string, start?: number, end?: number): MystNode {
  const position = start === undefined ? undefined : { start: { line: start }, ...(end === undefined ? {} : { end: { line: end } }) };
  return { type: "root", children: [{ type: "html", value, position }] };
}

function nested(depth: number, body = "body", name = "ctx-x"): string {
  return `<${name}>\n`.repeat(depth) + body + `\n</${name}>`.repeat(depth);
}

const DOCUMENTS: Record<string, string> = {
  "a shallow pair": "<example>\nbody\n</example>\n",
  "nested pairs, no blank line": "intro\n\n<outer>\n<middle>\n<inner>\ntext\n</inner>\n</middle>\n</outer>\n\noutro\n",
  "nested pairs with blank lines between them": "<outer>\n\n<middle>\n\n<inner>\n\ntext\n\n</inner>\n</middle>\n\n</outer>\n",
  "pairs in pairs with blank lines around the inner block": "<outer>\n<middle>\n\ntext\n\n</middle>\n</outer>\n",
  "mismatched names": "<outer>\n<middle>\n<inner>\ntext\n</middle>\n</inner>\n</outer>\n",
  "a mismatched outer pair": "<outer>\n<middle>\ntext\n</middle>\n</inner>\n",
  "sibling pairs inside a pair": "<outer>\n<middle>\n</middle>\nx\n<inner>\n</inner>\n</outer>\n",
  "names with an underscore": "<outer>\n<y_c>\n<leaf>\ntext\n</leaf>\n</y_c>\n</outer>\n",
  "a GitHub alert inside": "<outer>\n<middle>\n<inner>\n> [!NOTE]\n> careful\n</inner>\n</middle>\n</outer>\n",
  "a GitHub alert with lazy lines before the closing tags": "<outer>\n<middle>\n> [!TIP] Title\n> careful\nlazy\n</middle>\n</outer>\n",
  "an alert marker inside a code fence": "<outer>\n<middle>\n```\n> [!NOTE]\n```\n</middle>\n</outer>\n",
  "Markdown between the tags": "<outer>\n<middle>\n# Heading\n- item with *emphasis*\n(label)=\n```{note}\nx\n```\n</middle>\n</outer>\n",
  "CRLF line ends": "<outer>\r\n<middle>\r\n<inner>\r\ntext\r\n</inner>\r\n</middle>\r\n</outer>\r\n",
  "in a quote and in a list item": "> <outer>\n> <middle>\n> text\n> </middle>\n> </outer>\n\n- <inner>\n  <leaf>\n  text\n  </leaf>\n  </inner>\n",
  "a block deeper than 256": `intro\n\n${nested(300, "# deep\ntext")}\n`,
};

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-005#S7
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("the context tag split builds the tree of the plain algorithm from parsed documents", async () => {
  const { mystParse } = await loadEngine();
  const unsplit: string[] = [];
  for (const [label, text] of Object.entries(DOCUMENTS)) {
    if (!same(mystParse(text, MYST_PARSE_OPTIONS), mystParse, label)) unsplit.push(label);
  }
  // Blank lines around every tag leave no raw block with a pair around it, and neither does a mismatch.
  assert.deepStrictEqual(unsplit, [
    "nested pairs with blank lines between them",
    "pairs in pairs with blank lines around the inner block",
    "a mismatched outer pair",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-005#S7
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("the context tag split builds the tree of the plain algorithm from raw blocks, with or without positions", async () => {
  const { mystParse } = await loadEngine();
  const values: Record<string, string> = {
    "CRLF": nested(5).replaceAll("\n", "\r\n"),
    "deeper than 256": nested(300),
    "a blank line inside": nested(4, "one\n \t\ntwo"),
    "a lone carriage return": nested(4, "one\rtwo"),
    "a null character": nested(4, "one\u0000two"),
    "spaces around lines": nested(4, "  indented  \n\ttab"),
    "an alert": nested(4, "> [!WARNING]\n> careful"),
  };
  for (const [label, value] of Object.entries(values)) {
    assert.ok(same(block(value), mystParse, `${label}, no position`), label);
    assert.ok(same(block(value, 7), mystParse, `${label}, a first line`), label);
    assert.ok(same(block(value, 7, 900), mystParse, `${label}, both lines`), label);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-005#S7
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("the context tag split builds the tree of the plain algorithm for every short body of mixed lines", async () => {
  const { mystParse } = await loadEngine();
  const lines = ["<outer>", "</outer>", "<y_c>", "</y_c>", "<div>", "text", "", "> [!NOTE]", "```"];
  let bodies = [""];
  for (let length = 1; length <= 3; length += 1) {
    bodies = bodies.flatMap((body) => lines.map((line) => (length === 1 ? line : `${body}\n${line}`)));
    for (const body of bodies) {
      const value = `<outer>\n${body}\n</outer>`;
      assert.ok(same(block(value, 3), mystParse, JSON.stringify(value)), JSON.stringify(value));
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("a deeply nested block with no blank line takes one parse for all its split levels", async () => {
  const { mystParse } = await loadEngine();
  let calls = 0;
  const counting: Parse = (...args) => { calls += 1; return mystParse(...args); };
  const root = block(nested(20_000), 1, 40_001);
  repairGroupedContextTagHtml(root, counting);
  assert.equal(calls, 1);
  assert.equal(root.children?.length, 2 * 256 + 1);
});
