/**
 * The figures of the performance campaign (`just perf-campaign`): the thresholds, the pooling of the
 * launch reports of the scenario `perf-complex` (perfComplex.ts), the campaign's KPIs and the Markdown
 * summary. Pure: no vscode, no playwright, no file system, so unit tests feed it launch reports.
 */
import type { PERF_COMPLEX_DOCUMENTS } from "../probe/perfComplexDocument";
import { series } from "../probe/perfComplexMeasure";

export type Journey = "open" | "scroll" | "select" | "comment" | "type" | "live" | "thread";
/** In the order the launches run them: `thread` is last, so that its deletions change no other journey's document. */
export const JOURNEYS: readonly Journey[] = ["open", "scroll", "select", "comment", "type", "live", "thread"];

export interface Metric {
  readonly journey: Journey;
  readonly key: string;
  readonly label: string;
  /** Milliseconds a median should stay under; absent: reported with no threshold. */
  readonly limitMs?: number;
}

/** The measured figures and the threshold of each (information only: they never fail the command). */
export const METRICS: readonly Metric[] = [
  { journey: "open", key: "firstContent", label: "open, first readable content", limitMs: 2000 },
  { journey: "open", key: "complete", label: "open, complete with every diagram" },
  { journey: "scroll", key: "wheelToFrame", label: "scroll, wheel to frame", limitMs: 100 },
  { journey: "select", key: "releaseToButton", label: "selection to Comment button", limitMs: 100 },
  { journey: "comment", key: "buttonToBox", label: "Comment button to compose box", limitMs: 100 },
  { journey: "comment", key: "saveToHighlight", label: "Save to highlight (comment creation)", limitMs: 500 },
  { journey: "type", key: "editModeToggle", label: "edit-mode toggle", limitMs: 100 },
  { journey: "type", key: "editModeLeave", label: "edit-mode leave (last toggle, after three commits)", limitMs: 100 },
  { journey: "type", key: "blockOpen", label: "block open (click to editor)", limitMs: 100 },
  { journey: "type", key: "keyToCharacter", label: "keystroke in preview editor", limitMs: 100 },
  { journey: "type", key: "commitToRender", label: "block commit to re-rendered", limitMs: 500 },
  { journey: "type", key: "clickToOtherEditor", label: "click on another block, a changed editor open, to its editor" },
  { journey: "type", key: "arrowToSelection", label: "arrow key in edit mode to the new selection" },
  { journey: "live", key: "keyToPreview", label: "keystroke in source editor to preview", limitMs: 100 },
  { journey: "thread", key: "firstAction", label: "thread first action (move into the document) to the reply shown", limitMs: 500 },
  { journey: "thread", key: "reply", label: "thread Reply to the reply shown", limitMs: 500 },
  { journey: "thread", key: "resolve", label: "thread Resolve to the resolved state shown", limitMs: 500 },
  { journey: "thread", key: "reopen", label: "thread Reopen to the open state shown", limitMs: 500 },
  { journey: "thread", key: "delete", label: "thread Delete to the thread gone", limitMs: 500 },
];

// ---------------------------------------------------------------------------------------- KPIs

/** The two campaigns that set a repeat margin: the commit they measured (8 characters) and their dates. */
export interface MarginCampaigns {
  readonly commit: string;
  readonly dates: readonly string[];
}

/** Data only: the two campaigns of one commit that set the margins of the KPIs below. */
const MARGIN_CAMPAIGNS: MarginCampaigns = { commit: "1a162bdc", dates: ["2026-12-22 23:25 UTC", "2026-12-22 23:55 UTC"] };

export interface Kpi {
  readonly document: keyof typeof PERF_COMPLEX_DOCUMENTS;
  readonly journey: Journey;
  readonly key: string;
  readonly label: string;
  readonly limitMs?: number;
  /** Two campaigns on one commit repeat the medians `a` and `b` when |a - b| / min(a, b) is at most this. */
  readonly marginPercent: number;
  /** The campaigns that set the margin. */
  readonly setBy: MarginCampaigns;
}

/** A KPI on the 2 MB mix: its label and limit are those of its figure in `METRICS`. */
function kpi(journey: Journey, key: string): Kpi {
  const metric = METRICS.find((item) => item.journey === journey && item.key === key);
  if (!metric) throw new Error(`no figure ${journey}.${key}`);
  return { ...metric, document: "2m", marginPercent: 15, setBy: MARGIN_CAMPAIGNS };
}

