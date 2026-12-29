/**
 * The VS Code file system port (`src/host-vscode/vscodeFileSystem.ts`) reads with Node and asks
 * `workspace.fs` only for what Node cannot read; the file checks hold over it.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { MAX_INCLUDED_FILE_BYTES, readBoundedText, ResourcePolicy } from "../../src/core/security/resource-policy";
import { isFileNotFound } from "../../src/host-api/fileSystem";
import { createFakeVscode } from "../host/fakeVscode";
import { needsSymlinks } from "../shared/symlinks";

const fake = createFakeVscode({ workspaceRoot: os.tmpdir() });
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nodeModule = require("node:module") as { _load: (request: string, ...rest: unknown[]) => unknown };
const originalLoad = nodeModule._load;
nodeModule._load = function load(request: string, ...rest: unknown[]): unknown {
  return request === "vscode" ? fake.vscode : originalLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createVscodeHost } = require("../../src/host-vscode/vscodeHost") as typeof import("../../src/host-vscode/vscodeHost");

type Read = (uri: { fsPath: string }) => Promise<unknown>;
const workspaceFs = fake.vscode.workspace.fs as unknown as { stat: Read; readFile: Read; readDirectory: Read };

function folderOf(t: TestContext): string {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "vscode-reads-")));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** Counts the reads `workspace.fs` is asked. */
function watchWorkspaceFs(t: TestContext): () => number {
  const mocks = [t.mock.method(workspaceFs, "stat"), t.mock.method(workspaceFs, "readFile"), t.mock.method(workspaceFs, "readDirectory")];
  return () => mocks.reduce((total, mock) => total + mock.mock.callCount(), 0);
}

/** A window whose folder only a file system provider serves, beside the local one. */
function virtualWindow(t: TestContext): void {
  const workspace = fake.vscode.workspace as unknown as { workspaceFolders: unknown[] };
  const folders = workspace.workspaceFolders;
  workspace.workspaceFolders = [...folders, { uri: { scheme: "memfs", fsPath: "/virtual" }, name: "virtual", index: 1 }];
  t.after(() => { workspace.workspaceFolders = folders; });
}

async function readsOfLocalFiles(t: TestContext): Promise<void> {
  const folder = folderOf(t);
  const file = path.join(folder, "sample.md");
  fs.writeFileSync(file, "# Hello\n", "utf8");
  const asked = watchWorkspaceFs(t);
  const { files } = createVscodeHost();
  const info = await files.stat(file);
  assert.deepEqual([info.kind, info.size], ["file", 8]);
  assert.equal(new TextDecoder().decode(await files.readFile(file)), "# Hello\n");
  assert.deepEqual(await files.readDirectory(folder), [["sample.md", "file"]]);
  assert.equal(asked(), 0);
}

async function readsOfMissingFiles(t: TestContext): Promise<void> {
  const missing = path.join(folderOf(t), "missing.md");
  const asked = watchWorkspaceFs(t);
  const { files } = createVscodeHost();
  for (const read of [() => files.stat(missing), () => files.readFile(missing), () => files.readDirectory(missing)]) {
    await assert.rejects(read(), (error: unknown) => isFileNotFound(error));
  }
  assert.equal(asked(), 0);
}

test("local: Node answers and workspace.fs is not asked", readsOfLocalFiles);

test("local, missing file: not found, and workspace.fs is not asked", readsOfMissingFiles);

test("local, access denied: rejected, and not taken for a missing file", async (t) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const promises = require("node:fs/promises") as typeof import("node:fs/promises");
  const denied = async (): Promise<never> => { throw Object.assign(new Error("EACCES: denied"), { code: "EACCES" }); };
  for (const name of ["stat", "readFile", "readdir"] as const) t.mock.method(promises, name, denied);
  for (const name of ["stat", "readFile", "readDirectory"] as const) {
    t.mock.method(workspaceFs, name, () => Promise.reject(Object.assign(new Error("NoPermissions"), { code: "NoPermissions" })));
  }
  const { files } = createVscodeHost();
  const file = path.join(folderOf(t), "locked.md");
  for (const read of [() => files.stat(file), () => files.readFile(file), () => files.readDirectory(file)]) {
    await assert.rejects(read(), (error: unknown) => /EACCES/u.test(String(error)) && !isFileNotFound(error));
  }
});

