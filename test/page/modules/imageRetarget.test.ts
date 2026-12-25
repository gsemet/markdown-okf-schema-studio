/**
 * Changing the frames of a thread on a picture from its open popover (CR 591), in Chromium on the real
 * preview: the grips and remove controls, move and resize with their stops, removing, drawing on the
 * pictures the thread can take frames on, and the message sent, always the whole target.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { type ImageFrame, type ImageRetarget, isInside } from "../../../src/core/comments/imageTarget";
import { isPageToHostMessage } from "../../../src/core/protocol/pageToHost";
import { nativeFrame } from "../../../src/page/modules/imagePictures";
import { draggedFrame } from "../../../src/page/modules/imageRetarget";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "../chromiumPage";
import { openPreviewPage } from "../chartPage";
import { file as drawioFile, page as drawioPage, TWO_BOXES } from "../drawioScenes";
import { withPageState } from "../pageWait";
import { png } from "../pngFixture";

const svgFile = (width: number, height: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#456"/></svg>\n`;
const INLINE = '<svg viewBox="0 0 1600 900" width="640" height="360" aria-label="Flow">'
  + '<rect width="1600" height="900" fill="#675"/></svg>';

/** The built page of `source`, with big.svg and big.png (1600x900) and small.svg beside the document. */
async function pageWith(source: string): Promise<string> {
  const first = await buildPage("Text.\n");
  const folder = path.dirname(first);
  fs.writeFileSync(path.join(folder, "big.svg"), svgFile(1600, 900));
  fs.writeFileSync(path.join(folder, "big.png"), png(1600, 900));
  fs.writeFileSync(path.join(folder, "small.svg"), svgFile(200, 100));
  fs.writeFileSync(path.join(folder, "other.md"), "Other.\n");
  return buildPage(source, undefined, first);
}

type Values = [number, number, number, number];

const frameOf = ([x, y, width, height]: Values): ImageFrame => ({ x, y, width, height });

/** `block` between the marker elements of the threads `ids`, each on its own line. */
const marked = (block: string, ...ids: string[]): string => [
  ...ids.map((id) => `<!-- COMMENT:t_${id}:start -->`), block, ...[...ids].reverse().map((id) => `<!-- COMMENT:t_${id}:end -->`),
].join("\n\n");

const entry = (id: string, more: Record<string, unknown>) => ({
  id: `t_${id}`,
  source: "document",
  orphaned: false,
  anchor: { line: 3, endLine: 3, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-11T10:00:00.000Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-12-11T10:00:00.000Z", body: `Body of ${id}.` }],
  ...more,
});

const framed = (id: string, frames: Values[], more: Record<string, unknown> = {}, target: Record<string, unknown> = {}) =>
  entry(id, { target: { kind: "image", image: 1, src: "big.svg", frames: frames.map(frameOf), ...target }, ...more });

type Posted = Record<string, unknown> & { type: string; threadId?: string; target?: ImageRetarget };

const posted = (page: Page): Promise<Posted[]> =>
  page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

const retargets = async (page: Page): Promise<Posted[]> =>
  (await posted(page)).filter((message) => message.type === "previewCommentRetarget");

const lastSent = async (page: Page): Promise<ImageRetarget> => {
  const message = (await retargets(page)).at(-1);
  assert.ok(message, "nothing was sent");
  assert.ok(isPageToHostMessage(message), JSON.stringify(message));
  return message.target!;
};

async function post(page: Page, type: string, fields: Record<string, unknown>): Promise<void> {
  const ready = (await posted(page)).find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type, documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...fields,
  });
  await drawn(page);
}

const show = (page: Page, threads: unknown[]): Promise<void> => post(page, "previewComments", { threads });

/** The host's answer to the last change. */
async function answer(page: Page, ok: boolean, reason?: string): Promise<void> {
  const { threadId } = (await retargets(page)).at(-1)!;
  await post(page, "previewCommentResult", { kind: "retarget", threadId, ok, ...(reason ? { reason } : {}) });
}

/** A tab on the built page of `source`, tall enough for a picture and the popover, with `threads` shown. */
async function opened(browser: Parameters<typeof openPage>[0], source: string, threads: unknown[]): Promise<Page> {
  const page = await openPage(browser, await pageWith(source));
  await page.setViewportSize({ width: 800, height: 1100 });
  await hintOver(page);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)));
  });
  await show(page, threads);
  return page;
}

interface Rect { left: number; top: number; width: number; height: number }

const rects = (page: Page, selector: string): Promise<Rect[]> => page.evaluate((query) =>
  [...document.querySelectorAll(query)].filter((element) => element.getClientRects().length > 0).map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top, width, height };
  }), selector);