/**
 * The campaign's KPIs. The run with no `--document` and no `--journey` measures these cases, after the
 * `open` journey, then one figure that is no KPI (the keystroke on `chunks`). The `open` journey gives
 * none: between the two campaigns above, its first readable content differed by 45.5 % and its complete
 * preview by 26.3 %, over the margin.
 */
export const KPIS: readonly Kpi[] = [
  kpi("comment", "buttonToBox"),
  kpi("comment", "saveToHighlight"),
  kpi("type", "blockOpen"),
  kpi("type", "commitToRender"),
  kpi("live", "keyToPreview"),
  kpi("thread", "firstAction"),
];

/** One KPI of a run: the median of the pooled samples, and the range of the launch medians. */
export interface KpiResult extends Kpi {
  readonly median: number | null;
  readonly overLimit: boolean;
  readonly lowest: number | null;
  readonly highest: number | null;
  readonly samples: number;
  /** A launch that gave samples began on a machine that was not quiet. */
  readonly noisy: boolean;
}

/** A launch report of perfComplex.ts, as parsed JSON: only the parts read here are checked. */
export type LaunchReport = Record<string, any>;

export interface Figure {
  readonly journey: Journey;
  readonly key: string;
  readonly label: string;
  readonly limitMs?: number;
  readonly median: number;
  readonly p95: number;
  readonly count: number;
  readonly overThreshold: boolean;
}

export interface NamedReport {
  readonly name: string;
  readonly report: LaunchReport;
  /** The end of the time budget cut the launch: its report holds only what it had finished. */
  readonly cut?: boolean;
}

const valuesOf = (value: unknown): number[] => {
  if (Array.isArray(value)) return value.filter((item): item is number => typeof item === "number" && item > 0);
  const samples = (value as { samples?: unknown } | undefined)?.samples;
  return Array.isArray(samples) ? samples.filter((item): item is number => typeof item === "number") : [];
};

/** Pools the samples of the launches of one document, for the journeys that were asked for. */
export function pooledFigures(reports: readonly NamedReport[], journeys: readonly Journey[]): Figure[] {
  const figures: Figure[] = [];
  for (const metric of METRICS) {
    if (!journeys.includes(metric.journey)) continue;
    const samples = reports.flatMap(({ report }) => valuesOf(report[metric.journey]?.[metric.key])).filter((ms) => ms >= 0);
    if (samples.length === 0) continue;
    const { median, p95, count } = series(samples);
    figures.push({
      ...metric, median, p95, count, overThreshold: metric.limitMs !== undefined && median > metric.limitMs,
    });
  }
  return figures;
}

/** The KPIs from the launch reports of each document; `noisy` names the launches begun under load. */
export function kpiResults(kpis: readonly Kpi[], reports: Readonly<Record<string, readonly NamedReport[]>>,
  noisy: ReadonlySet<string>): KpiResult[] {
  return kpis.map((item) => {
    const figureOf = (list: readonly NamedReport[]): Figure | undefined =>
      pooledFigures(list, [item.journey]).find((figure) => figure.key === item.key);
    const pooled = figureOf(reports[item.document] ?? []);
    const launches = (reports[item.document] ?? []).flatMap((report) => {
      const figure = figureOf([report]);
      return figure ? [{ name: report.name, median: figure.median }] : [];
    });
    const medians = launches.map((launch) => launch.median);
    return {
      ...item,
      median: pooled?.median ?? null,
      overLimit: pooled?.overThreshold ?? false,
      lowest: medians.length > 0 ? Math.min(...medians) : null,
      highest: medians.length > 0 ? Math.max(...medians) : null,
      samples: pooled?.count ?? 0,
      noisy: launches.some((launch) => noisy.has(launch.name)),
    };
  });
}

/** The journeys with a figure over its threshold. */
export function journeysOver(figures: readonly Figure[]): Journey[] {
  return JOURNEYS.filter((journey) => figures.some((figure) => figure.journey === journey && figure.overThreshold));
}

/**
 * `laterSteps` of a journey of a launch report: there while the steps that run after its other figures
 * have not added `figures`; `failed` when they threw.
 */
export interface LaterSteps {
  readonly figures: readonly string[];
  failed?: string;
}

