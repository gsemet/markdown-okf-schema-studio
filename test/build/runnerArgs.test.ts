// The decisions of the integration launcher that need no VS Code: its arguments, the acceptance
// files it runs, the window each file asks for and the campaign identity of a run.
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { ACCEPTANCE_SOURCE_DIR, acceptanceModulePath, pinnedRunIdOf, selectAcceptanceFiles, windowKindOf } from "../shared/acceptanceCampaign";
import { parseRunnerArgs } from "../shared/runnerArgs";
import { integrationLaunches, trustedLaunches, type IntegrationLaunch } from "../shared/trustedParts";

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S7
test("--acceptance-only asks for the acceptance files, of one group with --group", () => {
  assert.deepEqual(parseRunnerArgs(["--acceptance-only"]), { mode: "acceptance" });
  assert.deepEqual(parseRunnerArgs(["--acceptance-only", "--group", "trust-security"]), { mode: "acceptance", group: "trust-security" });
  assert.deepEqual(parseRunnerArgs(["--group", "diagrams", "--acceptance-only"]), { mode: "acceptance", group: "diagrams" });
  // The acceptance mode wins over a suite flag: it runs the acceptance files and nothing else.
  assert.deepEqual(parseRunnerArgs(["--reload-only", "--acceptance-only"]), { mode: "acceptance" });
});

