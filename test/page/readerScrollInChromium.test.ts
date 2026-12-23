/**
 * Requirement tests, in Chromium on the real preview, of the scroll that comes in the one frame
 * between a height change and the page's settling pass for it (CR-532). The pass takes a scroll
 * caused by the layout back to the stored anchor; the reader's scroll made in that frame must not
 * be taken back and must be reported. A clamp, which the layout itself causes, is still taken as
 * the layout's. The window and the proof that a run hit it are in scrollProbe.ts. Skipped, with a
 * message, when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job
 * runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { buildPage, drawn, launch } from "./chromiumPage";
import {
  BROWSER_ARGS, atRest, events, firstHit, hitWindow, keyInWindow, plainReportAt, posted, reportAt, reports, scrollY, settledAt,
  traceOf, type Probe, type ProbeEvent, type Run,
} from "./scrollProbe";

/** Long enough to scroll (about 6 000 px for a 600 px window). */
const MARKDOWN = `# Title\n\n${Array.from({ length: 150 }, (_, index) => `Paragraph ${index + 1} of the document.`).join("\n\n")}\n`;
/**
 * The reader's input. A key, not the wheel: Chromium does not hand a wheel from Playwright to the
 * page while its main thread is held (the command is answered after the hold, and the first frame
 * after it runs the settling pass before the wheel), while a key is handled before that frame.
 */
const KEY = "PageDown";
const START_SCROLL = 200;

/** One attempt at the window, on a new tab: the paragraph is hidden, the key sent, the page left to rest. */
async function keyAfterHeightChange(browser: NonNullable<Awaited<ReturnType<typeof launch>>>, pagePath: string): Promise<Run> {
  const page = await settledAt(browser, pagePath, START_SCROLL);
  assert.equal(await scrollY(page), START_SCROLL);
  return keyInWindow(page, KEY);
}

/** A prepared event of the probe, for the orders the shipped page cannot be made to give on demand. */
const prepared = (kind: ProbeEvent["kind"], y: number, at: number, settlingPending = 0): ProbeEvent => ({ kind, y, at, settlingPending });

test("the window is proven by the order of the events, not by the hold", () => {
  const start = [prepared("settle-run", 0, 0), prepared("scroll", 200, 100), prepared("layout", 200, 379, 1)];
  // The trace of the run that failed on CI (run 46893033237): the hold started after the pass.
  const late = [...start, prepared("key", 200, 382, 1), prepared("scroll", 725, 394, 1), prepared("settle-run", 725, 395),
    prepared("hold-start", 725, 398), prepared("hold-end", 725, 798)];
  assert.equal(hitWindow(late), late[4], "the failed CI trace hit the window");
  // Two passes asked for: one ran before the key's scroll, which still had the other one pending.
  const passFirst = [...start, prepared("key", 200, 382, 2), prepared("settle-run", 200, 390, 1), prepared("scroll", 725, 394, 1),
    prepared("settle-run", 725, 395)];
  assert.equal(hitWindow(passFirst), undefined, "a pass ran before the key's scroll");
  const noPass = [...start, prepared("key", 200, 382, 1), prepared("scroll", 725, 394, 1)];
  assert.equal(hitWindow(noPass), undefined, "no pass ran after the key's scroll");
  const noKey = [...start, prepared("scroll", 725, 394, 1), prepared("settle-run", 725, 395)];
  assert.equal(hitWindow(noKey), undefined, "no key reached the page");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-019#S1
test("a key scroll made after a height change and before its settling pass is kept and reported", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const { page, hidden, rest, scrolled, where } = await firstHit(t, () => keyAfterHeightChange(browser, pagePath));

    // Rule (a): the position is the browser's, the content moved by the reader's scroll and the
    // lost height, and the page reported it.
    const browserAt = scrolled.y;
    assert.ok(browserAt > START_SCROLL, `the key scrolled the page: ${where}`);
    const sent = reports(await posted(page), hidden.postedBefore);
    assert.ok(Math.abs(rest - browserAt) <= 1,
      `the page rests at the browser's position ${browserAt}, not ${rest}; ${sent.length} report(s) after the change: ${where}`);
    const report = await reportAt(page, hidden.postedBefore, rest);
    assert.ok(report, `the page reported the scroll to ${rest}: ${JSON.stringify(reports(await posted(page), hidden.postedBefore))}: ${where}`);

    // The line of that position: the one a scroll to the same place reports on the page as it is now.
    const control = await plainReportAt(page, rest);
    assert.ok(control, `a plain scroll to the same place is reported: ${where}`);
    assert.equal(report.anchorLine, control.anchorLine, `the report carries the line of that position: ${where}`);
    assert.equal(report.line, control.line, `the report carries the same line as a plain scroll: ${where}`);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a clamp caused by a height change, with no reader input, is not reported and keeps the anchor", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const page = await settledAt(browser, pagePath, "end");
    const before = await scrollY(page);
    const stored = reports(await posted(page), 0).pop();
    assert.ok(stored, "the page reported the end of the document");
    const hidden = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.hide(0));
    const rest = await atRest(page);
    await drawn(page);
    const seen = await events(page);
    const trace = traceOf(seen);

    // The change shortened the document under the scroll position: the browser clamped it, and the
    // scroll event came while the settling pass waited for its frame.
    assert.ok(hidden.lost > 0, `a paragraph above the reader was hidden (lost ${hidden.lost} px): ${trace}`);
    assert.ok(rest < before, `the browser clamped the scroll (${before} to ${rest}): ${trace}`);
    const layoutAt = seen.findIndex((event) => event.kind === "layout");
    const scrollAt = seen.findIndex((event, index) => event.kind === "scroll" && index > layoutAt);
    assert.ok(scrollAt >= 0 && seen[scrollAt]!.settlingPending > 0, `the clamp's scroll event came with a settling pass pending: ${trace}`);
    assert.ok(seen.some((event, index) => event.kind === "settle-run" && index > scrollAt), `the settling pass ran after the clamp's scroll: ${trace}`);
    assert.equal(seen.some((event) => event.kind === "key"), false, "no input was sent");

    // Today's behaviour, kept: nothing is reported, and the page rests at the end of the shorter document.
    const newReports = reports(await posted(page), hidden.postedBefore);
    assert.deepEqual(newReports.filter((message) => message.anchorLine !== stored.anchorLine), [],
      "no report with a new line after the change");
    const maximum = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    assert.ok(Math.abs(rest - maximum) <= 1, `the page rests at the new maximum ${maximum}, not ${rest}`);
  } finally {
    await browser.close();
  }
});