const rect = async (page: Page, selector: string): Promise<Rect> => {
  const [found] = await rects(page, selector);
  assert.ok(found, `${selector} is not shown`);
  return found;
};

const count = async (page: Page, selector: string): Promise<number> => (await rects(page, selector)).length;

const FRAMES = "[data-okf-comment-frame]";
const GRIPS = "[data-okf-frame-grip]";
const REMOVE = "[data-okf-frame-remove]";
const POPOVER = "[data-okf-comment-popover]";
const BIG = "img[alt=\"Big\"]";

const handle = (index: number, grip: string): string =>
  `[data-okf-frame-handles="${index}"] [data-okf-frame-grip="${grip}"]`;

const popover = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.querySelector("[data-okf-comment-popover]")?.textContent ?? undefined);

const centre = (box: Rect): [number, number] => [box.left + box.width / 2, box.top + box.height / 2];

/** The point of the picture at `x` and `y` native pixels of its `width` by `height`. */
async function at(page: Page, selector: string, x: number, y: number, size: [number, number] = [1600, 900]):
  Promise<[number, number]> {
  const box = await rect(page, selector);
  return [box.left + (x * box.width) / size[0], box.top + (y * box.height) / size[1]];
}

async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 4 });
  await page.mouse.up();
  await drawn(page);
}

/** Drags from the middle of `selector` by `dx` and `dy` CSS pixels. */
async function pull(page: Page, selector: string, dx: number, dy: number): Promise<void> {
  const from = centre(await rect(page, selector));
  await drag(page, from, [from[0] + dx, from[1] + dy]);
}

/** Opens the popover of the thread with Enter on the element that shows it. */
async function openThread(page: Page, id: string): Promise<void> {
  // A thread on a whole inline SVG picture has a badge: that picture cannot be marked itself.
  await page.focus(`[data-okf-comment-thread="t_${id}"], [data-okf-comment-badge="t_${id}"]`, { timeout: TIMEOUT_MS });
  await page.keyboard.press("Enter");
  await drawn(page);
  assert.match((await popover(page)) ?? "", new RegExp(`Body of ${id}`, "u"));
}

