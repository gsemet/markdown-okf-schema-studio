import * as assert from "node:assert/strict";
import { existsSync, promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";

import { webkit, type Frame } from "playwright-core";

import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { CanvasDocument, type CanvasNotification } from "../../src/node-services/copilotCanvas/document";
import { CanvasFiles } from "../../src/node-services/copilotCanvas/files";
import { startCanvasServer } from "../../src/node-services/copilotCanvas/server";
import { launch } from "../page/chromiumPage";

const TEXT = "# Canvas document\n\nFirst paragraph.\n\nSecond paragraph.\n\n![Sample image](images/pixel.png)\n\n```{vega-lite} chart.vl.json\n```\n";
const PIXEL_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const chart = (value: number) => JSON.stringify({
  data: { values: [{ label: "One", value }] }, mark: "bar",
  encoding: { x: { field: "label", type: "nominal" }, y: { field: "value", type: "quantitative" } },
});
const BOX = "textarea[aria-label='Raw Markdown block']";
const COMMENT_BOX = "[data-okf-comment-compose-input]";
const REPLY_BOX = "[data-okf-comment-reply-input]";
/** The text of `setup` with one thread, on the first paragraph. */
const THREADED = `${TEXT.replace("First paragraph.", "First <!-- COMMENT:t_review:start -->paragraph<!-- COMMENT:t_review:end -->.")}
${serializeThreadBlock("t_review", false, [
  { id: "c_user", author: "Reviewer", body: "Check the first paragraph.", createdAt: "2026-07-31T10:00:00.000Z" },
], "\n")}
`;

async function saved(file: string, text: string): Promise<string> {
  for (let attempt = 0; attempt < 160; attempt += 1) {
    try {
      const disk = await fs.readFile(file, "utf8");
      if (disk.includes(text)) return disk;
    } catch (error) {
      // The recoverable rename/create save briefly leaves the path absent.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await setTimeout(50);
  }
  assert.fail(`The saved document did not contain ${JSON.stringify(text)}.`);
}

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

async function edit(frame: Frame, text: string): Promise<void> {
  await frame.click("h1");
  await frame.press("body", "e");
  await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
  await frame.click("p:has-text('First paragraph.')");
  await frame.waitForSelector(BOX);
  await frame.fill(BOX, text);
}

/** Selects the paragraph or heading that reads `passage` and types `body` in the box of a new comment on it. */
async function compose(frame: Frame, passage: string, body: string): Promise<void> {
  await frame.evaluate((wanted) => {
    const element = [...document.querySelectorAll("p, h1")].find((element) => element.textContent === wanted)!;
    element.scrollIntoView({ block: "center" });
    const range = document.createRange();
    range.selectNodeContents(element);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, passage);
  await frame.click("[data-okf-comment-create]");
  await frame.fill(COMMENT_BOX, body);
}

/** Waits until the field `selector` is shown with `value`, across a replaced page. */
async function shows(frame: Frame, selector: string, value: string): Promise<void> {
  await frame.waitForFunction(
    ([selector, value]) => document.querySelector<HTMLTextAreaElement>(selector!)?.value === value,
    [selector, value], { timeout: 20_000 },
  );
}

// @accepts_req StRS-MDOKFSTUDIO-DELIV-005#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-007#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-007#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-045#S2
test("the canvas edits the workspace file and a saved review comment receives a same-thread Copilot reply", { timeout: 90_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, document: model, sent, errors, server } = fixture;
  const mediaReadErrors: number[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/read?path=images%2Fpixel.png") && response.status() >= 400) mediaReadErrors.push(response.status());
  });
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  assert.ok(frame.url().startsWith(`${server.url}frame?id=`), "the preview frame loads from a loopback URL rather than about:srcdoc");
  assert.equal(await page.locator("#notifications").isDisabled(), false);
  await frame.waitForFunction(() => {
    const image = document.querySelector<HTMLImageElement>("img[alt='Sample image']");
    return Boolean(image && image.complete && image.naturalWidth > 0);
  });
  assert.deepEqual(mediaReadErrors, [], "binary images resolve via folder listing without HTTP 415 text reads");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(13, 17, 23)");
  await frame.waitForFunction(() => document.body.classList.contains("vscode-dark"));
  await page.emulateMedia({ colorScheme: "light" });
  await frame.waitForFunction(() => document.body.classList.contains("vscode-light"));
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
  await edit(frame, "Edited in the actual canvas.");
  await saved(file, "Edited in the actual canvas.");
  await frame.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await frame.waitForSelector(BOX, { state: "detached" });
  await frame.press("body", "Escape");
  await frame.waitForSelector("p:has-text('Edited in the actual canvas.')");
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
  await frame.waitForSelector("p:has-text('Edited in the actual canvas.')");
  assert.equal(await frame.getAttribute("html", "data-stale-canvas-text"), "false", "a poll captured before a save never replaces that save on screen");
  await page.check("#notifications");
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("Saved annotations notify"));
  await frame.evaluate(() => {
    const paragraph = [...document.querySelectorAll("p")].find((paragraph) => paragraph.textContent === "Second paragraph.")!;
    paragraph.scrollIntoView({ block: "center" });
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  });
  await frame.click("[data-okf-comment-create]");
  await frame.fill("[data-okf-comment-compose-input]", "Please review this paragraph.");
  await frame.click("[data-okf-comment-compose-save]");
  await saved(file, "Please review this paragraph.");
  await page.waitForFunction(() => document.getElementById("status")!.textContent === "Saved.");
  assert.equal(sent.length, 1);
  const thread = (await model.threads())[0]!;
  await model.serial(() => model.reply(thread.id, thread.comments[0]!.id, "This reply is saved in the same thread."));
  await saved(file, 'name="Copilot"');
  await frame.waitForSelector("mark[data-okf-comment-thread]");
  await frame.click("mark[data-okf-comment-thread]");
  await frame.waitForSelector("[data-okf-comment-popover]:has-text('This reply is saved in the same thread.')");
  assert.equal((await model.threads())[0]!.resolved, false);
  assert.equal(sent.length, 1, "an attributed agent reply never causes a notification loop");
  assert.deepEqual(errors, []);
  await fs.mkdir("out/reports/canvas", { recursive: true });
  await page.screenshot({ path: "out/reports/canvas/studio.png" });
});

