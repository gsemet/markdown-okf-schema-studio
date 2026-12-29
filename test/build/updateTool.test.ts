// `just update` runs the npm update tool that the lockfile pins, never one that npx downloads.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(__dirname, "../../..");
const read = (name: string): string => fs.readFileSync(path.join(ROOT, name), "utf8").replace(/\r\n/gu, "\n");

test("the justfile update recipe runs the locked npm-check-updates and downloads no package", () => {
  const manifest = JSON.parse(read("package.json")) as { devDependencies: Record<string, string> };
  const lock = JSON.parse(read("package-lock.json")) as { packages: Record<string, { version?: string }> };
  assert.ok(manifest.devDependencies["npm-check-updates"], "npm-check-updates is a development dependency");
  assert.ok(lock.packages["node_modules/npm-check-updates"]?.version, "the lockfile pins npm-check-updates");

  const justfile = read("justfile");
  assert.doesNotMatch(justfile, /--package[= ]npm-check-updates/u);
  const calls = justfile.split("\n").filter((line) => /(^|\s)ncu(\s|$)/u.test(line));
  assert.equal(calls.length, 3, "the root, the embed example and the release tools are upgraded");
  // --no makes npm exec fail instead of downloading a tool that is not installed.
  for (const call of calls) {
    assert.match(call, /exec --no -- ncu /u);
  }
});