/**
 * Adds to `journey`, whose other figures are complete, the `figures` that `steps` measure. The report is
 * saved first, so that a failure or a cut of the steps leaves the other figures and says which are
 * missing. Gives the error of the steps, when they threw.
 */
export async function addLaterFigures(journey: Record<string, unknown>, figures: readonly string[], save: () => void,
  steps: () => Promise<object>): Promise<string | undefined> {
  const later: LaterSteps = { figures };
  journey.laterSteps = later;
  save();
  try {
    Object.assign(journey, await steps());
    delete journey.laterSteps;
  } catch (error) {
    later.failed = String(error);
  }
  return later.failed;
}

/**
 * What a launch report says went wrong with the measure: a missing, failed or unfinished journey. Of a
 * launch the budget cut, only the journeys and the later steps it finished are judged.
 */
export function measureFailures({ name, report, cut }: NamedReport, journeys: readonly Journey[]): string[] {
  const failures: string[] = [];
  if (!cut && !report.completedAt) failures.push(`${name}: the scenario did not complete`);
  for (const journey of journeys) {
    const result = report[journey];
    if (cut && result === undefined) continue;
    if (result?.failed) {
      failures.push(`${name}: ${journey} failed: ${String(result.failed)}`);
      continue;
    }
    const later: LaterSteps | undefined = result?.laterSteps;
    if (later?.failed) failures.push(`${name}: ${journey}: the steps of ${later.figures.join(" and ")} failed: ${later.failed}`);
    const unmeasured = later && (later.failed || cut) ? later.figures : [];
    for (const metric of METRICS.filter((item) => item.journey === journey && !unmeasured.includes(item.key))) {
      const raw = result?.[metric.key];
      if (valuesOf(raw).length === 0) failures.push(`${name}: no sample of ${journey}.${metric.key}`);
      else if (valuesOf(raw).some((ms) => ms < 0)) failures.push(`${name}: ${metric.label}: the preview never completed`);
    }
  }
  return failures;
}

// ------------------------------------------------------------------- reloads and patch receipts

/** Host times in ms of one content patch (`patchTimings` of the preview probe). */
export interface PatchTimingSample {
  readonly postedAt: number;
  readonly receivedAt?: number;
  readonly readyAt?: number;
}

/** The delivery wait of the host for a content patch (`CONTENT_PATCH_ACK_TIMEOUT_MS`). */
export const DELIVERY_WAIT_MS = 2_000;

export interface GapSeries {
  readonly median: number;
  readonly max: number;
  readonly count: number;
}

/** The receipt figures of a journey (E0 of CR-600), pooled over its launches. */
export interface PatchReceiptFigures {
  readonly patches: number;
  /** Patches with no receipt, or no ready report, at the host: the page was reloaded meanwhile. */
  readonly withoutReceipt: number;
  readonly withoutReady: number;
  readonly postToReceipt: GapSeries | null;
  readonly delivery: GapSeries | null;
  readonly receiptToReady: GapSeries | null;
  /** Patches whose receipt arrived before their ready report (of those with both). */
  readonly receiptBeforeReady: number;
  /** Patches whose ready report came more than 2 s after the post and whose receipt did not come before it. */
  readonly slowWithoutEarlyReceipt: number;
  /** Patches whose delivery gap is over 2 000 ms (a missing receipt counts as such). */
  readonly deliveryOverWait: number;
}

const gapSeries = (values: readonly number[]): GapSeries | null => {
  if (values.length === 0) return null;
  const { median, max, count } = series(values);
  return { median, max, count };
};

