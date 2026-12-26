// The logic of `just perf-campaign` with a stub in place of the VS Code launches: which launches it
// makes, what its reports hold, and what its exit code says.
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import {
  cutByBudget, launchEnvironment, launchTimeout, parseCampaignArgs, runPerfCampaign, type CampaignIo, type LaunchRun,
} from "../integration/perfCampaign";
import {
  addLaterFigures, fallbackCounts, kpiResults, KPIS, METRICS, patchReceiptFigures, reloadCounts, slopeOf, withoutHomePaths, type CampaignReport,
  type Journey,
} from "../integration/perfCampaignReport";
import { PERF_COMPLEX_DOCUMENTS } from "../probe/perfComplexDocument";
import { series } from "../probe/perfComplexMeasure";
import { BUDGET_DEADLINE_VARIABLE } from "../shared/hangWatchdog";
import { watchLaunch } from "../shared/launchWatchdog";

// Built at run time so that no scanner reads the stub commit hash as a credential.
const STUB_SHA = ["01234567", "89abcdef", "01234567", "89abcdef", "01234567"].join("");

interface Stub {
  /** The median of `journey.key` on a document; every other figure is 10 ms. */
  figure?: (run: LaunchRun, journey: Journey, key: string) => number | undefined;
  /** Changes the launch report; null leaves none, a string is the file as written. */
  alter?: (name: string, report: Record<string, any>) => Record<string, any> | string | null;
  exit?: (name: string) => number;
  /** What the launch writes in its log; `timeLeftMs` is the time the budget leaves it. */
  logText?: (name: string, timeLeftMs: number | undefined) => string;
  /** How long a launch takes (0 by default); `minutesLeft` is the time the budget leaves it. */
  minutes?: (name: string, minutesLeft: number | undefined) => number;
  /** The load read once `launched` launches have been made (3 % by default). */
  load?: (launched: number) => number;
  /** The machine never gets quiet: every wait lasts as long as it may. */
  neverQuiet?: boolean;
  /** The fixtures folder of the checkout (none by default). */
  fixtures?: string;
  /** What the launch does besides its report and its log. */
  during?: (name: string) => void;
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
  /** The longest wait each launch allowed, and the budget left to each launch made, in minutes. */
  const waits: number[] = [];
  const lefts: (number | undefined)[] = [];
  let clock = Date.UTC(2026, 0, 2, 3, 4, 5);
  const io: CampaignIo = {
    root,
    fixtures: stub.fixtures ?? path.join(os.tmpdir(), "perf-campaign-no-fixtures", path.basename(root)),
    now: () => new Date(clock),
    commit: () => ({ sha: STUB_SHA, dirty: false }),
    machine: () => ({ cpu: "stub", logicalCores: 8, totalMemoryGB: 16, os: "stub OS", build: "1" }),
    waitQuiet: async (maxMinutes) => {
      waits.push(maxMinutes);
      const waited = stub.neverQuiet ? maxMinutes * 60 : 0;
      clock += waited * 1_000;
      return Math.round(waited);
    },
    load: async () => stub.load?.(launches.length) ?? 3,
    launch: (name, run, logFile, timeLeftMs) => {
      launches.push({ name, run });
      lefts.push(timeLeftMs === undefined ? undefined : timeLeftMs / 60_000);
      clock += (stub.minutes?.(name, lefts.at(-1)) ?? 0) * 60_000;
      const plain = launchReport(run, stub);
      const written = stub.alter ? stub.alter(name, plain) : plain;
      if (written) fs.writeFileSync(run.output, typeof written === "string" ? written : JSON.stringify(written));
      stub.during?.(name);
      fs.writeFileSync(logFile, stub.logText?.(name, timeLeftMs) ?? "");
      return stub.exit?.(name) ?? 0;
    },
    log: (line) => logs.push(line),
  };
  const code = await runPerfCampaign(parseCampaignArgs(args), io);
  const [folder] = fs.readdirSync(root);
  const read = (file: string): string => fs.readFileSync(path.join(root, folder!, file), "utf8");
  return {
    code, launches, logs, waits, lefts, folder: folder!, names: launches.map((item) => item.name),
    report: JSON.parse(read("report.json")) as CampaignReport, summary: read("summary.md"),
  };
}

const ALL = ["open", "scroll", "select", "comment", "type", "live", "thread"];
const KPI_JOURNEYS = ["comment", "type", "live", "thread"];
const DEFAULT_JOURNEYS = ["open", ...KPI_JOURNEYS];

