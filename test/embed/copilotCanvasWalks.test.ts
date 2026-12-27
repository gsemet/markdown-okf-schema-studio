/**
 * The walks of the use cases of the Copilot canvas (StRS-MDOKFSTUDIO-DELIV-005 to 007), on the built plugin:
 * each one installs `out/reports/package/copilot-plugin/` by copying it, loads the `extension.mjs` of the
 * copy, and does what the agent and the writer do (`copilotStandIn.ts` stands for Copilot App). Nothing here
 * imports the canvas host from `src/`: the files, the loopback server, the page and Chromium are real.
 */
import * as assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { listFiles, PackageManager } from "@vscode/vsce";
import type { Page } from "playwright-core";

import { launch } from "../page/chromiumPage";
import { BOX, chart, compose, edit, PIXEL_PNG, saved, studioFrame, TEXT } from "./canvasPage";
import { CANVAS_FOLDER, installPlugin, type InstalledPlugin, type OpenedCanvas } from "./copilotStandIn";

/** A neutral name: no screenshot and no saved comment shows the user of the machine. */
const WRITER = "Reviewer";

/** An installed plugin, an agent working in `workspace`, and the tab the writer sees the canvas in. */
interface Walk {
  readonly plugin: InstalledPlugin;
  readonly workspace: string;
  readonly root: string;
  readonly page: Page;
  /** The errors the scripts of the canvas page raised. */
  readonly errors: string[];
}

async function walk(t: TestContext, files: Readonly<Record<string, string | Buffer>>): Promise<Walk | undefined> {
  const browser = await launch(t);
  if (!browser) return undefined;
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "studio-canvas-walk-")));
  const workspace = path.join(root, "workspace");
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(workspace, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }
  const plugin = await installPlugin(root, workspace, path.join(root, "session"));
  t.diagnostic(`plugin ${plugin.version} installed in ${path.basename(root)}/${path.basename(plugin.folder)}`);
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  t.after(async () => {
    await browser.close();
    await plugin.dispose();
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { plugin, workspace, root, page, errors };
}

/** The files of a document with a local image and a diagram file. */
const documentFiles = (text: string): Record<string, string | Buffer> =>
  ({ "doc.md": text, "images/pixel.png": PIXEL_PNG, "chart.vl.json": chart(2) });

/** The agent opens `doc.md` in the panel `studio`, and the writer sees it, ready. */
async function openDocument(walked: Walk, heading = "Canvas document") {
  const { plugin, page } = walked;
  const opened = await plugin.open("studio", { path: "doc.md", userName: WRITER });
  await page.goto(opened.url);
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  return { opened, frame: await studioFrame(page, heading) };
}

const diagramOf = (frame: Awaited<ReturnType<typeof studioFrame>>): Promise<string> =>
  frame.locator(".myst-vega-view svg").first().innerHTML();

/** Waits until the diagram is drawn and is no longer `previous`. */
const diagramChanges = (frame: Awaited<ReturnType<typeof studioFrame>>, previous: string): Promise<unknown> =>
  frame.waitForFunction((previous) => {
    const svg = document.querySelector(".myst-vega-view svg");
    return Boolean(svg && svg.innerHTML !== previous);
  }, previous, { timeout: 20_000 });

const notificationsOn = async (page: Page): Promise<void> => {
  await page.check("#notifications");
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("Saved annotations notify"));
};

/** Saves the comment box the writer filled, and waits for the answer of the canvas. */
async function saveComment(walked: Walk, passage: string, body: string): Promise<void> {
  const frame = await studioFrame(walked.page);
  await compose(frame, passage, body);
  const answered = walked.page.waitForResponse((response) => response.url().endsWith("/save"));
  await frame.click("[data-okf-comment-compose-save]");
  assert.equal((await answered).status(), 200);
  await frame.waitForSelector("[data-okf-comment-compose-input]", { state: "detached" });
}

