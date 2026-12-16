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
interface Metafile { inputs: Record<string, unknown>; outputs: Record<string, unknown> }
interface Builds { host: Metafile; worker: Metafile }
interface Listed { input: string; pattern: string; count: number; reason: string }
const { buildChecks } = require(path.join(root, "scripts", "embed-package.mjs")) as {
  buildChecks(folder: string, builds: Builds, allowlist?: Listed[], sourceRoot?: string): string[];
};

const noInputs: Builds = { host: { inputs: {}, outputs: {} }, worker: { inputs: {}, outputs: {} } };

/** Builds whose inputs are the given paths. */
const buildsOf = (host: string[], worker: string[] = []): Builds => ({
  host: { inputs: Object.fromEntries(host.map((input) => [input, {}])), outputs: {} },
  worker: { inputs: Object.fromEntries(worker.map((input) => [input, {}])), outputs: {} },
});

/** A source folder holding the given files, removed by the test. */
function sourcesWith(files: Record<string, string>): string {
  return folderWith(files);
}

const CLEAN_PACKAGE = {
  "index.js": "export const ok = 1;\n",
  "package.json": "{}",
  "LICENSE": "MIT",
  "THIRD-PARTY-NOTICES.md": "# n",
  "index.d.ts": "export {};",
};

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

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build refuses an unlisted new Function in a node_modules input of the host bundle", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "node_modules/dep/index.js": "module.exports = new Function('a', 'return a');\n" });
  try {
    const failures = buildChecks(folder, buildsOf(["node_modules/dep/index.js"]), [], sources);
    assert.deepEqual(failures, ["node_modules/dep/index.js: new Function (1) is not in the eval allowlist"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build accepts an eval hit listed with the right count", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "node_modules/dep/index.js": "a = new Function('x'); b = new Function('y'); c = Function('z');\n" });
  const allowlist = [
    { input: "node_modules/dep/index.js", pattern: "new Function", count: 2, reason: "a test" },
    { input: "node_modules/dep/index.js", pattern: "Function(", count: 1, reason: "a test" },
  ];
  try {
    assert.deepEqual(buildChecks(folder, buildsOf(["node_modules/dep/index.js"]), allowlist, sources), []);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build refuses a listed eval hit whose count differs", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "src/a.ts": "eval('1'); eval('2');\n" });
  const allowlist = [{ input: "src/a.ts", pattern: "eval(", count: 1, reason: "a test" }];
  try {
    const failures = buildChecks(folder, buildsOf(["src/a.ts"]), allowlist, sources);
    assert.deepEqual(failures, ["src/a.ts: eval( appears 2 times, the eval allowlist says 1"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build refuses an allowlist entry that matches nothing", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "src/a.ts": "export const a = 1;\n" });
  const allowlist = [{ input: "src/a.ts", pattern: "eval(", count: 1, reason: "a test" }];
  try {
    const failures = buildChecks(folder, buildsOf(["src/a.ts"]), allowlist, sources);
    assert.deepEqual(failures, ["src/a.ts: eval( is in the eval allowlist but the file has none"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build refuses an unlisted eval hit in an input of the render worker", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "node_modules/dep/worker.js": "x = Function('return 1')();\n" });
  try {
    const failures = buildChecks(folder, buildsOf([], ["node_modules/dep/worker.js"]), [], sources);
    assert.deepEqual(failures, ["node_modules/dep/worker.js: Function( (1) is not in the eval allowlist"]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-215#S4
test("the build refuses an eval allowlist entry on the schema validation path", () => {
  const folder = folderWith(CLEAN_PACKAGE);
  const sources = sourcesWith({ "src/core/frontmatter/x.ts": "eval('1');\n" });
  const allowlist = [{ input: "src/core/frontmatter/x.ts", pattern: "eval(", count: 1, reason: "a test" }];
  try {
    const failures = buildChecks(folder, buildsOf(["src/core/frontmatter/x.ts"]), allowlist, sources);
    assert.equal(failures.length, 1, failures.join("\n"));
    assert.match(failures[0], /on the validation path/u);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.rmSync(sources, { recursive: true, force: true });
  }
});
