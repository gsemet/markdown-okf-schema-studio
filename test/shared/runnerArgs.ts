/**
 * Arguments of the integration launcher (`test/integration/run-tests.ts`), parsed before any
 * manifest is written and before any VS Code starts. Pure: no vscode, no playwright, unit-testable.
 */
import { GROUP_IDS, isGroupId, type GroupId } from "./e2eGroups";

/** The integration suites one launcher run asks for. */
export type IntegrationScope = "reload" | "trusted" | "reverse-migration" | "untrusted" | "scroll" | "all";

export type RunnerArgs =
  | {
    readonly mode: "integration";
    /** Which suites run. */
    readonly suites: IntegrationScope;
    /** The `scope` of `integration-manifest.json`. */
    readonly scope: IntegrationScope;
    /** `--part <1|2|3>`: one third of the full run, for the CI job of that part; absent for a whole run. */
    readonly part?: IntegrationPart;
  }
  | {
    /** `--acceptance-only`: the StRS acceptance files and nothing else. */
    readonly mode: "acceptance";
    /** `--group <id>`: only that group's files; without it, every group's files. */
    readonly group?: GroupId;
  }
  | {
    /** `--perf-only --launch <k>`: one launch of the perf-547 scenario, for the `perf` job. */
    readonly mode: "perf";
    readonly launch: PerfLaunch;
  }
  | {
    /** `--campaign-only --run <name>`: one launch of `just perf-campaign` (perf-complex scenario). */
    readonly mode: "campaign";
    /** Names the launch's report folder: `out/reports/perf-campaign/runs/<name>/`. */
    readonly run: string;
  };

/** The names a campaign launch may take: it is a folder name. */
export const CAMPAIGN_RUN_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/** The three window launches of the `perf` job. */
export type PerfLaunch = 1 | 2 | 3;

/** The three parts of the full integration run: each is one CI job, `just ci-integration <part>`. */
export type IntegrationPart = "1" | "2" | "3";

const FLAGS = {
  reload: "--reload-only",
  trusted: "--trusted-only",
  "reverse-migration": "--reverse-migration-only",
  untrusted: "--untrusted-only",
  scroll: "--scroll-only",
} as const;

/** With several scope flags, the first of this order decides what runs... */
const SUITES_ORDER = ["reload", "trusted", "reverse-migration", "untrusted", "scroll"] as const;
/** ...and the first of this one names the run in its manifest. */
const SCOPE_ORDER = ["reload", "trusted", "untrusted", "reverse-migration", "scroll"] as const;

function groupArgument(args: readonly string[]): GroupId | undefined {
  if (args.some((argument) => argument.startsWith("--group="))) {
    throw new Error("Write the group as `--group <id>`, not `--group=<id>`.");
  }
  const at = args.indexOf("--group");
  if (at === -1) return undefined;
  if (args.indexOf("--group", at + 1) !== -1) throw new Error("--group is given twice; one run takes one group.");
  const value = args[at + 1];
  if (value === undefined || !isGroupId(value)) {
    throw new Error(`--group needs an e2e group id, got ${value === undefined ? "nothing" : JSON.stringify(value)}. `
      + `Groups (test/shared/e2eGroups.ts): ${GROUP_IDS.join(", ")}.`);
  }
  return value;
}

function partArgument(args: readonly string[]): IntegrationPart | undefined {
  if (args.some((argument) => argument.startsWith("--part="))) {
    throw new Error("Write the part as `--part <1|2|3>`, not `--part=<n>`.");
  }
  const at = args.indexOf("--part");
  if (at === -1) return undefined;
  if (args.indexOf("--part", at + 1) !== -1) throw new Error("--part is given twice; one run takes one part.");
  const value = args[at + 1];
  if (value !== "1" && value !== "2" && value !== "3") {
    throw new Error(`--part needs 1, 2 or 3, got ${value === undefined ? "nothing" : JSON.stringify(value)}.`);
  }
  return value;
}

