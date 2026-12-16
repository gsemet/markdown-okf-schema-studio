import * as assert from "node:assert/strict";
import { test } from "node:test";

import { launchDeadlineMs, STRESS_DEADLINE_CEILING_MS, stressDeadlinePlan, stressLaunchDeadlineMs } from "../shared/hangWatchdog";
import { DEFAULT_STRESS_REPEAT, hostStressPlan, MAX_STRESS_REPEAT, reverseMigrationStressRounds, STRESS_ON_DEMAND_LAUNCHES, STRESS_ON_DEMAND_SCENARIOS, STRESS_SCENARIOS_BY_HOST, stressPlan } from "../shared/stressPlan";

const AVAILABLE = ["table-tab", "list-editor", "flush-frontmatter-typed"];

test("CR 041: the stress plan runs every scenario the default number of times", () => {
  assert.deepEqual(stressPlan({}, AVAILABLE, 7), { repeat: 7, scenarios: AVAILABLE });
  assert.deepEqual(stressPlan({ STUDIO_STRESS_REPEAT: " 20 " }, AVAILABLE).repeat, 20);
  assert.deepEqual(stressPlan({ STUDIO_STRESS_REPEAT: "" }, AVAILABLE).repeat, DEFAULT_STRESS_REPEAT);
  assert.equal(DEFAULT_STRESS_REPEAT, 11);
});

test("CR 041: a scenario filter keeps the given order and drops duplicates", () => {
  assert.deepEqual(
    stressPlan({ STUDIO_STRESS_SCENARIOS: "flush-frontmatter-typed, table-tab,table-tab," }, AVAILABLE).scenarios,
    ["flush-frontmatter-typed", "table-tab"],
  );
});

test("CR 041: an invalid repeat count or an unknown scenario fails before any window opens", () => {
  for (const value of ["0", "-1", "1.5", "ten", String(MAX_STRESS_REPEAT + 1), "1e2"]) {
    assert.throws(() => stressPlan({ STUDIO_STRESS_REPEAT: value }, AVAILABLE), /STUDIO_STRESS_REPEAT/u, value);
  }
  assert.throws(() => stressPlan({ STUDIO_STRESS_SCENARIOS: "table-tab,nope" }, AVAILABLE),
    /Unknown stress scenario\(s\) nope; available: table-tab, list-editor, flush-frontmatter-typed/u);
  assert.throws(() => stressPlan({}, []), /No stress scenario/u);
});

test("CR 043: each window runs only its own stress scenarios, and a filter may name either window", () => {
  const trusted = hostStressPlan({ STUDIO_STRESS_REPEAT: "3" }, "trusted");
  assert.deepEqual(trusted, { repeat: 3, scenarios: [...STRESS_SCENARIOS_BY_HOST.trusted] });
  assert.deepEqual(hostStressPlan({}, "untrusted"), { repeat: DEFAULT_STRESS_REPEAT, scenarios: ["untrusted-read-only"] });
  const filter = { STUDIO_STRESS_SCENARIOS: "untrusted-read-only,image-paste" };
  assert.deepEqual(hostStressPlan(filter, "trusted")?.scenarios, ["image-paste"]);
  assert.deepEqual(hostStressPlan(filter, "untrusted")?.scenarios, ["untrusted-read-only"]);
  assert.equal(hostStressPlan({ STUDIO_STRESS_SCENARIOS: "table-tab" }, "untrusted"), undefined);
  assert.throws(() => hostStressPlan({ STUDIO_STRESS_SCENARIOS: "nope" }, "untrusted"), /Unknown stress scenario\(s\) nope/u);
});

test("CR 043: every T2 real-window scenario is in the stress plan, and no name is listed twice", () => {
  const all = [...STRESS_SCENARIOS_BY_HOST.trusted, ...STRESS_SCENARIOS_BY_HOST.untrusted];
  assert.equal(new Set(all).size, all.length);
  for (const name of ["incoming-changes", "review-threads", "image-paste", "untrusted-read-only"]) {
    assert.ok(all.includes(name), name);
  }
});

