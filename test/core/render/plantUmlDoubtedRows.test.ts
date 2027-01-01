/**
 * What the host tells the page of the files a PlantUML JAR or `plantuml` command includes (CR 763):
 * line numbers only, and nothing when one of the include directives read no file.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { injectPlantUmlDiagrams, renderPlantUmlDiagrams } from "../../../src/core/render/plantUmlRenderer";
import { exited, fakeRunner, hostOf } from "./plantUmlFakes";

const MARKER = "zqxIncludedMarker";

function workspace(t: TestContext): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "doubted-rows-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "inc.puml"), `' ${MARKER}\n\nclass Foo\nnote "${MARKER}" as N\n`);
  fs.writeFileSync(path.join(root, "quiet.puml"), `' ${MARKER}\n`);
  return root;
}

/** The diagram of `source` as the host draws it, and the page's HTML with it. */
async function drawn(root: string, source: string): Promise<{ doubtedRows: string | undefined; html: string }> {
  const page = `<div class="myst-diagram myst-plantuml-diagram" data-line="1">${source.replaceAll("<", "&lt;")}</div>`;
  const { diagrams } = await renderPlantUmlDiagrams(page, { workspaceRoot: root, trusted: true, ...hostOf(fakeRunner(() => exited())) });
  assert.equal(diagrams[0]?.status, "rendered", diagrams[0]?.message);
  return { doubtedRows: diagrams[0].doubtedRows, html: injectPlantUmlDiagrams(page, diagrams) };
}

const uml = (...all: string[]): string => ["@startuml", ...all, "@enduml"].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S8
test("CR 763 C4: the page gets the line numbers in doubt of a drawing with an include, and nothing of the included file", async (t) => {
  const root = workspace(t);
  for (const source of [uml("!include inc.puml", "Foo --> Bar"), uml("!include inc.puml", "Foo --> Bar").replaceAll("\n", "\r\n")]) {
    const { doubtedRows, html } = await drawn(root, source);
    assert.equal(doubtedRows, "2.1");
    assert.match(html, / data-plantuml-doubted-rows="2\.1"/u);
    for (const held of [MARKER, "class Foo", root, path.basename(root)]) assert.ok(!html.includes(held), held);
  }
  // Every include was read and none of them draws on a line of the diagram: the attribute is empty.
  assert.match((await drawn(root, uml("!include quiet.puml", "Foo --> Bar"))).html, / data-plantuml-doubted-rows=""/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S8
test("CR 763 C3: a drawing without an include, or with one that read no file, tells the page no line", async (t) => {
  const root = workspace(t);
  for (const more of [
    [],
    ["!include <C4/C4_Context>"],
    ["!include missing.puml"],
    ["!include inc.puml", "!include missing.puml"],
    ["!include inc.puml", "!include <C4/C4_Context>"],
    // A URL is left to the program: the host reads nothing for it, and reaches no network.
    ["!include https://example.test/x.puml"],
    ["!includeurl https://example.test/x.puml"],
    ["!include inc.puml", "!include https://example.test/x.puml"],
  ]) {
    const { doubtedRows, html } = await drawn(root, uml(...more, "Foo --> Bar"));
    assert.equal(doubtedRows, undefined, more.join(" | "));
    assert.ok(!html.includes("data-plantuml-doubted-rows"), more.join(" | "));
  }
});
