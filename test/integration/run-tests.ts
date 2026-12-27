import "../shared/perfEnvironment"; // first: sets the report root's variable before reportPaths.ts loads
import { execFileSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { downloadAndUnzipVSCode, runTests } from "@vscode/test-electron";
import { runAcceptance } from "./acceptanceRunner";
import { runPerfLaunch } from "./perfLaunch";
import { runReloadCampaign } from "./reload-suite";
import { runSpawnedWindow } from "./spawnedWindow";
import { testProfileLaunchArgs, writeTestProfileSettings } from "../shared/testProfile";
import { E2E_REPORT_ROOT, E2E_SCREENSHOT_ROOT } from "../reportPaths";
import { createRunDirectories, fixtureRoot, freePort, instanceIdFromEnvironment, instanceTag, shortTemporaryRoot,
  trustedWorkspaceDefinition, vscodeCachePath } from "../shared/runIsolation";
import { BUDGET_DEADLINE_VARIABLE, heartbeatFileFor, integrationLaunchDeadlineMs, launchDeadlineMs, RELOAD_LAUNCH_DEADLINE_MS, stressDeadlineLine } from "../shared/hangWatchdog";
import { resetHeartbeat, watchLaunch } from "../shared/launchWatchdog";
import { finishProcess } from "../shared/runnerExit";
import { withCleanup } from "../shared/finallyCleanup";
import { removeFolders } from "../shared/removeFolders";
import { parseRunnerArgs, type IntegrationPart, type IntegrationScope, type RunnerArgs } from "../shared/runnerArgs";
import { integrationLaunches, trustedLaunch, type IntegrationLaunch, type LaunchRound, type TrustedLaunch } from "../shared/trustedParts";

const extensionRoot = path.resolve(__dirname, "../../..");
const workspaceRoot = extensionRoot;
/** `STUDIO_VSCODE_EXECUTABLE` picks another VS Code build (its `Contents/MacOS/Code` on macOS, its `Code.exe` on Windows). */
const localCodePath = process.env.STUDIO_VSCODE_EXECUTABLE ?? "/Applications/Visual Studio Code.app/Contents/MacOS/Code";
if (process.env.STUDIO_VSCODE_EXECUTABLE !== undefined && !fs.existsSync(localCodePath)) {
  throw new Error(`STUDIO_VSCODE_EXECUTABLE does not exist: ${localCodePath}`);
}
const artifactRoot = E2E_REPORT_ROOT;
const campaignRunId = process.env.STUDIO_E2E_RUN_ID ?? null;
const campaignStartedAt = process.env.STUDIO_E2E_STARTED_AT ?? null;
const campaignCommand = process.env.STUDIO_E2E_COMMAND ?? null;
/**
 * Identity of THIS run. Every suite of the run shares it (through STUDIO_E2E_INSTANCE) and every
 * launch gets its own user-data and extensions directories, CDP port and evidence folders, so two
 * runs of the same checkout can be active at the same time.
 */
const instanceId = instanceIdFromEnvironment();
const perfLaunch = process.env.STUDIO_PERF_LAUNCH; // set by perfEnvironment.ts in the perf mode only
const campaignRun = process.env.STUDIO_PERF_CAMPAIGN_RUN; // set by it in the campaign mode only

function gitState(): { revision: string; dirty: boolean } {
  return {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { cwd: extensionRoot, encoding: "utf8" }).trim(),
    dirty: execFileSync("git", ["status", "--porcelain"], { cwd: extensionRoot, encoding: "utf8" }).trim().length > 0,
  };
}

async function codeExecutablePath(): Promise<string> {
  if (fs.existsSync(localCodePath)) return localCodePath;
  const cachePath = vscodeCachePath(extensionRoot); // Windows, long checkout path only
  return downloadAndUnzipVSCode(cachePath === undefined ? {} : { cachePath });
}

/**
 * The Restricted Mode window is spawned directly (runTests would trust the workspace), for its
 * real-window capture (CR 043) too; the workspace stays untrusted (the suite checks it).
 */
async function runUntrustedScenario(suiteName: string): Promise<void> {
  await runSpawnedWindow({
    executable: await codeExecutablePath(),
    name: suiteName,
    label: "Untrusted extension host",
    instanceId,
    testsPath: path.join(__dirname, suiteName),
    developmentPath: extensionRoot,
    workspace: workspaceRoot,
  });
}

