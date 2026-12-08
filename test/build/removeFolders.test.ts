import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { withCleanup } from "../shared/finallyCleanup";
import { removeFixtureFolder, removeFolders, throwFixtureRemovalFailures } from "../shared/removeFolders";

/** A removal that fails for the folders named `held`, as Windows does for a file still open. */
function failingFor(asked: Array<{ folder: string; options: fs.RmOptions }>) {
  return (folder: string, options: fs.RmOptions): void => {
    asked.push({ folder, options });
    if (folder.startsWith("held")) throw new Error(`EPERM, Permission denied: ${folder}`);
  };
}

test("every folder is removed with its content", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-remove-"));
  fs.mkdirSync(path.join(root, "a", "deep"), { recursive: true });
  fs.writeFileSync(path.join(root, "a", "deep", "file.txt"), "x");
  removeFolders([path.join(root, "a"), path.join(root, "never-made"), root]);
  assert.equal(fs.existsSync(root), false);
});

test("a removal retries before it fails", () => {
  const asked: Array<{ folder: string; options: fs.RmOptions }> = [];
  removeFolders(["free"], failingFor(asked));
  assert.ok((asked[0].options.maxRetries ?? 0) > 0);
  assert.ok((asked[0].options.retryDelay ?? 0) > 0);
});

test("a folder that cannot be removed still fails, after the other folders were removed", () => {
  const asked: Array<{ folder: string; options: fs.RmOptions }> = [];
  assert.throws(() => removeFolders(["held-1", "free"], failingFor(asked)), /EPERM.*held-1/u);
  assert.deepEqual(asked.map((entry) => entry.folder), ["held-1", "free"]);
  assert.throws(() => removeFolders(["held-1", "held-2"], failingFor(asked)), /held-1; .*held-2/u);
});

test("after a failed suite the removal error is added to its failure, never replaces it", async (context) => {
  const lines: string[] = [];
  context.mock.method(console, "error", (...parts: unknown[]) => { lines.push(parts.join(" ")); });
  const failure = new Error("LAUNCH TIMEOUT");
  await assert.rejects(withCleanup(
    async () => { throw failure; },
    async () => removeFolders(["held-1"], failingFor([])),
    "remove the run's folders",
  ), (error) => error === failure);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /remove the run's folders.*EPERM/u);
});

test("a fixture folder that cannot be removed fails the suite at its end, once", (context) => {
  const lines: string[] = [];
  context.mock.method(console, "error", (...parts: unknown[]) => { lines.push(parts.join(" ")); });
  removeFixtureFolder("free", failingFor([]));
  throwFixtureRemovalFailures();
  removeFixtureFolder("held-1", failingFor([]));
  removeFixtureFolder("held-2", failingFor([]));
  assert.equal(lines.length, 2);
  assert.throws(() => throwFixtureRemovalFailures(), /2 fixture folder\(s\) not removed:.*held-1.*held-2/u);
  throwFixtureRemovalFailures();
});