/** The three gaps of the patches of launches (each launch is one chain in post order). */
export function patchReceiptFigures(launches: readonly (readonly PatchTimingSample[])[]): PatchReceiptFigures {
  const postToReceipt: number[] = [];
  const delivery: number[] = [];
  const receiptToReady: number[] = [];
  let patches = 0;
  let withoutReceipt = 0;
  let withoutReady = 0;
  let receiptBeforeReady = 0;
  let slowWithoutEarlyReceipt = 0;
  let deliveryOverWait = 0;
  for (const timings of launches) {
    timings.forEach((patch, index) => {
      patches += 1;
      const before = timings[index - 1]?.readyAt;
      // The delivery wait starts at the post, or at the ready report of the patch before it when later.
      const waitStart = before !== undefined && before > patch.postedAt ? before : patch.postedAt;
      const received = patch.receivedAt;
      const ready = patch.readyAt;
      if (received === undefined) {
        withoutReceipt += 1;
      } else {
        postToReceipt.push(received - patch.postedAt);
        delivery.push(received - waitStart);
        if (received - waitStart > DELIVERY_WAIT_MS) deliveryOverWait += 1;
      }
      if (ready === undefined) withoutReady += 1;
      if (received !== undefined && ready !== undefined) receiptToReady.push(ready - received);
      const early = received !== undefined && ready !== undefined && received < ready;
      if (early) receiptBeforeReady += 1;
      if (ready !== undefined && ready - patch.postedAt > DELIVERY_WAIT_MS && !early) slowWithoutEarlyReceipt += 1;
    });
  }
  return {
    patches, withoutReceipt, withoutReady, receiptBeforeReady, slowWithoutEarlyReceipt, deliveryOverWait,
    postToReceipt: gapSeries(postToReceipt), delivery: gapSeries(delivery), receiptToReady: gapSeries(receiptToReady),
  };
}

/** Journeys whose report carries the content patch timings. */
export const RECEIPT_JOURNEYS: readonly Journey[] = ["type", "live"];

/** Journeys that count full page document assignments (`renders` of their report). */
export const RELOAD_JOURNEYS: readonly Journey[] = ["scroll", "select", "comment", "type", "live", "thread"];

/** Per launch, the full page document assignments during each journey of the campaign (never a failure). */
export function reloadCounts(reports: readonly NamedReport[], journeys: readonly Journey[]):
  Partial<Record<Journey, number[]>> {
  const counts: Partial<Record<Journey, number[]>> = {};
  for (const journey of RELOAD_JOURNEYS.filter((item) => journeys.includes(item))) {
    const perLaunch = reports.flatMap(({ report }) => {
      const renders = report[journey]?.renders;
      return renders ? [Number(renders.after?.reloads) - Number(renders.before?.reloads)] : [];
    }).filter((count) => Number.isFinite(count));
    if (perLaunch.length > 0) counts[journey] = perLaunch;
  }
  return counts;
}

/** Journeys that count the thread updates that fell back to a render (`renders` of their report). */
export const FALLBACK_JOURNEYS: readonly Journey[] = ["comment"];

/** Per launch, the thread updates that fell back to a render during each journey (never a failure). */
export function fallbackCounts(reports: readonly NamedReport[], journeys: readonly Journey[]):
  Partial<Record<Journey, number[]>> {
  const counts: Partial<Record<Journey, number[]>> = {};
  for (const journey of FALLBACK_JOURNEYS.filter((item) => journeys.includes(item))) {
    const perLaunch = reports.flatMap(({ report }) => {
      const renders = report[journey]?.renders;
      return renders ? [Number(renders.after?.threadChangeFallbacks) - Number(renders.before?.threadChangeFallbacks)] : [];
    }).filter((count) => Number.isFinite(count));
    if (perLaunch.length > 0) counts[journey] = perLaunch;
  }
  return counts;
}

/** The receipt figures of the journeys that have patch timings. */
export function receiptFigures(reports: readonly NamedReport[], journeys: readonly Journey[]):
  Partial<Record<Journey, PatchReceiptFigures>> {
  const figures: Partial<Record<Journey, PatchReceiptFigures>> = {};
  for (const journey of RECEIPT_JOURNEYS.filter((item) => journeys.includes(item))) {
    const launches = reports.flatMap(({ report }) => (Array.isArray(report[journey]?.patches) ? [report[journey].patches] : []));
    if (launches.length > 0) figures[journey] = patchReceiptFigures(launches);
  }
  return figures;
}

// ------------------------------------------------------------------------------- memory and CPU

export interface MemoryAfterOpen {
  readonly extensionHostRssMB: number;
  readonly extensionHostHeapMB: number;
  readonly webviewHeapMB: number;
  readonly webviewElements: number;
  readonly webviewDomNodes: number;
  readonly rendererWorkingSetMB: number;
}

export interface CpuShare {
  readonly role: string;
  /** Percent of one core. */
  readonly percent: number;
}

export interface DocumentResources {
  /** Median over the launches; absent when no launch read the memory. */
  memoryAfterOpen?: MemoryAfterOpen;
  childProcesses: string[];
  /** CPU during each journey that reads it, mean over the launches. */
  cpu: Record<string, CpuShare[]>;
}