/** `trusted` tells which launch of the trusted window this is; the other suites have one launch each. */
async function runScenario(suiteName: string, untrusted: boolean, trusted?: TrustedLaunch): Promise<void> {
  if (untrusted) {
    await runUntrustedScenario(suiteName);
    return;
  }
  const { userDataDirectory, extensionsDirectory } = createRunDirectories(instanceId);
  writeTestProfileSettings(userDataDirectory); // focus thieves off (testProfile.ts)
  const temporaryRoot = shortTemporaryRoot();
  const workspaceDirectory = fs.mkdtempSync(path.join(temporaryRoot, `studio-${instanceTag(instanceId)}-w-`));
  const workspaceFile = path.join(workspaceDirectory, "liveview.code-workspace");
  fs.mkdirSync(fixtureRoot(temporaryRoot), { recursive: true });
  fs.writeFileSync(workspaceFile, JSON.stringify(trustedWorkspaceDefinition(workspaceRoot, temporaryRoot)));
  const browserSuite = suiteName === "scroll-sync-suite.js" || suiteName === "trusted-suite.js";
  // Resolved (downloaded) before the launch, so the launch deadline does not count the download.
  const executable = await codeExecutablePath();
  const heartbeatFile = heartbeatFileFor(instanceId, trusted?.suite ?? suiteName);
  resetHeartbeat(heartbeatFile);
  const debugPort = browserSuite ? await freePort() : undefined;
  const launchArgs = ["--user-data-dir", userDataDirectory, "--extensions-dir", extensionsDirectory, workspaceFile];
  launchArgs.push(...testProfileLaunchArgs());
  if (debugPort !== undefined) {
    launchArgs.push(`--remote-debugging-port=${debugPort}`, "--remote-debugging-address=127.0.0.1");
  }
  await withCleanup(async () => {
    fs.mkdirSync(artifactRoot, { recursive: true });
    fs.mkdirSync(E2E_SCREENSHOT_ROOT, { recursive: true });
    const startedAt = Date.now();
    const { revision, dirty } = gitState();
    let passed = false;
    try {
    // Hang watchdog (test/shared/launchWatchdog.ts): runTests owns the VS Code process, which is
    // found through its user-data directory when it has to be dumped and killed.
    await watchLaunch({
      name: trusted?.name ?? suiteName, dumpLabel: trusted?.dumpLabel, heartbeatFile, userDataDirectory, cdpPort: debugPort,
      dumpOnDeadline: process.env[BUDGET_DEADLINE_VARIABLE] !== "1",
    }, runTests({
      vscodeExecutablePath: executable,
      extensionDevelopmentPath: extensionRoot,
      extensionTestsPath: path.join(__dirname, suiteName),
      extensionTestsEnv: {
        STUDIO_CDP_PORT: String(debugPort ?? ""),
        STUDIO_E2E_INSTANCE: instanceId,
        STUDIO_HEARTBEAT_FILE: heartbeatFile,
        STUDIO_USER_DATA_DIR: userDataDirectory,
        STUDIO_AUDIT_REVISION: revision,
        STUDIO_AUDIT_COMMAND: process.env.STUDIO_E2E_COMMAND ?? process.argv.join(" "),
        ...(trusted?.part ? { STUDIO_TRUSTED_PART: trusted.part } : {}),
        ...(perfLaunch ? { STUDIO_PERF_LAUNCH: perfLaunch } : {}),
        ...(campaignRun ? { STUDIO_PERF_CAMPAIGN_RUN: campaignRun } : {}),
        ...(campaignRunId ? { STUDIO_E2E_RUN_ID: campaignRunId } : {}),
        ...(campaignStartedAt ? { STUDIO_E2E_STARTED_AT: campaignStartedAt } : {}),
        ...(campaignCommand ? { STUDIO_E2E_COMMAND: campaignCommand } : {}),
      },
      launchArgs,
    }));
    passed = true;
    } finally {
      if (trusted?.runsPreviewEditing) { // the launch that wrote the frontmatter evidence
        for (const entry of fs.readdirSync(E2E_SCREENSHOT_ROOT, { withFileTypes: true })) {
          if (!entry.isDirectory() || !entry.name.startsWith("frontmatter-e2e-")) continue;
          const manifestPath = path.join(E2E_SCREENSHOT_ROOT, entry.name, "manifest.json");
          if (!fs.existsSync(manifestPath)) continue;
          const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
          if (manifest.instanceId !== instanceId) continue; // another run's folder
          if (campaignRunId && manifest.runId !== campaignRunId) continue;
          if (Date.parse(manifest.startedAt) < startedAt) continue;
          fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, revision, dirty,
            suiteResult: passed ? "passed" : "failed", completedAt: new Date().toISOString() }, null, 2));
          fs.writeFileSync(path.join(artifactRoot, "FRONTMATTER-LATEST.md"), `# Latest Frontmatter Evidence\n\nSuite: **${passed ? "passed" : "failed"}**\n\n[Ordered captures](screenshots/${entry.name}/INDEX.md)\n\n[Suite result](screenshots/${entry.name}/manifest.json)\n`);
        }
      }
    }
  }, async () => {
    resetHeartbeat(heartbeatFile); // a dump already holds a copy
    removeFolders([userDataDirectory, extensionsDirectory, workspaceDirectory]);
  }, "remove the launch's folders");
}

