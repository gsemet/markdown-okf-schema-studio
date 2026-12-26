/**
 * What git does with the repository's own files: the diff of the vendored pins (.gitattributes) and the
 * local environment files that are ignored (.gitignore). Both files are read from the head under test.
 * The configuration, attributes and excludes of the machine are left out, so the result is the same on
 * every machine.
 */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const repositoryRoot = path.resolve(__dirname, "../../..");

/** The vendored files that are too large and too minified to read in a diff. */
const NO_DIFF = ["vendor/drawio/stencils.min.js", "vendor/drawio/viewer-static.min.js"];

const PINS = ["vendor/drawio/SOURCE.json", "vendor/gitleaks/SOURCE.json"];

interface Scratch {
  readonly directory: string;
  /** Runs git in `cwd` and returns its exit code and output. */
  git(cwd: string, ...args: string[]): { status: number | null; stdout: string };
}

/** A temporary folder and a git that reads no configuration of this machine. */
function withScratch(body: (scratch: Scratch) => void): void {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-repository-files-"));
  try {
    const empty = path.join(directory, "empty-config");
    fs.writeFileSync(empty, "", "utf8");
    const environment: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
    Object.assign(environment, {
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: empty,
      GIT_ATTR_NOSYSTEM: "1",
      // The default excludes and attributes files of a user sit under this folder.
      XDG_CONFIG_HOME: path.join(directory, "xdg"),
    });
    body({
      directory,
      git(cwd, ...args) {
        const run = spawnSync("git", args, { cwd, env: environment, encoding: "utf8" });
        assert.equal(run.error, undefined, `git did not start: ${String(run.error)}`);
        return { status: run.status, stdout: run.stdout };
      },
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** Runs git and fails when it does not end with code 0. */
function ok(scratch: Scratch, cwd: string, ...args: string[]): string {
  const run = scratch.git(cwd, ...args);
  assert.equal(run.status, 0, `git ${args.join(" ")} ended with code ${run.status}`);
  return run.stdout;
}

function copy(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** A repository with no template, so that no exclude file of the machine comes with it. */
function newRepository(scratch: Scratch): string {
  const repository = path.join(scratch.directory, "repository");
  const template = path.join(scratch.directory, "template");
  fs.mkdirSync(template);
  ok(scratch, scratch.directory, "init", "--quiet", `--template=${template}`, repository);
  return repository;
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-051#S1
test("only the two minified vendored files are without a diff, and every vendored file keeps its bytes", () => {
  withScratch((scratch) => {
    const files = ok(scratch, repositoryRoot, "ls-files", "-z", "--", "vendor").split("\0").filter(Boolean);
    for (const file of [...NO_DIFF, ...PINS]) assert.ok(files.includes(file), `${file} is not tracked`);

    // With -z, the output is <path> NUL <attribute> NUL <value> NUL, once for each pair.
    const fields = ok(scratch, repositoryRoot, "check-attr", "-z", "diff", "text", "linguist-vendored", "--", ...files).split("\0");
    const values = new Map<string, string>();
    for (let index = 0; index + 2 < fields.length; index += 3) values.set(`${fields[index]}:${fields[index + 1]}`, fields[index + 2]!);

    assert.deepEqual(files.filter((file) => values.get(`${file}:diff`) === "unset").sort(), NO_DIFF);
    for (const file of files) {
      assert.equal(values.get(`${file}:text`), "unset", `${file}: text`);
      assert.equal(values.get(`${file}:linguist-vendored`), "set", `${file}: linguist-vendored`);
    }
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-051#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-051#S3
test("a changed pin file shows its old and new lines, and a changed minified viewer shows as binary", () => {
  withScratch((scratch) => {
    const repository = newRepository(scratch);
    copy(path.join(repositoryRoot, ".gitattributes"), path.join(repository, ".gitattributes"));
    for (const file of PINS) copy(path.join(repositoryRoot, file), path.join(repository, file));
    // Plain text: only the attribute can make its diff binary.
    const viewer = "vendor/drawio/viewer-static.min.js";
    fs.writeFileSync(path.join(repository, viewer), "var viewer = 1;\n", "utf8");
    ok(scratch, repository, "add", "--all");

    const changed = PINS.map((file) => {
      const text = fs.readFileSync(path.join(repository, file), "utf8");
      const before = text.split(/\r?\n/u).find((line) => line.includes('"tag":'));
      assert.ok(before, `${file} has no "tag" line`);
      const after = before.replace(/"tag": "[^"]*"/u, '"tag": "v0.0.0-changed"');
      fs.writeFileSync(path.join(repository, file), text.replace(before, after), "utf8");
      return { file, before, after };
    });
    fs.writeFileSync(path.join(repository, viewer), "var viewer = 2;\n", "utf8");

    const diffOf = (file: string): string[] => ok(scratch, repository, "diff", "--no-ext-diff", "--no-color", "--", file).split(/\r?\n/u);
    for (const { file, before, after } of changed) {
      const lines = diffOf(file);
      assert.ok(lines.includes(`-${before}`), `${file}: the diff has no old line: ${lines.join("\n")}`);
      assert.ok(lines.includes(`+${after}`), `${file}: the diff has no new line: ${lines.join("\n")}`);
    }
    const binary = diffOf(viewer);
    assert.ok(binary.some((line) => line.startsWith("Binary files ")), `${viewer} shows as text: ${binary.join("\n")}`);
    assert.ok(!binary.includes("+var viewer = 2;"), `${viewer} shows its new line`);
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-050#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-050#S2
test("git ignores a local environment file in every folder, and not a file named example.env", () => {
  withScratch((scratch) => {
    const repository = newRepository(scratch);
    const rules = ok(scratch, repositoryRoot, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")
      .filter((file) => path.posix.basename(file) === ".gitignore");
    assert.ok(rules.includes(".gitignore"), "the repository has no .gitignore");
    for (const file of rules) copy(path.join(repositoryRoot, file), path.join(repository, file));

    const ignored = (file: string): boolean => {
      const { status } = scratch.git(repository, "check-ignore", "--quiet", "--no-index", "--", file);
      assert.ok(status === 0 || status === 1, `git check-ignore ${file} ended with code ${status}`);
      return status === 0;
    };
    for (const file of [".env", ".env.local", "examples/embed-vite/.env", "examples/embed-vite/.env.local"]) {
      assert.ok(ignored(file), `${file} is not ignored`);
    }
    for (const file of ["example.env", "examples/embed-vite/example.env"]) assert.ok(!ignored(file), `${file} is ignored`);
  });
});
