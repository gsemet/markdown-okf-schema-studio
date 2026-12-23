/**
 * The files port of the web host over the application's `files` (CR 596): nothing outside the root,
 * no comment file, no write, the cache until `refresh`, the search with and without a `find`.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { appPathOf, createWebFiles, internalPathOf, isAppPath, WEB_ROOT } from "../../src/host-web/webFiles";
import { fakeApp } from "./harness";

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const asked = (app: ReturnType<typeof fakeApp>): number => app.calls.read.length + app.calls.list.length + app.calls.url.length + app.calls.find.length;

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S1
test("the application's path of an internal path is relative to the root, and a path that leaves the root has none", () => {
  assert.equal(appPathOf("/project"), "");
  assert.equal(appPathOf("/project/a/b.md"), "a/b.md");
  assert.equal(appPathOf("/project/a/../b.md"), "b.md");
  assert.equal(appPathOf("/project/./a.md"), "a.md");
  assert.equal(appPathOf("C:\\project\\a\\b.md"), "a/b.md", "a Windows path of the root maps like the POSIX one");
  for (const outside of ["/project/../etc/passwd", "/other/a.md", "/projectx/a.md", "/", "relative/../../x", "/project/a/../../x"]) {
    assert.equal(appPathOf(outside), undefined, outside);
  }
  assert.equal(internalPathOf(""), WEB_ROOT);
  assert.equal(internalPathOf("a/b.md"), "/project/a/b.md");
  for (const good of ["", "a.md", "a/b/c.md"]) assert.equal(isAppPath(good), true, good);
  for (const bad of ["/a.md", "a/../b", "./a", "a//b", "a\\b", "a/", "..", "a\0b"]) assert.equal(isAppPath(bad), false, bad);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S1
test("a read, a listing, an address, a stat and a search outside the root never reach the application", async () => {
  const app = fakeApp({ "a.md": "text" }, { find: () => ["../secret.md", "/abs.md", "a\\b.md", "ok.md", "x/../y.md", ""] });
  const files = createWebFiles(app.files);
  for (const path of ["/project/../secret.md", "/etc/passwd", "/projectx/a.md", "..\\x", "/project/a/../../x"]) {
    await assert.rejects(() => files.readFile(path), { code: "ENOENT" }, path);
    await assert.rejects(() => files.readDirectory(path), { code: "ENOENT" }, path);
    await assert.rejects(() => files.stat(path), { code: "ENOENT" }, path);
    await assert.rejects(() => files.realpath(path), { code: "ENOENT" }, path);
    assert.equal(await files.assetUrl(path), null, path);
  }
  assert.equal(asked(app), 0, "the application was asked for none of them");
  assert.deepEqual(await files.search("*.md", 10), ["ok.md"], "what the application finds outside the root, or that is no path, is dropped");
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/etc", maxResults: 10 }, "/project"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S2
// @tests_req SwRS-MDOKFSTUDIO-EMBED-008#S1
test("a comment file is never asked, and is left out of every listing and search", async () => {
  const app = fakeApp({ "a.md": "text", "a.md.comments.json": "{}", "dir/b.md.comments.json": "{}" }, {
    find: () => ["a.md", "a.md.comments.json", "dir/b.md.comments.json"],
  });
  app.folders.set("", [{ name: "a.md", type: "file" }, { name: "a.md.comments.json", type: "file" }, { name: "dir", type: "directory" }]);
  const files = createWebFiles(app.files);
  await assert.rejects(() => files.readFile("/project/a.md.comments.json"), { code: "ENOENT" });
  await assert.rejects(() => files.stat("/project/dir/b.md.comments.json"), { code: "ENOENT" });
  assert.equal(await files.assetUrl("/project/a.md.comments.json"), null);
  assert.deepEqual((await files.readDirectory("/project")).map(([name]) => name), ["a.md", "dir"]);
  assert.deepEqual(await files.search("**", 10), ["a.md"]);
  assert.deepEqual(app.calls.read, []);
  assert.deepEqual(app.calls.url, []);
  assert.equal(files.seen("/project/a.md.comments.json"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S3
test("a file that is not there is not found; one that cannot be read fails with the application's error, which is asked again", async () => {
  const app = fakeApp({ "ok.md": "fine", "bad.md": "x" });
  app.unreadable.add("bad.md");
  const files = createWebFiles(app.files);
  await assert.rejects(() => files.readFile("/project/missing.md"), { code: "ENOENT" });
  await assert.rejects(() => files.readFile("/project/bad.md"), /cannot read bad\.md/u);
  await assert.rejects(() => files.readFile("/project/bad.md"), /cannot read bad\.md/u);
  assert.equal(app.calls.read.filter((path) => path === "bad.md").length, 2, "a failure is not remembered");
  assert.equal(decode(await files.readFile("/project/ok.md")), "fine");
  assert.equal(decode(await files.readFile("/project/ok.md")), "fine");
  assert.equal(app.calls.read.filter((path) => path === "ok.md").length, 1, "an answer is cached");
  const stat = await files.stat("/project/ok.md");
  assert.deepEqual(stat, { kind: "file", size: 4, mtimeMs: 0 });
  assert.equal((await files.stat("/project")).kind, "directory");
  await assert.rejects(() => files.stat("/project/missing.md"), { code: "ENOENT" });
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S3
test("a folder the application cannot read as text, but lists, has the stat of a folder", async () => {
  const app = fakeApp({ "docs/a.md": "x" });
  app.unreadable.add("docs");
  const files = createWebFiles(app.files);
  assert.equal((await files.stat("/project/docs")).kind, "directory");
  assert.deepEqual(await files.readDirectory("/project/docs"), [["a.md", "file"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S3
test("a listed binary file the application cannot read as text has the stat of a file, while readFile still rejects", async () => {
  const app = fakeApp({ "images/logo.png": "not-utf8", "data/blob.bin": "not-utf8" });
  app.unreadable.add("images/logo.png");
  app.unreadable.add("data/blob.bin");
  const files = createWebFiles(app.files);
  assert.deepEqual(await files.stat("/project/images/logo.png"), { kind: "file", size: 0, mtimeMs: 0 });
  assert.deepEqual(app.calls.read, [], "a known binary media file is resolved from its folder listing without a failing text read");
  assert.deepEqual(await files.stat("/project/data/blob.bin"), { kind: "file", size: 0, mtimeMs: 0 });
  await assert.rejects(() => files.readFile("/project/images/logo.png"), /cannot read images\/logo\.png/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S4
test("a write, a rename and a delete are refused as read-only, and the application is not asked", async () => {
  const app = fakeApp({ "a.md": "text" });
  const files = createWebFiles(app.files);
  await assert.rejects(() => files.writeFile("/project/a.md", new Uint8Array([1])), { code: "EROFS" });
  await assert.rejects(() => files.writeFile("/project/new.md", new Uint8Array([1])), { code: "EROFS" });
  await assert.rejects(() => files.rename("/project/a.md", "/project/b.md"), { code: "EROFS" });
  await assert.rejects(() => files.delete("/project/a.md"), { code: "EROFS" });
  assert.equal(asked(app), 0);
  assert.equal(await files.isSymbolicLink("/project/a.md"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S5
test("a file is known to exist once pinned, read or listed, and never by its name alone", async () => {
  const app = fakeApp({ "a.md": "text", "dir/b.md": "x" });
  const files = createWebFiles(app.files);
  assert.equal(files.seen("/project/a.md"), false);
  files.pin("/project/doc.md");
  assert.equal(files.seen("/project/doc.md"), true);
  await files.readFile("/project/a.md");
  assert.equal(files.seen("/project/a.md"), true);
  await files.readDirectory("/project/dir");
  assert.equal(files.seen("/project/dir/b.md"), true);
  assert.equal(files.seen("/project/dir"), false, "a folder is no source");
  assert.equal(files.seen("/project"), false);
  assert.equal(files.seen("/elsewhere/a.md"), false);
  files.refresh();
  assert.equal(files.seen("/project/a.md"), false, "what was seen is forgotten by a refresh");
  assert.equal(files.seen("/project/doc.md"), true, "the pinned document stays");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S1
test("a refresh asks the application again for files, folders and addresses, and moves the generation on", async () => {
  const app = fakeApp({ "a.md": "one" });
  app.urls.set("img.png", (count) => `https://cdn.test/img.png?v=${count}`);
  const files = createWebFiles(app.files);
  assert.equal(decode(await files.readFile("/project/a.md")), "one");
  await files.readDirectory("/project");
  assert.equal(await files.assetUrl("/project/img.png"), "https://cdn.test/img.png?v=1");
  assert.equal(await files.assetUrl("/project/img.png"), "https://cdn.test/img.png?v=1", "cached");
  assert.equal((await files.stat("/project/a.md")).mtimeMs, 0);
  app.texts.set("a.md", "two");
  assert.equal(decode(await files.readFile("/project/a.md")), "one", "not yet");
  files.refresh();
  assert.equal(files.generation(), 1);
  assert.equal(decode(await files.readFile("/project/a.md")), "two");
  assert.equal(await files.assetUrl("/project/img.png"), "https://cdn.test/img.png?v=2");
  assert.equal((await files.stat("/project/a.md")).mtimeMs, 1, "a changed generation tells the session the file changed");
  assert.equal(app.calls.list.length, 1);
  await files.readDirectory("/project");
  assert.equal(app.calls.list.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S2
test("an image address is the application's http, https or data address, asked once; any other answer is no address", async () => {
  const app = fakeApp();
  app.urls.set("a.png", () => "https://cdn.test/a.png");
  app.urls.set("d.png", () => "data:image/png;base64,AAAA");
  app.urls.set("file.png", () => "file:///etc/passwd");
  app.urls.set("js.png", () => "javascript:alert(1)");
  app.urls.set("null.png", () => null);
  app.urls.set("throws.png", () => Promise.reject(new Error("no")));
  const files = createWebFiles(app.files);
  assert.equal(await files.assetUrl("/project/a.png"), "https://cdn.test/a.png");
  assert.equal(await files.assetUrl("/project/a.png"), "https://cdn.test/a.png");
  assert.equal(app.calls.url.filter((path) => path === "a.png").length, 1);
  assert.equal(await files.assetUrl("/project/d.png"), "data:image/png;base64,AAAA");
  for (const name of ["file.png", "js.png", "null.png", "throws.png", "unknown.png"]) assert.equal(await files.assetUrl(`/project/${name}`), null, name);
  assert.equal(await files.assetUrl("/project"), null, "the root has no address");
  assert.equal(await files.assetUrl("/project/a.png", true), "https://cdn.test/a.png");
  assert.equal(app.calls.url.filter((path) => path === "a.png").length, 2, "a fresh ask goes to the application");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-002#S1
test("with a find, the pattern goes to the application with the limit, below the base, and what leaves the root is dropped", async () => {
  const app = fakeApp({}, { find: () => ["docs/a.md", "docs/sub/b.md", "other/c.md", "../d.md", "docs/x.log"] });
  const files = createWebFiles(app.files);
  const found = await files.findFiles({ pattern: "**/*.md", base: "/project/docs", exclude: "**/*.log", maxResults: 5 }, "/project/docs");
  assert.deepEqual(app.calls.find, [{ pattern: "docs/**/*.md", limit: 5 }]);
  assert.deepEqual(found, ["/project/docs/a.md", "/project/docs/sub/b.md"]);
  assert.equal(app.calls.list.length, 0);
  assert.equal(files.canSearch, true);
  assert.equal(files.seen("/project/docs/a.md"), true, "a found file exists");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-002#S2
