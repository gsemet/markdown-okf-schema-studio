/**
 * Frames on pictures (CR 590), in Chromium on the real preview: a drag draws frames in the native
 * pixels of the picture, the message the page posts is planned by the host on the same source, and the
 * page of the planned source shows each thread's frames over the picture that was drawn on.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Browser, Page } from "playwright-core";

import { readThreadSource } from "../../src/core/comments/inFileSource";
import { isPageToHostMessage } from "../../src/core/protocol/pageToHost";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import type { ImageTargetRequest } from "../../src/core/comments/imageTarget";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { planImageThread } from "../../src/session/features/imageComments";
import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const svgFile = (width: number, height: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#456"/></svg>\n`;
const inline = (label: string): string => `<svg viewBox="0 0 400 200" width="400" height="200" aria-label="${label}">`
  + '<rect width="400" height="200" fill="#675"/></svg>';

/** The built page of `source`, with each of `files` (name to content) beside the document. */
async function pageWith(source: string, files: Record<string, string>): Promise<string> {
  const first = await buildPage("Text.\n");
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(path.dirname(first), name), content);
  return buildPage(source, undefined, first);
}

type Posted = Record<string, unknown> & { type: string; target?: ImageTargetRequest };

const posted = (page: Page): Promise<Posted[]> =>
  page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

const send = (page: Page, data: Record<string, unknown>): Promise<void> =>
  page.evaluate((message) => { window.dispatchEvent(new MessageEvent("message", { data: message })); }, data);

const answer = async (page: Page, type: string, fields: Record<string, unknown>): Promise<void> => {
  const ready = (await posted(page)).find((message) => message.type === "previewReady")!;
  await send(page, { type, documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...fields });
};

const PICTURES = "#sphinx-myst-preview-content :is(img, figure.myst-svg-figure > svg[role=img])";

interface Rect { left: number; top: number; width: number; height: number }

const rectsOf = (page: Page, selector: string): Promise<Rect[]> => page.evaluate((query) =>
  [...document.querySelectorAll(query)].map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top, width, height };
  }), selector);

/** Scrolls the `index`th picture to the middle and drags between two points of it, in fractions. */
async function drag(page: Page, index: number, from: [number, number], to: [number, number]): Promise<void> {
  await hintOver(page);
  const picture = page.locator(PICTURES).nth(index);
  // A picture that is still loading has no size to draw on yet.
  await picture.evaluate((element) => (element as unknown as { decode?: () => Promise<void> }).decode?.().catch(() => undefined));
  await picture.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await drawn(page);
  const rect = (await rectsOf(page, PICTURES))[index]!;
  await page.mouse.move(rect.left + rect.width * from[0], rect.top + rect.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(rect.left + rect.width * to[0], rect.top + rect.height * to[1], { steps: 4 });
  await page.mouse.up();
  await drawn(page);
}

const composeText = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.querySelector("[data-okf-comment-quote]")?.textContent ?? undefined);

/** Writes a comment in the open box, saves it, answers the host and returns the posted target. */
async function save(page: Page): Promise<ImageTargetRequest> {
  await page.fill("[data-okf-comment-compose-input]", "Align these.", { timeout: TIMEOUT_MS });
  await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
  const message = (await posted(page)).filter((one) => one.type === "previewCommentCreate").at(-1)!;
  assert.ok(isPageToHostMessage(message), JSON.stringify(message));
  await answer(page, "previewCommentResult", { kind: "create", ok: true });
  await page.waitForSelector("[data-okf-comment-compose]", { state: "detached", timeout: TIMEOUT_MS });
  return message.target!;
}

