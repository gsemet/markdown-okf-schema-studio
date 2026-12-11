/**
 * The storage stand-in of the draw.io prologue (`src/page/modules/drawioPrologue.ts`), run in a VM
 * context: in an opaque origin reading the browser's storage throws, elsewhere it does not.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";
import * as vm from "node:vm";

import { build } from "esbuild";

const root = path.resolve(__dirname, "../../../..");

/** The prologue as the bundle holds it, run after `setup` in a context with the little it needs. */
async function runPrologue(setup: string): Promise<vm.Context> {
  const built = await build({
    entryPoints: [path.join(root, "src/page/modules/drawioPrologue.ts")],
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    logLevel: "silent",
  });
  const context = vm.createContext({ document: { getElementsByTagName: () => [], createElement: () => ({}) } });
  vm.runInContext(setup, context);
  vm.runInContext(built.outputFiles[0]!.text, context);
  return context;
}

const run = (context: vm.Context, code: string): unknown => vm.runInContext(code, context);

const THROWING = `
  for (const name of ["localStorage", "indexedDB"]) {
    Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error("SecurityError " + name); } });
  }
`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-144#S4
test("where reading the storage throws, the viewer finds one in memory, and the real lookups come back", async () => {
  const context = await runPrologue(THROWING);

  assert.equal(run(context, `
    localStorage.setItem("a", 1);
    localStorage.setItem("b", "two");
    localStorage.removeItem("b");
    [localStorage.getItem("a"), localStorage.getItem("b"), localStorage.length, localStorage.key(0), localStorage.key(1), typeof indexedDB].join(",")
  `), "1,,1,a,,undefined");
  assert.equal(run(context, "localStorage.clear(); localStorage.length"), 0);

  run(context, "studioRestoreDrawioStorage()");
  assert.throws(() => run(context, "localStorage"), /SecurityError localStorage/u);
  assert.throws(() => run(context, "indexedDB"), /SecurityError indexedDB/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-144#S4
test("where the storage can be read, the page keeps it and the prologue adds no name for it", async () => {
  const context = await runPrologue("globalThis.localStorage = { real: true }; globalThis.indexedDB = { real: true };");

  assert.equal(run(context, "localStorage.real && indexedDB.real"), true);
  assert.equal(run(context, "typeof studioRestoreDrawioStorage"), "undefined");
});
