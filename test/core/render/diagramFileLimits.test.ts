/**
 * The size limits of the diagram kinds, in the FILE form: a file the host may read (under 5 MiB)
 * reaches the engine as a fence of the same text does, so every limit of the engine or the page
 * gives its own message, word for word, for a file as for a fence. Mermaid's own 50,000 characters,
 * the 16 data files of a chart (DIAG-122) and the 1 MiB of a PlantUML source (DIAG-061, with the
 * JAR pipeline's check on the host) are covered here; the include depth and file count of the
 * built-in PlantUML engine are in `plantumlDiagram.test.ts`.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { MAX_CHART_FILES } from "../../../src/core/render/chartData";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { attribute, findElements, hasClass, parseHtml, textContent } from "./dom";
import { workspaceWith } from "./diagramKindFakes";
import { fakeRunner, hostOf } from "./plantUmlFakes";

async function render(text: string, files: Readonly<Record<string, string>>) {
  const workspace = workspaceWith(files);
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(workspace.docs, "page.md") }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: workspace.workspaceRoot,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
  return { result, html: parseHtml(result.html), source: result.html, workspace };
}

const diagramsOf = (html: ReturnType<typeof parseHtml>) => findElements(html, (element) => hasClass(element, "myst-diagram"));
const fileErrors = (html: ReturnType<typeof parseHtml>) => findElements(html, (element) => hasClass(element, "myst-diagram-file-error"));
const messages = (result: { diagnostics: readonly { message: string }[] }): string[] => result.diagnostics.map((item) => item.message);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S3
test("a .mmd file over Mermaid's 50,000 characters, under 5 MiB, reaches the page whole, as a fence of the same text does", async () => {
  const text = `graph TD\n${"  A-->B\n".repeat(8_000)}`;
  assert.ok(text.length > 50_000 && text.length < 5 * 1024 * 1024);
  const file = await render("```{mermaid} big.mmd\n```\n", { "big.mmd": text });
  const fence = await render(`\`\`\`mermaid\n${text}\`\`\`\n`, {});
  assert.deepEqual(fileErrors(file.html), [], "the host refuses nothing: Mermaid's own limit applies in the page");
  const fromFile = diagramsOf(file.html);
  const fromFence = diagramsOf(fence.html);
  assert.equal(fromFile.length, 1);
  assert.equal(fromFence.length, 1);
  // The page reads the text trimmed: a fence has no final line break, a file may have one.
  assert.ok(textContent(fromFile[0]!).trim() === text.trim(), "the whole text, not cut");
  assert.ok(textContent(fromFile[0]!).trim() === textContent(fromFence[0]!).trim(), "the file and the fence give the page the same text");
  assert.deepEqual(messages(file.result), messages(fence.result));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-122#S4
test("a chart file naming more than 16 data files reads the first 16, as a fence of the same chart does", async () => {
  const names = Array.from({ length: MAX_CHART_FILES + 4 }, (_unused, index) => `rows-${index + 1}.csv`);
  const spec = JSON.stringify({ vconcat: names.map((url) => ({ data: { url }, mark: "bar" })) });
  const rows = Object.fromEntries(names.map((name) => [name, "a,b\n1,2\n"]));
  const file = await render("```{vega-lite} charts/many.vl.json\n```\n", { "charts/many.vl.json": spec, ...Object.fromEntries(names.map((name) => [`charts/${name}`, "a,b\n1,2\n"])) });
  const fence = await render(`\`\`\`vega-lite\n${spec}\n\`\`\`\n`, rows);
  const filesOf = (chart: ReturnType<typeof diagramsOf>[number]): string[] => Object.keys(JSON.parse(attribute(chart, "data-myst-chart-files") ?? "{}") as Record<string, string>);
  const fromFile = filesOf(diagramsOf(file.html)[0]!);
  assert.equal(fromFile.length, MAX_CHART_FILES, "no more than 16 data files are read");
  assert.deepEqual(fromFile, names.slice(0, MAX_CHART_FILES));
  assert.deepEqual(fromFile, filesOf(diagramsOf(fence.html)[0]!), "the same files as the fence");
  assert.equal(attribute(diagramsOf(file.html)[0]!, "data-myst-chart-errors"), attribute(diagramsOf(fence.html)[0]!, "data-myst-chart-errors"));
  assert.deepEqual(messages(file.result), messages(fence.result));
  assert.deepEqual(fileErrors(file.html), []);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-061#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-084#S1
test("a .puml file over 1 MiB, under 5 MiB, gives each engine its limit message, as a fence of the same text does", async () => {
  const text = `@startuml\n${"A -> B\n".repeat(180_000)}@enduml\n`;
  assert.ok(text.length > 1024 * 1024 && text.length < 5 * 1024 * 1024);
  const file = await render("```{uml} big.puml\n```\n", { "big.puml": text });
  const fence = await render(`\`\`\`plantuml\n${text}\`\`\`\n`, {});
  assert.deepEqual(fileErrors(file.html), [], "the host reads the file: the 1 MiB limit is the engines'");
  assert.ok(textContent(diagramsOf(file.html)[0]!).trim() === textContent(diagramsOf(fence.html)[0]!).trim(), "the built-in engine, in the page, gets the same text");
  assert.ok(textContent(diagramsOf(file.html)[0]!).trim() === text.trim(), "the whole text, not cut");
  assert.equal(attribute(diagramsOf(file.html)[0]!, "data-plantuml-base"), path.join(file.workspace.docs, "big.puml"));

  // The JAR pipeline of the host: its message, with no program run, for the file and for the fence.
  const outcomes: string[] = [];
  for (const rendered of [file, fence]) {
    const runner = fakeRunner();
    fs.writeFileSync(path.join(rendered.workspace.workspaceRoot, "plantuml.jar"), "fake JAR");
    const jar = await renderPlantUmlDiagrams(rendered.source, {
      workspaceRoot: rendered.workspace.workspaceRoot,
      trusted: true,
      jarPath: path.join(rendered.workspace.workspaceRoot, "plantuml.jar"),
      ...hostOf(runner),
    });
    assert.equal(runner.calls.length, 0, "no program is run for a source over the limit");
    outcomes.push(JSON.stringify(jar.diagrams.map((diagram) => ({ status: diagram.status, message: "message" in diagram ? diagram.message : undefined }))));
  }
  assert.equal(outcomes[0], outcomes[1], "the file and the fence give the same result");
  assert.match(outcomes[0]!, /PlantUML source exceeds the 1 MiB preview limit\./u);
});
