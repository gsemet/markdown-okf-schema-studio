import * as assert from "node:assert/strict";
import { test } from "node:test";

import { loadEngine } from "../../../src/core/render/mystEngine";
import { normalizeContextTagContainers, repairGroupedContextTagHtml } from "../../../src/core/render/mystContextTags";
import { MAX_TREE_DEPTH, type MystNode } from "../../../src/core/render/mystNode";
import { renderMyst } from "../../../src/core/render/mystRenderer";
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

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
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

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("context tags nested 5, 100 and 256 deep in one block render one panel per level", { timeout: 60_000 }, async () => {
  for (const depth of [5, 100, 256]) {
    const result = await render(nested(depth));
    const panels = findElements(parseHtml(result.html), (element) => hasClass(element, "myst-context-admonition"));
    assert.equal(panels.length, depth, `depth ${depth}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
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

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S3
test("tag pairs that are siblings in the tree make panels down to the depth the tree keeps", () => {
  const tags = MAX_TREE_DEPTH + 10;
  const html = (value: string): MystNode => ({ type: "html", value });
  const root: MystNode = { type: "root", children: [
    ...Array.from({ length: tags }, () => html("<ctx-x>")),
    ...Array.from({ length: tags }, () => html("</ctx-x>")),
  ] };
  normalizeContextTagContainers(root);
  let node = root.children![0]!;
  let panels = 0;
  while (node.type === "admonition") {
    panels += 1;
    node = node.children![1]!;
  }
  assert.equal(panels, MAX_TREE_DEPTH);
  assert.equal(node.type, "paragraph", "the pairs below stay text");
});

const DOCUMENT_A = `${"<context>\n\n".repeat(3500)}Text.${"\n\n</context>".repeat(3500)}`;
const DOCUMENT_A2 = `- ${DOCUMENT_A.split("\n").map((line, index) => (index ? `  ${line}` : line)).join("\n")}`;

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S11
for (const [name, source] of [["A", DOCUMENT_A], ["A2", DOCUMENT_A2]] as const) {
  test(`context tag document ${name} renders without an error`, { timeout: 60_000 }, async () => {
    const { html } = await renderMyst(source);
    assert.match(html, /myst-context-admonition/u);
  });
}
