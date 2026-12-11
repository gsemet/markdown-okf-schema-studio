/**
 * The frames of threads over their picture (CR 590), in Chromium on the real preview: the popovers they
 * open, what a picture too small or not found shows, hidden comments, and the drags that draw nothing.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Locator, Page } from "playwright-core";

import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { openPreviewPage } from "./chartPage";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { file as drawioFile, page as drawioPage, TWO_BOXES } from "./drawioScenes";

const svgFile = (width: number, height: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#456"/></svg>\n`;

/** The built page of `source`, with big.svg (1600x900) and small.svg (200x100) beside the document. */
async function pageWith(source: string): Promise<string> {
  const first = await buildPage("Text.\n");
  fs.writeFileSync(path.join(path.dirname(first), "big.svg"), svgFile(1600, 900));
  fs.writeFileSync(path.join(path.dirname(first), "small.svg"), svgFile(200, 100));
  return buildPage(source, undefined, first);
}

type Frame = [number, number, number, number];

/** `block` between the marker elements of the threads `ids`, each on its own line. */
const marked = (ids: string[], block: string): string => [
  ...ids.map((id) => `<!-- COMMENT:t_${id}:start -->`), block, ...[...ids].reverse().map((id) => `<!-- COMMENT:t_${id}:end -->`),
].join("\n\n");

const thread = (id: string, line: number, frames: Frame[], more: Record<string, unknown> = {}) => ({
  id: `t_${id}`,
  source: "document",
  orphaned: false,
  anchor: { line, endLine: line, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-10T10:00:00.000Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-12-10T10:00:00.000Z", body: `Body of ${id}.` }],
  target: {
    kind: "image",
    image: 1,
    src: "big.svg",
    frames: frames.map(([x, y, width, height]) => ({ x, y, width, height })),
  },
  ...more,
});

type Posted = Record<string, unknown> & { type: string };

const posted = (page: Page): Promise<Posted[]> =>
  page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

async function show(page: Page, threads: unknown[]): Promise<void> {
  const ready = (await posted(page)).find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, threads,
  });
  await page.waitForSelector(FRAMES, { timeout: TIMEOUT_MS });
  await drawn(page);
}

interface Box { id: string; left: number; top: number; width: number; height: number; style: string }

const boxes = (page: Page, selector: string): Promise<Box[]> => page.evaluate((query) =>
  [...document.querySelectorAll(query)].filter((element) => element.getClientRects().length > 0).map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { id: element.getAttribute("data-okf-comment-thread") ?? "", left, top, width, height, style: getComputedStyle(element).borderTopStyle };
  }), selector);

const FRAMES = "[data-okf-comment-frame]";
const OUTLINES = "[data-okf-comment-outline]";

const rectOf = (page: Page, selector: string): Promise<Box> => boxes(page, selector).then((found) => found[0]!);

const popover = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.querySelector("[data-okf-comment-popover]")?.textContent ?? undefined);

const quote = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.querySelector("[data-okf-comment-quote]")?.textContent ?? undefined);

/** Presses at one point of the picture and releases at another, in fractions of its box. */
async function drag(page: Page, alt: string, from: [number, number], to: [number, number]): Promise<void> {
  await hintOver(page);
  const picture = page.locator(`img[alt="${alt}"]`);
  // A picture that is still loading has no size to draw on yet.
  await picture.evaluate((element) => (element as unknown as { decode?: () => Promise<void> }).decode?.().catch(() => undefined));
  await picture.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await drawn(page);
  const rect = (await picture.boundingBox())!;
  await page.mouse.move(rect.x + rect.width * from[0], rect.y + rect.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * to[0], rect.y + rect.height * to[1], { steps: 4 });
  await page.mouse.up();
  await drawn(page);
}

