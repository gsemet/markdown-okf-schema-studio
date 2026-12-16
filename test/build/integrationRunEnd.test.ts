import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { watchLaunch } from "../shared/launchWatchdog";
import { DEFAULT_RUN_NAMES, QA210_REPLAY_NAMES } from "../shared/realInputNames";
import { finishRun, unusualHandles } from "../shared/runnerExit";
import { loggedScenario } from "../shared/scenarioLog";

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("CR-550: a scenario logs one passed line with its duration and one failed line with its message", async () => {
  const lines: string[] = [];
  let clock = 1000;
  const now = (): number => (clock += 40);
  assert.equal(await loggedScenario("real-input", "table-tab", async () => 7, { log: (l) => lines.push(l), now }), 7);
  assert.deepEqual(lines, ["passed: real-input/table-tab (40 ms)"]);
  const failure = new Error("the cell did not commit");
  await assert.rejects(loggedScenario("real-input", "palette", async () => { throw failure; }, { log: (l) => lines.push(l), now }),
    (error) => error === failure);
  assert.equal(lines[1], "failed: real-input/palette: the cell did not commit");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("CR-550: the default real-input run has unique kebab-case scenario names, one per scenario", () => {
  assert.equal(new Set(DEFAULT_RUN_NAMES).size, DEFAULT_RUN_NAMES.length);
  for (const name of [...DEFAULT_RUN_NAMES, ...QA210_REPLAY_NAMES]) assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/u, name);
  for (const name of QA210_REPLAY_NAMES) assert.ok((DEFAULT_RUN_NAMES as readonly string[]).includes(name), name);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("CR-550: the runner names the handles that still hold it, then exits with the run's exit code", () => {
  assert.deepEqual(unusualHandles(["TTYWrap", "PipeWrap", "PipeWrap", "PipeWrap", "Immediate"]), []);
  assert.deepEqual(unusualHandles(["PipeWrap", "PipeWrap", "PipeWrap", "PipeWrap", "Timeout", "Timeout"]),
    ["PipeWrap x4", "Timeout x2"]);
  const lines: string[] = [];
  const codes: number[] = [];
  finishRun({ exitCode: undefined, activeResources: ["PipeWrap", "PipeWrap", "PipeWrap"], exit: (c) => codes.push(c), log: (l) => lines.push(l) });
  assert.deepEqual([codes, lines], [[0], []]);
  finishRun({ exitCode: 1, activeResources: ["PipeWrap", "PipeWrap", "PipeWrap", "PipeWrap", "ProcessWrap"], exit: (c) => codes.push(c), log: (l) => lines.push(l) });
  assert.deepEqual(codes, [0, 1]);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /RUNNER EXIT: .*PipeWrap x4, ProcessWrap x1 still held the process/u);
  finishRun({ exitCode: "oops", activeResources: [], exit: (c) => codes.push(c), log: (l) => lines.push(l) });
  assert.equal(codes[2], 1);
});

/**
 * Watches a launch that ends after `launchMs` unless the watchdog fires first. Its root pid is made up,
 * so it reads no process list: on a loaded Windows machine the real one outlasts the launch.
 */
async function watched(alive: (polls: number) => boolean, deadlineMs: number, launchMs = 20_000): Promise<{ error?: Error; lines: string[] }> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-lost-test-"));
  const lines: string[] = [];
  let polls = 0;
  try {
    await watchLaunch({
      name: "reload-suite", rootPid: () => 4242, processAlive: () => alive(++polls), progress: () => "reloading the window",
      deadlineMs, pollMs: 20, dumpRoot: path.join(directory, "dumps"), screenshots: false, log: (l) => lines.push(l),
      listProcesses: async () => [],
    }, new Promise<string>((resolve) => {
      setTimeout(() => resolve("ok"), launchMs).unref();
    }));
    return { lines };
  } catch (error) {
    return { error: error as Error, lines };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("CR-550: a launch whose root process is gone on two polls is lost at once and names its last step", async () => {
  const { error, lines } = await watched(() => false, 60_000);
  assert.match(error?.message ?? "", /LAUNCH LOST: reload-suite: the VS Code process 4242 exited/u);
  assert.match(error?.message ?? "", /last campaign step: reloading the window/u);
  assert.match(lines[0], /^LAUNCH LOST/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("CR-550: a root process missing on one poll only is not lost, and a deadline names the step", async () => {
  const flicker = await watched((poll) => poll !== 2, 60_000, 400);
  assert.equal(flicker.error, undefined);
  const late = await watched(() => true, 100);
  assert.match(late.error?.message ?? "", /LAUNCH TIMEOUT: reload-suite.*last campaign step: reloading the window/u);
});
