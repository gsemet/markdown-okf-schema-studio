// The Performance page of the site (test/site/perfPage.ts), on the `kpi.json` that the shipped
// campaign of the `perf` job writes from the shipped PERF_KPIS.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";

import { run } from "../integration/perfKpiCampaign";
import { PERF_KPIS, type PerfKpi } from "../shared/perfKpi";
import { writeLastPages } from "./buildSite";
import { perfPageBody, readKpiReport } from "./perfPage";
import type { Manifest } from "./requirementsSite/manifest";

interface WrittenKpi {
  id: string;
  title: string;
  requirement: string;
  medianMs: number | string;
  maximumMs: number | null;
  ratio: number | null;
  met: boolean;
}

interface Written {
  schema: number;
  runId: string;
  machine: { os: string; cpus: number };
  kpis: WrittenKpi[];
}

/** A full commit id whose first 7 characters differ from the rest, so the page's cut shows. */
const COMMIT = "aaaaaaabbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const REQUIREMENT = PERF_KPIS[0].requirement.split("#")[0];
/** Half of every maximum, so each KPI is met with a ratio of 0.50. */
const HALF = (kpi: PerfKpi): number => kpi.maximumMs! / 2;

/** A reports folder; the campaign writes `perf/kpi.json` in it from three launches of three samples. */
function withReports(
  options: { sample?: (kpi: PerfKpi) => number; runId?: string; kpis?: readonly PerfKpi[] },
  check: (reportsRoot: string) => void,
): void {
  const reportsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "perf-page-"));
  try {
    const perfRoot = path.join(reportsRoot, "perf");
    fs.mkdirSync(path.join(perfRoot, "runs"), { recursive: true });
    const sample = options.sample ?? HALF;
    const interactions = Object.fromEntries(PERF_KPIS.map((kpi) => [kpi.series, { samples: [sample(kpi), sample(kpi), sample(kpi)] }]));
    for (const launch of [1, 2, 3]) fs.writeFileSync(path.join(perfRoot, "runs", `run-${launch}.json`), JSON.stringify({ interactions }));
    assert.equal(run([], {
      perfRoot, log: () => {}, commit: () => COMMIT, runId: options.runId ?? "4242",
      startedAt: "2026-12-06T10:11:12.000Z", kpis: options.kpis ?? PERF_KPIS,
    }), 0);
    check(reportsRoot);
  } finally {
    fs.rmSync(reportsRoot, { recursive: true, force: true });
  }
}

/** The part of a requirements manifest that names the requirement of the KPIs: with a page when active, with `path: null` when retired. */
function manifestHolding(active: boolean): Pick<Manifest, "requirements"> {
  return { requirements: { [REQUIREMENT]: { scope: "review", path: active ? `review/${REQUIREMENT}` : null, active, file: `${REQUIREMENT}.md` } } };
}

/** The cells of each body row, tags kept. */
function rows(body: string): string[][] {
  const tbody = /<tbody>([\s\S]*)<\/tbody>/u.exec(body)?.[1] ?? "";
  return [...tbody.matchAll(/<tr>(.*?)<\/tr>/gu)].map((row) => [...row[1].matchAll(/<td[^>]*>.*?<\/td>/gu)].map((cell) => cell[0]));
}

const textOf = (cell: string): string => cell.replace(/<[^>]+>/gu, "");

test("the page shows the run and one row per KPI in PERF_KPIS order", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S1
  withReports({ kpis: [...PERF_KPIS].reverse() }, (reportsRoot) => {
    const report = readKpiReport(reportsRoot) as Written;
    assert.deepEqual(report.kpis.map((kpi) => kpi.id), PERF_KPIS.map((kpi) => kpi.id).reverse(), "the file is in another order");
    const body = perfPageBody(report, manifestHolding(true));
    assert.ok(body.includes("<h1>Performance</h1>"));
    assert.ok(body.includes('commit <code>aaaaaaa</code>, run <a href="https://github.com/gsemet/markdown-okf-schema-studio/actions/runs/4242">4242</a>, '
      + `2026-12-06, ${report.machine.os}, ${report.machine.cpus} CPUs`), body);
    assert.ok(body.includes("Median time of 3 window launches; a ratio of 1 or less meets the maximum."));
    assert.ok(body.includes('<table class="perf-table">'));
    assert.deepEqual([...body.matchAll(/<th>(.*?)<\/th>/gu)].map((head) => head[1]), ["KPI", "Median (ms)", "Maximum (ms)", "Ratio", "Met"]);
    assert.deepEqual(rows(body).map((row) => row.map(textOf)),
      PERF_KPIS.map((kpi) => [kpi.title, String(HALF(kpi)), String(kpi.maximumMs), "0.50", "met"]));
    for (const row of rows(body)) assert.ok(row[0].includes(`<a href="requirements/review/${REQUIREMENT}/">`), row[0]);
    assert.ok(!body.includes("data-met"));
  });
});

test("a local run has no run link, and a title links only to a requirement that has a page", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S1
  withReports({ runId: "local" }, (reportsRoot) => {
    const report = readKpiReport(reportsRoot);
    // No manifest, a manifest without the requirement, and a retired requirement (`path: null`) give no link.
    for (const held of [undefined, { requirements: {} }, manifestHolding(false)]) {
      const body = perfPageBody(report, held);
      assert.ok(body.includes(", run local, "), body);
      assert.ok(!body.includes("<a "), "no link at all");
      assert.deepEqual(rows(body).map((row) => textOf(row[0])), PERF_KPIS.map((kpi) => kpi.title));
    }
  });
});