test("saved frames: overlap, keyboard, resolved, cut, outline and not found", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-250#S3
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-251#S3
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S1
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S2
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith(`${marked(["wide0001", "small001"], "![Big](big.svg)")}\n\n`
      + `${marked(["cut00001", "gone0001"], "![Other](big.svg)")}\n`));
    await hintOver(page);
    await show(page, [
      thread("wide0001", 5, [[100, 100, 1000, 600]]),
      thread("small001", 5, [[300, 300, 300, 200]], { resolved: true }),
      thread("cut00001", 15, [[1400, 100, 600, 300], [2000, 100, 100, 100]]),
      thread("gone0001", 15, [[10, 10, 100, 100]], { targetNotFound: true }),
    ]);
    const picture = (await page.locator("img[alt=\"Big\"]").boundingBox())!;
    const frames = await boxes(page, FRAMES);
    const small = frames.find((box) => box.id === "t_small001")!;
    assert.equal(small.style, "dotted", "a resolved thread's frame is dotted");
    assert.equal(frames.find((box) => box.id === "t_wide0001")!.style, "solid");

    // Where both frames overlap, the smaller thread opens.
    await page.mouse.click(small.left + small.width / 2, small.top + small.height / 2);
    await drawn(page);
    assert.match((await popover(page)) ?? "", /Body of small001/u);
    await page.keyboard.press("Escape");
    assert.equal(await popover(page), undefined);
    // Inside the wide frame only.
    await page.mouse.click(picture.x + picture.width * 0.65, picture.y + picture.height * 0.7);
    await drawn(page);
    assert.match((await popover(page)) ?? "", /Body of wide0001/u);
    await page.keyboard.press("Escape");

    // A frame takes focus and opens its popover with Enter.
    await page.focus(`${FRAMES}[data-okf-comment-thread="t_wide0001"]`, { timeout: TIMEOUT_MS });
    await page.keyboard.press("Enter");
    await drawn(page);
    assert.match((await popover(page)) ?? "", /Body of wide0001/u);
    await page.keyboard.press("Escape");

    // Partly outside the picture: cut to it. Wholly outside: not drawn, and the picture is outlined.
    const other = (await page.locator("img[alt=\"Other\"]").boundingBox())!;
    const cut = (await boxes(page, FRAMES)).filter((box) => box.id === "t_cut00001");
    assert.equal(cut.length, 1);
    assert.ok(Math.abs(cut[0]!.left + cut[0]!.width - (other.x + other.width)) <= 1, JSON.stringify([cut, other]));
    const outlined = (await boxes(page, OUTLINES)).map((box) => box.id).sort();
    assert.deepEqual(outlined, ["t_cut00001", "t_gone0001"]);

    // Not found: the line in the popover, and no Orphaned entry.
    assert.equal(await page.locator("[data-okf-orphans]").count(), 0);
    await page.focus(`${OUTLINES}[data-okf-comment-thread="t_gone0001"]`, { timeout: TIMEOUT_MS });
    await page.keyboard.press("Enter");
    await drawn(page);
    assert.match((await popover(page)) ?? "", /Target not found: the framed image is no longer here\./u);
  } finally {
    await browser.close();
  }
});

test("a drag on a saved frame draws a new one, not on another picture, with comments hidden or for the open thread", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-249#S7
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S2
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith(`${marked(["wide0001"], "![Big](big.svg)")}\n\n![Small](small.svg)\n`));
    await hintOver(page);
    await show(page, [thread("wide0001", 3, [[100, 100, 1000, 600]])]);

    // With the popover open, a drag outside the saved frames draws a frame for the open thread, not
    // for a new comment (CR 591): the popover stays and the whole target is sent.
    const frame = await rectOf(page, FRAMES);
    await page.mouse.click(frame.left + frame.width / 2, frame.top + frame.height / 2);
    await drawn(page);
    assert.notEqual(await popover(page), undefined);
    await drag(page, "Big", [0.75, 0.8], [0.9, 0.95]);
    assert.equal(await quote(page), undefined);
    assert.notEqual(await popover(page), undefined);
    assert.equal((await boxes(page, FRAMES)).length, 2);
    assert.equal((await posted(page)).filter((message) => message.type === "previewCommentRetarget").length, 1);
    await page.keyboard.press("Escape");

    // With no popover, a drag that starts on a saved frame draws a new frame.
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), "1 frame on Big");
    assert.equal(await popover(page), undefined);
    // Another picture takes no frame while the box is open: its press is outside the box, which asks
    // about a typed draft and keeps its frame.
    await page.fill("[data-okf-comment-compose-input]", "A draft.", { timeout: TIMEOUT_MS });
    await drag(page, "Small", [0.1, 0.1], [0.9, 0.9]);
    assert.equal(await quote(page), "1 frame on Big");
    assert.equal((await boxes(page, "[data-okf-comment-draft]")).length <= 1, true);
    await page.keyboard.press("Escape");
    await page.fill("[data-okf-comment-compose-input]", "", { timeout: TIMEOUT_MS });
    // A blank box closes at that press, and still no frame is drawn.
    await drag(page, "Small", [0.1, 0.1], [0.9, 0.9]);
    assert.equal(await quote(page), undefined);
    assert.equal((await boxes(page, "[data-okf-comment-draft]")).length, 0);

    // Comments hidden: no frame shows and a drag draws nothing.
    // The toolbar of the test page is not laid out: press its Comments button from the page.
    await page.evaluate(() => (document.querySelector("[data-sphinx-preview-comments-toggle]") as HTMLButtonElement).click());
    await drawn(page);
    assert.equal((await boxes(page, FRAMES)).length, 0);
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), undefined);
  } finally {
    await browser.close();
  }
});

