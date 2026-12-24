/**
 * Requirement tests, in Chromium on the real preview, of the scrolls the page makes on purpose right
 * after a height change (CR 675): the find bar moving to a match, a match in a folded section, and a
 * heading picked in the contents column. The settling pass of the height change must not take them
 * back. And of the focus moves (CR 677): an item added to a list field and an arrow key in a radio
 * group keep the scroll to what they focus, and closing the find bar or a confirmation gives the focus
 * back with no scroll. The window and the proof that a run hit it are in scrollProbe.ts. Skipped, with a message,
 * when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs it with
 * it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Browser, Page } from "playwright-core";

import type { FrontmatterResult } from "../../src/core/frontmatter/okfFrontmatter";
import { buildPage, drawn, launch } from "./chromiumPage";
import {
  BROWSER_ARGS, atRest, events, firstHit, keyInWindow, plainReportAt, posted, probedPage, reportAt, reports, settled, settledAt,
  scrollY, traceOf, type Probe, type ProbeEvent, type Run,
} from "./scrollProbe";

const paragraphs = (from: number, to: number, extra: (index: number) => string = () => ""): string =>
  Array.from({ length: to - from + 1 }, (_, offset) => `Paragraph ${from + offset} of the document.${extra(from + offset)}`)
    .join("\n\n");

/** Sections of twenty paragraphs; "Zebra" in three of them, far apart. */
const MARKDOWN = `# Title\n\n${Array.from({ length: 8 }, (_, section) =>
  `## Section ${section + 1}\n\n${paragraphs(section * 20 + 1, section * 20 + 20,
    (index) => ([40, 100, 140].includes(index) ? " Zebra." : ""))}`).join("\n\n")}\n`;

/** The only "hidden gem" is far down, in a section the test folds. */
const FOLDED = `# Title\n\n${paragraphs(1, 40)}\n\n## Details\n\n${paragraphs(41, 60)}\n\nA hidden gem lives here.\n\n## After\n\n${
  paragraphs(61, 100)}\n`;

interface MatchBox {
  top: number;
  bottom: number;
  viewport: number;
}

/** Where the current find match is in the window. */
const currentMatch = (page: Page): Promise<MatchBox | undefined> => page.evaluate(() => {
  const range = Array.from(CSS.highlights.get("studio-find-current") ?? [])[0] as Range | undefined;
  if (!range) return undefined;
  const box = range.getBoundingClientRect();
  return { top: box.top, bottom: box.bottom, viewport: window.innerHeight };
});

async function assertInWindow(page: Page, where: string): Promise<void> {
  const match = await currentMatch(page);
  assert.ok(match, `a current match is painted: ${where}`);
  assert.ok(match.top >= 0 && match.bottom <= match.viewport && match.bottom > match.top,
    `the current match is in the window (${match.top} to ${match.bottom} of ${match.viewport}): ${where}`);
}

/**
 * Opens the find bar, puts the query in at once, as a paste does (typed one by one, a later letter
 * would scroll again with no height change).
 */
async function findFor(page: Page, query: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+f");
  await page.keyboard.insertText(query);
}

/** One attempt at the window, on a new tab: the find bar on its first match, then Enter after a height change. */
async function enterAfterHeightChange(browser: Browser, pagePath: string): Promise<Run> {
  const page = await probedPage(browser, pagePath);
  await findFor(page, "Zebra");
  await settled(page);
  return keyInWindow(page, "Enter");
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("Enter in the find bar right after a height change shows the next match and reports the position", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const { page, hidden, rest, scrolled, where } = await firstHit(t, () => enterAfterHeightChange(browser, pagePath));
    await assertInWindow(page, `rest ${rest}, the key scrolled to ${scrolled.y}: ${where}`);
    assert.ok(Math.abs(rest - scrolled.y) <= 1, `the page rests where Enter put it (${scrolled.y}), not ${rest}: ${where}`);
    const report = await reportAt(page, hidden.postedBefore, rest);
    assert.ok(report, `the page reported the scroll to ${rest}: ${JSON.stringify(reports(await posted(page), hidden.postedBefore))}: ${where}`);
    const control = await plainReportAt(page, rest);
    assert.ok(control, `a plain scroll to the same place is reported: ${where}`);
    assert.equal(report.anchorLine, control.anchorLine, `the report carries the line of that position: ${where}`);
    assert.equal(report.line, control.line, `the report carries the same line as a plain scroll: ${where}`);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("a match found only in a folded section is unfolded and shown", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(FOLDED);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const page = await probedPage(browser, pagePath);
    await page.evaluate(() => Array.from(document.querySelectorAll("h2")).find((heading) => heading.textContent!.includes("Details"))!
      .querySelector<HTMLElement>("[data-okf-fold-toggle]")!.click());
    await drawn(page);
    assert.equal(await atRest(page), 0, "the reader is at the top, the match in a folded section far below");
    const from = (await posted(page)).length;
    await findFor(page, "hidden gem");
    const rest = await atRest(page);
    const trace = traceOf(await events(page));
    await assertInWindow(page, `rest ${rest}: ${trace}`);
    assert.ok(rest > 600, `the match is more than a window below the top (the page is at ${rest}): ${trace}`);
    assert.ok(await reportAt(page, from, rest), `the page reported the position ${rest}: ${trace}`);
  } finally {
    await browser.close();
  }
});

