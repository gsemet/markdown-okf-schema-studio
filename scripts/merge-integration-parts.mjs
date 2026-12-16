// Merges the three parts of the integration stage into the tree and the manifest a full run writes.
// `just ci-report` calls it before `review:finish` and `e2e-campaign.mjs report`, which read
// out/reports/e2e/integration-manifest.json.
//
//   node scripts/merge-integration-parts.mjs
//
// CI runs `just ci-integration 1`, `2` and `3` in the jobs `integration (1)`, `integration (2)` and
// `integration (3)` (the first trusted launch, the second one, and every other launch). The report job downloads every `e2e-integration-<part>-attempt-<n>` artifact
// into its own folder of out/ci-artifacts/integration/ (never merged: "Re-run failed jobs" leaves
// several attempts of a part). download-artifact extracts a single matching artifact straight into
// that folder instead: its part then comes from the `part` field of its integration manifest. Both
// layouts are read, and each part's newest attempt wins even when it holds no report: an older
// attempt never stands in for it, and the merged manifest then says `failed` and names the part.
//
// The tree of each kept part is copied into out/reports/, except its integration manifest and its
// campaign file, which are written once for the whole run: the manifest as a full run writes it (scope
// `all`, no part; `passed` only when the three parts are present and passed; the earliest start and the
// latest end), the campaign file and the campaign fields of the manifest aligned on the earliest part
// (as test/visual/merge_parts.py does for the visual parts) when the run id is pinned by
// STUDIO_E2E_RUN_ID. Only the process list of `just ci-hang-dump` is written by every part: the merged
// tree keeps the first part's copy. Without any download (a local ci-report) nothing changes.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const downloads = path.join(process.cwd(), "out", "ci-artifacts", "integration");
const reports = path.join(process.cwd(), "out", "reports");
const ARTIFACT = /^e2e-integration-(?<part>[123])-attempt-(?<attempt>\d+)$/u;
const PARTS = ["1", "2", "3"];
const MANIFEST = "e2e/integration-manifest.json";
const CAMPAIGN = "e2e/campaign-integration.json";
/** Written by every part (`just ci-hang-dump` appends to it): diagnostics only, one copy is kept. */
const SHARED = new Set(["e2e/hang-dumps/post-step/ps.txt"]);

function folders(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

function readJson(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
  } catch {
    return undefined;
  }
}

/** Where each part's reports come from: `{ part, root, origin }`, root being the `out/reports/` of the artifact. */
function newestAttempts() {
  const newest = new Map();
  for (const name of folders(downloads)) {
    const artifact = ARTIFACT.exec(name)?.groups;
    if (!artifact) continue;
    const attempt = Number(artifact.attempt);
    if (newest.has(artifact.part) && newest.get(artifact.part).attempt > attempt) continue;
    newest.set(artifact.part, { part: artifact.part, attempt, root: path.join(downloads, name), origin: `attempt ${attempt} (${name})` });
  }
  if (newest.size > 0) return [...newest.values()].sort((a, b) => a.part.localeCompare(b.part));
  if (!existsSync(path.join(downloads, "e2e"))) return [];
  const part = readJson(path.join(downloads, MANIFEST))?.part;
  return [{ part: PARTS.includes(part) ? part : undefined, root: downloads, origin: "the only downloaded artifact" }];
}

const instant = (value) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? Date.parse(value) : Number.NaN);
const earliestOf = (values) => values.filter((value) => !Number.isNaN(instant(value))).sort((a, b) => instant(a) - instant(b))[0];
const latestOf = (values) => values.filter((value) => !Number.isNaN(instant(value))).sort((a, b) => instant(b) - instant(a))[0];

/** What is wrong with each part, as text naming it; the parts found are `kept`. */
function problems(kept) {
  const found = [];
  for (const part of PARTS) {
    const entry = kept.find((candidate) => candidate.part === part);
    if (!entry) found.push(`integration part ${part} is missing (its artifact was not downloaded)`);
    else if (!entry.manifest) found.push(`integration part ${part} holds no integration manifest (${entry.origin})`);
    else if (entry.manifest.status !== "passed") found.push(`integration part ${part} did not pass: status ${entry.manifest.status} (${entry.origin})`);
  }
  const manifests = kept.filter((entry) => entry.manifest);
  for (const field of ["runId", "revision"]) {
    if (new Set(manifests.map((entry) => entry.manifest[field])).size > 1) {
      found.push(`the parts disagree on ${field} (${manifests.map((entry) => `part ${entry.part}: ${entry.manifest[field]}`).join(", ")}): one is left from another run`);
    }
  }
  return found;
}

/** Copies the tree of a kept part into out/reports/, leaving out what the merge writes itself. */
function copyTree(entry, copied) {
  cpSync(entry.root, reports, {
    recursive: true,
    filter: (source) => {
      const relative = path.relative(entry.root, source).split(path.sep).join("/");
      if (relative === MANIFEST || relative === CAMPAIGN) return false;
      if (!SHARED.has(relative)) return true;
      if (copied.has(relative)) return false;
      copied.add(relative);
      return true;
    },
  });
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-005
/** Writes the full run's integration manifest and campaign file from the newest attempt of each part. */
function mergeParts(selected) {
  const kept = selected.map((entry) => ({
    ...entry,
    manifest: readJson(path.join(entry.root, MANIFEST)),
    campaign: readJson(path.join(entry.root, CAMPAIGN)),
  }));
  const unknown = kept.filter((entry) => entry.part === undefined);
  const known = kept.filter((entry) => entry.part !== undefined);
  const copied = new Set();
  for (const entry of kept) copyTree(entry, copied);

  const found = [...unknown.map((entry) => `an integration artifact names no part (${entry.origin})`), ...problems(known)];
  const withManifest = known.filter((entry) => entry.manifest);
  const earliest = [...withManifest].sort((a, b) =>
    instant(a.manifest.campaignStartedAt ?? a.manifest.startedAt) - instant(b.manifest.campaignStartedAt ?? b.manifest.startedAt))[0];
  const base = { ...earliest?.manifest };
  delete base.part;
  delete base.error;
  const startedAt = earliestOf(withManifest.map((entry) => entry.manifest.startedAt));
  const completedAt = latestOf(withManifest.map((entry) => entry.manifest.completedAt));
  const merged = {
    ...base,
    status: found.length === 0 ? "passed" : "failed",
    ...(found.length > 0 ? { error: found.join("; ") } : {}),
    scope: "all",
    ...(startedAt ? { startedAt } : {}),
    ...(completedAt ? { completedAt } : {}),
  };
  mkdirSync(path.join(reports, "e2e"), { recursive: true });
  writeFileSync(path.join(reports, MANIFEST), `${JSON.stringify(merged, null, 2)}\n`);

  // Under a pinned run id the parts are one campaign: its file is the earliest part's.
  const pinned = process.env.STUDIO_E2E_RUN_ID;
  if (pinned && earliest?.campaign?.pinnedRunId === true && earliest.campaign.runId === pinned) {
    writeFileSync(path.join(reports, CAMPAIGN), `${JSON.stringify(earliest.campaign, null, 2)}\n`);
  }
  for (const entry of known) console.log(`integration part ${entry.part}: ${entry.manifest?.status ?? "no manifest"}, kept ${entry.origin}`);
  console.log(`integration parts: ${merged.status}${merged.error ? ` (${merged.error})` : ""}`);
}

const selected = newestAttempts();
if (selected.length === 0) console.log("integration: no downloaded artifact to merge");
else mergeParts(selected);
