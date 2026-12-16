// scripts/merge-integration-parts.mjs: what `just ci-report` makes of the downloaded artifacts of the
// three parts of the integration stage.
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const script = path.join(process.cwd(), "scripts", "merge-integration-parts.mjs");
const DOWNLOADS = "out/ci-artifacts/integration";
const MANIFEST = "out/reports/e2e/integration-manifest.json";
const CAMPAIGN = "out/reports/e2e/campaign-integration.json";
const RUN_ID = "4242";

const workspace = (): string => fs.mkdtempSync(path.join(os.tmpdir(), "integration-parts-"));

function write(root: string, file: string, text: string): void {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
}

interface PartOptions {
  /** The artifact folder; the download folder itself (a single artifact) when undefined. */
  readonly artifact?: string;
  readonly status?: string;
  /** Minutes after 10:00 of the campaign start, the manifest start and the completion. */
  readonly begin?: number;
  readonly start?: number;
  readonly end?: number;
  readonly withManifest?: boolean;
}

const at = (minutes: number): string => new Date(Date.UTC(2026, 11, 1, 10, minutes)).toISOString();

/** One downloaded artifact of a part: its `out/reports/` tree, with the files a part writes. */
function download(root: string, part: "1" | "2" | "3", options: PartOptions = {}): void {
  const base = options.artifact === undefined ? DOWNLOADS : `${DOWNLOADS}/${options.artifact}`;
  const begin = options.begin ?? Number(part) - 1;
  if (options.withManifest !== false) {
    write(root, `${base}/e2e/integration-manifest.json`, JSON.stringify({
      status: options.status ?? "passed", command: `node run-tests.js --part ${part}`, campaignCommand: "just ci-integration",
      runId: RUN_ID, instanceId: `instance-${part}`, campaignStartedAt: at(begin), startedAt: at(options.start ?? begin + 1),
      completedAt: at(options.end ?? begin + 10), revision: "abc", dirty: false, scope: "all", part,
    }));
    write(root, `${base}/e2e/campaign-integration.json`, JSON.stringify({
      runId: RUN_ID, startedAt: at(begin), command: "just ci-integration", pinnedRunId: true,
    }));
  } else {
    write(root, `${base}/e2e/log.txt`, "died before it wrote its manifest");
  }
  write(root, `${base}/e2e/screenshots/part-${part}.png`, `part ${part}`);
  write(root, `${base}/e2e/hang-dumps/post-step/ps.txt`, `ps of part ${part}`);
}

function merge(root: string, environment: Record<string, string> = { STUDIO_E2E_RUN_ID: RUN_ID }): { stdout: string; manifest: Record<string, unknown> | undefined } {
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8", env: { ...process.env, STUDIO_E2E_RUN_ID: "", ...environment } });
  assert.equal(result.status, 0, result.stderr);
  const file = path.join(root, MANIFEST);
  return { stdout: result.stdout, manifest: readJson(file) };
}

/** The JSON object of a file, undefined when there is none or it is not JSON (a local run's text). */
function readJson(file: string): Record<string, unknown> | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

