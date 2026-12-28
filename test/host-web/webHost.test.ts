/**
 * The host services of the web host (CR 596): the whole `HostServices` with no cast, the paths it
 * maps, the links it hands to the application, the author of a comment, and the ports that answer
 * "nothing" (no process, no watcher, no repository, no setting).
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { HostServices } from "../../src/host-api/index";
import type { HostUi } from "../../src/host-api/hostUi";
import { EventSource } from "../../src/host-api/events";
import type { ColorTheme } from "../../src/host-api/colorTheme";
import type { OpenTarget } from "../../src/host-web/types";
import { createWebDocumentStore } from "../../src/host-web/webDocumentStore";
import { createWebFiles, WEB_ROOT } from "../../src/host-web/webFiles";
import { createWebHost, WEB_CAPABILITIES } from "../../src/host-web/webHost";
import { isPathWithin } from "../../src/session/sessionDocuments";
import { fakeApp } from "./harness";

const noUi: HostUi = {
  showInformation: () => Promise.resolve(undefined),
  showWarning: () => Promise.resolve(undefined),
  showError: () => Promise.resolve(undefined),
  pickFile: () => Promise.resolve(undefined),
  pickSaveFile: () => Promise.resolve(undefined),
  confirm: () => Promise.resolve(false),
  showProblems: () => Promise.resolve(),
  setPreviewEditing: () => undefined,
  readClipboard: () => Promise.resolve(""),
  writeClipboard: () => Promise.resolve(),
};

function fixture(options: { userName?: string; find?: (pattern: string, limit: number) => string[] } = {}) {
  const app = fakeApp({ "docs/a.md": "A", "docs/b.md": "B" }, options.find ? { find: options.find } : {});
  const documents = createWebDocumentStore();
  documents.add("file:///project/docs/a.md", "A", "/project/docs/a.md");
  const opened: OpenTarget[] = [];
  const theme: ColorTheme = { kind: "light", onDidChange: new EventSource<unknown>().event } as unknown as ColorTheme;
  const files = createWebFiles(app.files);
  const host: HostServices = createWebHost({
    documents,
    files,
    ui: noUi,
    theme,
    ...(options.userName !== undefined ? { userName: options.userName } : {}),
    documentFolder: "/project/docs",
    onOpen: (target) => { opened.push(target); },
  });
  return { app, host, documents, opened, files };
}

test("the host has what a page in a window has: undo, no save, no process, no watch, no pairing, no trust", () => {
  const { host } = fixture();
  assert.equal(host.capabilities, WEB_CAPABILITIES);
  assert.deepEqual(WEB_CAPABILITIES, { undo: true, save: false, processes: false, watch: false, editorPairing: false, trust: false });
  assert.equal(host.processes.platform, "web");
  assert.deepEqual(host.workspace.folders().map((folder) => folder.path), [WEB_ROOT]);
  assert.equal(host.workspace.folderOf("/project/docs/a.md")?.path, WEB_ROOT);
  assert.equal(host.workspace.folderOf("/etc/passwd"), undefined, "a path outside the root belongs to no folder");
  assert.equal(host.editors.active(), undefined);
  assert.deepEqual(host.editors.visible(), []);
});

test("a path is canonical below the root, and a source exists once the application's file was seen", async () => {
  const { host, files } = fixture();
  assert.equal(host.paths.canonicalPath("/project/docs/../docs/a.md"), "/project/docs/a.md");
  assert.equal(host.paths.sourceExists("/project/docs/a.md"), false, "not read yet");
  await files.readFile("/project/docs/a.md");
  assert.equal(host.paths.sourceExists("/project/docs/a.md"), true);
  assert.equal(host.paths.sourceExists("/project/docs/missing.md"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S1
test("a dropped project file stays inside the workspace folder by its real path too", () => {
  const { host } = fixture();
  const file = "/project/docs/The Guide.md";
  const [folder] = host.workspace.folders();
  assert.equal(host.workspace.folderOf(file)?.path, WEB_ROOT);
  assert.equal(isPathWithin(host.paths.canonicalPath(folder!.path), host.paths.canonicalPath(file)), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S1
test("a document the session shows is handed to the application as a file below the root, with its line", async () => {
  const { host, documents, opened } = fixture();
  documents.add("file:///project/docs/b.md", "B", "/project/docs/b.md");
  assert.equal(await host.navigation.showDocument("file:///project/docs/b.md"), "other");
  await host.navigation.showDocument("file:///project/docs/b.md", { start: { line: 4, character: 0 }, end: { line: 4, character: 2 } } as never);
  await host.navigation.showDocument("file:///project/docs/b.md", undefined, { line: 9 } as never);
  assert.deepEqual(opened, [{ file: "docs/b.md" }, { file: "docs/b.md", line: 5 }, { file: "docs/b.md", line: 9 }]);
  await host.navigation.showDocument("file:///elsewhere/c.md");
  assert.equal(opened.length, 3, "a document outside the root is no file of the application");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S2
test("a link to an address is handed to the application and never opened by the Studio", async () => {
  const { host, opened } = fixture();
  assert.equal(await host.navigation.openExternal("https://example.test/page"), true);
  assert.deepEqual(opened, [{ url: "https://example.test/page" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-008#S2
test("the author of a comment is the application's user name, trimmed, and none when it is empty", () => {
  assert.equal(fixture({ userName: "  Ada  " }).host.paths.userName(), "Ada");
  assert.equal(fixture({ userName: "   " }).host.paths.userName(), undefined, "the session then names the author Anonymous");
  assert.equal(fixture().host.paths.userName(), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S1
test("the files of the host are the application's: a path outside the root is never given to it", async () => {
  const { host, app } = fixture();
  await assert.rejects(async () => host.files.readFile("/etc/passwd"));
  await assert.rejects(async () => host.files.readFile("/project/../secret.md"));
  assert.deepEqual(app.calls.read, []);
});

test("the ports with nothing to give answer nothing: no process, no repository, no setting, no watched file", async () => {
  const { host } = fixture();
  await assert.rejects(async () => host.processes.run("git", [], {} as never));
  assert.equal(await host.vcs.headText("file:///project/docs/a.md", 1), undefined);
  assert.equal(await host.vcs.userName("file:///project/docs/a.md"), undefined);
  assert.equal(host.settings.section("x").get("k", 7), 7, "a setting is always its default");
  const watcher = host.watcher.watch(undefined, "**/*");
  let fired = 0;
  watcher.onDidChange(() => { fired += 1; });
  watcher.dispose();
  assert.equal(fired, 0);
  const diagnostics = host.diagnostics.create("x");
  diagnostics.set("a" as never, []);
  assert.equal(diagnostics.has("a" as never), false);
  assert.equal(host.workspace.trusted, true);
  const linked = host.linkedTargets.watch("/project/x.md", () => undefined);
  assert.equal(linked.state().status, "watching");
  linked.dispose();
  assert.equal(linked.state().status, "closed");
});

test("the workspace search is the application's find, and falls back on the folder of the document without it", async () => {
  const withFind = fixture({ find: (pattern) => [pattern === "**/*.md" ? "docs/a.md" : "none"] });
  const found = await withFind.host.workspace.findFiles({ base: WEB_ROOT, pattern: "**/*.md" } as never);
  assert.ok(JSON.stringify(found).includes("docs/a.md"), JSON.stringify(found));
  assert.equal(withFind.app.calls.find.length, 1);
  const without = fixture();
  await without.host.workspace.findFiles({ base: WEB_ROOT, pattern: "*.md" } as never);
  assert.equal(without.app.calls.find.length, 0);
  assert.ok(without.app.calls.list.length > 0, "the folder of the document is listed instead");
});
