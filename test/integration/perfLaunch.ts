/**
 * The perf mode of the launcher (`run-tests.js --perf-only --launch <k>`): one trusted launch of the
 * perf-547 scenario, recorded in `launch-manifest.json` of its own folder
 * (`out/reports/perf/runs/launch-<k>/`, `E2E_REPORT_ROOT` with `STUDIO_PERF_LAUNCH` set). It writes
 * no `integration-manifest.json`, so a perf run leaves the integration stage's report alone. The VS
 * Code launch is a parameter, so a unit test replaces it with a stub. The campaign mode
 * (`--campaign-only --run <name>`) records its launches the same way, under
 * `out/reports/perf-campaign/runs/<name>/`.
 */
import * as fs from "node:fs";
import * as path from "node:path";

export interface PerfLaunchContext {
  /** The launch's report folder: `E2E_REPORT_ROOT`. */
  readonly artifactRoot: string;
  readonly command: string;
  readonly instanceId: string;
  readonly revision: () => { readonly revision: string; readonly dirty: boolean };
}

/** Runs the launch and records it; resolves to the exit code (1 when the launch failed). */
export async function runPerfLaunch(
  launch: number | string,
  runScenario: () => Promise<void>,
  context: PerfLaunchContext,
): Promise<number> {
  fs.mkdirSync(context.artifactRoot, { recursive: true });
  const file = path.join(context.artifactRoot, "launch-manifest.json");
  const manifest = {
    status: "running", launch, command: context.command, instanceId: context.instanceId,
    ...context.revision(), startedAt: new Date().toISOString(),
  };
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2));
  let status: "passed" | "failed" = "passed";
  try {
    await runScenario();
  } catch (error) {
    status = "failed";
    console.error(error);
  }
  fs.writeFileSync(file, JSON.stringify({ ...manifest, status, completedAt: new Date().toISOString() }, null, 2));
  return status === "passed" ? 0 : 1;
}
