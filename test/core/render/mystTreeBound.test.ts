/**
 * The depth of the tree the parser builds is bounded before the parser walks it (the myst-parser
 * source patch of scripts/myst-patches.mjs). The tokens are built here, not parsed from a document.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { capTreeDepth, MAX_TREE_DEPTH, type MystNode } from "../../../src/core/render/mystNode";

/** The levels of `root`'s deepest node, counted without recursion. */
function depthOf(root: MystNode): number {
  let deepest = 0;
  for (const pending: Array<[MystNode, number]> = [[root, 0]]; pending.length;) {
    const [node, depth] = pending.pop()!;
    deepest = Math.max(deepest, depth);
    for (const child of node.children ?? []) pending.push([child, depth + 1]);
  }
  return deepest;
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S6
test("the parser bounds the depth of its tree, as deep as the renderer keeps it", async () => {
  const { tokensToMyst } = await import("myst-parser");
  const build = tokensToMyst as unknown as (source: string, tokens: unknown[], options: object) => MystNode;
  const levels = 100 * MAX_TREE_DEPTH;
  const tokens = [
    ...Array.from({ length: levels }, () => ({ type: "blockquote_open", map: [0, 1] })),
    ...Array.from({ length: levels }, () => ({ type: "blockquote_close" })),
  ];

  const tree = build("x", tokens, {});

  assert.equal(depthOf(tree), MAX_TREE_DEPTH + 1);
  const bounded = JSON.stringify(tree);
  assert.equal(JSON.stringify(capTreeDepth(tree)), bounded, "the renderer's cut removes nothing more");
});
