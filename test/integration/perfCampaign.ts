/**
 * `just perf-campaign`: replays the performance campaign on very complex documents at the current
 * checkout, in real VS Code windows. It makes the launches of the scenario `perf-complex`
 * (`run-tests.js --campaign-only --run <name>`), pools their figures and writes `report.json` and
 * `summary.md` under `out/reports/perf-campaign/<date>-<commit>/`.
 *
 *   node out/test/integration/perfCampaign.js [--document <names>] [--journey <names>]
 *     [--launches <n>] [--session-minutes <n>] [--rest-seconds <n>] [--max-wait-minutes <n>] [--profile] [--profile-commits <n>] [--no-quiet-wait]
 *
 * With no argument it is the whole campaign: three launches of each mixed document, then of each
 * one-factor variant for the journeys whose figure on a mixed document is over its threshold, then
 * the work session. A figure over its threshold never fails it; a launch or a measure that fails
 * gives exit code 1.
 */
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { EXTENSION_ROOT, REPORTS_ROOT } from "../reportPaths";
import { PERF_COMPLEX_DOCUMENTS, type PerfComplexSize, type PerfComplexVariant } from "../probe/perfComplexDocument";
import {
  campaignMarkdown, fallbackCounts, JOURNEYS, journeysOver, measureFailures, pooledFigures, receiptFigures, reloadCounts, resourcesOf,
  sessionSummary,
  withoutHomePaths, type CampaignReport, type DocumentResult, type Journey, type NamedReport,
} from "./perfCampaignReport";

type DocumentName = keyof typeof PERF_COMPLEX_DOCUMENTS;
const DOCUMENTS = Object.keys(PERF_COMPLEX_DOCUMENTS) as DocumentName[];
const MIXED: readonly DocumentName[] = ["500k", "2m"];
/** Measured only when named: the variants that no figure of a mixed document asks for. */
const ASKED_BY_NAME: readonly DocumentName[] = ["references"];

export interface CampaignOptions {
  /** Absent: both mixed documents, then the variants the figures ask for. */
  readonly documents?: DocumentName[];
  /** Absent: every journey, and the session when no document is named either. */
  readonly journeys?: (Journey | "session")[];
  readonly launches: number;
  readonly sessionMinutes: number;
  readonly restSeconds: number;
  readonly maxWaitMinutes: number;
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
  const options: Record<string, unknown> = { launches: 3, sessionMinutes: 10, restSeconds: 120, maxWaitMinutes: 30, profile: false, profileCommits: 1, noQuietWait: false };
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
  readonly now: () => Date;
  readonly commit: () => { sha: string; dirty: boolean };
  readonly machine: () => CampaignReport["machine"];
  /** Waits until the machine is quiet, at most `maxMinutes`; resolves to the seconds waited. */
  readonly waitQuiet: (maxMinutes: number) => Promise<number>;
  /** Processor load in percent. */
  readonly load: () => Promise<number>;
  /** One VS Code launch; its log goes to `logFile`. Returns the exit code. */
  readonly launch: (name: string, run: LaunchRun, logFile: string) => number | null;
  readonly log: (line: string) => void;
}

const stamp = (date: Date): string => date.toISOString().slice(0, 19).replace(/[-:]/gu, "").replace("T", "-");