const close = (actual: number, expected: number, tolerance: number, name: string): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} is not within ${tolerance} of ${expected}`);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-067#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S7
test("a drag draws frames in native pixels, more drags add some, and Save needs one", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith("![Settings](big.svg)\n", { "big.svg": svgFile(1600, 900) }));
    await drag(page, 0, [0.1, 0.2], [0.5, 0.6]);
    assert.equal(await composeText(page), "1 frame on Settings");
    await drag(page, 0, [0.9, 0.9], [0.6, 0.7]);
    assert.equal(await composeText(page), "2 frames on Settings");
    // Under 8 by 8 CSS pixels: no frame.
    await drag(page, 0, [0.05, 0.05], [0.055, 0.5]);
    assert.equal(await composeText(page), "2 frames on Settings");
    assert.equal((await rectsOf(page, "[data-okf-comment-draft]")).length, 2);
    await page.click("[data-okf-draft-remove=\"1\"]", { timeout: TIMEOUT_MS });
    await page.click("[data-okf-draft-remove=\"0\"]", { timeout: TIMEOUT_MS });
    assert.equal(await composeText(page), "No frame on Settings");
    assert.equal(await page.isDisabled("[data-okf-comment-compose-save]"), true);
    await drag(page, 0, [0.1, 0.2], [0.5, 0.6]);
    assert.equal(await page.isDisabled("[data-okf-comment-compose-save]"), false);
    const target = await save(page);
    assert.equal(target.width, 1600);
    assert.equal(target.height, 900);
    assert.equal(target.frames.length, 1);
    // The picture is named by its element, its rank in it and the address the page shows.
    assert.deepEqual([target.line, target.endLine, target.image, target.picture], [1, 1, 1, undefined]);
    assert.ok(target.src!.endsWith("big.svg"), target.src);
    const [frame] = target.frames;
    close(frame!.x, 160, 3, "x");
    close(frame!.y, 180, 3, "y");
    close(frame!.width, 640, 5, "width");
    close(frame!.height, 360, 5, "height");
    assert.equal((await rectsOf(page, "[data-okf-comment-draft]")).length, 0, "the frames go with the box");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-069#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-038#S5
test("Escape drops the frames, and a press without a drag stays a click", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith("[![Settings](big.svg)](other.md)\n", {
      "big.svg": svgFile(1600, 900), "other.md": "Other.\n",
    }));
    await drag(page, 0, [0.1, 0.2], [0.5, 0.6]);
    await page.keyboard.press("Escape");
    assert.equal(await composeText(page), undefined);
    assert.equal((await rectsOf(page, "[data-okf-comment-draft]")).length, 0);
    const before = (await posted(page)).length;
    await page.click(PICTURES, { timeout: TIMEOUT_MS });
    await drawn(page);
    assert.equal(await composeText(page), undefined);
    assert.ok((await posted(page)).slice(before).some((message) => message.type === "previewLink"),
      JSON.stringify((await posted(page)).slice(before)));
  } finally {
    await browser.close();
  }
});

/** Every form of a counted picture, with the pictures in the order the page shows them. */
const FORMS = [
  "Look at ![A1](a.svg) in a sentence.",
  "![A2](a.svg)",
  "![A3](a.svg) and ![B3](b.svg).",
  "![A4][pic]",
  "<img src=\"a.svg\" alt=\"A5\">",
  "[![A6](a.svg)](other.md)",
  "- one\n- two ![A7](a.svg)",
  "| h |\n| - |\n| ![A8](a.svg) |",
  "> ![A9](a.svg)",
  ":::{note}\n![A10](a.svg)\n:::",
  "```{image} a.svg\n:alt: A11\n```",
  "```{figure} a.svg\n:alt: A12\n\nA caption.\n```",
  `\`\`\`svg\n${inline("S13")}\n\`\`\``,
  inline("S14"),
  "![A15](<my pic é.svg>)",
  "<picture>\n<source media=\"(prefers-color-scheme: dark)\" srcset=\"b.svg\">\n<img src=\"a.svg\" alt=\"A16\">\n</picture>",
  "A note.[^n]",
  "![A17](a.svg)",
  "[^n]: Text ![A18](b.svg) here.",
  "[pic]: a.svg",
].join("\n\n") + "\n";