/** The identifiers a message of the plugin names. */
function identifiers(prompt: string): { instanceId: string; threadId: string; commentId: string } {
  const named = /\((\{"instanceId":[^}]*\})\)/u.exec(prompt)?.[1];
  assert.ok(named, "the message names the panel, the thread and the comment");
  return JSON.parse(named) as { instanceId: string; threadId: string; commentId: string };
}

/** Every file under `folder` with its content, to tell that nothing was written there. */
async function contentsOf(folder: string): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const entry of await fs.readdir(folder, { recursive: true, withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    found[path.relative(folder, file).replaceAll("\\", "/")] = await fs.readFile(file, "base64");
  }
  return found;
}

const VALIDATED = `---
type: Note
title: Canvas document
status: draft
---

# Canvas document

First paragraph.

Second paragraph.

![Sample image](images/pixel.png)

\`\`\`{include} part.md
\`\`\`

\`\`\`{vega-lite} chart.vl.json
\`\`\`
`;

const SCHEMA = `type: object
required: [type, title]
properties:
  status:
    enum: [published]
`;

// @tests_req StRS-MDOKFSTUDIO-DELIV-005#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-005#S1
test("a writer asks the agent to open a document: the installed plugin shows it with its image, include, diagram and front matter, ready to edit", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, {
    ...documentFiles(VALIDATED), "part.md": "An included paragraph.\n", "_schema/note.schema.yaml": SCHEMA,
    // A picture large enough to be seen on the screenshot of this walk.
    "images/pixel.png": await fs.readFile("test/integration/fixtures/markdown-logo.png"),
  });
  if (!walked) return;
  const { plugin, page, workspace, errors } = walked;

  // The installed folder holds what the canvas needs, and the VSIX holds none of it.
  const canvas = path.join(plugin.folder, CANVAS_FOLDER);
  const manifest = JSON.parse(await fs.readFile(path.join(canvas, "extension.json"), "utf8")) as { canvases: { id: string }[] };
  assert.equal(manifest.canvases[0]!.id, "markdown-studio");
  for (const file of ["extension.mjs", "build/host.cjs", "build/assets/canvasClient.js"]) assert.ok(existsSync(path.join(canvas, file)), file);
  assert.ok((await fs.readdir(path.join(canvas, "build/assets"))).some((name) => /^runtime-.*\.js$/u.test(name)), "the Studio's runtime is installed");
  const vsix = (await listFiles({ cwd: path.resolve("."), packageManager: PackageManager.None })).map((file) => file.replaceAll("\\", "/"));
  assert.ok(vsix.includes("package.json"), "the list is the VSIX's own");
  assert.deepEqual(vsix.filter((file) => file.startsWith("com.github.copilot/") || file === "plugin.json"), []);

  // The agent opens the document: the page shows the image, the included file, the diagram and the front matter.
  const mediaReadErrors: number[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/read?path=images%2Fpixel.png") && response.status() >= 400) mediaReadErrors.push(response.status());
  });
  const { opened, frame } = await openDocument(walked);
  assert.equal((opened as OpenedCanvas).title, "Studio: doc.md");
  assert.ok(createRequire(__filename).cache[path.join(canvas, "build", "host.cjs")], "the canvas runs the host of the installed copy");
  assert.ok(frame.url().startsWith(`${opened.url}frame?id=`), "the preview frame loads from a loopback URL rather than about:srcdoc");
  assert.equal(await page.locator("#notifications").isDisabled(), false);
  await frame.waitForFunction(() => {
    const image = document.querySelector<HTMLImageElement>("img[alt='Sample image']");
    return Boolean(image && image.complete && image.naturalWidth > 0);
  });
  assert.deepEqual(mediaReadErrors, [], "binary images resolve via folder listing without HTTP 415 text reads");
  await frame.waitForSelector("p:has-text('An included paragraph.')");
  await frame.waitForSelector(".myst-vega-view svg");
  await frame.waitForSelector("[data-okf-properties]");
  // The schema of the workspace refuses the status the front matter gives.
  await frame.waitForSelector("[data-okf-badge][data-okf-errors='1']");

  // It follows the light and dark theme of the host.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(13, 17, 23)");
  await frame.waitForFunction(() => document.body.classList.contains("vscode-dark"));
  await page.emulateMedia({ colorScheme: "light" });
  await frame.waitForFunction(() => document.body.classList.contains("vscode-light"));
  await fs.mkdir("out/reports/canvas", { recursive: true });
  await page.screenshot({ path: "out/reports/canvas/studio.png" });

  // It is ready to edit: a block edit reaches the file.
  await edit(frame, "Edited in the actual canvas.");
  await saved(path.join(workspace, "doc.md"), "Edited in the actual canvas.");
  assert.deepEqual(errors, []);
});

