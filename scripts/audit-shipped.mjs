/**
 * The audit of what ships, a step of `just audit`: the advisories of every npm package whose code is in
 * the VSIX, the embed package or the Copilot canvas plugin, development dependencies included.
 *
 * It builds the three from the current sources, each build writing its list (`out/reports/shipped/`,
 * `scripts/shipped-list.mjs`), checks that the lists account for every JavaScript file the builds
 * wrote, runs `npm audit --json` on the whole project and judges each advisory against the lists. An
 * advisory on a package version that does not ship can be recorded, with the reason, in
 * `scripts/audit-exceptions.json`; a record never hides a new high or critical one.
 *
 *     node scripts/audit-shipped.mjs
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import semver from "semver";

import { spawnNpm } from "./embed-package.mjs";
import { isJavaScript, PAGE_FOLDER, SHIPPED_FOLDER } from "./shipped-list.mjs";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));

export const RECORDS = "scripts/audit-exceptions.json";

/**
 * The three things that ship, in the order of their builds: the name a message gives, the build that
 * writes its list and the folders that build writes its JavaScript in.
 */
export const TARGETS = [
  { id: "vsix", label: "VSIX", script: "esbuild.mjs", folders: ["out/bundle"] },
  { id: "embed", label: "embed package", script: "scripts/embed-package.mjs", folders: ["out/embed/package", PAGE_FOLDER] },
  {
    id: "canvas",
    label: "Copilot canvas plugin",
    script: "scripts/copilot-canvas.mjs",
    folders: ["com.github.copilot/extensions/markdown-studio/build", PAGE_FOLDER],
  },
];

/** A pre-release counts as inside a range that spans it, and npm's loose version forms are read. */
const SEMVER = { includePrerelease: true, loose: true };
const SEVERITIES = ["info", "low", "moderate", "high", "critical"];
/** The severities that are only printed; any other, high, critical or unknown, fails. */
const PRINTED = new Set(["info", "low", "moderate"]);

export class AuditError extends Error {}

/** The JavaScript files under a folder, relative to the root with `/`; none when it is missing. */
function javaScriptFiles(root, folder) {
  const directory = path.join(root, folder);
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && isJavaScript(entry.name))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-052
/**
 * The list a build wrote for one target; throws when there is none, or when a JavaScript file of the
 * target's folders is accounted for by no recorded build.
 *
 * @param {string} root
 * @param {(typeof TARGETS)[number]} target
 * @returns {{ label: string; packages: { name: string; version: string }[] }}
 */
export function readShippedList(root, target) {
  const file = path.join(root, SHIPPED_FOLDER, `${target.id}.json`);
  if (!existsSync(file)) {
    throw new AuditError(`${target.script} wrote no list of the ${target.label}: ${SHIPPED_FOLDER}/${target.id}.json is missing`);
  }
  const list = JSON.parse(readFileSync(file, "utf8"));
  const accounted = new Set(list.files);
  const unaccounted = target.folders.flatMap((folder) => javaScriptFiles(root, folder)).filter((name) => !accounted.has(name)).sort();
  if (unaccounted.length > 0) {
    throw new AuditError(
      `no recorded build of the ${target.label} accounts for ${unaccounted.join(", ")}: its build (${target.script}) has to add the metafile of the build that writes it to the list`,
    );
  }
  return { label: target.label, packages: list.packages };
}

/**
 * The records of the advisories that do not apply to what ships: one advisory, one version of one
 * package and the reason it does not ship.
 *
 * @param {string} text the records file
 * @returns {{ advisory: string; package: string; version: string; reason: string }[]}
 */
