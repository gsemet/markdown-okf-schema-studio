/**
 * The patterns given to `scripts/node-test.mjs`, on test files made in a temporary folder: a pattern
 * that matches no file is refused before any test starts, and patterns that match run as before.
 */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

const RUNNER = path.resolve(__dirname, "../../../scripts/node-test.mjs");

/** A test file that leaves `<name>.ran` in the folder of the run. */
function testFile(name: string): string {
  return `import * as fs from "node:fs";
import { test } from "node:test";

test("${name} runs", () => fs.writeFileSync("${name}.ran", ""));
`;
}

/** Runs the runner in a temporary folder that holds these files. */
function run(t: TestContext, files: Record<string, string>, args: string[]): { status: number | null; stdout: string; stderr: string; ran: string[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "test-suite-patterns-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  // The runner loads this file of the folder it runs in: these test files need no MyST patch.
  for (const [name, text] of Object.entries({ "scripts/register-myst-patches.mjs": "", ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  const environment: NodeJS.ProcessEnv = { ...process.env };
  // Without this, `node --test` started by a test runs no file.
  delete environment.NODE_TEST_CONTEXT;
  const answer = spawnSync(process.execPath, [RUNNER, ...args], { cwd: root, env: environment, encoding: "utf8" });
  return {
    status: answer.status,
    stdout: answer.stdout,
    stderr: answer.stderr,
    ran: fs.readdirSync(root).filter((name) => name.endsWith(".ran")).sort(),
  };
}

function refusals(stderr: string): string[] {
  return stderr.split(/\r?\n/u).filter((line) => line.startsWith("node-test: no test file matches"));
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-054#S1
test("a pattern that matches no file is refused, with its suite named", (t) => {
  // A suite with a time limit per file and one without.
  for (const suite of ["unit", "walks"]) {
    const { status, stdout, stderr } = run(t, {}, [suite, "missing/**/*.test.mjs"]);

    assert.equal(status, 1, stdout + stderr);
    assert.deepEqual(refusals(stderr), [`node-test: no test file matches "missing/**/*.test.mjs" (suite ${suite})`]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-054#S1
test("a pattern that matches only a folder, a file under node_modules or nothing is refused, one line each", (t) => {
  const patterns = ["folder/*", "node_modules/**/*.test.mjs", "absent.test.mjs"];
  const { status, stdout, stderr, ran } = run(t, {
    "folder/inner/a.test.mjs": testFile("inner"),
    "node_modules/b.test.mjs": testFile("installed"),
  }, ["security", ...patterns]);

  assert.equal(status, 1, stdout + stderr);
  assert.deepEqual(refusals(stderr), patterns.map((pattern) => `node-test: no test file matches "${pattern}" (suite security)`));
  assert.deepEqual(ran, [], stdout);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-054#S2
test("an empty pattern beside a matching one is refused and no test starts", (t) => {
  const { status, stdout, stderr, ran } = run(t, { "a.test.mjs": testFile("a") }, ["unit", "*.test.mjs", "gone/*.test.mjs"]);

  assert.equal(status, 1, stdout + stderr);
  assert.deepEqual(refusals(stderr), ['node-test: no test file matches "gone/*.test.mjs" (suite unit)']);
  assert.deepEqual(ran, [], stdout);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-054#S3
test("patterns that match run their files, braces and ** included, and an option of Node is no pattern", (t) => {
  const { status, stdout, stderr, ran } = run(t, {
    "one/a.test.mjs": testFile("a"),
    "two/deep/er/b.test.mjs": testFile("b"),
    "c.test.mjs": testFile("c"),
  }, ["unit", "--test-concurrency=1", "{one,two}/**/*.test.mjs", "c.test.mjs"]);

  assert.equal(status, 0, stdout + stderr);
  assert.deepEqual(refusals(stderr), []);
  assert.deepEqual(ran, ["a.ran", "b.ran", "c.ran"], stdout);
});