const close = (actual: number, expected: number, tolerance: number, name: string): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} is not within ${tolerance} of ${expected}`);

const closeFrame = (actual: ImageFrame, expected: Values, tolerance: number): void => {
  const [x, y, width, height] = expected;
  close(actual.x, x, tolerance, "x");
  close(actual.y, y, tolerance, "y");
  close(actual.width, width, tolerance, "width");
  close(actual.height, height, tolerance, "height");
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S3
test("a dragged frame stays inside its picture and a side keeps the shortest length", () => {
  const native = { width: 1600, height: 900 };
  const shortest = { width: 16, height: 16 };
  const start = frameOf([100, 100, 400, 300]);
  const dragged = (grip: string, x: number, y: number, from = start) => draggedFrame(from, grip, { x, y }, native, shortest);
  assert.deepEqual(dragged("", 10.004, -500), frameOf([110, 0, 400, 300]));
  assert.deepEqual(dragged("", 5000, 5000), frameOf([1200, 600, 400, 300]));
  assert.deepEqual(dragged("se", 100, 50), frameOf([100, 100, 500, 350]));
  assert.deepEqual(dragged("nw", -500, -500), frameOf([0, 0, 500, 400]));
  assert.deepEqual(dragged("e", 5000, 70), frameOf([100, 100, 1500, 300]));
  assert.deepEqual(dragged("w", 5000, 70), frameOf([484, 100, 16, 300]));
  assert.deepEqual(dragged("s", 70, -5000), frameOf([100, 100, 400, 16]));
  // A side already shorter than the shortest can only be lengthened.
  const tiny = frameOf([100, 100, 10, 10]);
  assert.deepEqual(dragged("se", -50, -50, tiny), tiny);
  assert.deepEqual(dragged("nw", 50, 50, tiny), tiny);
  assert.deepEqual(dragged("e", 20, 0, tiny), frameOf([100, 100, 30, 10]));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-067#S2
test("a frame at the edge of a picture whose size has more than two decimals stays inside it", () => {
  const native = { width: 1600.456, height: 900.456 };
  const shortest = { width: 16, height: 16 };
  const start = frameOf([100, 100, 400, 300]);
  for (const grip of ["", "e", "s", "se"]) {
    const frame = draggedFrame(start, grip, { x: 5000, y: 5000 }, native, shortest);
    assert.ok(isInside(frame, native), `"${grip}": ${JSON.stringify(frame)}`);
  }
  assert.deepEqual(draggedFrame(start, "", { x: 5000, y: 5000 }, native, shortest), frameOf([1200.45, 600.45, 400, 300]));
  // A new frame drawn to the bottom right corner.
  const area = { left: 800, top: 400, width: 800.456, height: 500.456 };
  const drawnFrame = nativeFrame({ drawn: { left: 0, top: 0, ...native }, area }, native)!;
  assert.ok(isInside(drawnFrame, native), JSON.stringify(drawnFrame));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-037#S4
test("the open thread's frames move and resize, and the whole target is sent on release", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // The third frame is wholly outside the picture: it is not drawn, and sent with its stored values.
    const page = await opened(browser, marked("![Big](big.svg)", "wide0001"),
      [framed("wide0001", [[100, 100, 400, 300], [800, 400, 400, 300], [2000, 0, 50, 50]])]);
    assert.equal(await count(page, GRIPS), 0, "no grip with the popover closed");
    assert.equal(await count(page, REMOVE), 0);
    await openThread(page, "wide0001");
    assert.equal(await count(page, GRIPS), 16, "eight grips for each drawn frame");
    assert.equal(await count(page, REMOVE), 2);
    assert.equal(await count(page, "[data-okf-frame-edited]"), 2);
    // The popover covers no part of the picture it edits.
    const picture = await rect(page, BIG);
    const box = await rect(page, POPOVER);
    assert.ok(box.top >= picture.top + picture.height || box.top + box.height <= picture.top
      || box.left >= picture.left + picture.width, JSON.stringify([picture, box]));

    const scale = picture.width / 1600;
    await drag(page, await at(page, BIG, 200, 200), await at(page, BIG, 360, 290));
    let sent = await lastSent(page);
    assert.deepEqual([sent.kind, sent.image, sent.width, sent.height], ["image", 1, 1600, 900]);
    assert.ok(sent.src!.endsWith("big.svg"), sent.src);
    closeFrame(sent.frames[0]!, [260, 190, 400, 300], 3);
    assert.deepEqual(sent.frames.slice(1), [frameOf([800, 400, 400, 300]), frameOf([2000, 0, 50, 50])]);
    // The frame stays at its new place while the host has not answered, and the popover stays.
    close((await rect(page, FRAMES)).left, picture.left + 260 * scale, 2, "left while waiting");
    assert.notEqual(await popover(page), undefined);
    // Another change waits for the answer.
    await pull(page, handle(1, "se"), 40, 20);
    assert.equal((await retargets(page)).length, 1);
    await answer(page, true);

    await pull(page, handle(1, "se"), 40, 20);
    sent = await lastSent(page);
    closeFrame(sent.frames[1]!, [800, 400, 400 + 40 / scale, 300 + 20 / scale], 3);
    await answer(page, true);
    await pull(page, handle(1, "w"), -30, 60);
    sent = await lastSent(page);
    closeFrame(sent.frames[1]!, [800 - 30 / scale, 400, 400 + 70 / scale, 300 + 20 / scale], 3);
    await answer(page, true);

    // Both stops: the picture's bounds, and 8 CSS pixels.
    await pull(page, handle(1, "se"), 900, 900);
    sent = await lastSent(page);
    close(sent.frames[1]!.x + sent.frames[1]!.width, 1600, 0.01, "right edge");
    close(sent.frames[1]!.y + sent.frames[1]!.height, 900, 0.01, "bottom edge");
    await answer(page, true);
    await pull(page, handle(1, "se"), -900, -900);
    sent = await lastSent(page);
    close(sent.frames[1]!.width * scale, 8, 0.2, "shortest width");
    close(sent.frames[1]!.height * scale, 8, 0.2, "shortest height");
    await answer(page, true);

    const before = (await retargets(page)).length;
    // Released where it started, and a press without a movement: nothing is sent.
    const from = await at(page, BIG, 300, 250);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 40, from[1] + 20, { steps: 3 });
    await page.mouse.move(...from, { steps: 3 });
    await page.mouse.up();
    await page.mouse.click(...from);
    await drawn(page);
    // Escape during a drag puts the frame back, sends nothing and keeps the popover.
    const where = await rect(page, FRAMES);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 60, from[1] + 30, { steps: 3 });
    await drawn(page);
    close((await rect(page, FRAMES)).left, where.left + 60, 2, "the frame follows the pointer");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await drawn(page);
    close((await rect(page, FRAMES)).left, where.left, 1, "left after Escape");
    assert.equal((await retargets(page)).length, before);
    assert.notEqual(await popover(page), undefined);

    // A refusal puts the frame back and shows why.
    await pull(page, FRAMES, 50, 0);
    await answer(page, false, "The document changed meanwhile. Try again.");
    close((await rect(page, FRAMES)).left, where.left, 1, "left after the refusal");
    assert.match((await popover(page)) ?? "", /The document changed meanwhile\. Try again\./u);

    // Enter still closes the popover, and the grips go with it.
    await page.keyboard.press("Escape");
    assert.equal(await popover(page), undefined);
    assert.equal(await count(page, GRIPS), 0);
    assert.equal(await count(page, "[data-okf-frame-edited]"), 0);
    // The reason of the refused change is not kept for the next opening.
    await openThread(page, "wide0001");
    assert.doesNotMatch((await popover(page)) ?? "", /The document changed meanwhile/u);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S5
test("a preview that does not offer Reply has no grip and no remove control", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const built = await pageWith(marked("![Big](big.svg)", "wide0001"));
    const html = fs.readFileSync(built, "utf8");
    assert.ok(html.includes('"commentsEnabled":true'));
    fs.writeFileSync(built, html.replace('"commentsEnabled":true', '"commentsEnabled":false'));
    const page = await openPage(browser, built);
    await page.setViewportSize({ width: 800, height: 1100 });
    await hintOver(page);
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)));
    });
    await show(page, [framed("wide0001", [[100, 100, 400, 300], [800, 400, 400, 300]])]);
    await openThread(page, "wide0001");
    assert.equal(await page.locator("[data-okf-comment-reply-input]").count(), 0);
    assert.equal(await count(page, FRAMES), 2);
    assert.equal(await count(page, GRIPS), 0);
    assert.equal(await count(page, REMOVE), 0);
    await drag(page, await at(page, BIG, 300, 250), await at(page, BIG, 500, 350));
    assert.equal((await retargets(page)).length, 0);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-073#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-073#S2
test("a small frame can be moved and removed, a linked picture is not followed, the last frame stays", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    // 11 native pixels are about 5 CSS pixels here.
    const page = await opened(browser, marked("[![Big](big.svg)](other.md)", "tiny0001"),
      [framed("tiny0001", [[800, 450, 11, 11], [100, 100, 400, 300]])]);
    await openThread(page, "tiny0001");
    const before = (await posted(page)).length;
    const scale = (await rect(page, BIG)).width / 1600;
    const small = (await rects(page, FRAMES))[0]!;
    await drag(page, centre(small), [centre(small)[0] + 30, centre(small)[1] + 15]);
    let sent = await lastSent(page);
    closeFrame(sent.frames[0]!, [800 + 30 / scale, 450 + 15 / scale, 11, 11], 3);
    await answer(page, true);
    // Shrinking it moves nothing, growing it is sent.
    const sentSoFar = (await retargets(page)).length;
    await pull(page, handle(0, "se"), -20, -20);
    assert.equal((await retargets(page)).length, sentSoFar);
    await pull(page, handle(0, "se"), 40, 40);
    sent = await lastSent(page);
    close(sent.frames[0]!.width, 11 + 40 / scale, 3, "grown width");
    await answer(page, true);
    // The grips and the frames of a linked picture follow no link.
    assert.deepEqual((await posted(page)).slice(before).map((message) => message.type)
      .filter((type) => type !== "previewCommentRetarget" && /open|link|reveal/iu.test(type)), []);

    await page.click(`[data-okf-frame-handles="0"] ${REMOVE}`, { timeout: TIMEOUT_MS });
    await drawn(page);
    sent = await lastSent(page);
    assert.deepEqual(sent.frames, [frameOf([100, 100, 400, 300])]);
    assert.equal(await count(page, FRAMES), 1);
    await answer(page, true);
    assert.equal(await count(page, REMOVE), 0, "the last frame has no remove control");
    assert.notEqual(await popover(page), undefined);

    // A frame the picture does not hold counts: the one drawn can be removed.
    await show(page, [framed("tiny0001", [[100, 100, 400, 300], [2000, 0, 50, 50]])]);
    assert.equal(await count(page, REMOVE), 1);
    await page.click(REMOVE, { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.deepEqual((await lastSent(page)).frames, [frameOf([2000, 0, 50, 50])]);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S7
test("a drag on the open thread's picture adds a frame and keeps the popover and the draft", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await opened(browser, marked("![Big](big.svg)", "wide0001"), [framed("wide0001", [[100, 100, 400, 300]])]);
    await openThread(page, "wide0001");
    await page.fill("[data-okf-comment-reply-input]", "A draft.", { timeout: TIMEOUT_MS });
    await page.mouse.click(...await at(page, BIG, 1000, 700));
    await drawn(page);
    assert.notEqual(await popover(page), undefined);
    // Under 8 by 8 CSS pixels: dropped.
    const from = await at(page, BIG, 1000, 700);
    await drag(page, from, [from[0] + 5, from[1] + 40]);
    assert.equal((await retargets(page)).length, 0);
    await drag(page, await at(page, BIG, 800, 400), await at(page, BIG, 1200, 700));
    const sent = await lastSent(page);
    assert.equal(sent.frames.length, 2);
    assert.deepEqual(sent.frames[0], frameOf([100, 100, 400, 300]));
    closeFrame(sent.frames[1]!, [800, 400, 400, 300], 3);
    assert.equal(await count(page, "[data-okf-comment-draft]"), 0);
    assert.equal(await page.locator("[data-okf-comment-quote]").count(), 0, "no new comment");
    await answer(page, true);
    assert.equal(await page.inputValue("[data-okf-comment-reply-input]"), "A draft.");
    assert.equal(await count(page, FRAMES), 2);

    // The draft is kept across a move and a remove, the threads posted again included.
    await show(page, [framed("wide0001", [[100, 100, 400, 300], [800, 400, 400, 300]])]);
    const draft = (): Promise<string> => page.inputValue("[data-okf-comment-reply-input]", { timeout: TIMEOUT_MS });
    await pull(page, handle(0, "se"), 30, 20);
    assert.equal((await retargets(page)).length, 2);
    assert.equal(await draft(), "A draft.", "while a move waits");
    await answer(page, true);
    await pull(page, FRAMES, 20, 0);
    assert.equal(await draft(), "A draft.", "across a move");
    const moved = (await lastSent(page)).frames;
    await answer(page, true);
    await show(page, [framed("wide0001", moved.map(({ x, y, width, height }): Values => [x, y, width, height]))]);
    assert.equal(await draft(), "A draft.", "after the threads of a move are posted");
    await page.click(`[data-okf-frame-handles="1"] ${REMOVE}`, { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal((await lastSent(page)).frames.length, 1);
    assert.equal(await draft(), "A draft.", "across a remove");
    await answer(page, true);
    await show(page, [framed("wide0001", [[100, 100, 400, 300]])]);
    assert.equal(await draft(), "A draft.", "after the threads of a remove are posted");

    // At twenty frames a press on the picture outside them is a press outside the popover.
    const twenty = Array.from({ length: 20 }, (_none, index): Values => [index * 40, 0, 30, 30]);
    await show(page, [framed("wide0001", twenty)]);
    const sentSoFar = (await retargets(page)).length;
    await drag(page, await at(page, BIG, 800, 400), await at(page, BIG, 1200, 700));
    assert.equal((await retargets(page)).length, sentSoFar);
    assert.match((await popover(page)) ?? "", /Discard this reply\?/u);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-073#S3
test("the remove control is out of reach of the keyboard", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await opened(browser, marked("![Big](big.svg)", "wide0001"),
      [framed("wide0001", [[100, 100, 400, 300], [800, 400, 400, 300]])]);
    await openThread(page, "wide0001");
    await page.focus("[data-okf-comment-reply-input]", { timeout: TIMEOUT_MS });
    const onRemove = (): Promise<boolean> =>
      page.evaluate((query) => document.activeElement?.matches(query) === true, REMOVE);
    for (const key of ["Shift+Tab", "Tab"]) {
      for (let step = 0; step < 12; step += 1) {
        await page.keyboard.press(key);
        assert.equal(await onRemove(), false, `${key} reaches a remove control`);
      }
    }
    // A click of the keyboard, however it got there, removes nothing.
    for (const key of ["Enter", "Space"]) {
      await page.focus(REMOVE, { timeout: TIMEOUT_MS });
      await page.keyboard.press(key);
      await drawn(page);
    }
    assert.equal((await retargets(page)).length, 0);
    assert.equal(await count(page, FRAMES), 2);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-037#S4
test("the popover beside a picture low in the window stays inside the window", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const filler = "Filler.\n\n".repeat(30);
    const source = `${filler}${marked("```{image} big.svg\n:alt: Big\n:width: 300px\n```", "wide0001")}\n\n${filler}`;
    const page = await opened(browser, source, [framed("wide0001", [[100, 100, 400, 300]])]);
    await page.setViewportSize({ width: 1300, height: 600 });
    await openThread(page, "wide0001");
    const putPictureAt = async (top: number): Promise<void> => {
      await page.evaluate(([query, wanted]) => {
        window.scrollBy(0, document.querySelector(query as string)!.getBoundingClientRect().top - (wanted as number));
      }, [BIG, top] as const);
      await drawn(page);
    };
    await putPictureAt(450);
    close((await rect(page, BIG)).top, 450, 2, "the picture is low");
    const picture = await rect(page, BIG);
    const box = await rect(page, POPOVER);
    assert.ok(box.left >= picture.left + picture.width, `beside the picture: ${JSON.stringify([picture, box])}`);
    assert.ok(box.top >= 8 && box.top + box.height <= 592.5, `inside the window: ${JSON.stringify(box)}`);
    const reply = await rect(page, "[data-okf-comment-reply-input]");
    assert.ok(reply.top >= 0 && reply.top + reply.height <= 600, `the reply box: ${JSON.stringify(reply)}`);
    // Out of view with the picture, as another popover.
    await putPictureAt(900);
    assert.ok((await rect(page, POPOVER)).top >= 600, "it leaves with its picture");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S5
test("a click without a movement on a picture that takes frames does nothing", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const block of ["![Big](big.svg)", "[![Big](big.svg)](other.md)"]) {
      const linked = block.startsWith("[");
      const page = await opened(browser, marked(block, "wide0001"), [framed("wide0001", [[100, 100, 400, 300]])]);
      await page.evaluate(() => (document.querySelector("[data-sphinx-preview-edit-toggle]") as HTMLButtonElement).click());
      await drawn(page);
      await openThread(page, "wide0001");
      const before = (await posted(page)).length;
      const empty = await at(page, BIG, 1000, 700);
      await page.mouse.click(...empty);
      await page.mouse.dblclick(...empty);
      await drawn(page);
      assert.equal(await page.locator("[data-sphinx-preview-block-editor]").count(), 0, `${block}: no editor`);
      assert.deepEqual((await posted(page)).slice(before).map((message) => message.type)
        .filter((type) => /edit|open|link|reveal|retarget/iu.test(type)), [], block);
      assert.notEqual(await popover(page), undefined, block);
      // In reading mode a linked picture is still followed.
      await page.evaluate(() => (document.querySelector("[data-sphinx-preview-edit-toggle]") as HTMLButtonElement).click());
      await drawn(page);
      if (await popover(page) === undefined) await openThread(page, "wide0001");
      const reading = (await posted(page)).length;
      await page.mouse.click(...await at(page, BIG, 1000, 700));
      await drawn(page);
      const followed = (await posted(page)).slice(reading).map((message) => message.type)
        .filter((type) => /edit|open|link|reveal|retarget/iu.test(type));
      assert.equal(followed.length > 0, linked, `${block}: ${followed.join()}`);
      await page.close();
    }
    // The highlight of a thread on a whole linked picture is not followed.
    const page = await opened(browser, marked("[![Big](big.svg)](other.md)", "wide0001"),
      [entry("wide0001", { wrapsOnePicture: true })]);
    await openThread(page, "wide0001");
    const whole = (await posted(page)).length;
    await page.mouse.click(...await at(page, BIG, 1000, 700));
    await drawn(page);
    assert.deepEqual((await posted(page)).slice(whole).map((message) => message.type)
      .filter((type) => /edit|open|link|reveal|retarget/iu.test(type)), []);
    assert.notEqual(await popover(page), undefined);
  } finally {
    await browser.close();
  }
});

const WHOLE = [
  ["a picture alone", "![Big](big.svg)", BIG, "big.svg"],
  ["a figure", "```{figure} big.svg\n:alt: Big\n```", BIG, "big.svg"],
  ["an image directive with a width", "```{image} big.svg\n:alt: Big\n:width: 400px\n```", BIG, "big.svg"],
  ["an inline SVG picture", INLINE, "figure.myst-svg-figure > svg", undefined],
] as const;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S4
test("a thread on a whole picture takes frames when its markers wrap that picture alone", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const [name, block, selector, source] of WHOLE) {
      const page = await opened(browser, marked(block, "solo0001"), [entry("solo0001", { wrapsOnePicture: true })]);
      await openThread(page, "solo0001");
      await drag(page, await at(page, selector, 160, 90), await at(page, selector, 800, 450));
      const sent = await lastSent(page);
      assert.equal(sent.image, 1, name);
      assert.equal(sent.picture, source === undefined ? "svg" : undefined, name);
      if (source !== undefined) assert.ok(sent.src!.endsWith(source), `${name}: ${sent.src}`);
      closeFrame(sent.frames[0]!, [160, 90, 640, 360], 4);
      assert.equal(await count(page, FRAMES), 1, `${name}: the frame shows`);
      await page.close();
    }
    // Text beside the picture: the thread is on the whole paragraph, and the press is outside.
    const page = await opened(browser, marked("Words ![Big](big.svg)", "text0001"), [entry("text0001", {})]);
    await openThread(page, "text0001");
    await drag(page, await at(page, BIG, 1000, 600), await at(page, BIG, 1400, 800));
    assert.equal((await retargets(page)).length, 0);
    assert.equal(await popover(page), undefined);
    assert.equal(await page.locator("[data-okf-comment-quote]").count(), 0);
    await openThread(page, "text0001");
    await page.mouse.click(...await at(page, BIG, 1000, 600));
    await drawn(page);
    assert.equal(await popover(page), undefined, "a click without a movement closes it too");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-038#S6
test("a target not found is replaced from any picture between its markers; elsewhere is outside", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const source = `${marked("![Big](big.svg) ![Small](small.svg) ![Broken](missing.png)", "gone0001", "more0001")}\n\n`
      + `${"Filler.\n\n".repeat(24)}![Outside](big.png)\n`;
    const gone = framed("gone0001", [[10, 10, 100, 100]], { targetNotFound: true }, { src: "gone.svg" });
    const other = framed("more0001", [[20, 10, 100, 60]], {}, { image: 2, src: "small.svg" });
    const page = await opened(browser, source, [gone, other]);
    await page.setViewportSize({ width: 800, height: 2600 });
    await drawn(page);
    const outline = "[data-okf-comment-outline][data-okf-comment-thread=\"t_gone0001\"]";
    assert.equal(await count(page, outline), 1, "only the picture of the target's rank is outlined");

    const outside: Array<[string, () => Promise<[number, number]>]> = [
      ["a picture outside the markers", () => at(page, "img[alt=\"Outside\"]", 800, 450)],
      ["the frame of another thread", async () => centre(await rect(page, `${FRAMES}[data-okf-comment-thread="t_more0001"]`))],
      ["a broken picture", async () => centre(await rect(page, "img[alt=\"Broken\"]"))],
    ];
    for (const [name, point] of outside) {
      await openThread(page, "gone0001");
      assert.equal(await count(page, GRIPS), 0, "an outline has no grip");
      const from = await point();
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest("[data-okf-comment-popover]")
        ?? null, from), null, `${name}: the popover is not over it`);
      await drag(page, from, [from[0] + 20, from[1] + 20]);
      assert.equal((await retargets(page)).length, 0, name);
      assert.doesNotMatch((await popover(page)) ?? "", /Body of gone0001/u, name);
      assert.equal(await page.locator("[data-okf-comment-quote]").count(), 0, name);
      if (await popover(page) !== undefined) await page.keyboard.press("Escape");
    }

    await openThread(page, "gone0001");
    // Beside the other thread's frame, which stands on the left of this picture.
    await drag(page, await at(page, "img[alt=\"Small\"]", 130, 20, [200, 100]),
      await at(page, "img[alt=\"Small\"]", 190, 90, [200, 100]));
    const sent = await lastSent(page);
    assert.equal(sent.image, 2);
    assert.ok(sent.src!.endsWith("small.svg"), sent.src);
    assert.deepEqual([sent.width, sent.height, sent.frames.length], [200, 100, 1]);
    closeFrame(sent.frames[0]!, [130, 20, 60, 70], 2);
    assert.equal(await count(page, outline), 0, "the frame shows at once");
    await answer(page, true);
    await show(page, [framed("gone0001", [[130, 20, 60, 70]], {}, { image: 2, src: "small.svg" }), other]);
    assert.doesNotMatch((await popover(page)) ?? "", /Target not found/u);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-074#S4
test("another picture of a found target's markers, an included one and a diagram file are outside", async (t) => {
  // A narrow picture in a wide window: the popover goes beside it, clear of the pictures below.
  const source = marked("```{image} big.svg\n:alt: Big\n:width: 300px\n```\n\n![Small](small.svg)\n\n```{include} part.md\n```\n\n![Plan](plan.drawio)", "wide0001");
  const preview = await openPreviewPage(source, {
    "plan.drawio": drawioFile(drawioPage("Page", TWO_BOXES)), "big.svg": svgFile(1600, 900),
    "small.svg": svgFile(200, 100), "part.md": "![Included](small.svg)\n",
  }, "light", "cream", "drawio", { pageRuntime: true, comments: true, viewport: { width: 1300, height: 2600 } });
  if (!preview) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = preview;
    const drawing = ".myst-drawio-diagram[data-render-state=\"rendered\"] > img";
    await withPageState(page, page.waitForSelector(drawing, { timeout: 60_000 }));
    await hintOver(page);
    await show(page, [framed("wide0001", [[100, 100, 400, 300]])]);
    for (const selector of ["img[alt=\"Small\"]", "img[alt=\"Included\"]", drawing]) {
      await openThread(page, "wide0001");
      assert.equal(await count(page, GRIPS), 8, "only the target's picture has grips");
      const from = centre(await rect(page, selector));
      await drag(page, from, [from[0] + 30, from[1] + 30]);
      assert.equal((await retargets(page)).length, 0, selector);
      assert.equal(await popover(page), undefined, selector);
      assert.equal(await page.locator("[data-okf-comment-quote]").count(), 0, selector);
    }
  } finally {
    await preview.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S2
test("no grip with comments hidden or in an open block editor; edit mode has them", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await opened(browser, marked("![Big](big.svg)", "wide0001"), [framed("wide0001", [[100, 100, 400, 300]])]);
    const toggle = (selector: string): Promise<void> => page.evaluate((query) => {
      (document.querySelector(query) as HTMLButtonElement).click();
    }, selector);
    await toggle("[data-sphinx-preview-edit-toggle]");
    await drawn(page);
    await openThread(page, "wide0001");
    assert.equal(await count(page, GRIPS), 8, "edit mode has the grips");
    await pull(page, FRAMES, 30, 0);
    assert.equal((await retargets(page)).length, 1);
    assert.equal((await posted(page)).filter((message) => message.type === "previewEditOpen").length, 0);
    await answer(page, true);

    await toggle("[data-sphinx-preview-comments-toggle]");
    await drawn(page);
    assert.equal(await count(page, GRIPS), 0, "comments hidden");
    await toggle("[data-sphinx-preview-comments-toggle]");
    await drawn(page);

    await page.keyboard.press("Escape");
    await page.mouse.click(...await at(page, BIG, 1500, 850));
    await drawn(page);
    assert.equal(await page.locator("[data-sphinx-preview-block-editor]").count(), 1);
    assert.equal(await count(page, GRIPS), 0, "the picture of an open editor");
  } finally {
    await browser.close();
  }
});

const MOVED = [
  ["a PNG", "![Big](big.png)", BIG, { src: "big.png" }],
  ["an SVG file with a width", "```{image} big.svg\n:alt: Big\n:width: 300px\n```", BIG, { src: "big.svg" }],
  ["an inline SVG picture", INLINE, "figure.myst-svg-figure > svg", { src: undefined, picture: "svg" }],
] as const;

/** Steps the zoom buttons to `percent`. */
async function zoom(page: Page, percent: number): Promise<void> {
  const level = (): Promise<number> => page.evaluate(() =>
    Number(document.documentElement.getAttribute("data-sphinx-preview-zoom") || 100));
  for (let step = 0; step < 40 && await level() !== percent; step += 1) {
    const button = await level() < percent ? "[data-sphinx-preview-zoom-in]" : "[data-sphinx-preview-zoom-out]";
    await page.evaluate((query) => (document.querySelector(query) as HTMLButtonElement).click(), button);
  }
  assert.equal(await level(), percent);
  await drawn(page);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-072#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-067#S2
test("the same move sends the same native frame at every zoom and width", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const [name, block, selector, address] of MOVED) {
      const stored = framed("move0001", [[320, 180, 480, 270]], {}, address);
      const page = await opened(browser, marked(block, "move0001"), [stored]);
      assert.equal(await count(page, "img[data-okf-width]"), name.includes("width") ? 1 : 0, `${name}: the width applies`);
      for (const percent of [70, 200]) {
        await zoom(page, percent);
        await show(page, [stored]);
        await openThread(page, "move0001");
        await page.locator(selector).evaluate((element) => element.scrollIntoView({ block: "center" }));
        await drawn(page);
        const sentSoFar = (await retargets(page)).length;
        // A tenth of the picture to the right and down.
        const from = await at(page, selector, 400, 250);
        const to = await at(page, selector, 560, 340);
        await drag(page, from, to);
        assert.equal((await retargets(page)).length, sentSoFar + 1, `${name} at ${percent} %`);
        const tolerance = 1.5 * 1600 / (await rect(page, selector)).width;
        closeFrame((await lastSent(page)).frames[0]!, [480, 270, 480, 270], tolerance);
        await answer(page, true);
        await page.keyboard.press("Escape");
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
