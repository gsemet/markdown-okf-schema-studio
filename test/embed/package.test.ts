/**
 * The packed package as the sample application installed it (`just ci-embed`): its name, its version,
 * its files and its licences. Read from `out/embed/sample/node_modules`, the copy `npm install` made
 * from the `.tgz`.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { SAMPLE_FOLDER } from "./sampleHarness";

const root = path.resolve(__dirname, "../../..");
const installed = path.join(SAMPLE_FOLDER, "node_modules", "markdown-okf-schema-studio-embed");
const ALLOWED = ["package.json", "LICENSE", "THIRD-PARTY-NOTICES.md", "index.d.ts"];

/** The files of the installed package, or undefined (the test is then skipped, or fails under `STUDIO_REQUIRE_CHROMIUM=1`). */
function packageFiles(t: { skip(message: string): void }): string[] | undefined {
  if (!fs.existsSync(installed)) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") throw new Error(`${installed} is missing: run \`just ci-embed\``);
    t.skip("the sample has no installed package (just ci-embed)");
    return undefined;
  }
  return fs.readdirSync(installed, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(installed, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-027#S1
test("the packed package is named and versioned like the extension and declares no dependency", (t) => {
  if (!packageFiles(t)) return;
  const manifest = JSON.parse(fs.readFileSync(path.join(installed, "package.json"), "utf8")) as Record<string, unknown>;
  const extension = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { version: string };
  assert.equal(manifest.name, "markdown-okf-schema-studio-embed");
  assert.equal(manifest.version, extension.version);
  assert.equal(manifest.type, "module");
  assert.equal(manifest.dependencies, undefined, "everything is bundled");
  assert.match(String(manifest.description), /experimental/iu);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-027#S2
test("the packed package ships the licence and the third-party notices, one entry per bundled package", (t) => {
  if (!packageFiles(t)) return;
  assert.match(fs.readFileSync(path.join(installed, "LICENSE"), "utf8"), /MIT/u);
  const notices = fs.readFileSync(path.join(installed, "THIRD-PARTY-NOTICES.md"), "utf8");
  const entries = [...notices.matchAll(/^## (\S+@\S+) \(/gmu)].map((match) => match[1]);
  assert.ok(entries.length > 50, `entries: ${entries.length}`);
  assert.equal(entries.length, new Set(entries).size, "one entry per bundled package");
  for (const engine of ["katex", "mermaid", "vega", "excalidraw"]) assert.ok(entries.some((entry) => entry!.includes(engine)), `${engine} has an entry`);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-019#S2
test("the packed package holds JavaScript and the allowed files only, and loads nothing by URL", (t) => {
  const files = packageFiles(t);
  if (!files) return;
  for (const file of files) {
    if (file.endsWith(".js")) {
      assert.ok(!fs.readFileSync(path.join(installed, file), "utf8").includes("import.meta.url"), `${file} does not use import.meta.url`);
    } else {
      assert.ok(ALLOWED.includes(file), `${file} is allowed`);
    }
  }
});