test("CR 048: the slash menu scenario runs in the trusted window's stress plan", () => {
  assert.ok(STRESS_SCENARIOS_BY_HOST.trusted.includes("slash-menu"));
  assert.deepEqual(hostStressPlan({ STUDIO_STRESS_SCENARIOS: "slash-menu" }, "trusted")?.scenarios, ["slash-menu"]);
  assert.equal(hostStressPlan({ STUDIO_STRESS_SCENARIOS: "slash-menu" }, "untrusted"), undefined);
});

test("find in preview (cream and dark, with replace) runs in the trusted window's stress plan", () => {
  assert.ok(STRESS_SCENARIOS_BY_HOST.trusted.includes("find-in-preview"));
  assert.deepEqual(hostStressPlan({ STUDIO_STRESS_SCENARIOS: "find-in-preview" }, "trusted")?.scenarios, ["find-in-preview"]);
  assert.equal(hostStressPlan({ STUDIO_STRESS_SCENARIOS: "find-in-preview" }, "untrusted"), undefined);
});

// CR 454 changes the intent of the CR 425 test, at the owner's request: paste-url and drop-files
// were on demand only, they now run in every default round of the trusted window.
test("CR 454: paste-url and drop-files run in the default trusted plan, alone when named, never in the untrusted window", () => {
  const defaults = hostStressPlan({}, "trusted")?.scenarios ?? [];
  assert.deepEqual(defaults.slice(-2), ["paste-url", "drop-files"]);
  assert.equal(defaults.length, 21);
  for (const name of ["paste-url", "drop-files"]) assert.ok(STRESS_SCENARIOS_BY_HOST.trusted.includes(name), name);
  const alone = { STUDIO_STRESS_SCENARIOS: "paste-url,drop-files" };
  assert.deepEqual(hostStressPlan(alone, "trusted")?.scenarios, ["paste-url", "drop-files"]);
  assert.equal(hostStressPlan(alone, "untrusted"), undefined);
  assert.deepEqual(hostStressPlan({}, "untrusted")?.scenarios, ["untrusted-read-only"]);
  for (const name of STRESS_ON_DEMAND_SCENARIOS) assert.ok(!defaults.includes(name), name);
});

test("CR 453: table-insert-slash is on demand in the trusted window and never in the default plan", () => {
  assert.ok(STRESS_ON_DEMAND_SCENARIOS.includes("table-insert-slash"));
  const named = { STUDIO_STRESS_SCENARIOS: "table-insert-slash" };
  assert.deepEqual(hostStressPlan(named, "trusted")?.scenarios, ["table-insert-slash"]);
  assert.equal(hostStressPlan(named, "untrusted"), undefined);
  assert.ok(!(hostStressPlan({}, "trusted")?.scenarios ?? []).includes("table-insert-slash"));
  assert.ok(!STRESS_SCENARIOS_BY_HOST.trusted.includes("table-insert-slash"));
  assert.ok(!STRESS_SCENARIOS_BY_HOST.untrusted.includes("table-insert-slash"));
});

test("CR 464: diff-preview-scroll is on demand in the trusted window and never in the default plan", () => {
  assert.ok(STRESS_ON_DEMAND_SCENARIOS.includes("diff-preview-scroll"));
  const named = { STUDIO_STRESS_SCENARIOS: "diff-preview-scroll" };
  assert.deepEqual(hostStressPlan(named, "trusted")?.scenarios, ["diff-preview-scroll"]);
  assert.equal(hostStressPlan(named, "untrusted"), undefined);
  assert.ok(!(hostStressPlan({}, "trusted")?.scenarios ?? []).includes("diff-preview-scroll"));
  assert.ok(!STRESS_SCENARIOS_BY_HOST.trusted.includes("diff-preview-scroll"));
});