const campaignOf = (root: string): Record<string, unknown> | undefined => readJson(path.join(root, CAMPAIGN));

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("three parts passed: the merged run is passed, scope all, from the earliest start to the latest end", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1", start: 3, end: 12 });
  download(root, "2", { artifact: "e2e-integration-2-attempt-1", start: 2, end: 14 });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1", start: 4, end: 13 });
  const { stdout, manifest } = merge(root);
  assert.ok(manifest);
  assert.equal(manifest.status, "passed");
  assert.equal(manifest.scope, "all");
  assert.equal("part" in manifest, false);
  assert.equal("error" in manifest, false);
  assert.equal(manifest.startedAt, at(2));
  assert.equal(manifest.completedAt, at(14));
  assert.equal(manifest.runId, RUN_ID);
  assert.match(stdout, /integration part 1: passed, kept attempt 1 \(e2e-integration-1-attempt-1\)/u);
  assert.match(stdout, /integration parts: passed/u);
  // The tree of each part is in out/reports/.
  assert.equal(fs.readFileSync(path.join(root, "out/reports/e2e/screenshots/part-1.png"), "utf8"), "part 1");
  assert.equal(fs.readFileSync(path.join(root, "out/reports/e2e/screenshots/part-2.png"), "utf8"), "part 2");
  assert.equal(fs.readFileSync(path.join(root, "out/reports/e2e/screenshots/part-3.png"), "utf8"), "part 3");
  // The one file both parts write keeps its first copy.
  assert.equal(fs.readFileSync(path.join(root, "out/reports/e2e/hang-dumps/post-step/ps.txt"), "utf8"), "ps of part 1");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("a failed part fails the run and is named with its attempt", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-3", status: "failed" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1" });
  const { manifest } = merge(root);
  assert.equal(manifest?.status, "failed");
  assert.match(String(manifest?.error), /integration part 2 did not pass: status failed \(attempt 3 \(e2e-integration-2-attempt-3\)\)/u);
  assert.doesNotMatch(String(manifest?.error), /part 1/u);
  assert.equal(manifest?.scope, "all");
  // A part cut short before it wrote its end is not passed either.
  download(root, "2", { artifact: "e2e-integration-2-attempt-4", status: "running" });
  assert.match(String(merge(root).manifest?.error), /integration part 2 did not pass: status running \(attempt 4/u);
  // Part 3 is named by its number like the others.
  download(root, "2", { artifact: "e2e-integration-2-attempt-5" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-2", status: "failed" });
  const red = String(merge(root).manifest?.error);
  assert.match(red, /integration part 3 did not pass: status failed \(attempt 2 \(e2e-integration-3-attempt-2\)\)/u);
  assert.doesNotMatch(red, /part 1|part 2/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("a missing part fails the run and is named", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1" });
  const { manifest, stdout } = merge(root);
  assert.equal(manifest?.status, "failed");
  assert.match(String(manifest?.error), /integration part 2 is missing/u);
  assert.doesNotMatch(String(manifest?.error), /part 1|part 3/u);
  assert.match(stdout, /integration parts: failed/u);
  // A run of two parts only (made before the split in three) misses part 3, by its number.
  const twoParts = workspace();
  download(twoParts, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(twoParts, "2", { artifact: "e2e-integration-2-attempt-1" });
  const old = merge(twoParts).manifest;
  assert.equal(old?.status, "failed");
  assert.match(String(old?.error), /integration part 3 is missing/u);
  assert.doesNotMatch(String(old?.error), /part 1|part 2/u);
  // A folder that is no part's artifact is not a download to merge: nothing is written.
  const none = workspace();
  write(none, `${DOWNLOADS}/unrelated/file.txt`, "x");
  const unrelated = merge(none);
  assert.match(unrelated.stdout, /no downloaded artifact to merge/u);
  assert.equal(unrelated.manifest, undefined);
});

// "Re-run failed jobs" leaves attempt 1 of the other part beside the newest attempt of the re-run one.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("a part keeps its newest attempt, compared as a number", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1", status: "failed" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-12" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-2", status: "failed" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-10" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-9", status: "failed" });
  const { manifest, stdout } = merge(root);
  assert.equal(manifest?.status, "passed");
  assert.match(stdout, /integration part 2: passed, kept attempt 10 /u);
  assert.match(stdout, /integration part 3: passed, kept attempt 12 /u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("attempt 2 of a part without a report beats its attempt 1: the run fails", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-1" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1" });
  // The re-run of part 2 died before it wrote its manifest: it uploaded other reports only.
  download(root, "2", { artifact: "e2e-integration-2-attempt-2", withManifest: false });
  const { manifest } = merge(root);
  assert.equal(manifest?.status, "failed");
  assert.match(String(manifest?.error), /integration part 2 holds no integration manifest \(attempt 2 \(e2e-integration-2-attempt-2\)\)/u);
  // The manifest of part 2's attempt 1 (it began at minute 2) does not stand in for it.
  assert.equal(manifest?.startedAt, at(1));
  assert.equal(manifest?.completedAt, at(12));
});

// download-artifact extracts a single matching artifact straight into the destination folder.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("the single-artifact layout reads its part from the manifest", () => {
  const root = workspace();
  download(root, "2", {});
  const { manifest, stdout } = merge(root);
  assert.equal(manifest?.status, "failed");
  assert.match(stdout, /integration part 2: passed, kept the only downloaded artifact/u);
  assert.match(String(manifest?.error), /integration part 1 is missing/u);
  assert.doesNotMatch(String(manifest?.error), /part 2/u);
  assert.equal(fs.readFileSync(path.join(root, "out/reports/e2e/screenshots/part-2.png"), "utf8"), "part 2");
});

// The review step checks the manifest and the campaign file of the stage against each other.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("under a pinned run id the campaign is aligned on the earliest part", () => {
  const root = workspace();
  // Part 2 began its campaign first (the jobs start in any order).
  download(root, "1", { artifact: "e2e-integration-1-attempt-1", begin: 4, start: 5, end: 15 });
  download(root, "2", { artifact: "e2e-integration-2-attempt-1", begin: 1, start: 2, end: 12 });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1", begin: 3, start: 4, end: 14 });
  const { manifest } = merge(root);
  assert.equal(manifest?.status, "passed");
  assert.equal(manifest?.campaignStartedAt, at(1));
  assert.equal(manifest?.startedAt, at(2));
  assert.equal(manifest?.completedAt, at(15));
  assert.deepEqual(campaignOf(root), { runId: RUN_ID, startedAt: at(1), command: "just ci-integration", pinnedRunId: true });
  assert.equal(manifest?.campaignCommand, "just ci-integration");
});

// A part run again by itself beside an older other part is not one campaign: the review step refuses it.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("without a pinned run id the campaign file is left as it is", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-1" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1" });
  write(root, CAMPAIGN, "local campaign");
  merge(root, {});
  assert.equal(fs.readFileSync(path.join(root, CAMPAIGN), "utf8"), "local campaign");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("parts of two runs or two revisions are not one run", () => {
  const root = workspace();
  download(root, "1", { artifact: "e2e-integration-1-attempt-1" });
  download(root, "2", { artifact: "e2e-integration-2-attempt-1" });
  download(root, "3", { artifact: "e2e-integration-3-attempt-1" });
  const file = path.join(root, DOWNLOADS, "e2e-integration-2-attempt-1/e2e/integration-manifest.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), revision: "def" }));
  const { manifest } = merge(root);
  assert.equal(manifest?.status, "failed");
  assert.match(String(manifest?.error), /the parts disagree on revision \(part 1: abc, part 2: def, part 3: abc\)/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("without any download a local report changes nothing", () => {
  const root = workspace();
  write(root, MANIFEST, "local manifest");
  write(root, CAMPAIGN, "local campaign");
  const { stdout } = merge(root);
  assert.match(stdout, /no downloaded artifact to merge/u);
  assert.equal(fs.readFileSync(path.join(root, MANIFEST), "utf8"), "local manifest");
  assert.equal(fs.readFileSync(path.join(root, CAMPAIGN), "utf8"), "local campaign");
  assert.deepEqual(fs.readdirSync(path.join(root, "out")), ["reports"]);
});