/**
 * The reverse-migration window (CR 477): its own user-data directory, whose `User/settings.json`
 * holds the retired `open.markdownFilesInStudio` setting on, and a `.code-workspace` file that holds
 * it too. The suite reads both files back after one activation. `deadlineMs` is set by the stress
 * rounds only (see runReverseMigrationRound).
 */
async function runReverseMigrationScenario(deadlineMs?: number): Promise<void> {
  const suiteName = "reverse-migration-suite.js";
  const { userDataDirectory, extensionsDirectory } = createRunDirectories(instanceId);
  writeTestProfileSettings(userDataDirectory);
  const settingsFile = path.join(userDataDirectory, "User", "settings.json");
  fs.writeFileSync(settingsFile, JSON.stringify({
    ...JSON.parse(fs.readFileSync(settingsFile, "utf8")) as Record<string, unknown>,
    "markdownOkfSchemaStudio.open.markdownFilesInStudio": true,
    "markdownOkfSchemaStudio.open.searchResultsInStudio": true,
  }, null, 2));
  const workspaceDirectory = fs.mkdtempSync(path.join(shortTemporaryRoot(), `studio-${instanceTag(instanceId)}-w-`));
  const workspaceFile = path.join(workspaceDirectory, "reverse-migration.code-workspace");
  fs.writeFileSync(workspaceFile, JSON.stringify({
    folders: [{ path: workspaceDirectory }],
    settings: { "markdownOkfSchemaStudio.open.markdownFilesInStudio": true, "workbench.startupEditor": "none" },
  }));
  const executable = await codeExecutablePath();
  const heartbeatFile = heartbeatFileFor(instanceId, suiteName);
  resetHeartbeat(heartbeatFile);
  const debugPort = await freePort(); // the suite reads the window: the migration shows no message
  await withCleanup(async () => {
    await watchLaunch({ name: suiteName, heartbeatFile, userDataDirectory, deadlineMs, cdpPort: debugPort }, runTests({
      vscodeExecutablePath: executable,
      extensionDevelopmentPath: extensionRoot,
      extensionTestsPath: path.join(__dirname, suiteName),
      extensionTestsEnv: {
        STUDIO_CDP_PORT: String(debugPort),
        STUDIO_E2E_INSTANCE: instanceId,
        STUDIO_HEARTBEAT_FILE: heartbeatFile,
        STUDIO_USER_DATA_DIR: userDataDirectory,
      },
      launchArgs: ["--user-data-dir", userDataDirectory, "--extensions-dir", extensionsDirectory, workspaceFile,
        `--remote-debugging-port=${debugPort}`, "--remote-debugging-address=127.0.0.1", ...testProfileLaunchArgs()],
    }));
  }, async () => {
    resetHeartbeat(heartbeatFile);
    removeFolders([userDataDirectory, extensionsDirectory, workspaceDirectory]);
  }, "remove the launch's folders");
}

/**
 * One round of the on-demand stress repetition (CR 553): the same fresh launch as the integration
 * job's, with that job's deadline. The first red round stops the run.
 */