test("in edit mode a drag draws frames and a click still opens the block editor", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-249#S8
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith("![Big](big.svg)\n"));
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), "1 frame on Big");
    assert.equal((await posted(page)).filter((message) => message.type === "previewEditOpen").length, 0);
    await page.keyboard.press("Escape");
    assert.equal(await quote(page), undefined);
    await page.click("img[alt=\"Big\"]", { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal((await posted(page)).filter((message) => message.type === "previewEditOpen").length, 1);
  } finally {
    await browser.close();
  }
});

/** The content "Export to HTML" sends, without the marker elements and the source line attributes. */
async function exported(page: Page): Promise<string> {
  await page.evaluate(() => (document.querySelector("[data-sphinx-preview-export]") as HTMLButtonElement).click());
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((message) => message.type === "previewExportHtml"), undefined, { timeout: TIMEOUT_MS });
  const sent = (await posted(page)).find((message) => message.type === "previewExportHtml")!;
  return (sent.snapshot as { contentHtml: string }).contentHtml
    .replace(/<(div|span) hidden="" data-okf-comment-(?:start|end)="t_[a-z0-9]+"><\/\1>/gu, "")
    // The mark of the first block after hidden markers, as for every review thread.
    .replace(/ data-(?:[a-z-]*line="\d+"|okf-first-block="")/gu, "")
    .replace(/>\s+</gu, "><");
}

test("Export to HTML gives the same content with and without a thread with frames", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-249#S5
  const browser = await launch(t);
  if (!browser) return;
  try {
    const source = await pageWith("![Big](big.svg)\n");
    const plain = await exported(await openPage(browser, source));
    const threaded = await openPage(browser, await buildPage(`${marked(["wide0001"], "![Big](big.svg)")}\n`, undefined, source));
    await show(threaded, [thread("wide0001", 3, [[100, 100, 1000, 600]])]);
    assert.equal(await exported(threaded), plain);
  } finally {
    await browser.close();
  }
});

/** Drags across a picture the reviewer sees, and checks that no frame shows and no box opens. */
async function dragsNothing(page: Page, picture: Locator, name: string): Promise<void> {
  await hintOver(page);
  assert.equal(await picture.count(), 1, `${name}: the picture is missing`);
  // A broken picture has nothing to decode.
  await picture.evaluate((element) => (element as unknown as { decode: () => Promise<void> }).decode().catch(() => undefined));
  await picture.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await drawn(page);
  const box = await picture.boundingBox();
  assert.ok(box && box.width > 10 && box.height > 10, `${name}: nothing to drag on: ${JSON.stringify(box)}`);
  const from = { x: box.x + box.width * 0.1, y: box.y + box.height * 0.1 };
  assert.equal(await picture.evaluate((element, at) => document.elementFromPoint(at.x, at.y) === element, from), true,
    `${name}: the press does not land on the picture`);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.9, { steps: 4 });
  await drawn(page);
  assert.equal((await boxes(page, "[data-okf-comment-draft]")).length, 0, `${name}: a rectangle is drawn`);
  await page.mouse.up();
  await drawn(page);
  assert.equal(await quote(page), undefined, `${name}: a Comment box opened`);
}

