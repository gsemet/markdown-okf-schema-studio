import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";

import { EvidenceStore } from "../shared/evidenceStore";
import { createRunDirectories, fixtureRoot, freePort, instanceIdFromEnvironment, instanceTag, newInstanceId,
  shortTemporaryRoot, trustedWorkspaceDefinition, vscodeCachePath } from "../shared/runIsolation";

test("instance ids are sortable, unique per call and safe in a folder name", () => {
  const first = newInstanceId(new Date("2026-10-23T03:15:00.123Z"), Buffer.from("a1b2c3d4", "hex"));
  assert.equal(first, "20261023T031500Z-a1b2c3d4");
  const ids = new Set(Array.from({ length: 50 }, () => newInstanceId()));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, /^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{8}$/u);
});

test("the runner can pin the instance id through the environment, anything unsafe is replaced", () => {
  assert.equal(instanceIdFromEnvironment({ STUDIO_E2E_INSTANCE: "20261023T031500Z-aaaa1111" }), "20261023T031500Z-aaaa1111");
  assert.notEqual(instanceIdFromEnvironment({ STUDIO_E2E_INSTANCE: "../../etc" }), "../../etc");
  assert.match(instanceIdFromEnvironment({}), /^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{8}$/u);
});

test("two runs get different user-data and extensions directories, both removed on dispose", () => {
  const first = createRunDirectories(newInstanceId());
  const second = createRunDirectories(newInstanceId());
  try {
    const all = [first.userDataDirectory, first.extensionsDirectory, second.userDataDirectory, second.extensionsDirectory];
    assert.equal(new Set(all).size, 4);
    for (const directory of all) {
      assert.ok(fs.statSync(directory).isDirectory());
      assert.ok(directory.startsWith(shortTemporaryRoot()));
      // Unix sockets only: VS Code uses named pipes on Windows, where the temporary folder is longer.
      if (process.platform !== "win32") {
        assert.ok(directory.length < 60, `${directory} stays far below the ~100 character socket path limit`);
      }
    }
    assert.ok(first.userDataDirectory.includes(instanceTag(first.instanceId)));
  } finally {
    first.dispose();
    second.dispose();
  }
  assert.ok(!fs.existsSync(first.userDataDirectory));
  assert.ok(!fs.existsSync(second.extensionsDirectory));
});

test("a trusted window opens the checkout and the folder under the temporary root the fixtures are written in", () => {
  assert.deepEqual(trustedWorkspaceDefinition("/checkout", "/tmp", "linux").folders, [{ path: "/checkout" }, { path: "/tmp" }]);
  assert.deepEqual(trustedWorkspaceDefinition("/checkout", "/tmp", "darwin").folders, [{ path: "/checkout" }, { path: "/tmp" }]);
  assert.deepEqual(trustedWorkspaceDefinition("C:\\checkout", "C:\\Users\\dev\\Temp", "win32").folders,
    [{ path: "C:\\checkout" }, { path: "C:\\Users\\dev\\Temp\\studio-fixtures" }]);
  // The suites take their fixtures from the same function, so they land inside that folder.
  assert.deepEqual(trustedWorkspaceDefinition("/checkout", shortTemporaryRoot()).folders[1], { path: fixtureRoot() });
});

/** A source file of the checkout under test, as shipped (the compiled test runs from `out/test/site`). */
function source(file: string): string {
  return fs.readFileSync(path.resolve(__dirname, "../../..", file), "utf8");
}

test("the launcher takes the workspace folder and the second folder from shortTemporaryRoot()", () => {
  const launcher = source("test/integration/run-tests.ts");
  assert.match(launcher, /const temporaryRoot = shortTemporaryRoot\(\);/u);
  assert.match(launcher, /fs\.mkdtempSync\(path\.join\(temporaryRoot, `studio-\$\{instanceTag\(instanceId\)\}-w-`\)\)/u);
  assert.match(launcher, /JSON\.stringify\(trustedWorkspaceDefinition\(workspaceRoot, temporaryRoot\)\)/u);
  assert.equal(shortTemporaryRoot(), process.platform === "win32" ? os.tmpdir() : "/tmp");
});

// A machine without `C:\tmp` cannot create a folder under "/tmp", and a "/tmp" path has no drive letter.
test("no real-window launcher or fixture of these suites names /tmp itself", () => {
  for (const file of ["run-tests.ts", "acceptanceRunner.ts", "scroll-sync-suite.ts", "previewEditing.test.ts", "reload-suite.ts"]) {
    assert.doesNotMatch(source(`test/integration/${file}`), /["'`]\/tmp\b/u, file);
  }
});

test("VS Code is downloaded outside the checkout only where Windows could not open its files", () => {
  const localData = "C:\\Users\\dev\\AppData\\Local";
  const short = "C:\\work\\studio";
  const long = `C:\\Users\\dev\\Projects\\studio.worktrees\\${"a".repeat(40)}`;
  assert.equal(vscodeCachePath(short, "win32", localData), undefined);
  assert.equal(vscodeCachePath(long, "win32", localData), path.win32.join(localData, "studio-vscode-test"));
  assert.equal(vscodeCachePath(long, "linux", localData), undefined);
  assert.equal(vscodeCachePath(long, "darwin", localData), undefined);
  // The limit counts the whole cache folder, `.vscode-test` included: 80 characters stay, 81 move.
  const checkoutOf = (cacheLength: number) => `C:\\${"a".repeat(cacheLength - "C:\\\\.vscode-test".length)}`;
  assert.equal(path.win32.join(checkoutOf(80), ".vscode-test").length, 80);
  assert.equal(vscodeCachePath(checkoutOf(80), "win32", localData), undefined);
  assert.notEqual(vscodeCachePath(checkoutOf(81), "win32", localData), undefined);
});

test("simultaneous ports are free and distinct while held", async () => {
  const servers: net.Server[] = [];
  try {
    const ports: number[] = [];
    for (let index = 0; index < 3; index += 1) {
      const port = await freePort();
      ports.push(port);
      const server = net.createServer();
      await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
      servers.push(server);
    }
    assert.equal(new Set(ports).size, 3);
  } finally {
    await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  }
});

test("two evidence stores of the same suite and root never share a folder, instance id or manifest", () => {
  const root = fs.mkdtempSync(`${os.tmpdir()}/isolation-test-`);
  try {
    const first = new EvidenceStore({ suite: "real-input", screenshotRoot: root, environment: {} });
    const second = new EvidenceStore({ suite: "real-input", screenshotRoot: root, environment: {} });
    assert.notEqual(first.directory, second.directory);
    assert.notEqual(first.instanceId, second.instanceId);
    first.writeManifest({ status: "passed" });
    second.writeManifest({ status: "failed" });
    assert.equal(JSON.parse(fs.readFileSync(`${first.directory}/manifest.json`, "utf8")).status, "passed");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