// @tests_req StRS-MDOKFSTUDIO-DELIV-005#S2
// @accepts_req StRS-MDOKFSTUDIO-DELIV-005#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S4
test("the agent asks for a path it must not open, then for a canvas whose runtime does not load: each is refused or reported", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, { ...documentFiles(TEXT), "other.md": "# Another document\n", "notes.txt": "Not Markdown.\n" });
  if (!walked) return;
  const { plugin, page, workspace, root, errors } = walked;
  const outside = path.join(root, "outside.md");
  await fs.writeFile(outside, "# Outside the workspace\n");
  let linked = true;
  try {
    await fs.symlink(outside, path.join(workspace, "link.md"), "file");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
    linked = false;
    t.diagnostic("skipped: this machine refuses to create a symbolic link, so its refusal is not walked here (CI runs it on Linux)");
  }
  await openDocument(walked);
  const before = { workspace: await contentsOf(workspace), outside: await fs.readFile(outside, "utf8"), session: await contentsOf(path.join(root, "session")) };

  const refused = async (instanceId: string, document: string, message: RegExp) =>
    assert.rejects(plugin.open(instanceId, { path: document, userName: WRITER }), message, document);
  await refused("out", "../outside.md", /non-hidden workspace-relative/u);
  if (linked) await refused("link", "link.md", /Symbolic links/u);
  await refused("missing", "missing.md", /ENOENT/u);
  await refused("text", "notes.txt", /Select a Markdown/u);
  await assert.rejects(plugin.open("studio", { path: "other.md", userName: WRITER }),
    (error: Error & { code?: string }) => error.code === "instance_in_use" && /Use a new instanceId/u.test(error.message),
    "a panel already in use takes no other document");
  assert.deepEqual({ workspace: await contentsOf(workspace), outside: await fs.readFile(outside, "utf8"), session: await contentsOf(path.join(root, "session")) },
    before, "nothing was written");
  assert.deepEqual(errors, []);

  // The Studio's runtime of this install does not load: the canvas says so, and so does the agent's `status`.
  await plugin.close("studio");
  const assets = path.join(plugin.folder, CANVAS_FOLDER, "build", "assets");
  const runtimes = (await fs.readdir(assets)).filter((name) => /^runtime-.*\.js$/u.test(name));
  assert.ok(runtimes.length > 0);
  for (const name of runtimes) await fs.writeFile(path.join(assets, name), 'export default "";\n');
  const opened = await plugin.open("studio", { path: "doc.md", userName: WRITER });
  await page.goto(opened.url);
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("did not confirm rendered content"), undefined, { timeout: 25_000 });
  assert.equal(await page.locator("#notifications").isDisabled(), true);
  const { renderer } = await plugin.action("studio", "status") as { renderer: { phase: string; failure: string; frameHtmlLength: number; messages: string[] } };
  assert.equal(renderer.phase, "failed");
  assert.equal(renderer.failure, "preview-not-ready");
  assert.ok(renderer.frameHtmlLength > 0);
  assert.equal(renderer.messages.includes("previewReady"), false);
});

