#!/usr/bin/env node
/**
 * Prepare or promote the built Copilot plugin without rewriting publication refs.
 *
 *   node scripts/copilot-plugin-publish.mjs prepare|verify|promote vX.Y.Z[.N] [--dir <folder>] [--remote <name|url>] [--push] [--release-branch <branch>]
 *
 * Prepare creates a candidate child of the current publication branch and, with --push, atomically
 * publishes a candidate branch and immutable tag before updating the catalog in this checkout.
 * Verify compares the rebuilt folder to the catalog tag. Promote performs that verification and
 * fast-forwards the publication branch to the tag; a concurrent incompatible update is refused.
 * A fourth version component is a packaging revision and does not change the plugin version.
 * The build must be freshly made from the clean checked-out source, as the just recipes do.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";

const BRANCH = "copilot-plugin";
const CANDIDATE = "copilot-plugin-candidate";
const TAG_PREFIX = "copilot-plugin-";
const SCRATCH = "refs/copilot-plugin-dry-run";
const DEFAULT_DIR = "out/reports/package/copilot-plugin";
const CATALOG = ".github/plugin/marketplace.json";
const PLUGIN = "markdown-okf-schema-studio";
const REPOSITORY = "gsemet/markdown-okf-schema-studio";
const EXTENSION = "com.github.copilot/extensions/markdown-studio";
// What a folder must hold before it is worth a commit: the plugin manifest, the canvas extension
// manifest and entry, and the canvas build (runtime bundle and browser assets).
const REQUIRED_FILES = [
  "plugin.json",
  `${EXTENSION}/extension.json`,
  `${EXTENSION}/extension.mjs`,
  `${EXTENSION}/build/host.cjs`,
];
const REQUIRED_DIRECTORIES = [`${EXTENSION}/build/assets`];
let audit;

class Refusal extends Error {}

function fail(message) {
  throw new Refusal(message);
}

function parseArguments(argv) {
  const options = { action: "", tag: "", dir: DEFAULT_DIR, remote: "origin", push: false,
    releaseBranch: "", automatic: false, requirePromoted: false, requireAccepted: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--push") options.push = true;
    else if (argument === "--dry-run") options.push = false;
    else if (argument === "--automatic-promotion") options.automatic = true;
    else if (argument === "--require-promoted") options.requirePromoted = true;
    else if (argument === "--require-accepted") options.requireAccepted = true;
    else if (argument === "--dir" || argument === "--remote" || argument === "--release-branch") {
      const value = argv[(index += 1)];
      if (!value) fail(`${argument} needs a value`);
      options[argument === "--release-branch" ? "releaseBranch" : argument.slice(2)] = value;
    } else if (argument.startsWith("-")) fail(`Unknown option ${argument}`);
    else if (!options.action) options.action = argument;
    else if (options.tag) fail(`One release tag only, got ${options.tag} and ${argument}`);
    else options.tag = argument;
  }
  if (!["prepare", "verify", "promote"].includes(options.action)
      || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.[1-9]\d*)?$/.test(options.tag)
      || (options.action === "verify" && options.push)
      || (options.releaseBranch && (options.action === "verify" || !options.push))
      || (options.action === "promote" && options.push && !options.releaseBranch)
      || (options.automatic && (options.action !== "prepare" || !options.push || !options.releaseBranch))
      || ((options.requirePromoted || options.requireAccepted) && options.action !== "verify")) {
    fail("Usage: copilot-plugin-publish.mjs prepare|verify|promote vX.Y.Z[.N] [--dir FOLDER] [--remote NAME_OR_URL] [--push]");
  }
  return options;
}

function git(repository, args, { input, env, allowFailure } = {}) {
  try {
    return execFileSync("git", args, {
      cwd: repository, input, encoding: "utf8", maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"],
    }).trimEnd();
  } catch (error) {
    if (allowFailure) return null;
    fail(`git ${args.join(" ")} failed: ${String(error.stderr || error.message).trim()}`);
  }
}

function filesOf(folder, base = folder) {
  const files = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    const relative = path.relative(base, full).split(path.sep).join("/");
    if (entry.isSymbolicLink()) fail(`${relative} is a symbolic link: a plugin tree holds plain files only`);
    if (entry.isDirectory()) files.push(...filesOf(full, base));
    else if (entry.isFile()) files.push(relative);
  }
  return files.sort();
}

function checkVersions(repository, folder, tag) {
  const version = tag.slice(1).split(".").slice(0, 3).join(".");
  const packageVersion = JSON.parse(readFileSync(path.join(repository, "package.json"), "utf8")).version;
  if (packageVersion !== version) fail(`Release tag ${tag} does not match package.json version ${packageVersion}`);
  const manifest = path.join(folder, "plugin.json");
  if (!existsSync(manifest)) fail(`${folder} holds no plugin.json: run npm run package:copilot first`);
  const pluginVersion = JSON.parse(readFileSync(manifest, "utf8")).version;
  if (pluginVersion !== version) fail(`Release tag ${tag} does not match the plugin.json version ${pluginVersion} of ${folder}`);
}

function checkContent(folder, files) {
  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) fail(`${folder} holds no ${required}: run npm run package:copilot first`);
  }
  for (const required of REQUIRED_DIRECTORIES) {
    if (!files.some((file) => file.startsWith(`${required}/`))) fail(`${folder} holds no ${required}/: run npm run package:copilot first`);
  }
  for (const file of files) {
    const size = lstatSync(path.join(folder, file)).size;
    if (size < 1024 && readFileSync(path.join(folder, file), "utf8").startsWith("version https://git-lfs")) {
      fail(`${file} is a Git LFS pointer: an install cannot fetch it, publish the real file`);
    }
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-042
/**
 * The tree of the folder, as plain blobs (mode 100644, no filter, no attribute, so no Git LFS and no
 * line-ending change), written through a temporary index that never touches the repository's own.
 */
