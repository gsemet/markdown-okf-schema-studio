/**
 * The build checks of the embed package (`scripts/embed-package.mjs`, run by `just package-embed`): a
 * built folder that loads a file by URL, or holds a file that is neither JavaScript nor on the allowed
 * list, fails the build.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const root = path.resolve(__dirname, "../../..");
const { buildChecks } = require(path.join(root, "scripts", "embed-package.mjs")) as {
  buildChecks(folder: string, metafile: { inputs: Record<string, unknown>; outputs: Record<string, unknown> }): string[];
};

const noInputs = { inputs: {}, outputs: {} };

/** A built package folder holding the given files, removed after the test. */
function folderWith(files: Record<string, string>): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "embed-package-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-214#S1
test("the build refuses import.meta.url and a file that is neither JavaScript nor allowed", () => {
  const folder = folderWith({
    "index.js": "export const ok = 1;\n",
    "bad.js": "export const url = new URL('./a.css', import.meta.url);\n",
    "font.woff2": "x",
    "package.json": "{}",
    "LICENSE": "MIT",
    "THIRD-PARTY-NOTICES.md": "# n",
    "index.d.ts": "export {};",
  });
  try {
    const failures = buildChecks(folder, noInputs);
    assert.equal(failures.length, 2, failures.join("\n"));
    assert.ok(failures.some((line) => line.startsWith("bad.js:") && line.includes("import.meta.url")));
    assert.ok(failures.some((line) => line.startsWith("font.woff2:")));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-214#S1
test("the build accepts a folder of JavaScript and the allowed files", () => {
  const folder = folderWith({
    "index.js": "export const ok = 1;\n",
    "assets/engine.js": "export default 1;\n",
    "package.json": "{}",
    "LICENSE": "MIT",
    "THIRD-PARTY-NOTICES.md": "# n",
    "index.d.ts": "export {};",
  });
  try {
    assert.deepEqual(buildChecks(folder, noInputs), []);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