test("without --acceptance-only the launcher runs the integration suites its flags name", () => {
  assert.deepEqual(parseRunnerArgs([]), { mode: "integration", suites: "all", scope: "all" });
  for (const scope of ["reload", "trusted", "reverse-migration", "untrusted", "scroll"] as const) {
    assert.deepEqual(parseRunnerArgs([`--${scope}-only`]), { mode: "integration", suites: scope, scope });
  }
  // With two flags, what runs and what the manifest records keep their own precedence.
  assert.deepEqual(parseRunnerArgs(["--untrusted-only", "--reverse-migration-only"]),
    { mode: "integration", suites: "reverse-migration", scope: "untrusted" });
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S7
test("a --group the launcher cannot honour is refused", () => {
  for (const [args, message] of [
    [["--acceptance-only", "--group=diagrams"], /not `--group=<id>`/u],
    [["--acceptance-only", "--group"], /needs an e2e group id, got nothing\. Groups .*trust-security/u],
    [["--acceptance-only", "--group", ""], /got ""/u],
    [["--acceptance-only", "--group", "nope"], /got "nope"/u],
    [["--acceptance-only", "--group", "--trusted-only"], /got "--trusted-only"/u],
    [["--acceptance-only", "--group", "diagrams", "--group", "gfm"], /given twice/u],
    [["--group", "diagrams"], /add --acceptance-only/u],
  ] as const) {
    assert.throws(() => parseRunnerArgs(args), message, args.join(" "));
  }
});

// The refusal comes before any VS Code is downloaded or started: the process ends at once.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S7
test("the launcher process refuses an unknown group at once and names the groups", () => {
  const launcher = path.join(process.cwd(), "out", "test", "integration", "run-tests.js");
  const result = spawnSync(process.execPath, [launcher, "--acceptance-only", "--group", "nope"], { encoding: "utf8", timeout: 60_000 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /--group needs an e2e group id, got "nope"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S7
test("the acceptance files are selected by group, in the group order", () => {
  const names = ["trust-security.vsix.acceptance.ts", "support.ts", "trust-security.acceptance.ts", "gfm.acceptance.ts"];
  assert.deepEqual(selectAcceptanceFiles(names), [
    { name: "gfm.acceptance", group: "gfm" },
    { name: "trust-security.acceptance", group: "trust-security" },
    { name: "trust-security.vsix.acceptance", group: "trust-security" },
  ]);
  assert.deepEqual(selectAcceptanceFiles(names, "gfm"), [{ name: "gfm.acceptance", group: "gfm" }]);
  assert.throws(() => selectAcceptanceFiles(names, "diagrams"), /Group diagrams has no acceptance file/u);
  assert.throws(() => selectAcceptanceFiles(["support.ts"]), /No acceptance file under test\/integration\/acceptance\//u);
  // A file that names no group would never run in its CI shard: it fails the run.
  for (const wrong of ["trust.acceptance.ts", "gfm.two.parts.acceptance.ts", "Gfm.acceptance.ts"]) {
    assert.throws(() => selectAcceptanceFiles([...names, wrong], "gfm"), /is not named <group>/u, wrong);
  }
});

test("a file declares its window kind once, as the line the launcher reads", () => {
  assert.equal(windowKindOf('import x;\r\nexport const windowKind: WindowKind = "vsix";\r\n', "a"), "vsix");
  assert.equal(windowKindOf('export const windowKind = "restricted";\n', "a"), "restricted");
  for (const source of [
    "export const other = 1;\n",
    'export const windowKind = "untrusted";\n',
    '// export const windowKind = "trusted";\n',
    'export const windowKind = "trusted";\nexport const windowKind = "vsix";\n',
  ]) {
    assert.throws(() => windowKindOf(source, "x.acceptance.ts"), /x\.acceptance\.ts must declare its window once/u, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S7
test("every acceptance file of the repository is named after a group and declares its window", () => {
  const folder = path.join(process.cwd(), ACCEPTANCE_SOURCE_DIR);
  const files = selectAcceptanceFiles(fs.readdirSync(folder));
  const windows = Object.fromEntries(files.map((file) =>
    [file.name, windowKindOf(fs.readFileSync(path.join(folder, `${file.name}.ts`), "utf8"), file.name)]));
  assert.equal(windows["trust-security.acceptance"], "trusted");
  assert.equal(windows["trust-security.restricted.acceptance"], "restricted");
  assert.equal(windows["trust-security.vsix.acceptance"], "vsix");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S9
test("a run is pinned only by the campaign file of its own CI run", () => {
  const campaign = { runId: "4242", startedAt: "2026-11-26T10:00:00.000Z", pinnedRunId: true };
  const environment = { STUDIO_E2E_RUN_ID: "4242", STUDIO_E2E_STARTED_AT: campaign.startedAt };
  assert.equal(pinnedRunIdOf(campaign, environment), true);
  for (const other of [
    undefined,
    null,
    "4242",
    { ...campaign, pinnedRunId: undefined },
    { ...campaign, runId: "4243" },
    { ...campaign, startedAt: "2026-11-25T10:00:00.000Z" },
  ]) {
    assert.equal(pinnedRunIdOf(other, environment), false, JSON.stringify(other));
  }
  assert.equal(pinnedRunIdOf(campaign, {}), false);
});

// CI runs the integration job as three parts on three runners: `just ci-integration 1|2|3`.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("--part 1, --part 2 and --part 3 select one part of the full integration run", () => {
  assert.deepEqual(parseRunnerArgs(["--part", "1"]), { mode: "integration", suites: "all", scope: "all", part: "1" });
  assert.deepEqual(parseRunnerArgs(["--part", "2"]), { mode: "integration", suites: "all", scope: "all", part: "2" });
  assert.deepEqual(parseRunnerArgs(["--part", "3"]), { mode: "integration", suites: "all", scope: "all", part: "3" });
  // Without it the run is unchanged: no `part` key at all.
  assert.deepEqual(parseRunnerArgs([]), { mode: "integration", suites: "all", scope: "all" });
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("a --part the launcher cannot honour is refused, naming the argument", () => {
  for (const [args, message] of [
    [["--part"], /--part needs 1, 2 or 3, got nothing/u],
    [["--part", "0"], /--part needs 1, 2 or 3, got "0"/u],
    [["--part", "4"], /--part needs 1, 2 or 3, got "4"/u],
    [["--part", ""], /--part needs 1, 2 or 3, got ""/u],
    [["--part", "--trusted-only"], /--part needs 1, 2 or 3, got "--trusted-only"/u],
    [["--part=1"], /not `--part=<n>`/u],
    [["--part", "1", "--part", "2"], /--part is given twice/u],
    [["--part", "1", "--trusted-only"], /--part .* --trusted-only/u],
    [["--untrusted-only", "--part", "2"], /--part .* --untrusted-only/u],
    [["--part", "1", "--scroll-only"], /--part .* --scroll-only/u],
    [["--part", "1", "--reload-only"], /--part .* --reload-only/u],
    [["--part", "2", "--reverse-migration-only"], /--part .* --reverse-migration-only/u],
    [["--part", "1", "--acceptance-only"], /--part is only for the integration suites/u],
    [["--acceptance-only", "--group", "diagrams", "--part", "2"], /--part is only for the integration suites/u],
  ] as const) {
    assert.throws(() => parseRunnerArgs(args), message, args.join(" "));
  }
});

// The refusal comes before any manifest is written and before any VS Code starts.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("the launcher process refuses an unknown part at once", () => {
  const launcher = path.join(process.cwd(), "out", "test", "integration", "run-tests.js");
  const result = spawnSync(process.execPath, [launcher, "--part", "4"], { encoding: "utf8", timeout: 60_000 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /--part needs 1, 2 or 3, got "4"/u);
});

const labels = (launches: readonly IntegrationLaunch[]): string[] =>
  launches.map((launch) => (launch.kind === "trusted" ? `trusted ${launch.launch.part ?? "single"}` : launch.kind));

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("parts 1, 2 and 3 together are the full integration run, in its order, with no launch twice", () => {
  const full = integrationLaunches("all", undefined, {});
  assert.deepEqual(labels(full), ["scroll", "untrusted", "trusted 1", "trusted 2", "standalone", "reverse-migration", "reload"]);
  const one = integrationLaunches("all", "1", {});
  const two = integrationLaunches("all", "2", {});
  const three = integrationLaunches("all", "3", {});
  assert.deepEqual(labels(one), ["trusted 1"]);
  assert.deepEqual(labels(two), ["trusted 2"]);
  assert.deepEqual(labels(three), ["scroll", "untrusted", "standalone", "reverse-migration", "reload"]);
  // Together: every launch of the full run once, each part keeping the full run's order.
  // (Each call builds its own objects: launches are compared by their JSON.)
  const key = (launch: IntegrationLaunch): string => JSON.stringify(launch);
  const parts = [one, two, three].map((part) => new Set(part.map(key)));
  for (const launch of full) assert.equal(parts.filter((part) => part.has(key(launch))).length, 1, key(launch));
  assert.equal(one.length + two.length + three.length, full.length);
  for (const part of [one, two, three]) {
    const inPart = new Set(part.map(key));
    assert.deepEqual(full.filter((launch) => inPart.has(key(launch))), part);
  }
  // The trusted launches are the ones `trustedLaunches` gives.
  assert.deepEqual(full.flatMap((launch) => (launch.kind === "trusted" ? [launch.launch] : [])), trustedLaunches({}));
});

test("a scope flag runs the suite it names", () => {
  assert.deepEqual(labels(integrationLaunches("scroll", undefined, {})), ["scroll"]);
  assert.deepEqual(labels(integrationLaunches("untrusted", undefined, {})), ["untrusted"]);
  assert.deepEqual(labels(integrationLaunches("reverse-migration", undefined, {})), ["reverse-migration"]);
  assert.deepEqual(labels(integrationLaunches("reload", undefined, {})), ["reload"]);
  assert.deepEqual(labels(integrationLaunches("trusted", undefined, {})), ["trusted 1", "trusted 2"]);
  // The one launch of a scenario run (the stress job) has no part.
  assert.deepEqual(labels(integrationLaunches("trusted", undefined, { STUDIO_REAL_INPUT_SCENARIO: "stress" })), ["trusted single"]);
  // A scenario run has no CI part: its one launch is in part 1 and in no other.
  const scenario = { STUDIO_REAL_INPUT_SCENARIO: "stress" };
  assert.deepEqual(labels(integrationLaunches("all", "1", scenario)), ["trusted single"]);
  assert.deepEqual(labels(integrationLaunches("all", "2", scenario)), []);
  assert.deepEqual(labels(integrationLaunches("all", "3", scenario)), ["scroll", "untrusted", "standalone", "reverse-migration", "reload"]);
});

// CR 553: `just ci-stress` ends with `--reverse-migration-only`, which then launches one window per round.
test("a stress run of --reverse-migration-only launches one window per round asked for, else none", () => {
  const args = parseRunnerArgs(["--reverse-migration-only"]);
  assert.ok(args.mode === "integration" && args.suites === "reverse-migration");
  const launches = (environment: NodeJS.ProcessEnv): readonly IntegrationLaunch[] =>
    integrationLaunches("reverse-migration", undefined, { STUDIO_REAL_INPUT_SCENARIO: "stress", ...environment });
  const named = { STUDIO_STRESS_SCENARIOS: "reverse-migration", STUDIO_STRESS_REPEAT: "3", STUDIO_STRESS_SHARD: "1" };
  assert.deepEqual(launches(named), [1, 2, 3].map((number) => ({ kind: "reverse-migration", round: { number, of: 3 } })));
  assert.deepEqual(launches({ ...named, STUDIO_STRESS_SHARD: "2" }), []);
  assert.deepEqual(launches({}), [], "the default stress run has no reverse-migration round");
  // The integration job's launch is the one without a round.
  assert.deepEqual(integrationLaunches("reverse-migration", undefined, {}), [{ kind: "reverse-migration" }]);
});

test("the stress recipe ends with the reverse-migration launcher run", () => {
  const justfile = fs.readFileSync(path.join(process.cwd(), "justfile"), "utf8").replace(/\r\n/gu, "\n");
  const recipe = justfile.split("\nci-stress ")[1]?.split("\n\n")[0] ?? "";
  assert.match(recipe, /--untrusted-only && node out\/test\/integration\/run-tests\.js --reverse-migration-only; then/u);
});

// The `perf` CI job makes three launches of the perf-547 scenario: `run-tests.js --perf-only --launch <k>`.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("--perf-only --launch <k> selects one launch of the perf-547 scenario", () => {
  for (const launch of [1, 2, 3] as const) {
    assert.deepEqual(parseRunnerArgs(["--perf-only", "--launch", String(launch)], {}), { mode: "perf", launch });
  }
  assert.deepEqual(parseRunnerArgs(["--launch", "2", "--perf-only"], {}), { mode: "perf", launch: 2 });
  // The scenario variable is accepted unset and as the scenario itself.
  assert.deepEqual(parseRunnerArgs(["--perf-only", "--launch", "2"], { STUDIO_REAL_INPUT_SCENARIO: "perf-547" }),
    { mode: "perf", launch: 2 });
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("a perf run the launcher cannot honour is refused, naming the reason", () => {
  for (const [args, message] of [
    [["--perf-only"], /needs `--launch <1\|2\|3>`/u],
    [["--perf-only", "--launch"], /--launch needs 1, 2 or 3, got nothing/u],
    [["--perf-only", "--launch", "0"], /--launch needs 1, 2 or 3, got "0"/u],
    [["--perf-only", "--launch", "4"], /--launch needs 1, 2 or 3, got "4"/u],
    [["--perf-only", "--launch", "x"], /--launch needs 1, 2 or 3, got "x"/u],
    [["--perf-only", "--launch", "--trusted-only"], /does not go with --trusted-only/u],
    [["--perf-only", "--launch", "1", "--launch", "2"], /--launch is given twice/u],
    [["--perf-only", "--launch=2"], /not `--launch=<k>`/u],
    [["--perf-only", "--launch", "2", "--trusted-only"], /does not go with --trusted-only/u],
    [["--perf-only", "--launch", "2", "--scroll-only"], /does not go with --scroll-only/u],
    [["--perf-only", "--launch", "2", "--part", "1"], /does not go with --part/u],
    [["--perf-only", "--launch", "2", "--acceptance-only"], /does not go with --acceptance-only/u],
    [["--perf-only", "--launch", "2", "--group", "diagrams"], /does not go with --group/u],
    [["--perf-only", "--launch", "2", "--group=diagrams"], /does not go with --group/u],
    [["--launch", "2"], /--launch is only for the perf run: add --perf-only/u],
    [["--launch=2"], /--launch is only for the perf run/u],
  ] as const) {
    assert.throws(() => parseRunnerArgs(args, {}), message, args.join(" "));
  }
  assert.throws(() => parseRunnerArgs(["--perf-only", "--launch", "2"], { STUDIO_REAL_INPUT_SCENARIO: "probe" }),
    /runs the perf-547 scenario; STUDIO_REAL_INPUT_SCENARIO is "probe"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
test("the launcher process refuses a perf launch out of range at once, before any manifest", () => {
  const launcher = path.join(process.cwd(), "out", "test", "integration", "run-tests.js");
  const result = spawnSync(process.execPath, [launcher, "--perf-only", "--launch", "9"], { encoding: "utf8", timeout: 60_000 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /--launch needs 1, 2 or 3, got "9"/u);
});

// Node caches modules by the spelling of their path: a second spelling is a second extension bundle.
test("the suite loads its acceptance file under its own spelling of the folder, drive letter included", () => {
  assert.equal(acceptanceModulePath("c:\\repo\\out\\test\\integration", "C:\\repo\\out\\test\\integration\\acceptance\\a.js", path.win32),
    "c:\\repo\\out\\test\\integration\\acceptance\\a.js");
  assert.equal(acceptanceModulePath("/repo/out/test/integration", "/repo/out/test/integration/acceptance/a.js", path.posix),
    "/repo/out/test/integration/acceptance/a.js");
});

// `just perf-campaign` makes each of its launches with `run-tests.js --campaign-only --run <name>`.
test("--campaign-only --run <name> selects one launch of the performance campaign", () => {
  assert.deepEqual(parseRunnerArgs(["--campaign-only", "--run", "500k-1"], {}), { mode: "campaign", run: "500k-1" });
  for (const [args, message] of [
    [["--campaign-only"], /--run/u],
    [["--campaign-only", "--run", "../e2e"], /--run/u],
    [["--campaign-only", "--run", "session", "--trusted-only"], /--campaign-only/u],
  ] as const) {
    assert.throws(() => parseRunnerArgs(args, {}), message, args.join(" "));
  }
  assert.throws(() => parseRunnerArgs(["--campaign-only", "--run", "session"], { STUDIO_REAL_INPUT_SCENARIO: "probe" }),
    /STUDIO_REAL_INPUT_SCENARIO/u);
});
