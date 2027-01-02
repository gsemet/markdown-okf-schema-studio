import * as assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import { webkit } from "playwright-core";

import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { CanvasDocument, type CanvasNotification } from "../../src/node-services/copilotCanvas/document";
import { CanvasFiles } from "../../src/node-services/copilotCanvas/files";
import { startCanvasServer } from "../../src/node-services/copilotCanvas/server";
import { launch } from "../page/chromiumPage";
import { chart, compose, COMMENT_BOX, edit, PIXEL_PNG, REPLY_BOX, saved, shows, TEXT } from "./canvasPage";

/** The text of `setup` with one thread, on the first paragraph. */
const THREADED = `${TEXT.replace("First paragraph.", "First <!-- COMMENT:t_review:start -->paragraph<!-- COMMENT:t_review:end -->.")}
${serializeThreadBlock("t_review", false, [
  { id: "c_user", author: "Reviewer", body: "Check the first paragraph.", createdAt: "2026-07-31T10:00:00.000Z" },
], "\n")}
`;

async function setup(t: TestContext, engine: "chromium" | "webkit" = "chromium") {
  const browser = engine === "webkit" ? await webkit.launch() : await launch(t);
  if (!browser) return;
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "studio-canvas-browser-")));
  const workspace = path.join(root, "workspace");
  await fs.mkdir(workspace);
  const file = path.join(workspace, "doc.md");
  await fs.writeFile(file, TEXT);
  await fs.mkdir(path.join(workspace, "images"));
  await fs.writeFile(path.join(workspace, "images/pixel.png"), PIXEL_PNG);
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(2));
  const sent: CanvasNotification[] = [];
  const document = await CanvasDocument.open(await CanvasFiles.open(workspace, "doc.md"), path.join(root, "session"), async (message) => { sent.push(message); });
  document.instanceId = "browser-studio";
  const server = await startCanvasServer(document, path.resolve("com.github.copilot/extensions/markdown-studio/build/assets"), "Reviewer");
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  t.after(async () => { await browser.close(); await server.close(); await fs.rm(root, { recursive: true, force: true }); });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(server.url);
  await page.waitForSelector("#studio iframe");
  const frame = page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;
  await frame.waitForSelector("h1:has-text('Canvas document')");
  return { page, frame, root, workspace, file, document, sent, errors, server };
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
test("comments saved before the canvas shows what Copilot wrote keep its change in the file", { timeout: 90_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, sent, errors } = fixture;
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  await page.check("#notifications");
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("Saved annotations notify"));
  // The canvas does not see the file before the end: both saves are made on what it already holds.
  let release!: () => void;
  const unseen = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/state", async (route) => { await unseen; await route.continue(); });
  await page.route("**/save", async (route) => {
    await fs.writeFile(file, TEXT.replace("First paragraph.", "Copilot rewrote the first paragraph."));
    await route.continue();
  }, { times: 1 });
  const send = async (passage: string, body: string) => {
    await compose(frame, passage, body);
    const answered = page.waitForResponse((response) => response.url().endsWith("/save"));
    await frame.click("[data-okf-comment-compose-save]");
    assert.equal((await answered).status(), 200);
  };
  await send("Second paragraph.", "A first remark.");
  await frame.waitForSelector("mark[data-okf-comment-thread]");
  await send("Canvas document", "A second remark.");
  const disk = await fs.readFile(file, "utf8");
  for (const kept of ["Copilot rewrote the first paragraph.", "A first remark.", "A second remark."]) assert.ok(disk.includes(kept), kept);
  await page.waitForFunction(() => document.getElementById("status")!.textContent === "Saved.");
  assert.equal(await page.locator("#draft").isVisible(), false);
  assert.equal(sent.length, 2, "one notification for each comment of the writer");
  release();
  await frame.waitForSelector("p:has-text('Copilot rewrote the first paragraph.')");
  assert.deepEqual(errors, []);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S3
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S5
test("Copilot's reply arrives while the box is open and Save is pressed during the refresh", { timeout: 90_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, document: model, errors } = fixture;
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  await fs.writeFile(file, THREADED);
  await frame.waitForSelector("mark[data-okf-comment-thread]");
  await compose(frame, "Second paragraph.", "Typed while Copilot answers.");
  let release!: () => void;
  let caught!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  const refreshing = new Promise<void>((resolve) => { caught = resolve; });
  let replied = 0;
  await page.route("**/state", async (route) => {
    const response = await route.fetch();
    // The first answer with the reply starts the refresh, the second is what the refresh reads.
    if (((await response.json()) as { text: string }).text.includes("Copilot answers here.") && ++replied === 2) {
      caught();
      await released;
    }
    await route.fulfill({ response });
  });
  await model.serial(() => model.reply("t_review", "c_user", "Copilot answers here."));
  await refreshing;
  const answered = page.waitForResponse((response) => response.url().endsWith("/save"), { timeout: 15_000 });
  await frame.click("[data-okf-comment-compose-save]");
  assert.equal((await answered).status(), 200);
  const disk = await fs.readFile(file, "utf8");
  for (const kept of ["Copilot answers here.", "Typed while Copilot answers."]) assert.ok(disk.includes(kept), kept);
  release();
  await frame.waitForSelector(COMMENT_BOX, { state: "detached" });
  await frame.waitForFunction(() => document.querySelectorAll("mark[data-okf-comment-thread]").length === 2);
  assert.equal(await page.locator("#draft").isVisible(), false);
  assert.deepEqual(errors, []);
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S5
test("a comment box, then a typed reply, keep their text through refreshes of the resources, alone and with a new text", { timeout: 120_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, workspace, errors } = fixture;
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  await fs.writeFile(file, THREADED);
  await frame.waitForSelector("mark[data-okf-comment-thread]");
  // Changes a resource the page read, and the heading of the document when one is given, then waits
  // until the canvas shows both.
  const refresh = async (value: number, heading?: string) => {
    await frame.waitForSelector(".myst-vega-view svg");
    const diagram = await frame.locator(".myst-vega-view svg").first().innerHTML();
    await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(value));
    if (heading) await fs.writeFile(file, (await fs.readFile(file, "utf8")).replace(/^# .*$/mu, `# ${heading}`));
    await frame.waitForFunction((previous) => {
      const svg = document.querySelector(".myst-vega-view svg");
      return Boolean(svg && svg.innerHTML !== previous);
    }, diagram, { timeout: 20_000 });
    if (heading) await frame.waitForSelector(`h1:has-text('${heading}')`);
  };
  await compose(frame, "Second paragraph.", "Typed in the box.");
  await refresh(7);
  await shows(frame, COMMENT_BOX, "Typed in the box.");
  await refresh(8, "Canvas document, again");
  await shows(frame, COMMENT_BOX, "Typed in the box.");
  await frame.click("[data-okf-comment-compose-save]");
  await saved(file, "Typed in the box.");
  await frame.waitForSelector(COMMENT_BOX, { state: "detached" });
  await frame.click("p:has-text('First paragraph.') mark[data-okf-comment-thread]");
  await frame.fill(REPLY_BOX, "Typed as a reply.");
  await refresh(9);
  await shows(frame, REPLY_BOX, "Typed as a reply.");
  await refresh(11, "Canvas document, once more");
  await shows(frame, REPLY_BOX, "Typed as a reply.");
  await frame.click("[data-okf-comment-reply-send]");
  const disk = await saved(file, "Typed as a reply.");
  assert.ok(disk.includes("Typed in the box."));
  assert.deepEqual(errors, []);
});

for (const engine of ["chromium", "webkit"] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S2
  test(`the canvas renders and saves inside a sandboxed host iframe (${engine})`, {
    timeout: 90_000,
    skip: engine === "webkit" && !existsSync(webkit.executablePath()) ? "WebKit is not installed." : false,
  }, async (t) => {
    const fixture = await setup(t, engine);
    if (!fixture) return;
    const { page, server, file } = fixture;
    await page.setContent(`<iframe id="canvas-host" sandbox="allow-scripts" style="width:100%;height:850px" src="${server.url}"></iframe>`);
    const canvas = page.frames().find((frame) => frame.parentFrame() === page.mainFrame() && frame.url().startsWith(new URL(server.url).origin))!;
    await canvas.waitForSelector("#status");
    await canvas.waitForFunction(() => document.getElementById("status")!.hidden);
    assert.equal(fixture.document.renderer?.phase, "ready");
    assert.ok(fixture.document.renderer.messages.includes("previewReady"));
    const studio = page.frames().find((frame) => frame.parentFrame() === canvas)!;
    assert.ok(studio.url().startsWith(`${server.url}frame?id=`));
    await studio.waitForSelector("h1:has-text('Canvas document')");
    await studio.waitForFunction(() => {
      const image = document.querySelector<HTMLImageElement>("img[alt='Sample image']");
      return Boolean(image && image.complete && image.naturalWidth > 0);
    });
    const beforeReloadSrc = await canvas.locator("#studio iframe").getAttribute("src");
    await canvas.locator("#reload").click();
    await canvas.waitForFunction(
      (previous) => {
        const current = document.querySelector("#studio iframe")?.getAttribute("src");
        return Boolean(current && current !== previous && document.getElementById("status")!.hidden);
      },
      beforeReloadSrc,
    );
    const reloadedStudio = page.frames().find((frame) => frame.parentFrame() === canvas)!;
    await reloadedStudio.waitForSelector("h1:has-text('Canvas document')");
    await edit(reloadedStudio, "Saved from the sandboxed host.");
    await saved(file, "Saved from the sandboxed host.");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S6
test("CR 765 C10: a double-click on a box of a .mmd diagram opens no text field in the canvas", { timeout: 90_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, workspace, errors } = fixture;
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  await fs.writeFile(path.join(workspace, "flow.mmd"), "flowchart LR\n  A[Stored] --> B[Kept]\n");
  await fs.writeFile(file, "# Canvas document\n\n```{mermaid} flow.mmd\n```\n");
  await frame.waitForFunction(() => (document.querySelector<HTMLImageElement>(".myst-diagram img")?.naturalWidth ?? 0) > 0);
  const picture = frame.locator(".myst-diagram img");
  await picture.scrollIntoViewIfNeeded();
  const box = (await picture.boundingBox())!;
  const onBox = { position: { x: box.width * 0.1, y: box.height / 2 } };
  // A single click picks the element, so the double-click that follows is on it.
  await picture.click(onBox);
  await frame.waitForSelector("button[data-okf-comment-create='element']");
  assert.equal(await frame.locator("[data-okf-diagram-edit]").count(), 0, "no Edit button in the canvas");
  await page.waitForTimeout(600);
  await picture.dblclick(onBox);
  await page.waitForTimeout(300);
  assert.equal(await frame.locator("[data-okf-diagram-text-field]").count(), 0);
  assert.deepEqual(errors, []);
});
