import * as path from "node:path";

import { CAMPAIGN_RUN_NAME } from "./shared/runnerArgs";

export const EXTENSION_ROOT = path.resolve(__dirname, "../..");
export const REPORTS_ROOT = path.join(EXTENSION_ROOT, "out", "reports");
export const VISUAL_REPORT_ROOT = path.join(REPORTS_ROOT, "visual");
/**
 * `STUDIO_PERF_LAUNCH=<1|2|3>` (set by `run-tests.js --perf-only --launch <k>`, see perfEnvironment.ts)
 * moves the launcher's own files (manifests, heartbeats, hang dumps, captures) to the folder of that
 * perf launch, so the perf job leaves `out/reports/e2e/` alone. `STUDIO_PERF_CAMPAIGN_RUN=<name>`
 * (set by `--campaign-only --run <name>`) moves them to `out/reports/perf-campaign/runs/<name>/`.
 * With neither, they are in `out/reports/e2e/`.
 */
function e2eReportRoot(launch: string | undefined, campaignRun: string | undefined): string {
  if (campaignRun !== undefined) {
    if (!CAMPAIGN_RUN_NAME.test(campaignRun)) {
      throw new Error(`STUDIO_PERF_CAMPAIGN_RUN is not a launch name: ${JSON.stringify(campaignRun)}.`);
    }
    return path.join(REPORTS_ROOT, "perf-campaign", "runs", campaignRun);
  }
  if (launch === undefined) return path.join(REPORTS_ROOT, "e2e");
  if (launch !== "1" && launch !== "2" && launch !== "3") {
    throw new Error(`STUDIO_PERF_LAUNCH must be 1, 2 or 3, got ${JSON.stringify(launch)}.`);
  }
  return path.join(REPORTS_ROOT, "perf", "runs", `launch-${launch}`);
}

export const E2E_REPORT_ROOT = e2eReportRoot(process.env.STUDIO_PERF_LAUNCH, process.env.STUDIO_PERF_CAMPAIGN_RUN);
export const E2E_SCREENSHOT_ROOT = path.join(E2E_REPORT_ROOT, "screenshots");
/** One folder per e2e group with its `acceptance-manifest.json` (StRS acceptance runs). */
export const ACCEPTANCE_REPORT_ROOT = path.join(REPORTS_ROOT, "acceptance");
export const INTEGRATION_REPORT_ROOT = path.join(REPORTS_ROOT, "integration");
export const UNIT_REPORT_ROOT = path.join(REPORTS_ROOT, "unit");
export const CONTRACT_REPORT_ROOT = path.join(REPORTS_ROOT, "contract");
export const SECURITY_REPORT_ROOT = path.join(REPORTS_ROOT, "security");
export const SPHINX_REPORT_ROOT = path.join(REPORTS_ROOT, "sphinx");
/** The report of the `perf-547` measure (`just ci-perf` copies it to `perf/runs/run-<k>.json`). */
export const PERF547_REPORT = path.join(REPORTS_ROOT, "probe", "perf-547.json");
