/**
 * A `.puml` file drawn through the JAR pipeline of the host: the rendered html of `{uml} a.puml`
 * (the output of the render pipeline, not a hand-written element) goes through the JAR renderer and
 * `injectPlantUmlDiagrams`, and the picture it puts in takes the directive's `:alt:` and `:width:`,
 * as the built-in engine's picture does in the page.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { injectPlantUmlDiagrams, renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { workspaceWith } from "./diagramKindFakes";
import { exited, fakeRunner, hostOf, TINY_SVG } from "./plantUmlFakes";

const SOURCE = "@startuml\nA -> B\n@enduml\n";

async function jarImages(directive: string): Promise<{ images: string[]; html: string }> {
  const workspace = workspaceWith({ "a.puml": SOURCE });
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(workspace.docs, "page.md") }, languageId: "markdown", version: 1, getText: () => directive },
    workspaceRoot: workspace.workspaceRoot,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "jar",
  });
  const jarPath = path.join(workspace.workspaceRoot, "plantuml.jar");
  fs.writeFileSync(jarPath, "fake JAR");
  const jar = await renderPlantUmlDiagrams(rendered.html, {
    workspaceRoot: workspace.workspaceRoot,
    trusted: true,
    jarPath,
    ...hostOf(fakeRunner(() => exited(TINY_SVG))),
  });
  assert.equal(jar.diagrams.length, 1, "the file is one diagram for the JAR renderer");
  assert.equal(jar.diagrams[0]!.status, "rendered");
  const html = injectPlantUmlDiagrams(rendered.html, jar.diagrams);
  return { images: [...html.matchAll(/<img [^>]*>/gu)].map((match) => match[0]), html };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-105#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("the JAR picture of a .puml file takes the directive's alternative and width", async () => {
  const { images, html } = await jarImages("```{uml} a.puml\n:alt: Alice greets Bob\n:width: 40%\n```\n");
  assert.equal(images.length, 1);
  assert.match(images[0]!, /class="myst-plantuml-image"/u);
  assert.match(images[0]!, /alt="Alice greets Bob"/u);
  assert.match(images[0]!, /data-okf-width="40%"/u);
  assert.match(html, /<a class="myst-diagram-file"[^>]*><div class="myst-diagram myst-plantuml-diagram"[^>]*data-render-state="rendered"/u, "the picture is inside the link to its file");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-105#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
test("the JAR picture of a .puml file with no alternative says \"PlantUML diagram\" and takes no width", async () => {
  const { images } = await jarImages("```{uml} a.puml\n```\n");
  assert.equal(images.length, 1);
  assert.match(images[0]!, /alt="PlantUML diagram"/u);
  assert.doesNotMatch(images[0]!, /data-okf-width/u);
});