/** Opens the contents column and marks the entry of a heading, so it can be pressed by a selector. */
async function contentsEntry(page: Page, text: string): Promise<string> {
  await page.evaluate(() => document.querySelector<HTMLElement>("[data-sphinx-preview-toc-toggle]")!.click());
  await drawn(page);
  await page.evaluate((heading) => {
    const entry = Array.from(document.querySelectorAll("[data-sphinx-preview-toc] button:not([data-sphinx-preview-toc-twisty])"))
      .find((button) => button.textContent === heading)!;
    entry.setAttribute("data-test-entry", "");
  }, text);
  return "[data-test-entry]";
}

/** Where a heading of the document is in the window. */
const headingTop = (page: Page, text: string): Promise<number> => page.evaluate((heading) =>
  Array.from(document.querySelectorAll("#sphinx-myst-preview-content h2"))
    .find((element) => element.textContent!.trim().startsWith(heading))!.getBoundingClientRect().top, text);

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-038#S2
test("a heading picked in the contents column right after a height change rests where it does with none", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const without = await settledAt(browser, pagePath, 2_000);
    const entry = await contentsEntry(without, "Section 6");
    await settled(without);
    await without.evaluate((selector) => document.querySelector<HTMLElement>(selector)!.click(), entry);
    await atRest(without);
    const expected = await headingTop(without, "Section 6");

    const page = await settledAt(browser, pagePath, 2_000);
    await contentsEntry(page, "Section 6");
    await settled(page);
    const hidden = await page.evaluate((selector) => (window as unknown as { __probe: Probe }).__probe.hide(0, selector), entry);
    const rest = await atRest(page);
    await drawn(page);
    const seen = await events(page);
    const trace = traceOf(seen);
    assert.ok(hidden.lost > 0, `a paragraph above the reader was hidden (lost ${hidden.lost} px): ${trace}`);
    // The press came between the layout of the change and its settling pass.
    const layoutAt = seen.findIndex((event) => event.kind === "layout");
    const clickAt = seen.findIndex((event, index) => event.kind === "click" && index > layoutAt);
    assert.ok(clickAt > layoutAt && seen[clickAt]!.settlingPending > 0, `the press hit the window: ${trace}`);
    const top = await headingTop(page, "Section 6");
    assert.ok(Math.abs(top - expected) <= 1, `the heading rests at ${expected} as with no height change, not ${top}: ${trace}`);
    assert.ok(await reportAt(page, hidden.postedBefore, rest), `the page reported the position ${rest}: ${trace}`);
  } finally {
    await browser.close();
  }
});

/** Forty radio options, more than a window of them. */
const RADIOS = `# Title\n\n${paragraphs(1, 6)}\n\n${Array.from({ length: 40 }, (_, index) =>
  `- (${index === 0 ? "x" : " "}) Option number ${index + 1}`).join("\n")}\n\n${paragraphs(7, 46)}\n`;

const property = (name: string, value: string | string[]): FrontmatterResult["fields"][number] => ({
  name, value, valueKind: Array.isArray(value) ? "list" : "scalar", nullable: false, fieldType: "unknown", doc: null,
  enums: null, issues: [], known: true,
});

/** A properties table with a list field of forty items, under a long property whose row a run hides. */
const LIST_PROPERTIES: FrontmatterResult = {
  present: true,
  fields: [
    property("summary", Array.from({ length: 30 }, () => "A long summary that wraps.").join(" ")),
    property("tags", Array.from({ length: 40 }, (_, index) => `tag-${index + 1}`)),
  ],
  orderMode: "yaml", schemaFound: false, missingRequiredFields: [], info: [],
  summary: { errors: 0, warnings: 0, infos: 0 },
};