function launchArgument(args: readonly string[]): PerfLaunch {
  if (args.some((argument) => argument.startsWith("--launch="))) {
    throw new Error("Write the launch as `--launch <1|2|3>`, not `--launch=<k>`.");
  }
  const at = args.indexOf("--launch");
  if (at === -1) throw new Error("--perf-only needs `--launch <1|2|3>`: one run is one launch.");
  if (args.indexOf("--launch", at + 1) !== -1) throw new Error("--launch is given twice; one run takes one launch.");
  const value = args[at + 1];
  if (value !== "1" && value !== "2" && value !== "3") {
    throw new Error(`--launch needs 1, 2 or 3, got ${value === undefined ? "nothing" : JSON.stringify(value)}.`);
  }
  return Number(value) as PerfLaunch;
}

/** `--perf-only --launch <k>`: the one launch of the perf-547 scenario, refused with anything else. */
function perfArguments(args: readonly string[], environment: NodeJS.ProcessEnv): RunnerArgs {
  const flag = [...Object.values(FLAGS), "--part", "--acceptance-only", "--group"]
    .find((other) => args.includes(other) || args.some((argument) => argument.startsWith(`${other}=`)));
  if (flag !== undefined) throw new Error(`--perf-only runs one launch of the perf-547 scenario: it does not go with ${flag}.`);
  const launch = launchArgument(args);
  const scenario = environment.STUDIO_REAL_INPUT_SCENARIO;
  if (scenario !== undefined && scenario !== "perf-547") {
    throw new Error(`--perf-only runs the perf-547 scenario; STUDIO_REAL_INPUT_SCENARIO is ${JSON.stringify(scenario)}.`);
  }
  return { mode: "perf", launch };
}

/** `--campaign-only --run <name>`: one launch of the performance campaign, with nothing else. */
function campaignArguments(args: readonly string[], environment: NodeJS.ProcessEnv): RunnerArgs {
  const [flag, run, ...others] = args.filter((argument) => argument !== "--campaign-only");
  if (flag !== "--run" || run === undefined || !CAMPAIGN_RUN_NAME.test(run) || others.length > 0) {
    throw new Error("--campaign-only takes `--run <name>` (lower-case letters, digits and dashes) and nothing else.");
  }
  const scenario = environment.STUDIO_REAL_INPUT_SCENARIO;
  if (scenario !== undefined && scenario !== "perf-complex") {
    throw new Error(`--campaign-only runs the perf-complex scenario; STUDIO_REAL_INPUT_SCENARIO is ${JSON.stringify(scenario)}.`);
  }
  return { mode: "campaign", run };
}

/**
 * Parses the launcher's arguments (`process.argv.slice(2)`); throws on an argument it refuses. The
 * environment is read for `--perf-only` and `--campaign-only` only.
 */
export function parseRunnerArgs(args: readonly string[], environment: NodeJS.ProcessEnv = process.env): RunnerArgs {
  if (args.includes("--campaign-only")) return campaignArguments(args, environment);
  if (args.includes("--perf-only")) return perfArguments(args, environment);
  if (args.includes("--launch") || args.some((argument) => argument.startsWith("--launch="))) {
    throw new Error("--launch is only for the perf run: add --perf-only.");
  }
  const group = groupArgument(args);
  const part = partArgument(args);
  if (args.includes("--acceptance-only")) {
    if (part !== undefined) throw new Error("--part is only for the integration suites: it does not go with --acceptance-only.");
    return group === undefined ? { mode: "acceptance" } : { mode: "acceptance", group };
  }
  if (group !== undefined) throw new Error("--group is only for the acceptance files: add --acceptance-only.");
  if (part !== undefined) {
    const flag = Object.values(FLAGS).find((scopeFlag) => args.includes(scopeFlag));
    if (flag !== undefined) throw new Error(`--part runs one part of the full run: it does not go with ${flag}.`);
    return { mode: "integration", suites: "all", scope: "all", part };
  }
  const first = (order: readonly (keyof typeof FLAGS)[]): IntegrationScope =>
    order.find((scope) => args.includes(FLAGS[scope])) ?? "all";
  return { mode: "integration", suites: first(SUITES_ORDER), scope: first(SCOPE_ORDER) };
}
