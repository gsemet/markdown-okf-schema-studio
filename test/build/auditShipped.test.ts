/**
 * The audit of what ships (`scripts/audit-shipped.mjs`, a step of `just audit`): the list step on
 * temporary folders and the judgement on prepared npm reports and lists. No build and no registry.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

const root = path.resolve(__dirname, "../../..");

interface Package { name: string; version: string }
interface Target { id: string; label: string; script: string; folders: string[] }
interface List { label: string; packages: Package[] }
interface Record_ { advisory: string; package: string; version: string; reason: string }
interface Judged { failures: string[]; notes: string[] }
interface Via { source: number; name: string; dependency: string; title: string; url: string; severity: string; range: string }
interface Report { auditReportVersion: number; vulnerabilities: Record<string, { name: string; via: (Via | string)[] }> }

const audit = require(path.join(root, "scripts", "audit-shipped.mjs")) as {
  TARGETS: Target[];
  readShippedList(folder: string, target: Target): List;
  parseRecords(text: string): Record_[];
  parseReport(stdout: string, stderr?: string): Report;
  lockedVersions(lock: { packages: Record<string, { name?: string; version?: string }> }): Map<string, Set<string>>;
  judge(input: { report: Report; lists: List[]; installed: Map<string, Set<string>>; records: Record_[] }): Judged;
};
const { writeShippedList } = require(path.join(root, "scripts", "shipped-list.mjs")) as {
  writeShippedList(target: string, built: { files: string[]; packages: Package[]; root: string }): void;
};

function folderWith(t: TestContext, files: string[]): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "audit-shipped-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), "export {};\n");
  }
  return folder;
}

const HIGH = "GHSA-aaaa-bbbb-cccc";
const OTHER = "GHSA-dddd-eeee-ffff";

const via = (name: string, id: string, severity: string, range: string): Via =>
  ({ source: 1, name, dependency: name, title: `title of ${id}`, url: `https://github.com/advisories/${id}`, severity, range });

/** The report npm gives for these advisories, each package with the dependents that only name it. */
function reportOf(advisories: Via[], dependents: Record<string, string[]> = {}): Report {
  const vulnerabilities: Report["vulnerabilities"] = {};
  for (const item of advisories) {
    vulnerabilities[item.name] ??= { name: item.name, via: [] };
    vulnerabilities[item.name].via.push(item);
  }
  for (const [name, names] of Object.entries(dependents)) vulnerabilities[name] = { name, via: names };
  return { auditReportVersion: 2, vulnerabilities };
}

/** The lists of the three targets, each with the packages given for it. */
const listsOf = (vsix: Package[] = [], embed: Package[] = [], canvas: Package[] = []): List[] => [
  { label: "VSIX", packages: vsix },
  { label: "embed package", packages: embed },
  { label: "Copilot canvas plugin", packages: canvas },
];

const installedOf = (...items: Package[]): Map<string, Set<string>> => {
  const installed = new Map<string, Set<string>>();
  for (const { name, version } of items) installed.set(name, (installed.get(name) ?? new Set()).add(version));
  return installed;
};

const recordOf = (advisory: string, name: string, version: string): Record_ =>
  ({ advisory, package: name, version, reason: "only the tools use it" });

