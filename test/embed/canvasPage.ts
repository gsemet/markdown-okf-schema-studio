/**
 * What the browser tests of the Copilot canvas share: the workspace they open and the gestures of a writer
 * in the Studio frame of the canvas page.
 */
import * as assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { setTimeout } from "node:timers/promises";

import type { Frame, Page } from "playwright-core";

export const TEXT = "# Canvas document\n\nFirst paragraph.\n\nSecond paragraph.\n\n![Sample image](images/pixel.png)\n\n```{vega-lite} chart.vl.json\n```\n";
export const PIXEL_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
export const chart = (value: number): string => JSON.stringify({
  data: { values: [{ label: "One", value }] }, mark: "bar",
  encoding: { x: { field: "label", type: "nominal" }, y: { field: "value", type: "quantitative" } },
});
export const BOX = "textarea[aria-label='Raw Markdown block']";
export const COMMENT_BOX = "[data-okf-comment-compose-input]";
export const REPLY_BOX = "[data-okf-comment-reply-input]";

/** Waits until the file holds `text`, and returns what it holds. */
export async function saved(file: string, text: string): Promise<string> {
  for (let attempt = 0; attempt < 160; attempt += 1) {
    try {
      const disk = await fs.readFile(file, "utf8");
      if (disk.includes(text)) return disk;
    } catch (error) {
      // The recoverable rename/create save briefly leaves the path absent.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await setTimeout(50);
  }
  assert.fail(`The saved document did not contain ${JSON.stringify(text)}.`);
}

/** The Studio frame of the canvas page, once it shows the heading `heading`. */
export async function studioFrame(page: Page, heading = "Canvas document"): Promise<Frame> {
  await page.waitForSelector("#studio iframe");
  const frame = page.frames().find((frame) => frame.parentFrame() === page.mainFrame())!;
  await frame.waitForSelector(`h1:has-text('${heading}')`);
  return frame;
}

/** Turns the edit mode on and types `text` in the box of the block that reads `passage`. */
export async function edit(frame: Frame, text: string, passage = "First paragraph."): Promise<void> {
  await frame.click("h1");
  await frame.press("body", "e");
  await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
  await frame.click(`p:has-text('${passage}')`);
  await frame.waitForSelector(BOX);
  await frame.fill(BOX, text);
}

/** Selects the paragraph or heading that reads `passage` and types `body` in the box of a new comment on it. */
export async function compose(frame: Frame, passage: string, body: string): Promise<void> {
  await frame.evaluate((wanted) => {
    const element = [...document.querySelectorAll("p, h1")].find((element) => element.textContent === wanted)!;
    element.scrollIntoView({ block: "center" });
    const range = document.createRange();
    range.selectNodeContents(element);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, passage);
  await frame.click("[data-okf-comment-create]");
  await frame.fill(COMMENT_BOX, body);
}

/** Waits until the field `selector` is shown with `value`, across a replaced page. */
export async function shows(frame: Frame, selector: string, value: string): Promise<void> {
  await frame.waitForFunction(
    ([selector, value]) => document.querySelector<HTMLTextAreaElement>(selector!)?.value === value,
    [selector, value], { timeout: 20_000 },
  );
}
