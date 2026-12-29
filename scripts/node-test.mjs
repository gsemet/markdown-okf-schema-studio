// Runs a Node test suite: `node scripts/node-test.mjs <suite> <pattern>...`. The spec report goes to
// stdout and the JUnit report to out/reports/<suite>/tests-<suite>.xml, whose folder is created
// first. Node expands the patterns itself, so no shell is involved: npm runs scripts with cmd.exe
// on Windows and with sh elsewhere.
//
// A pattern that matches no file is refused before any test starts: Node would run nothing for it and
// pass. An argument that starts with `-` is an option of Node, not a pattern: give its value with `=`.
//
// The suites that `just check` runs (LIMITED_SUITES) limit the time of each test file: a file still
// running after FILE_LIMIT_MS is stopped with every process it started and named, the other files run
// to their end, and the run fails. node-test-watch.mjs, loaded into each test file process, records
// its process id, its file and its running test for this runner.
//
// A file that a signal ends is named with the signal (node-test-signals.mjs): the spec report only says
// that it failed.
//
// There are two reporters, not three: node-test-spec.mjs, which gives the spec report with the lines
// that name a signal, and the JUnit one. Node puts 4 `end` listeners on its event stream for each
// reporter, so a third one passes the limit of 10 and Node prints MaxListenersExceededWarning.
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** Leaves room for the slowest sound file: the edit equality test of the web host took 994 s. */
const FILE_LIMIT_MS = 30 * 60_000;
/** The other suites allow some of their tests several minutes: they have no limit per file. */
const LIMITED_SUITES = new Set(["unit", "security", "clip-kit"]);
const CHECK_EVERY_MS = 1000;

const [suite, ...patterns] = process.argv.slice(2);
if (!suite || patterns.length === 0) {
  console.error("usage: node scripts/node-test.mjs <suite> <pattern>...");
  process.exit(2);
}