function writePluginTree(repository, folder, files) {
  const hashes = git(repository, ["hash-object", "-w", "--no-filters", "--stdin-paths"], {
    input: `${files.map((file) => path.join(folder, file)).join("\n")}\n`,
  }).split("\n");
  if (hashes.length !== files.length) fail("git hash-object did not return one id per file");
  const scratch = mkdtempSync(path.join(tmpdir(), "copilot-plugin-index-"));
  try {
    const env = { GIT_INDEX_FILE: path.join(scratch, "index") };
    const lines = files.map((file, index) => `100644 ${hashes[index]}\t${file}`).join("\n");
    git(repository, ["update-index", "--add", "--index-info"], { input: `${lines}\n`, env });
    return git(repository, ["write-tree"], { env });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function remoteObject(repository, remote, reference) {
  const listed = git(repository, ["ls-remote", remote, reference], { allowFailure: true });
  if (listed === null) fail(`Cannot read the remote ${remote}`);
  if (!listed) return null;
  if (git(repository, ["fetch", "--no-tags", "--quiet", remote, reference], { allowFailure: true }) === null) {
    fail(`Cannot fetch ${reference} from ${remote}`);
  }
  return git(repository, ["rev-parse", "FETCH_HEAD^{commit}"]);
}

function identity(repository) {
  if (git(repository, ["config", "user.name"], { allowFailure: true })) return [];
  return ["-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"];
}

/**
 * In GitHub Actions the checkout keeps no credential, so a push to a github.com remote gets the
 * job's token (env `GITHUB_TOKEN`) as a header of this process's git calls only, masked in the log.
 */
function authorizeGitHubRemote(repository, remote) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return;
  const url = git(repository, ["remote", "get-url", remote], { allowFailure: true }) ?? remote;
  if (!url.startsWith("https://github.com/")) return;
  const header = Buffer.from(`x-access-token:${token}`).toString("base64");
  if (process.env.GITHUB_ACTIONS === "true") console.log(`::add-mask::${header}`);
  const index = Number(process.env.GIT_CONFIG_COUNT || 0);
  process.env.GIT_CONFIG_COUNT = String(index + 1);
  process.env[`GIT_CONFIG_KEY_${index}`] = "http.https://github.com/.extraheader";
  process.env[`GIT_CONFIG_VALUE_${index}`] = `Authorization: basic ${header}`;
}

function catalog(repository) {
  const file = path.join(repository, CATALOG);
  const data = JSON.parse(readFileSync(file, "utf8"));
  const entries = data.plugins.filter((entry) => entry.name === PLUGIN);
  if (entries.length !== 1) fail(`The catalog must contain exactly one ${PLUGIN} entry`);
  const entry = entries[0];
  if ("version" in entry || entry.source?.source !== "github" || entry.source?.repo !== REPOSITORY) {
    fail("The catalog must use the unversioned GitHub source for this repository");
  }
  return { file, data, entry };
}

function isAncestor(repository, ancestor, descendant) {
  return git(repository, ["merge-base", "--is-ancestor", ancestor, descendant], { allowFailure: true }) !== null;
}

function checkReleaseBranch(repository, remote, branch) {
  if (branch === "main" || branch === BRANCH || branch.startsWith(`${CANDIDATE}/`)
      || git(repository, ["check-ref-format", "--branch", branch], { allowFailure: true }) === null) {
    fail(`Invalid release PR branch ${branch}`);
  }
  let pullRequests;
  try {
    pullRequests = JSON.parse(execFileSync("gh", [
      "pr", "list", "--repo", REPOSITORY, "--head", branch, "--state", "open",
      "--json", "headRefName,headRepository",
    ], { cwd: repository, encoding: "utf8" }));
  } catch (error) {
    fail(`Cannot verify the release PR: ${String(error.stderr || error.message).trim()}`);
  }
  if (pullRequests.length !== 1 || pullRequests[0].headRefName !== branch
      || pullRequests[0].headRepository?.nameWithOwner !== REPOSITORY) {
    fail(`Expected exactly one open release PR from ${REPOSITORY}:${branch}`);
  }
  const head = git(repository, ["rev-parse", "HEAD"]);
  if (remoteObject(repository, remote, `refs/heads/${branch}`) !== head) {
    fail(`Release PR branch ${branch} moved since checkout; prepare again from its current head`);
  }
  return head;
}

function recordAudit(status, error = "") {
  const record = { ...audit, recordedAt: new Date().toISOString(), status, ...(error ? { error } : {}) };
  const line = JSON.stringify(record);
  appendFileSync(audit.log, `${line}\n`);
  console.log(`COPILOT_PLUGIN_AUDIT ${line}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Copilot plugin ${status}\n\n\`\`\`json\n${JSON.stringify(record, null, 2)}\n\`\`\`\n`);
  }
}

