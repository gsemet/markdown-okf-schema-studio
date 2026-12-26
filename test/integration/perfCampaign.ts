/**
 * `just perf-campaign`: replays the performance campaign on very complex documents at the current
 * checkout, in real VS Code windows. It makes the launches of the scenario `perf-complex`
 * (`run-tests.js --campaign-only --run <name>`), pools their figures and writes `report.json` and
 * `summary.md` under `out/reports/perf-campaign/<date>-<commit>/`.
 *
 *   node out/test/integration/perfCampaign.js [--document <names>] [--journey <names>]
 *     [--launches <n>] [--budget-minutes <n>] [--session-minutes <n>] [--rest-seconds <n>]
 *     [--max-wait-minutes <n>] [--profile] [--profile-commits <n>] [--no-quiet-wait]
 *
 * With neither `--document` nor `--journey` it measures the KPIs (`KPIS` of perfCampaignReport.ts),
 * after the `open` journey, then, last, the keystroke in the source editor on the `chunks` document
 * (a figure of the detailed tables, not a KPI), all within a time budget; every other case runs when
 * it is named. A figure over
 * its threshold never fails it; a launch or a measure that fails, or a KPI the run asked for left
 * without a sample, gives exit code 1. A launch that the end of the budget cuts is not a failed launch:
 * what it had finished counts, and the reports mark it cut.
 */
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { EXTENSION_ROOT, REPORTS_ROOT } from "../reportPaths";
import { PERF_COMPLEX_DOCUMENTS, type PerfComplexSize, type PerfComplexVariant } from "../probe/perfComplexDocument";
import { BUDGET_DEADLINE_VARIABLE } from "../shared/hangWatchdog";
import { removeFolders } from "../shared/removeFolders";
import {
  campaignMarkdown, fallbackCounts, JOURNEYS, journeysOver, kpiResults, KPIS, measureFailures, pooledFigures, receiptFigures,
  reloadCounts, resourcesOf, sessionSummary,
  withoutHomePaths, type CampaignReport, type DocumentResult, type Journey, type LaterSteps, type NamedReport,
} from "./perfCampaignReport";

type DocumentName = keyof typeof PERF_COMPLEX_DOCUMENTS;
const DOCUMENTS = Object.keys(PERF_COMPLEX_DOCUMENTS) as DocumentName[];
/** The documents of a run that names journeys and no document. */
const MIXED: readonly DocumentName[] = ["500k", "2m"];
/** What the KPIs need: the run that names neither a document nor a journey measures these first. */
const KPI_DOCUMENTS: readonly DocumentName[] = [...new Set(KPIS.map((kpi) => kpi.document))];
/** `open` runs first though it gives no KPI: the KPIs and their margins were measured after it. */
const KPI_JOURNEYS: readonly Journey[] = JOURNEYS.filter((journey) => journey === "open" || KPIS.some((kpi) => kpi.journey === journey));
/**
 * What that run measures after the KPI documents, with no KPI: the keystroke on a document of more render
 * chunks than the render cache keeps besides the document rendered last. It comes last, so that a budget
 * that runs short cuts it, or leaves it out, and not the KPIs.
 */
const AFTER_KPIS: { readonly document: DocumentName; readonly journeys: readonly Journey[] } = { document: "chunks", journeys: ["live"] };

/** The budget of the run that names nothing, waits and launches together; `just perf-kpi` has the rest of 45 min. */
const DEFAULT_BUDGET_MINUTES = 38;
/** Processor load in percent from which the machine is not quiet. */
const QUIET_LOAD_PERCENT = 25;
/** What a wait the budget cuts leaves beyond the longest launch: the wait and the load samples take seconds. */
const WAIT_OVERRUN_MS = 15_000;

