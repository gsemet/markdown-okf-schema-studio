// Loaded by scripts/node-test.mjs with `node --import` into the test file processes of a suite whose
// files have a time limit. It writes, into the runner's folder, `<pid>.json` (the file, the parent
// process and when it started) and `<pid>.test` (the running test, empty between tests).
import * as fs from "node:fs";
import * as path from "node:path";
import { isMainThread } from "node:worker_threads";

const folder = process.env.STUDIO_TEST_WATCH_DIR;
// NODE_TEST_CONTEXT: set by `node --test` in the process of a test file.
if (folder && process.env.NODE_TEST_CONTEXT && isMainThread) {
  // The processes a test starts are not test files.
  delete process.env.STUDIO_TEST_WATCH_DIR;
  // Kept before a test can replace it with a mock.
  const write = fs.writeFileSync;
  const record = (suffix, text) => {
    try {
      write(path.join(folder, `${process.pid}${suffix}`), text);
    } catch {
      // The runner ended and removed its folder: nothing reads the record.
    }
  };
  record(".json", JSON.stringify({ file: process.argv[1], parent: process.ppid, startedAt: Date.now() }));
  const { beforeEach, afterEach } = await import("node:test");
  beforeEach((context) => record(".test", context.fullName ?? context.name));
  afterEach(() => record(".test", ""));
}