// @tests_req StRS-MDOKFSTUDIO-DELIV-006#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-006#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S1
test("the writer edits a block, then other programs save the document and its diagram: the file, its recovery copy and the page follow", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, documentFiles(TEXT));
  if (!walked) return;
  const { page, workspace, errors } = walked;
  const file = path.join(workspace, "doc.md");
  const { frame } = await openDocument(walked);
  await frame.waitForSelector(".myst-vega-view svg");

  // A state read before the save is held back, to arrive after it.
  let release!: () => void;
  let captured!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const snapshot = new Promise<void>((resolve) => { captured = resolve; });
  await page.route("**/state", async (route) => {
    const response = await route.fetch();
    captured();
    await held;
    await route.fulfill({ response });
  }, { times: 1 });
  await snapshot;
  await edit(frame, "Edited by the writer.");
  await saved(file, "Edited by the writer.");
  const recovery = path.join(workspace, ".studio-recovery");
  const kept = await fs.readdir(recovery);
  assert.ok(kept.every((name) => name.endsWith("-doc.md")), kept.join(", "));
  assert.ok((await Promise.all(kept.map((name) => fs.readFile(path.join(recovery, name), "utf8")))).includes(TEXT),
    "the recovery folder keeps the previous version of the file");
  await frame.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await frame.waitForSelector(BOX, { state: "detached" });
  await frame.press("body", "Escape");
  await frame.waitForSelector("p:has-text('Edited by the writer.')");
  await frame.evaluate(() => {
    document.documentElement.dataset.staleCanvasText = "false";
    new MutationObserver(() => {
      if ([...document.querySelectorAll("p")].some((paragraph) => paragraph.textContent === "First paragraph.")) {
        document.documentElement.dataset.staleCanvasText = "true";
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const oldResponse = page.waitForResponse((response) => response.url().endsWith("/state"));
  release();
  await oldResponse;
  await page.waitForResponse((response) => response.url().endsWith("/state"));
  await frame.waitForSelector("p:has-text('Edited by the writer.')");
  assert.equal(await frame.getAttribute("html", "data-stale-canvas-text"), "false", "a poll captured before a save never replaces that save on screen");

  // Another program saves the document, then the diagram file, then both.
  await fs.writeFile(file, (await fs.readFile(file, "utf8")).replace("Second paragraph.", "An external Markdown save."));
  await frame.waitForSelector("p:has-text('An external Markdown save.')");
  await frame.waitForSelector("p:has-text('Edited by the writer.')");
  const svg = await diagramOf(frame);
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(7));
  await diagramChanges(frame, svg);
  const changedSvg = await diagramOf(frame);
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(9));
  await fs.writeFile(file, (await fs.readFile(file, "utf8")).replace("An external Markdown save.", "Another external save."));
  await frame.waitForSelector("p:has-text('Another external save.')");
  await diagramChanges(frame, changedSvg);

  // The diagram file changes while a block is open: the page shows the new diagram and keeps the edit.
  await edit(frame, "The second canvas edit.", "Edited by the writer.");
  await saved(file, "The second canvas edit.");
  const editedSvg = await diagramOf(frame);
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(11));
  await diagramChanges(frame, editedSvg);
  await frame.waitForSelector(BOX, { state: "detached" });
  await frame.waitForSelector("p:has-text('The second canvas edit.')").catch(async (error: unknown) => {
    t.diagnostic(JSON.stringify({ saved: await fs.readFile(file, "utf8"), status: await page.locator("#status").textContent(), shown: await frame.locator("body").innerText(), errors }));
    throw error;
  });
  assert.deepEqual(errors, []);
});

/** What the "Download kept draft" link of the canvas gives the writer. */
async function downloadedDraft(page: Page): Promise<string> {
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#draft")]);
  return fs.readFile(await download.path(), "utf8");
}