const round = (value: number): number => Math.round(value * 10) / 10;
const median = (values: readonly number[]): number => series(values).median;
const childNames = (processes: any[] | undefined): string[] =>
  (processes ?? []).map((item) => String(item.role)).filter((role) => role.startsWith("child ")).map((role) => role.slice(6));
const workingSet = (processes: any[] | undefined, role: string): number =>
  round((processes ?? []).filter((item) => item.role === role).reduce((sum, item) => sum + item.workingSetMB, 0));

/** CPU entries of one measure summed by role. */
const byRole = (entries: any[]): Map<string, number> => {
  const roles = new Map<string, number>();
  for (const entry of entries) roles.set(entry.role, (roles.get(entry.role) ?? 0) + entry.percentOfOneCore);
  return roles;
};

/** The mean share of each role over the measures, a role absent from one counting as zero. */
function meanShares(measures: any[][]): CpuShare[] {
  const sums = new Map<string, number>();
  for (const measure of measures) {
    for (const [role, percent] of byRole(measure)) sums.set(role, (sums.get(role) ?? 0) + percent);
  }
  return [...sums].map(([role, sum]) => ({ role, percent: round(sum / measures.length) })).sort((a, b) => b.percent - a.percent);
}

const cpuMeasures: Record<string, (report: LaunchReport) => any[][]> = {
  open: (report) => (report.open?.runs ?? []).map((run: any) => run.cpu).filter(Boolean),
  comment: (report) => (report.comment?.cpu ? [report.comment.cpu] : []),
  type: (report) => (report.type?.typingCpu ? [report.type.typingCpu] : []),
  live: (report) => (report.live?.cpu ? [report.live.cpu] : []),
};

export function resourcesOf(reports: readonly NamedReport[]): DocumentResources {
  const after = reports.map(({ report }) => report.memoryAfterOpen).filter(Boolean);
  const resources: DocumentResources = {
    childProcesses: [...new Set(after.flatMap((memory) => childNames(memory.processes)))].sort(),
    cpu: {},
  };
  if (after.length > 0) {
    resources.memoryAfterOpen = {
      extensionHostRssMB: median(after.map((memory) => memory.host.rssMB)),
      extensionHostHeapMB: median(after.map((memory) => memory.host.heapUsedMB)),
      webviewHeapMB: median(after.map((memory) => memory.webview.heapUsedMB)),
      webviewElements: median(after.map((memory) => memory.webview.elements)),
      webviewDomNodes: median(after.map((memory) => memory.webview.domNodes)),
      rendererWorkingSetMB: median(after.map((memory) => workingSet(memory.processes, "renderer"))),
    };
  }
  for (const [journey, measuresOf] of Object.entries(cpuMeasures)) {
    const measures = reports.flatMap(({ report }) => measuresOf(report));
    if (measures.length > 0) resources.cpu[journey] = meanShares(measures);
  }
  return resources;
}

// ------------------------------------------------------------------------------------ session

/** Least-squares slope of `values` against their index; null with fewer than two values. */
export function slopeOf(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const x = (values.length - 1) / 2;
  const y = values.reduce((sum, value) => sum + value, 0) / values.length;
  let up = 0;
  let down = 0;
  values.forEach((value, index) => {
    up += (index - x) * (value - y);
    down += (index - x) ** 2;
  });
  return round(up / down);
}

export interface MemoryTrend {
  readonly label: string;
  readonly start: number | null;
  readonly cycles: number[];
  /** Per cycle, from the second one when there are three or more (the first one warms up). */
  readonly slopePerCycle: number | null;
  readonly restClosed: number | null;
}

export interface SessionSummary {
  readonly minutes: number;
  readonly cycles: number;
  readonly memory: MemoryTrend[];
  readonly childProcesses: string[];
  readonly cpuAtRest: { closed: CpuShare[]; open: CpuShare[]; seconds: number };
}

