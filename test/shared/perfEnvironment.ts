/**
 * Imported FIRST by `test/integration/run-tests.ts`: `test/reportPaths.ts` reads
 * `STUDIO_PERF_LAUNCH` when it loads, and TypeScript emits its `require`s in import order, so the
 * variable has to be set by an earlier import, before the launcher's other modules load.
 *
 * With `--perf-only --launch <k>` in the arguments it sets `STUDIO_PERF_LAUNCH=<k>`, and with
 * `--campaign-only --run <name>` `STUDIO_PERF_CAMPAIGN_RUN=<name>`. A refused
 * argument is left alone here: the launcher's own `parseRunnerArgs` reports it.
 */
import { parseRunnerArgs } from "./runnerArgs";

try {
  const args = parseRunnerArgs(process.argv.slice(2));
  if (args.mode === "perf") process.env.STUDIO_PERF_LAUNCH = String(args.launch);
  if (args.mode === "campaign") process.env.STUDIO_PERF_CAMPAIGN_RUN = args.run;
} catch {
  // reported by the launcher
}
