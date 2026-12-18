import * as assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { CanvasDocument, type CanvasNotification } from "../../src/node-services/copilotCanvas/document";
import { CanvasFiles, saveCanvasFile, versionOf } from "../../src/node-services/copilotCanvas/files";
import { startCanvasServer } from "../../src/node-services/copilotCanvas/server";

const TEXT = "# A document\n\nA paragraph.\n";
const COMMENT = { id: "c_user", author: "Not an authenticated identity", body: "Please explain this paragraph.", createdAt: "2026-12-18T10:00:00.000Z" };
const threadText = (body = COMMENT.body) => TEXT + "\n" + serializeThreadBlock("t_review", false, [{ ...COMMENT, body }], "\n") + "\n";

async function setup(t: TestContext, send?: (message: CanvasNotification) => Promise<unknown>) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "studio-canvas-")));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const workspace = path.join(root, "workspace");
  await fs.mkdir(workspace);
  const file = path.join(workspace, "doc.md");
  await fs.writeFile(file, TEXT);
  const files = await CanvasFiles.open(workspace, "doc.md");
  const sent: CanvasNotification[] = [];
  const storage = path.join(root, "session");
  const document = await CanvasDocument.open(files, storage, send ?? (async (message) => { sent.push(message); }));
  document.instanceId = "test-studio";
  return { root, workspace, file, files, storage, document, sent };
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S3
test("canvas files stay inside the workspace, refuse escaping and linked paths, and refresh a read resource", async (t) => {
  const { workspace, files } = await setup(t);
  for (const candidate of ["../doc.md", "/doc.md", "C:/doc.md", "C:doc.md", "doc.md:stream.md", "a\\doc.md", ".git/config", "a/../doc.md", "a//doc.md"]) {
    await assert.rejects(files.read(candidate));
  }
  await fs.link(path.join(workspace, "doc.md"), path.join(workspace, "hard.md"));
  await assert.rejects(files.read("hard.md"), /links/u);
  await fs.unlink(path.join(workspace, "hard.md"));
  await t.test("symbolic links are refused", async (t) => {
    try { await fs.symlink(path.join(workspace, "doc.md"), path.join(workspace, "linked.md")); }
    catch (error) {
      if (process.platform !== "win32" || (error as NodeJS.ErrnoException).code !== "EPERM") throw error;
      t.skip("Windows requires permission to create a symbolic link.");
      return;
    }
    await assert.rejects(files.read("linked.md"), /links/u);
  });
  await fs.writeFile(path.join(workspace, "chart.vl.json"), '{"value":1}');
  assert.equal((await files.resource("chart.vl.json")).toString(), '{"value":1}');
  const before = await files.resourceVersion();
  await fs.writeFile(path.join(workspace, "chart.vl.json"), '{"value":2}');
  assert.notEqual(await files.resourceVersion(), before);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S3
test("canvas reads enforce the document, resource and tracked-file bounds", async (t) => {
  const { files, file, workspace } = await setup(t);
  const limit = 4 * 1024 * 1024;
  await fs.writeFile(file, Buffer.alloc(limit, 0x61));
  assert.equal((await CanvasFiles.open(workspace, "doc.md")).document, "doc.md");
  await fs.appendFile(file, "x");
  await assert.rejects(CanvasFiles.open(workspace, "doc.md"), /too large/u);
  await fs.writeFile(file, TEXT);
  await assert.rejects(saveCanvasFile(files, versionOf(TEXT), "x".repeat(limit + 1)), /exceeds 4 MiB/u);
  await fs.writeFile(path.join(workspace, "resource.txt"), Buffer.alloc(16 * 1024 * 1024, 0x61));
  assert.equal((await files.resource("resource.txt")).length, 16 * 1024 * 1024);
  await fs.appendFile(path.join(workspace, "resource.txt"), "x");
  await assert.rejects(files.resource("resource.txt"), /too large/u);
  for (let index = 0; index < 127; index += 1) {
    const name = `resource-${index}.txt`;
    await fs.writeFile(path.join(workspace, name), "bounded");
    await files.resource(name);
  }
  await fs.writeFile(path.join(workspace, "overflow.txt"), "bounded");
  await assert.rejects(files.resource("overflow.txt"), /128-resource limit/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("a canvas save keeps the previous inode and refuses a stale draft without losing it on restart", async (t) => {
  const { files, file, document, storage } = await setup(t);
  const previous = await fs.open(file, "r+");
  t.after(() => previous.close());
  await document.serial(() => document.save(versionOf(TEXT), TEXT + "Canvas edit.\n"));
  assert.equal(await fs.readFile(file, "utf8"), TEXT + "Canvas edit.\n");
  await previous.writeFile("OLD HANDLE");
  assert.match((await document.state()).warning!, /changed the previous file/u);
  await fs.writeFile(file, "# External save\n");
  await assert.rejects(document.serial(() => document.save(versionOf(TEXT), "# My unsaved draft\n")), /changed externally/u);
  assert.equal(await fs.readFile(file, "utf8"), "# External save\n");
  const resumed = await CanvasDocument.open(await CanvasFiles.open(files.root, "doc.md"), storage, async () => undefined);
  assert.equal(await resumed.draftText(), "# My unsaved draft\n");
  assert.equal((await resumed.state()).hasDraft, true);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("an external save inserted in the compare/write window is preserved, not replaced", async (t) => {
  const { files, file } = await setup(t);
  const rename = fs.rename.bind(fs);
  t.mock.method(fs, "rename", async (from: string, to: string) => {
    await rename(from, to);
    if (from === file) await fs.writeFile(file, "# Racing external save\n", { flag: "wx" });
  });
  await assert.rejects(saveCanvasFile(files, versionOf(TEXT), "# Canvas save\n"), /Previous file/u);
  assert.equal(await fs.readFile(file, "utf8"), "# Racing external save\n");
  const backups = await fs.readdir(path.join(files.root, ".studio-recovery"));
  assert.equal(await fs.readFile(path.join(files.root, ".studio-recovery", backups[0]!), "utf8"), TEXT);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("a persisted journal cannot redirect recovery reads outside its document or through a hard link", async (t) => {
  const { files, file, document, storage } = await setup(t);
  await document.serial(() => document.save(versionOf(TEXT), TEXT + "Edit.\n"));
  const journalFile = path.join(storage, "files", "markdown-studio", versionOf(`${files.root}\0${files.document}`), "journal.json");
  const journal = JSON.parse(await fs.readFile(journalFile, "utf8")) as { seen: string[]; backups: Array<{ file: string; version: string }> };
  await fs.writeFile(journalFile, JSON.stringify({ ...journal, backups: [{ file, version: versionOf(TEXT) }] }));
  await assert.rejects(CanvasDocument.open(files, storage, async () => undefined), /outside this document/u);
  await fs.writeFile(journalFile, JSON.stringify(journal));
  const backup = journal.backups[0]!.file;
  await fs.unlink(backup);
  await fs.link(file, backup);
  await assert.rejects(CanvasDocument.open(files, storage, async () => undefined), /redirected/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S3
test("persisted comments notify once, a reply is attributed, and replay cannot duplicate or loop", async (t) => {
  const { files, document, sent, storage, file } = await setup(t);
  document.notifyComments = true;
  await document.serial(() => document.save(versionOf(TEXT), threadText()));
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.mode, "enqueue");
  assert.equal("source" in sent[0]!, false);
  assert.match(sent[0]!.displayPrompt, /Markdown OKF Studio: new annotation saved in doc\.md/u);
  assert.match(sent[0]!.prompt, /t_review/u);
  assert.match(sent[0]!.prompt, /<!-- COMMENT:<threadId>:start -->/u);
  assert.doesNotMatch(sent[0]!.prompt, /Please explain this paragraph/u);
  assert.doesNotMatch(sent[0]!.prompt, /Not an authenticated identity/u);
  const reply = await document.serial(() => document.reply("t_review", COMMENT.id, "An attributed reply."));
  assert.match(await fs.readFile(file, "utf8"), /name="Copilot"/u);
  assert.equal(sent.length, 1);
  const resumed = await CanvasDocument.open(await CanvasFiles.open(files.root, "doc.md"), storage, async (message) => { sent.push(message); });
  resumed.notifyComments = true;
  assert.deepEqual(await resumed.serial(() => resumed.reply("t_review", COMMENT.id, "Must not be appended.")), reply);
  assert.equal((await resumed.threads())[0]!.comments.length, 2);
  const revision = versionOf(await fs.readFile(file));
  await resumed.serial(() => resumed.save(revision, threadText() + "\n"));
  assert.equal(sent.length, 1, "reintroducing the same message ID is not a new notification");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S3
test("a rejected notification is visible, not replayed; missing comments and invalid threads cannot be answered", async (t) => {
  let attempts = 0;
  const { files, document, storage, file } = await setup(t, async () => { attempts += 1; throw new Error("conversation unavailable"); });
  document.notifyComments = true;
  await document.serial(() => document.save(versionOf(TEXT), threadText("First annotation.")));
  assert.match((await document.state()).warning!, /notification failed/u);
  await assert.rejects(document.serial(() => document.reply("t_review", "missing_comment", "No")), /does not exist/u);
  await assert.rejects(document.serial(() => document.reply("missing", COMMENT.id, "No")), /does not exist/u);
  const resumed = await CanvasDocument.open(await CanvasFiles.open(files.root, "doc.md"), storage, async () => { attempts += 1; });
  assert.equal(attempts, 1);
  assert.equal(await fs.readFile(file, "utf8"), threadText("First annotation."));
  assert.equal((await resumed.state()).hasDraft, false);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S3
test("the loopback server rejects malformed messages, cross-origin writes and host assets outside its allowlist", async (t) => {
  const { root, workspace, document, file } = await setup(t);
  const assets = path.join(root, "assets");
  await fs.mkdir(assets);
  await fs.writeFile(path.join(assets, "canvasClient.js"), "export {};");
  await fs.writeFile(path.join(assets, "host.cjs"), "private");
  const server = await startCanvasServer(document, assets, "Reviewer");
  t.after(() => server.close());
  const origin = new URL(server.url).origin;
  assert.equal((await fetch(new URL("assets/host.cjs", server.url))).status, 404);
  assert.equal((await fetch(`${origin}/state`)).status, 404);
  const module = await fetch(new URL("assets/canvasClient.js", server.url), { headers: { Origin: "null" } });
  assert.equal(module.headers.get("Access-Control-Allow-Origin"), "null");
  assert.equal(await module.text(), "export {};");
  assert.ok(module.headers.get("Content-Security-Policy")!.includes(`connect-src 'self' ${origin};`));
  const preflight = await fetch(new URL("notifications", server.url), {
    method: "OPTIONS",
    headers: { Origin: "null", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), "null");
  const renderer = { phase: "ready", userAgent: "Test browser", frameWidth: 800, frameHeight: 600, frameHtmlLength: 100, messages: ["previewReady"] };
  assert.equal((await fetch(new URL("renderer", server.url), {
    method: "POST", headers: { Origin: "null", "Content-Type": "application/json" }, body: JSON.stringify(renderer),
  })).status, 200);
  assert.deepEqual(document.renderer, renderer);
  assert.equal(document.notifyComments, false, "renderer reports cannot enable conversation notifications");
  assert.equal((await fetch(new URL("renderer", server.url), {
    method: "POST", headers: { Origin: "null", "Content-Type": "application/json" }, body: JSON.stringify({ ...renderer, text: "not allowed" }),
  })).status, 400);
  assert.equal((await fetch(new URL("notifications", server.url), {
    method: "POST", headers: { Origin: "https://example.com", "Content-Type": "application/json" }, body: '{"enabled":true}',
  })).status, 403);
  assert.equal((await fetch(new URL("notifications", server.url), {
    method: "POST", headers: { Origin: "null", "Content-Type": "application/json" }, body: '{"enabled":true}',
  })).status, 200);
  assert.equal((await fetch(new URL("notifications", server.url), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: '{"unexpected":true}',
  })).status, 400);
  assert.equal((await fetch(new URL("notifications", server.url), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: '{"enabled":false}',
  })).status, 200);
  assert.equal((await fetch(new URL("save", server.url), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: '{"text":42,"version":"wrong"}',
  })).status, 400);
  await fs.mkdir(path.join(workspace, "images"));
  await fs.writeFile(path.join(workspace, "images/logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe]));
  assert.equal((await fetch(new URL("read?path=images%2Flogo.png", server.url))).status, 415);
  assert.equal(await (await fetch(new URL("read?path=images", server.url))).json(), null);
  assert.deepEqual(await (await fetch(new URL("list?path=missing-dir", server.url))).json(), []);
  assert.equal((await fetch(new URL("frame", server.url), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: '{"html":123}',
  })).status, 400);
  assert.equal((await fetch(new URL("frame?id=not-a-uuid", server.url))).status, 404);
  const postedFrames: string[] = [];
  for (const label of ["one", "two", "three"]) {
    const response = await fetch(new URL("frame", server.url), {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ html: `<p>${label}</p>` }),
    });
    assert.equal(response.status, 200);
    postedFrames.push((await response.json() as { url: string }).url);
  }
  assert.equal((await fetch(new URL(postedFrames[0]!, server.url))).status, 404, "the frame store keeps only the latest two frames");
  assert.equal(await (await fetch(new URL(postedFrames[2]!, server.url))).text(), "<p>three</p>");
  assert.equal(await fs.readFile(file, "utf8"), TEXT);
});
