/** What the walks of the editing use cases share: the writer's steps and what they check after them. */
import * as assert from "node:assert/strict";

import { hintOver } from "../page/chromiumPage";
import { TIMEOUT_MS, until, type Walk } from "./bench";

export const CONTENT = "#sphinx-myst-preview-content";
export const EDITOR = "[data-sphinx-preview-block-editor] textarea";
export const DONE = "button[aria-label='Done editing']";
export const MOD = process.platform === "darwin" ? "Meta" : "Control";
export const END = process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End";

export const lines = (...text: string[]): string => text.join("\n");

export async function expectDocument(walk: Walk, expected: string, what: string): Promise<void> {
  await until(what, () => walk.documentText() === expected)
    .catch(() => assert.equal(walk.documentText(), expected, what));
}

export const present = (walk: Walk, selector: string): Promise<number> => walk.page.locator(selector).count();

export const gone = (walk: Walk, selector: string): Promise<void> =>
  until(`no ${selector} left`, async () => await present(walk, selector) === 0);

export const shows = (walk: Walk, selector: string, text: string): Promise<void> =>
  walk.page.locator(`${CONTENT} ${selector}`, { hasText: text }).first().waitFor({ timeout: TIMEOUT_MS });

export const editToggle = (walk: Walk) => walk.page.locator("[data-sphinx-preview-edit-toggle]");

export const editMode = (walk: Walk): Promise<string | null> =>
  walk.page.locator("html").getAttribute("data-sphinx-preview-edit-mode");

/** The writer clicks the Edit button, and the preview takes the other mode. */
export async function clickEdit(walk: Walk): Promise<void> {
  await hintOver(walk.page);
  const next = (await editMode(walk)) === "on" ? "off" : "on";
  await editToggle(walk).click();
  await until(`edit mode ${next}`, async () => await editMode(walk) === next);
}

/** The text box of the open editor, once it holds the caret. */
export async function editorOpen(walk: Walk): Promise<void> {
  await walk.page.locator(EDITOR).waitFor({ timeout: TIMEOUT_MS });
  await until("the caret in the editor", () =>
    walk.page.evaluate((selector) => document.activeElement === document.querySelector(selector), EDITOR));
}

/** The writer clicks a block, then puts the caret at the end of its text. */
export async function openBlock(walk: Walk, selector: string, text: string): Promise<void> {
  await walk.page.locator(`${CONTENT} ${selector}`, { hasText: text }).first().click();
  await editorOpen(walk);
  await walk.page.keyboard.press(END);
}

export async function done(walk: Walk): Promise<void> {
  await walk.page.locator(DONE).click();
  await gone(walk, EDITOR);
}
