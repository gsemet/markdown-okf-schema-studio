/**
 * What the Chromium tests of diagram elements share (CR 731, CR 733): the real page of the web host
 * with its diagrams drawn, the pointer over a drawn part, and a comment written on what it picks.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import type { Frame, Page } from "playwright-core";

import { appState, launchHost, openHostPage, startStudio } from "../host-web/hostPage";
import { hintOver, TIMEOUT_MS } from "./chromiumPage";

export const HOVER = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"hover\"]";
export const PICKED = "[data-okf-comment-pick-outline][data-okf-comment-pick-state=\"picked\"]";
export const COMMENT = "button[data-okf-comment-create=\"element\"]";
export const BOX = "[data-okf-comment-compose]";
export const POPOVER = "[data-okf-comment-popover]";
export const highlight = (id: string): string => `[data-okf-comment-element][data-okf-comment-thread="${id}"]`;

export interface Rect { left: number; top: number; width: number; height: number }
export type Drawn = Rect & { middle: { x: number; y: number } };
export const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))));

export async function hover(page: Page, frame: Frame, point: { x: number; y: number }): Promise<void> {
  // The preview opened on its own is the page itself: it has no frame element.
  const box = frame === page.mainFrame() ? { x: 0, y: 0 } : (await (await frame.frameElement()).boundingBox())!;
  await page.mouse.move(box.x + point.x, box.y + point.y);
  await settle(frame);
}

export async function click(page: Page, frame: Frame, point: { x: number; y: number }): Promise<void> {
  await hover(page, frame, point);
  await page.mouse.down();
  await page.mouse.up();
  await settle(frame);
}

export const count = (frame: Frame, selector: string): Promise<number> => frame.locator(selector).count();

export const rectsOf = (frame: Frame, selector: string): Promise<Rect[]> => frame.evaluate((wanted) =>
  [...document.querySelectorAll(wanted)].map((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }), selector);

/** One of the boxes of `selector` stands on the drawn part, within 1.5 CSS pixels. */
export async function stands(frame: Frame, selector: string, part: Rect, label: string): Promise<void> {
  const shown = await rectsOf(frame, selector);
  assert.ok(shown.some((one) => (["left", "top", "width", "height"] as const).every((side) => Math.abs(one[side] - part[side]) <= 1.5)),
    `${label}: drawn ${JSON.stringify(part)}, shown ${JSON.stringify(shown)}`);
}

export async function inHost(t: Parameters<typeof launchHost>[0], text: string, files: Record<string, string>, diagrams: number,
  run: (page: Page, frame: Frame) => Promise<void>, mode: "readonly" | "readwrite" = "readwrite"): Promise<void> {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text, mode, files: { "doc.md": text, ...files } });
      await frame.waitForFunction((wanted) => Array.from(document.querySelectorAll<HTMLImageElement>(".myst-diagram img"))
        .filter((image) => image.complete && image.naturalWidth > 0).length === wanted, diagrams, { timeout: TIMEOUT_MS });
      // The load hint of the toolbar starts two frames after the load and rolls up later: it moves the drawing.
      await settle(frame);
      await hintOver(frame);
      const places = (): Promise<string> => frame.evaluate(() => JSON.stringify(
        Array.from(document.querySelectorAll(".myst-diagram img"), (element) => element.getBoundingClientRect())));
      for (let step = 0, last = "", same = 0; step < 100 && same < 4; step += 1) {
        await frame.waitForTimeout(100);
        const now = await places();
        same = now === last ? same + 1 : 0;
        last = now;
      }
      await run(page, frame);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/** The document after the `changes`th change. */
export async function changed(page: Page, frame: Frame, changes: number): Promise<string> {
  for (let step = 0; step < 100; step += 1) {
    const heard = (await appState(page)).changes;
    if (heard.length >= changes) {
      await settle(frame);
      return heard[heard.length - 1]!;
    }
    await frame.waitForTimeout(100);
  }
  assert.fail(`no change ${changes}: ${await frame.evaluate(() => document.body.innerText.slice(0, 2000))}`);
}

export const evidence = async (frame: Frame, name: string): Promise<void> => {
  const directory = process.env.STUDIO_EVIDENCE_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, { recursive: true });
  await (await frame.frameElement()).screenshot({ path: path.join(directory, name) });
};

/** Picks at the middle of `part`, writes a comment by the button or the shortcut, and returns its thread id. */
export async function comment(page: Page, frame: Frame, part: Drawn, way: "button" | "shortcut", quote: string,
  changes: number, ids: Set<string>): Promise<string> {
  await click(page, frame, part.middle);
  assert.equal(await count(frame, COMMENT), 1, `${quote}: picked`);
  if (way === "button") await frame.click(COMMENT);
  else await frame.press("body", "Control+Alt+m");
  await frame.waitForSelector(BOX, { timeout: TIMEOUT_MS });
  assert.ok((await frame.innerText(BOX)).includes(quote), `the box quotes ${quote}: ${await frame.innerText(BOX)}`);
  await frame.fill(`${BOX} textarea`, `On ${quote}`);
  await frame.press(`${BOX} textarea`, "Control+Enter");
  const text = await changed(page, frame, changes);
  await frame.waitForSelector(BOX, { state: "detached", timeout: TIMEOUT_MS });
  const added = [...text.matchAll(/<!-- COMMENT:(t_\w+):start -->/gu)].map((match) => match[1]!).find((id) => !ids.has(id));
  assert.ok(added, `${quote}: a thread was written`);
  ids.add(added);
  await frame.waitForSelector(highlight(added), { timeout: TIMEOUT_MS });
  await settle(frame);
  return added;
}

/** The popover of the open thread shows what was written, then closes. */
export async function opens(frame: Frame, body: string): Promise<void> {
  await frame.waitForSelector(POPOVER, { timeout: TIMEOUT_MS });
  assert.ok((await frame.innerText(POPOVER)).includes(body), body);
  await frame.press("body", "Escape");
  await frame.waitForSelector(POPOVER, { state: "detached", timeout: TIMEOUT_MS });
}

/** The page answers each include with the file of that name, as the host does. */
export const answerIncludes = (files: Readonly<Record<string, string>>) => async (page: Page): Promise<void> => {
  await page.addInitScript((known) => {
    document.addEventListener("studio:plantuml-file-request", (event) => {
      const { detail } = event as CustomEvent<{ accepted: boolean; request: { path: string }; respond(answer: unknown): void }>;
      detail.accepted = true;
      const text = known[detail.request.path];
      detail.respond(text === undefined ? { ok: false, reason: `no ${detail.request.path}` }
        : { ok: true, id: detail.request.path, text });
    });
  }, files);
};

/** What the preview opened on its own posted to its host. */
export interface Posted { type: string; [field: string]: unknown }

export const posted = (page: Page): Promise<Posted[]> => page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

/** Sends the preview opened on its own a message of the host about the document it shows. */
export async function answer(page: Page, type: string, fields: Record<string, unknown>): Promise<void> {
  const ready = (await posted(page)).find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type, documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId, ...fields,
  });
}
