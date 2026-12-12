/**
 * The bar of the hovered block, in Chromium on the real preview (CR 604): the page marks the one insert
 * point under the pointer (`data-sphinx-insert-hover`) and the stylesheet shows the bar by that mark,
 * where a `:hover` rule with a sibling combinator made the browser check every mapped block on each
 * content patch. Each step moves a real pointer (or the wheel, or a key) and reads the computed opacity
 * of the "+" button of every bar, which is what the user sees, then the marks. The steps run in this
 * order on the previous code too: every opacity was right there, and only the marks are new.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const paragraphs = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) =>
  `Paragraph ${from + i} holds some text that fills a line or two of the page.`);
const BODY = [
  "# Title",
  ...paragraphs(1, 2),
  "A paragraph with a **strong word** inside.",
  ...paragraphs(4, 6),
  "```js\nconst a = 1;\nconst b = 2;\n```",
  ...paragraphs(7, 9),
  "| Name | Value |\n| --- | --- |\n| a | 1 |\n| b | 2 |",
  ...paragraphs(10, 60),
  "The last paragraph.",
].join("\n\n") + "\n";

interface Snapshot { opacities: number[]; marked: number[]; }

/** The opacity of the first button of each insert point, and the indexes of the points that carry the mark. */
const snapshot = (page: Page): Promise<Snapshot> => page.evaluate(() => {
  const bars = [...document.querySelectorAll(".sphinx-preview-insert-point")];
  return {
    opacities: bars.map((bar) => Number(getComputedStyle(bar.querySelector("button")!).opacity)),
    marked: bars.flatMap((bar, index) => bar.getAttribute("data-sphinx-insert-hover") === "true" ? [index] : []),
  };
});

/** The index of the insert point that follows the block holding `text`. */
const barAfter = (page: Page, text: string): Promise<number> => page.evaluate((needle) =>
  [...document.querySelectorAll(".sphinx-preview-insert-point")]
    .findIndex((bar) => bar.previousElementSibling?.textContent?.includes(needle)), text);

/** The centre of the element that holds `text` (its smallest box), scrolled into the viewport. */
const centreOf = (page: Page, selector: string, text: string): Promise<{ x: number; y: number }> => page.evaluate(([css, needle]) => {
  const element = [...document.querySelectorAll(css!)].find((candidate) => candidate.textContent?.includes(needle!))!;
  element.scrollIntoView({ block: "center" });
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + Math.min(box.height / 2, 12) };
}, [selector, text]);

