/**
 * The shared part of the Chromium tests of the grips of a comment on text (CR 629): a page of a
 * Markdown source with its threads shown as the host posts them, the grips and the highlight as the
 * page draws them, the point of a character for the pointer, and what the page posted and was told.
 */
import type { Browser, Page } from "playwright-core";

import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, drawn, openPage, TIMEOUT_MS } from "./chromiumPage";

export const start = (id: string): string => `<!-- COMMENT:${id}:start -->`;
export const end = (id: string): string => `<!-- COMMENT:${id}:end -->`;
/** `words` between the two markers of thread `id`. */
export const around = (id: string, words: string): string => `${start(id)}${words}${end(id)}`;
/** The thread block of `id`, with one message of `body`. */
export const thread = (id: string, body: string): string => `<!-- COMMENT:${id}:thread\n`
  + `<comment id="c_${id}" name="Ada" date="2026-12-09T09:29:45.615Z">\n${body}\n</comment>\n-->\n`;

export interface Posted { type: string; threadId?: string; target?: { kind: string; selection: Record<string, unknown> } }

/** A page of `source` with its threads shown. */
export async function pageWithThreads(browser: Browser, source: string, expectMarks = true): Promise<Page> {
  const page = await openPage(browser, await buildPage(source));
  await postThreads(page, source, expectMarks);
  return page;
}

/** The host posts the threads of `source`. */
export async function postThreads(page: Page, source: string, expectMarks = true): Promise<void> {
  const ready = (await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted))
    .find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
    threads: await postedDocumentThreads(source),
  });
  if (expectMarks) await page.waitForSelector("mark[data-okf-comment-thread]", { timeout: TIMEOUT_MS });
  await drawn(page);
}

/** What the host sends to the page. */
export async function hostSays(page: Page, message: Record<string, unknown>): Promise<void> {
  const ready = (await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted))
    .find((posted) => posted.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...message,
  });
  await drawn(page);
}

/** The grips on the page: their end, and the point of their middle. */
export const grips = (page: Page): Promise<Array<{ end: string; x: number; y: number; height: number }>> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-okf-comment-text-grip]")].map((grip) => {
    const rect = grip.getBoundingClientRect();
    return { end: grip.getAttribute("data-okf-comment-text-grip")!, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, height: rect.height };
  }));

/** The words highlighted for thread `id`, in the order of the page. */
export const highlighted = (page: Page, id: string): Promise<string> =>
  page.evaluate((thread) => [...document.querySelectorAll(`[data-okf-comment-thread="${thread}"]`)]
    .map((mark) => (mark.tagName === "IMG" ? "￼" : mark.textContent)).join(""), id);

/** The messages the page posted of a type. */
export const posted = (page: Page, type: string): Promise<Posted[]> =>
  page.evaluate((wanted) => (window as unknown as { __posted: Posted[] }).__posted.filter((message) => message.type === wanted), type);

/**
 * The point where the pointer is closest to the boundary before the character at `offset` of the text of
 * the first element that matches `selector` (its own text nodes, in order; an image counts for none).
 */
export const boundary = (page: Page, selector: string, offset: number): Promise<{ x: number; y: number }> =>
  page.evaluate(({ selector: wanted, offset: at }) => {
    const block = document.querySelector(wanted)!;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
    const range = document.createRange();
    let seen = 0;
    for (const [index, node] of nodes.entries()) {
      const last = index === nodes.length - 1;
      if (at < seen + node.length || (last && at === seen + node.length)) {
        const inside = at - seen;
        const left = inside < node.length;
        range.setStart(node, left ? inside : inside - 1);
        range.setEnd(node, left ? inside + 1 : inside);
        const rect = range.getBoundingClientRect();
        return { x: left ? rect.left + 0.5 : rect.right - 0.5, y: rect.top + rect.height / 2 };
      }
      seen += node.length;
    }
    throw new Error(`no character at ${at}`);
  }, { selector, offset });

/** Presses the grip of `end`, drags it to `to` (a point) and releases, or leaves the button down. */
export async function dragGrip(page: Page, end: "start" | "end", to: { x: number; y: number }, release = true, id = "t_1"): Promise<void> {
  // Several threads can show grips: the one at the edge of the highlight of `id`.
  const edge = await page.evaluate(({ thread, side }) => {
    const marks = [...document.querySelectorAll(`[data-okf-comment-thread="${thread}"]`)];
    const rects = marks.flatMap((mark) => [...mark.getClientRects()]);
    return side === "start" ? { x: Math.min(...rects.map((rect) => rect.left)) } : { x: Math.max(...rects.map((rect) => rect.right)) };
  }, { thread: id, side: end });
  const grip = (await grips(page)).filter((one) => one.end === end).sort((one, other) => Math.abs(one.x - edge.x) - Math.abs(other.x - edge.x))[0]!;
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move((grip.x + to.x) / 2, (grip.y + to.y) / 2, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 3 });
  await drawn(page);
  if (release) {
    await page.mouse.up();
    await drawn(page);
  }
}
