/**
 * The shared probe of the Chromium tests of the one frame between a height change and the page's
 * settling pass for it (CR-532, CR 675). To widen that frame, the page holds its main thread for a
 * bounded time after the frame that lays out the change, while a real key press (Playwright) is
 * sent; a press on an element is made instead by the probe itself, in the observer callback of that
 * frame. The hold does not decide the proof: on a slow machine the key can come before it starts.
 * Probe events, recorded from before the page loads, prove by their order that a run hit the window
 * (`hitWindow`); a run that misses it is repeated, and the test fails when every attempt misses.
 */
import * as assert from "node:assert/strict";
import type { TestContext } from "node:test";

import type { Browser, Page } from "playwright-core";

import { TIMEOUT_MS, drawn, openPage } from "./chromiumPage";

/** The main thread is held this long after the layout frame, to widen the window the key must hit. */
const HOLD_MS = 400;
/** The runs of a key case before it fails for never hitting the window. */
const ATTEMPTS = 3;
/**
 * Chromium is started with smooth scrolling off. Where it is on by default (headless Chromium on
 * Linux), a key scroll is animated: the key is seen before the settling pass as here, but its first
 * scroll event comes a frame later, after the pass, so the one-frame window is missed. With it off
 * the key scroll is one step, whatever the platform, and the scroll event of the key comes before
 * the pass.
 */
export const BROWSER_ARGS = ["--disable-smooth-scrolling"];
/** The window must not move by more than this between the frames of a page at rest. */
const REST_FRAMES = 12;

export interface Posted {
  type: string;
  scrollTop?: number;
  line?: number;
  anchorLine?: number;
}

/** What the probe records in the page, in order. */
export interface ProbeEvent {
  kind: "layout" | "hold-start" | "hold-end" | "key" | "click" | "scroll" | "settle-run";
  at: number;
  y: number;
  /** Settling passes (`stabilizeLayout`) asked for a frame and not run yet. */
  settlingPending: number;
}

export interface Hidden {
  /** The height the document lost. */
  lost: number;
  /** How many messages the page had posted when the change was made. */
  postedBefore: number;
}

export interface Probe {
  events: ProbeEvent[];
  /**
   * Hides a paragraph above the viewport. `holdMs` above 0: the test is asked for its key and the
   * main thread is held. `press`: that element is pressed in the frame that lays the change out.
   * `candidates`: what can be hidden in the content, paragraphs unless a test has none above the reader.
   */
  hide(holdMs: number, press?: string, candidates?: string): Promise<Hidden>;
}

/**
 * The probe, installed before the page script runs. It wraps `requestAnimationFrame` to know when a
 * settling pass is pending (the page's `stabilizeLayout` asks for its frame by that name), and
 * listens to `keydown`, `click` and `scroll` first, in the capture phase, so it sees them before the
 * page does. `hide` hides a paragraph above the viewport, and, once the frame that lays the change
 * out is done, calls `__held`, which the test answers with the key, and holds the main thread for
 * `holdMs` in a timer of no delay. The hold widens the window but does not decide the proof: the key
 * can reach the page, and even its scroll can come, before the timer runs.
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
  window.addEventListener("click", () => record("click"), { capture: true, passive: true });
  window.addEventListener("scroll", () => record("scroll"), { capture: true, passive: true });
  const probe: Probe = {
    events,
    hide: (holdMs, press, candidates = "p") => new Promise<Hidden>((resolve) => {
      const content = document.querySelector("#sphinx-myst-preview-content")!;
      const paragraphs = Array.from(content.querySelectorAll<HTMLElement>(candidates));
      // The last paragraph that is wholly above the viewport.
      const target = paragraphs.filter((paragraph) => paragraph.getBoundingClientRect().bottom < 0).pop() ?? paragraphs[0]!;
      const heightBefore = document.documentElement.scrollHeight;
      const postedBefore = (window as unknown as { __posted: unknown[] }).__posted.length;
      // Created after the page's own observer of the content, so it is told after it: the page has
      // asked for its settling pass by then.
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        record("layout");
        if (press) document.querySelector<HTMLElement>(press)!.click();
        // The test is told now and answers with the key, which most often reaches the renderer while
        // its main thread is held by the timer below. A late timer lets the key come first: the order
        // of the events, not the hold, says whether the run hit the window.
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
export const traceOf = (seen: ProbeEvent[]): string => seen.map((event) => `${event.kind}@${Math.round(event.y)}${
  event.settlingPending ? `+${event.settlingPending}pending` : ""}(${Math.round(event.at - seen[0]!.at)}ms)`).join(" ");

/**
 * The key's scroll event when the run hit the one-frame window, else undefined: the window was
 * missed. Read from the order of the events: the layout of the height change with a settling pass
 * pending, then the key, then the first scroll after it with a pass still pending, then the first
 * pass since the layout. The hold is not read.
 */
