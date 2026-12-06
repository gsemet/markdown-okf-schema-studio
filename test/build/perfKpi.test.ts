// The performance KPIs of the `perf` job: scores, calibration, and the campaign script on prepared
// run reports (test/shared/perfKpi.ts, test/integration/perfKpiCampaign.ts).
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { run, type CampaignIo } from "../integration/perfKpiCampaign";
import { calibrateKpi, PERF_KPIS, scoreKpi, type PerfKpi } from "../shared/perfKpi";

const kpi = (maximumMs: number | null): PerfKpi =>
  ({ id: "comment-selection", title: "Selection", series: "selectionRelease", requirement: "SwRS-X#S1", maximumMs });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
test("a median at the maximum is met with a ratio of 1, one millisecond over is not", () => {
  const met = scoreKpi(kpi(100), [90, 100, 110]);
  assert.deepEqual({ medianMs: met.medianMs, maximumMs: met.maximumMs, ratio: met.ratio, met: met.met }, { medianMs: 100, maximumMs: 100, ratio: 1, met: true });
  assert.deepEqual(met.samples, [90, 100, 110]);
  const over = scoreKpi(kpi(100), [101, 101, 101]);
  assert.deepEqual({ ratio: over.ratio, met: over.met }, { ratio: 1.01, met: false });
  assert.equal(scoreKpi(kpi(100), [10, 20]).ratio, 0.15, "the median of two is their mean; the ratio has two decimals");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S2
test("a KPI with no maximum has no ratio and is not met; no sample is an error naming the KPI", () => {
  const score = scoreKpi(kpi(null), [5, 6, 7]);
  assert.deepEqual({ medianMs: score.medianMs, maximumMs: score.maximumMs, ratio: score.ratio, met: score.met }, { medianMs: 6, maximumMs: null, ratio: null, met: false });
  assert.throws(() => scoreKpi(kpi(100), []), /comment-selection: no sample/u);
});

test("calibration gives the run medians, the pooled median, the maximum rounded up to 10 ms, the margin and the headroom", () => {
  const result = calibrateKpi(kpi(null), [[10, 20, 30], [40, 50, 60], [20, 30, 40]]);
  assert.deepEqual(result.runMedians, [20, 50, 30]);
  assert.equal(result.pooledMedian, 30);
  assert.equal(result.proposedMaximumMs, 60);
  assert.equal(result.margin, 2);
  assert.equal(result.headroom, 1.2);
  const odd = calibrateKpi(kpi(null), [[12.4], [12.4], [12.4]]);
  assert.equal(odd.proposedMaximumMs, 30, "24.8 rounds up to the next 10 ms");
  assert.equal(odd.margin, 2.42);
  assert.throws(() => calibrateKpi(kpi(null), [[1], [2]]), /three calibration runs are needed, got 2/u);
});

// Until the maximums are written (the calibration commits) this test is red by design.
test("the shipped KPIs are in order and their maximums are the numbers of the requirement", () => {
  assert.deepEqual(PERF_KPIS.map((entry) => entry.id), ["comment-selection", "comment-create"]);
  assert.deepEqual(PERF_KPIS.map((entry) => entry.series), ["selectionRelease", "commentCreate"]);
  const swrs = fs.readFileSync(path.join(process.cwd(), "requirements/tiers/swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-231.md"), "utf8");
  const stated = ["S1", "S2"].map((scenario) => {
    const section = swrs.split(`### Scenario ${scenario} `)[1]!.split("\n### ")[0]!;
    return /at most (\d+) ms/u.exec(section)?.[1];
  });
  assert.ok(stated.every((value) => value !== undefined), `S1 and S2 state a number of ms: ${stated.join(", ")}`);
  assert.deepEqual(PERF_KPIS.map((entry) => entry.maximumMs), stated.map(Number));
  assert.deepEqual(PERF_KPIS.map((entry) => entry.requirement), ["SwRS-MDOKFSTUDIO-REVIEW-231#S1", "SwRS-MDOKFSTUDIO-REVIEW-231#S2"]);
});

const KPIS: readonly PerfKpi[] = [
  { id: "comment-selection", title: "Selection", series: "selectionRelease", requirement: "SwRS-X#S1", maximumMs: 100 },
  { id: "comment-create", title: "Creation", series: "commentCreate", requirement: "SwRS-X#S2", maximumMs: 200 },
];

function campaign(runs: ({ selection: number[]; create: number[] } | null)[], kpis: readonly PerfKpi[] = KPIS) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "perf-kpi-"));
  fs.mkdirSync(path.join(root, "runs"));
  runs.forEach((report, index) => {
    if (report === null) return;
    fs.writeFileSync(path.join(root, "runs", `run-${index + 1}.json`), JSON.stringify({
      scenario: "perf-547", interactions: { selectionRelease: { samples: report.selection, median: -1 }, commentCreate: { samples: report.create, median: -1 } },
    }));
  });
  const lines: string[] = [];
  const io: CampaignIo = { perfRoot: root, log: (line) => lines.push(line), commit: () => "c".repeat(40), runId: "77", startedAt: "2026-12-06T10:00:00.000Z", kpis };
  return { root, lines, io, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

const LF = String.fromCharCode(10);
const HEALTHY ={ selection: [50, 60, 70], create: [100, 110, 120] };

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S2
test("the campaign pools the samples of the three launches and passes when every median holds", () => {
  const { root, lines, io, cleanup } = campaign([HEALTHY, { selection: [20, 30, 40], create: [90, 95, 99] }, { selection: [55, 65, 75], create: [105, 115, 125] }]);
  try {
    assert.equal(run(["--enforce"], io), 0);
    // Pooled medians (never the reports' own, here -1): 9 samples each.
    assert.deepEqual(lines, [
      "comment-selection: median 55 ms, maximum 100 ms, ratio 0.55 (met) [9 samples]",
      "comment-create: median 105 ms, maximum 200 ms, ratio 0.53 (met) [9 samples]",
      "perf KPI: all 2 KPIs within their maximums",
    ]);
    const scores = JSON.parse(fs.readFileSync(path.join(root, "kpi.json"), "utf8"));
    assert.deepEqual([scores.schema, scores.commit, scores.runId, scores.startedAt, scores.launches], [1, "c".repeat(40), "77", "2026-12-06T10:00:00.000Z", 3]);
    assert.deepEqual(Object.keys(scores.machine), ["os", "cpuModel", "cpus"]);
    assert.deepEqual(scores.kpis.map((entry: { id: string; samples: number[] }) => [entry.id, entry.samples.length]), [["comment-selection", 9], ["comment-create", 9]]);
    const markdown = fs.readFileSync(path.join(root, "kpi.md"), "utf8");
    assert.match(markdown, /\| comment-selection \| Selection \| 55 \| 100 \| 0\.55 \| met \| 9 \|/u);
  } finally {
    cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S2
test("--enforce fails on each KPI over its maximum and names it, after writing kpi.json and kpi.md", () => {
  const slow = { selection: [150, 150, 150], create: [250, 250, 250] };
  const { root, lines, io, cleanup } = campaign([slow, slow, slow]);
  try {
    assert.equal(run(["--enforce"], io), 1);
    assert.deepEqual(lines, [
      "comment-selection: median 150 ms, maximum 100 ms, ratio 1.5 (OVER) [9 samples]",
      "comment-create: median 250 ms, maximum 200 ms, ratio 1.25 (OVER) [9 samples]",
      "perf KPI: FAILED, comment-selection 150 ms > 100 ms, comment-create 250 ms > 200 ms",
    ]);
    assert.ok(fs.existsSync(path.join(root, "kpi.json")) && fs.existsSync(path.join(root, "kpi.md")));
  } finally {
    cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
test("--enforce fails a KPI with no maximum; compare mode exits 0 and says the maximum is the CI runner's", () => {
  const none = KPIS.map((entry) => ({ ...entry, maximumMs: null }));
  const first = campaign([HEALTHY, HEALTHY, HEALTHY], none);
  try {
    assert.equal(run(["--enforce"], first.io), 1);
    assert.equal(first.lines.at(-1), "perf KPI: FAILED, comment-selection has no maximum, comment-create has no maximum");
    assert.match(first.lines[0]!, /no maximum yet \[9 samples\]/u);
  } finally {
    first.cleanup();
  }
  const slow = { selection: [150, 150, 150], create: [250, 250, 250] };
  const second = campaign([slow, slow, slow]);
  try {
    assert.equal(run([], second.io), 0);
    assert.match(second.lines[0]!, /\(OVER \(CI maximum\)\)/u);
    assert.equal(second.lines.at(-1), "perf KPI: compared on this machine, the maximums hold for the CI runner");
  } finally {
    second.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S2
test("a missing run report fails both modes, and an unknown argument is refused", () => {
  for (const args of [["--enforce"], []]) {
    const { lines, io, cleanup } = campaign([HEALTHY, HEALTHY, null]);
    try {
      assert.equal(run(args, io), 1);
      assert.match(lines.join(LF), /perf launch 3: the run report .*run-3\.json is missing/u);
    } finally {
      cleanup();
    }
  }
  const { lines, io, cleanup } = campaign([HEALTHY, HEALTHY, HEALTHY]);
  try {
    assert.equal(run(["--bogus"], io), 1);
    assert.match(lines[0]!, /unknown argument "--bogus"/u);
  } finally {
    cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
test("calibrate prints the proposed maximums of three kpi.json files and writes nothing", () => {
  const files = [[HEALTHY], [HEALTHY], [HEALTHY]].map(([report]) => {
    const { root, io, cleanup } = campaign([report!, report!, report!]);
    run([], io);
    return { root, file: path.join(root, "kpi.json"), cleanup };
  });
  const { root, lines, io, cleanup } = campaign([]);
  try {
    assert.equal(run(["calibrate", ...files.map((entry) => entry.file)], io), 0);
    assert.match(lines.join(LF), /comment-selection: run medians 60, 60, 60 ms, pooled median 60 ms, proposed maximum 120 ms, margin 2, headroom 2/u);
    assert.match(lines.join(LF), /comment-create: run medians 110, 110, 110 ms, pooled median 110 ms, proposed maximum 220 ms/u);
    assert.deepEqual(fs.readdirSync(root), ["runs"]);
    assert.equal(run(["calibrate", files[0]!.file], io), 1, "fewer than three runs");
  } finally {
    cleanup();
    for (const entry of files) entry.cleanup();
  }
});