export function sessionSummary(report: LaunchReport): SessionSummary | undefined {
  const session = report.session;
  const cycles: any[] = session?.cycles ?? [];
  if (cycles.length === 0 || !session.restClosed || !session.restOpen) return undefined;
  const rest = session.restClosed;
  const trend = (label: string, of: (cycle: any) => number, start: number | null, restClosed: number | null): MemoryTrend => {
    const values = cycles.map(of);
    return { label, start, cycles: values, slopePerCycle: slopeOf(values.length >= 3 ? values.slice(1) : values), restClosed };
  };
  return {
    minutes: session.minutes,
    cycles: cycles.length,
    memory: [
      trend("extension host heap (MB)", (cycle) => cycle.host.heapUsedMB, session.atStart.host.heapUsedMB, rest.host.heapUsedMB),
      trend("extension host RSS (MB)", (cycle) => cycle.host.rssMB, session.atStart.host.rssMB, rest.host.rssMB),
      trend("webview JS heap, previews open (MB)", (cycle) => cycle.webviewWithPreviewsOpen.heapUsedMB, null, null),
      trend("webview elements, previews open", (cycle) => cycle.webviewWithPreviewsOpen.elements, null, null),
      trend("renderer processes, everything closed (MB)", (cycle) => workingSet(cycle.processesClosed, "renderer"),
        workingSet(session.atStart.processes, "renderer"), workingSet(rest.processes, "renderer")),
    ],
    childProcesses: [...new Set(cycles.flatMap((cycle) => childNames(cycle.processesOpen)))].sort(),
    cpuAtRest: { closed: meanShares([rest.cpu]), open: meanShares([session.restOpen.cpu]), seconds: rest.seconds },
  };
}

// ------------------------------------------------------------------------------------- privacy

/** `value` with every home folder replaced by `~`, in all its strings: a report may be published. */
export function withoutHomePaths<T>(value: T, home: string): T {
  const forms = [home, home.replaceAll("\\", "/"), home.replaceAll("\\", "\\\\")].filter((form) => form.length > 1);
  const clean = (text: string): string => forms
    .reduce((result, form) => result.split(form).join("~"), text)
    .replace(/(?:[a-z](?::|%3a))?(?:[\\/]|%2f|%5c)+(?:users|home)(?:[\\/]|%2f|%5c)+[^\\/%"'\s)]+/giu, "~");
  const walk = (item: unknown): unknown => {
    if (typeof item === "string") return clean(item);
    if (Array.isArray(item)) return item.map(walk);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, walk(entry)]));
    }
    return item;
  };
  return walk(value) as T;
}

// ------------------------------------------------------------------------------------ summary

export interface DocumentResult {
  readonly name: string;
  readonly journeys: Journey[];
  readonly launches: number;
  /** Those of `launches` that the budget cut: they gave samples to the journeys they finished only. */
  readonly cutLaunches: number;
  readonly counts: Record<string, number>;
  readonly sha256: string;
  readonly figures: Figure[];
  readonly resources: DocumentResources;
  /** Full page document assignments during each journey, one count per launch (information only). */
  readonly reloads?: Partial<Record<Journey, number[]>>;
  /** Thread updates that fell back to a render during each journey, one count per launch (information only). */
  readonly fallbacks?: Partial<Record<Journey, number[]>>;
  /** Receipt gaps of the content patches of the journeys that measure them. */
  readonly receipts?: Partial<Record<Journey, PatchReceiptFigures>>;
}

export interface CampaignReport {
  readonly schema: 2;
  readonly startedAt: string;
  completedAt?: string;
  readonly commit: { sha: string; dirty: boolean };
  readonly machine: { cpu: string; logicalCores: number; totalMemoryGB: number; os: string; build: string };
  versions: Record<string, unknown>;
  readonly options: Record<string, unknown>;
  totalSeconds: number;
  /** The time spent waiting for a quiet machine, the waits before launches that did not run included. */
  waitedSeconds: number;
  /** Launches the time budget left no room for. */
  notRun: { name: string; message: string }[];
  /** Launches the end of the time budget cut: not failures, and not full launches. */
  cut: { name: string; message: string }[];
  /** The KPIs whose document and journey this run asked for. */
  kpis: KpiResult[];
  launches: {
    name: string; exit: number | null; seconds: number; waitedSeconds: number; loadBefore: number; loadAfter: number;
    /** It began on a machine that was not quiet. */
    noisy: boolean;
    /** The end of the time budget cut it. */
    cut: boolean;
  }[];
  documents: DocumentResult[];
  session?: SessionSummary;
  profiles: Record<string, Record<string, unknown>>;
  failures: string[];
}

const table = (head: string[], rows: (string | number)[][]): string[] => [
  `| ${head.join(" | ")} |`,
  `|${head.map(() => "---").join("|")}|`,
  ...rows.map((row) => `| ${row.join(" | ")} |`),
  "",
];
const shares = (list: readonly CpuShare[]): string =>
  list.filter((item) => item.percent >= 0.1).map((item) => `${item.role} ${item.percent}`).join(", ") || "none";