export interface CampaignOptions {
  /** Absent: the KPI documents then `chunks`, or both mixed documents when journeys are named. */
  readonly documents?: DocumentName[];
  /**
   * Absent: the KPI journeys (`live` for `chunks`), or every journey when documents are named. The session
   * runs only when named.
   */
  readonly journeys?: (Journey | "session")[];
  readonly launches: number;
  readonly sessionMinutes: number;
  readonly restSeconds: number;
  readonly maxWaitMinutes: number;
  /** Absent: no budget. */
  readonly budgetMinutes?: number;
  readonly profile: boolean;
  /** Block commits of the `type` journey in a profile launch (default 1): more of them reproduce the long edit-mode toggle. */
  readonly profileCommits: number;
  /** Each edit is issued as soon as the previous one has shown, without waiting for the page at rest. */
  readonly noQuietWait: boolean;
}

const NUMBERS = {
  "--launches": ["launches", 1],
  "--session-minutes": ["sessionMinutes", 0.1],
  "--rest-seconds": ["restSeconds", 1],
  "--max-wait-minutes": ["maxWaitMinutes", 0],
  "--budget-minutes": ["budgetMinutes", 1],
  "--profile-commits": ["profileCommits", 1],
} as const;
const INTEGERS: readonly string[] = ["launches", "profileCommits"];

function listArgument<T extends string>(flag: string, value: string, allowed: readonly T[]): T[] {
  const names = value.split(",");
  const unknown = names.find((name) => !(allowed as readonly string[]).includes(name));
  if (unknown !== undefined) throw new Error(`${flag}: unknown name ${JSON.stringify(unknown)}; the names are ${allowed.join(", ")}.`);
  return [...new Set(names as T[])];
}

export function parseCampaignArgs(args: readonly string[]): CampaignOptions {
  const options: Record<string, unknown> = { launches: 3, sessionMinutes: 10, restSeconds: 120, maxWaitMinutes: 2, profile: false, profileCommits: 1, noQuietWait: false };
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index]!;
    if (flag === "--profile") {
      options.profile = true;
      continue;
    }
    if (flag === "--no-quiet-wait") {
      options.noQuietWait = true;
      continue;
    }
    const value = args[index += 1];
    if (value === undefined) throw new Error(`${flag} needs a value.`);
    if (flag === "--document") {
      options.documents = [...new Set([...(options.documents as DocumentName[] ?? []), ...listArgument(flag, value, DOCUMENTS)])];
    } else if (flag === "--journey") {
      options.journeys = [...new Set([...(options.journeys as string[] ?? []), ...listArgument(flag, value, [...JOURNEYS, "session"])])];
    } else if (flag in NUMBERS) {
      const [name, least] = NUMBERS[flag as keyof typeof NUMBERS];
      const number = Number(value);
      if (!Number.isFinite(number) || number < least || (INTEGERS.includes(name) && !Number.isInteger(number))) {
        throw new Error(`${flag} needs a number of at least ${least}, got ${JSON.stringify(value)}.`);
      }
      options[name] = number;
    } else {
      throw new Error(`unknown argument ${JSON.stringify(flag)}; the arguments are --document, --journey, --profile, --no-quiet-wait, `
        + `${Object.keys(NUMBERS).join(", ")}.`);
    }
  }
  if (options.documents === undefined && options.journeys === undefined) options.budgetMinutes ??= DEFAULT_BUDGET_MINUTES;
  return options as unknown as CampaignOptions;
}

/** The `STUDIO_PERF_COMPLEX` of one launch (perfComplex.ts). */
export interface LaunchRun {
  size: PerfComplexSize;
  variant: PerfComplexVariant;
  journeys: Journey[];
  profile?: boolean;
  /** Block commits of the `type` journey of a profile launch (perfComplex.ts: 1 when absent). */
  profileCommits?: number;
  /** The journeys do not wait for the page at rest before each edit (`--no-quiet-wait`). */
  noQuietWait?: boolean;
  session?: boolean;
  sessionMinutes?: number;
  restSeconds?: number;
  output: string;
}