test("no frame on a broken image or on included content", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-246#S2
  const browser = await launch(t);
  if (!browser) return;
  try {
    const first = await pageWith("Text.\n");
    fs.writeFileSync(path.join(path.dirname(first), "inc.md"), "![Included](big.svg)\n");
    const page = await openPage(browser, await buildPage(
      "![Broken](missing.png)\n\n```{include} inc.md\n```\n\n![Big](big.svg)\n", undefined, first));
    for (const alt of ["Broken", "Included"]) await dragsNothing(page, page.locator(`img[alt="${alt}"]`), alt);
    // The same drag on a picture of the document draws a frame.
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), "1 frame on Big");
  } finally {
    await browser.close();
  }
});

test("no frame on a diagram file", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-246#S2
  const opened = await openPreviewPage("![Plan](plan.drawio)\n\n![Big](big.svg)\n",
    { "plan.drawio": drawioFile(drawioPage("Page", TWO_BOXES)), "big.svg": svgFile(1600, 900) },
    "light", "cream", "drawio", { pageRuntime: true, comments: true });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page } = opened;
    const drawing = ".myst-drawio-diagram[data-render-state=\"rendered\"] > img";
    await page.waitForSelector(drawing, { timeout: 60_000 });
    await dragsNothing(page, page.locator(drawing), "the diagram file");
    // The same drag on a picture of the page draws a frame.
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), "1 frame on Big");
  } finally {
    await opened.close();
  }
});

test("no frame while the block editor of a picture is open", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-246#S2
  // @tests_req SwRS-MDOKFSTUDIO-BLOCK-014#S3
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith("![Big](big.svg)\n\n![Small](small.svg)\n"));
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
    await drag(page, "Big", [0.2, 0.2], [0.4, 0.4]);
    assert.equal(await quote(page), "1 frame on Big", "before the editor opens, the picture takes a frame");
    await page.keyboard.press("Escape");
    await page.click("img[alt=\"Big\"]", { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await page.locator("[data-sphinx-preview-block-editor]").count(), 1);
    // The page's stylesheet hides the block under the editor: shown here, so that a drag reaches its picture.
    const edited = page.locator("[data-sphinx-preview-editing]");
    await edited.evaluate((element) => (element as HTMLElement).style.setProperty("display", "block", "important"));
    // The page scrolls to keep its editor in place once the block takes room again.
    await drawn(page);
    await dragsNothing(page, edited.locator("img[alt=\"Big\"]"), "the picture of the open editor");
    assert.equal(await page.locator("[data-sphinx-preview-block-editor]").count(), 1, "the editor stays open");
    await dragsNothing(page, page.locator("img[alt=\"Small\"]"), "a picture beside the open editor");
  } finally {
    await browser.close();
  }
});

test("Cancel and a press outside drop the drawn frames; a thread with frames marks nothing else", async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-249#S9
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-218#S5
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-250#S1
  const browser = await launch(t);
  if (!browser) return;
  try {
    const block = "Words before ![Big](big.svg) and after, with ![Small](small.svg).";
    const target = { kind: "image" as const, image: 1, src: "big.svg", frames: [{ x: 100, y: 100, width: 600, height: 300 }] };
    const thread = serializeThreadBlock("t_words001", false,
      [{ id: "c_words001", author: "Ada", createdAt: "2026-12-11T10:00:00.000Z", body: "Here." }], "\n", target);
    const source = `${marked(["words001"], block)}\n\n${thread}\n\nOutside text.\n`;
    const page = await openPage(browser, await pageWith(source));
    await show(page, await postedDocumentThreads(source));
    assert.equal(await page.locator("#sphinx-myst-preview-content [data-okf-comment-thread]").count(), 0,
      "no word and no other picture is marked");
    assert.equal((await boxes(page, OUTLINES)).length, 0);
    assert.equal((await boxes(page, FRAMES)).length, 1);

    await drag(page, "Small", [0.1, 0.1], [0.9, 0.9]);
    assert.equal(await quote(page), "1 frame on Small");
    await page.click("[data-okf-comment-compose-cancel]", { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await quote(page), undefined);
    assert.equal((await boxes(page, "[data-okf-comment-draft]")).length, 0);

    await drag(page, "Small", [0.1, 0.1], [0.9, 0.9]);
    await page.getByText("Outside text.").click({ timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await quote(page), undefined);
    assert.equal((await boxes(page, "[data-okf-comment-draft]")).length, 0);
  } finally {
    await browser.close();
  }
});
