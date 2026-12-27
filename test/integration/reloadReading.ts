/**
 * The reading state of the side preview across a real window reload: a longer document, scrolled and
 * with a section opened by a click, comes back at its place with the section open. Part of the reload
 * campaign, whose window has no test extension host: the page is read by its frames.
 */
import * as assert from "node:assert/strict";
import type { Frame, Page } from "playwright-core";

import { openFile, palette, reload, wait } from "./reloadPair";

export const READING_RELOAD_FILE = "reload-reading.md";

const paragraphs = (from: number, to: number): string =>
  Array.from({ length: to - from + 1 }, (_, at) => `Reading paragraph ${from + at}.`).join("\n\n");

export const READING_RELOAD_CONTENT =
  `# Reading\n\n${paragraphs(1, 30)}\n\n\`\`\`{dropdown} Folded section\nHidden words.\n\`\`\`\n\n${paragraphs(31, 90)}\n`;

async function readingFrame(page: Page, previousNonce?: string): Promise<Frame> {
  let found: Frame | undefined;
  await wait("the preview of the reading document", async () => {
    for (const candidate of page.frames()) {
      if (await candidate.locator("#sphinx-myst-preview-content").count() === 0) continue;
      const identity = await candidate.evaluate(() => ({
        documentId: document.documentElement.getAttribute("data-sphinx-preview-document-id"),
        nonce: document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce,
      }));
      if (!identity.documentId?.endsWith(`/${READING_RELOAD_FILE}`) || !identity.nonce || identity.nonce === previousNonce) continue;
      if (!await (await candidate.frameElement()).isVisible()) continue;
      found = candidate;
      return true;
    }
    return false;
  });
  return found!;
}

const sectionOpen = (frame: Frame): Promise<boolean> =>
  frame.locator("details", { hasText: "Folded section" }).evaluate((element) => (element as HTMLDetailsElement).open);

// @accepts_req StRS-MDOKFSTUDIO-WORK-006#S1
export async function checkReadingStateOverReload(page: Page, step: (name: string) => void): Promise<void> {
  step("reading state: a longer document in the side preview");
  await palette(page, "View: Close All Editors");
  await openFile(page, READING_RELOAD_FILE);
  await palette(page, "Markdown OKF-Schema Studio: Open Preview to Side");
  let frame = await readingFrame(page);
  await frame.locator("summary", { hasText: "Folded section" }).click();
  await wait("the section open", () => sectionOpen(frame));
  const box = await (await frame.frameElement()).boundingBox();
  assert.ok(box, "the preview has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 900);
  await wait("the page scrolled", async () => await frame.evaluate(() => window.scrollY) > 600);
  // The page saves its state and the text editor comes to rest.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const place = await frame.evaluate(() => window.scrollY);
  const nonce = await frame.evaluate(() => document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce);

  step("reading state: reloading the window");
  await reload(page, "the reading state");
  frame = await readingFrame(page, nonce);
  await wait("the section open after the reload", () => sectionOpen(frame));
  await wait("the page back at its place", async () => Math.abs(await frame.evaluate(() => window.scrollY) - place) < 60);
  console.log(`PASS reading state over a reload: scrolled ${place}, now ${await frame.evaluate(() => window.scrollY)}, section open`);
}