/** What the campaign asks of the machine; a unit test replaces it. */
export interface CampaignIo {
  /** `out/reports/perf-campaign/`. */
  readonly root: string;
  /** `test/integration/fixtures/`, where a launch writes its documents (realInput/harness.ts). */
  readonly fixtures: string;
  readonly now: () => Date;
  readonly commit: () => { sha: string; dirty: boolean };
  readonly machine: () => CampaignReport["machine"];
  /** Waits until the machine is quiet, at most `maxMinutes`; resolves to the seconds waited. */
  readonly waitQuiet: (maxMinutes: number) => Promise<number>;
  /** Processor load in percent. */
  readonly load: () => Promise<number>;
  /** One VS Code launch; its log goes to `logFile`. `timeLeftMs` caps it under a budget. Returns the exit code. */
  readonly launch: (name: string, run: LaunchRun, logFile: string, timeLeftMs?: number) => number | null;
  readonly log: (line: string) => void;
}

const stamp = (date: Date): string => date.toISOString().slice(0, 19).replace(/[-:]/gu, "").replace("T", "-");

/**
 * The document folders of the scenario `perf-complex` (perfComplex.ts). The scenario removes its own,
 * but not when its window is killed (budget cut, hang): the campaign then does. Two campaigns of one
 * checkout share their launch folders already, so a new folder here is the launch's own.
 */
const documentFolders = (fixtures: string): string[] => (fs.existsSync(fixtures) ? fs.readdirSync(fixtures) : [])
  .filter((name) => name.startsWith("perf-complex-")).map((name) => path.join(fixtures, name));

/** A launch report; null when the kill of its launch left the file cut short, undefined when there is none. */
function readLaunchReport(file: string): NamedReport["report"] | null | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as NamedReport["report"];
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