export function hitWindow(seen: ProbeEvent[]): ProbeEvent | undefined {
  const next = (kind: ProbeEvent["kind"], from: number): number => seen.findIndex((event, index) => index > from && event.kind === kind);
  const layoutAt = next("layout", -1);
  if (layoutAt < 0 || seen[layoutAt]!.settlingPending === 0) return undefined;
  const keyAt = next("key", layoutAt);
  if (keyAt < 0) return undefined;
  const scrollAt = next("scroll", keyAt);
  if (scrollAt < 0 || seen[scrollAt]!.settlingPending === 0) return undefined;
  // A pass that ran between the layout and the scroll is a missed window too.
  return next("settle-run", layoutAt) > scrollAt ? seen[scrollAt] : undefined;
}

export const events = (page: Page): Promise<ProbeEvent[]> => page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.events);
export const posted = (page: Page): Promise<Posted[]> => page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);
export const scrollY = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

/** Waits, with a deadline, for frames in which the window does not move: the page is at rest. */
export const atRest = (page: Page): Promise<number> => page.evaluate(([frames, deadline]) => new Promise<number>((resolve, reject) => {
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
export const reports = (messages: Posted[], from: number): Posted[] => messages.slice(from)
  .filter((message) => (message.type === "previewScroll" || message.type === "previewState") && message.scrollTop !== undefined);

/**
 * Waits, with a deadline, for a report at `top` and answers it, or undefined when none comes. The
 * report of a scroll waits for a frame, and the state report is throttled.
 */
export async function reportAt(page: Page, from: number, top: number): Promise<Posted | undefined> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const found = reports(await posted(page), from).find((message) => Math.abs(message.scrollTop! - top) <= 1);
    if (found || Date.now() > deadline) return found;
    await drawn(page);
  }
}

/** A tab on the document with the probe in place. */
export const probedPage = (browser: Browser, pagePath: string): Promise<Page> =>
  openPage(browser, pagePath, async (tab) => {
    await tab.addInitScript(installProbe);
  });

/** Waits for the page at rest where it is, its position reported: what a run starts from. */
export async function settled(page: Page): Promise<number> {
  const at = await atRest(page);
  assert.ok(await reportAt(page, 0, at), "the page reports the scroll it starts from");
  await drawn(page);
  return at;
}

/** A tab on the document, the page scrolled to `top` and settled there, with the probe in place. */
export async function settledAt(browser: Browser, pagePath: string, top: number | "end"): Promise<Page> {
  const page = await probedPage(browser, pagePath);
  await page.evaluate((to) => window.scrollTo({ top: to === "end" ? document.documentElement.scrollHeight : to, behavior: "instant" }), top);
  await settled(page);
  return page;
}

export interface Run {
  page: Page;
  hidden: Hidden;
  /** Where the window came to rest. */
  rest: number;
  seen: ProbeEvent[];
}

/** Hides a paragraph, sends `key` while the page holds its main thread, and lets the page come to rest. */
export async function keyInWindow(page: Page, key: string, candidates?: string): Promise<Run> {
  // The key is sent once the layout frame is done.
  let pressed: Promise<void> | undefined;
  await page.exposeFunction("__held", () => {
    pressed = page.keyboard.press(key);
  });
  const hidden = await page.evaluate(([hold, hideable]) => (window as unknown as { __probe: Probe }).__probe
    .hide(hold, undefined, hideable ?? undefined), [HOLD_MS, candidates ?? null] as const);
  await pressed;
  const rest = await atRest(page);
  return { page, hidden, rest, seen: await events(page) };
}

/**
 * The first of `ATTEMPTS` runs that hit the one-frame window (`hitWindow`), with its trace; a run
 * that missed it is repeated, and what the page must do is checked on the one that hit.
 */
export async function firstHit(t: TestContext, attempted: () => Promise<Run>): Promise<Run & { scrolled: ProbeEvent; where: string }> {
  const missed: string[] = [];
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const run = await attempted();
    const where = `attempt ${attempt}/${ATTEMPTS}: ${traceOf(run.seen)}`;
    assert.ok(run.hidden.lost > 0, `a paragraph above the reader was hidden (lost ${run.hidden.lost} px): ${where}`);
    const scrolled = hitWindow(run.seen);
    if (scrolled) return { ...run, scrolled, where };
    missed.push(where);
    // Written now: a later attempt that times out or throws must not lose this trace.
    t.diagnostic(`missed the window, ${where}`);
    await run.page.close();
  }
  return assert.fail(`every attempt missed the window:\n${missed.join("\n")}`);
}

/**
 * The report a plain scroll to `top` makes on the page as it is now: the lines a report of a kept
 * scroll to the same place must carry.
 */
export async function plainReportAt(page: Page, top: number): Promise<Posted | undefined> {
  const from = (await posted(page)).length;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await atRest(page);
  await reportAt(page, from, 0);
  const again = (await posted(page)).length;
  await page.evaluate((to) => window.scrollTo({ top: to, behavior: "instant" }), top);
  await atRest(page);
  return reportAt(page, again, top);
}