async function runReverseMigrationRound({ number, of }: LaunchRound): Promise<void> {
  const label = `reverse-migration round ${number}/${of}`;
  const startedAt = Date.now();
  console.log(label);
  try {
    await runReverseMigrationScenario(integrationLaunchDeadlineMs());
  } catch (error) {
    throw new Error(`${label} failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  console.log(`PASS ${label} (${Date.now() - startedAt} ms)`);
}

/**
 * The reload campaign drives its window from here (no host suite, no heartbeat): its deadline, and
 * its window process (the launch is lost when it exits while the campaign runs). The campaign records
 * its current step, which every failure line names.
 */
async function runWatchedReloadCampaign(): Promise<void> {
  const executable = await codeExecutablePath();
  const launch: { child?: ChildProcess; userDataDirectory?: string; port?: number; step?: string } = {};
  await watchLaunch({
    name: "reload-campaign",
    deadlineMs: RELOAD_LAUNCH_DEADLINE_MS,
    rootPid: () => launch.child?.pid,
    progress: () => launch.step,
    get userDataDirectory() { return launch.userDataDirectory; },
    get cdpPort() { return launch.port; },
  }, runReloadCampaign(executable, extensionRoot, workspaceRoot, (child, userDataDirectory, port) => {
    Object.assign(launch, { child, userDataDirectory, port });
  }, (step) => { launch.step = step; }));
}

/** Runs one launch of the list `integrationLaunches` gives (trustedParts.ts). */
async function runLaunch(item: IntegrationLaunch): Promise<void> {
  switch (item.kind) {
    case "scroll": return runScenario("scroll-sync-suite.js", false);
    case "untrusted": return runScenario("untrusted-suite.js", true);
    case "trusted": return runScenario(item.launch.suiteFile, false, item.launch); // two launches, each with its own deadline, or the one launch of a scenario
    case "standalone": return runScenario("standalone-suite.js", false);
    case "reverse-migration": return item.round === undefined ? runReverseMigrationScenario() : runReverseMigrationRound(item.round);
    case "reload": return runWatchedReloadCampaign();
  }
}

async function main(suites: IntegrationScope, part: IntegrationPart | undefined): Promise<void> {
  launchDeadlineMs(); // an invalid STUDIO_LAUNCH_TIMEOUT_MS or stress plan fails here, before any VS Code starts
  const deadlineLine = stressDeadlineLine();
  // The reload campaign and the reverse-migration rounds have deadlines of their own.
  if (deadlineLine !== undefined && suites !== "reload" && suites !== "reverse-migration") console.log(deadlineLine);
  const launches = integrationLaunches(suites, part, process.env);
  if (launches.length === 0 && suites === "reverse-migration") console.log("stress: no reverse-migration round was asked for in this job");
  for (const item of launches) await runLaunch(item);
}

/** The integration suites, recorded in `out/reports/e2e/integration-manifest.json`. */
function runIntegration(args: Extract<RunnerArgs, { mode: "integration" }>): void {
  fs.mkdirSync(artifactRoot, { recursive: true });
  fs.mkdirSync(E2E_SCREENSHOT_ROOT, { recursive: true });
  const integrationManifest = {
    status: "running", command: process.argv.join(" "), campaignCommand, runId: campaignRunId, instanceId,
    campaignStartedAt, startedAt: new Date().toISOString(),
    ...gitState(),
    scope: args.scope,
    ...(args.part ? { part: args.part } : {}),
  };
  fs.writeFileSync(path.join(artifactRoot, "integration-manifest.json"), JSON.stringify(integrationManifest, null, 2));
  void main(args.suites, args.part).then(() => {
    integrationManifest.status = "passed";
  }).catch((error: unknown) => {
    integrationManifest.status = "failed";
    console.error(error);
    process.exitCode = 1;
  }).finally(() => {
    fs.writeFileSync(path.join(artifactRoot, "integration-manifest.json"), JSON.stringify({ ...integrationManifest, completedAt: new Date().toISOString() }, null, 2));
    finishProcess(); // every launch has ended: nothing may keep the job alive (runnerExit.ts)
  });
}

/** The StRS acceptance files only; their manifests are per group (`acceptanceRunner.ts`). */
async function mainAcceptance(args: Extract<RunnerArgs, { mode: "acceptance" }>): Promise<void> {
  launchDeadlineMs(); // an invalid STUDIO_LAUNCH_TIMEOUT_MS fails here, before any VS Code starts
  await runAcceptance({ group: args.group, extensionRoot, instanceId, executable: codeExecutablePath });
}

/** One launch of the perf-547 scenario for the `perf` job; its record is its own (`perfLaunch.ts`). */
async function mainPerf(launch: number): Promise<void> {
  launchDeadlineMs(); // an invalid STUDIO_LAUNCH_TIMEOUT_MS fails here, before any VS Code starts
  process.env.STUDIO_REAL_INPUT_SCENARIO = "perf-547";
  process.exitCode = await runPerfLaunch(launch, () => runScenario("trusted-suite.js", false, trustedLaunch(undefined)), {
    artifactRoot, command: process.argv.join(" "), instanceId, revision: gitState,
  });
}

/** One launch of `just perf-campaign`; the run is in STUDIO_PERF_COMPLEX, set by perfCampaign.ts. */
async function mainCampaign(run: string): Promise<void> {
  launchDeadlineMs();
  process.env.STUDIO_REAL_INPUT_SCENARIO = "perf-complex";
  process.exitCode = await runPerfLaunch(run, () => runScenario("trusted-suite.js", false, trustedLaunch(undefined)), {
    artifactRoot, command: process.argv.join(" "), instanceId, revision: gitState,
  });
}

// Parsed first: a refused argument fails before any manifest is written and any VS Code starts.
const runnerArgs = parseRunnerArgs(process.argv.slice(2));
if (runnerArgs.mode === "integration") {
  runIntegration(runnerArgs);
} else if (runnerArgs.mode === "perf") {
  void mainPerf(runnerArgs.launch).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
} else if (runnerArgs.mode === "campaign") {
  void mainCampaign(runnerArgs.run).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  void mainAcceptance(runnerArgs).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  }).finally(finishProcess);
}
