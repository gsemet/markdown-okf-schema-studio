import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { buildHost, bundleRoot, prototypeRoot } from "./build.mjs";
import { notifyComment } from "./notifications.mjs";
import { startServer } from "./server.mjs";

test("the Studio canvas edits and reloads real files and replies in the original review thread", {
  timeout: 120_000,
  skip: process.platform !== "win32",
}, async () => {
  const scratch = await mkdtemp(join(tmpdir(), "studio-canvas-test-"));
  const root = join(scratch, "demo");
  let entry;
  let browser;
  try {
    await cp(join(prototypeRoot, "demo"), root, { recursive: true });
    await buildHost(scratch);
    const { default: studio } = await import(pathToFileURL(join(scratch, "host.cjs")));
    const file = join(root, "index.md");
    const original = await readFile(file);
    const external = original.toString().replace("Studio Canvas demo", "Heading from disk");
    await writeFile(file, external);
    await assert.rejects(studio.writeIfUnchanged(file, original, Buffer.from("Stale edit")), /changed externally/);
    assert.equal(await readFile(file, "utf8"), external);
    await assert.rejects(studio.checkedPath(root, join(scratch, "host.cjs")), /outside/);

    const events = [];
    const messages = [];
    entry = await startServer(studio, root, bundleRoot, async (event) => {
      const { threads } = JSON.parse(await readFile(join(root, "index.comments.json"), "utf8"));
      assert.ok(threads.find(({ id }) => id === event.threadId)?.comments.some(({ id }) => id === event.comment.id));
      events.push(event);
      await notifyComment(async (message) => messages.push(message), "test-panel", event);
    });
    const send = (origin, body) => fetch(new URL("message", entry.url), {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body,
    });
    assert.equal((await send("https://elsewhere.invalid", "{}")).status, 403);
    assert.equal((await send(new URL(entry.url).origin, "{}")).status, 400);

    browser = await chromium.launch({ channel: "chromium" });
    const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
    page.setDefaultTimeout(20_000);
    await page.goto(entry.url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() =>
      document.querySelectorAll(".myst-vega-diagram[data-render-state='rendered'] svg").length === 2
        && document.querySelector(".myst-drawio-diagram[data-render-state='rendered'] img")
        && document.querySelector(".myst-mermaid-diagram[data-render-state='rendered'] img"));
    assert.equal(await page.locator("html").getAttribute("data-sphinx-preview-theme-mode"), "cream");
    await page.locator("[data-sphinx-preview-toolbar]").waitFor();

    const replacement = join(root, "swap.md");
    await writeFile(replacement, external.replace("Heading from disk", "External atomic save"));
    await rename(replacement, file);
    await page.getByRole("heading", { name: "External atomic save" }).waitFor();
    const chart = join(root, "bars.vl.json");
    await writeFile(chart, (await readFile(chart, "utf8")).replace('"count": 10', '"count": 13'));
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".myst-vega-diagram svg")].some((svg) => svg.outerHTML.includes("count: 13")));
    const drawing = join(root, "architecture.drawio");
    await writeFile(drawing, (await readFile(drawing, "utf8")).replace("Studio canvas", "Updated Draw.io"));
    await page.waitForFunction(() =>
      decodeURIComponent(document.querySelector(".myst-drawio-diagram img")?.src ?? "").includes("Updated Draw.io"));

    const edit = page.locator("[data-sphinx-preview-edit-toggle]");
    await edit.click();
    await page.locator(".myst-vega-diagram").first().click();
    const source = page.getByRole("textbox", { name: "Raw Markdown block" });
    await source.fill((await source.inputValue()).replace('"score": 8', '"score": 9'));
    await page.getByRole("button", { name: "Done editing" }).click();
    await page.waitForFunction(() => document.querySelector(".myst-vega-diagram svg")?.outerHTML.includes("score: 9"));
    assert.match(await readFile(file, "utf8"), /"score": 9/u);

    await edit.click();
    const passage = page.getByText("Select this sentence to start a review thread.", { exact: false });
    await passage.scrollIntoViewIfNeeded();
    await passage.evaluate((paragraph) => {
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await page.locator("[data-okf-comment-create]").click();
    const review = "@copilot Please rephrase this example.";
    await page.locator("[data-okf-comment-compose-input]").fill(review);
    const result = page.waitForResponse((response) =>
      response.url().endsWith("/message") && response.request().postDataJSON().type === "previewCommentCreate");
    await page.locator("[data-okf-comment-compose-save]").click();
    assert.equal((await result).status(), 204);
    assert.equal(events.length, 1);
    assert.match(messages[0].prompt, /mentions @copilot/u);
    assert.ok(!messages[0].prompt.includes(review), "the notification does not send comment text");
    const { threadId, comment } = events[0];
    const reply = { threadId, replyToCommentId: comment.id, body: "Here is a shorter example." };
    assert.equal((await entry.host.reply(reply)).comment.author, "Copilot");
    assert.equal((await entry.host.reply(reply)).alreadyReplied, true);
    await assert.rejects(entry.host.reply({ ...reply, replyToCommentId: "missing" }), /existing reviewer message/);
    const [thread] = await entry.host.comments();
    assert.equal(thread.resolved, false);
    assert.equal(thread.comments.length, 2);
    assert.equal(events.length, 1);
  } finally {
    await browser?.close();
    await entry?.close();
    await rm(scratch, { recursive: true, force: true });
  }
});