const FILES = {
  "a.svg": svgFile(200, 100), "b.svg": svgFile(300, 100), "my pic é.svg": svgFile(200, 120), "other.md": "Other.\n",
};

/** What tells the shown pictures of the page apart, in the order of the page. */
const namesOf = (page: Page): Promise<string[]> => page.evaluate((query) =>
  [...document.querySelectorAll(query)].filter((element) => element.getClientRects().length > 0)
    .map((element) => element.getAttribute("alt") ?? element.getAttribute("aria-label") ?? ""), PICTURES);

/**
 * Draws a frame on each shown picture of `source`, plans on the host what the page posted, and checks
 * that the page of the planned source shows each thread's frame over the picture it was drawn on.
 */
async function drawSaveAndShow(browser: Browser, source: string, count: number): Promise<void> {
  const first = await pageWith(source, FILES);
  const folder = path.dirname(first);
  const page = await openPage(browser, first);
  const names = await namesOf(page);
  assert.equal(names.length, count, names.join(" "));
  const addresses = {
    files: createNodeFileSystem(),
    documentPath: path.join(folder, "doc.md"),
    resources: new Map((await page.evaluate(() => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src")!)))
      .filter((src) => src.startsWith("file:"))
      .map((src) => [src, fs.realpathSync(fileURLToPath(src.split(/[?#]/u)[0]!))])),
  };
  const requests: ImageTargetRequest[] = [];
  for (let index = 0; index < names.length; index += 1) {
    // The nth shown picture: a themed picture hides one of its two images.
    const at = await page.evaluate(([query, name]) => [...document.querySelectorAll(query!)]
      .findIndex((element) => element.getClientRects().length > 0
        && (element.getAttribute("alt") ?? element.getAttribute("aria-label") ?? "") === name), [PICTURES, names[index]!]);
    await drag(page, at, [0.1, 0.1], [0.6, 0.6]);
    assert.notEqual(await composeText(page), undefined, `no box for ${names[index]}`);
    requests.push(await save(page));
  }
  // From the last line up, and on a line from its last picture: a thread written below, or after a later picture of
  // its line, does not move the lines of the requests above it (a start at the head of a line takes a line of its own).
  const order = [...requests.entries()].sort(([, one], [, other]) => other.line - one.line || other.image - one.image);
  let written = source;
  for (const [index, request] of order) {
    const planned = await planImageThread(addresses, written, request, {
      id: `t_${String(index).padStart(8, "0")}`, resolved: false,
      comments: [{ id: `c_${String(index).padStart(8, "0")}`, author: "Ada", createdAt: "2026-12-10T10:00:00.000Z", body: names[index]! }],
    }, false);
    assert.ok(!("refused" in planned), `${names[index]}: ${JSON.stringify(planned)} for ${JSON.stringify(request)}`);
    written = applyTextEdits(written, planned.edits);
  }
  const threads = (await readThreadSource(written)).threads;
  assert.deepEqual(threads.filter((thread) => !thread.pictureFound).map((thread) => thread.comments[0]!.body), [], written);

  const next = await openPage(browser, await buildPage(written, undefined, first));
  assert.deepEqual(await namesOf(next), names, "the markers change no picture");
  await answer(next, "previewComments", { threads: await postedDocumentThreads(written) });
  await next.waitForSelector("[data-okf-comment-frame]", { timeout: TIMEOUT_MS });
  await drawn(next);
  const shown = await next.evaluate((query) => {
    const pictures = [...document.querySelectorAll(query)].filter((element) => element.getClientRects().length > 0);
    return [...document.querySelectorAll("[data-okf-comment-frame], [data-okf-comment-outline]")].map((box) => {
      const frame = box.getBoundingClientRect();
      const x = frame.left + frame.width / 2;
      const y = frame.top + frame.height / 2;
      const under = pictures.find((picture) => {
        const rect = picture.getBoundingClientRect();
        return x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;
      });
      return {
        id: box.getAttribute("data-okf-comment-thread")!,
        kind: box.hasAttribute("data-okf-comment-frame") ? "frame" : "outline",
        name: under?.getAttribute("alt") ?? under?.getAttribute("aria-label") ?? "none",
      };
    });
  }, PICTURES);
  assert.deepEqual(shown.sort((a, b) => a.id.localeCompare(b.id)),
    names.map((name, index) => ({ id: `t_${String(index).padStart(8, "0")}`, kind: "frame", name })), written);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-066#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-070#S1
test("the host plans each picture form the page counts, and the frames come back over the same picture", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    await drawSaveAndShow(browser, FORMS, 19);
  } finally {
    await browser.close();
  }
});

/** A picture alone in each container where its paragraph is no mapped block of the page, or may not be. */
const ALONE = [
  "<details open>\n<summary>Blank lines</summary>\n\n![D1](a.svg)\n\nBetween.\n\n![D2](a.svg)\n\n</details>",
  "<details open>\n<summary>One block</summary>\n![D3](a.svg)\n</details>",
  "<details open>\n<summary>An element</summary>\n<img src=\"a.svg\" alt=\"D4\">\n</details>",
  "<span style=\"color:red\">\n\n![C1](a.svg)\n\n</span>",
  "- ![L1](a.svg)\n- two",
  "- item\n\n  ![L2](a.svg)",
  "> ![Q1](a.svg)",
  "| h |\n| - |\n| ![T1](a.svg) |",
  ":::{note}\n![N1](a.svg)\n:::",
  ":::{note}\n```{image} a.svg\n:alt: N2\n```\n:::",
  ":::{div}\n![V1](a.svg)\n:::",
  "```{image} a.svg\n:alt: I1\n```",
  "::::{tab-set}\n:::{tab-item} One\n![B1](a.svg)\n:::\n::::",
  "+++",
  "![P1](a.svg)",
  "![P2](a.svg)",
  "```{image} a.svg\n:alt: P3\n```",
  "<details open>\n<summary>In a section</summary>\n\n![P4](a.svg)\n\n</details>",
  "+++",
  "![P5](a.svg)",
].join("\n\n") + "\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-066#S1
test("a picture alone in <details>, a +++ section or another container takes frames that save", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    await drawSaveAndShow(browser, ALONE, 19);
  } finally {
    await browser.close();
  }
});

// The host writes no marker at the start of a footnote's line, so no frame is drawn there.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-066#S2
test("no rectangle is drawn on a picture that begins its line of a footnote", async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await pageWith(
      "One.[^a] Two.[^b]\n\n[^a]: ![F1](a.svg)\n\n[^b]: Text.\n    ![F2](a.svg)\n", FILES));
    assert.deepEqual(await namesOf(page), ["F1", "F2"]);
    await hintOver(page);
    for (const index of [0, 1]) {
      const picture = page.locator(PICTURES).nth(index);
      await picture.evaluate((element) => (element as unknown as { decode: () => Promise<void> }).decode());
      await picture.evaluate((element) => element.scrollIntoView({ block: "center" }));
      await drawn(page);
      const rect = (await rectsOf(page, PICTURES))[index]!;
      assert.ok(rect.width > 50 && rect.height > 25, JSON.stringify(rect));
      await page.mouse.move(rect.left + rect.width * 0.1, rect.top + rect.height * 0.1);
      await page.mouse.down();
      await page.mouse.move(rect.left + rect.width * 0.6, rect.top + rect.height * 0.6, { steps: 4 });
      await drawn(page);
      assert.equal((await rectsOf(page, "[data-okf-comment-draft]")).length, 0, `rectangle on picture ${index + 1}`);
      await page.mouse.up();
      await drawn(page);
      assert.equal(await composeText(page), undefined, `box for picture ${index + 1}`);
    }
  } finally {
    await browser.close();
  }
});