const orDash = (value: number | null): string => (value === null ? "-" : String(value));

const gap = (value: GapSeries | null): string => (value ? `${value.median} / ${value.max}` : "-");

function reloadLines({ reloads }: DocumentResult): string[] {
  const entries = Object.entries(reloads ?? {});
  if (entries.length === 0) return [];
  return ["Full page document assignments during each journey, per launch (information, never a failure).", "",
    ...table(["journey", "per launch", "total"], entries.map(([journey, counts]) =>
      [journey, counts!.join(", "), counts!.reduce((sum, count) => sum + count, 0)]))];
}

function fallbackLines({ fallbacks }: DocumentResult): string[] {
  const entries = Object.entries(fallbacks ?? {});
  if (entries.length === 0) return [];
  return ["Thread updates that fell back to a render during each journey, per launch (information, never a failure).", "",
    ...table(["journey", "per launch", "total"], entries.map(([journey, counts]) =>
      [journey, counts!.join(", "), counts!.reduce((sum, count) => sum + count, 0)]))];
}

function receiptLines({ receipts }: DocumentResult): string[] {
  const entries = Object.entries(receipts ?? {});
  if (entries.length === 0) return [];
  return ["Content patches: host gaps in ms, median / max (post to receipt; delivery, from the start of the delivery wait; "
    + "receipt to ready).", "",
    ...table(["journey", "patches", "post to receipt", "delivery", "receipt to ready", "receipt before ready",
      "ready over 2 s without an earlier receipt", "delivery over 2000 ms", "no receipt", "no ready"],
    entries.map(([journey, figures]) => [journey, figures!.patches, gap(figures!.postToReceipt), gap(figures!.delivery),
      gap(figures!.receiptToReady), figures!.receiptBeforeReady, figures!.slowWithoutEarlyReceipt,
      figures!.deliveryOverWait, figures!.withoutReceipt, figures!.withoutReady]))];
}

function documentSection(document: DocumentResult): string[] {
  const lines = [`## Document ${document.name}`, ""];
  lines.push(`${document.counts.bytes} bytes, ${document.counts.lines} lines, ${document.counts.threads} threads; `
    + `${document.launches} launch(es)${document.cutLaunches ? `, ${document.cutLaunches} of them cut by the budget` : ""}; SHA-256 ${document.sha256.slice(0, 16)}.`, "");
  lines.push(...table(["figure (ms)", "threshold", "median", "p95", "samples", "over"],
    document.figures.map((figure) => [figure.label, figure.limitMs ?? "none", figure.median, figure.p95, figure.count,
      figure.overThreshold ? "yes" : ""])));
  lines.push(...reloadLines(document), ...fallbackLines(document), ...receiptLines(document));
  const memory = document.resources.memoryAfterOpen;
  if (memory) {
    lines.push("Memory after opening (median of the launches); a threshold applies to growth only, see the session.", "",
      ...table(["extension host RSS (MB)", "host heap (MB)", "webview JS heap (MB)", "webview elements", "DOM nodes", "renderer processes (MB)"],
        [[memory.extensionHostRssMB, memory.extensionHostHeapMB, memory.webviewHeapMB, memory.webviewElements,
          memory.webviewDomNodes, memory.rendererWorkingSetMB]]));
  }
  lines.push(`Child processes seen: ${document.resources.childProcesses.join(", ") || "none"}.`, "");
  const cpu = Object.entries(document.resources.cpu);
  if (cpu.length > 0) {
    lines.push(...table(["journey", "CPU while it runs (percent of one core)"], cpu.map(([journey, list]) => [journey, shares(list)])));
  }
  return lines;
}

function sessionSection(session: SessionSummary): string[] {
  return [
    "## Work session", "",
    `${session.minutes} minutes, ${session.cycles} cycle(s). Threshold: memory that grows and does not come back.`, "",
    ...table(["memory", "at start", "first cycle", "last cycle", "slope per cycle", "rest, all closed"],
      session.memory.map((trend) => [trend.label, orDash(trend.start), trend.cycles[0]!, trend.cycles.at(-1)!,
        orDash(trend.slopePerCycle), orDash(trend.restClosed)])),
    `Child processes seen: ${session.childProcesses.join(", ") || "none"}.`, "",
    `CPU at rest over ${session.cpuAtRest.seconds} s (percent of one core), no numeric limit, judged by reading: all closed: `
      + `${shares(session.cpuAtRest.closed)}; one preview open: ${shares(session.cpuAtRest.open)}.`, "",
  ];
}