function promote(repository, remote, tag, published, parent) {
  if (isAncestor(repository, published, parent)) {
    audit.guards.push("tag already in publication branch");
    audit.newPublicationRef = parent;
    console.log(`Tag ${tag} (${published}) is already in ${BRANCH}.`);
    return;
  }
  if (!isAncestor(repository, parent, published)) {
    fail(`${BRANCH} has advanced incompatibly with ${tag}; refresh the candidate before acceptance`);
  }
  audit.guards.push("fast-forward ancestry verified");
  git(repository, ["push", remote, `${published}:refs/heads/${BRANCH}`]);
  audit.newPublicationRef = published;
  console.log(`Promoted ${tag} (${published}) to ${BRANCH} by fast-forward.`);
}

function dispatchCi(repository, branch) {
  try {
    execFileSync("gh", ["workflow", "run", "ci.yml", "--repo", REPOSITORY, "--ref", branch],
      { cwd: repository, stdio: "pipe" });
    audit.guards.push("CI dispatched for release PR");
  } catch (error) {
    fail(`Changes are published, but dispatching CI for ${branch} failed: ${String(error.stderr || error.message).trim()}`);
  }
}

function recordAcceptance(repository, remote, tag, branch, head) {
  const ref = `refs/tags/${tag}-accepted-${head}`;
  const existing = remoteObject(repository, remote, ref);
  if (existing && existing !== head) fail(`Acceptance ref ${ref} does not name the accepted head`);
  if (!existing) git(repository, ["push", remote, `${head}:${ref}`]);
  audit.acceptanceRef = ref;
  if (remoteObject(repository, remote, `refs/heads/${branch}`) !== head) {
    fail(`Release PR branch ${branch} changed while recording acceptance; acceptance is invalid`);
  }
  audit.guards.push("acceptance recorded for unchanged release PR head");
}

function verifyAcceptance(repository, remote, tag) {
  let head = git(repository, ["rev-parse", "HEAD"]);
  if (process.env.GITHUB_HEAD_REF) {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    head = event.pull_request?.head?.sha;
    if (!/^[0-9a-f]{40,64}$/.test(head || "")
        || remoteObject(repository, remote, `refs/heads/${process.env.GITHUB_HEAD_REF}`) !== head) {
      fail("The release PR head changed since this CI run started");
    }
  }
  const ref = `refs/tags/${tag}-accepted-${head}`;
  if (remoteObject(repository, remote, ref) !== head) {
    fail(`The release PR head ${head} has not been accepted for ${tag}`);
  }
  audit.acceptanceRef = ref;
  audit.guards.push("acceptance matches current release PR head");
}

