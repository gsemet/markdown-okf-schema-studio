/**
 * Stress mode of the real-input suite (`just ci-stress`): the flake-prone scenarios run again and
 * again in one VS Code window, so a race shows up on CI instead of once a week. A pass of N rounds
 * is the evidence that a flake fix holds; a retry never is.
 *
 * - `STUDIO_STRESS_REPEAT`: rounds, an integer from 1 to 100 (default `defaultRepeat`).
 * - `STUDIO_STRESS_SCENARIOS`: optional comma-separated names to run, in the order given; every
 *   name must be one of `available` (default: all of them, in their own order).
 * - `STUDIO_STRESS_SHARD`: optional `1` or `2`, the half of the scenarios one CI job runs (see
 *   `hostStressPlan`); empty runs them all.
 */
export interface StressPlan {
  repeat: number;
  scenarios: string[];
}

export const MAX_STRESS_REPEAT = 100;

/**
 * Rounds of the default stress run: 11 rounds of the 21 trusted scenarios keep the computed launch
 * deadline under the margin guard of test/build/hangWatchdog.test.ts (12 rounds would not).
 */
export const DEFAULT_STRESS_REPEAT = 11;

export function stressPlan(
  environment: { STUDIO_STRESS_REPEAT?: string; STUDIO_STRESS_SCENARIOS?: string },
  available: readonly string[],
  defaultRepeat = DEFAULT_STRESS_REPEAT,
): StressPlan {
  const rawRepeat = environment.STUDIO_STRESS_REPEAT?.trim() ?? "";
  const repeat = rawRepeat === "" ? defaultRepeat : Number(rawRepeat);
  if (!/^\d*$/u.test(rawRepeat) || !Number.isSafeInteger(repeat) || repeat < 1 || repeat > MAX_STRESS_REPEAT) {
    throw new Error(`STUDIO_STRESS_REPEAT must be an integer from 1 to ${MAX_STRESS_REPEAT}, got "${rawRepeat}"`);
  }
  const requested = (environment.STUDIO_STRESS_SCENARIOS ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
  const unknown = requested.filter((name) => !available.includes(name));
  if (unknown.length > 0) {
    throw new Error(`Unknown stress scenario(s) ${unknown.join(", ")}; available: ${available.join(", ")}`);
  }
  const scenarios = requested.length > 0 ? [...new Set(requested)] : [...available];
  if (scenarios.length === 0) throw new Error("No stress scenario to run");
  return { repeat, scenarios };
}

/**
 * The two VS Code windows the stress job opens: the trusted one (`--trusted-only`, the real-input
 * suite) and the Restricted Mode one (`--untrusted-only`). Each window runs only its own names.
 */
export type StressHost = "trusted" | "untrusted";

/**
 * Every stress scenario, by the window that runs it (CI rule 12: a new real-window scenario is added
 * here and proved by the `stress` job before it stays in the required integration job). The
 * trusted list is the key list of the real-input suite's stress table, which checks it at start.
 */
export const STRESS_SCENARIOS_BY_HOST: Readonly<Record<StressHost, readonly string[]>> = {
  trusted: [
    // CR 041: each failed on CI as a race at least once.
    "frontmatter-rename",
    "frontmatter-title",
    "table-tab",
    "list-editor",
    "flush-cell-frontmatter",
    "flush-frontmatter-typed",
    // CR 043 (P9 T2): new real-window captures.
    "incoming-changes",
    "review-threads",
    "image-paste",
    // CR 044: the watcher event of a linked target's save.
    "linked-target-save",
    // CR 048: the slash menu once did not open after a line break in a full local run.
    "slash-menu",
    "save-position",
    "alert-dropdown",
    // The edit toggle right after a host theme change: three clicks once did not switch it.
    // CR 328: with toc, the steps whose first real click goes to the edit toggle of a fresh preview.
    "readme-html",
    "toc",
    "myst-blocks",
    // Find in preview: a late block editor focus once failed it on a heavy run only.
    "find-in-preview",
    // CR 326: both failed once on a heavy run (a block editor closed by a late focus move; a hang
    // while waiting for the first checkbox render).
    // CR-564: checkbox-toggle also failed on a page not started 10 s after the host's render; it now waits for the page.
    "palette",
    "checkbox-toggle",
    // CR 454: both real-window steps joined the default plan. The paste-url reds on CI (runs
    // 44647675614, 44690391950, 44715893690) were the stored-mode wait that e05f0b51 removed;
    // drop-files carried the same wait. Repetition proves the fix holds.
    "paste-url",
    "drop-files",
    // "wide-table-tab" is out of the stress plan: its LASTCELL click was unstable on a heavy run.
  ],
  untrusted: ["untrusted-read-only"],
};

/**
 * Steps of the trusted window that `STUDIO_STRESS_SCENARIOS` may name but the default plan does not
 * run, because the default rounds would pass the deadline margin that test/build/hangWatchdog.test.ts
 * keeps. They are the key list of the real-input stress table after the default names.
 * CR 453: "table-insert-slash" (RI-T45) failed once on heavy CI; it is proved by its own dispatches
 * (`STUDIO_STRESS_SCENARIOS=table-insert-slash`), never in the default plan (owner, t45-Q2).
 * CR 464: "diff-preview-scroll" (D1) timed out in the real window on main (CI runs 44957381296 and
 * 44958907144, green on 44951690958 attempt 2 with the same code); on demand, because a 22nd default
 * scenario would pass the deadline margin, it is proved by repetition
 * (`-f stress_scenarios=diff-preview-scroll`).
 * CR 512: "table-grid-paste-header" (the reopen after a grid paste from a header cell), on demand
 * for the same margin; it is proved by repetition (`-f stress_scenarios=table-grid-paste-header`).
 * CR 559: "preview-group-lock" (RI-T39, the user-lock case) failed once on CI run 45853781390; on
 * demand for the same margin, proved by repetition (`-f stress_scenarios=preview-group-lock`).
 */
export const STRESS_ON_DEMAND_SCENARIOS: readonly string[] = ["table-insert-slash", "diff-preview-scroll", "table-grid-paste-header", "preview-group-lock"];

/**
 * On demand too, but a round is a VS Code launch of its own, not a step of a window: no window plan
 * ever holds these names. CR 553: "reverse-migration" (`reverse-migration-suite.ts`, "workspace
 * file: the association is written", CI run 47306965721). Each round is a fresh launch with new
 * seeded settings files, since the migration runs once per activation. All its rounds run in shard 1
 * (`reverseMigrationStressRounds`); it is proved by repetition
 * (`-f stress_scenarios=reverse-migration -f stress_repeat=30`).
 */
export const STRESS_ON_DEMAND_LAUNCHES: readonly string[] = ["reverse-migration"];

/** The two shards of the stress job (`just ci-stress [REPEAT] [SHARD]`, CI jobs `stress (1)` and `stress (2)`). */
type StressShard = "1" | "2";

function stressShard(environment: { STUDIO_STRESS_SHARD?: string }): StressShard | undefined {
  const raw = environment.STUDIO_STRESS_SHARD?.trim() ?? "";
  if (raw === "") return undefined;
  if (raw !== "1" && raw !== "2") throw new Error(`STUDIO_STRESS_SHARD must be 1 or 2 (or empty), got "${raw}"`);
  return raw;
}

/** The names of the whole run, before any window or shard takes its part. */
function wholeStressPlan(
  environment: { STUDIO_STRESS_REPEAT?: string; STUDIO_STRESS_SCENARIOS?: string },
  defaultRepeat: number,
): StressPlan {
  const all = [...STRESS_SCENARIOS_BY_HOST.trusted, ...STRESS_SCENARIOS_BY_HOST.untrusted];
  const named = (environment.STUDIO_STRESS_SCENARIOS ?? "").trim() !== "";
  return stressPlan(environment, named ? [...all, ...STRESS_ON_DEMAND_SCENARIOS, ...STRESS_ON_DEMAND_LAUNCHES] : all, defaultRepeat);
}

/**
 * The reverse-migration launches of one stress job: the rounds when `STUDIO_STRESS_SCENARIOS` names
 * "reverse-migration" and the job is shard 1 or unsharded, else `undefined`. Shard 1 has the most
 * time left under the 25 minutes of the step (CR 553).
 */
export function reverseMigrationStressRounds(
  environment: { STUDIO_STRESS_REPEAT?: string; STUDIO_STRESS_SCENARIOS?: string; STUDIO_STRESS_SHARD?: string },
): number | undefined {
  const shard = stressShard(environment);
  const plan = wholeStressPlan(environment, DEFAULT_STRESS_REPEAT);
  return shard !== "2" && plan.scenarios.includes("reverse-migration") ? plan.repeat : undefined;
}

/**
 * The plan of one window. `STUDIO_STRESS_SCENARIOS` may name scenarios of either window (unknown
 * names fail in both); the window keeps the ones it runs. `undefined`: nothing to run here.
 *
 * `STUDIO_STRESS_SHARD` (empty, 1 or 2) shares the scenarios between two jobs, never their rounds:
 * the trusted plan (the default one, or the one `STUDIO_STRESS_SCENARIOS` narrows) keeps its scenarios at
 * positions 0, 2, 4... for shard 1 and 1, 3, 5... for shard 2, in plan order, and the untrusted
 * window belongs to shard 2. Every scenario keeps all its rounds in one window.
 */
export function hostStressPlan(
  environment: { STUDIO_STRESS_REPEAT?: string; STUDIO_STRESS_SCENARIOS?: string; STUDIO_STRESS_SHARD?: string },
  host: StressHost,
  defaultRepeat = DEFAULT_STRESS_REPEAT,
): StressPlan | undefined {
  const shard = stressShard(environment);
  const plan = wholeStressPlan(environment, defaultRepeat);
  const own = host === "trusted"
    ? [...STRESS_SCENARIOS_BY_HOST.trusted, ...STRESS_ON_DEMAND_SCENARIOS]
    : STRESS_SCENARIOS_BY_HOST[host];
  const ofWindow = plan.scenarios.filter((name) => own.includes(name));
  const scenarios = shard === undefined ? ofWindow
    : host === "untrusted" ? (shard === "2" ? ofWindow : [])
      : ofWindow.filter((_name, position) => position % 2 === Number(shard) - 1);
  return scenarios.length === 0 ? undefined : { repeat: plan.repeat, scenarios };
}
