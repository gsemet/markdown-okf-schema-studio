/**
 * Performance KPIs of the real-window `perf` job (`just ci-perf`): what each one measures, its
 * maximum, and the pure functions that score and calibrate it. No file or process I/O (only
 * `node:assert` checks): the campaign script (test/integration/perfKpiCampaign.ts) reads the run
 * reports and calls these.
 *
 * A KPI score is the median time in ms of the pooled samples of one path over the three window
 * launches, and its ratio to the maximum (1 or less means met). The maximums are set by
 * SwRS-MDOKFSTUDIO-REVIEW-231 and written here from calibration runs of the `perf` job
 * (CONTRIBUTING.md, "Performance KPIs").
 */
import * as assert from "node:assert/strict";

import { median } from "../probe/perf547Measure";

export interface PerfKpi {
  readonly id: string;
  readonly title: string;
  /** The key of the series under `interactions` in the report of the perf-547 scenario. */
  readonly series: "selectionRelease" | "commentCreate";
  /** The scenario of the SwRS that sets the maximum. */
  readonly requirement: string;
  /**
   * The maximum median time in ms on the CI runner. `null` only before a maximum is calibrated,
   * where the campaign fails a KPI with no maximum.
   */
  readonly maximumMs: number | null;
}

const REQUIREMENT = "SwRS-MDOKFSTUDIO-REVIEW-231";

/**
 * The KPIs, in the order of the reports. The maximums come from three runs of the `perf` job with
 * the commit of CR-518, on three different runners (CPU models: AMD EPYC 9V74 80-Core, run
 * 47680158592; AMD EPYC 7763 64-Core, run 47680166332; AMD EPYC 9V45 96-Core, run 47680174332).
 * Each maximum is twice the pooled median of the three runs, rounded up to 10 ms; margin is the
 * maximum over the pooled median, headroom the maximum over the slowest run median.
 *
 * - comment-selection: run medians 17.9, 17.25 and 17.75 ms; pooled median 17.65 ms; maximum 40 ms;
 *   margin 2.27; headroom 2.23.
 * - comment-create: run medians 549.6, 868.7 and 448.1 ms; pooled median 584.5 ms; maximum 1170 ms;
 *   margin 2; headroom 1.35 (the slowest run is the 7763 runner, 868.7 ms).
 */
export const PERF_KPIS: readonly PerfKpi[] = [
  {
    id: "comment-selection",
    title: "Text selection on the issue 547 document",
    series: "selectionRelease",
    requirement: `${REQUIREMENT}#S1`,
    maximumMs: 40,
  },
  {
    id: "comment-create",
    title: "Comment creation on the issue 547 document",
    series: "commentCreate",
    requirement: `${REQUIREMENT}#S2`,
    maximumMs: 1170,
  },
];

export interface KpiScore {
  readonly id: string;
  readonly title: string;
  readonly requirement: string;
  readonly samples: readonly number[];
  readonly medianMs: number;
  readonly maximumMs: number | null;
  /** `medianMs / maximumMs` to two decimals; `null` with no maximum. */
  readonly ratio: number | null;
  /** True when `medianMs <= maximumMs`; false with no maximum. */
  readonly met: boolean;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Scores the pooled samples of one KPI. No sample is an error that names the KPI. */
export function scoreKpi(kpi: PerfKpi, samples: readonly number[]): KpiScore {
  if (samples.length === 0) throw new Error(`perf KPI ${kpi.id}: no sample, nothing to score`);
  const medianMs = median(samples);
  const { maximumMs } = kpi;
  return {
    id: kpi.id,
    title: kpi.title,
    requirement: kpi.requirement,
    samples: [...samples],
    medianMs,
    maximumMs,
    ratio: maximumMs === null ? null : round2(medianMs / maximumMs),
    met: maximumMs !== null && medianMs <= maximumMs,
  };
}

export interface Calibration {
  readonly id: string;
  /** The median of the pooled samples of each calibration run. */
  readonly runMedians: readonly number[];
  readonly pooledMedian: number;
  /** Twice the pooled median, rounded up to the next 10 ms. */
  readonly proposedMaximumMs: number;
  /** Proposed maximum / pooled median. */
  readonly margin: number;
  /** Proposed maximum / the largest run median. */
  readonly headroom: number;
}

/** `runs` holds the pooled samples of each calibration run (at least three). */
export function calibrateKpi(kpi: Pick<PerfKpi, "id">, runs: readonly (readonly number[])[]): Calibration {
  if (runs.length < 3) throw new Error(`perf KPI ${kpi.id}: three calibration runs are needed, got ${runs.length}`);
  for (const [index, samples] of runs.entries()) {
    assert.ok(samples.length > 0, `perf KPI ${kpi.id}: calibration run ${index + 1} has no sample`);
  }
  const runMedians = runs.map((samples) => median(samples));
  const pooledMedian = median(runs.flat());
  const proposedMaximumMs = Math.ceil((2 * pooledMedian) / 10) * 10;
  return {
    id: kpi.id,
    runMedians,
    pooledMedian,
    proposedMaximumMs,
    margin: round2(proposedMaximumMs / pooledMedian),
    headroom: round2(proposedMaximumMs / Math.max(...runMedians)),
  };
}