/** Runs the campaign; resolves to the exit code. */
export async function runPerfCampaign(options: CampaignOptions, io: CampaignIo): Promise<number> {
  const started = io.now();
  const commit = io.commit();
  const folder = path.join(io.root, `${stamp(started)}-${commit.sha.slice(0, 8)}`);
  fs.mkdirSync(path.join(folder, "launches"), { recursive: true });
  const report: CampaignReport = {
    schema: 1, startedAt: started.toISOString(), commit, machine: io.machine(),
    versions: {}, options: { ...options }, launches: [], documents: [], profiles: {}, failures: [],
  };
  const home = os.homedir();
  const save = (): void => {
    const clean = withoutHomePaths(report, home);
    fs.writeFileSync(path.join(folder, "report.json"), `${JSON.stringify(clean, null, 2)}\n`);
    fs.writeFileSync(path.join(folder, "summary.md"), campaignMarkdown(clean));
  };

  /** One launch: its report, or undefined when it left none (recorded as a failure). */
  const launch = async (name: string, run: Omit<LaunchRun, "output">): Promise<NamedReport | undefined> => {
    const output = path.join(folder, "launches", `${name}.json`);
    const waitedSeconds = await io.waitQuiet(options.maxWaitMinutes);
    const loadBefore = await io.load();
    const from = io.now().getTime();
    io.log(`perf-campaign: ${name}, load ${loadBefore} % after ${waitedSeconds} s of wait`);
    const exit = io.launch(name, { ...run, output }, path.join(folder, "launches", `${name}.log`));
    const seconds = Math.round((io.now().getTime() - from) / 1000);
    report.launches.push({ name, exit, seconds, waitedSeconds, loadBefore, loadAfter: await io.load() });
    io.log(`perf-campaign: ${name} exit ${exit} in ${seconds} s`);
    if (exit !== 0) report.failures.push(`${name}: the launch failed with exit code ${exit} (see launches/${name}.log)`);
    if (!fs.existsSync(output)) {
      report.failures.push(`${name}: the launch left no report`);
      return undefined;
    }
    const parsed = JSON.parse(fs.readFileSync(output, "utf8")) as NamedReport["report"];
    const { vscode, electron, node, extension, plantumlUseJar } = parsed.environment ?? {};
    if (vscode) {
      report.versions = {
        "VS Code": vscode, Electron: electron, "extension host Node": node, "system Node": process.versions.node,
        extension, "PlantUML JAR": plantumlUseJar,
      };
    }
    return { name, report: parsed };
  };

  const asked = options.journeys?.filter((journey): journey is Journey => journey !== "session");
  const journeys = JOURNEYS.filter((journey) => asked?.includes(journey) ?? true);
  const withSession = options.journeys ? options.journeys.includes("session") : options.documents === undefined;

  /** The launches of one document, then its pooled figures. */
  const measure = async (name: DocumentName, wanted: Journey[]): Promise<void> => {
    const reports: NamedReport[] = [];
    for (let index = 1; index <= options.launches; index += 1) {
      const result = await launch(`${name}-${index}`, {
        ...PERF_COMPLEX_DOCUMENTS[name], journeys: wanted, ...(options.noQuietWait ? { noQuietWait: true } : {}),
      });
      if (!result) continue;
      reports.push(result);
      report.failures.push(...measureFailures(result, wanted));
    }
    if (reports.length === 0) return;
    const { sha256, ...counts } = reports[0]!.report.document ?? {};
    const document: DocumentResult = {
      name, journeys: wanted, launches: reports.length, counts, sha256: String(sha256 ?? ""),
      figures: pooledFigures(reports, wanted), resources: resourcesOf(reports),
      reloads: reloadCounts(reports, wanted), fallbacks: fallbackCounts(reports, wanted), receipts: receiptFigures(reports, wanted),
    };
    report.documents.push(document);
    save();
  };

  if (journeys.length > 0) {
    for (const name of options.documents ?? MIXED) await measure(name, journeys);
    if (options.documents === undefined) {
      const over = journeysOver(report.documents.flatMap((document) => document.figures));
      if (over.length > 0) {
        for (const name of DOCUMENTS.filter((item) => !MIXED.includes(item) && !ASKED_BY_NAME.includes(item))) await measure(name, over);
      }
    }
  }
  if (withSession) {
    const result = await launch("session", {
      ...PERF_COMPLEX_DOCUMENTS["500k"], journeys: [], session: true,
      sessionMinutes: options.sessionMinutes, restSeconds: options.restSeconds,
    });
    if (result) {
      report.session = sessionSummary(result.report);
      if (!result.report.completedAt || !report.session) report.failures.push("session: no complete cycle and rest were measured");
      save();
    }
  }
  if (options.profile) {
    for (const document of [...report.documents]) {
      const over = journeysOver(document.figures);
      if (over.length === 0) continue;
      const name = `profile-${document.name}`;
      const result = await launch(name, {
        ...PERF_COMPLEX_DOCUMENTS[document.name as DocumentName], journeys: over, profile: true,
        profileCommits: options.profileCommits,
      });
      if (!result) continue;
      const profiles = result.report.profiles ?? {};
      const missing = over.filter((journey) => !profiles[journey]);
      if (missing.length > 0) report.failures.push(`${name}: no profile of ${missing.join(", ")}`);
      report.profiles[document.name] = profiles;
      save();
    }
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

/** Waits for three samples in a row, 10 s apart, under 20 % of load. */
async function waitQuiet(maxMinutes: number): Promise<number> {
  const started = Date.now();
  for (let calm = 0; calm < 3 && Date.now() - started < maxMinutes * 60_000;) {
    calm = await processorLoad() < 20 ? calm + 1 : 0;
    if (calm < 3) await pause(9_000);
  }
  return Math.round((Date.now() - started) / 1000);
}

/** The time a launch may take: 45 minutes, more for a long session. */
const launchTimeoutMs = (run: LaunchRun): number =>
  Math.max(45, (run.sessionMinutes ?? 0) + (2 * (run.restSeconds ?? 0)) / 60 + 20) * 60_000;

function launchVsCode(name: string, run: LaunchRun, logFile: string): number | null {
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    STUDIO_PERF_COMPLEX: JSON.stringify(run),
    STUDIO_LAUNCH_TIMEOUT_MS: process.env.STUDIO_LAUNCH_TIMEOUT_MS ?? String(launchTimeoutMs(run)),
  };
  delete environment.STUDIO_REAL_INPUT_SCENARIO;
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
