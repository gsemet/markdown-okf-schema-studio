/**
 * The cost of reading a tree for one selection: the constructor tests each element for chrome once,
 * whatever the depth the texts sit at (it used to walk the ancestors of every text).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { isChromeProbe } from "../../../src/core/export/chromeMarks";
import { RawCopyTree, type RawCopyTreeAdapter } from "../../../src/core/mapping/rawCopyTree";

interface Node {
  tag: string;
  text?: string;
  classes?: string[];
  parent?: Node;
  children: Node[];
}

/** A content element holding a chain of `depth` nested divs (a chrome link in the first) and `texts` texts at the bottom. */
function build(texts: number, depth: number): Node {
  const content: Node = { tag: "main", children: [] };
  let holder = content;
  for (let level = 0; level < depth; level += 1) {
    const div: Node = { tag: "div", parent: holder, children: [], ...(level === 0 ? { classes: ["headerlink"] } : {}) };
    holder.children.push(div);
    holder = div;
  }
  for (let at = 0; at < texts; at += 1) holder.children.push({ tag: "#text", text: `text ${at}`, parent: holder, children: [] });
  return content;
}

/** Reads the tree and counts the calls the constructor makes to the adapter's probe functions. */
function probeCalls(texts: number, depth: number): number {
  const content = build(texts, depth);
  let calls = 0;
  const adapter: RawCopyTreeAdapter<Node> = {
    isText: (node) => node.tag === "#text",
    data: (node) => node.text ?? "",
    tagName: (node) => node.tag,
    hasClass: (node, name) => { calls += 1; return node.classes?.includes(name) ?? false; },
    attributeNames: (node) => { calls += 1; return node.classes ? ["class"] : []; },
    attribute: (node, name) => { calls += 1; return name === "class" ? node.classes?.join(" ") ?? null : null; },
    parent: (node) => { calls += 1; return node.parent; },
    children: (node) => node.children,
  };
  new RawCopyTree(adapter, content, isChromeProbe);
  return calls;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
test("the probe calls of the numbering do not grow with the depth of the texts", () => {
  const shallow = probeCalls(60, 5);
  const deep = probeCalls(60, 10);
  // Five more levels cost a constant per level, not once more per text.
  assert.ok(deep - shallow <= 5 * 15, `shallow ${shallow} calls, deep ${deep} calls`);
});