function profileSection(profiles: CampaignReport["profiles"]): string[] {
  const lines: string[] = [];
  for (const [document, journeys] of Object.entries(profiles)) {
    lines.push(`## CPU profiles of ${document}`, "", "Self time of the hottest functions; the whole list is in the JSON.", "");
    for (const [journey, value] of Object.entries(journeys)) {
      const profile = value as any;
      const top = (list: any[] | undefined): string =>
        (list ?? []).slice(0, 3).map((item) => `${item.fn} (${item.at}) ${item.selfMs} ms`).join("; ") || "none";
      lines.push(`- ${journey}: host: ${top(profile.extensionHost?.hotSpots)}. Preview: ${top(profile.renderer?.hotSpots)}.`);
    }
    lines.push("");
  }
  return lines;
}

const duration = (seconds: number): string => `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

function timingLines({ totalSeconds, waitedSeconds, notRun, cut, options }: CampaignReport): string[] {
  const budget = options.budgetMinutes === undefined ? "" : ` of a ${String(options.budgetMinutes)} min budget`;
  return [
    `Total time: ${duration(totalSeconds)}${budget}. Waiting for a quiet machine: ${duration(waitedSeconds)}.`, "",
    ...(notRun.length === 0 ? ["Launches not run: none.", ""]
      : ["Launches not run:", "", ...notRun.map((launch) => `- ${launch.message}`), ""]),
    ...(cut.length === 0 ? [] : ["Launches cut by the budget:", "", ...cut.map((launch) => `- ${launch.message}`), ""]),
  ];
}

function kpiLines({ kpis }: CampaignReport): string[] {
  const lines = ["## KPIs", ""];
  if (kpis.length === 0) return [...lines, "This run measures no KPI.", ""];
  const { dates, commit } = kpis[0]!.setBy;
  return [...lines,
    ...table(["KPI", "median (ms)", "limit (ms)", "over the limit", "lowest launch median", "highest launch median",
      "repeat margin", "samples", "noisy"],
    kpis.map((item) => [`${item.document}, ${item.label}`, orDash(item.median), item.limitMs ?? "none",
      item.limitMs === undefined || item.median === null ? "-" : item.overLimit ? "yes" : "no", orDash(item.lowest),
      orDash(item.highest), `${item.marginPercent} %`, item.samples, item.noisy ? "yes" : "no"])),
    `A difference smaller than the repeat margin is noise (margins set by the campaigns of ${dates.join(" and ")} at ${commit}).`, "",
  ];
}

/** The Markdown summary of the same figures as the JSON report. */
export function campaignMarkdown(report: CampaignReport): string {
  const { commit, machine, versions } = report;
  const lines = [
    "# Performance campaign", "",
    `Commit \`${commit.sha}\`${commit.dirty ? " (with uncommitted changes)" : ""}, started ${report.startedAt}.`, "",
    ...timingLines(report),
    ...kpiLines(report),
    `Machine: ${machine.cpu} (${machine.logicalCores} logical processors), ${machine.totalMemoryGB} GB, ${machine.os} (${machine.build}).`, "",
    `Versions: ${Object.entries(versions).map(([name, value]) => `${name} ${String(value)}`).join(", ") || "not read"}.`, "",
    "Thresholds are information: a figure over one never fails the command.", "",
  ];
  if (report.failures.length > 0) {
    lines.push("## Failures", "", ...report.failures.map((failure) => `- ${failure}`), "");
  }
  for (const document of report.documents) lines.push(...documentSection(document));
  if (report.session) lines.push(...sessionSection(report.session));
  lines.push(...profileSection(report.profiles));
  lines.push("## Launches", "",
    ...table(["launch", "exit", "seconds", "waited for a quiet machine (s)", "load before (%)", "load after (%)", "noisy",
      "cut by the budget"],
    report.launches.map((launch) => [launch.name, launch.exit ?? "-", launch.seconds, launch.waitedSeconds,
      launch.loadBefore, launch.loadAfter, launch.noisy ? "yes" : "no", launch.cut ? "yes" : "no"])));
  return `${lines.join("\n").trimEnd()}\n`;
}