/** A block near the top that takes the focus, and the only "quagga" far below it. */
const FINDING = `# Title\n\n${paragraphs(1, 6)}\n\n\`\`\`text\nthe block that has the focus\n\`\`\`\n\n${paragraphs(7, 46)}\n\n${
  "The word quagga is far from the block."}\n\n${paragraphs(47, 76)}\n`;

async function scrollAndSettle(page: Page, top: number): Promise<void> {
  await page.evaluate((to) => window.scrollTo({ top: to, behavior: "instant" }), top);
  await settled(page);
}

/** What has the focus, and whether all of it is in the window. */
const focusedElement = (page: Page): Promise<{ tag: string; value: string | undefined; inWindow: boolean; box: string }> =>
  page.evaluate(() => {
    const element = document.activeElement!;
    const box = element.getBoundingClientRect();
    return {
      tag: element.tagName,
      value: (element as HTMLInputElement).value,
      inWindow: box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight,
      box: `${box.top} to ${box.bottom} of ${window.innerHeight}`,
    };
  });

/** A run that hit the window: the focused element is in the window, and where the page rests is reported. */
async function assertFocusKept(run: Run & { where: string }): Promise<void> {
  const { page, hidden, rest, where } = run;
  const focused = await focusedElement(page);
  assert.ok(focused.inWindow, `the focused ${focused.tag} is in the window (${focused.box}), the page at ${rest}: ${where}`);
  assert.ok(await reportAt(page, hidden.postedBefore, rest), `the page reported the position ${rest}: ${
    JSON.stringify(reports(await posted(page), hidden.postedBefore))}: ${where}`);
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-FM-026#S3
test("an item added to a list field taller than the window right after a height change is shown and reported", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(`# Title\n\n${paragraphs(1, 40)}\n`, LIST_PROPERTIES);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const run = await firstHit(t, async () => {
      const page = await probedPage(browser, pagePath);
      await page.keyboard.press("e");
      await drawn(page);
      await page.click('tr[data-okf-field="tags"] [data-okf-edit-cell="value"]', { position: { x: 8, y: 8 } });
      await page.focus(".okf-list-editor-item:nth-of-type(5) [data-okf-list-item-input]");
      // The editor that opened changed the height: its settling pass runs before the reader scrolls.
      await atRest(page);
      await drawn(page);
      await scrollAndSettle(page, 1_500);
      assert.equal((await focusedElement(page)).inWindow, false, "the reader scrolled the item out of the window");
      return keyInWindow(page, "Enter", 'tr[data-okf-field="summary"]');
    });
    assert.equal(await run.page.locator(".okf-list-editor-item").count(), 41, `an item was added: ${run.where}`);
    assert.equal((await focusedElement(run.page)).value, "", `the new item has the focus: ${run.where}`);
    await assertFocusKept(run);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-006#S2
test("an arrow key in a radio group taller than the window right after a height change shows the option and reports", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(RADIOS);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const run = await firstHit(t, async () => {
      const page = await probedPage(browser, pagePath);
      const { height, at } = await page.evaluate(() => {
        const options = Array.from(document.querySelectorAll<HTMLElement>(".myst-radio"));
        options[0]!.focus({ preventScroll: true });
        return {
          height: options[options.length - 1]!.getBoundingClientRect().bottom - options[0]!.getBoundingClientRect().top,
          at: window.scrollY + options[10]!.getBoundingClientRect().top,
        };
      });
      assert.ok(height > 600, `the group is taller than the window (${height})`);
      await scrollAndSettle(page, at);
      return keyInWindow(page, "ArrowDown");
    });
    assert.equal(await run.page.evaluate(() => Array.from(document.querySelectorAll(".myst-radio")).indexOf(document.activeElement!)), 1,
      `the next option has the focus: ${run.where}`);
    await assertFocusKept(run);
  } finally {
    await browser.close();
  }
});

/** Gives the code block the focus by a click, and remembers what took it. */
async function focusBlock(page: Page): Promise<void> {
  await page.click("pre");
  await atRest(page);
  assert.ok(await page.evaluate(() => {
    Object.assign(window, { __block: document.activeElement });
    return Boolean(document.activeElement!.closest("pre"));
  }), "the block has the focus");
}

const blockHasTheFocus = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement === (window as unknown as { __block: Element }).__block);

/** The block focused by a click, then the find bar on its match, far below. */
async function findFromBlock(page: Page): Promise<void> {
  await focusBlock(page);
  await findFor(page, "quagga");
  await settled(page);
}