const OLD: Package = { name: "lib", version: "4.17.21" };
const NEW: Package = { name: "lib", version: "4.17.22" };

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S2
test("a JavaScript file that no recorded build accounts for fails the list step of each target and is named", (t) => {
  for (const target of audit.TARGETS) {
    for (const folder of target.folders) {
      const listed = `${folder}/listed.js`;
      const extra = `${folder}/nested/extra.cjs`;
      const where = folderWith(t, [listed, `${folder}/styles.css`]);
      writeShippedList(target.id, { files: [listed], packages: [OLD], root: where });
      assert.deepEqual(audit.readShippedList(where, target), { label: target.label, packages: [OLD] });

      fs.mkdirSync(path.join(where, folder, "nested"), { recursive: true });
      fs.writeFileSync(path.join(where, extra), "export {};\n");
      assert.throws(() => audit.readShippedList(where, target), (error: Error) =>
        error.message.includes(extra) && error.message.includes(target.label) && !error.message.includes(listed));
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S2
test("a target whose build wrote no list fails, and the lists leave out the vendored draw.io viewer", (t) => {
  const [vsix] = audit.TARGETS;
  const where = folderWith(t, []);
  assert.throws(() => audit.readShippedList(where, vsix), /wrote no list of the VSIX/u);
  writeShippedList(vsix.id, { files: [], packages: [NEW, OLD, { name: "draw.io", version: "v1" }, OLD], root: where });
  assert.deepEqual(audit.readShippedList(where, vsix).packages, [OLD, NEW]);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("a high or critical advisory on a shipped version fails, recorded or not, and says where it ships", () => {
  for (const severity of ["high", "critical"]) {
    const input = {
      report: reportOf([via("lib", HIGH, severity, "<=4.17.21")]),
      lists: listsOf([OLD], [], [OLD]),
      installed: installedOf(OLD),
    };
    const unrecorded = audit.judge({ ...input, records: [] });
    assert.equal(unrecorded.failures.length, 1);
    for (const part of [severity, HIGH, `https://github.com/advisories/${HIGH}`, "lib@4.17.21", "ships in the VSIX, Copilot canvas plugin"]) {
      assert.ok(unrecorded.failures[0].includes(part), `${part} in ${unrecorded.failures[0]}`);
    }
    const recorded = audit.judge({ ...input, records: [recordOf(HIGH, "lib", "4.17.21")] });
    assert.ok(recorded.failures.length === 2 && recorded.failures.some((line) => line.includes("is false")), recorded.failures.join("\n"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S4
test("an advisory below high on a shipped version is printed and passes", () => {
  for (const severity of ["info", "low", "moderate"]) {
    const found = audit.judge({
      report: reportOf([via("lib", HIGH, severity, "<=4.17.21")]),
      lists: listsOf([OLD]),
      installed: installedOf(OLD),
      records: [],
    });
    assert.deepEqual(found.failures, []);
    assert.ok(found.notes.length === 1 && found.notes[0].includes("ships in the VSIX"), found.notes.join("\n"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S4
test("a recorded advisory on a version that does not ship is printed as recorded and passes", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", "<=4.17.21")]),
    lists: listsOf([NEW]),
    installed: installedOf(OLD, NEW),
    records: [recordOf(HIGH, "lib", "4.17.21")],
  });
  assert.deepEqual(found.failures, []);
  assert.ok(found.notes.length === 1 && found.notes[0].includes("does not ship, recorded: only the tools use it"), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S5
test("a new high or critical advisory on a recorded package that does not ship fails", () => {
  for (const severity of ["high", "critical", "unheard-of"]) {
    const found = audit.judge({
      report: reportOf([via("lib", HIGH, "moderate", "<=4.17.21"), via("lib", OTHER, severity, "<=4.17.21")]),
      lists: listsOf(),
      installed: installedOf(OLD),
      records: [recordOf(HIGH, "lib", "4.17.21")],
    });
    assert.equal(found.failures.length, 1, found.failures.join("\n"));
    assert.ok(found.failures[0].includes(OTHER) && found.failures[0].includes("a new advisory on a recorded package"), found.failures[0]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S4
test("a new advisory below high on a recorded package that does not ship is printed and passes", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", "<=4.17.21"), via("lib", OTHER, "moderate", "<=4.17.21")]),
    lists: listsOf(),
    installed: installedOf(OLD),
    records: [recordOf(HIGH, "lib", "4.17.21")],
  });
  assert.deepEqual(found.failures, []);
  assert.ok(found.notes.some((line) => line.includes(OTHER) && line.includes("not recorded")), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S5
test("a recorded package that changed version to another affected one fails until the record names it", () => {
  for (const severity of ["moderate", "high"]) {
    const input = {
      report: reportOf([via("lib", HIGH, severity, "<=4.17.22")]),
      lists: listsOf(),
      installed: installedOf(NEW),
    };
    const stale = audit.judge({ ...input, records: [recordOf(HIGH, "lib", "4.17.21")] });
    assert.equal(stale.failures.length, 1, stale.failures.join("\n"));
    for (const part of [HIGH, "lib@4.17.21", "lib@4.17.22", "scripts/audit-exceptions.json"]) {
      assert.ok(stale.failures[0].includes(part), `${part} in ${stale.failures[0]}`);
    }
    assert.deepEqual(audit.judge({ ...input, records: [recordOf(HIGH, "lib", "4.17.22")] }).failures, []);
    // The record of the version that is gone, left beside the new one, is not right either.
    const both = audit.judge({ ...input, records: [recordOf(HIGH, "lib", "4.17.21"), recordOf(HIGH, "lib", "4.17.22")] });
    assert.ok(both.failures.length === 1 && both.failures[0].includes("is no longer right"), both.failures.join("\n"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S5
test("a record whose advisory applies to a package version that now ships fails as a false proof", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "moderate", "<=4.17.21")]),
    lists: listsOf([], [OLD]),
    installed: installedOf(OLD),
    records: [recordOf(HIGH, "lib", "4.17.21")],
  });
  assert.equal(found.failures.length, 1, found.failures.join("\n"));
  assert.ok(found.failures[0].includes("is false") && found.failures[0].includes("embed package"), found.failures[0]);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S4
test("an advisory on a package that neither ships nor has a record is printed and passes, at any severity", () => {
  const found = audit.judge({
    report: reportOf([via("tool", HIGH, "critical", "*")]),
    lists: listsOf([OLD]),
    installed: installedOf(OLD, { name: "tool", version: "1.0.0" }),
    records: [],
  });
  assert.deepEqual(found.failures, []);
  assert.ok(found.notes.length === 1 && found.notes[0].includes("tool@1.0.0, which does not ship, not recorded"), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S4
test("a record that matches no advisory any more is printed and passes", () => {
  const found = audit.judge({
    report: reportOf([]),
    lists: listsOf(),
    installed: installedOf(NEW),
    records: [recordOf(HIGH, "lib", "4.17.21")],
  });
  assert.deepEqual(found.failures, []);
  assert.ok(found.notes.length === 1 && found.notes[0].includes("matches no advisory any more"), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("a package listed only through a dependency has no advisory of its own", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", "<=4.17.21")], { parent: ["lib"] }),
    lists: listsOf([{ name: "parent", version: "1.0.0" }, NEW]),
    installed: installedOf(NEW, { name: "parent", version: "1.0.0" }),
    records: [],
  });
  assert.deepEqual(found.failures, []);
  assert.ok(!found.notes.some((line) => line.includes("parent@")), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("of two versions of a package, the shipped one is judged as shipped and the other one as not", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", "<=4.17.22")]),
    lists: listsOf([NEW]),
    installed: installedOf(OLD, NEW),
    records: [],
  });
  assert.equal(found.failures.length, 1, found.failures.join("\n"));
  assert.ok(found.failures[0].includes("lib@4.17.22, which ships"), found.failures[0]);
  assert.ok(found.notes.some((line) => line.includes("lib@4.17.21, which does not ship")), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("an advisory with one range per release line is matched against each of them", () => {
  const shipped = [{ name: "lib", version: "1.2.0" }, { name: "lib", version: "3.1.0" }, { name: "lib", version: "2.0.0" }];
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", ">=1.0.0 <1.5.0"), via("lib", HIGH, "high", ">=3.0.0 <3.2.0")]),
    lists: listsOf(shipped),
    installed: installedOf(...shipped),
    records: [],
  });
  assert.deepEqual(found.failures.map((line) => /lib@[0-9.]+/u.exec(line)?.[0]).sort(), ["lib@1.2.0", "lib@3.1.0"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("an installed pre-release inside a range is affected", () => {
  const item = { name: "lib", version: "4.17.22-beta.1" };
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "high", "<4.18.0")]),
    lists: listsOf([item]),
    installed: installedOf(item),
    records: [],
  });
  assert.ok(found.failures.length === 1 && found.failures[0].includes("lib@4.17.22-beta.1"), found.failures.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S6
test("a range that semver cannot read fails and names the advisory and the range", () => {
  const found = audit.judge({
    report: reportOf([via("lib", HIGH, "low", "not a range")]),
    lists: listsOf(),
    installed: installedOf(OLD),
    records: [recordOf(HIGH, "lib", "4.17.21")],
  });
  assert.equal(found.failures.length, 1, found.failures.join("\n"));
  assert.ok(found.failures[0].includes(HIGH) && found.failures[0].includes("\"not a range\""), found.failures[0]);
  assert.ok(!found.notes.some((line) => line.includes("matches no advisory")), found.notes.join("\n"));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S6
test("a registry that gives no usable answer says that the audit did not run", () => {
  // What npm prints when the registry refuses the connection.
  const refused = JSON.stringify({ message: "request to the registry failed, reason: connect ECONNREFUSED", error: { summary: "", detail: "" } });
  assert.throws(() => audit.parseReport(refused), /the audit did not run: request to the registry failed/u);
  assert.throws(() => audit.parseReport("", "npm error network"), /the audit did not run: npm error network/u);
  assert.throws(() => audit.parseReport("<html>"), /the audit did not run/u);
  assert.throws(() => audit.parseReport(JSON.stringify({ auditReportVersion: 2 })), /the audit did not run/u);
  assert.deepEqual(audit.parseReport(JSON.stringify(reportOf([]))), reportOf([]));
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S5
test("a record names one advisory, one version of one package and its reason", () => {
  const good = recordOf(HIGH, "@scope/lib", "1.0.0");
  assert.deepEqual(audit.parseRecords(JSON.stringify([good])), [good]);
  for (const wrong of [
    { ...good, package: "*" },
    { ...good, package: "@scope/*" },
    { ...good, version: undefined },
    { ...good, version: "^1.0.0" },
    { ...good, advisory: "*" },
    { ...good, reason: " " },
  ]) {
    assert.throws(() => audit.parseRecords(JSON.stringify([wrong])), /audit-exceptions\.json: record 1 needs/u, JSON.stringify(wrong));
  }
  assert.throws(() => audit.parseRecords("{}"), /a list of records/u);
  assert.ok(audit.parseRecords(fs.readFileSync(path.join(root, "scripts", "audit-exceptions.json"), "utf8")).length > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-052#S3
test("the installed versions of a package include its nested installs and aliases", () => {
  const installed = audit.lockedVersions({
    packages: {
      "": { name: "root", version: "1.0.0" },
      "node_modules/lib": { version: "4.17.21" },
      "node_modules/a/node_modules/lib": { version: "4.17.22" },
      "node_modules/@scope/b": { version: "2.0.0" },
      "node_modules/alias": { name: "lib", version: "3.0.0" },
      "node_modules/link": {},
    },
  });
  assert.deepEqual([...installed.keys()].sort(), ["@scope/b", "lib"]);
  assert.deepEqual([...installed.get("lib") ?? []].sort(), ["3.0.0", "4.17.21", "4.17.22"]);
});
