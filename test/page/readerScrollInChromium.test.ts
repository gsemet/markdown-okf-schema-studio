/**
 * Requirement tests, in Chromium on the real preview, of the scroll that comes in the one frame
 * between a height change and the page's settling pass for it (CR-532). The pass takes a scroll
 * caused by the layout back to the stored anchor; the reader's scroll made in that frame must not
 * be taken back and must be reported. A clamp, which the layout itself causes, is still taken as
 * the layout's. The test hits that frame on every run: the page holds its main thread for a bounded
 * time after the frame that lays out the change, while a real key press (Playwright) is sent.
 * Probe counters, added before the page loads, prove the run hit the window; a run that misses it
 * fails. Chromium is started with smooth scrolling off, so a key scroll is not animated on any
 * platform. Skipped, with a message, when no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1
 * (the `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import { TIMEOUT_MS, buildPage, drawn, launch, openPage } from "./chromiumPage";

/** Long enough to scroll (about 6 000 px for a 600 px window). */
const MARKDOWN = `# Title\n\n${Array.from({ length: 150 }, (_, index) => `Paragraph ${index + 1} of the document.`).join("\n\n")}\n`;
/** The main thread is held this long after the layout frame, while the key arrives. */
const HOLD_MS = 400;
/**
 * The reader's input. A key, not the wheel: Chromium does not hand a wheel from Playwright to the
 * page while its main thread is held (the command is answered after the hold, and the first frame
 * after it runs the settling pass before the wheel), while a key is handled before that frame.
 */
const KEY = "PageDown";
const START_SCROLL = 200;
/**
 * Chromium is started with smooth scrolling off. Where it is on by default (headless Chromium on
 * Linux), a key scroll is animated: the key is seen before the settling pass as here, but its first
 * scroll event comes a frame later, after the pass, so the one-frame window is missed. With it off
 * the key scroll is one step, whatever the platform, and the scroll event of the key comes before
 * the pass.
 */
const BROWSER_ARGS = ["--disable-smooth-scrolling"];
/** The window must not move by more than this between the frames of a page at rest. */
const REST_FRAMES = 12;

interface Posted {
  type: string;
  scrollTop?: number;
  line?: number;
  anchorLine?: number;
}

/** What the probe records in the page, in order. */
interface ProbeEvent {
  kind: "layout" | "hold-start" | "hold-end" | "key" | "scroll" | "settle-run";
  at: number;
  y: number;
  /** Settling passes (`stabilizeLayout`) asked for a frame and not run yet. */
  settlingPending: number;
}

interface Hidden {
  /** The height the document lost. */
  lost: number;
  /** How many messages the page had posted when the change was made. */
  postedBefore: number;
}

interface Probe {
  events: ProbeEvent[];
  hide(holdMs: number): Promise<Hidden>;
}

/**
 * The probe, installed before the page script runs. It wraps `requestAnimationFrame` to know when a
 * settling pass is pending (the page's `stabilizeLayout` asks for its frame by that name), and
 * listens to `keydown` and `scroll` first, in the capture phase, so it sees them before the page does.
 * `hide` hides a paragraph above the viewport, and, once the frame that lays the change out is done,
 * holds the main thread for `holdMs` in a timer of no delay, after calling `__held`, which the test
 * answers with the key.
 */
function installProbe(): void {
  const events: ProbeEvent[] = [];
  const settlingIds = new Set<number>();
  const original = window.requestAnimationFrame.bind(window);
  const originalCancel = window.cancelAnimationFrame.bind(window);
  const record = (kind: ProbeEvent["kind"]): void => {
    events.push({ kind, at: performance.now(), y: window.scrollY, settlingPending: settlingIds.size });
  };
  window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
    const settling = /stabilizeLayout/u.test(new Error().stack ?? "");
    const id: number = original((time) => {
      if (settling) {
        settlingIds.delete(id);
        record("settle-run");
      }
      callback(time);
    });
    if (settling) settlingIds.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id: number): void => {
    settlingIds.delete(id);
    originalCancel(id);
  };
  window.addEventListener("keydown", () => record("key"), { capture: true, passive: true });
  window.addEventListener("scroll", () => record("scroll"), { capture: true, passive: true });
  const probe: Probe = {
    events,
    hide: (holdMs) => new Promise<Hidden>((resolve) => {
      const content = document.querySelector("#sphinx-myst-preview-content")!;
      const paragraphs = Array.from(content.querySelectorAll<HTMLElement>("p"));
      // The last paragraph that is wholly above the viewport.
      const target = paragraphs.filter((paragraph) => paragraph.getBoundingClientRect().bottom < 0).pop() ?? paragraphs[0]!;
      const heightBefore = document.documentElement.scrollHeight;
      const postedBefore = (window as unknown as { __posted: unknown[] }).__posted.length;
      // Created after the page's own observer of the content, so it is told after it: the page has
      // asked for its settling pass by then.
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        record("layout");
        // The page tells the test at the end of this task, which is before the timer below runs: the
        // test's key then reaches the renderer while its main thread is held.
        if (holdMs > 0) void (window as unknown as { __held(): Promise<void> }).__held();
        setTimeout(() => {
          if (holdMs > 0) {
            record("hold-start");
            const end = performance.now() + holdMs;
            while (performance.now() < end) { /* the main thread is held */ }
            record("hold-end");
          }
          resolve({ lost: heightBefore - document.documentElement.scrollHeight, postedBefore });
        }, 0);
      });
      observer.observe(content);
      // In a frame callback: the layout comes after it in that frame, and so does the page's
      // observer. What the layout scrolls (a clamp) is then told in the next frame, before its callbacks.
      original(() => { target.hidden = true; });
    }),
  };
  Object.assign(window, { __probe: probe });
}

