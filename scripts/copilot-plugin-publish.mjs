#!/usr/bin/env node
/**
 * Publish the built Copilot plugin to the append-only `copilot-plugin` branch.
 *
 *   node scripts/copilot-plugin-publish.mjs vX.Y.Z [--dir <folder>] [--remote <name|url>] [--dry-run | --push]
 *
 * Input: a release tag `vX.Y.Z` and the folder `npm run package:copilot` built from that tag
 * (default `out/reports/package/copilot-plugin`). The folder holds the plugin that the Copilot CLI
 * installs without a build: `plugin.json`, `skills/` and the canvas extension with its `build/`.
 * That build is about 32 MB, so it never enters `main`: it goes to the branch `copilot-plugin`,
 * whose first commit is an orphan and each later one a child of the previous tip (a fast-forward,
 * never a forced push), and to the tag `copilot-plugin-vX.Y.Z` on that commit.
 *
 * `--dry-run` (the default) builds the commit in the object store of the repository of the current
 * folder, keeps it under the scratch ref `refs/copilot-plugin-dry-run/vX.Y.Z`, prints what a push
 * would do, and writes nothing else (no branch, no tag, nothing on the remote). `--push` is the
 * only mode that writes outside the machine: it pushes the branch (fast-forward only) and the tag
 * with one atomic push, then sets the local branch and tag. On a github.com remote it signs the
 * push with the env `GITHUB_TOKEN` when set (the release workflow's job token).
 *
 * Already published: when the tag exists on the remote and names the same tree, nothing happens.
 * Refused: a tag already published with another tree, a version that differs between the tag,
 * `package.json` and the folder's `plugin.json`, a folder without the canvas build or holding a
 * Git LFS pointer, and a local branch that the new commit does not extend.
 */
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";

const BRANCH = "copilot-plugin";
const TAG_PREFIX = "copilot-plugin-";
const SCRATCH = "refs/copilot-plugin-dry-run";
const DEFAULT_DIR = "out/reports/package/copilot-plugin";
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

class Refusal extends Error {}

function fail(message) {
  throw new Refusal(message);
}

function parseArguments(argv) {
  const options = { tag: "", dir: DEFAULT_DIR, remote: "origin", push: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--push") options.push = true;
    else if (argument === "--dry-run") options.push = false;
    else if (argument === "--dir" || argument === "--remote") {
      const value = argv[(index += 1)];
      if (!value) fail(`${argument} needs a value`);
      options[argument.slice(2)] = value;
    } else if (argument.startsWith("-")) fail(`Unknown option ${argument}`);
    else if (options.tag) fail(`One release tag only, got ${options.tag} and ${argument}`);
    else options.tag = argument;
  }
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(options.tag)) {
    fail("Usage: copilot-plugin-publish.mjs vX.Y.Z [--dir FOLDER] [--remote NAME_OR_URL] [--dry-run | --push]");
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
  const version = tag.slice(1);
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

function main() {
  const { tag, dir, remote, push } = parseArguments(process.argv.slice(2));
  const repository = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
  const folder = path.resolve(process.cwd(), dir);
  if (!existsSync(folder)) fail(`${dir} does not exist: run npm run package:copilot first`);
  const publicationTag = `${TAG_PREFIX}${tag}`;
  checkVersions(repository, folder, tag);
  if (push) authorizeGitHubRemote(repository, remote);
  const files = filesOf(folder);
  checkContent(folder, files);
  const bytes = files.reduce((sum, file) => sum + lstatSync(path.join(folder, file)).size, 0);
  const tree = writePluginTree(repository, folder, files);

  // The tag decides "already published": on the remote first, then in this repository.
  const published = remoteObject(repository, remote, `refs/tags/${publicationTag}`)
    ?? git(repository, ["rev-parse", "--verify", "--quiet", `refs/tags/${publicationTag}^{commit}`], { allowFailure: true });
  if (published) {
    const publishedTree = git(repository, ["rev-parse", `${published}^{tree}`]);
    if (publishedTree === tree) {
      console.log(`Tag ${publicationTag} is already published with this tree (${published}): nothing to do.`);
      return;
    }
    fail(`Tag ${publicationTag} already names another tree (${publishedTree}, this one is ${tree}): a published version is never replaced`);
  }

  const parent = remoteObject(repository, remote, `refs/heads/${BRANCH}`);
  const localTip = git(repository, ["rev-parse", "--verify", "--quiet", `refs/heads/${BRANCH}^{commit}`], { allowFailure: true });
  const source = git(repository, ["rev-parse", "HEAD"]);
  const message = `Publish the Copilot plugin ${tag}\n\nBuilt from release tag ${tag}, source commit ${source}.\n`;
  const commit = git(repository, [...identity(repository), "commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", message]);
  if (localTip && git(repository, ["merge-base", "--is-ancestor", localTip, commit], { allowFailure: true }) === null) {
    fail(`The local branch ${BRANCH} (${localTip}) is not an ancestor of the new commit: the branch is append-only`);
  }

  console.log(`Plugin tree of ${tag}: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB, tree ${tree}`);
  for (const file of files) console.log(`  ${String(lstatSync(path.join(folder, file)).size).padStart(10)}  ${file}`);
  console.log(`Commit ${commit} (${parent ? `child of ${parent}` : "orphan, no parent"}), built from ${source}`);
  const target = `${remote}: ${BRANCH} ${parent ? `${parent.slice(0, 12)}..${commit.slice(0, 12)} (fast-forward)` : `new branch at ${commit.slice(0, 12)}`}, tag ${publicationTag}`;
  if (!push) {
    git(repository, ["update-ref", `${SCRATCH}/${tag}`, commit]);
    console.log(`Dry run: a push would update ${target}`);
    console.log(`The commit is kept under ${SCRATCH}/${tag}; no branch, tag or remote was changed.`);
    return;
  }
  git(repository, ["push", "--atomic", remote, `${commit}:refs/heads/${BRANCH}`, `${commit}:refs/tags/${publicationTag}`]);
  git(repository, ["update-ref", `refs/heads/${BRANCH}`, commit]);
  git(repository, ["update-ref", `refs/tags/${publicationTag}`, commit]);
  git(repository, ["update-ref", "-d", `${SCRATCH}/${tag}`], { allowFailure: true });
  console.log(`Pushed ${target}`);
}

try {
  main();
} catch (error) {
  if (!(error instanceof Refusal)) throw error;
  console.error(`copilot-plugin-publish: ${error.message}`);
  process.exitCode = 1;
}