// CI runs the stress job as two shards on two runners: the scenarios are shared, never their rounds.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("the two stress shards of the default plan together are the unsharded plan, with no scenario twice", () => {
  const whole = hostStressPlan({}, "trusted");
  const one = hostStressPlan({ STUDIO_STRESS_SHARD: "1" }, "trusted");
  const two = hostStressPlan({ STUDIO_STRESS_SHARD: "2" }, "trusted");
  assert.ok(whole && one && two);
  assert.equal(whole.scenarios.length, 21);
  assert.equal(one.repeat, whole.repeat);
  assert.equal(two.repeat, whole.repeat);
  assert.equal(one.scenarios.length, 11);
  assert.equal(two.scenarios.length, 10);
  assert.deepEqual(one.scenarios, whole.scenarios.filter((_name, position) => position % 2 === 0));
  assert.deepEqual(two.scenarios, whole.scenarios.filter((_name, position) => position % 2 === 1));
  assert.equal(one.scenarios.filter((name) => two.scenarios.includes(name)).length, 0);
  assert.deepEqual([...one.scenarios, ...two.scenarios].sort((a, b) => whole.scenarios.indexOf(a) - whole.scenarios.indexOf(b)), whole.scenarios);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("the stress shards of a narrowed plan, on-demand names included, together are the narrowed plan", () => {
  const narrowed = "table-tab,slash-menu,diff-preview-scroll,image-paste,table-insert-slash";
  const environment = { STUDIO_STRESS_SCENARIOS: narrowed, STUDIO_STRESS_REPEAT: "7" };
  const whole = hostStressPlan(environment, "trusted");
  const one = hostStressPlan({ ...environment, STUDIO_STRESS_SHARD: "1" }, "trusted");
  const two = hostStressPlan({ ...environment, STUDIO_STRESS_SHARD: "2" }, "trusted");
  assert.deepEqual(whole, { repeat: 7, scenarios: ["table-tab", "slash-menu", "diff-preview-scroll", "image-paste", "table-insert-slash"] });
  assert.deepEqual(one, { repeat: 7, scenarios: ["table-tab", "diff-preview-scroll", "table-insert-slash"] });
  assert.deepEqual(two, { repeat: 7, scenarios: ["slash-menu", "image-paste"] });
  // The untrusted scenario takes no position in the trusted plan.
  const mixed = { STUDIO_STRESS_SCENARIOS: "untrusted-read-only,table-tab,slash-menu" };
  assert.deepEqual(hostStressPlan({ ...mixed, STUDIO_STRESS_SHARD: "1" }, "trusted")?.scenarios, ["table-tab"]);
  assert.deepEqual(hostStressPlan({ ...mixed, STUDIO_STRESS_SHARD: "2" }, "trusted")?.scenarios, ["slash-menu"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("the Restricted Mode stress window belongs to shard 2 only", () => {
  assert.equal(hostStressPlan({ STUDIO_STRESS_SHARD: "1" }, "untrusted"), undefined);
  assert.deepEqual(hostStressPlan({ STUDIO_STRESS_SHARD: "2" }, "untrusted"), { repeat: DEFAULT_STRESS_REPEAT, scenarios: ["untrusted-read-only"] });
  assert.deepEqual(hostStressPlan({ STUDIO_STRESS_SHARD: "" }, "untrusted"), { repeat: DEFAULT_STRESS_REPEAT, scenarios: ["untrusted-read-only"] });
  // Shard 1 of a plan that names only the untrusted scenario has nothing to run in either window.
  const only = { STUDIO_STRESS_SCENARIOS: "untrusted-read-only", STUDIO_STRESS_SHARD: "1" };
  assert.equal(hostStressPlan(only, "trusted"), undefined);
  assert.equal(hostStressPlan(only, "untrusted"), undefined);
  // A one-scenario narrowed plan: shard 1 has it, shard 2 has an empty trusted window.
  const single = { STUDIO_STRESS_SCENARIOS: "slash-menu" };
  assert.deepEqual(hostStressPlan({ ...single, STUDIO_STRESS_SHARD: "1" }, "trusted")?.scenarios, ["slash-menu"]);
  assert.equal(hostStressPlan({ ...single, STUDIO_STRESS_SHARD: "2" }, "trusted"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
test("an invalid STUDIO_STRESS_SHARD fails before any window opens, naming the variable", () => {
  for (const value of ["0", "3", "one", "1.5", "1,2", "-1"]) {
    for (const host of ["trusted", "untrusted"] as const) {
      assert.throws(() => hostStressPlan({ STUDIO_STRESS_SHARD: value }, host), /STUDIO_STRESS_SHARD must be 1 or 2 \(or empty\)/u, `${host} ${value}`);
    }
  }
});

test("each stress shard keeps the default rounds, and its launch deadline is at most the unsharded one", () => {
  const stress = { STUDIO_REAL_INPUT_SCENARIO: "stress" };
  const whole = launchDeadlineMs(stress);
  for (const shard of ["1", "2"]) {
    assert.ok(launchDeadlineMs({ ...stress, STUDIO_STRESS_SHARD: shard }) <= whole, shard);
    assert.equal(stressDeadlinePlan({ ...stress, STUDIO_STRESS_SHARD: shard }).repeat, DEFAULT_STRESS_REPEAT);
  }
  // A shard's deadline is computed from its own scenarios and is not capped.
  assert.equal(launchDeadlineMs({ ...stress, STUDIO_STRESS_SHARD: "1" }), stressLaunchDeadlineMs(DEFAULT_STRESS_REPEAT, 11));
  assert.equal(launchDeadlineMs({ ...stress, STUDIO_STRESS_SHARD: "2" }), stressLaunchDeadlineMs(DEFAULT_STRESS_REPEAT, 10));
  assert.ok(stressLaunchDeadlineMs(DEFAULT_STRESS_REPEAT, 11) < STRESS_DEADLINE_CEILING_MS);
});

// CR 553: each round of "reverse-migration" is a VS Code launch of its own, on demand (CI run 47306965721).
test("the reverse-migration rounds are selected by name and absent from the default plan", () => {
  assert.deepEqual(STRESS_ON_DEMAND_LAUNCHES, ["reverse-migration"]);
  const named = { STUDIO_STRESS_SCENARIOS: "reverse-migration", STUDIO_STRESS_REPEAT: "30" };
  assert.equal(reverseMigrationStressRounds(named), 30);
  assert.equal(reverseMigrationStressRounds({ STUDIO_STRESS_SCENARIOS: "reverse-migration" }), DEFAULT_STRESS_REPEAT);
  for (const unnamed of [{}, { STUDIO_STRESS_SCENARIOS: "" }, { STUDIO_STRESS_SCENARIOS: "table-tab" }]) {
    assert.equal(reverseMigrationStressRounds(unnamed), undefined, JSON.stringify(unnamed));
  }
  for (const host of ["trusted", "untrusted"] as const) {
    // Neither window runs it, alone or by default; beside another name the window keeps its own.
    assert.equal(hostStressPlan(named, host), undefined, host);
    assert.ok(!(hostStressPlan({}, host)?.scenarios ?? []).includes("reverse-migration"), host);
  }
  const mixed = { STUDIO_STRESS_SCENARIOS: "reverse-migration,table-tab,slash-menu", STUDIO_STRESS_REPEAT: "3" };
  assert.deepEqual(hostStressPlan({ ...mixed, STUDIO_STRESS_SHARD: "1" }, "trusted")?.scenarios, ["table-tab"]);
  assert.deepEqual(hostStressPlan({ ...mixed, STUDIO_STRESS_SHARD: "2" }, "trusted")?.scenarios, ["slash-menu"]);
  assert.equal(reverseMigrationStressRounds(mixed), 3);
});

test("all the reverse-migration rounds run in shard 1, or in a run with no shard", () => {
  const named = { STUDIO_STRESS_SCENARIOS: "reverse-migration", STUDIO_STRESS_REPEAT: "30" };
  assert.equal(reverseMigrationStressRounds({ ...named, STUDIO_STRESS_SHARD: "1" }), 30);
  assert.equal(reverseMigrationStressRounds({ ...named, STUDIO_STRESS_SHARD: "" }), 30);
  assert.equal(reverseMigrationStressRounds({ ...named, STUDIO_STRESS_SHARD: "2" }), undefined);
  assert.throws(() => reverseMigrationStressRounds({ ...named, STUDIO_STRESS_SHARD: "3" }), /STUDIO_STRESS_SHARD/u);
});

test("an unknown stress name lists reverse-migration among the available names", () => {
  assert.throws(() => hostStressPlan({ STUDIO_STRESS_SCENARIOS: "reverse-migraton" }, "trusted"),
    /Unknown stress scenario\(s\) reverse-migraton; available: .*\breverse-migration\b/u);
});
