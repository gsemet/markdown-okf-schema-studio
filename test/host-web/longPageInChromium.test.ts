/**
 * The long page of the embeddable Studio, in a real Chromium: a document of more than a thousand
 * mapped blocks shown by `createStudio` in a container of fixed height (640 px, see `hostPage.ts`)
 * measures only the blocks near the viewport (the measured zone, `features/blockLayout.ts`, CR-603).
 * The web host shows the same page bundle as the VS Code panel (`src/page/runtime.ts` installs the
 * same `installScrollCore`), so the reader's scroll, a link to a far fragment and a late image behave
 * as in `test/page/longPageInChromium.test.ts`. Skipped, with a message, when no Chromium starts or
 * the web host is not built (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Frame, Page } from "playwright-core";

import { TIMEOUT_MS } from "../page/chromiumPage";
import { launchHost, openHostPage, startStudio } from "./hostPage";

/** Groups of the long document: about four mapped blocks each, so a thousand blocks and more. */
const GROUPS = 260;
const REST_FRAMES = 12;

/** A paragraph of five source lines. */
const paragraph = (name: string): string => Array.from({ length: 5 }, (_, line) =>
  `${name} line ${line + 1} of a paragraph that is written in a few source lines and wrapped by the page ` +
  `as one flowing text, with enough words to make each source line reach the width of the column.`).join("\n");

/** The document: a link to a far group, then `groups` groups of a heading, a paragraph, a list and a quote. */
function documentOf(groups: number): string {
  const parts = ["# A long document", `A [link to a far group](#group-${groups - 40}) in the first paragraph.`, paragraph("Intro")];
  for (let group = 1; group <= groups; group += 1) {
    if (group % 10 === 0) parts.push(`(group-${group})=`);
    parts.push(
      `## Group ${group}`,
      paragraph(`Group ${group}`),
      `- item ${group} a\n- item ${group} b\n- item ${group} c`,
      `> A quote of the group ${group}, on one line.`,
    );
  }
  return `${parts.join("\n\n")}\n`;
}

/**
 * Counts, from before the page loads, the distinct mapped blocks whose geometry the page read. The
 * headings are left out: the sticky band reads every heading (an unchanged module, out of this change).
 */
function installReadCounter(): void {
  const read = new Set<Element>();
  const note = (element: Element): void => {
    if (element.hasAttribute("data-sphinx-source-line") && !/^H[1-6]$/u.test(element.tagName)) read.add(element);
  };
  const rectangle = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    note(this);
    return rectangle.call(this);
  };
  const rectangles = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function (this: Element): DOMRectList {
    note(this);
    return rectangles.call(this);
  };
  Object.assign(window, { __readBlocks: read });
}

const withCounter = async (tab: Page): Promise<void> => { await tab.addInitScript(installReadCounter); };
const readBlocks = (frame: Frame): Promise<number> => frame.evaluate(() => (window as unknown as { __readBlocks: Set<Element> }).__readBlocks.size);
const mappedBlocks = (frame: Frame): Promise<number> => frame.evaluate(() => document.querySelectorAll("#sphinx-myst-preview-content :not(h1, h2, h3, h4, h5, h6)[data-sphinx-source-line]").length);
const scrollY = (frame: Frame): Promise<number> => frame.evaluate(() => window.scrollY);

