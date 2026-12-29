/**
 * The notice of a refused file drop, in Chromium on the real preview (CR-743). The files land on a list
 * far taller than the window, so the nearest insertion bar is outside it, above or below: the notice
 * must be inside the window, not covered by the toolbar, and the page must not scroll. The harness with
 * a fake DOM has no layout, so only a browser shows this.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const ITEMS = Array.from({ length: 90 }, (_, index) => `- Item ${index + 1} of a list far taller than the window.`);
const BODY = ["# Title", "Intro paragraph.", ITEMS.join("\n"), "The last paragraph."].join("\n\n") + "\n";
const REASON = "Only files inside a workspace folder can be dropped.";

interface Seen {
  text: string;
  inside: boolean;
  onTop: boolean;
  /** Painted: neither it nor an element around it is transparent or hidden. */
  painted: boolean;
  overToolbar: boolean;
  atTop: boolean;
  scroll: number;
}

/** Scrolls so the chosen edge of the list is at `y` in the window. */
const scrollList = (page: Page, edge: "top" | "bottom", y: number): Promise<void> => page.evaluate(([side, at]) => {
  const list = document.querySelector("#sphinx-myst-preview-content ul")!.getBoundingClientRect();
  window.scrollBy(0, (side === "top" ? list.top : list.bottom) - Number(at));
}, [edge, y] as const);

/** Drops a file at `clientY`, then answers as the host that refuses it. */
const dropAndRefuse = (page: Page, clientY: number): Promise<void> => page.evaluate(([y, reason]) => {
  const dataTransfer = new DataTransfer();
  dataTransfer.setData("text/uri-list", "file:///outside/other.md");
  document.body.dispatchEvent(new DragEvent("drop", { dataTransfer, clientY: Number(y), bubbles: true, cancelable: true }));
  const posted = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted;
  const sent = posted.filter((message) => message.type === "previewDropFiles").at(-1)!;
  window.dispatchEvent(new MessageEvent("message", { data: {
    type: "previewBlocksResult", documentId: sent.documentId, revision: sent.revision, requestId: sent.requestId,
    dropId: sent.dropId, op: "drop", ok: false, reason,
  } }));
}, [clientY, REASON] as const);

const seen = (page: Page): Promise<Seen> => page.evaluate(() => {
  const notices = [...document.querySelectorAll(".sphinx-preview-drop-notice")];
  if (notices.length !== 1) throw new Error(`${notices.length} drop notices`);
  const notice = notices[0]!;
  const box = notice.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const covers = [...document.querySelectorAll("[data-sphinx-preview-toolbar]")].some((control) => {
    const other = control.getBoundingClientRect();
    return other.width > 0 && other.height > 0
      && other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top;
  });
  return {
    text: notice.textContent ?? "",
    inside: box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0
      && box.right <= window.innerWidth && box.bottom <= window.innerHeight,
    onTop: hit === notice,
    painted: notice.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    overToolbar: covers,
    atTop: box.top + box.height / 2 < window.innerHeight / 2,
    scroll: window.scrollY,
  };
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("the notice of a refused drop is in the window when the bar of the drop is not", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.waitForSelector(".sphinx-preview-insert-point button", { state: "attached", timeout: TIMEOUT_MS });
    await drawn(page);
    const expected = (atTop: boolean, scroll: number): Seen =>
      ({ text: "Drop refused: " + REASON, inside: true, onTop: true, painted: true, overToolbar: false, atTop, scroll });

    // The end of the list is below the window, its start far above: the drop takes the bar below.
    await scrollList(page, "bottom", 700);
    await drawn(page);
    let scroll = await page.evaluate(() => window.scrollY);
    await dropAndRefuse(page, 580);
    await drawn(page);
    assert.deepEqual(await seen(page), expected(false, scroll), "bar below the window");

    // The start of the list is above the window: the drop takes the bar above.
    await scrollList(page, "top", -100);
    await drawn(page);
    scroll = await page.evaluate(() => window.scrollY);
    await dropAndRefuse(page, 40);
    await drawn(page);
    assert.deepEqual(await seen(page), expected(true, scroll), "bar above the window");

    // The bar is at the very top of the window, where the toolbar is: the notice goes clear of it.
    await scrollList(page, "top", 12);
    await drawn(page);
    scroll = await page.evaluate(() => window.scrollY);
    await dropAndRefuse(page, 14);
    await drawn(page);
    assert.deepEqual(await seen(page), expected(true, scroll), "bar at the top of the window");

    // The bar is in the middle of the window: the notice stays beside it.
    await scrollList(page, "top", 300);
    await drawn(page);
    await dropAndRefuse(page, 300);
    await drawn(page);
    const beside = await page.evaluate(() => {
      const notice = document.querySelector(".sphinx-preview-drop-notice")!;
      return {
        position: getComputedStyle(notice).position,
        distance: Math.abs(notice.getBoundingClientRect().top - notice.parentElement!.getBoundingClientRect().top),
      };
    });
    assert.equal(beside.position, "absolute");
    assert.ok(beside.distance < 30, `the notice is ${beside.distance}px from its bar`);
  } finally {
    await browser.close();
  }
});

