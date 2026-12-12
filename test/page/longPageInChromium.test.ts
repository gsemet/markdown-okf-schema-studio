/**
 * Requirement tests, in Chromium on the real preview, of a long page whose geometry the page measures
 * only near the viewport (the measured zone, features/blockLayout.ts, CR-603). The page is built with
 * the shipped margin of the zone (one viewport) and compared with the same document built with a zone
 * wide enough to cover the whole page, which is the whole-page measure the page did before: what the
 * reader, the text editor and a link get from the page must be the same. The document has soft-wrapped
 * multi-line paragraphs, a closed disclosure, a card grid, a float, and a long section folded after
 * the load. Skipped, with a message, when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1
 * (the `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Browser, Page } from "playwright-core";

import { TIMEOUT_MS, buildPage, drawn, launch, openPage } from "./chromiumPage";

/** Groups of the long document: about four mapped blocks each, so a thousand blocks and more. */
const GROUPS = 260;
/** Paragraphs of the long section the tests fold. */
const SECTION_PARAGRAPHS = 120;
/** A page that was never given a zone this wide is measured whole: the page before the zone. */
const WHOLE_PAGE = 1_000;
const SHIPPED = 1;
/** Chromium is started with smooth scrolling off, so a key scroll is one step on any platform. */
const BROWSER_ARGS = ["--disable-smooth-scrolling"];
const REST_FRAMES = 12;

/** A paragraph of five source lines that the 800 px page wraps over about as many rendered lines. */
const paragraph = (name: string): string => Array.from({ length: 5 }, (_, line) =>
  `${name} line ${line + 1} of a paragraph that is written in a few source lines and wrapped by the page ` +
  `as one flowing text, with enough words to make each source line reach the width of the column.`).join("\n");

/** The document: the special blocks first, then `groups` groups of a heading, a paragraph, a list and a quote. */
function documentOf(groups: number): string {
  const parts = [
    "# A long document",
    paragraph("Intro"),
    "<details>\n<summary>A closed disclosure</summary>\n\nA paragraph inside the disclosure.\n\nAnother one.\n\n</details>",
    "::::{grid} 2\n\n:::{grid-item-card} First card\nThe body of the first card.\n:::\n\n:::{grid-item-card} Second card\n"
      + "The body of the second card, which is longer than the first one so the two cards are not of one height.\n:::\n\n::::",
    '<table align="right"><tr><td>An aside, floated to the right</td></tr></table>',
    paragraph("Beside the float"),
    "## Long section",
    ...Array.from({ length: SECTION_PARAGRAPHS }, (_, index) => paragraph(`Section paragraph ${index + 1}`)),
  ];
  for (let group = 1; group <= groups; group += 1) {
    // A target of a link, on every tenth group: the heading then has an id.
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

interface Posted {
  type: string;
  scrollTop?: number;
  line?: number;
  anchorLine?: number;
  documentId?: string;
  revision?: number;
  requestId?: number;
}

type Launched = NonNullable<Awaited<ReturnType<typeof launch>>>;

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

const readBlocks = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { __readBlocks: Set<Element> }).__readBlocks.size);
const posted = (page: Page): Promise<Posted[]> => page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);
const scrollY = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

/** Waits, with a deadline, for frames in which the window does not move: the page is at rest. */
const atRest = (page: Page): Promise<number> => page.evaluate(([frames, deadline]) => new Promise<number>((resolve, reject) => {
  const started = performance.now();
  let last = window.scrollY;
  let still = 0;
  const frame = (): void => {
    still = window.scrollY === last ? still + 1 : 0;
    last = window.scrollY;
    if (still >= frames) resolve(last);
    else if (performance.now() - started > deadline) reject(new Error(`the page did not come to rest in ${deadline} ms`));
    else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}), [REST_FRAMES, TIMEOUT_MS] as const);

/** The last report of the reader's scroll at `top`: the host acts on it. Waits, with a deadline, for it. */
async function reportAt(page: Page, top: number): Promise<Posted> {
  const deadline = Date.now() + 8_000;
  for (;;) {
    const found = (await posted(page)).filter((message) => (message.type === "previewScroll" || message.type === "previewState")
      && message.scrollTop !== undefined && Math.abs(message.scrollTop - top) <= 1 && message.anchorLine !== undefined).pop();
    if (found) return found;
    assert.ok(Date.now() < deadline, `no report at ${top}: ${JSON.stringify((await posted(page)).slice(-4))}`);
    await drawn(page);
  }
}

/** A message of the host to the page, as the extension sends it. */
async function fromHost(page: Page, message: Record<string, unknown>): Promise<void> {
  await page.evaluate((data) => {
    const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .find((candidate) => candidate.type === "previewReady")!;
    window.dispatchEvent(new MessageEvent("message", {
      data: { documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...data },
    }));
  }, message);
}

async function open(browser: Browser, pagePath: string, counted = false): Promise<Page> {
  const page = await openPage(browser, pagePath, counted ? async (tab) => { await tab.addInitScript(installReadCounter); } : undefined);
  await atRest(page);
  return page;
}

/** Folds the long section, as a reader does with its chevron. */
async function foldLongSection(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('[aria-label="Fold section: Long section"]')!.click();
  });
  await drawn(page);
  assert.ok(await page.evaluate(() => document.querySelectorAll('#sphinx-myst-preview-content > [hidden="until-found"]').length) >= SECTION_PARAGRAPHS,
    "the long section is folded");
}