/** Runs the campaign; resolves to the exit code. */
export async function runPerfCampaign(options: CampaignOptions, io: CampaignIo): Promise<number> {
  const started = io.now();
  const commit = io.commit();
  const folder = path.join(io.root, `${stamp(started)}-${commit.sha.slice(0, 8)}`);
  fs.mkdirSync(path.join(folder, "launches"), { recursive: true });
  const report: CampaignReport = {
    schema: 2, startedAt: started.toISOString(), commit, machine: io.machine(),
    versions: {}, options: { ...options }, totalSeconds: 0, waitedSeconds: 0, notRun: [], cut: [], kpis: [],
    launches: [], documents: [], profiles: {}, failures: [],
  };

  /** A run that names neither documents nor journeys measures the KPIs, then `AFTER_KPIS`. */
  const kpiRun = options.documents === undefined && options.journeys === undefined;
  const asked = options.journeys?.filter((journey): journey is Journey => journey !== "session");
  const documents = options.documents ?? (kpiRun ? KPI_DOCUMENTS : MIXED);
  const journeys = asked ? JOURNEYS.filter((journey) => asked.includes(journey)) : kpiRun ? KPI_JOURNEYS : JOURNEYS;
  const withSession = options.journeys?.includes("session") ?? false;
  const coveredKpis = KPIS.filter((kpi) => documents.includes(kpi.document) && journeys.includes(kpi.journey));
  /** The launch reports of each document, for the KPIs. */
  const measured: Record<string, NamedReport[]> = {};

  const home = os.homedir();
  const save = (): void => {
    report.totalSeconds = Math.round((io.now().getTime() - started.getTime()) / 1000);
    const noisy = new Set(report.launches.filter((item) => item.noisy).map((item) => item.name));
    report.kpis = kpiResults(coveredKpis, measured, noisy);
    const clean = withoutHomePaths(report, home);
    fs.writeFileSync(path.join(folder, "report.json"), `${JSON.stringify(clean, null, 2)}\n`);
    fs.writeFileSync(path.join(folder, "summary.md"), campaignMarkdown(clean));
  };

  const deadline = options.budgetMinutes === undefined ? undefined : started.getTime() + options.budgetMinutes * 60_000;
  const timeLeft = (): number | undefined => (deadline === undefined ? undefined : Math.floor(deadline - io.now().getTime()));
  /** The longest launch so far of each document (and of the session), in ms. */
  const longest = new Map<string, number>();

  const startLoad = await io.load();
  io.log(startLoad < QUIET_LOAD_PERCENT
    ? `perf-campaign: load ${startLoad} %, the machine is quiet (under ${QUIET_LOAD_PERCENT} %)`
    : `perf-campaign: load ${startLoad} %, the machine is not quiet (${QUIET_LOAD_PERCENT} % or more): a launch waits `
      + `${options.maxWaitMinutes} min at most, then starts and is marked noisy`);

  /**
   * One launch of a document (or of the session): its report, or undefined when it did not run for lack
   * of time, or left none (recorded as a failure, unless the budget cut it).
   */
  const launch = async (name: string, of: string, run: Omit<LaunchRun, "output">): Promise<NamedReport | undefined> => {
    const output = path.join(folder, "launches", `${name}.json`);
    const needed = longest.get(of) ?? 0;
    const fits = (left: number | undefined): boolean => left === undefined || (left > 0 && left >= needed);
    const skip = (left: number): undefined => {
      const message = `perf-campaign: ${name} not run, ${Math.max(0, Math.floor(left / 60_000))} min left of the `
        + `${options.budgetMinutes} min budget`;
      report.notRun.push({ name, message });
      io.log(message);
      return undefined;
    };
    let left = timeLeft();
    if (!fits(left)) return skip(left!);
    const maxWait = left === undefined ? options.maxWaitMinutes
      : Math.min(options.maxWaitMinutes, Math.max(0, left - needed - WAIT_OVERRUN_MS) / 60_000);
    const waitedSeconds = await io.waitQuiet(maxWait);
    report.waitedSeconds += waitedSeconds;
    const loadBefore = await io.load();
    left = timeLeft();
    if (!fits(left)) return skip(left!);
    const from = io.now().getTime();
    io.log(`perf-campaign: ${name}, load ${loadBefore} % after ${waitedSeconds} s of wait`);
    const logFile = path.join(folder, "launches", `${name}.log`);
    const before = new Set(documentFolders(io.fixtures));
    const exit = io.launch(name, { ...run, output }, logFile, left);
    const milliseconds = io.now().getTime() - from;
    try {
      removeFolders(documentFolders(io.fixtures).filter((item) => !before.has(item)));
    } catch (error) {
      io.log(withoutHomePaths(`perf-campaign: ${name}: its documents were not removed: ${String(error)}`, home));
    }
    longest.set(of, Math.max(needed, milliseconds));
    const seconds = Math.round(milliseconds / 1000);
    const noisy = loadBefore >= QUIET_LOAD_PERCENT;
    const cut = exit !== 0 && fs.existsSync(logFile) && cutByBudget(fs.readFileSync(logFile, "utf8"), left);
    report.launches.push({ name, exit, seconds, waitedSeconds, loadBefore, loadAfter: await io.load(), noisy, cut });
    io.log(`perf-campaign: ${name} exit ${exit} in ${seconds} s`);
    if (exit !== 0 && !cut) report.failures.push(`${name}: the launch failed with exit code ${exit} (see launches/${name}.log)`);
    const read = readLaunchReport(output);
    const parsed = read ?? undefined;
    if (cut) {
      // The scenario saves its report after each journey: what it holds was measured in full.
      const done = run.journeys.filter((journey) => (run.profile ? parsed?.profiles : parsed)?.[journey] !== undefined)
        .map((journey) => {
          const later: LaterSteps | undefined = parsed?.[journey]?.laterSteps;
          return later && !later.failed ? `${journey} (without ${later.figures.join(" and ")})` : journey;
        });
      const message = `perf-campaign: ${name} cut at the end of the ${options.budgetMinutes} min budget`
        + (run.session ? "" : `, journeys finished: ${done.join(", ") || "none"}`)
        + (read === null ? " (its report is unreadable)" : "");
      report.cut.push({ name, message });
      io.log(message);
    }
    if (!parsed) {
      if (!cut) report.failures.push(`${name}: the launch left ${read === null ? "an unreadable" : "no"} report`);
      return undefined;
    }
    const { vscode, electron, node, extension, plantumlUseJar } = parsed.environment ?? {};
    if (vscode) {
      report.versions = {
        "VS Code": vscode, Electron: electron, "extension host Node": node, "system Node": process.versions.node,
        extension, "PlantUML JAR": plantumlUseJar,
      };
    }
    return { name, report: parsed, cut };
  };

  /** The launches of one document, then its pooled figures. */
  const measure = async (name: DocumentName, wanted: readonly Journey[]): Promise<void> => {
    const reports: NamedReport[] = [];
    measured[name] = reports;
    for (let index = 1; index <= options.launches; index += 1) {
      const result = await launch(`${name}-${index}`, name, {
        ...PERF_COMPLEX_DOCUMENTS[name], journeys: [...wanted], ...(options.noQuietWait ? { noQuietWait: true } : {}),
      });
      if (!result) continue;
      reports.push(result);
      report.failures.push(...measureFailures(result, wanted));
    }
    if (reports.length === 0) return;
    const { sha256, ...counts } = reports[0]!.report.document ?? {};
    const document: DocumentResult = {
      name, journeys: [...wanted], launches: reports.length, cutLaunches: reports.filter((item) => item.cut).length,
      counts, sha256: String(sha256 ?? ""),
      figures: pooledFigures(reports, wanted), resources: resourcesOf(reports),
      reloads: reloadCounts(reports, wanted), fallbacks: fallbackCounts(reports, wanted), receipts: receiptFigures(reports, wanted),
    };
    report.documents.push(document);
    save();
  };

  if (journeys.length > 0) {
    for (const name of documents) await measure(name, journeys);
  }
  if (kpiRun) await measure(AFTER_KPIS.document, AFTER_KPIS.journeys);
  if (withSession) {
    const result = await launch("session", "session", {
      ...PERF_COMPLEX_DOCUMENTS["500k"], journeys: [], session: true,
      sessionMinutes: options.sessionMinutes, restSeconds: options.restSeconds,
    });
    if (result) {
      report.session = sessionSummary(result.report);
      if (!result.cut && (!result.report.completedAt || !report.session)) {
        report.failures.push("session: no complete cycle and rest were measured");
      }
      save();
    }
  }
  if (options.profile) {
    for (const document of [...report.documents]) {
      const over = journeysOver(document.figures);
      if (over.length === 0) continue;
      const name = `profile-${document.name}`;
      const result = await launch(name, document.name, {
        ...PERF_COMPLEX_DOCUMENTS[document.name as DocumentName], journeys: over, profile: true,
        profileCommits: options.profileCommits,
      });
      if (!result) continue;
      const profiles = result.report.profiles ?? {};
      const missing = over.filter((journey) => !profiles[journey]);
      if (missing.length > 0 && !result.cut) report.failures.push(`${name}: no profile of ${missing.join(", ")}`);
      report.profiles[document.name] = profiles;
      save();
    }
  }
  // `save` computes the KPIs: one the run asked for and left without a sample is a measure failure.
  save();
  for (const kpi of report.kpis.filter((item) => item.samples === 0)) {
    report.failures.push(`KPI ${kpi.document} ${kpi.journey}.${kpi.key}: no sample`);
  }
  report.completedAt = io.now().toISOString();
  save();
  io.log(`perf-campaign: reports in ${path.relative(EXTENSION_ROOT, folder).split(path.sep).join("/")}`);
  for (const failure of withoutHomePaths(report.failures, home)) io.log(`perf-campaign: failure: ${failure}`);
  return report.failures.length > 0 ? 1 : 0;
}