export function parseRecords(text) {
  const records = JSON.parse(text);
  if (!Array.isArray(records)) throw new AuditError(`${RECORDS}: a list of records is expected`);
  records.forEach((record, index) => {
    const wrong = [
      !/^GHSA(-[0-9a-z]{4}){3}$/u.test(record?.advisory) && "advisory (one GHSA-xxxx-xxxx-xxxx)",
      !(typeof record?.package === "string" && /^(@[^/*]+\/)?[^/*@]+$/u.test(record.package)) && "package (one package name)",
      semver.valid(record?.version) !== record?.version && "version (one exact version)",
      !(typeof record?.reason === "string" && record.reason.trim() !== "") && "reason (why it does not ship)",
    ].filter(Boolean);
    if (wrong.length > 0) throw new AuditError(`${RECORDS}: record ${index + 1} needs ${wrong.join(", ")}`);
  });
  return records;
}

/**
 * The report of `npm audit --json`; throws when npm gave none, as when the registry does not answer.
 *
 * @param {string} stdout
 * @param {string} [stderr]
 */
export function parseReport(stdout, stderr = "") {
  let report;
  try {
    report = JSON.parse(stdout);
  } catch {
    report = undefined;
  }
  if (report?.auditReportVersion !== 2 || typeof report.vulnerabilities !== "object" || report.vulnerabilities === null) {
    const reason = report?.error?.summary || report?.message || stderr.trim() || stdout.trim() || "npm audit printed nothing";
    throw new AuditError(`the audit did not run: ${reason}`);
  }
  return report;
}

/**
 * The installed versions of each package of a lock file, nested installs included.
 *
 * @param {{ packages: Record<string, { name?: string; version?: string }> }} lock
 * @returns {Map<string, Set<string>>}
 */
export function lockedVersions(lock) {
  const versions = new Map();
  for (const [key, entry] of Object.entries(lock.packages)) {
    const found = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/u.exec(key);
    if (!found || !entry.version) continue;
    const name = entry.name ?? found[1];
    versions.set(name, (versions.get(name) ?? new Set()).add(entry.version));
  }
  return versions;
}

const rank = (severity) => {
  const index = SEVERITIES.indexOf(severity);
  return index < 0 ? SEVERITIES.length : index;
};

/**
 * The advisories of a report, one per package and advisory with all its ranges: the `via` objects of
 * a vulnerability are its own advisories, the strings only name the dependency that carries one.
 */
function advisoriesOf(report) {
  const advisories = new Map();
  for (const { via } of Object.values(report.vulnerabilities)) {
    for (const item of via.filter((entry) => typeof entry === "object")) {
      const id = String(item.url ?? "").split("/").pop() || String(item.source);
      const key = `${item.name}@${id}`;
      const found = advisories.get(key) ?? { id, name: item.name, url: item.url, title: item.title, severity: item.severity, ranges: new Set() };
      if (rank(item.severity) > rank(found.severity)) found.severity = item.severity;
      found.ranges.add(item.range);
      advisories.set(key, found);
    }
  }
  return [...advisories.values()].sort((a, b) => `${a.name}@${a.id}`.localeCompare(`${b.name}@${b.id}`, "en"));
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-052
/**
 * Judges each advisory of the report against what ships and the records.
 *
 * @param {object} input
 * @param {ReturnType<typeof parseReport>} input.report
 * @param {{ label: string; packages: { name: string; version: string }[] }[]} input.lists of the targets
 * @param {Map<string, Set<string>>} input.installed
 * @param {ReturnType<typeof parseRecords>} input.records
 * @returns {{ failures: string[]; notes: string[] }} one line each
 */
export function judge({ report, lists, installed, records }) {
  const failures = [];
  const notes = [];
  const matched = new Set();
  /** name → version → the targets it ships in */
  const shipped = new Map();
  for (const { label, packages } of lists) {
    for (const { name, version } of packages) {
      const versions = shipped.get(name) ?? shipped.set(name, new Map()).get(name);
      versions.set(version, [...(versions.get(version) ?? []), label]);
    }
  }
  const recordedPackages = new Set(records.map((record) => record.package));

  for (const { id, name, url, title, severity, ranges } of advisoriesOf(report)) {
    const about = `${severity} advisory ${id} (${url}, ${title})`;
    const blocking = !PRINTED.has(severity);
    const own = records.filter((record) => record.advisory === id && record.package === name);
    const readable = [...ranges].filter((range) => semver.validRange(range, SEMVER) !== null);
    for (const range of ranges) {
      if (!readable.includes(range)) failures.push(`${about} on ${name}: semver cannot read its range "${range}"`);
    }
    const versions = [...new Set([...(installed.get(name) ?? []), ...(shipped.get(name)?.keys() ?? [])])].sort();
    for (const version of versions) {
      if (semver.valid(version, SEMVER) === null) failures.push(`${about}: semver cannot read the version "${version}" of ${name}`);
    }
    const affected = versions.filter((version) => readable.some((range) => semver.satisfies(version, range, SEMVER)));
    if (affected.length > 0 || readable.length < ranges.size) for (const record of own) matched.add(record);

    let unrecorded = false;
    for (const version of affected) {
      const item = `${name}@${version}`;
      const where = shipped.get(name)?.get(version);
      const record = own.find((entry) => entry.version === version);
      if (where) {
        (blocking ? failures : notes).push(`${about} on ${item}, which ships in the ${where.join(", ")}`);
        if (record) {
          failures.push(`${RECORDS}: the record of ${id} for ${item} is false, ${item} ships in the ${where.join(", ")}: remove the record`);
        }
      } else if (record) {
        notes.push(`${about} on ${item}, which does not ship, recorded: ${record.reason}`);
      } else if (own.length > 0) {
        unrecorded = true;
        failures.push(
          `${RECORDS}: the record of ${id} names ${own.map((entry) => `${name}@${entry.version}`).join(", ")}, but the advisory also applies to ${item}, which does not ship: write ${version} in a record with its reason`,
        );
      } else if (blocking && recordedPackages.has(name)) {
        failures.push(`${about} on ${item}, which does not ship: a new advisory on a recorded package; fix it, or record it in ${RECORDS}`);
      } else {
        notes.push(`${about} on ${item}, which does not ship, not recorded`);
      }
    }
    if (!unrecorded && affected.length > 0) {
      for (const record of own.filter((entry) => !affected.includes(entry.version))) {
        failures.push(
          `${RECORDS}: the record of ${id} for ${name}@${record.version} is no longer right, the advisory applies to ${affected.join(", ")} of ${name}: correct or remove the record`,
        );
      }
    }
  }
  for (const record of records.filter((entry) => !matched.has(entry))) {
    notes.push(`${RECORDS}: the record of ${record.advisory} for ${record.package}@${record.version} matches no advisory any more: remove it with the next change of the file`);
  }
  return { failures, notes };
}

/**
 * Builds the three targets from the current sources and returns their lists. `out/bundle/` is removed
 * first: the VSIX build leaves what an earlier build wrote there, and only the files of this one count.
 *
 * @param {string} root
 */
function buildLists(root) {
  for (const folder of ["out/bundle", SHIPPED_FOLDER]) rmSync(path.join(root, folder), { recursive: true, force: true });
  for (const { script, label } of TARGETS) {
    console.log(`audit of what ships: building the ${label} (${script})`);
    const run = spawnSync(process.execPath, [path.join(root, script)], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
    if (run.error) throw run.error;
    if (run.status !== 0) throw new AuditError(`the audit did not run: ${script} failed:\n${run.stdout}${run.stderr}`);
  }
  return TARGETS.map((target) => readShippedList(root, target));
}

/** Builds, asks the registry and judges; returns the number of failures. */
export function runAudit(root = repositoryRoot) {
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const records = parseRecords(read(RECORDS));
  const lists = buildLists(root);
  const run = spawnNpm(["audit", "--json", "--include=dev", "--registry=https://registry.npmjs.org/"], { cwd: root, maxBuffer: 1 << 28 });
  if (run.error) throw new AuditError(`the audit did not run: ${run.error.message}`);
  // npm exits with a non-zero code when it has advisories too: the report says which it is.
  const report = parseReport(run.stdout, run.stderr);
  const installed = lockedVersions(JSON.parse(read("package-lock.json")));

  const { failures, notes } = judge({ report, lists, installed, records });
  console.log(`audit of what ships: ${lists.map((list) => `${list.label} ${list.packages.length} packages`).join(", ")}`);
  for (const note of notes) console.log(`  ${note}`);
  if (failures.length > 0) {
    console.error(`audit of what ships: failed\n${failures.map((line) => `  ${line}`).join("\n")}`);
  } else {
    console.log("audit of what ships: passed");
  }
  return failures.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runAudit() > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof AuditError ? error.message : error);
    process.exitCode = 1;
  }
}