/** The probe's events as one line: the kind, the scroll position, the settling passes pending, and the time. */
const traceOf = (seen: ProbeEvent[]): string => seen.map((event) => `${event.kind}@${Math.round(event.y)}${
  event.settlingPending ? `+${event.settlingPending}pending` : ""}(${Math.round(event.at - seen[0]!.at)}ms)`).join(" ");

const events = (page: Page): Promise<ProbeEvent[]> => page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.events);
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

/** The reports of the reader's scroll the page posted after `from`: the host acts on these. */
const reports = (messages: Posted[], from: number): Posted[] => messages.slice(from)
  .filter((message) => (message.type === "previewScroll" || message.type === "previewState") && message.scrollTop !== undefined);

/**
 * Waits, with a deadline, for a report at `top` and answers it, or undefined when none comes. The
 * report of a scroll waits for a frame, and the state report is throttled.
 */
async function reportAt(page: Page, from: number, top: number): Promise<Posted | undefined> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const found = reports(await posted(page), from).find((message) => Math.abs(message.scrollTop! - top) <= 1);
    if (found || Date.now() > deadline) return found;
    await drawn(page);
  }
}

/** A tab on the document, the page scrolled to `top` and settled there, with the probe in place. */
async function settledAt(browser: NonNullable<Awaited<ReturnType<typeof launch>>>, pagePath: string, top: number | "end"): Promise<Page> {
  const page = await openPage(browser, pagePath, async (tab) => {
    await tab.addInitScript(installProbe);
  });
  await page.evaluate((to) => window.scrollTo({ top: to === "end" ? document.documentElement.scrollHeight : to, behavior: "instant" }), top);
  const at = await atRest(page);
  assert.ok(await reportAt(page, 0, at), "the page reports the scroll it starts from");
  await drawn(page);
  return page;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S4
// @tests_req SwRS-MDOKFSTUDIO-LIFE-108#S1
test("a key scroll made after a height change and before its settling pass is kept and reported", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(MARKDOWN);
  const browser = await launch(t, BROWSER_ARGS);
  if (!browser) return;
  try {
    const page = await settledAt(browser, pagePath, START_SCROLL);
    assert.equal(await scrollY(page), START_SCROLL);
    // The key is sent once the layout frame is done, while the page holds its main thread.
    let key: Promise<void> | undefined;
    await page.exposeFunction("__held", () => {
      key = page.keyboard.press(KEY);
    });
    const hidden = await page.evaluate((hold) => (window as unknown as { __probe: Probe }).__probe.hide(hold), HOLD_MS);
    await key;
    const rest = await atRest(page);
    const seen = await events(page);
    const trace = traceOf(seen);

    // Proof that the run hit the one-frame window: a settling pass was waiting for its frame when
    // the key and the scroll came, the key was seen first, and the pass ran after the scroll.
    const holdStart = seen.findIndex((event) => event.kind === "hold-start");
    const holdEnd = seen.findIndex((event) => event.kind === "hold-end");
    const keyAt = seen.findIndex((event) => event.kind === "key");
    const scrollAt = seen.findIndex((event, index) => event.kind === "scroll" && index > holdEnd);
    const settleAt = seen.findIndex((event, index) => event.kind === "settle-run" && index > holdEnd);
    assert.ok(hidden.lost > 0, `a paragraph above the reader was hidden (lost ${hidden.lost} px): ${trace}`);
    assert.ok(holdStart >= 0 && keyAt > holdStart, `the key reached the page after the hold started: ${trace}`);
    assert.ok(scrollAt > 0, `a scroll event came after the hold: ${trace}`);
    assert.ok(seen[scrollAt]!.settlingPending > 0, `a settling pass was pending when the scroll arrived: ${trace}`);
    assert.ok(keyAt < scrollAt, `the key was seen before the scroll: ${trace}`);
    assert.ok(settleAt > scrollAt, `the settling pass ran after the scroll: ${trace}`);

    // Rule (a): the position is the browser's, the content moved by the reader's scroll and the
    // lost height, and the page reported it.
    const browserAt = seen[scrollAt]!.y;
    assert.ok(browserAt > START_SCROLL, `the key scrolled the page: ${trace}`);
    const sent = reports(await posted(page), hidden.postedBefore);
    assert.ok(Math.abs(rest - browserAt) <= 1,
      `the page rests at the browser's position ${browserAt}, not ${rest}; ${sent.length} report(s) after the change: ${trace}`);
    const report = await reportAt(page, hidden.postedBefore, rest);
    assert.ok(report, `the page reported the scroll to ${rest}: ${JSON.stringify(reports(await posted(page), hidden.postedBefore))}`);

    // The line of that position: the one a scroll to the same place reports on the page as it is now.
    const from = (await posted(page)).length;
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await atRest(page);
    await reportAt(page, from, 0);
    const again = (await posted(page)).length;
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), rest);
    await atRest(page);
    const control = await reportAt(page, again, rest);
    assert.ok(control, "a plain scroll to the same place is reported");
    assert.equal(report.anchorLine, control.anchorLine, "the report carries the line of that position");
    assert.equal(report.line, control.line);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S4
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