// -------------------------------------------------------------------------------- the machine

const pause = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Busy share of all the processors over one second, in percent. */
async function processorLoad(): Promise<number> {
  const times = (): { idle: number; total: number } => os.cpus().reduce((sum, cpu) => {
    const total = cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
    return { idle: sum.idle + cpu.times.idle, total: sum.total + total };
  }, { idle: 0, total: 0 });
  const before = times();
  await pause(1_000);
  const after = times();
  return Math.round(100 * (1 - (after.idle - before.idle) / Math.max(1, after.total - before.total)));
}

/** Waits for three samples in a row, 10 s apart, under the quiet load, `maxMinutes` at most. */
async function waitQuiet(maxMinutes: number): Promise<number> {
  const started = Date.now();
  const until = started + maxMinutes * 60_000;
  for (let calm = 0; calm < 3 && Date.now() < until;) {
    calm = await processorLoad() < QUIET_LOAD_PERCENT ? calm + 1 : 0;
    if (calm < 3) await pause(Math.max(0, Math.min(9_000, until - Date.now())));
  }
  return Math.round((Date.now() - started) / 1000);
}

/** The time a launch may take: 45 minutes, more for a long session. */
const launchTimeoutMs = (run: LaunchRun): number =>
  Math.max(45, (run.sessionMinutes ?? 0) + (2 * (run.restSeconds ?? 0)) / 60 + 20) * 60_000;