function main() {
  const { action, tag, dir, remote, push, releaseBranch, automatic, requirePromoted, requireAccepted } = parseArguments(process.argv.slice(2));
  const repository = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
  const actor = process.env.GITHUB_ACTOR || git(repository, ["config", "user.name"], { allowFailure: true });
  if (push && !actor) fail("A publication must identify its actor");
  const dirty = Boolean(git(repository, ["status", "--porcelain"]));
  const log = path.resolve(process.env.COPILOT_PLUGIN_AUDIT_LOG || path.join(repository, "out/reports/copilot-plugin/audit.jsonl"));
  mkdirSync(path.dirname(log), { recursive: true });
  audit = {
    time: new Date().toISOString(), action, mode: automatic ? "automatic" : "manual",
    consent: automatic ? "explicit automatic-promotion option" : action === "verify" ? "not applicable" : "explicit manual invocation",
    actor: actor || "unidentified local verification", trigger: process.env.GITHUB_EVENT_NAME || "local",
    run: process.env.GITHUB_RUN_ID || "local", sourceCandidate: git(repository, ["rev-parse", "HEAD"]),
    sourceWorktree: dirty ? "dirty" : "clean", releaseBranch: releaseBranch || "",
    tag: `${TAG_PREFIX}${tag}`, guards: [], log,
  };
  recordAudit("started");
  const folder = path.resolve(process.cwd(), dir);
  if (!existsSync(folder)) fail(`${dir} does not exist: run npm run package:copilot first`);
  const publicationTag = `${TAG_PREFIX}${tag}`;
  checkVersions(repository, folder, tag);
  audit.guards.push("package and plugin versions match tag");
  const currentCatalog = catalog(repository);
  if (action !== "verify" && dirty) {
    fail("Commit source changes before building the plugin");
  }
  if (push) authorizeGitHubRemote(repository, remote);
  const sourceHead = releaseBranch ? checkReleaseBranch(repository, remote, releaseBranch) : "";
  if (releaseBranch) audit.guards.push("open PR head matches source candidate");
  const files = filesOf(folder);
  checkContent(folder, files);
  audit.guards.push("required build files and LFS checks passed");
  const bytes = files.reduce((sum, file) => sum + lstatSync(path.join(folder, file)).size, 0);
  const tree = writePluginTree(repository, folder, files);
  audit.tree = tree;
  let published = remoteObject(repository, remote, `refs/tags/${publicationTag}`);
  const parent = remoteObject(repository, remote, `refs/heads/${BRANCH}`);
  audit.oldPublicationRef = parent;
  audit.newPublicationRef = parent;
  if (!parent) fail(`The remote ${BRANCH} branch does not exist`);

  if (published && git(repository, ["rev-parse", `${published}^{tree}`]) !== tree) {
    fail(`Tag ${publicationTag} already names another tree: choose a new packaging revision`);
  }
  if (published) {
    const message = git(repository, ["log", "-1", "--format=%B", published]);
    audit.buildSource = message.match(/Built from (?:release tag [^,]+, source commit|source candidate commit) ([0-9a-f]{40,64})\./)?.[1];
    if (!audit.buildSource) fail(`Tag ${publicationTag} does not record its build source commit`);
    audit.candidate = published;
    // The pinned SHA is the public commit of the already published 1.18.0 plugin.
    audit.legacyPublication = publicationTag === "copilot-plugin-v1.18.0"
      && published === "cd1dee112658d58e8c48104fae9a1cc00d945d71";
    audit.guards.push("immutable tag matches rebuilt tree");
  }
  if (action !== "prepare") {
    if (!published) fail(`Tag ${publicationTag} does not exist on ${remote}`);
    if (currentCatalog.entry.source.ref !== publicationTag) {
      fail(`The catalog does not reference ${publicationTag}`);
    }
    audit.guards.push("release catalog references tag");
    if (action === "verify" && requireAccepted && !audit.legacyPublication) {
      verifyAcceptance(repository, remote, publicationTag);
    }
    if (isAncestor(repository, published, parent)) {
      audit.guards.push("tag already in publication branch");
      audit.newPublicationRef = parent;
      console.log(`Tag ${publicationTag} (${published}) is already in ${BRANCH}.`);
    } else if (!isAncestor(repository, parent, published)) {
      fail(`${BRANCH} has advanced incompatibly with ${publicationTag}; refresh the candidate before acceptance`);
    } else if (requirePromoted) {
      fail(`${publicationTag} has not been promoted to ${BRANCH}; accept and promote before merging`);
    } else if (action === "verify" || !push) {
      audit.guards.push("fast-forward ancestry verified");
      console.log(`${publicationTag} (${published}) matches the build and can fast-forward ${BRANCH}.`);
    } else {
      if (remoteObject(repository, remote, `refs/heads/${releaseBranch}`) !== sourceHead) {
        fail(`Release PR branch ${releaseBranch} changed before promotion; acceptance is invalid`);
      }
      promote(repository, remote, publicationTag, published, parent);
    }
    if (action === "promote" && push && releaseBranch) {
      if (remoteObject(repository, remote, `refs/heads/${releaseBranch}`) !== sourceHead) {
        fail(`Release PR branch ${releaseBranch} changed during promotion; acceptance is invalid, prepare and verify again`);
      }
      audit.guards.push("release PR head unchanged through promotion");
      recordAcceptance(repository, remote, publicationTag, releaseBranch, sourceHead);
      dispatchCi(repository, releaseBranch);
    }
    return;
  }

  if (!published) {
    const candidateRef = `refs/heads/${CANDIDATE}/${tag}`;
    if (remoteObject(repository, remote, candidateRef)) {
      fail(`Candidate branch ${candidateRef} already exists without its tag; inspect it before retrying`);
    }
    const source = git(repository, ["rev-parse", "HEAD"]);
    const message = `Prepare the Copilot plugin ${tag}\n\nBuilt from source candidate commit ${source}.\n`;
    const commit = git(repository, [...identity(repository), "commit-tree", tree, "-p", parent, "-m", message]);
    audit.buildSource = source;
    audit.candidate = commit;
    console.log(`Plugin tree: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB, ${tree}`);
    console.log(`Candidate ${commit}, child of ${parent}, built from ${source}`);
    if (!push) {
      git(repository, ["update-ref", `${SCRATCH}/${tag}`, commit]);
      console.log(`Dry run: would create ${candidateRef} and ${publicationTag}; no remote or catalog changed.`);
      return;
    }
    git(repository, ["push", "--atomic", remote, `${commit}:${candidateRef}`, `${commit}:refs/tags/${publicationTag}`]);
    published = commit;
    audit.guards.push("candidate and immutable tag created atomically");
    console.log(`Created ${candidateRef} and ${publicationTag} at ${published}.`);
  } else {
    console.log(`Tag ${publicationTag} already holds the same tree (${published}).`);
  }
  if (!push) return;
  currentCatalog.entry.source.ref = publicationTag;
  writeFileSync(currentCatalog.file, `${JSON.stringify(currentCatalog.data, null, 2)}\n`);
  console.log(`Updated ${CATALOG}; include it in the existing release PR.`);
  if (releaseBranch) {
    if (remoteObject(repository, remote, `refs/heads/${releaseBranch}`) !== sourceHead) {
      fail(`Release PR branch ${releaseBranch} moved during preparation; the tag remains unused`);
    }
    if (git(repository, ["diff", "--name-only", "--", CATALOG])) {
      git(repository, [...identity(repository), "commit", "--only", "-m",
        "build: deliver the prebuilt Copilot canvas", "--", CATALOG]);
      git(repository, ["push", remote, `HEAD:refs/heads/${releaseBranch}`]);
    }
    const updatedHead = git(repository, ["rev-parse", "HEAD"]);
    audit.catalogHead = updatedHead;
    audit.guards.push("catalog committed to existing release PR");
    if (automatic) {
      if (remoteObject(repository, remote, `refs/heads/${releaseBranch}`) !== updatedHead) {
        fail(`Release PR branch ${releaseBranch} changed before automatic promotion; acceptance is invalid`);
      }
      const currentParent = remoteObject(repository, remote, `refs/heads/${BRANCH}`);
      if (!currentParent) fail(`The remote ${BRANCH} branch does not exist`);
      audit.oldPublicationRef = currentParent;
      promote(repository, remote, publicationTag, published, currentParent);
      if (remoteObject(repository, remote, `refs/heads/${releaseBranch}`) !== updatedHead) {
        fail(`Release PR branch ${releaseBranch} changed during promotion; acceptance is invalid, prepare and verify again`);
      }
      audit.guards.push("release PR head unchanged through promotion");
      recordAcceptance(repository, remote, publicationTag, releaseBranch, updatedHead);
    }
    dispatchCi(repository, releaseBranch);
    console.log(`Updated the existing release PR on ${releaseBranch} and dispatched CI.`);
  }
}

try {
  main();
  if (audit) recordAudit("success");
} catch (error) {
  if (audit) recordAudit("failed", error.message);
  if (!(error instanceof Refusal)) throw error;
  console.error(`copilot-plugin-publish: ${error.message}`);
  process.exitCode = 1;
}