// @tests_req StRS-MDOKFSTUDIO-DELIV-006#S2
// @accepts_req StRS-MDOKFSTUDIO-DELIV-006#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("another editor saves the line the writer is editing: both versions are kept and Reload shows the one on disk", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, documentFiles(TEXT));
  if (!walked) return;
  const { page, workspace, errors } = walked;
  const file = path.join(workspace, "doc.md");
  const { frame } = await openDocument(walked);
  const external = TEXT.replace("First paragraph.", "The other editor won.");
  // Hold a real save request while an external editor saves, then let its old baseline reach the host.
  await page.route("**/save", async (route) => {
    await fs.writeFile(file, external);
    await route.continue();
  }, { times: 1 });
  await edit(frame, "The canvas writer's kept draft.");
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("Automatic saving is paused"));
  assert.equal(await fs.readFile(file, "utf8"), external, "the other version stays on disk");
  assert.equal(await frame.inputValue(BOX), "The canvas writer's kept draft.");
  assert.equal(await page.locator("#draft").isVisible(), true);
  // Read as the link serves it: a click on the link would take the focus away from the open block.
  assert.match(await page.evaluate(() => fetch("draft").then((response) => response.text())), /The canvas writer's kept draft\./u);
  const kept = page.waitForResponse((response) => response.url().endsWith("/draft") && response.request().method() === "POST");
  await frame.fill(BOX, "The canvas writer's latest kept draft.");
  assert.equal((await kept).status(), 200);
  assert.match(await downloadedDraft(page), /latest kept draft/u);
  assert.equal(await fs.readFile(file, "utf8"), external, "the other version stays on disk");

  await page.click("#reload");
  await page.waitForFunction(() => document.getElementById("status")!.textContent === "Kept draft remains downloadable.");
  const reloaded = page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;
  await reloaded.waitForSelector("p:has-text('The other editor won.')");
  assert.match(await downloadedDraft(page), /kept draft/u);
  assert.equal(await fs.readFile(file, "utf8"), external);
  assert.deepEqual(errors, []);
});

// @tests_req StRS-MDOKFSTUDIO-DELIV-007#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-007#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S2
test("the writer saves a comment with notifications on: the agent is told once and its reply shows in the same thread", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, documentFiles(TEXT));
  if (!walked) return;
  const { plugin, page, workspace, errors } = walked;
  const file = path.join(workspace, "doc.md");
  const { frame } = await openDocument(walked);
  await notificationsOn(page);
  await saveComment(walked, "Second paragraph.", "Please review this paragraph.");
  await saved(file, "Please review this paragraph.");
  await page.waitForFunction(() => document.getElementById("status")!.textContent === "Saved.");

  assert.equal(plugin.sent.length, 1, "one message for one comment");
  const message = plugin.sent[0]!;
  assert.equal(`${message.prompt}${message.displayPrompt}`.includes("Please review this paragraph."), false, "the message holds no comment text");
  const { instanceId, threadId, commentId } = identifiers(message.prompt);
  assert.equal(instanceId, "studio");

  const read = await plugin.action(instanceId, "comments", { threadId }) as
    { untrusted: boolean; thread: { resolved: boolean; comments: { id: string; body: string }[] } };
  assert.equal(read.untrusted, true);
  assert.deepEqual(read.thread.comments.map(({ id, body }) => ({ id, body })), [{ id: commentId, body: "Please review this paragraph." }]);

  const reply = { threadId, commentId, body: "This reply is saved in the same thread." };
  const answered = await plugin.action(instanceId, "reply", reply) as { commentId: string };
  await saved(file, 'name="Copilot"');
  await frame.waitForSelector("mark[data-okf-comment-thread]");
  await frame.click("mark[data-okf-comment-thread]");
  await frame.waitForSelector("[data-okf-comment-popover]:has-text('This reply is saved in the same thread.')");
  const popover = (await frame.locator("[data-okf-comment-popover]").innerText());
  for (const shown of ["Please review this paragraph.", "Copilot"]) assert.ok(popover.includes(shown), `${shown} in ${popover}`);
  const after = await plugin.action(instanceId, "comments", { threadId }) as typeof read;
  assert.equal(after.thread.resolved, false, "the reply leaves the thread open");
  assert.equal(after.thread.comments.length, 2);
  assert.equal(plugin.sent.length, 1, "an attributed agent reply never causes a notification loop");

  const text = await fs.readFile(file, "utf8");
  assert.deepEqual(await plugin.action(instanceId, "reply", reply), answered, "the same reply again names the reply already saved");
  assert.equal(await fs.readFile(file, "utf8"), text, "and adds nothing");
  assert.deepEqual(errors, []);
});