/**
 * The `STUDIO_LAUNCH_TIMEOUT_MS` of one launch: the one already set, else its own, and never more than
 * the time left of the budget.
 */
export function launchTimeout(run: LaunchRun, set: string | undefined, timeLeftMs?: number): string {
  const own = set?.trim() ? set : String(launchTimeoutMs(run));
  return timeLeftMs !== undefined && Number(own) > timeLeftMs ? String(Math.floor(timeLeftMs)) : own;
}

/** The environment of one launch; a deadline that is the time left of the budget says so (no hang dump). */
export function launchEnvironment(run: LaunchRun, base: NodeJS.ProcessEnv, timeLeftMs?: number): NodeJS.ProcessEnv {
  const timeout = launchTimeout(run, base.STUDIO_LAUNCH_TIMEOUT_MS, timeLeftMs);
  const environment: NodeJS.ProcessEnv = { ...base, STUDIO_PERF_COMPLEX: JSON.stringify(run), STUDIO_LAUNCH_TIMEOUT_MS: timeout };
  delete environment.STUDIO_REAL_INPUT_SCENARIO;
  delete environment[BUDGET_DEADLINE_VARIABLE];
  if (timeLeftMs !== undefined && Number(timeout) === Math.floor(timeLeftMs)) environment[BUDGET_DEADLINE_VARIABLE] = "1";
  return environment;
}

/**
 * Whether the log of a launch says that its watchdog (launchWatchdog.ts) ended it at the deadline the
 * budget had cut to `timeLeftMs`. A hang, a lost window or a failed measure says something else.
 */
export function cutByBudget(log: string, timeLeftMs: number | undefined): boolean {
  if (timeLeftMs === undefined) return false;
  // Not anchored to a line start: the window's own output shares the log and may not end its line.
  return new RegExp(`LAUNCH TIMEOUT: .* exceeded its ${Math.floor(timeLeftMs)} ms deadline`, "u").test(log);
}

function launchVsCode(name: string, run: LaunchRun, logFile: string, timeLeftMs?: number): number | null {
  const environment = launchEnvironment(run, process.env, timeLeftMs);
  const log = fs.openSync(logFile, "w");
  try {
    return spawnSync(process.execPath, [path.join(__dirname, "run-tests.js"), "--campaign-only", "--run", name],
      { cwd: EXTENSION_ROOT, env: environment, stdio: ["ignore", log, log] }).status;
  } finally {
    fs.closeSync(log);
  }
}

const git = (...args: string[]): string => execFileSync("git", args, { cwd: EXTENSION_ROOT, encoding: "utf8" }).trim();

function machineIo(): CampaignIo {
  return {
    root: path.join(REPORTS_ROOT, "perf-campaign"),
    fixtures: path.join(EXTENSION_ROOT, "test", "integration", "fixtures"),
    now: () => new Date(),
    commit: () => ({ sha: git("rev-parse", "HEAD"), dirty: git("status", "--porcelain").length > 0 }),
    machine: () => ({
      cpu: os.cpus()[0]?.model.trim() ?? "unknown", logicalCores: os.cpus().length,
      totalMemoryGB: Math.round(os.totalmem() / 2 ** 30), os: os.version(), build: os.release(),
    }),
    waitQuiet,
    load: processorLoad,
    launch: launchVsCode,
    log: (line) => console.log(line),
  };
}

if (require.main === module) {
  let options: CampaignOptions | undefined;
  try {
    options = parseCampaignArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`perf-campaign: ${(error as Error).message}`);
    process.exitCode = 2;
  }
  if (options) {
    runPerfCampaign(options, machineIo()).then((code) => {
      process.exitCode = code;
    }, (error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  }
}