/** After the find bar closed: the block has the focus again and the paragraph of the match is in the window. */
async function assertClosedAtTheMatch(page: Page, where: string): Promise<void> {
  const state = await page.evaluate(() => {
    const match = Array.from(document.querySelectorAll("p")).find((paragraph) => paragraph.textContent!.includes("quagga"))!;
    const box = match.getBoundingClientRect();
    return {
      barClosed: document.querySelector<HTMLElement>("[data-sphinx-preview-find]")!.hidden,
      matchInWindow: box.top >= 0 && box.bottom <= window.innerHeight,
      box: `${box.top} to ${box.bottom}`,
      y: window.scrollY,
    };
  });
  assert.ok(state.barClosed, `the find bar is closed: ${where}`);
  assert.ok(await blockHasTheFocus(page), `the block has the focus again: ${where}`);
  assert.ok(state.matchInWindow, `the match is in the window (${state.box}), the page at ${state.y}: ${where}`);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S1
test("Escape closes the find bar at its match: the block takes the focus back and the page does not move", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(FINDING);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const page = await probedPage(browser, pagePath);
    await findFromBlock(page);
    const before = await scrollY(page);
    assert.ok(before > 600, `the match is more than a window below the block (the page is at ${before})`);
    await page.keyboard.press("Escape");
    const after = await atRest(page);
    assert.ok(Math.abs(after - before) <= 1, `the page stays at ${before}, not ${after}`);
    await assertClosedAtTheMatch(page, `from ${before}`);
  } finally {
    await browser.close();
  }
});

/** The key came between the layout of the height change and its settling pass; no scroll is asked of it. */
function keyBeforeSettling(seen: ProbeEvent[]): boolean {
  const layoutAt = seen.findIndex((event) => event.kind === "layout");
  const keyAt = seen.findIndex((event, index) => index > layoutAt && event.kind === "key");
  return layoutAt >= 0 && seen[layoutAt]!.settlingPending > 0 && keyAt > layoutAt && seen[keyAt]!.settlingPending > 0
    && !seen.slice(layoutAt, keyAt).some((event) => event.kind === "settle-run");
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("Escape in the find bar right after a height change leaves the match in the window", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(FINDING);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    let run: Run | undefined;
    for (let attempt = 1; attempt <= 3 && !run; attempt += 1) {
      const page = await probedPage(browser, pagePath);
      await findFromBlock(page);
      const tried = await keyInWindow(page, "Escape");
      if (keyBeforeSettling(tried.seen)) run = tried;
      else {
        t.diagnostic(`missed the window: ${traceOf(tried.seen)}`);
        await page.close();
      }
    }
    assert.ok(run, "an attempt hit the window");
    assert.ok(run.hidden.lost > 0, `a paragraph above the reader was hidden (lost ${run.hidden.lost} px)`);
    await assertClosedAtTheMatch(run.page, traceOf(run.seen));
  } finally {
    await browser.close();
  }
});

/** A message of the host, addressed to the document the page shows. */
const fromHost = (page: Page, data: Record<string, unknown>): Promise<void> => page.evaluate((sent) => {
  const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
    .find((message) => message.type === "previewReady")!;
  window.dispatchEvent(new MessageEvent("message", {
    data: { documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...sent },
  }));
}, data);

for (const [name, close] of [
  ["Cancel", (page: Page) => page.click("[data-studio-dialog-buttons] button >> nth=0")],
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
  test(`a confirmation closed with ${name} gives the focus back to a block out of the window and the page does not move`, { timeout: 180_000 }, async (t) => {
    const pagePath = await buildPage(FINDING);
    const browser = await launch(t, BROWSER_ARGS);
    if (!browser) return;
    try {
      const page = await probedPage(browser, pagePath);
      await focusBlock(page);
      await scrollAndSettle(page, 1_500);
      await fromHost(page, { type: "previewConfirm", confirmId: "confirm-1", message: "Delete it?", confirmLabel: "Delete" });
      await page.waitForSelector("[data-studio-dialog]");
      const before = await atRest(page);
      await close(page);
      const after = await atRest(page);
      assert.equal(await page.locator("[data-studio-dialog]").count(), 0, "the confirmation is closed");
      assert.ok(await blockHasTheFocus(page), "the block has the focus again");
      assert.ok(Math.abs(after - before) <= 1, `the page stays at ${before}, not ${after}`);
    } finally {
      await browser.close();
    }
  });
}
