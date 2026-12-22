// The logic of `just perf-campaign` with a stub in place of the VS Code launches: which launches it
// makes, what its reports hold, and what its exit code says.
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { parseCampaignArgs, runPerfCampaign, type CampaignIo, type LaunchRun } from "../integration/perfCampaign";
import { fallbackCounts, METRICS, patchReceiptFigures, reloadCounts, slopeOf, withoutHomePaths, type CampaignReport, type Journey } from "../integration/perfCampaignReport";
import { series } from "../probe/perfComplexMeasure";

// Built at run time so that no scanner reads the stub commit hash as a credential.
const STUB_SHA = ["01234567", "89abcdef", "01234567", "89abcdef", "01234567"].join("");

interface Stub {
  /** The median of `journey.key` on a document; every other figure is 10 ms. */
  figure?: (run: LaunchRun, journey: Journey, key: string) => number | undefined;
  /** Changes the launch report; null leaves none. */
  alter?: (name: string, report: Record<string, any>) => Record<string, any> | null;
  exit?: (name: string) => number;
}

const memory = (heap: number) => ({
  webview: { heapUsedMB: heap, elements: 1_000, domNodes: 2_000 },
  processes: [{ role: "renderer", workingSetMB: heap, privateMB: heap }, { role: "child java.exe", workingSetMB: 5, privateMB: 5 }],
  host: { rssMB: 400, heapUsedMB: heap },
});

function launchReport(run: LaunchRun, stub: Stub): Record<string, any> {
  const report: Record<string, any> = {
    environment: { vscode: "1.0.0", electron: "2.0.0", node: "3.0.0", extension: "4.0.0", plantumlUseJar: false },
    document: { bytes: 507_387, lines: 3_869, threads: 100, sha256: "a".repeat(64) },
    memoryAfterOpen: memory(100),
    completedAt: "2026-01-01T00:00:00.000Z",
  };
  for (const metric of METRICS.filter((item) => run.journeys.includes(item.journey))) {
    const ms = stub.figure?.(run, metric.journey, metric.key) ?? 10;
    report[metric.journey] ??= {};
    report[metric.journey][metric.key] = metric.key === "editModeToggle" ? [ms, 0, ms] : series([ms, ms, ms]);
  }
  if (report.comment) report.comment.cpu = [{ role: "extensionHost", percentOfOneCore: 20 }];
  if (run.profile) report.profiles = Object.fromEntries(run.journeys.map((journey) => [journey, {
    extensionHost: { hotSpots: [{ fn: "render", at: "extension.js:1", selfMs: 7 }] }, renderer: { hotSpots: [] },
  }]));
  if (run.session) {
    report.session = {
      minutes: run.sessionMinutes,
      atStart: { ...memory(90) },
      cycles: [100, 110, 120, 130].map((heap) => ({
        host: { rssMB: 400, heapUsedMB: heap }, webviewWithPreviewsOpen: { heapUsedMB: 50, elements: 10 },
        processesClosed: [{ role: "renderer", workingSetMB: 200 }], processesOpen: [{ role: "child java.exe", workingSetMB: 5 }],
      })),
      restClosed: { seconds: run.restSeconds, cpu: [{ role: "extensionHost", percentOfOneCore: 1 }], ...memory(95) },
      restOpen: { seconds: run.restSeconds, cpu: [{ role: "renderer", percentOfOneCore: 2 }] },
    };
  }
  return report;
}

async function campaign(context: TestContext, args: string[], stub: Stub = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "perf-campaign-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const launches: { name: string; run: LaunchRun }[] = [];
  const logs: string[] = [];
  let clock = Date.UTC(2026, 0, 2, 3, 4, 5);
  const io: CampaignIo = {
    root,
    now: () => new Date(clock += 1_000),
    commit: () => ({ sha: STUB_SHA, dirty: false }),
    machine: () => ({ cpu: "stub", logicalCores: 8, totalMemoryGB: 16, os: "stub OS", build: "1" }),
    waitQuiet: async () => 0,
    load: async () => 3,
    launch: (name, run) => {
      launches.push({ name, run });
      const plain = launchReport(run, stub);
      const written = stub.alter ? stub.alter(name, plain) : plain;
      if (written) fs.writeFileSync(run.output, JSON.stringify(written));
      return stub.exit?.(name) ?? 0;
    },
    log: (line) => logs.push(line),
  };
  const code = await runPerfCampaign(parseCampaignArgs(args), io);
  const [folder] = fs.readdirSync(root);
  const read = (file: string): string => fs.readFileSync(path.join(root, folder!, file), "utf8");
  return {
    code, launches, logs, folder: folder!, names: launches.map((item) => item.name),
    report: JSON.parse(read("report.json")) as CampaignReport, summary: read("summary.md"),
  };
}