/** The centre of a button of the insert point at `index` (the "+" or a move button), scrolled into the viewport. */
const buttonOf = (page: Page, index: number, selector: string): Promise<{ x: number; y: number }> => page.evaluate(([at, css]) => {
  const button = document.querySelectorAll(".sphinx-preview-insert-point")[Number(at)]!.querySelector(css as string)!;
  button.scrollIntoView({ block: "center" });
  const box = button.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}, [index, selector]);

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-290#S1
// @tests_req SwRS-MDOKFSTUDIO-BLOCK-290#S2
// @tests_req SwRS-MDOKFSTUDIO-BLOCK-290#S3
test("the bar of the hovered block is shown by a mark the page sets, for a pointer, a wheel, a key and a patch", { timeout: 180_000 }, async (t) => {
  const oldPath = await buildPage(BODY);
  const oldHtml = fs.readFileSync(oldPath, "utf8");
  const newPath = await buildPage(BODY.replace("The last paragraph.", "The last paragraph, changed."), undefined, oldPath);
  const patch = planContentPatch(oldHtml, fs.readFileSync(newPath, "utf8"));
  assert.ok(patch, "the second text renders as a content patch");
  const browser = await launch(t);
  if (!browser) return;
  const wrongOpacity: string[] = [];
  const wrongMarks: string[] = [];
  try {
    const page = await openPage(browser, oldPath);
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.waitForSelector(".sphinx-preview-insert-point button", { state: "attached", timeout: TIMEOUT_MS });
    await drawn(page);
    const bars = (await snapshot(page)).opacities.length;
    assert.ok(bars > 50, `the document has ${bars} insert points`);

    /** What a step shows: the bar at `shown` (or none), at `opacity`, with at most one mark, on `marked` (or none). */
    const expect = async (step: string, shown: number | undefined, opacity = 1, marked: number | null = shown ?? null): Promise<void> => {
      await drawn(page);
      const seen = await snapshot(page);
      const wanted = seen.opacities.map((_, index) => index === shown ? opacity : 0);
      if (JSON.stringify(seen.opacities) !== JSON.stringify(wanted)) {
        const odd = seen.opacities.flatMap((value, index) => value === wanted[index] ? [] : [`bar ${index} is ${value}, not ${wanted[index]}`]);
        wrongOpacity.push(`${step}: ${odd.slice(0, 3).join("; ")}`);
      }
      if (JSON.stringify(seen.marked) !== JSON.stringify(marked === null ? [] : [marked])) {
        wrongMarks.push(`${step}: marked ${JSON.stringify(seen.marked)}, not ${JSON.stringify(marked === null ? [] : [marked])}`);
      }
    };

    // A real pointer over a block, over an element inside it, and over the next block.
    const three = await barAfter(page, "Paragraph 2 holds");
    let at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 2 holds");
    await page.mouse.move(at.x, at.y);
    await expect("over a block", three);
    at = await centreOf(page, "#sphinx-myst-preview-content strong", "strong word");
    await page.mouse.move(at.x, at.y);
    await expect("over an element inside a block", await barAfter(page, "strong word"));
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 5 holds");
    await page.mouse.move(at.x, at.y);
    await expect("over another block", await barAfter(page, "Paragraph 5 holds"));
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 6 holds");
    await page.mouse.move(at.x, at.y);
    await expect("over the next block", await barAfter(page, "Paragraph 6 holds"));

    // A code block carries no source-file mark (its `pre` is the mapped block itself), so no rule ever showed
    // the bar after it by hover, and none does now; a table does carry it.
    at = await centreOf(page, "#sphinx-myst-preview-content pre", "const a");
    await page.mouse.move(at.x, at.y);
    await expect("over a code block", undefined);
    at = await centreOf(page, "#sphinx-myst-preview-content td", "1");
    await page.mouse.move(at.x, at.y);
    await expect("over a table cell", await barAfter(page, "Value"));

    // The pointer on the "+" button: the button shows by its own :hover and the block mark is not kept.
    const plus = await barAfter(page, "Paragraph 9 holds");
    at = await buttonOf(page, plus, "button");
    await page.mouse.move(at.x, at.y);
    await expect("over the plus button", plus, 1, null);

    // The pointer on the block whose bar has a disabled arrow (not on the arrow): the arrow shows half, by the
    // mark alone, with no :hover on it.
    const first = (await page.evaluate(() => [...document.querySelectorAll(".sphinx-preview-insert-point")]
      .findIndex((bar) => bar.querySelector("button.sphinx-preview-move:disabled"))));
    assert.ok(first >= 0, "a bar has a disabled move button");
    const ownerBlock = await page.evaluate((index) => {
      const block = document.querySelectorAll(".sphinx-preview-insert-point")[index]!.previousElementSibling!;
      block.scrollIntoView({ block: "center" });
      const box = block.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + Math.min(box.height / 2, 12) };
    }, first);
    await page.mouse.move(ownerBlock.x, ownerBlock.y);
    await expect("over the block of a bar with a disabled arrow", first);
    const blockState = await page.evaluate((index) => {
      const button = document.querySelectorAll(".sphinx-preview-insert-point")[index]!.querySelector("button.sphinx-preview-move:disabled")!;
      return { opacity: Number(getComputedStyle(button).opacity), hovered: button.matches(":hover") };
    }, first);
    assert.equal(blockState.hovered, false, "the pointer is not on the disabled arrow");
    if (blockState.opacity !== 0.5) wrongOpacity.push(`a disabled arrow of the hovered block's bar is ${blockState.opacity}, not 0.5`);

    // A disabled arrow under the pointer itself shows half too.
    const disabled = await page.evaluate((index) => {
      const bar = document.querySelectorAll(".sphinx-preview-insert-point")[index]!;
      const button = bar.querySelector("button.sphinx-preview-move:disabled")!;
      button.scrollIntoView({ block: "center" });
      const box = button.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, plus: bar.querySelector("button")!.getBoundingClientRect() };
    }, first);
    await page.mouse.move(disabled.x, disabled.y);
    await drawn(page);
    const disabledOpacity = await page.evaluate((index) => Number(getComputedStyle(document
      .querySelectorAll(".sphinx-preview-insert-point")[index]!.querySelector("button.sphinx-preview-move:disabled")!).opacity), first);
    if (disabledOpacity !== 0.5) wrongOpacity.push(`a disabled arrow under the pointer is ${disabledOpacity}, not 0.5`);

    // The keyboard owns the actions: the hovered block shows nothing, the bar of the selection shows.
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 2 holds");
    await page.mouse.move(at.x, at.y);
    await drawn(page);
    await page.evaluate((index) => {
      document.documentElement.setAttribute("data-sphinx-preview-actions-owner", "keyboard");
      document.querySelectorAll(".sphinx-preview-insert-point")[index]!.setAttribute("data-sphinx-actions-shown", "true");
    }, await barAfter(page, "Paragraph 10 holds"));
    await expect("the keyboard owns the actions", await barAfter(page, "Paragraph 10 holds"), 1, three);
    await page.evaluate(() => {
      document.documentElement.removeAttribute("data-sphinx-preview-actions-owner");
      document.querySelectorAll("[data-sphinx-actions-shown]").forEach((bar) => bar.removeAttribute("data-sphinx-actions-shown"));
    });
    await expect("the pointer owns the actions again", three);

    // The pointer rests while the page scrolls under it by the wheel: the block that arrives under it is marked.
    await page.mouse.move(400, 300);
    await drawn(page);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(300);
    const under = await page.evaluate(() => {
      const hit = document.elementFromPoint(400, 300)!;
      const block = hit.closest("[data-sphinx-source-file]");
      const bar = block?.nextElementSibling;
      return bar?.classList.contains("sphinx-preview-insert-point")
        ? [...document.querySelectorAll(".sphinx-preview-insert-point")].indexOf(bar) : -1;
    });
    assert.ok(under >= 0, "a block with a bar is under the resting pointer after the wheel");
    await expect("the wheel with a resting pointer", under);

    // A content patch of another block, the pointer resting: the block under it is still marked after it.
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 20 holds");
    await page.mouse.move(at.x, at.y);
    await expect("before the patch", await barAfter(page, "Paragraph 20 holds"));
    await page.evaluate((contentHtml) => {
      const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
        .find((message) => message.type === "previewReady")!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      } }));
    }, patch.contentHtml);
    await page.waitForFunction(() => document.getElementById("sphinx-myst-preview-content")!
      .textContent!.includes("The last paragraph, changed."), undefined, { timeout: TIMEOUT_MS });
    await expect("after a patch of another block", await barAfter(page, "Paragraph 20 holds"));

    // The pointer goes to a place with no block (the page margin), then leaves the page.
    await page.mouse.move(2, 300);
    await expect("over the page margin", undefined);
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 20 holds");
    await page.mouse.move(at.x, at.y);
    await expect("back over a block", await barAfter(page, "Paragraph 20 holds"));
    await page.mouse.move(at.x, -20);
    await expect("out of the page", undefined);

    // Edit mode off: no bar, no mark, even with the pointer resting on a block; E brings the bar back.
    at = await centreOf(page, "#sphinx-myst-preview-content > *", "Paragraph 20 holds");
    await page.mouse.move(at.x, at.y);
    await drawn(page);
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await page.mouse.move(at.x, at.y);
    await drawn(page);
    const off = await page.evaluate(() => ({
      bars: document.querySelectorAll(".sphinx-preview-insert-point").length,
      marks: document.querySelectorAll("[data-sphinx-insert-hover]").length,
    }));
    if (off.bars !== 0 || off.marks !== 0) wrongMarks.push(`edit mode off: ${off.bars} bars and ${off.marks} marks remain`);
    await page.keyboard.press("e");
    await page.waitForSelector(".sphinx-preview-insert-point button", { state: "attached", timeout: TIMEOUT_MS });
    await expect("edit mode turned on by E, the pointer resting", await barAfter(page, "Paragraph 20 holds"));
  } finally {
    await browser.close();
  }
  assert.deepEqual(wrongOpacity, [], "the bar that is shown, at each step");
  assert.deepEqual(wrongMarks, [], "the mark of the hovered block, at each step");
});
