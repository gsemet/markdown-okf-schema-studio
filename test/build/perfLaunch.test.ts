// The perf mode of the integration launcher: one launch, recorded in its own folder, with no
// integration manifest. The VS Code launch is replaced by a stub.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { runPerfLaunch } from "../integration/perfLaunch";

function reports(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "perf-launch-"));
  fs.mkdirSync(path.join(root, "e2e"), { recursive: true });
  fs.writeFileSync(path.join(root, "e2e", "integration-manifest.json"), '{"status":"passed","scope":"all"}');
  fs.writeFileSync(path.join(root, "e2e", "campaign-integration.json"), '{"runId":"42"}');
  return root;
}

const listing = (root: string): string[] => fs.readdirSync(root, { recursive: true }).map((entry) => String(entry).replaceAll("\\", "/")).sort();
const context = (root: string, launch: number) => ({
  artifactRoot: path.join(root, "perf", "runs", `launch-${launch}`),
  command: `node run-tests.js --perf-only --launch ${launch}`,
  instanceId: "abc",
  revision: () => ({ revision: "f".repeat(40), dirty: false }),
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("a passed perf launch writes its own manifest and leaves the integration reports alone", async () => {
  const root = reports();
  try {
    const before = [fs.readFileSync(path.join(root, "e2e", "integration-manifest.json"), "utf8"),
      fs.readFileSync(path.join(root, "e2e", "campaign-integration.json"), "utf8")];
    const seen: string[] = [];
    const code = await runPerfLaunch(2, async () => {
      // While the launch runs, the manifest says so.
      seen.push(JSON.parse(fs.readFileSync(path.join(root, "perf/runs/launch-2/launch-manifest.json"), "utf8")).status);
    }, context(root, 2));
    assert.equal(code, 0);
    assert.deepEqual(seen, ["running"]);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "perf/runs/launch-2/launch-manifest.json"), "utf8"));
    assert.deepEqual({ status: manifest.status, launch: manifest.launch, instanceId: manifest.instanceId, dirty: manifest.dirty },
      { status: "passed", launch: 2, instanceId: "abc", dirty: false });
    assert.equal(manifest.revision, "f".repeat(40));
    assert.equal(manifest.command, "node run-tests.js --perf-only --launch 2");
    assert.ok(manifest.startedAt && manifest.completedAt);
    assert.deepEqual([fs.readFileSync(path.join(root, "e2e", "integration-manifest.json"), "utf8"),
      fs.readFileSync(path.join(root, "e2e", "campaign-integration.json"), "utf8")], before);
    assert.deepEqual(listing(root).filter((entry) => entry.startsWith("e2e")), ["e2e", "e2e/campaign-integration.json", "e2e/integration-manifest.json"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("a failed perf launch is recorded as failed, exits 1 and leaves the integration reports alone", async () => {
  const root = reports();
  const errors = console.error;
  console.error = () => undefined;
  try {
    const before = fs.readFileSync(path.join(root, "e2e", "integration-manifest.json"), "utf8");
    const code = await runPerfLaunch(3, () => Promise.reject(new Error("the window hung")), context(root, 3));
    assert.equal(code, 1);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "perf/runs/launch-3/launch-manifest.json"), "utf8"));
    assert.deepEqual([manifest.status, manifest.launch], ["failed", 3]);
    assert.ok(manifest.completedAt);
    assert.equal(fs.readFileSync(path.join(root, "e2e", "integration-manifest.json"), "utf8"), before);
    assert.ok(!fs.existsSync(path.join(root, "perf/runs/launch-3/integration-manifest.json")));
  } finally {
    console.error = errors;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