interface Pair {
  zoned: Page;
  whole: Page;
}

/** The same document on the shipped page and on the page measured whole, each folded the same way. */
async function pairOf(browser: Browser, markdown: string, fold: boolean): Promise<Pair> {
  const zoned = await open(browser, await buildPage(markdown, undefined, undefined, {}, SHIPPED));
  const whole = await open(browser, await buildPage(markdown, undefined, undefined, {}, WHOLE_PAGE));
  if (fold) {
    await foldLongSection(zoned);
    await foldLongSection(whole);
  }
  return { zoned, whole };
}

/** The line of the block at the top of the viewport, read from its own rectangle: a sanity check of a report. */
const blockInView = (page: Page, line: number): Promise<boolean> => page.evaluate((target) => {
  const blocks = Array.from(document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content [data-sphinx-source-line]"));
  const holding = blocks.filter((block) => Number(block.getAttribute("data-sphinx-source-line")) <= target
    && target <= Number(block.getAttribute("data-sphinx-source-end-line") ?? block.getAttribute("data-sphinx-source-line")));
  return holding.some((block) => {
    const rect = block.getBoundingClientRect();
    return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
  });
}, line);

const sameReport = (zoned: Posted, whole: Posted, when: string): void => {
  assert.equal(zoned.line, whole.line, `${when}: the line`);
  assert.equal(zoned.anchorLine, whole.anchorLine, `${when}: the anchor line`);
};

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the blocks the page reads at opening do not grow with the document", { timeout: 240_000 }, async (t) => {
  const small = await buildPage(documentOf(GROUPS), undefined, undefined, {}, SHIPPED);
  const large = await buildPage(documentOf(GROUPS * 2), undefined, undefined, {}, SHIPPED);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const sizes: number[] = [];
    const totals: number[] = [];
    for (const pagePath of [small, large]) {
      const page = await open(browser, pagePath, true);
      sizes.push(await readBlocks(page));
      totals.push(await page.evaluate(() => document.querySelectorAll("#sphinx-myst-preview-content :not(h1, h2, h3, h4, h5, h6)[data-sphinx-source-line]").length));
      await page.close();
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
test("the reader's scroll to the end, by keys and by the scroll bar, reports the line the page measured whole reports", { timeout: 240_000 }, async (t) => {
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const { zoned, whole } = await pairOf(browser, documentOf(GROUPS), true);
    for (const page of [zoned, whole]) await page.mouse.move(400, 300);
    const steps: Array<[string, (page: Page) => Promise<void>]> = [
      ["PageDown, five times", async (page) => { for (let press = 0; press < 5; press += 1) await page.keyboard.press("PageDown"); }],
      ["a jump of the scroll bar to the middle", (page) => page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: "instant" }))],
      ["the End key", (page) => page.keyboard.press("End")],
      ["a jump of the scroll bar to the top", (page) => page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))],
      ["a jump of the scroll bar to the end", (page) => page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }))],
    ];
    for (const [name, act] of steps) {
      const reports: Posted[] = [];
      for (const page of [zoned, whole]) {
        await act(page);
        reports.push(await reportAt(page, await atRest(page)));
      }
      assert.equal(await scrollY(zoned), await scrollY(whole), `${name}: the same position`);
      sameReport(reports[0]!, reports[1]!, name);
      assert.ok(await blockInView(zoned, Math.floor(reports[0]!.anchorLine!)), `${name}: the reported line is shown in the window`);
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
// @tests_req SwRS-MDOKFSTUDIO-LIFE-100#S1
test("a source scroll and a link to a far line land at the reading line, where the page measured whole puts them", { timeout: 240_000 }, async (t) => {
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const markdown = documentOf(GROUPS);
    const lines = markdown.split("\n");
    const lineOfHeading = (title: string): number => lines.findIndex((line) => line === `## ${title}`) + 1;
    const { zoned, whole } = await pairOf(browser, markdown, true);
    const topOf = (page: Page, line: number): Promise<number> => page.evaluate((target) => document
      .querySelector<HTMLElement>(`#sphinx-myst-preview-content [data-sphinx-source-line="${target}"]`)!.getBoundingClientRect().top, line);
    const shown = (page: Page, line: number): Promise<boolean> => page.evaluate((target) => {
      const element = document.querySelector<HTMLElement>(`#sphinx-myst-preview-content [data-sphinx-source-line="${target}"]`);
      return element !== null && element.getClientRects().length > 0;
    }, line);

    const requests: Array<[string, Record<string, unknown>, number]> = [
      ["a source scroll near the end", { type: "sourceScroll", line: lineOfHeading(`Group ${GROUPS - 3}`) + 2 }, lineOfHeading(`Group ${GROUPS - 3}`)],
      ["a source scroll into the middle", { type: "sourceScroll", line: lineOfHeading(`Group ${GROUPS / 2}`) }, lineOfHeading(`Group ${GROUPS / 2}`)],
      ["a link to a far fragment", { type: "navigateAnchor", value: `#group-${GROUPS - 40}`, sourceLine: lineOfHeading(`Group ${GROUPS - 40}`) }, lineOfHeading(`Group ${GROUPS - 40}`)],
      ["a link to a far fragment, with no line", { type: "navigateAnchor", value: `#group-${GROUPS - 100}` }, lineOfHeading(`Group ${GROUPS - 100}`)],
      ["a source scroll back to the top", { type: "sourceScroll", line: 1 }, 1],
    ];
    for (const [name, message, line] of requests) {
      for (const page of [zoned, whole]) {
        await fromHost(page, message);
        await atRest(page);
      }
      assert.ok(Math.abs(await scrollY(zoned) - await scrollY(whole)) <= 1, `${name}: ${await scrollY(zoned)} and ${await scrollY(whole)}`);
      assert.ok(await shown(zoned, line), `${name}: the target is shown`);
      const top = await topOf(zoned, line);
      assert.ok(Math.abs(top - await topOf(whole, line)) <= 1, `${name}: the target is at ${top}`);
      assert.ok(top > -2 && top < 300, `${name}: the target is near the reading line (${top})`);
    }

    // A line inside the folded section is placed by the visible blocks around it, as on the whole page.
    const hidden = lineOfHeading("Long section") + 14;
    for (const page of [zoned, whole]) {
      await fromHost(page, { type: "sourceScroll", line: hidden });
      await atRest(page);
    }
    assert.ok(Math.abs(await scrollY(zoned) - await scrollY(whole)) <= 1, "a line in the folded section");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S4
// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("an image that loads late above the viewport leaves the anchor at the reading line", { timeout: 240_000 }, async (t) => {
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const markdown = documentOf(GROUPS);
    const heading = markdown.split("\n").findIndex((line) => line === `## Group ${GROUPS - 120}`) + 1;
    const zoned = await open(browser, await buildPage(markdown, undefined, undefined, {}, SHIPPED));
    await fromHost(zoned, { type: "sourceScroll", line: heading });
    await atRest(zoned);
    const blockTop = (): Promise<number> => zoned.evaluate((target) => document
      .querySelector<HTMLElement>(`#sphinx-myst-preview-content [data-sphinx-source-line="${target}"]`)!.getBoundingClientRect().top, heading);
    const before = await blockTop();
    const documentHeight = await zoned.evaluate(() => document.documentElement.scrollHeight);
    // An image far above the window, with no size until its file arrives: the document grows by 420 px.
    await zoned.evaluate(() => {
      const content = document.getElementById("sphinx-myst-preview-content")!;
      const image = document.createElement("img");
      image.setAttribute("alt", "late");
      image.style.display = "block";
      image.style.width = "100px";
      content.insertBefore(image, content.querySelector(":scope > h2"));
      Object.assign(window, { __lateImage: image });
    });
    await drawn(zoned);
    await zoned.evaluate(() => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="420"><rect width="100" height="420" fill="#888"/></svg>';
      ((window as unknown as { __lateImage: HTMLImageElement }).__lateImage).src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    });
    await zoned.waitForFunction(() => ((window as unknown as { __lateImage: HTMLImageElement }).__lateImage).complete
      && ((window as unknown as { __lateImage: HTMLImageElement }).__lateImage).naturalHeight > 0, undefined, { timeout: TIMEOUT_MS });
    await atRest(zoned);
    await drawn(zoned);
    assert.ok(await zoned.evaluate(() => document.documentElement.scrollHeight) >= documentHeight + 400, "the document grew above the reader");
    const after = await blockTop();
    assert.ok(Math.abs(after - before) <= 2, `the block was at ${before} and is at ${after}`);
  } finally {
    await browser.close();
  }
});