test("remote (simulated): the same results as local, from the disk of the extension host", async (t) => {
  const env = fake.vscode.env as unknown as { remoteName?: string };
  env.remoteName = "ssh-remote";
  t.after(() => { delete env.remoteName; });
  await readsOfLocalFiles(t);
  await readsOfMissingFiles(t);
});

test("virtual (simulated): a path Node does not find and workspace.fs serves is read through it", async (t) => {
  virtualWindow(t);
  const served = path.join(folderOf(t), "served.md");
  t.mock.method(workspaceFs, "stat", async () => ({ type: 1, size: 6, mtime: 1 }));
  t.mock.method(workspaceFs, "readFile", async () => new TextEncoder().encode("served"));
  t.mock.method(workspaceFs, "readDirectory", async () => [["served.md", 1]]);
  const { files } = createVscodeHost();
  assert.deepEqual(await files.stat(served), { kind: "file", size: 6, mtimeMs: 1 });
  assert.equal(new TextDecoder().decode(await files.readFile(served)), "served");
  assert.deepEqual(await files.readDirectory(path.dirname(served) + "-virtual"), [["served.md", "file"]]);
});

test("virtual (simulated): missing for both is not found; another failure of workspace.fs is not", async (t) => {
  virtualWindow(t);
  const file = path.join(folderOf(t), "nowhere.md");
  let code = "FileNotFound";
  t.mock.method(workspaceFs, "readFile", () => Promise.reject(Object.assign(new Error(code), { code })));
  const { files } = createVscodeHost();
  await assert.rejects(files.readFile(file), (error: unknown) => isFileNotFound(error));
  code = "Unavailable";
  await assert.rejects(files.readFile(file), (error: unknown) => !isFileNotFound(error));
});

test("a broken link is what workspace.fs says of it, not a missing file", needsSymlinks, async (t) => {
  const link = path.join(folderOf(t), "broken");
  fs.symlinkSync(`${link}-nowhere`, link);
  t.mock.method(workspaceFs, "stat", async () => ({ type: 64, size: 0, mtime: 0 }));
  assert.equal((await createVscodeHost().files.stat(link)).kind, "other");
});

test("on macOS a directory gives composed names, as workspace.fs does", async (t) => {
  const folder = folderOf(t);
  fs.writeFileSync(path.join(folder, "e\u0301.md"), "x", "utf8");
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
  t.after(() => Object.defineProperty(process, "platform", platform));
  assert.deepEqual(await createVscodeHost().files.readDirectory(folder), [["\u00e9.md", "file"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-008#S3
test("over the VS Code host's files, the resource checks refuse what they refused", async (t) => {
  const base = folderOf(t);
  const root = path.join(base, "root");
  const outside = path.join(base, "outside");
  fs.mkdirSync(path.join(root, "folder"), { recursive: true });
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "other.md"), "x", "utf8");
  fs.writeFileSync(path.join(root, "large.md"), Buffer.alloc(MAX_INCLUDED_FILE_BYTES + 1));
  // A junction needs no rights on Windows; elsewhere it is a plain link.
  fs.symlinkSync(outside, path.join(root, "leaves"), "junction");
  const policy = new ResourcePolicy(createVscodeHost().files, [{ label: "workspace", directory: root }]);
  const refusal = async (request: string): Promise<string> => {
    const read = await readBoundedText(policy, request, root);
    assert.equal(read.ok, false, request);
    return read.ok ? "" : read.refusal;
  };
  assert.equal(await refusal("../outside/other.md"), "resource-outside-root");
  assert.equal(await refusal("leaves/other.md"), "symlink-escape");
  assert.equal(await refusal("folder"), "missing-resource");
  assert.equal(await refusal("large.md"), "too-large");
});
