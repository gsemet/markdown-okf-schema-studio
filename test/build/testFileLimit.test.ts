/**
 * The time limit of a test file in `scripts/node-test.mjs`, on test files made in a temporary folder:
 * one with a test that never ends, one whose tests pass but whose process stays alive, and one that
 * passes. Each hung file starts a child process that starts its own, both detached, as a browser is.
 * Every process writes its id, so the test can tell that none is left. The test signals no process by
 * id: an ended process's id can be another's by then. Each process ends itself once the test writes its
 * `stop` file. A second run has no `ps` to list processes with: the file is still stopped.
 */
import * as assert from "node:assert/strict";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

const RUNNER = path.resolve(__dirname, "../../../scripts/node-test.mjs");
const SIGNAL_REPORTER = path.resolve(__dirname, "../../../scripts/node-test-signals.mjs");
/** Long enough for the hung files to start their processes on a loaded machine. */
const LIMIT_MS = 20_000;
/** A runner that stops nothing is given up on after this time. */
const GIVE_UP_MS = 120_000;
/** A limit that no running file reaches: only a record that says it started at 0 is past it. */
const UNREACHED_LIMIT_MS = 1e12;

const TREE = `import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";

export function record(name) {
  fs.writeFileSync(new URL("./pids/" + name, import.meta.url), String(process.pid));
  // A process the runner left ends by itself when the test is over.
  setInterval(() => { if (fs.existsSync(new URL("./stop", import.meta.url))) process.exit(0); }, 100);
}

const self = fileURLToPath(import.meta.url);
export function start(label, role) {
  spawn(process.execPath, [self, label, role], { detached: true, stdio: "ignore" }).unref();
}

if (process.argv[1] === self) {
  const [label, role] = process.argv.slice(2);
  record(label + "-" + role);
  if (role === "child") start(label, "grandchild");
  setInterval(() => {}, 1000);
}
`;

const FILES: Record<string, string> = {
  "tree.mjs": TREE,
  "hung-test.test.mjs": `import { test } from "node:test";
import { record, start } from "./tree.mjs";

test("never ends", async () => {
  record("test-file");
  start("test", "child");
  await new Promise(() => setInterval(() => {}, 1000));
});
`,
  "alive-process.test.mjs": `import { test } from "node:test";
import { record, start } from "./tree.mjs";

test("passes and leaves the process alive", () => {
  record("alive-file");
  start("alive", "child");
  setInterval(() => {}, 1000);
});
`,
  "passing.test.mjs": `import { test } from "node:test";

test("adds two numbers", () => {});
`,
};

/** One hung file that starts no process: without `ps`, a started one could not be found. */
const ALONE: Record<string, string> = {
  "tree.mjs": TREE,
  "alone.test.mjs": `import { test } from "node:test";
import { record } from "./tree.mjs";

test("never ends", async () => {
  record("alone-file");
  await new Promise(() => setInterval(() => {}, 1000));
});
`,
};

/** Windows lists no process with `ps`: this preload makes the runner take the path of the other systems. */
const AS_ON_LINUX = "data:text/javascript,Object.defineProperty(process,'platform',{value:'linux'})";

/** True while the process runs. A process that ended and waits to be collected (Linux) does not run. */
function runs(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return !/^\d+ \(.*\) Z /su.test(fs.readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return true;
  }
}

/**
 * Runs the `unit` suite of the runner on these files, in a temporary folder, with a short limit. `status`
 * is "no end" when the runner stopped nothing in time. With `timed` false, for a case whose outcome must
 * not depend on how long the machine takes, no running file reaches the limit and the runner is waited
 * for however long it takes: one that never ends is stopped by the file limit of the run of this test.
 */
