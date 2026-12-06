/**
 * The campaign of the `perf` CI job (`just ci-perf`): it scores the three window launches of the
 * perf-547 scenario against the maximums of test/shared/perfKpi.ts.
 *
 * - `node out/test/integration/perfKpiCampaign.js [--enforce]` reads
 *   `out/reports/perf/runs/run-<k>.json` (k = 1, 2, 3), pools the samples of each KPI over the three
 *   launches (never the reports' own medians), writes `out/reports/perf/kpi.json` and `kpi.md`
 *   (the files the site reads), prints one line per KPI and gives a verdict. With `--enforce` (CI) a
 *   KPI over its maximum, or with none, exits 1; without it (compare, on any machine) the exit is 0
 *   whatever the ratios.
 * - `... calibrate <kpi.json> <kpi.json> <kpi.json> [...]` reads the samples of at least three
 *   calibration runs and prints the proposed maximums. It writes nothing.
 *
 * A missing run report or a KPI with no sample exits 1 in both modes.
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { REPORTS_ROOT } from "../reportPaths";
import { calibrateKpi, PERF_KPIS, scoreKpi, type KpiScore, type PerfKpi } from "../shared/perfKpi";

const LAUNCHES = [1, 2, 3] as const;

export interface CampaignIo {
  /** `out/reports/perf` (the runs are under `runs/`). */
  readonly perfRoot: string;
  readonly log: (line: string) => void;
  readonly commit: () => string;
  readonly runId: string;
  readonly startedAt: string;
  readonly kpis: readonly PerfKpi[];
}

export function defaultIo(): CampaignIo {
  const extensionRoot = path.resolve(__dirname, "../../..");
  return {
    perfRoot: path.join(REPORTS_ROOT, "perf"),
    log: (line) => console.log(line),
    commit: () => execFileSync("git", ["rev-parse", "HEAD"], { cwd: extensionRoot, encoding: "utf8" }).trim(),
    runId: process.env.STUDIO_E2E_RUN_ID ?? "local",
    startedAt: process.env.STUDIO_E2E_STARTED_AT ?? new Date().toISOString(),
    kpis: PERF_KPIS,
  };
}

function seriesSamples(report: unknown, kpi: PerfKpi, file: string): number[] {
  const series = (report as { interactions?: Record<string, { samples?: unknown }> }).interactions?.[kpi.series];
  const samples = series?.samples;
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new Error(`perf KPI ${kpi.id}: no sample of ${kpi.series} in ${file}`);
  }
  if (!samples.every((sample) => typeof sample === "number" && Number.isFinite(sample))) {
    throw new Error(`perf KPI ${kpi.id}: a sample of ${kpi.series} in ${file} is not a number`);
  }
  return samples as number[];
}

/** The pooled samples of each KPI over the three launches. */
function pooledSamples(io: CampaignIo): Map<string, number[]> {
  const pooled = new Map(io.kpis.map((kpi) => [kpi.id, [] as number[]]));
  for (const launch of LAUNCHES) {
    const file = path.join(io.perfRoot, "runs", `run-${launch}.json`);
    if (!fs.existsSync(file)) throw new Error(`perf launch ${launch}: the run report ${file} is missing`);
    const report: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const kpi of io.kpis) pooled.get(kpi.id)!.push(...seriesSamples(report, kpi, file));
  }
  return pooled;
}

function markdownTable(scores: readonly KpiScore[]): string {
  const rows = scores.map((score) => `| ${score.id} | ${score.title} | ${score.medianMs} | `
    + `${score.maximumMs ?? "none yet"} | ${score.ratio ?? "-"} | ${score.met ? "met" : "OVER"} | ${score.samples.length} |`);
  return ["| KPI | Path | Median (ms) | Maximum (ms) | Ratio | Result | Samples |",
    "| --- | --- | ---: | ---: | ---: | --- | ---: |", ...rows].join("\n");
}