test("without a find, one listing of the document's folder is filtered by the pattern, and no other folder is listed", async () => {
  const app = fakeApp({ "docs/a.md": "", "docs/b.txt": "", "docs/sub/c.md": "", "top.md": "" });
  const files = createWebFiles(app.files);
  assert.equal(files.canSearch, false);
  assert.equal(files.search("*", 5), undefined);
  const found = await files.findFiles({ pattern: "*.md", base: "/project/docs", maxResults: 10 }, "/project/docs");
  assert.deepEqual(found, ["/project/docs/a.md"]);
  assert.deepEqual(app.calls.list, ["docs"], "one listing, of the folder of the document");
  assert.deepEqual(app.calls.find, []);
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/project/docs", exclude: "a.*", maxResults: 10 }, "/project/docs"), []);
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/project/docs", maxResults: 0 }, "/project/docs"), []);
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/project/docs", exclude: "{b*,a*}", maxResults: 10 }, "/project/docs"), []);
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/project/docs", exclude: "{b*,c*}", maxResults: 10 }, "/project/docs"), found);
  assert.deepEqual(await files.findFiles({ pattern: "*.md", base: "/project/docs", exclude: "[]*[a]", maxResults: 10 }, "/project/docs"), found, "a class that starts with ] excludes nothing");
  assert.deepEqual(app.calls.list, ["docs"], "the listing is cached");
});