async function runSuite(
  t: TestContext,
  files: Record<string, string>,
  { nodeArgs = [], variables = {}, timed = true }: { nodeArgs?: string[]; variables?: NodeJS.ProcessEnv; timed?: boolean } = {},
): Promise<{ status: number | null | "no end"; output: string; root: string; pids: () => Map<string, number> }> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "test-file-limit-"));
  fs.mkdirSync(path.join(root, "pids"));
  fs.mkdirSync(path.join(root, "scripts"));
  // The runner loads this file of the folder it runs in: these test files need no MyST patch.
  fs.writeFileSync(path.join(root, "scripts", "register-myst-patches.mjs"), "");
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), text);
  const pids = (): Map<string, number> => new Map(fs.readdirSync(path.join(root, "pids"))
    .map((name) => [name, Number(fs.readFileSync(path.join(root, "pids", name), "utf8"))]));

  // Without this variable, `node --test` started by a test runs no file.
  const limit = timed ? LIMIT_MS : UNREACHED_LIMIT_MS;
  const environment: NodeJS.ProcessEnv = { ...process.env, STUDIO_TEST_FILE_LIMIT_MS: String(limit) };
  delete environment.NODE_TEST_CONTEXT;
  // Windows names it `Path`: a second spelling would be a second variable.
  if (variables.PATH !== undefined) for (const name of Object.keys(environment)) if (name.toUpperCase() === "PATH") delete environment[name];
  const runner = spawn(process.execPath, [...nodeArgs, RUNNER, "unit", "*.test.mjs"], { cwd: root, env: { ...environment, ...variables } });
  t.after(async () => {
    fs.writeFileSync(path.join(root, "stop"), "");
    await left(pids());
    // Through its handle, which cannot reach another process.
    if (runner.exitCode === null) runner.kill("SIGKILL");
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let output = "";
  runner.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  runner.stderr.on("data", (chunk: Buffer) => { output += chunk.toString(); });
  const status = await new Promise<number | null | "no end">((resolve) => {
    const giveUp = timed ? setTimeout(() => resolve("no end"), GIVE_UP_MS) : undefined;
    runner.on("close", (code) => { clearTimeout(giveUp); resolve(code); });
  });
  return { status, output, root, pids };
}

/** The names of the started processes that still run, after they had a moment to be collected. */
async function left(started: Map<string, number>): Promise<string[]> {
  const running = (): string[] => [...started].filter(([, pid]) => runs(pid)).map(([name]) => name);
  for (let attempt = 0; attempt < 50 && running().length > 0; attempt++) await new Promise((resolve) => setTimeout(resolve, 100));
  return running();
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S2
test("a test file over its time limit is stopped with its processes and named, the others run to their end", { timeout: GIVE_UP_MS + 60_000 }, async (t) => {
  const { status, output, pids } = await runSuite(t, FILES);

  assert.equal(status, 1, output);
  const limit = `still running after the limit of ${LIMIT_MS / 1000} s`;
  assert.match(output, new RegExp(`hung-test\\.test\\.mjs is ${limit}.*\\(running test: never ends\\)`, "u"), output);
  assert.match(output, new RegExp(`alive-process\\.test\\.mjs is ${limit}[^(\\n]*\\n`, "u"), output);
  assert.match(output, /✔ adds two numbers/u, output);
  const started = pids();
  assert.deepEqual([...started.keys()].sort(), ["alive-child", "alive-file", "alive-grandchild", "test-child", "test-file", "test-grandchild"], output);
  assert.deepEqual(await left(started), [], output);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S1
test("when the processes cannot be listed, the file over its time limit is still stopped and named", { timeout: GIVE_UP_MS + 60_000 }, async (t) => {
  const { status, output, pids } = await runSuite(t, ALONE, {
    nodeArgs: process.platform === "win32" ? ["--import", AS_ON_LINUX] : [],
    // A folder that does not exist: no `ps` is found.
    variables: { PATH: path.join(os.tmpdir(), "test-file-limit-no-commands") },
  });

  assert.equal(status, 1, output);
  assert.match(output, /cannot check the time of the test files: ps failed/u, output);
  assert.match(output, /FAILED, stopped at the limit of [^\n]*alone\.test\.mjs/u, output);
  assert.deepEqual([...pids().keys()], ["alone-file"], output);
  assert.deepEqual(await left(pids()), [], output);
});

/**
 * A file that leaves, in the runner's folder, the record of an overdue file (started at 0) under the id
 * of a process the runner did not start, as the record of an ended file does once that id is another
 * process's. The runner's folder is found under the temporary folder of the run.
 */
const STRANGER: Record<string, string> = {
  "stale.test.mjs": `import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

test("leaves a stale record", async () => {
  const folder = fs.readdirSync(os.tmpdir()).find((name) => name.startsWith("node-test-watch-"));
  const stranger = Number(process.env.STRANGER_PID);
  const record = path.join(os.tmpdir(), folder, stranger + ".json");
  fs.writeFileSync(record, JSON.stringify({ file: "gone.test.mjs", parent: process.ppid, startedAt: 0 }));
  // The runner drops the record at its next check.
  while (fs.existsSync(record)) await new Promise((resolve) => setTimeout(resolve, 50));
});
`,
};

// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S3
test("the record of an overdue file never stops a process the runner did not start", async (t) => {
  const stranger = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  t.after(() => stranger.kill("SIGKILL"));
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "test-file-limit-tmp-"));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

  const { status, output } = await runSuite(t, STRANGER, {
    variables: { TMPDIR: temporary, TEMP: temporary, TMP: temporary, STRANGER_PID: String(stranger.pid) },
    timed: false,
  });

  assert.equal(status, 0, output);
  assert.doesNotMatch(output, /still running after the limit/u, output);
  assert.equal(stranger.exitCode, null, output);
  assert.equal(stranger.signalCode, null, output);
  assert.equal(runs(stranger.pid!), true, "the process the runner did not start was stopped");
});

test("the runner reports a passing and a failing test, on screen and in the JUnit file, with no warning of too many listeners", async (t) => {
  const { status, output, root } = await runSuite(t, {
    "passing.test.mjs": FILES["passing.test.mjs"],
    "failing.test.mjs": `import { test } from "node:test";

test("subtracts two numbers", () => { throw new Error("no"); });
`,
  }, {
    // A machine that hides warnings must not make this pass: an undefined variable is not passed on.
    variables: { NODE_NO_WARNINGS: undefined, NODE_OPTIONS: undefined },
    timed: false,
  });

  assert.equal(status, 1, output);
  assert.doesNotMatch(output, /MaxListenersExceededWarning/u, output);
  assert.match(output, /✔ adds two numbers/u, output);
  assert.match(output, /✖ subtracts two numbers/u, output);
  assert.match(output, /✖ failing tests:[\s\S]*✖ subtracts two numbers/u, output);
  const junit = fs.readFileSync(path.join(root, "out", "reports", "unit", "tests-unit.xml"), "utf8");
  assert.match(junit, /<testcase name="adds two numbers"/u, junit);
  assert.match(junit, /<testcase name="subtracts two numbers"/u, junit);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S4
test("a test file that a signal ends is named with the signal", async (t) => {
  const { status, output } = await runSuite(t, {
    "killed.test.mjs": `import { test } from "node:test";

test("ends its own process", () => process.kill(process.pid, "SIGKILL"));
`,
  }, { timed: false });

  assert.equal(status, 1, output);
  // Windows has no signals: the file ends with an exit code.
  if (process.platform !== "win32") assert.match(output, /node-test: [^\n]*killed\.test\.mjs was ended by the signal SIGKILL/u, output);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-048#S4
test("the signal reporter names a file ended by a signal and says nothing about another failure", async () => {
  const reporter = require(SIGNAL_REPORTER) as {
    default: (events: AsyncIterable<unknown>) => AsyncIterable<string>;
  };
  const failure = (name: string, error: object) => ({ type: "test:fail", data: { name, details: { error } } });
  async function* events(): AsyncIterable<unknown> {
    yield failure("out/test/a.test.js", { exitCode: null, signal: "SIGKILL" });
    yield failure("an assertion", { code: "ERR_TEST_FAILURE" });
    yield { type: "test:pass", data: { name: "passes", details: {} } };
  }
  let said = "";
  for await (const line of reporter.default(events())) said += line;

  assert.equal(said, "node-test: out/test/a.test.js was ended by the signal SIGKILL\n");
});