function writeScores(io: CampaignIo, scores: readonly KpiScore[]): void {
  fs.mkdirSync(io.perfRoot, { recursive: true });
  const cpus = os.cpus();
  const kpiFile = {
    schema: 1,
    commit: io.commit(),
    runId: io.runId,
    startedAt: io.startedAt,
    machine: { os: process.platform, cpuModel: cpus[0]?.model ?? "unknown", cpus: cpus.length },
    launches: LAUNCHES.length,
    kpis: scores,
  };
  fs.writeFileSync(path.join(io.perfRoot, "kpi.json"), `${JSON.stringify(kpiFile, null, 2)}\n`, "utf8");
  fs.writeFileSync(path.join(io.perfRoot, "kpi.md"),
    `# Performance KPIs\n\nCommit ${kpiFile.commit}, run ${io.runId}, ${kpiFile.machine.cpuModel}, ${LAUNCHES.length} launches.\n\n`
    + `${markdownTable(scores)}\n`, "utf8");
}

// The comparison of each KPI with its maximum, `comment-selection` and `comment-create`:
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-231#S2
function describe(score: KpiScore, enforce: boolean): string {
  const count = `[${score.samples.length} samples]`;
  if (score.maximumMs === null) return `${score.id}: median ${score.medianMs} ms, no maximum yet ${count}`;
  const result = score.met ? "met" : enforce ? "OVER" : "OVER (CI maximum)";
  return `${score.id}: median ${score.medianMs} ms, maximum ${score.maximumMs} ms, ratio ${score.ratio} (${result}) ${count}`;
}

function failure(score: KpiScore): string {
  return score.maximumMs === null ? `${score.id} has no maximum` : `${score.id} ${score.medianMs} ms > ${score.maximumMs} ms`;
}

function score(io: CampaignIo, enforce: boolean): number {
  const pooled = pooledSamples(io);
  const scores = io.kpis.map((kpi) => scoreKpi(kpi, pooled.get(kpi.id)!));
  writeScores(io, scores); // before any verdict
  for (const entry of scores) io.log(describe(entry, enforce));
  if (!enforce) {
    io.log("perf KPI: compared on this machine, the maximums hold for the CI runner");
    return 0;
  }
  const failed = scores.filter((entry) => !entry.met);
  if (failed.length > 0) {
    io.log(`perf KPI: FAILED, ${failed.map(failure).join(", ")}`);
    return 1;
  }
  io.log(`perf KPI: all ${scores.length} KPIs within their maximums`);
  return 0;
}

interface KpiFileKpi {
  readonly id: string;
  readonly samples: readonly number[];
}

function calibrate(io: CampaignIo, files: readonly string[]): number {
  const runs = files.map((file) => {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { kpis?: KpiFileKpi[]; machine?: { cpuModel?: string }; runId?: string };
    io.log(`${file}: run ${parsed.runId ?? "?"}, ${parsed.machine?.cpuModel ?? "unknown CPU"}`);
    return parsed.kpis ?? [];
  });
  for (const kpi of io.kpis) {
    const samples = runs.map((kpis, index) => {
      const entry = kpis.find((candidate) => candidate.id === kpi.id);
      if (entry === undefined) throw new Error(`perf KPI ${kpi.id}: not in ${files[index]}`);
      return entry.samples;
    });
    const result = calibrateKpi(kpi, samples);
    io.log(`${kpi.id}: run medians ${result.runMedians.join(", ")} ms, pooled median ${result.pooledMedian} ms, `
      + `proposed maximum ${result.proposedMaximumMs} ms, margin ${result.margin}, headroom ${result.headroom}`);
  }
  return 0;
}

/** Runs the campaign for `args` (`process.argv.slice(2)`); returns the exit code. */
export function run(args: readonly string[], io: CampaignIo = defaultIo()): number {
  try {
    if (args[0] === "calibrate") return calibrate(io, args.slice(1));
    const unknown = args.filter((argument) => argument !== "--enforce");
    if (unknown.length > 0) throw new Error(`unknown argument ${JSON.stringify(unknown[0])}; use --enforce or calibrate <kpi.json>...`);
    return score(io, args.includes("--enforce"));
  } catch (error) {
    io.log(`perf KPI: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

if (require.main === module) {
  process.exitCode = run(process.argv.slice(2));
}