test("with no argument the campaign launches what the KPIs need, then chunks, even with a figure over its limit", async (context) => {
  const result = await campaign(context, [], { figure: (_run, journey) => (journey === "comment" ? 900 : undefined) });
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.names, ["2m-1", "2m-2", "2m-3", "chunks-1", "chunks-2", "chunks-3"], "no other document, no session");
  assert.deepEqual([...new Set(KPIS.map((kpi) => kpi.document))], ["2m"]);
  assert.deepEqual(ALL.filter((journey) => KPIS.some((kpi) => kpi.journey === journey)), KPI_JOURNEYS);
  for (const { run } of result.launches.slice(0, 3)) assert.deepEqual([run.variant, run.journeys], ["mix", DEFAULT_JOURNEYS]);
  for (const { run } of result.launches.slice(3)) assert.deepEqual([run.variant, run.journeys], ["chunks", ["live"]]);
  for (const { run } of result.launches) {
    assert.equal(run.size, "2m");
    assert.equal(run.profile, undefined, "no CPU profile unless asked");
    assert.equal(run.noQuietWait, undefined, "the journeys wait for the page at rest unless asked");
  }
  assert.match(result.folder, /^20260102-\d{6}-01234567$/u);
  assert.deepEqual(result.report.profiles, {});
  assert.equal(result.report.session, undefined);
  assert.equal(result.report.schema, 2);
  assert.equal(result.report.commit.sha, STUB_SHA);
  assert.equal(result.report.versions["VS Code"], "1.0.0");
  assert.deepEqual(result.report.kpis.map((kpi) => `${kpi.journey}.${kpi.key}`), KPIS.map((kpi) => `${kpi.journey}.${kpi.key}`));
  const [document] = result.report.documents;
  const open = document!.figures.find((figure) => figure.key === "firstContent")!;
  assert.deepEqual([open.median, open.p95, open.count, open.limitMs, open.overThreshold], [10, 10, 9, 2000, false]);
  assert.equal(document!.figures.find((figure) => figure.key === "editModeToggle")!.count, 6, "zeros are not samples");
  assert.equal(document!.resources.memoryAfterOpen!.rendererWorkingSetMB, 100);
  assert.deepEqual(document!.resources.childProcesses, ["java.exe"]);
  assert.deepEqual(document!.resources.cpu.comment, [{ role: "extensionHost", percent: 20 }]);
  for (const text of [
    /Commit `0123456789abcdef/u, /stub \(8 logical processors\), 16 GB/u, /\| open, first readable content \| 2000 \| 10 \| 10 \| 9 \| {2}\|/u,
    /\| Comment button to compose box \| 100 \| 900 \| 900 \| 9 \| yes \|/u, /VS Code 1\.0\.0/u,
    /Total time: 0 min 0 s of a 38 min budget\. Waiting for a quiet machine: 0 min 0 s\./u, /Launches not run: none\./u,
  ]) assert.match(result.summary, text);
  assert.ok(result.summary.indexOf("Total time:") < result.summary.indexOf("## KPIs"));
  assert.ok(result.summary.indexOf("## KPIs") < result.summary.indexOf("## Document 2m"));
});

test("the page-open journey still runs first in the default run, with no KPI, its figures in the detailed tables", async (context) => {
  const result = await campaign(context, []);
  for (const { run } of result.launches.slice(0, 3)) assert.equal(run.journeys[0], "open");
  assert.ok(result.report.kpis.every((kpi) => kpi.journey !== "open"));
  const figures = result.report.documents[0]!.figures.filter((figure) => figure.journey === "open");
  assert.deepEqual(figures.map((figure) => [figure.key, figure.count]), [["firstContent", 9], ["complete", 9]]);
  assert.match(result.summary.slice(result.summary.indexOf("## Document 2m")), /\| open, complete with every diagram \| none \| 10 \|/u);
});

test("the default run times a keystroke on chunks, last, with no KPI, and a figure over 100 ms fails nothing", async (context) => {
  const result = await campaign(context, [], { figure: (run) => (run.variant === "chunks" ? 900 : undefined) });
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.launches.map(({ name, run }) => [name, run.journeys]), [
    ["2m-1", DEFAULT_JOURNEYS], ["2m-2", DEFAULT_JOURNEYS], ["2m-3", DEFAULT_JOURNEYS],
    ["chunks-1", ["live"]], ["chunks-2", ["live"]], ["chunks-3", ["live"]],
  ]);
  assert.deepEqual(result.report.kpis.map((kpi) => [kpi.document, kpi.median, kpi.samples]), KPIS.map(() => ["2m", 10, 9]));
  assert.deepEqual(result.report.documents.map((document) => [document.name, document.journeys]),
    [["2m", DEFAULT_JOURNEYS], ["chunks", ["live"]]]);
  const section = result.summary.indexOf("## Document chunks");
  assert.ok(section > result.summary.indexOf("## Document 2m"), "its own section, after the KPI document");
  assert.match(result.summary.slice(section), /\| keystroke in source editor to preview \| 100 \| 900 \| 900 \| 9 \| yes \|/u);
});

test("chunks runs alone when it is named, and not when only journeys are named", async (context) => {
  const named = await campaign(context, ["--document", "chunks", "--launches", "1"]);
  assert.equal(named.code, 0, named.logs.join("\n"));
  assert.deepEqual(named.names, ["chunks-1"]);
  const { run } = named.launches[0]!;
  assert.deepEqual([run.size, run.variant, run.journeys, named.lefts], ["2m", "chunks", ALL, [undefined]]);
  const live = await campaign(context, ["--journey", "live", "--launches", "1"]);
  assert.deepEqual(live.names, ["500k-1", "2m-1"]);
});

test("a budget that ends during or before the chunks launches cuts them or leaves them out, and fails nothing", async (context) => {
  // The first launch of `chunks` starts with 8 min left, and its watchdog ends it there.
  const during = await campaign(context, [], {
    minutes: (name, left) => (name === "chunks-1" ? left! : 10),
    exit: (name) => (name === "chunks-1" ? 1 : 0),
    logText: (name, left) => (name === "chunks-1" ? pastDeadline(left) : ""),
    alter: (name, report) => (name === "chunks-1" ? cutAfter(report) : report),
  });
  assert.equal(during.code, 0, during.logs.join("\n"));
  assert.deepEqual(during.report.cut.map((launch) => launch.name), ["chunks-1"]);
  assert.deepEqual(during.report.notRun.map((launch) => launch.name), ["chunks-2", "chunks-3"]);
  assert.deepEqual(during.report.kpis.map((kpi) => kpi.samples), [9, 9, 9, 9, 9, 9]);
  const before = await campaign(context, [], thirdCut);
  assert.equal(before.code, 0, before.logs.join("\n"));
  assert.deepEqual(before.report.notRun.map((launch) => launch.name), ["chunks-1", "chunks-2", "chunks-3"]);
  assert.deepEqual(before.report.documents.map((document) => document.name), ["2m"]);
});

test("the documents of a killed or cut launch are removed from the checkout, and nothing else", async (context) => {
  const fixtures = fs.mkdtempSync(path.join(os.tmpdir(), "perf-campaign-fixtures-"));
  context.after(() => fs.rmSync(fixtures, { recursive: true, force: true }));
  // Already there before the campaign: another suite's file, and a folder this campaign did not make.
  fs.writeFileSync(path.join(fixtures, "preview.md"), "# Preview\n");
  fs.mkdirSync(path.join(fixtures, "perf-complex-before"));
  const result = await campaign(context, [], {
    ...thirdCut,
    fixtures,
    during: (name) => {
      const folder = path.join(fixtures, `perf-complex-${name}`);
      fs.mkdirSync(path.join(folder, ".git"), { recursive: true });
      fs.writeFileSync(path.join(folder, "report.md"), "# Report\n");
      fs.mkdirSync(path.join(fixtures, `comment-write-${name}`));
    },
  });
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(fs.readdirSync(fixtures).sort(),
    ["comment-write-2m-1", "comment-write-2m-2", "comment-write-2m-3", "perf-complex-before", "preview.md"]);
});

test("a launch report cut short by the kill does not stop the campaign: both reports are written", async (context) => {
  const truncated = (name: string, report: Record<string, any>) =>
    (name === "2m-3" ? JSON.stringify(report).slice(0, 40) : report);
  const cut = await campaign(context, [], { ...thirdCut, alter: truncated });
  assert.equal(cut.code, 0, cut.logs.join("\n"));
  assert.match(cut.report.cut[0]!.message, /journeys finished: none \(its report is unreadable\)$/u);
  assert.deepEqual(cut.report.kpis.map((kpi) => kpi.samples), [6, 6, 6, 6, 6, 6], "the two whole launches");
  assert.match(cut.summary, /## KPIs/u);
  const failed = await campaign(context, [], { alter: truncated });
  assert.equal(failed.code, 1);
  assert.deepEqual(failed.report.failures, ["2m-3: the launch left an unreadable report"]);
});

test("a named document or journey runs alone, without a budget, and the session runs when named", async (context) => {
  const one = await campaign(context, ["--document", "500k", "--journey", "comment", "--launches", "1"]);
  assert.equal(one.code, 0, one.logs.join("\n"));
  assert.deepEqual(one.names, ["500k-1"]);
  assert.deepEqual(one.launches[0]!.run.journeys, ["comment"]);
  assert.deepEqual([one.lefts, one.report.options.budgetMinutes, one.report.kpis], [[undefined], undefined, []]);
  assert.match(one.summary, /This run measures no KPI\./u);
  const variant = await campaign(context, ["--document", "nesting,diagrams", "--launches", "1"]);
  assert.deepEqual(variant.names, ["nesting-1", "diagrams-1"]);
  assert.deepEqual(variant.launches[0]!.run.journeys, ALL);
  const scroll = await campaign(context, ["--journey", "scroll", "--launches", "1"], { figure: () => 900 });
  assert.deepEqual(scroll.names, ["500k-1", "2m-1"], "no variant, even over the limit");
  assert.deepEqual(scroll.launches[0]!.run.journeys, ["scroll"]);
  const session = await campaign(context, ["--journey", "session", "--session-minutes", "2", "--rest-seconds", "20"]);
  assert.equal(session.code, 0, session.logs.join("\n"));
  assert.deepEqual(session.names, ["session"]);
  const { run } = session.launches[0]!;
  assert.deepEqual([run.size, run.session, run.sessionMinutes, run.restSeconds], ["500k", true, 2, 20]);
  const heap = session.report.session!.memory[0]!;
  assert.deepEqual([heap.start, heap.slopePerCycle, heap.restClosed], [90, 10, 95]);
  assert.match(session.summary, /extension host heap \(MB\) \| 90 \| 100 \| 130 \| 10 \| 95/u);
});

test("long waits and slow launches never push the run past its budget, and the reports are written", async (context) => {
  // Every launch takes 15 min; the first of `chunks` is ended at the end of the budget.
  const cutShort = (name: string): boolean => name === "chunks-1";
  const slow: Stub = {
    neverQuiet: true, load: () => 60,
    minutes: (name, left) => (cutShort(name) ? left! : 15),
    exit: (name) => (cutShort(name) ? 1 : 0),
    logText: (name, left) => (cutShort(name) ? pastDeadline(left) : ""),
    alter: (name, report) => (cutShort(name) ? cutAfter(report) : report),
  };
  const result = await campaign(context, [], slow);
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.names, ["2m-1", "2m-2", "chunks-1"]);
  const message = "perf-campaign: 2m-3 not run, 4 min left of the 38 min budget";
  assert.deepEqual(result.report.notRun.map((launch) => launch.name), ["2m-3", "chunks-2", "chunks-3"]);
  assert.equal(result.report.notRun[0]!.message, message);
  assert.ok(result.logs.includes(message));
  assert.ok(result.summary.includes(`- ${message}`));
  assert.deepEqual([result.report.totalSeconds, result.report.waitedSeconds], [38 * 60, 6 * 60]);
  assert.match(result.summary, /Total time: 38 min 0 s of a 38 min budget\. Waiting for a quiet machine: 6 min 0 s\./u);
  assert.equal(result.report.kpis[0]!.samples, 6);
  // 33 minutes: the second wait is cut to what the longest launch leaves, with a quarter of a minute to spare.
  const tight = await campaign(context, ["--budget-minutes", "33"], slow);
  assert.deepEqual(tight.names, ["2m-1", "2m-2", "chunks-1"]);
  assert.deepEqual(tight.waits, [2, 0.75, 0]);
  assert.deepEqual(tight.lefts, [31, 15.25, 0.25], "the time left of each launch, what its timeout is cut to");
  assert.equal(tight.report.totalSeconds, 33 * 60);
  assert.match(tight.report.notRun[0]!.message, /2m-3 not run, 0 min left of the 33 min budget/u);
});

/** The line of the launch watchdog for a launch past its deadline. */
const pastDeadline = (ms: number | undefined): string =>
  `LAUNCH TIMEOUT: trusted-suite.js exceeded its ${ms} ms deadline (STUDIO_LAUNCH_TIMEOUT_MS); no heartbeat\n`;

/** A launch report as the kill leaves it: the journeys finished so far, and no completion. */
const cutAfter = (report: Record<string, any>, ...done: string[]): Record<string, any> => Object.fromEntries(
  Object.entries(report).filter(([key]) => key !== "completedAt" && (!ALL.includes(key) || done.includes(key))));

/** The third launch of 12 min ones starts with 14 min left, and its watchdog ends it there. */
const thirdCut: Stub = {
  minutes: (name) => (name === "2m-3" ? 14 : 12),
  exit: (name) => (name === "2m-3" ? 1 : 0),
  logText: (name, left) => (name === "2m-3" ? pastDeadline(left) : ""),
  alter: (name, report) => (name === "2m-3" ? cutAfter(report, "open", "comment", "type") : report),
};

test("a launch the budget cuts does not fail the run: its finished journeys count, and the reports say it was cut", async (context) => {
  const result = await campaign(context, [], thirdCut);
  assert.equal(result.code, 0, result.logs.join("\n"));
  assert.deepEqual(result.report.failures, []);
  assert.deepEqual(result.lefts, [38, 26, 14]);
  const message = "perf-campaign: 2m-3 cut at the end of the 38 min budget, journeys finished: open, comment, type";
  assert.deepEqual(result.report.cut, [{ name: "2m-3", message }]);
  assert.ok(result.logs.includes(message));
  assert.deepEqual(result.report.launches.map((launch) => [launch.exit, launch.cut]), [[0, false], [0, false], [1, true]]);
  const [document] = result.report.documents;
  assert.deepEqual([document!.launches, document!.cutLaunches], [3, 1]);
  assert.deepEqual(result.report.kpis.map((kpi) => kpi.samples), [9, 9, 9, 9, 6, 6], "live and thread were cut");
  assert.ok(result.summary.indexOf(`- ${message}`) < result.summary.indexOf("## KPIs"));
  assert.match(result.summary, /3 launch\(es\), 1 of them cut by the budget;/u);
  assert.match(result.summary, /\| 2m-3 \| 1 \| 840 \| 0 \| 3 \| 3 \| no \| yes \|/u);
});

const LATER = ["clickToOtherEditor", "arrowToSelection"];

/** The launch report with the `type` journey as `addLaterFigures` leaves it without the later figures. */
const withoutLater = (report: Record<string, any>, failed?: string): Record<string, any> => ({
  ...report,
  type: {
    ...Object.fromEntries(Object.entries(report.type).filter(([key]) => !LATER.includes(key))),
    laterSteps: { figures: LATER, ...(failed ? { failed } : {}) },
  },
});

test("the later steps of a journey keep its other figures, saved first, when they fail or are cut", async () => {
  const run = async (steps: () => Promise<object>) => {
    const journey: Record<string, unknown> = { blockOpen: 1 };
    const saved: unknown[] = [];
    const failed = await addLaterFigures(journey, LATER, () => saved.push(structuredClone(journey)), steps);
    return { journey, saved, failed };
  };
  const pending = { blockOpen: 1, laterSteps: { figures: LATER } };
  const done = await run(async () => ({ arrowToSelection: 2 }));
  assert.deepEqual([done.failed, done.journey], [undefined, { blockOpen: 1, arrowToSelection: 2 }]);
  // What a launch cut during the steps leaves on disk.
  assert.deepEqual(done.saved, [pending]);
  const thrown = await run(async () => { throw new Error("no editor"); });
  assert.deepEqual(thrown.saved, [pending]);
  assert.equal(thrown.failed, "Error: no editor");
  assert.deepEqual(thrown.journey, { blockOpen: 1, laterSteps: { figures: LATER, failed: "Error: no editor" } });
});

test("later steps that fail give exit 1 and keep the KPIs; cut by the budget, they are said and fail nothing", async (context) => {
  const failed = await campaign(context, [], {
    alter: (name, report) => (name === "2m-3" ? withoutLater(report, "no editor") : report),
  });
  assert.equal(failed.code, 1);
  assert.deepEqual(failed.report.failures,
    ["2m-3: type: the steps of clickToOtherEditor and arrowToSelection failed: no editor"]);
  assert.deepEqual(failed.report.kpis.map((kpi) => kpi.samples), [9, 9, 9, 9, 9, 9]);
  const cut = await campaign(context, [], {
    ...thirdCut, alter: (name, report) => (name === "2m-3" ? withoutLater(cutAfter(report, "open", "comment", "type")) : report),
  });
  assert.equal(cut.code, 0, cut.logs.join("\n"));
  assert.deepEqual(cut.report.kpis.map((kpi) => kpi.samples), [9, 9, 9, 9, 6, 6]);
  assert.match(cut.summary,
    /journeys finished: open, comment, type \(without clickToOtherEditor and arrowToSelection\)$/mu);
});

test("a run the budget ends exits 1 only when a KPI has no sample", async (context) => {
  const only: Stub = { ...thirdCut, minutes: () => 5, exit: () => 1, logText: (_name, left) => pastDeadline(left) };
  const comment = await campaign(context, ["--budget-minutes", "5"],
    { ...only, alter: (_name, report) => cutAfter(report, "open", "comment") });
  assert.equal(comment.code, 1);
  assert.deepEqual(comment.names, ["2m-1"]);
  assert.deepEqual(comment.report.failures, KPIS.filter((kpi) => kpi.journey !== "comment")
    .map((kpi) => `KPI 2m ${kpi.journey}.${kpi.key}: no sample`));
  const none = await campaign(context, ["--budget-minutes", "5"], { ...only, alter: () => null });
  assert.equal(none.code, 1);
  assert.match(none.report.cut[0]!.message, /journeys finished: none/u);
  assert.deepEqual(none.report.failures, KPIS.map((kpi) => `KPI 2m ${kpi.journey}.${kpi.key}: no sample`));
  // A session or a profile the budget cuts is no failure either.
  const session = await campaign(context, ["--journey", "session", "--budget-minutes", "5"],
    { ...only, alter: (_name, report) => ({ ...report, completedAt: undefined, session: { cycles: [] } }) });
  assert.equal(session.code, 0, session.logs.join("\n"));
  assert.deepEqual(session.report.cut.map((launch) => launch.message),
    ["perf-campaign: session cut at the end of the 5 min budget"]);
  const profile = await campaign(context,
    ["--document", "500k", "--journey", "select", "--launches", "1", "--profile", "--budget-minutes", "5"], {
      figure: () => 900, minutes: (name) => (name === "profile-500k" ? 5 : 0),
      exit: (name) => (name === "profile-500k" ? 1 : 0),
      logText: (name, left) => (name === "profile-500k" ? pastDeadline(left) : ""),
      alter: (name, report) => (name === "profile-500k" ? { ...report, profiles: {} } : report),
    });
  assert.equal(profile.code, 0, profile.logs.join("\n"));
  assert.deepEqual(profile.report.cut.map((launch) => launch.name), ["profile-500k"]);
});

test("a launch that fails for another reason than the budget still gives exit 1", async (context) => {
  const cases: [Stub, RegExp][] = [
    [{ ...thirdCut, logText: () => "LAUNCH HANG: trusted-suite.js: no extension host heartbeat for 90 s\n" },
      /2m-3: the launch failed with exit code 1/u],
    [{ ...thirdCut, logText: () => "" }, /2m-3: the launch failed with exit code 1/u],
    // Its own deadline, not the time the budget left.
    [{ ...thirdCut, logText: () => pastDeadline(45 * 60_000) }, /2m-3: the launch failed with exit code 1/u],
    // A journey that failed before the cut.
    [{ ...thirdCut, alter: (name, report) => (name === "2m-3" ? { ...cutAfter(report, "open"), comment: { failed: "no button" } } : report) },
      /2m-3: comment failed: no button/u],
  ];
  for (const [stub, message] of cases) {
    const result = await campaign(context, [], stub);
    assert.equal(result.code, 1, String(message));
    assert.match(result.report.failures.join("\n"), message);
  }
});

test("a deadline cut by the budget is said to the launcher, which then takes no hang dump", async (context) => {
  const run: LaunchRun = { size: "2m", variant: "mix", journeys: ["open"], output: "x" };
  const inherited = { [BUDGET_DEADLINE_VARIABLE]: "1", STUDIO_REAL_INPUT_SCENARIO: "stress" };
  const free = launchEnvironment(run, inherited, 100 * 60_000);
  assert.deepEqual([free[BUDGET_DEADLINE_VARIABLE], free.STUDIO_REAL_INPUT_SCENARIO], [undefined, undefined]);
  const capped = launchEnvironment(run, {}, 30);
  assert.deepEqual([capped[BUDGET_DEADLINE_VARIABLE], capped.STUDIO_LAUNCH_TIMEOUT_MS], ["1", "30"]);
  // The real watchdog: its log line is what the campaign reads.
  const dumpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "perf-campaign-dumps-"));
  context.after(() => fs.rmSync(dumpRoot, { recursive: true, force: true }));
  const lines: string[] = [];
  await assert.rejects(watchLaunch({
    name: "trusted-suite.js", deadlineMs: 30, pollMs: 5, dumpOnDeadline: false, dumpRoot, listProcesses: async () => [],
    log: (line) => lines.push(line),
  }, new Promise<void>((resolve) => setTimeout(resolve, 5_000).unref())), /LAUNCH TIMEOUT: .*dump: none \(the deadline was the end/u);
  assert.deepEqual(fs.readdirSync(dumpRoot), []);
  const log = lines.join("\n");
  assert.deepEqual([cutByBudget(log, 30), cutByBudget(log, 31), cutByBudget(log, undefined)], [true, false, false]);
});

test("the timeout of a launch is never more than the time left", () => {
  const run: LaunchRun = { size: "2m", variant: "mix", journeys: ["open"], output: "x" };
  const minute = 60_000;
  assert.equal(launchTimeout(run, undefined), String(45 * minute));
  assert.equal(launchTimeout(run, undefined, 100 * minute), String(45 * minute));
  assert.equal(launchTimeout(run, undefined, 31 * minute), String(31 * minute));
  assert.equal(launchTimeout(run, "", 31 * minute), String(31 * minute));
  assert.equal(launchTimeout(run, "5000", minute), "5000");
  assert.equal(launchTimeout(run, "900000", minute), String(minute));
});

test("--budget-minutes sets the budget, of any run, and a bad value is refused", async (context) => {
  assert.equal(parseCampaignArgs([]).budgetMinutes, 38);
  assert.equal(parseCampaignArgs(["--launches", "1"]).budgetMinutes, 38);
  assert.equal(parseCampaignArgs(["--document", "2m"]).budgetMinutes, undefined);
  assert.equal(parseCampaignArgs(["--journey", "open"]).budgetMinutes, undefined);
  for (const value of ["0", "0.5", "soon"]) {
    assert.throws(() => parseCampaignArgs(["--budget-minutes", value]), /--budget-minutes needs a number of at least 1/u, value);
  }
  const command = spawnSync(process.execPath, [path.join(__dirname, "../integration/perfCampaign.js"), "--budget-minutes", "0"],
    { encoding: "utf8", timeout: 60_000 });
  assert.equal(command.status, 2, command.stderr);
  const short = await campaign(context, ["--budget-minutes", "10"], { minutes: () => 4 });
  assert.equal(short.code, 0, short.logs.join("\n"));
  assert.deepEqual(short.names, ["2m-1", "2m-2", "chunks-1"]);
  assert.match(short.summary, /of a 10 min budget/u);
  const named = await campaign(context, ["--document", "500k", "--journey", "comment", "--budget-minutes", "5"], { minutes: () => 4 });
  assert.equal(named.code, 0, "no KPI of this run is left without a sample");
  assert.deepEqual([named.names, named.report.notRun.map((launch) => launch.name)], [["500k-1"], ["500k-2", "500k-3"]]);
});

test("a KPI the budget leaves without any launch gives exit 1", async (context) => {
  const result = await campaign(context, ["--document", "500k,2m", "--journey", "comment", "--budget-minutes", "10"],
    { minutes: () => 11 });
  assert.deepEqual(result.names, ["500k-1"]);
  assert.equal(result.code, 1);
  assert.deepEqual(result.report.failures,
    ["KPI 2m comment.buttonToBox: no sample", "KPI 2m comment.saveToHighlight: no sample"]);
  assert.match(result.summary, /2m-1 not run, 0 min left/u);
});

test("a KPI without a sample gives exit 1, and its row says so", async (context) => {
  const result = await campaign(context, [], {
    alter: (_name, report) => ({ ...report, thread: { ...report.thread, firstAction: series([]) } }),
  });
  assert.equal(result.code, 1);
  assert.match(result.report.failures.join("\n"), /KPI 2m thread\.firstAction: no sample/u);
  assert.match(result.summary, /\| 2m, thread first action [^|]*\| - \| 500 \| - \| - \| - \| 15 % \| 0 \| no \|/u);
});

test("the KPI table gives the median, the limit, the range of the launch medians and the margin", async (context) => {
  const saves: Record<string, number[]> = { "2m-1": [400, 410, 420], "2m-2": [600, 610, 620], "2m-3": [500, 505, 700] };
  const result = await campaign(context, [], {
    alter: (name, report) =>
      (saves[name] ? { ...report, comment: { ...report.comment, saveToHighlight: series(saves[name]) } } : report),
  });
  assert.equal(result.code, 0, "a KPI over its limit never fails the command");
  const save = result.report.kpis.find((kpi) => kpi.key === "saveToHighlight")!;
  assert.deepEqual([save.median, save.limitMs, save.overLimit, save.lowest, save.highest, save.marginPercent, save.samples, save.noisy],
    [505, 500, true, 410, 610, 15, 9, false]);
  for (const text of [
    /\| KPI \| median \(ms\) \| limit \(ms\) \| over the limit \| lowest launch median \| highest launch median \| repeat margin \| samples \| noisy \|/u,
    /\| 2m, Save to highlight \(comment creation\) \| 505 \| 500 \| yes \| 410 \| 610 \| 15 % \| 9 \| no \|/u,
    /\| 2m, block open \(click to editor\) \| 10 \| 100 \| no \| 10 \| 10 \| 15 % \| 9 \| no \|/u,
    /noise \(margins set by the campaigns of 2026-12-22 23:25 UTC and 2026-12-22 23:55 UTC at 1a162bdc\)\./u,
  ]) assert.match(result.summary, text);
});

test("a launch that begins at 25 % of load or more marks itself and the KPIs it gives samples to noisy", async (context) => {
  const result = await campaign(context, [], { load: (launched) => (launched === 1 ? 25 : 24) });
  assert.deepEqual(result.report.launches.map((launch) => launch.noisy), [false, true, false, false, false, false]);
  assert.ok(result.report.kpis.every((kpi) => kpi.noisy));
  assert.match(result.summary, /\| 2m-2 \| 0 \| 0 \| 0 \| 25 \| 24 \| yes \|/u);
  assert.match(result.logs[0]!, /load 24 %, the machine is quiet/u);
  assert.deepEqual(result.waits, [2, 2, 2, 2, 2, 2]);
  const busy = await campaign(context, ["--max-wait-minutes", "0"], { load: () => 60 });
  assert.match(busy.logs[0]!, /load 60 %, the machine is not quiet/u);
  assert.deepEqual(busy.waits, [0, 0, 0, 0, 0, 0]);
  const quiet = await campaign(context, []);
  assert.ok(quiet.report.kpis.every((kpi) => !kpi.noisy) && quiet.report.launches.every((launch) => !launch.noisy));
  // A noisy launch that gave a KPI no sample does not mark it.
  const comment = KPIS.filter((kpi) => kpi.journey === "comment");
  const reports = { "2m": [{ name: "a", report: { comment: { saveToHighlight: series([5]) } } },
    { name: "b", report: { comment: { buttonToBox: series([7]) } } }] };
  assert.deepEqual(kpiResults(comment, reports, new Set(["b"])).map((kpi) => [kpi.key, kpi.noisy]),
    [["buttonToBox", true], ["saveToHighlight", false]]);
});

test("every KPI names a document and a figure of the campaign, and has a margin", () => {
  assert.equal(KPIS.length, 6);
  for (const kpi of KPIS) {
    const name = `${kpi.document} ${kpi.journey}.${kpi.key}`;
    assert.ok(kpi.document in PERF_COMPLEX_DOCUMENTS, name);
    const metric = METRICS.find((item) => item.journey === kpi.journey && item.key === kpi.key);
    assert.deepEqual([metric?.label, metric?.limitMs], [kpi.label, kpi.limitMs], name);
    assert.ok(kpi.marginPercent > 0, name);
    assert.match(kpi.setBy.commit, /^[0-9a-f]{8}$/u, name);
    assert.ok(kpi.setBy.dates.length >= 2, name);
  }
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

test("references is measured when it is named", async (context) => {
  const named = await campaign(context, ["--document", "references", "--journey", "open,type,live", "--launches", "1"]);
  assert.deepEqual(named.names, ["references-1"]);
  assert.deepEqual([named.launches[0]!.run.size, named.launches[0]!.run.variant], ["500k", "references"]);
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
