/**
 * The Performance page of the site (`performance.html`): the KPI scores of the latest heavy run, from
 * the `perf/kpi.json` of the merged reports, as the campaign of the `perf` job writes it
 * (test/integration/perfKpiCampaign.ts). `buildSite.ts` owns the document and the table styles.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { PERF_KPIS, type KpiScore } from "../shared/perfKpi";
import { requirementPagePath, type Manifest } from "./requirementsSite/manifest";
import { REQUIREMENTS_DIR } from "./requirementsSite/frame";
import { REPOSITORY_URL, relativeFolderLink } from "./siteLinks";
import { escapeHtml } from "./socialCard";

export const PERFORMANCE_PAGE = "performance.html";

const REPORT = "perf/kpi.json";

/** One row of the page: a score of the report whose numbers are all there. */
type Row = Pick<KpiScore, "id" | "title" | "requirement" | "medianMs" | "met"> & { maximumMs: number; ratio: number };

interface Report {
  commit: string;
  runId: string;
  startedAt: string;
  os: string;
  cpus: number;
  launches: number;
  /** In `PERF_KPIS` order. */
  rows: Row[];
}

/** The parsed `perf/kpi.json` of the merged reports, or undefined when they hold none. */
export function readKpiReport(reportsRoot: string): unknown {
  const file = path.join(reportsRoot, REPORT);
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
  } catch (error) {
    throw new Error(`${REPORT}: ${(error as Error).message}`);
  }
}

function refuse(reason: string): never {
  throw new Error(`${REPORT}: ${reason}`);
}

function record(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) refuse(`${what} is not an object`);
  return value as Record<string, unknown>;
}

function text(from: Record<string, unknown>, key: string, what: string): string {
  const value = from[key];
  return typeof value === "string" ? value : refuse(`${what}: ${key} is not a text`);
}

function numberOf(from: Record<string, unknown>, key: string, what: string): number {
  const value = from[key];
  return typeof value === "number" && Number.isFinite(value) ? value : refuse(`${what}: ${key} is not a number`);
}

function parseRow(entry: Record<string, unknown>, id: string): Row {
  const what = `KPI ${id}`;
  const met = entry.met;
  return {
    id,
    title: text(entry, "title", what),
    requirement: text(entry, "requirement", what),
    medianMs: numberOf(entry, "medianMs", what),
    maximumMs: numberOf(entry, "maximumMs", what),
    ratio: numberOf(entry, "ratio", what),
    met: typeof met === "boolean" ? met : refuse(`${what}: met is not a boolean`),
  };
}

function parseReport(value: unknown): Report {
  const file = record(value, "the report");
  if (file.schema !== 1) refuse(`schema is ${JSON.stringify(file.schema)}, not 1`);
  const machine = record(file.machine, "machine");
  if (!Array.isArray(file.kpis)) refuse("kpis is not a list");
  const known = new Set(PERF_KPIS.map((kpi) => kpi.id));
  const entries = new Map<string, Record<string, unknown>>();
  for (const item of file.kpis as unknown[]) {
    const entry = record(item, "a KPI");
    const id = text(entry, "id", "a KPI");
    if (!known.has(id)) refuse(`unknown KPI ${id}`);
    if (entries.has(id)) refuse(`KPI ${id} is listed twice`);
    entries.set(id, entry);
  }
  return {
    commit: text(file, "commit", "the report"),
    runId: text(file, "runId", "the report"),
    startedAt: text(file, "startedAt", "the report"),
    os: text(machine, "os", "machine"),
    cpus: numberOf(machine, "cpus", "machine"),
    launches: numberOf(file, "launches", "the report"),
    rows: PERF_KPIS.map(({ id }) => parseRow(entries.get(id) ?? refuse(`KPI ${id} is missing`), id)),
  };
}

const milliseconds = (value: number): string => String(Math.round(value * 100) / 100);

/** The KPI title, linked to the page of its requirement when the manifest of the requirements gives it one (a retired or unknown requirement has none). */
function titleCell(row: Row, manifest: Pick<Manifest, "requirements"> | undefined): string {
  const folder = requirementPagePath(manifest, row.requirement.split("#")[0]);
  const title = escapeHtml(row.title);
  return folder === undefined
    ? title
    : `<a href="${escapeHtml(relativeFolderLink(PERFORMANCE_PAGE, `${REQUIREMENTS_DIR}/${folder}`))}">${title}</a>`;
}

function tableRow(row: Row, manifest: Pick<Manifest, "requirements"> | undefined): string {
  const met = row.met ? "<td>met</td>" : '<td data-met="false">over its maximum</td>';
  return `<tr><td>${titleCell(row, manifest)}</td><td class="number">${milliseconds(row.medianMs)}</td>`
    + `<td class="number">${milliseconds(row.maximumMs)}</td><td class="number">${row.ratio.toFixed(2)}</td>${met}</tr>`;
}

/**
 * The body of the Performance page: the run and one row per KPI of `PERF_KPIS`, or that these reports
 * hold no performance run. A report the page cannot read throws an error that names it.
 * @implements_req SwRS-MDOKFSTUDIO-DELIV-025
 */
export function perfPageBody(report: unknown, manifest: Pick<Manifest, "requirements"> | undefined): string {
  const heading = "<h1>Performance</h1>";
  if (report === undefined) return `${heading}\n<p class="status">No performance run in these reports.</p>`;
  const run = parseReport(report);
  const runId = run.runId === "local"
    ? "local"
    : `<a href="${REPOSITORY_URL}/actions/runs/${encodeURIComponent(run.runId)}">${escapeHtml(run.runId)}</a>`;
  return [
    heading,
    `<p>Latest heavy run: commit <code>${escapeHtml(run.commit.slice(0, 7))}</code>, run ${runId}, `
      + `${escapeHtml(run.startedAt.slice(0, 10))}, ${escapeHtml(run.os)}, ${run.cpus} CPUs</p>`,
    `<p>Median time of ${run.launches} window launches; a ratio of 1 or less meets the maximum.</p>`,
    '<div class="table-scroll"><table class="perf-table">',
    "<thead><tr><th>KPI</th><th>Median (ms)</th><th>Maximum (ms)</th><th>Ratio</th><th>Met</th></tr></thead>",
    "<tbody>",
    ...run.rows.map((row) => tableRow(row, manifest)),
    "</tbody></table></div>",
  ].join("\n");
}