const ALL = ["open", "scroll", "select", "comment", "type", "live", "thread"];

test("with no argument the campaign launches both mixed documents three times, then the session", async (context) => {
  const result = await campaign(context, []);
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.names, ["500k-1", "500k-2", "500k-3", "2m-1", "2m-2", "2m-3", "session"]);
  for (const { run } of result.launches.slice(0, 6)) {
    assert.deepEqual(run.journeys, ALL);
    assert.equal(run.profile, undefined, "no CPU profile unless asked");
    assert.equal(run.noQuietWait, undefined, "the journeys wait for the page at rest unless asked");
  }
  const session = result.launches.at(-1)!.run;
  assert.deepEqual([session.size, session.session, session.sessionMinutes, session.restSeconds], ["500k", true, 10, 120]);
  assert.match(result.folder, /^20260102-\d{6}-01234567$/u);
  assert.deepEqual(result.report.profiles, {});
  assert.equal(result.report.commit.sha, STUB_SHA);
  assert.equal(result.report.versions["VS Code"], "1.0.0");
  const [document] = result.report.documents;
  const open = document!.figures.find((figure) => figure.key === "firstContent")!;
  assert.deepEqual([open.median, open.p95, open.count, open.limitMs, open.overThreshold], [10, 10, 9, 2000, false]);
  assert.equal(document!.figures.find((figure) => figure.key === "editModeToggle")!.count, 6, "zeros are not samples");
  assert.equal(document!.resources.memoryAfterOpen!.rendererWorkingSetMB, 100);
  assert.deepEqual(document!.resources.childProcesses, ["java.exe"]);
  assert.deepEqual(document!.resources.cpu.comment, [{ role: "extensionHost", percent: 20 }]);
  const heap = result.report.session!.memory[0]!;
  assert.deepEqual([heap.start, heap.slopePerCycle, heap.restClosed], [90, 10, 95]);
  for (const text of [
    /Commit `0123456789abcdef/u, /stub \(8 logical processors\), 16 GB/u, /\| open, first readable content \| 2000 \| 10 \| 10 \| 9 \| {2}\|/u,
    /extension host heap \(MB\) \| 90 \| 100 \| 130 \| 10 \| 95/u, /VS Code 1\.0\.0/u,
  ]) assert.match(result.summary, text);
});

test("a figure over its threshold keeps exit 0 and sends its journey to the variants", async (context) => {
  const result = await campaign(context, ["--launches", "1"], {
    figure: (_run, journey) => (journey === "comment" ? 900 : undefined),
  });
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.names, ["500k-1", "2m-1", "diagrams-1", "nesting-1", "comments-1", "session"]);
  assert.deepEqual(result.launches[2]!.run.journeys, ["comment"]);
  assert.deepEqual([result.launches[3]!.run.size, result.launches[3]!.run.variant], ["2m", "nesting"]);
  assert.match(result.summary, /\| Comment button to compose box \| 100 \| 900 \| 900 \| 3 \| yes \|/u);
});

test("a named document and journey run alone, and the session runs when named", async (context) => {
  const one = await campaign(context, ["--document", "500k", "--journey", "comment", "--launches", "1"]);
  assert.deepEqual(one.names, ["500k-1"]);
  assert.deepEqual(one.launches[0]!.run.journeys, ["comment"]);
  const variant = await campaign(context, ["--document", "nesting,diagrams", "--launches", "1"]);
  assert.deepEqual(variant.names, ["nesting-1", "diagrams-1"]);
  const session = await campaign(context, ["--journey", "session", "--session-minutes", "2", "--rest-seconds", "20"]);
  assert.equal(session.code, 0, session.logs.join("\n"));
  assert.deepEqual(session.names, ["session"]);
  assert.deepEqual([session.launches[0]!.run.sessionMinutes, session.launches[0]!.run.restSeconds], [2, 20]);
});

test("--no-quiet-wait makes every journey launch issue its edits without waiting for the page at rest", async (context) => {
  const result = await campaign(context, ["--document", "500k", "--journey", "type,live", "--launches", "2", "--no-quiet-wait"]);
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.launches.map(({ run }) => run.noQuietWait), [true, true]);
});

test("the thread journey has five figures (the first action, a move, apart from the reply) with a limit of 500 ms, and the leaving toggle has its own key", async (context) => {
  const thread = ["firstAction", "reply", "resolve", "reopen", "delete"];
  assert.deepEqual(METRICS.filter((metric) => metric.journey === "thread").map((metric) => [metric.key, metric.limitMs]),
    thread.map((key) => [key, 500]));
  assert.equal(METRICS.find((metric) => metric.key === "editModeLeave")?.journey, "type");
  assert.equal(METRICS.find((metric) => metric.key === "editModeLeave")?.limitMs, 100);
  const result = await campaign(context, ["--document", "500k", "--journey", "thread,type", "--launches", "2"], {
    figure: (_run, journey, key) => (journey === "thread" && key === "resolve" ? 800 : key === "editModeLeave" ? 140 : undefined),
  });
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.launches.map(({ run }) => run.journeys), [["type", "thread"], ["type", "thread"]]);
  const figures = result.report.documents[0]!.figures;
  assert.deepEqual(thread.map((key) => figures.find((figure) => figure.key === key)?.count), [6, 6, 6, 6, 6]);
  assert.equal(figures.find((figure) => figure.key === "resolve")?.overThreshold, true);
  assert.equal(figures.find((figure) => figure.key === "reply")?.overThreshold, false);
  const leave = figures.find((figure) => figure.key === "editModeLeave")!;
  assert.deepEqual([leave.median, leave.overThreshold], [140, true]);
  assert.match(result.summary, /\| thread Resolve to the resolved state shown \| 500 \| 800 \|/u);
  const missing = await campaign(context, ["--document", "500k", "--journey", "thread", "--launches", "1"], {
    alter: (_name, report) => ({ ...report, thread: { ...report.thread, delete: series([]) } }),
  });
  assert.equal(missing.code, 1);
  assert.match(missing.report.failures.join("\n"), /no sample of thread\.delete/u);
});

test("references is measured when it is named, never as a variant of a mixed document over its limit", async (context) => {
  const named = await campaign(context, ["--document", "references", "--journey", "open,type,live", "--launches", "1"]);
  assert.deepEqual(named.names, ["references-1"]);
  assert.deepEqual([named.launches[0]!.run.size, named.launches[0]!.run.variant], ["500k", "references"]);
  const over = await campaign(context, ["--launches", "1"], { figure: (_run, journey) => (journey === "comment" ? 900 : undefined) });
  assert.ok(!over.names.includes("references-1"), over.names.join(", "));
});

test("--profile-commits sets the commits of the type journey of a profile launch, 1 by default", async (context) => {
  const args = ["--document", "500k", "--journey", "type", "--launches", "1", "--profile"];
  const slow = { figure: (_run: LaunchRun, journey: Journey) => (journey === "type" ? 900 : undefined) };
  const plain = await campaign(context, args, slow);
  assert.deepEqual([plain.names, plain.launches[1]!.run.profileCommits], [["500k-1", "profile-500k"], 1]);
  const more = await campaign(context, [...args, "--profile-commits", "3"], slow);
  assert.equal(more.launches[1]!.run.profileCommits, 3);
  assert.equal(more.launches[0]!.run.profileCommits, undefined, "the measured launches are not changed");
  assert.equal(more.report.options.profileCommits, 3);
});

test("--profile adds one profiled launch per document with a figure over its threshold, none otherwise", async (context) => {
  const args = ["--document", "500k", "--journey", "comment,select", "--launches", "1", "--profile"];
  const quiet = await campaign(context, args);
  assert.deepEqual(quiet.names, ["500k-1"]);
  const slow = await campaign(context, args, { figure: (_run, journey) => (journey === "select" ? 400 : undefined) });
  assert.equal(slow.code, 0, slow.logs.join("\n"));
  assert.deepEqual(slow.names, ["500k-1", "profile-500k"]);
  assert.deepEqual([slow.launches[1]!.run.profile, slow.launches[1]!.run.journeys], [true, ["select"]]);
  assert.match(slow.summary, /## CPU profiles of 500k[^]*- select: host: render \(extension\.js:1\) 7 ms/u);
});

test("a launch or a measure that fails gives exit 1, and the other launches still run", async (context) => {
  const args = ["--document", "500k", "--journey", "open,comment", "--launches", "2"];
  const cases: [Stub, RegExp][] = [
    [{ exit: (name) => (name === "500k-1" ? 1 : 0) }, /500k-1: the launch failed with exit code 1/u],
    [{ alter: (name, report) => (name === "500k-1" ? null : report) }, /500k-1: the launch left no report/u],
    [{ alter: (_name, report) => ({ ...report, completedAt: undefined }) }, /did not complete/u],
    [{ alter: (_name, report) => ({ ...report, comment: { failed: "no button" } }) }, /comment failed: no button/u],
    [{ alter: (_name, report) => ({ ...report, comment: { ...report.comment, buttonToBox: series([]) } }) },
      /no sample of comment\.buttonToBox/u],
    [{ alter: (_name, report) => ({ ...report, open: { ...report.open, complete: series([-1]) } }) }, /never completed/u],
  ];
  for (const [stub, message] of cases) {
    const result = await campaign(context, args, stub);
    assert.equal(result.code, 1, String(message));
    assert.equal(result.names.length, 2);
    assert.match(result.report.failures.join("\n"), message);
    assert.match(result.summary, /## Failures/u);
  }
  const session = await campaign(context, ["--journey", "session"], {
    alter: (_name, report) => ({ ...report, session: { ...report.session, cycles: [] } }),
  });
  assert.equal(session.code, 1);
});

test("the reports carry no home folder", async (context) => {
  const home = os.homedir();
  const result = await campaign(context, ["--document", "500k", "--journey", "comment", "--launches", "1"], {
    alter: (_name, report) => ({ ...report, comment: { failed: `Error at ${path.join(home, "x", "run.js")}` } }),
  });
  assert.ok(!JSON.stringify(result.report).includes(JSON.stringify(home).slice(1, -1)));
  assert.ok(!result.summary.includes(home) && !result.logs.some((line) => line.includes(home)));
  assert.match(result.report.failures[0]!, /~/u);
  const other = ["C:", "Users", "someone", "app"].join("\\");
  assert.equal(withoutHomePaths(`file:///${["c%3A", "Users", "someone", "a.js"].join("/")}`, home), "file:///~/a.js");
  assert.deepEqual(withoutHomePaths({ at: [other, ["", "home", "someone", "app"].join("/")] }, home), { at: ["~\\app", "~/app"] });
});

test("the slope is the least-squares change per cycle", () => {
  assert.equal(slopeOf([10, 20, 30]), 10);
  assert.equal(slopeOf([30, 10, 20]), -5);
  assert.equal(slopeOf([1]), null);
});

test("an argument the campaign cannot honour is refused", () => {
  for (const [args, message] of [
    [["--document", "3m"], /unknown name "3m"/u],
    [["--journey", "print"], /unknown name "print"/u],
    [["--launches", "0"], /at least 1/u],
    [["--launches", "1.5"], /at least 1/u],
    [["--profile-commits", "0"], /--profile-commits needs a number of at least 1/u],
    [["--profile-commits", "2.5"], /at least 1/u],
    [["--session-minutes"], /needs a value/u],
    [["--fast", "yes"], /unknown argument "--fast"/u],
  ] as const) {
    assert.throws(() => parseCampaignArgs(args), message, args.join(" "));
  }
});

test("the receipt figures give the three gaps and count the patches the page confirmed too late", () => {
  const figures = patchReceiptFigures([
    [
      { postedAt: 0, receivedAt: 100, readyAt: 3_000 },
      // Chain: delivery starts at the ready report of the first (3 000), not at the post (1 000).
      { postedAt: 1_000, receivedAt: 3_400, readyAt: 3_500 },
      { postedAt: 10_000, receivedAt: 12_500, readyAt: 12_500 },
      { postedAt: 20_000 },
    ],
  ]);
  assert.equal(figures.patches, 4);
  assert.deepEqual(figures.postToReceipt, { median: 2_400, max: 2_500, count: 3 });
  assert.deepEqual(figures.delivery, { median: 400, max: 2_500, count: 3 });
  assert.deepEqual(figures.receiptToReady, { median: 100, max: 2_900, count: 3 });
  assert.equal(figures.receiptBeforeReady, 2);
  assert.equal(figures.slowWithoutEarlyReceipt, 1, "the third patch: receipt with its ready report, ready 2.5 s after the post");
  assert.equal(figures.deliveryOverWait, 1);
  assert.equal(figures.withoutReceipt, 1);
  assert.equal(figures.withoutReady, 1);
});

test("the reload count of a journey is the assignments between its first and last render counts", () => {
  const renders = (before: number, after: number) => ({ renders: { before: { reloads: before }, after: { reloads: after } } });
  const reports = [
    { name: "a", report: { type: renders(2, 2), live: renders(2, 5) } },
    { name: "b", report: { type: renders(1, 2) } },
  ];
  assert.deepEqual(reloadCounts(reports, ["type", "live", "open"]), { type: [0, 1], live: [3] });
  assert.deepEqual(reloadCounts(reports, ["live"]), { live: [3] });
});

test("the fallback count of the comment journey is the thread updates that rendered between its first and last counts", () => {
  const renders = (before: number, after: number) =>
    ({ renders: { before: { threadChangeFallbacks: before }, after: { threadChangeFallbacks: after } } });
  const reports = [
    { name: "a", report: { comment: renders(0, 0), type: renders(0, 4) } },
    { name: "b", report: { comment: renders(1, 3) } },
    { name: "c", report: { comment: {} } },
  ];
  assert.deepEqual(fallbackCounts(reports, ["comment", "type"]), { comment: [0, 2] });
  assert.deepEqual(fallbackCounts(reports, ["type"]), {});
});