// @accepts_req StRS-MDOKFSTUDIO-DELIV-006#S1
// @accepts_req StRS-MDOKFSTUDIO-DELIV-006#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-044#S2
test("the canvas refreshes external Markdown and diagram saves and preserves a conflicting open block", { timeout: 90_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, frame, file, workspace, document: model, errors } = fixture;
  await page.waitForFunction(() => document.getElementById("status")!.hidden);
  await frame.waitForSelector(".myst-vega-view svg");
  const svg = await frame.locator(".myst-vega-view svg").first().innerHTML();
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(7));
  await frame.waitForFunction((previous) => document.querySelector(".myst-vega-view svg")!.innerHTML !== previous, svg);
  const changedSvg = await frame.locator(".myst-vega-view svg").first().innerHTML();
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(9));
  await fs.writeFile(file, TEXT.replace("Second paragraph.", "An external Markdown save."));
  await frame.waitForSelector("p:has-text('An external Markdown save.')");
  await frame.waitForFunction((previous) => document.querySelector(".myst-vega-view svg")?.innerHTML !== previous, changedSvg);
  await edit(frame, "The first canvas edit.");
  await saved(file, "The first canvas edit.");
  const editedSvg = await frame.locator(".myst-vega-view svg").first().innerHTML();
  await fs.writeFile(path.join(workspace, "chart.vl.json"), chart(11));
  await frame.waitForFunction((previous) => document.querySelector(".myst-vega-view svg")?.innerHTML !== previous, editedSvg);
  await frame.waitForSelector(BOX, { state: "detached" });
  await frame.waitForSelector("p:has-text('The first canvas edit.')").catch(async (error: unknown) => {
    t.diagnostic(JSON.stringify({ saved: await fs.readFile(file, "utf8"), status: await page.locator("#status").textContent(), shown: await frame.locator("body").innerText(), errors }));
    throw error;
  });
  await frame.click("h1");
  await frame.press("body", "e");
  await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
  await frame.click("p:has-text('The first canvas edit.')");
  await frame.waitForSelector(BOX);
  const external = TEXT.replace("First paragraph.", "The other editor won.");
  // Hold a real save request while an external editor saves, then let its old baseline reach the host.
  await page.route("**/save", async (route) => {
    await fs.writeFile(file, external);
    await route.continue();
  }, { times: 1 });
  await frame.fill(BOX, "The canvas writer's kept draft.");
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("Automatic saving is paused"));
  assert.equal(await fs.readFile(file, "utf8"), external);
  assert.match(await model.draftText(), /kept draft/u);
  assert.equal(await frame.inputValue(BOX), "The canvas writer's kept draft.");
  assert.equal(await page.locator("#draft").isVisible(), true);
  const kept = page.waitForResponse((response) => response.url().endsWith("/draft") && response.request().method() === "POST");
  await frame.fill(BOX, "The canvas writer's latest kept draft.");
  assert.equal((await kept).status(), 200);
  assert.match(await model.draftText(), /latest kept draft/u);
  assert.equal(await fs.readFile(file, "utf8"), external);
  await page.click("#reload");
  await page.waitForFunction(() => document.getElementById("status")!.textContent === "Kept draft remains downloadable.");
  const refreshed = page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;
  await refreshed.waitForSelector("p:has-text('The other editor won.')");
  assert.match(await model.draftText(), /kept draft/u);
  assert.deepEqual(errors, []);
});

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

// @accepts_req StRS-MDOKFSTUDIO-DELIV-005#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-043#S4
test("a missing preview runtime is reported instead of claiming the blank canvas is ready", { timeout: 45_000 }, async (t) => {
  const fixture = await setup(t);
  if (!fixture) return;
  const { page, server, document: model } = fixture;
  await page.route("**/assets/runtime-*.js", (route) => route.fulfill({ contentType: "text/javascript", body: 'export default "";' }));
  await page.goto(server.url);
  await page.waitForFunction(() => document.getElementById("status")!.textContent!.includes("did not confirm rendered content"), undefined, { timeout: 25_000 });
  assert.equal(await page.locator("#notifications").isDisabled(), true);
  assert.equal(model.renderer?.phase, "failed");
  assert.equal(model.renderer.failure, "preview-not-ready");
  assert.ok(model.renderer.frameHtmlLength > 0);
  assert.equal(model.renderer.messages.includes("previewReady"), false);
});