/** True when the pattern names at least one file, expanded as Node's test runner expands it. */
function matchesAFile(pattern) {
  return fs.globSync(pattern, { exclude: (name) => name === "node_modules" })
    .some((match) => fs.statSync(match, { throwIfNoEntry: false })?.isFile());
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-054
const unmatched = patterns.filter((pattern) => !pattern.startsWith("-") && !matchesAFile(pattern));
if (unmatched.length > 0) {
  for (const pattern of unmatched) console.error(`node-test: no test file matches "${pattern}" (suite ${suite})`);
  process.exit(1);
}

const reports = path.join("out", "reports", suite);
fs.mkdirSync(reports, { recursive: true });

// The environment variable shortens the limit for the test of this runner.
const limitMs = Number(process.env.STUDIO_TEST_FILE_LIMIT_MS) || FILE_LIMIT_MS;
const watched = LIMITED_SUITES.has(suite) ? fs.mkdtempSync(path.join(os.tmpdir(), "node-test-watch-")) : undefined;
const stopped = [];

/** True while the process exists. */
function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Sends a signal to a process that may have ended meanwhile. */
function signal(pid, name) {
  try {
    process.kill(pid, name);
  } catch {
    // Already gone.
  }
}

/**
 * Runs a process command of the stop. It has no time limit: the line before names it, so that the
 * output of a run that never ends, or ends late, says what it waited for and for how long.
 */
function timedCommand(what, command, args, options) {
  console.log(`node-test: ${what}`);
  const started = Date.now();
  const answer = spawnSync(command, args, options);
  console.log(`node-test: ${what} took ${Date.now() - started} ms (exit ${answer.status ?? answer.error?.message})`);
  return answer;
}

/**
 * The id of the parent of a running process, or undefined when it cannot be read. The record of a file
 * that ended can still be there when the system has given its process id to another process. The read
 * has no time limit, as those of the stop have none: cut short on a busy machine, it would count as one
 * that cannot be read, and the other process would be stopped.
 */
function parentOf(pid) {
  const [command, args] = process.platform === "win32"
    ? ["powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').ParentProcessId`]]
    : ["ps", ["-o", "ppid=", "-p", String(pid)]];
  const answer = timedCommand(`reading the parent of process ${pid}`, command, args, { encoding: "utf8" });
  const parent = Number(answer.stdout?.trim());
  return answer.status === 0 && parent > 0 ? parent : undefined;
}

/** The processes under `root` (not on Windows): its descendants, and the groups that one of them leads. */
function processesUnder(root) {
  const list = timedCommand("listing the processes", "ps", ["-A", "-o", "pid=,ppid=,pgid="], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (list.status !== 0) throw new Error(`ps failed: ${list.error?.message ?? list.stderr}`);
  const processes = list.stdout.split("\n").map((line) => line.trim().split(/\s+/u).map(Number)).filter((entry) => entry.length === 3);
  const found = new Set([root]);
  for (let before = 0; before !== found.size;) {
    before = found.size;
    for (const [pid, parent, group] of processes) if (found.has(parent) || found.has(group)) found.add(pid);
  }
  return [...found];
}

/**
 * Stops a process and every process it started, while it still exists (a dead parent loses its
 * children). Windows walks the tree with taskkill. Elsewhere a browser leads a process group of its
 * own, so the tree is walked by parent ids: each process is suspended first, so that it starts no
 * other one, until a pass finds nothing new, and then all are killed.
 */
function stopTree(root) {
  if (process.platform === "win32") {
    timedCommand(`stopping the tree of process ${root}`, "taskkill", ["/PID", String(root), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  const suspended = new Set();
  let found = [root];
  try {
    while (found.length > 0) {
      for (const pid of found) {
        signal(pid, "SIGSTOP");
        suspended.add(pid);
      }
      found = processesUnder(root).filter((pid) => !suspended.has(pid));
    }
  } finally {
    // Also when `ps` fails: a process left suspended never ends, and the run would not either.
    for (const pid of suspended) signal(pid, "SIGKILL");
  }
}

/** The text of a record of the watch folder, or "" when there is none. */
function recorded(name) {
  try {
    return fs.readFileSync(path.join(watched, name), "utf8");
  } catch {
    return "";
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-048
function stopOverdueFiles() {
  for (const name of fs.readdirSync(watched).filter((entry) => entry.endsWith(".json"))) {
    const pid = Number(path.basename(name, ".json"));
    if (!isRunning(pid)) {
      fs.rmSync(path.join(watched, name), { force: true });
      continue;
    }
    let record;
    try {
      record = JSON.parse(recorded(name));
    } catch {
      continue; // Being written: read at the next check.
    }
    if (record.parent !== runner.pid || Date.now() - record.startedAt < limitMs) continue;
    // Stopped only while it is still a child of the runner: the id of an ended file can be another
    // process's by now. When the parent cannot be read, the file is still stopped.
    const parent = parentOf(pid);
    if (parent !== undefined && parent !== runner.pid) {
      fs.rmSync(path.join(watched, name), { force: true });
      continue;
    }
    const file = path.relative(process.cwd(), record.file);
    const running = recorded(`${pid}.test`);
    console.log(
      `node-test: ${file} is still running after the limit of ${limitMs / 1000} s for a test file: ` +
        `stopping it and every process it started${running ? ` (running test: ${running})` : ""}`,
    );
    // Before the stop, which throws when `ps` fails: the run still ends naming the file.
    stopped.push(file);
    stopTree(pid);
    fs.rmSync(path.join(watched, name), { force: true });
  }
}

const runner = spawn(
  process.execPath,
  [
    ...(watched ? ["--import", new URL("./node-test-watch.mjs", import.meta.url).href] : []),
    "--import",
    "./scripts/register-myst-patches.mjs",
    "--test",
    `--test-reporter=${new URL("./node-test-spec.mjs", import.meta.url).href}`,
    "--test-reporter-destination=stdout",
    "--test-reporter=junit",
    `--test-reporter-destination=${path.join(reports, `tests-${suite}.xml`)}`,
    ...patterns,
  ],
  {
    stdio: "inherit",
    env: watched ? { ...process.env, STUDIO_TEST_WATCH_DIR: watched } : process.env,
  },
);
const check = watched
  ? setInterval(() => {
      try {
        stopOverdueFiles();
      } catch (error) {
        console.error(`node-test: cannot check the time of the test files: ${error.message}`);
      }
    }, CHECK_EVERY_MS)
  : undefined;
runner.on("error", (error) => {
  throw error;
});
runner.on("exit", (status) => {
  clearInterval(check);
  if (watched) fs.rmSync(watched, { recursive: true, force: true, maxRetries: 5 });
  if (stopped.length > 0) console.log(`node-test: FAILED, stopped at the limit of ${limitMs / 1000} s: ${stopped.join(", ")}`);
  process.exitCode = stopped.length > 0 ? 1 : (status ?? 1);
});
