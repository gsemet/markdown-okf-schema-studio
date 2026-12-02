/**
 * The file read of the diagrams of a render, on the nodes themselves: what a read leaves on a
 * directive or an image node, and how the include budget is charged.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { resolveDiagramFiles } from "../../../src/core/render/diagramFiles";
import { prepareDiagramKind } from "../../../src/core/render/diagramKindSteps";
import { useDiagramKindsForTest } from "../../../src/core/render/diagramKinds";
import {
  createIncludeBudget,
  INCLUDE_BUDGET_MAX_CHARS,
  INCLUDE_BUDGET_MAX_EXPANSIONS,
} from "../../../src/core/render/includeBudget";
import type { MystNode } from "../../../src/core/render/mystNode";
import type { MystRenderContext, RenderDiagnostic } from "../../../src/core/render/mystTypes";
import { SKETCH_KIND } from "./diagramKindFakes";

const FILES: Readonly<Record<string, string>> = { "a.sketch": "SCENE", "b.puml": "@startuml\n@enduml" };

function context(reads: string[]): MystRenderContext {
  return {
    resolveInclude: () => undefined,
    readDiagramFile: (request) => {
      reads.push(request);
      return request in FILES
        ? { ok: true, path: `/ws/docs/${request}`, source: FILES[request] }
        : { ok: false, refusal: "missing-resource", candidate: `/ws/docs/${request}` };
    },
  };
}

function directive(name: string, args: string, value = ""): MystNode {
  return { type: "mystDirective", name, args, value, position: { start: { line: 3 }, end: { line: 4 } } };
}

async function resolve(node: MystNode, parent: MystNode, budget = createIncludeBudget()) {
  const reads: string[] = [];
  const diagnostics: RenderDiagnostic[] = [];
  const dependencies = new Set<string>();
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  try {
    await resolveDiagramFiles(node, parent, 3, "/ws/docs/page.md", context(reads), diagnostics, dependencies, budget);
  } finally {
    restore();
  }
  return { reads, diagnostics, dependencies, budget };
}

test("a diagram directive with a path keeps the request, the resolved path and the file's text on its node", async () => {
  const node = directive("sketch", "a.sketch", ":style: bold\n");
  const { dependencies, budget } = await resolve(node, { type: "root", children: [node] });
  assert.equal(node.data?.diagramFile, "a.sketch");
  assert.equal(node.data?.diagramFilePath, "/ws/docs/a.sketch");
  assert.equal(node.value, "SCENE");
  assert.deepEqual((node.data?.diagramDirective as { options: Map<string, string> }).options, new Map([["style", "bold"]]));
  assert.deepEqual([...dependencies], ["/ws/docs/a.sketch"]);
  assert.deepEqual([budget.expansions, budget.bytes], [1, "SCENE".length]);
});

test("a diagram image link keeps the request and the resolved path on its node", async () => {
  const image: MystNode = { type: "image", url: "a.sketch", position: { start: { line: 3 }, end: { line: 3 } } };
  const paragraph: MystNode = { type: "paragraph", children: [image] };
  await resolve(image, paragraph);
  assert.equal(image.data?.diagramFile, "a.sketch");
  assert.equal(image.data?.diagramFilePath, "/ws/docs/a.sketch");
  assert.equal(image.value, "SCENE");
});

test("a node that names no diagram file is left alone and nothing is read", async () => {
  const withBody = directive("sketch", "a.sketch", "inline");
  const other = directive("note", "a.sketch");
  const plain: MystNode = { type: "image", url: "a.plain.sketch" };
  for (const node of [withBody, other, plain]) {
    const { reads } = await resolve(node, { type: "root", children: [node] });
    assert.deepEqual(reads, []);
    assert.equal(node.data, undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a missing diagram file is kept as the text to show, reported once and watched", async () => {
  const node = directive("sketch", "gone.sketch");
  const { diagnostics, dependencies } = await resolve(node, { type: "root", children: [node] });
  assert.equal(node.data?.diagramFileError, "Sketch file not found: gone.sketch.");
  assert.deepEqual(diagnostics, [{ message: "Sketch file not found: gone.sketch.", severity: "warning", line: 3 }]);
  assert.deepEqual([...dependencies], ["/ws/docs/gone.sketch"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a spent include budget leaves the file unread, without a diagnostic of its own", async () => {
  const budget = createIncludeBudget();
  budget.exhausted = true;
  const node = directive("sketch", "a.sketch");
  const { reads, diagnostics, dependencies } = await resolve(node, { type: "root", children: [node] }, budget);
  assert.deepEqual(reads, []);
  assert.deepEqual(diagnostics, []);
  assert.deepEqual([...dependencies], []);
  assert.equal(
    node.data?.diagramFileError,
    "Sketch file a.sketch was not read: the include budget of this render is exhausted.",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
test("a file that overruns the include budget is refused, and the budget diagnostic is reported once", async () => {
  for (const spent of [{ expansions: INCLUDE_BUDGET_MAX_EXPANSIONS, bytes: 0 }, { expansions: 1, bytes: INCLUDE_BUDGET_MAX_CHARS }]) {
    const budget = createIncludeBudget();
    Object.assign(budget, spent);
    const node = directive("sketch", "a.sketch");
    const { diagnostics, dependencies } = await resolve(node, { type: "root", children: [node] }, budget);
    assert.equal(budget.exhausted, true);
    assert.equal(
      node.data?.diagramFileError,
      "Sketch file a.sketch was not read: the include budget of this render is exhausted.",
    );
    assert.deepEqual(diagnostics.map((diagnostic) => diagnostic.message.split(":")[0]), ["Include budget exhausted"]);
    assert.deepEqual([...dependencies], ["/ws/docs/a.sketch"], "the file was read, so it is watched");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-068#S1
test("the shared read of a PlantUML directive and the PlantUML step keep the file and its resolved path as the base", async () => {
  const reads: string[] = [];
  const diagnostics: RenderDiagnostic[] = [];
  const dependencies = new Set<string>();
  const budget = createIncludeBudget();
  const node = directive("plantuml", "b.puml");
  const root: MystNode = { type: "root", children: [node] };
  await resolveDiagramFiles(node, root, 3, "/ws/docs/page.md", context(reads), diagnostics, dependencies, budget);
  await prepareDiagramKind(node, {
    sourcePath: "/ws/docs/page.md", included: false, context: context(reads), diagnostics, dependencies, budget,
  });
  assert.equal(node.value, "@startuml\n@enduml");
  assert.deepEqual(node.data?.diagramAttributes, { "data-plantuml-file": "b.puml", "data-plantuml-base": "/ws/docs/b.puml" });
  assert.deepEqual([...dependencies], ["/ws/docs/b.puml"]);

  const missing = directive("plantuml", "gone.puml");
  await resolveDiagramFiles(missing, root, 3, "/ws/docs/page.md", context(reads), diagnostics, dependencies, createIncludeBudget());
  assert.equal(missing.data?.diagramFileError, "PlantUML file not found: gone.puml.");
  assert.deepEqual(diagnostics.map((diagnostic) => diagnostic.message), ["PlantUML file not found: gone.puml."]);
});