test("reports without a performance run say so", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S2
  const reportsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "perf-page-"));
  try {
    assert.equal(readKpiReport(reportsRoot), undefined);
    assert.equal(perfPageBody(undefined, manifestHolding(true)), '<h1>Performance</h1>\n<p class="status">No performance run in these reports.</p>');
  } finally {
    fs.rmSync(reportsRoot, { recursive: true, force: true });
  }
});

test("the build writes performance.html, and the manifest says whether the reports hold a run", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S2
  withReports({}, (reportsRoot) => {
    // A site folder inside the reports folder, which is also a repository without videos or requirements.
    const site = path.join(reportsRoot, "site");
    const build = (): { page: string; performance: unknown } => {
      fs.rmSync(site, { recursive: true, force: true });
      fs.mkdirSync(site);
      writeLastPages(reportsRoot, site, reportsRoot, ["index.html"], { name: "gallery", html: "<p>gallery</p>" });
      const manifest = JSON.parse(fs.readFileSync(path.join(site, "site-manifest.json"), "utf8")) as { performance: unknown };
      return { page: fs.readFileSync(path.join(site, "performance.html"), "utf8"), performance: manifest.performance };
    };
    const withRun = build();
    assert.equal(withRun.performance, true);
    assert.ok(withRun.page.includes('<table class="perf-table">'), "the page shows the run");
    fs.rmSync(path.join(reportsRoot, "perf", "kpi.json"));
    const without = build();
    assert.equal(without.performance, false);
    assert.ok(without.page.includes("No performance run in these reports."));
  });
});

test("a KPI over its maximum reads so and is marked", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S3
  const slow = PERF_KPIS[PERF_KPIS.length - 1];
  withReports({ sample: (kpi) => (kpi.id === slow.id ? kpi.maximumMs! * 2 : HALF(kpi)) }, (reportsRoot) => {
    const body = perfPageBody(readKpiReport(reportsRoot), undefined);
    const results = rows(body).map((row) => [textOf(row[0]), textOf(row[3]), row[4]]);
    assert.deepEqual(results, PERF_KPIS.map((kpi) => (kpi.id === slow.id
      ? [kpi.title, "2.00", '<td data-met="false">over its maximum</td>']
      : [kpi.title, "0.50", "<td>met</td>"])));
  });
});

test("a report the page cannot read fails, naming the file and the reason", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S4
  withReports({}, (reportsRoot) => {
    const written = readKpiReport(reportsRoot) as Written;
    const [first, ...others] = written.kpis;
    const refused: [unknown, RegExp][] = [
      [{ ...written, schema: 2 }, /^perf\/kpi\.json: schema is 2, not 1$/u],
      [{ ...written, kpis: [{ ...first, id: "comment-delete" }, ...others] }, /^perf\/kpi\.json: unknown KPI comment-delete$/u],
      [{ ...written, kpis: others }, new RegExp(`^perf/kpi\\.json: KPI ${first.id} is missing$`, "u")],
      [{ ...written, kpis: [first, ...others, { ...first, met: false }] }, new RegExp(`^perf/kpi\\.json: KPI ${first.id} is listed twice$`, "u")],
      [{ ...written, kpis: [{ ...first, medianMs: "20" }, ...others] }, /^perf\/kpi\.json: KPI [a-z-]+: medianMs is not a number$/u],
      [{ ...written, kpis: [{ ...first, maximumMs: null }, ...others] }, /^perf\/kpi\.json: KPI [a-z-]+: maximumMs is not a number$/u],
      [{ ...written, kpis: [{ ...first, ratio: null }, ...others] }, /^perf\/kpi\.json: KPI [a-z-]+: ratio is not a number$/u],
      [{ ...written, kpis: [{ ...first, met: "yes" }, ...others] }, /^perf\/kpi\.json: KPI [a-z-]+: met is not a boolean$/u],
      [{ ...written, commit: undefined }, /^perf\/kpi\.json: the report: commit is not a text$/u],
      [null, /^perf\/kpi\.json: the report is not an object$/u],
    ];
    for (const [report, reason] of refused) {
      assert.throws(() => perfPageBody(report, undefined), (error: Error) => reason.test(error.message), String(reason));
    }
    fs.writeFileSync(path.join(reportsRoot, "perf", "kpi.json"), "{ not JSON");
    assert.throws(() => readKpiReport(reportsRoot), /perf\/kpi\.json: .*JSON/u);
  });
});

test("the texts of the report are escaped", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-025#S1
  withReports({}, (reportsRoot) => {
    const written = readKpiReport(reportsRoot) as Written;
    const [first, ...others] = written.kpis;
    const body = perfPageBody({
      ...written, runId: "<run>", machine: { ...written.machine, os: "<os>" }, kpis: [{ ...first, title: "<b>fast</b>" }, ...others],
    }, undefined);
    assert.ok(body.includes("&lt;b&gt;fast&lt;/b&gt;") && !body.includes("<b>"), body);
    assert.ok(body.includes(">&lt;run&gt;</a>") && body.includes("actions/runs/%3Crun%3E") && body.includes("&lt;os&gt;"), body);
  });
});
