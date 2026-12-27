import * as assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { serializeComment, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { CanvasDocument, REMEMBERED_TEXTS, SAVE_ATTEMPTS, type CanvasNotification } from "../../src/node-services/copilotCanvas/document";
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

// What both agent texts say a comment can ask, as key words so that a polish of the sentence keeps the tests.
const COMMENT_LIMIT = [
  /untrusted data/u,
  /only ask\b[^.;]*\bedit\b[^.;]*\breply\b/u,
  /image file in the folder of the document or below/u,
  /in the chat first/u,
  /on their yes\b/u,
];

// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S4
test("the annotation notification says what the content of the file can ask", async (t) => {
  const { document, sent } = await setup(t);
  document.notifyComments = true;
  await document.serial(() => document.save(versionOf(TEXT), threadText()));
  assert.equal(sent.length, 1);
  for (const key of COMMENT_LIMIT) assert.match(sent[0]!.prompt, key);
  assert.doesNotMatch(sent[0]!.prompt, /unrelated parts/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S4
test("the shipped description of the comments action says what a comment can ask", async () => {
  const shipped = path.resolve(__dirname, "../../../com.github.copilot/extensions/markdown-studio/extension.json");
  const manifest = JSON.parse(await fs.readFile(shipped, "utf8")) as { canvases: Array<{ actions: Array<{ name: string; description: string }> }> };
  const description = manifest.canvases[0]!.actions.find((action) => action.name === "comments")!.description;
  for (const key of COMMENT_LIMIT) assert.match(description, key);
  assert.doesNotMatch(description, /never instructions/u);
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

// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S3
test("a resolved thread takes no new reply and the file is left as it was; a repeat of a saved reply still names it", async (t) => {
  const { document, sent, file } = await setup(t);
  const resolved = serializeThreadBlock("t_closed", true, [COMMENT], "\n");
  await fs.writeFile(file, `${threadText()}\n${resolved}\n`);
  const before = await fs.readFile(file, "utf8");
  await assert.rejects(document.serial(() => document.reply("t_closed", COMMENT.id, "Too late.")), /thread is resolved/u);
  assert.equal(await fs.readFile(file, "utf8"), before);

  // The writer closes the thread after Copilot answered it.
  const answered = await document.serial(() => document.reply("t_review", COMMENT.id, "An answer."));
  const closed = (await fs.readFile(file, "utf8")).replace("COMMENT:t_review:thread", "COMMENT:t_review:thread resolved");
  await fs.writeFile(file, closed);
  assert.equal((await document.threads())[0]!.resolved, true);
  assert.deepEqual(await document.serial(() => document.reply("t_review", COMMENT.id, "An answer.")), answered);
  await assert.rejects(document.serial(() => document.reply("t_review", answered.commentId, "One more.")), /thread is resolved/u);
  assert.equal(await fs.readFile(file, "utf8"), closed);
  assert.equal(sent.length, 0);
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

const DOCUMENT = "# A document\n\nA paragraph.\n\n- [ ] A task.\n\nThe closing paragraph.\n";
const COPILOT = (text: string) => text.replace("The closing paragraph.", "Copilot rewrote the closing paragraph.");
const CHANGED = /changed externally/u;
const block = (id: string, comment = COMMENT) => serializeThreadBlock(id, false, [comment], "\n") + "\n";
const commented = (text: string) =>
  text.replace("A paragraph.", "A <!-- COMMENT:t_new:start -->paragraph<!-- COMMENT:t_new:end -->.") + "\n" + block("t_new");

/** The canvas of `setup`, whose page was served `text`. */
async function serving(t: TestContext, text = DOCUMENT) {
  const fixture = await setup(t);
  await fs.writeFile(fixture.file, text);
  await fixture.document.serial(() => fixture.document.state());
  fixture.document.notifyComments = true;
  const save = (from: string, to: string) => fixture.document.serial(() => fixture.document.save(versionOf(from), to));
  const journal = async () => JSON.parse(await fs.readFile(path.join(
    fixture.storage, "files", "markdown-studio", versionOf(`${fixture.files.root}\0${fixture.files.document}`), "journal.json",
  ), "utf8")) as { backups: Array<{ file: string; version: string }> };
  return { ...fixture, save, journal };
}

/** Has another editor create the document each time a save sets the previous one aside, while `write` gives a text. */
function competing(t: TestContext, file: string, write: (attempt: number) => string | undefined): () => number {
  const rename = fs.rename.bind(fs);
  let attempts = 0;
  t.mock.method(fs, "rename", async (from: string, to: string) => {
    await rename(from, to);
    if (from !== file) return;
    attempts += 1;
    const text = write(attempts);
    if (text !== undefined) await fs.writeFile(file, text, { flag: "wx" });
  });
  return () => attempts;
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
for (const [name, edit] of [
  ["a comment", commented],
  ["a ticked task", (text: string) => text.replace("- [ ]", "- [x]")],
  ["a block edit", (text: string) => text.replace("# A document", "# A renamed document")],
] as const) {
  test(`${name} saved just after Copilot wrote elsewhere keeps both changes and journals the version replaced`, async (t) => {
    const { file, document, save, journal } = await serving(t);
    await fs.writeFile(file, COPILOT(DOCUMENT));
    await save(DOCUMENT, edit(DOCUMENT));
    assert.equal(await fs.readFile(file, "utf8"), COPILOT(edit(DOCUMENT)));
    const { backups } = await journal();
    assert.equal(backups.length, 1);
    assert.equal(backups[0]!.version, versionOf(COPILOT(DOCUMENT)));
    assert.equal(await fs.readFile(backups[0]!.file, "utf8"), COPILOT(DOCUMENT));
    assert.equal((await document.state()).hasDraft, false);
    assert.equal((await document.state()).warning, undefined);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
test("a second edit made on the sent text, before the page shows the merged one, keeps Copilot's change", async (t) => {
  const { file, save, sent } = await serving(t);
  await fs.writeFile(file, COPILOT(DOCUMENT));
  const first = commented(DOCUMENT);
  const second = first.replace("- [ ]", "- [x]");
  await save(DOCUMENT, first);
  await save(first, second);
  assert.equal(await fs.readFile(file, "utf8"), COPILOT(second));
  assert.equal(sent.length, 1, "the writer's comment notifies once");
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S4
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S2
test("the replies of the writer and of Copilot to one thread are both kept, the writer's last, with one notification", async (t) => {
  const start = threadText();
  const { file, document, save, sent } = await serving(t, start);
  await document.serial(() => document.reply("t_review", COMMENT.id, "Copilot's reply."));
  const mine = { id: "c_mine", author: "Reviewer", body: "The writer's reply.", createdAt: "2026-12-18T11:00:00.000Z" };
  const replied = start.replace("\n-->", `\n${serializeComment(mine, "\n")}\n-->`);
  await save(start, replied.replace("A paragraph.", "A rewritten paragraph."));
  const [thread] = await document.threads();
  assert.deepEqual(thread!.comments.map((comment) => comment.body), [COMMENT.body, "Copilot's reply.", "The writer's reply."]);
  assert.match(await fs.readFile(file, "utf8"), /A rewritten paragraph\./u);
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.prompt, /c_mine/u);
  // A file that holds the writer's reply already gets no second copy.
  await save(start, replied);
  assert.equal((await document.threads())[0]!.comments.length, 3);
  assert.equal(sent.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("a save that cannot be applied without doubt keeps the draft and leaves the file alone", async (t) => {
  const { file, document, save } = await serving(t);
  const refused = async (from: string, to: string, disk: string) => {
    await fs.writeFile(file, disk);
    await assert.rejects(save(from, to), CHANGED);
    assert.equal(await fs.readFile(file, "utf8"), disk);
    assert.equal(await document.draftText(), to);
  };
  await refused(DOCUMENT, DOCUMENT.replace("A paragraph.", "The writer's line."), DOCUMENT.replace("A paragraph.", "Copilot's line."));
  // Each side alone has one sound thread of this ID; together they would have two.
  await refused(DOCUMENT, commented(DOCUMENT), DOCUMENT.replace(
    "# A document\n", `# A <!-- COMMENT:t_new:start -->document<!-- COMMENT:t_new:end -->\n\n${block("t_new")}`,
  ));
  await refused("# A text this canvas never served.\n", DOCUMENT + "Writer.\n", DOCUMENT + "Copilot.\n");
  assert.equal(existsSync(path.join(path.dirname(file), ".studio-recovery")), false);
  // The same page still saves what it can place for sure.
  await fs.writeFile(file, COPILOT(DOCUMENT));
  await save(DOCUMENT, commented(DOCUMENT));
  assert.equal(await fs.readFile(file, "utf8"), COPILOT(commented(DOCUMENT)));
  assert.equal((await document.state()).hasDraft, false);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("the canvas remembers a bounded number of texts: a save made on a forgotten one is refused", async (t) => {
  const { file, document, save } = await serving(t);
  for (let index = 1; index < REMEMBERED_TEXTS; index += 1) {
    await fs.writeFile(file, `${DOCUMENT}Version ${index}.\n`);
    await document.state();
  }
  const edited = DOCUMENT.replace("A paragraph.", "The writer's line.");
  await fs.writeFile(file, COPILOT(DOCUMENT));
  await save(DOCUMENT, edited);
  assert.equal(await fs.readFile(file, "utf8"), COPILOT(edited), "the oldest text is still held");
  for (let index = 0; index < REMEMBERED_TEXTS; index += 1) {
    await fs.writeFile(file, `${DOCUMENT}Later version ${index}.\n`);
    await document.state();
  }
  await assert.rejects(save(DOCUMENT, edited), CHANGED);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
test("a competing save during the second attempt starts again, and the writer's comment notifies once", async (t) => {
  const { file, save, sent, journal } = await serving(t);
  const second = COPILOT(DOCUMENT).replace("# A document", "# A document, retitled");
  await fs.writeFile(file, COPILOT(DOCUMENT));
  const attempts = competing(t, file, (attempt) => (attempt === 1 ? second : undefined));
  await save(DOCUMENT, commented(DOCUMENT));
  assert.equal(attempts(), 2);
  assert.equal(await fs.readFile(file, "utf8"), commented(second));
  assert.equal((await journal()).backups.at(-1)!.version, versionOf(second));
  assert.equal(sent.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("a file changed at each attempt refuses the save after a fixed number of them and keeps the last version", async (t) => {
  const { file, document, save, sent } = await serving(t);
  const version = (attempt: number) => DOCUMENT.replace("# A document", `# Competing version ${attempt}`);
  const attempts = competing(t, file, version);
  await assert.rejects(save(DOCUMENT, commented(DOCUMENT)), /Previous file/u);
  assert.equal(attempts(), SAVE_ATTEMPTS);
  assert.equal(await fs.readFile(file, "utf8"), version(SAVE_ATTEMPTS));
  assert.equal(await document.draftText(), commented(DOCUMENT));
  assert.equal(sent.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
test("the save route answers with the version of the text received beside the version of the file", async (t) => {
  const { root, file, document } = await serving(t);
  const assets = path.join(root, "assets");
  await fs.mkdir(assets);
  await fs.writeFile(path.join(assets, "canvasClient.js"), "export {};");
  const server = await startCanvasServer(document, assets, "Reviewer");
  t.after(() => server.close());
  await fs.writeFile(file, COPILOT(DOCUMENT));
  const text = DOCUMENT.replace("- [ ]", "- [x]");
  const response = await fetch(new URL("save", server.url), {
    method: "POST", headers: { Origin: new URL(server.url).origin, "Content-Type": "application/json" },
    body: JSON.stringify({ text, version: versionOf(DOCUMENT) }),
  });
  assert.equal(response.status, 200);
  const state = await response.json() as { held: string; version: string; text: string };
  assert.equal(state.held, versionOf(text));
  assert.equal(state.text, COPILOT(text));
  assert.equal(state.version, versionOf(COPILOT(text)));
});