/** Waits, with a deadline, for frames in which the frame's window does not move. */
const atRest = (frame: Frame): Promise<number> => frame.evaluate(([frames, deadline]) => new Promise<number>((resolve, reject) => {
  const started = performance.now();
  let last = window.scrollY;
  let still = 0;
  const step = (): void => {
    still = window.scrollY === last ? still + 1 : 0;
    last = window.scrollY;
    if (still >= frames) resolve(last);
    else if (performance.now() - started > deadline) reject(new Error(`the page did not come to rest in ${deadline} ms`));
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}), [REST_FRAMES, TIMEOUT_MS] as const);

/** The top, in the frame's window, of the heading `## Group n`. */
const headingTop = (frame: Frame, group: number): Promise<number> => frame.evaluate((title) => {
  const heading = Array.from(document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content h2")).find((candidate) => candidate.textContent?.trim() === title)!;
  return heading.getBoundingClientRect().top;
}, `Group ${group}`);

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a long document shown by createStudio reads about as many blocks at opening, whatever its length", { timeout: 240_000 }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const sizes: number[] = [];
    const totals: number[] = [];
    for (const groups of [GROUPS, GROUPS * 2]) {
      const text = documentOf(groups);
      const { context, page } = await openHostPage(browser, [], withCounter);
      try {
        const frame = await startStudio(page, { text, files: { "doc.md": text }, mode: "readonly" });
        await atRest(frame);
        sizes.push(await readBlocks(frame));
        totals.push(await mappedBlocks(frame));
      } finally {
        await context.close();
      }
    }
    t.diagnostic(`mapped blocks ${totals.join(" and ")}; read at opening ${sizes.join(" and ")}`);
    assert.ok(totals[1]! > totals[0]! * 1.8, "the second document has about twice the blocks");
    assert.ok(sizes[1]! <= sizes[0]! + 30, `reads grew with the document: ${sizes.join(" then ")}`);
    assert.ok(sizes[1]! < totals[1]! / 4, `${sizes[1]} of ${totals[1]} blocks were read`);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S1
test("the reader's keys and jumps of the scroll bar reach the end of a long document shown by createStudio, reading few blocks", { timeout: 240_000 }, async (t) => {
  const browser = await launchHost(t, ["--disable-smooth-scrolling"]);
  if (!browser) return;
  try {
    const text = documentOf(GROUPS);
    const { context, page } = await openHostPage(browser, [], withCounter);
    try {
      const frame = await startStudio(page, { text, files: { "doc.md": text }, mode: "readonly" });
      await atRest(frame);
      await frame.click("h1");
      for (let press = 0; press < 5; press += 1) await page.keyboard.press("PageDown");
      assert.ok(await atRest(frame) > 1_500, "five PageDown presses scroll the page");
      await frame.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: "instant" }));
      const middle = await atRest(frame);
      assert.ok(middle > 5_000, `the jump of the scroll bar to the middle: ${middle}`);
      await page.keyboard.press("End");
      const end = await atRest(frame);
      assert.ok(await frame.evaluate((top) => top + window.innerHeight >= document.documentElement.scrollHeight - 2, end), "the End key reaches the end");
      await frame.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      assert.equal(await atRest(frame), 0, "back to the top");
      const total = await mappedBlocks(frame);
      const read = await readBlocks(frame);
      t.diagnostic(`blocks read after the whole walk ${read} of ${total}`);
      assert.ok(read < total / 3, `${read} of ${total} blocks were read`);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S4
test("a link to a far group lands at the reading line and a late image above leaves the anchor in place, in a Studio of fixed height", { timeout: 240_000 }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const text = documentOf(GROUPS);
    const { context, page } = await openHostPage(browser, [], withCounter);
    try {
      const frame = await startStudio(page, { text, files: { "doc.md": text }, mode: "readonly" });
      await atRest(frame);
      const target = GROUPS - 40;
      await frame.click("a[href='#group-" + target + "']");
      await atRest(frame);
      const top = await headingTop(frame, target);
      assert.ok(top > -2 && top < 300, `the far group is near the reading line (${top})`);

      const before = top;
      const height = await frame.evaluate(() => document.documentElement.scrollHeight);
      await frame.evaluate(() => {
        const content = document.getElementById("sphinx-myst-preview-content")!;
        const image = document.createElement("img");
        image.setAttribute("alt", "late");
        image.style.display = "block";
        image.style.width = "100px";
        content.insertBefore(image, content.querySelector(":scope > h2"));
        Object.assign(window, { __lateImage: image });
      });
      await frame.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await frame.evaluate(() => {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="420"><rect width="100" height="420" fill="#888"/></svg>';
        ((window as unknown as { __lateImage: HTMLImageElement }).__lateImage).src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      });
      await frame.waitForFunction(() => ((window as unknown as { __lateImage: HTMLImageElement }).__lateImage).naturalHeight > 0, undefined, { timeout: TIMEOUT_MS });
      await atRest(frame);
      assert.ok(await frame.evaluate(() => document.documentElement.scrollHeight) >= height + 400, "the document grew above the reader");
      const after = await headingTop(frame, target);
      assert.ok(Math.abs(after - before) <= 2, `the group was at ${before} and is at ${after}`);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
