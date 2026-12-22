/**
 * The cost of reading a selection from the tree: it reads around the two points, so the nodes read do
 * not grow with the other blocks of the page (CR-663), and walking up from a text costs per level,
 * not per level and per text.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { isChromeProbe } from "../../../src/core/export/chromeMarks";
import { RawCopyTree, type RawCopyPoint, type RawCopyTreeAdapter } from "../../../src/core/mapping/rawCopyTree";

interface Node {
  tag: string;
  text?: string;
  classes?: string[];
  line?: number;
  parent?: Node;
  children: Node[];
}

const element = (parent: Node | undefined, tag: string, more: Partial<Node> = {}): Node => {
  const node: Node = { tag, children: [], ...(parent ? { parent } : {}), ...more };
  parent?.children.push(node);
  return node;
};
const text = (parent: Node, value: string): Node => element(parent, "#text", { text: value });

/** An adapter that tells every node it is asked about. */
function counting(seen: (node: Node) => void): RawCopyTreeAdapter<Node> {
  const read = <T>(node: Node, value: T): T => {
    seen(node);
    return value;
  };
  return {
    isText: (node) => read(node, node.tag === "#text"),
    data: (node) => read(node, node.text ?? ""),
    tagName: (node) => read(node, node.tag),
    hasClass: (node, name) => read(node, node.classes?.includes(name) ?? false),
    attributeNames: (node) => read(node, node.classes ? ["class"] : []),
    attribute: (node, name) => read(node, name === "data-sphinx-source-line" && node.line !== undefined ? String(node.line)
      : name === "class" ? node.classes?.join(" ") ?? null : null),
    parent: (node) => read(node, node.parent),
    children: (node) => node.children,
  };
}

/** A content element holding a chain of `depth` nested divs, the last one mapped, with `texts` texts in it. */
function nested(texts: number, depth: number): { content: Node; first: Node } {
  const content = element(undefined, "main");
  let holder = content;
  for (let level = 0; level < depth; level += 1) holder = element(holder, "div", level === depth - 1 ? { line: 1 } : {});
  for (let at = 0; at < texts; at += 1) text(holder, `text ${at}`);
  return { content, first: holder.children[0]! };
}

/** The adapter calls of reading both edges of a selection at the bottom of `depth` levels. */
function probeCalls(texts: number, depth: number): number {
  const { content, first } = nested(texts, depth);
  let calls = 0;
  const tree = new RawCopyTree(counting(() => { calls += 1; }), content, isChromeProbe);
  tree.edge({ node: first, offset: 1 }, "start");
  tree.edge({ node: first, offset: 3 }, "end");
  return calls;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
test("the probe calls that a level costs do not grow with the number of texts", () => {
  const added = (texts: number): number => probeCalls(texts, 10) - probeCalls(texts, 5);
  assert.ok(probeCalls(60, 5) > 0, "the edges read the tree");
  assert.equal(added(600), added(60));
});

/** A page of `blocks` mapped paragraphs, a line break after each, as the page receives it. */
function pageOfBlocks(blocks: number): { content: Node; paragraphs: Node[] } {
  const content = element(undefined, "main");
  const paragraphs: Node[] = [];
  for (let at = 0; at < blocks; at += 1) {
    const paragraph = element(content, "p", { line: 2 * at + 1 });
    text(paragraph, "some words of a paragraph");
    paragraphs.push(paragraph);
    text(content, "\n");
  }
  return { content, paragraphs };
}

/** The nodes read for a selection in one paragraph in the middle of a page of `blocks` paragraphs. */
function nodesRead(blocks: number, selection: (paragraph: Node, next: Node) => [RawCopyPoint<Node>, RawCopyPoint<Node>]): number {
  const { content, paragraphs } = pageOfBlocks(blocks);
  const seen = new Set<Node>();
  const tree = new RawCopyTree(counting((node) => seen.add(node)), content, isChromeProbe);
  const middle = blocks >> 1;
  const [first, last] = selection(paragraphs[middle]!, paragraphs[middle + 1]!);
  const start = tree.edge(first, "start");
  const end = tree.edge(last, "end");
  assert.equal(start.text, "some words of a paragraph");
  assert.equal(end.text, "some words of a paragraph");
  return seen.size;
}

const SELECTIONS: Record<string, (paragraph: Node, next: Node) => [RawCopyPoint<Node>, RawCopyPoint<Node>]> = {
  "inside its text": (paragraph) => [{ node: paragraph.children[0]!, offset: 5 }, { node: paragraph.children[0]!, offset: 10 }],
  "by a triple click": (paragraph, next) => [{ node: paragraph.children[0]!, offset: 0 }, { node: next, offset: 0 }],
  "of the element whole": (paragraph) => [{ node: paragraph, offset: 0 }, { node: paragraph, offset: 1 }],
};

for (const [name, selection] of Object.entries(SELECTIONS)) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S2
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S3
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
  test(`the nodes read for a selection ${name} do not grow with the other blocks of the page`, () => {
    const few = nodesRead(10, selection);
    assert.ok(few > 0, "the edges read the tree");
    assert.equal(nodesRead(1000, selection), few);
  });
}
