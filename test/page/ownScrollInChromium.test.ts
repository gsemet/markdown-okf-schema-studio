/**
 * Requirement tests, in Chromium on the real preview, of the scrolls the page makes on purpose right
 * after a height change (CR 675): the find bar moving to a match, a match in a folded section, and a
 * heading picked in the contents column. The settling pass of the height change must not take them
 * back. The window and the proof that a run hit it are in scrollProbe.ts. Skipped, with a message,
 * when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs it with
 * it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Browser, Page } from "playwright-core";

import { buildPage, drawn, launch } from "./chromiumPage";
import {
  BROWSER_ARGS, atRest, events, firstHit, keyInWindow, plainReportAt, posted, probedPage, reportAt, reports, settled, settledAt,
  traceOf, type Probe, type Run,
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