// The last step of this path, a reply to a thread the writer closed, is not walked: the canvas accepts that
// reply today. Until the owner decides, this walk gives the path no marker.
test("a comment sends nothing until notifications are on, and only a new comment sends a message", { timeout: 90_000 }, async (t) => {
  const walked = await walk(t, documentFiles(`${TEXT}\nA closing paragraph.\n`));
  if (!walked) return;
  const { plugin, page, workspace, errors } = walked;
  const file = path.join(workspace, "doc.md");
  await openDocument(walked);

  assert.equal(await page.isChecked("#notifications"), false, "notifications are off at opening");
  assert.equal((await plugin.action("studio", "status") as { notifyComments: boolean }).notifyComments, false);
  await saveComment(walked, "First paragraph.", "A remark saved without notification.");
  await saved(file, "A remark saved without notification.");
  assert.equal(plugin.sent.length, 0);

  await notificationsOn(page);
  await saveComment(walked, "Second paragraph.", "A remark saved with notification.");
  await saved(file, "A remark saved with notification.");
  assert.equal(plugin.sent.length, 1);

  // A reload, a later save and Copilot's reply send no other message.
  const before = await page.locator("#studio iframe").getAttribute("src");
  await page.click("#reload");
  await page.waitForFunction((previous) => {
    const current = document.querySelector("#studio iframe")?.getAttribute("src");
    return Boolean(current && current !== previous && document.getElementById("status")!.hidden);
  }, before);
  assert.equal(await page.isChecked("#notifications"), true, "Reload leaves notifications on");
  assert.equal((await plugin.action("studio", "status") as { notifyComments: boolean }).notifyComments, true);
  const frame = await studioFrame(page);
  const later = page.waitForResponse((response) => response.url().endsWith("/save"));
  await edit(frame, "A later save.", "A closing paragraph.");
  assert.equal((await later).status(), 200);
  await saved(file, "A later save.");
  const { instanceId, threadId, commentId } = identifiers(plugin.sent[0]!.prompt);
  await plugin.action(instanceId, "reply", { threadId, commentId, body: "Copilot's answer." });
  await saved(file, "Copilot's answer.");
  assert.equal(plugin.sent.length, 1);

  const text = await fs.readFile(file, "utf8");
  await assert.rejects(plugin.action(instanceId, "reply", { threadId: "t_unknown", commentId, body: "A reply to nothing." }),
    /The thread does not exist/u);
  assert.equal(await fs.readFile(file, "utf8"), text, "a refused reply leaves the file as it was");
  assert.deepEqual(errors, []);

  await t.test("a reply to a thread the writer closed in the page is refused and leaves the file as it was",
    { skip: "open question to the owner: the canvas reply accepts a closed thread (investigation R1/Q1)" }, async () => {
      // The writer closes, in the page, the thread of the comment saved without notification.
      const shown = await studioFrame(page);
      await shown.press("body", "Escape");
      await shown.click("p:has-text('First paragraph.') mark[data-okf-comment-thread]");
      await shown.click("[data-okf-comment-resolve]");
      await page.waitForFunction(() => document.getElementById("status")!.textContent === "Saved.");
      const closed = /<!-- COMMENT:(t_[A-Za-z0-9_-]+):start -->First paragraph/u.exec(await fs.readFile(file, "utf8"))![1]!;
      const { thread } = await plugin.action(instanceId, "comments", { threadId: closed }) as
        { thread: { resolved: boolean; comments: { id: string }[] } };
      assert.equal(thread.resolved, true);
      const unchanged = await fs.readFile(file, "utf8");
      await assert.rejects(plugin.action(instanceId, "reply", { threadId: closed, commentId: thread.comments[0]!.id, body: "Too late." }));
      assert.equal(await fs.readFile(file, "utf8"), unchanged);
    });
});