/** Turns edit mode on and waits for the insertion bars. */
async function edit(page: Page): Promise<void> {
  await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
  await page.waitForSelector(".sphinx-preview-insert-point button", { state: "attached", timeout: TIMEOUT_MS });
  await drawn(page);
}

/** Where the notice is: the text of the block above its bar, and whether it is inside the window. */
const noticePlace = (page: Page): Promise<{ above: string; inside: boolean; count: number }> => page.evaluate(() => {
  const notices = [...document.querySelectorAll(".sphinx-preview-drop-notice")];
  const notice = notices[0];
  const box = notice?.getBoundingClientRect();
  return {
    above: notice?.parentElement?.previousElementSibling?.textContent?.trim() ?? "",
    inside: box !== undefined && box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight,
    count: notices.length,
  };
});

/** The middle of the bar under the block that holds `text`. */
const barUnder = (page: Page, text: string): Promise<number> => page.evaluate((wanted) => {
  const bar = [...document.querySelectorAll(".sphinx-preview-insert-point")]
    .find((point) => point.previousElementSibling?.textContent?.trim() === wanted)!;
  return bar.getBoundingClientRect().top + 1;
}, text);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("among included blocks, whose bars share one line, the notice is at the bar of the drop", { timeout: 180_000 }, async (t) => {
  const part = Array.from({ length: 30 }, (_, index) => `Included paragraph ${index + 1}.`).join("\n\n") + "\n";
  const pagePath = await buildPage("# Title\n\n```{include} part.md\n```\n\nThe last paragraph.\n", undefined, undefined,
    { "part.md": part });
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await edit(page);
    const target = "Included paragraph 28.";
    await page.evaluate((wanted) => [...document.querySelectorAll("#sphinx-myst-preview-content p")]
      .find((block) => block.textContent?.trim() === wanted)!.scrollIntoView({ block: "center" }), target);
    await drawn(page);
    const lines = await page.evaluate(() => [...document.querySelectorAll(".sphinx-preview-insert-point")]
      .map((point) => point.getAttribute("data-sphinx-insert-after-line")));
    assert.ok(lines.length > new Set(lines).size, "bars of included blocks share a line");
    await dropAndRefuse(page, await barUnder(page, target));
    await drawn(page);
    assert.deepEqual(await noticePlace(page), { above: target, inside: true, count: 1 });
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("a render that builds the bar again within the 6 seconds keeps the notice", { timeout: 180_000 }, async (t) => {
  const body = (below: string): string => ["# Title", "Intro paragraph.", "The block above the bar.", below].join("\n\n") + "\n";
  const oldPath = await buildPage(body("The block under the bar."));
  const oldHtml = fs.readFileSync(oldPath, "utf8");
  // Another block under the bar: the bar is made again.
  const newPath = await buildPage(body("- A list that replaces the block under the bar."), undefined, oldPath);
  const patch = planContentPatch(oldHtml, fs.readFileSync(newPath, "utf8"))!;
  assert.ok(patch, "the new text renders as a content patch");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    await edit(page);
    await dropAndRefuse(page, await barUnder(page, "The block above the bar."));
    await drawn(page);
    await page.evaluate((contentHtml) => {
      const holder = document.querySelector(".sphinx-preview-drop-notice")!.parentElement!;
      (holder as unknown as { __old: boolean }).__old = true;
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      } }));
    }, patch.contentHtml);
    await page.waitForFunction(() => document.querySelector("#sphinx-myst-preview-content li") !== null,
      undefined, { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.deepEqual(await noticePlace(page), { above: "The block above the bar.", inside: true, count: 1 });
    assert.equal(await page.evaluate(() =>
      (document.querySelector(".sphinx-preview-drop-notice")!.parentElement as unknown as { __old?: boolean }).__old === true),
    false, "the bar was made again");
    await page.waitForSelector(".sphinx-preview-drop-notice", { state: "detached", timeout: TIMEOUT_MS });
  } finally {
    await browser.close();
  }
});
