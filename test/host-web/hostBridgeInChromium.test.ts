/**
 * What the embedded Studio hands to and takes from the application around the document, in a real
 * Chromium (the bench of `StRS-MDOKFSTUDIO-EMBED-001`, see `studioInChromium.test.ts`): the links the
 * reader follows, an image whose first address fails, the keys the page gives back, the clipboard and
 * the reader's preferences across a reload of the application's page. The test page, its server and
 * the instance are those of `hostPage.ts`. Skipped, with a message, when no Chromium starts
 * (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { TIMEOUT_MS } from "../page/chromiumPage";
import { appState, imageUrls, launchHost, openHostPage, startStudio } from "./hostPage";

const TEXTBOX = "textarea[aria-label='Raw Markdown block']";
const NOTE = "# Notes\n\n## Section\n\nA second document.\n";

// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S2
test("a link to a file, to an address or out of the project reaches the application as onOpen, or nothing", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const text = "# Title\n\n[to a file](notes/a.md#section), [outside](../secret.md) and [on the web](https://example.com/x).\n";
      const frame = await startStudio(page, { text, files: { "doc.md": text, "notes/a.md": NOTE }, latency: 30 });
      await frame.waitForSelector("a[data-sphinx-preview-link-state]");
      assert.equal(await frame.getAttribute("a:has-text('outside')", "data-sphinx-preview-link-state"), "blocked", "the link out of the root is shown unavailable");

      await frame.click("a:has-text('to a file')");
      await page.waitForFunction(() => (window as unknown as { __app: { opens: unknown[] } }).__app.opens.length === 1, undefined, { timeout: TIMEOUT_MS });
      assert.deepEqual((await appState(page)).opens, [{ file: "notes/a.md", line: 3 }]);

      await frame.click("a:has-text('on the web')");
      await page.waitForFunction(() => (window as unknown as { __app: { opens: unknown[] } }).__app.opens.length === 2, undefined, { timeout: TIMEOUT_MS });
      assert.deepEqual((await appState(page)).opens.at(-1), { url: "https://example.com/x" });

      await frame.click("a:has-text('outside')");
      await frame.waitForSelector("[data-studio-notice]");
      assert.match(await frame.innerText("[data-studio-notice]"), /outside the workspace/u);
      assert.equal((await appState(page)).opens.length, 2, "the link out of the root calls nothing");
      assert.ok(frame.url() === "about:srcdoc", "the frame was not navigated");
      assert.equal(await page.evaluate(() => window.location.pathname), "/", "nor was the window");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S3
// @tests_req SwRS-MDOKFSTUDIO-EMBED-001#S4
// @tests_req SwRS-MDOKFSTUDIO-EMBED-024#S3
test("an image whose first address fails loads with the second, and the policy lists the origin and never self", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const urls = await imageUrls();
      const text = "# Picture\n\n![A pixel](img/pixel.png)\n";
      const frame = await startStudio(page, {
        text,
        files: { "doc.md": text, "img/pixel.png": "not read as text" },
        urls: { "img/pixel.png": [urls.missing, urls.ok] },
        latency: 30,
      });
      await frame.waitForFunction(() => {
        const image = document.querySelector("img");
        return image !== null && image.complete && image.naturalWidth > 0;
      }, undefined, { timeout: TIMEOUT_MS });
      assert.equal(await frame.getAttribute("img", "src"), urls.ok, "the picture shows the second answer");
      assert.deepEqual((await appState(page)).urlCalls, ["img/pixel.png", "img/pixel.png"], "the application was asked twice, no more");

      const policy = await frame.getAttribute("meta[http-equiv='Content-Security-Policy']", "content");
      assert.ok(policy?.includes(new URL(urls.ok).origin), `the policy lists the origin of the image: ${policy}`);
      assert.ok(!/'self'/u.test(policy ?? ""), "the policy never has 'self'");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S2
test("a key the Studio does not use is handed back to the application, and the save key writes first", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const text = "# Title\n\nSome paragraph.\n";
      const frame = await startStudio(page, { text, files: { "doc.md": text } });
      // The frame's own window hears each key after the page did: `defaultPrevented` tells whether the Studio took it.
      await frame.evaluate(() => {
        const seen: Array<{ key: string; prevented: boolean }> = [];
        Object.assign(window, { __seen: seen });
        window.addEventListener("keydown", (event) => seen.push({ key: event.key, prevented: event.defaultPrevented }));
      });
      await frame.click("p");
      await frame.press("body", "F8");
      await frame.press("body", "Control+p");
      await page.waitForFunction(() => (window as unknown as { __app: { keys: unknown[] } }).__app.keys.length >= 2, undefined, { timeout: TIMEOUT_MS });
      const keys = (await appState(page)).keys;
      assert.deepEqual(keys.map((key) => [key.key, key.ctrl, key.trusted]), [["F8", false, false], ["p", true, false]],
        "a new keydown with the same key and modifiers, not trusted");
      const seen = await frame.evaluate(() => (window as unknown as { __seen: Array<{ key: string; prevented: boolean }> }).__seen);
      assert.deepEqual(seen.filter((entry) => entry.key === "F8" || entry.key === "p").map((entry) => entry.prevented), [false, false],
        "the Studio did not prevent the default of the browser shortcut in the frame");

      // Save with typed text: onChange first, then the key.
      await frame.press("body", "e");
      await frame.click('p:has-text("Some paragraph.")');
      await frame.fill(TEXTBOX, "Typed, then saved.");
      const before = (await appState(page)).events.length;
      await frame.press(TEXTBOX, "Control+s");
      await page.waitForFunction((start) => (window as unknown as { __app: { events: string[] } }).__app.events.slice(start).includes("key:s"), before, { timeout: TIMEOUT_MS });
      const events = (await appState(page)).events.slice(before);
      assert.deepEqual(events.filter((event) => event === "change" || event === "key:s"), ["change", "key:s"], "the text is written, then the key is heard");
      assert.equal((await appState(page)).changes.at(-1), "# Title\n\nTyped, then saved.\n");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S1
test("the copy button fills the window's clipboard and a paste in a text box inserts what it holds", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser, ["clipboard-read", "clipboard-write"]);
    try {
      const text = "# Title\n\nSome paragraph.\n\n```\ncode here\n```\n";
      const frame = await startStudio(page, { text, files: { "doc.md": text } });
      await frame.hover("pre");
      await frame.waitForSelector("[data-sphinx-preview-code-copy]:not([hidden])");
      await frame.click("[data-sphinx-preview-code-copy]");
      await frame.waitForSelector("[data-sphinx-preview-code-copy][aria-label='Copied']");
      assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/gu, "\n"), "code here\n");

      await page.evaluate(() => navigator.clipboard.writeText("pasted words"));
      await frame.click("h1");
      await frame.press("body", "e");
      await frame.click('p:has-text("Some paragraph.")');
      await frame.waitForSelector(TEXTBOX);
      await frame.press(TEXTBOX, "Control+End");
      await frame.press(TEXTBOX, "Control+v");
      await frame.waitForFunction((selector) => (document.querySelector(selector) as HTMLTextAreaElement).value.includes("pasted words"), TEXTBOX, { timeout: TIMEOUT_MS });
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S2
test("with the clipboard permissions refused, the copy button says it could not copy", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const text = "# Title\n\n```\ncode here\n```\n";
      const frame = await startStudio(page, { text, files: { "doc.md": text } });
      await frame.hover("pre");
      await frame.waitForSelector("[data-sphinx-preview-code-copy]:not([hidden])");
      await frame.click("[data-sphinx-preview-code-copy]");
      await frame.waitForSelector("[data-sphinx-preview-code-copy][aria-label='Could not copy.']");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S1
test("a preference the reader sets is still set after the application's page reloads", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const text = "# Title\n\nSome paragraph.\n";
      let frame = await startStudio(page, { text, files: { "doc.md": text } });
      const mode = (): Promise<string | null> => frame.getAttribute("[data-sphinx-preview-theme-toggle]", "data-theme-mode");
      assert.equal(await mode(), "cream", "the default theme mode");
      await frame.click("[data-sphinx-preview-toolbar-collapse]");
      await frame.click("[data-sphinx-preview-theme-toggle]");
      await frame.waitForFunction(() => document.querySelector("[data-sphinx-preview-theme-toggle]")?.getAttribute("data-theme-mode") === "current");
      // The theme mode itself, not any key: the view preferences are written first, about 80 ms before it.
      await page.waitForFunction(() => localStorage.getItem("markdownOkfSchemaStudio.previewThemeMode") === '"current"');

      await page.reload();
      await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, undefined, { timeout: TIMEOUT_MS });
      frame = await startStudio(page, { text, files: { "doc.md": text } });
      assert.equal(await mode(), "current", "the reader's choice came back");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
