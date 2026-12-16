// `STUDIO_PERF_LAUNCH` moves the launcher's own files to the folder of a perf launch. The roots are
// constants read when `reportPaths.ts` loads, so each case runs in a child Node process.
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { test } from "node:test";

const REPORTS = path.join(process.cwd(), "out", "reports");

function roots(environment: Record<string, string | undefined>): { status: number | null; stderr: string; paths: Record<string, string> } {
  const script = `
    const { E2E_REPORT_ROOT, E2E_SCREENSHOT_ROOT, PERF547_REPORT } = require("./out/test/reportPaths");
    const { HANG_DUMP_ROOT } = require("./out/test/shared/hangDump");
    const { heartbeatFileFor } = require("./out/test/shared/hangWatchdog");
    console.log(JSON.stringify({ E2E_REPORT_ROOT, E2E_SCREENSHOT_ROOT, HANG_DUMP_ROOT, PERF547_REPORT,
      heartbeat: heartbeatFileFor("instance", "trusted-suite") }));`;
  const env = { ...process.env, STUDIO_PERF_LAUNCH: undefined, ...environment };
  const result = spawnSync(process.execPath, ["-e", script], { cwd: process.cwd(), env, encoding: "utf8", timeout: 60_000 });
  return { status: result.status, stderr: result.stderr, paths: result.status === 0 ? JSON.parse(result.stdout) : {} };
}

// True when `file` is `folder` or inside it.
const under = (file: string | undefined, folder: string): boolean => {
  if (file === undefined) return false;
  const relative = path.relative(folder, file);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
};

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("with STUDIO_PERF_LAUNCH the launcher's files go under the folder of that perf launch", () => {
  const folder = path.join(REPORTS, "perf", "runs", "launch-2");
  const { status, stderr, paths } = roots({ STUDIO_PERF_LAUNCH: "2" });
  assert.equal(status, 0, stderr);
  for (const name of ["E2E_REPORT_ROOT", "E2E_SCREENSHOT_ROOT", "HANG_DUMP_ROOT", "heartbeat"]) {
    assert.ok(under(paths[name], folder), `${name} ${paths[name]} is under ${folder}`);
  }
  // The scenario's own report keeps its place: run-tests.js copies it.
  assert.equal(paths.PERF547_REPORT, path.join(REPORTS, "probe", "perf-547.json"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("without STUDIO_PERF_LAUNCH every path is under out/reports/e2e", () => {
  const folder = path.join(REPORTS, "e2e");
  const { status, stderr, paths } = roots({});
  assert.equal(status, 0, stderr);
  for (const name of ["E2E_REPORT_ROOT", "E2E_SCREENSHOT_ROOT", "HANG_DUMP_ROOT", "heartbeat"]) {
    assert.ok(under(paths[name], folder), `${name} ${paths[name]} is under ${folder}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("a STUDIO_PERF_LAUNCH other than 1, 2 or 3 is refused: it would build a path", () => {
  for (const value of ["0", "4", "../e2e", ""]) {
    const { status, stderr } = roots({ STUDIO_PERF_LAUNCH: value });
    assert.notEqual(status, 0, value);
    assert.match(stderr, /STUDIO_PERF_LAUNCH must be 1, 2 or 3/u, value);
  }
});

// The launcher itself sets the variable from its arguments, before `reportPaths.ts` loads.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("the first import of the launcher sets STUDIO_PERF_LAUNCH before the report roots load", () => {
  const script = `
    process.argv.splice(1, 0, "run-tests.js"); // as a script run: argv[1] is the script, the arguments follow
    require("./out/test/shared/perfEnvironment");
    const { E2E_REPORT_ROOT } = require("./out/test/reportPaths");
    console.log(JSON.stringify({ root: E2E_REPORT_ROOT, variable: process.env.STUDIO_PERF_LAUNCH ?? null }));`;
  const run = (args: string[]): { root: string; variable: string | null } => {
    const result = spawnSync(process.execPath, ["-e", script, "--", ...args], {
      cwd: process.cwd(), env: { ...process.env, STUDIO_PERF_LAUNCH: undefined }, encoding: "utf8", timeout: 60_000,
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.deepEqual(run(["--perf-only", "--launch", "3"]), { root: path.join(REPORTS, "perf", "runs", "launch-3"), variable: "3" });
  // A refused or another mode leaves it unset: the launcher's own parse reports the error.
  assert.deepEqual(run(["--perf-only", "--launch", "9"]), { root: path.join(REPORTS, "e2e"), variable: null });
  assert.deepEqual(run(["--trusted-only"]), { root: path.join(REPORTS, "e2e"), variable: null });
});

test("a performance campaign run keeps the launcher's files under out/reports/perf-campaign", () => {
  const folder = path.join(REPORTS, "perf-campaign", "runs", "500k-1");
  const { status, stderr, paths } = roots({ STUDIO_PERF_CAMPAIGN_RUN: "500k-1" });
  assert.equal(status, 0, stderr);
  for (const name of ["E2E_REPORT_ROOT", "E2E_SCREENSHOT_ROOT", "HANG_DUMP_ROOT", "heartbeat"]) {
    assert.ok(under(paths[name], folder), `${name} ${paths[name]} is under ${folder}`);
  }
  const refused = roots({ STUDIO_PERF_CAMPAIGN_RUN: "../e2e" });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /STUDIO_PERF_CAMPAIGN_RUN/u);
});
