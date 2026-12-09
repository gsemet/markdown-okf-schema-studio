import * as assert from "node:assert/strict";
import { test } from "node:test";

import { loadEngine } from "../../../src/core/render/mystEngine";
import { repairGroupedContextTagHtml } from "../../../src/core/render/mystContextTags";
import type { MystNode } from "../../../src/core/render/mystNode";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { findElements, hasClass, parseHtml } from "./dom";
import { inlineDocument, workspaceRoot } from "./mystFeaturesSupport";

/** `depth` context tag pairs in one block with no blank line, around `body` (lines). */
function nested(depth: number, body = "body\n"): string {
  return "<ctx-x>\n".repeat(depth) + body + "</ctx-x>\n".repeat(depth);
}

async function render(text: string) {
  return await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: inlineDocument(text),
    workspaceRoot,
    requestId: 1,
    isWorkspaceTrusted: () => true,
  });
}

function nodeTypes(root: MystNode): Set<string> {
  const types = new Set<string>();
  const stack: MystNode[] = [root];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    types.add(node.type);
    stack.push(...(node.children ?? []));
  }
  return types;
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-013#S8
test("20,000 nested context tag pairs in one block render, with at most 257 parses", { timeout: 60_000 }, async () => {
  const { mystParse } = await loadEngine();
  let calls = 0;
  const counting: typeof mystParse = (...args) => { calls += 1; return mystParse(...args); };
  const root: MystNode = { type: "root", children: [{ type: "html", value: nested(20_000).trimEnd(), position: { start: { line: 1 }, end: { line: 40_001 } } }] };
  repairGroupedContextTagHtml(root, counting);
  assert.ok(calls >= 1 && calls <= 257, `${calls} parses`);

  const result = await render(nested(20_000));
  const panels = findElements(parseHtml(result.html), (element) => hasClass(element, "myst-context-admonition"));
  assert.ok(panels.length > 0 && panels.length <= 256, `${panels.length} panels`);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-013#S8
test("context tags nested 5, 100 and 256 deep in one block render one panel per level", { timeout: 60_000 }, async () => {
  for (const depth of [5, 100, 256]) {
    const result = await render(nested(depth));
    const panels = findElements(parseHtml(result.html), (element) => hasClass(element, "myst-context-admonition"));
    assert.equal(panels.length, depth, `depth ${depth}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-013#S8
test("Markdown below the 256th context tag level is no longer parsed (outline, label, include, directive)", { timeout: 60_000 }, async () => {
  const content = "# Deep heading\n(deep-label)=\n```{include} deep-missing.md\n```\n```{no-such-directive}\n```\n";
  const { mystParse } = await loadEngine();
  const parsed = (depth: number): Set<string> => {
    const root: MystNode = { type: "root", children: [{ type: "html", value: nested(depth, content).trimEnd(), position: { start: { line: 1 }, end: { line: 2 * depth + 6 } } }] };
    repairGroupedContextTagHtml(root, mystParse);
    return nodeTypes(root);
  };
  const shallow = parsed(5);
  for (const type of ["heading", "mystTarget", "mystDirective"]) assert.ok(shallow.has(type), `${type} parsed at level 5`);
  const deep = parsed(300);
  for (const type of ["heading", "mystTarget", "mystDirective"]) assert.ok(!deep.has(type), `${type} not parsed at level 300`);

  const result = await render(nested(300, content));
  assert.ok(!result.diagnostics.some((entry) => /deep-missing|no-such-directive/u.test(entry.message)), "no warning below level 256");
  assert.ok(!result.stage.dependencies.some((entry) => entry.includes("deep-missing")), "the include is not read");
});
