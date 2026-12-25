/**
 * Writing a built preview page as a file and waiting in it, for the tests that open the file in
 * Chromium. A wait that fails says what the page held.
 */
import * as fs from "node:fs";

import type { Page } from "playwright-core";

/** How long the page has to answer the question about its state, once its wait has failed. */
const STATE_TIMEOUT_MS = 5_000;

/**
 * Writes a built page with a byte order mark. A built page declares no charset (the product hands it
 * over as a string or with the charset in a header), so Chromium guesses the encoding of a file page
 * from what it read first: a first read with no non-ASCII byte gives windows-1252, which the page
 * script inherits. A regular expression of the script is then invalid, and no line of the script runs.
 */
export function writePageFile(pagePath: string, html: string): void {
  fs.writeFileSync(pagePath, `\uFEFF${html}`);
}

/** What {@link watchPage} heard, per page. */
const watched = new WeakMap<Page, readonly string[]>();

/** The errors and console messages of the page, collected from this call on: call it before `goto`. */
export function watchPage(page: Page): readonly string[] {
  const heard: string[] = [];
  watched.set(page, heard);
  page.on("pageerror", (error) => heard.push(`error: ${error.message}`));
  page.on("console", (message) => heard.push(`console ${message.type()}: ${message.text()}`));
  return heard;
}

/** The result of a wait in the page; when it fails, the failure also says what the page held. */
export async function withPageState<Result>(page: Page, wait: Promise<Result>): Promise<Result> {
  try {
    return await wait;
  } catch (error) {
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n`
      + `The page held: ${JSON.stringify({ ...await loadState(page), heard: watched.get(page) ?? "not watched" })}`);
  }
}

/** Waits for the page script to set the width mode; on a timeout, fails with the state of the page. */
export async function waitForWidthMode(page: Page, mode: "auto" | "margin", timeout = 30_000): Promise<void> {
  await withPageState(page, page.waitForFunction(
    (wanted) => document.documentElement.getAttribute("data-sphinx-preview-width") === wanted, mode, { timeout }));
}

/** The load state, encoding, width attribute and figure states of the page, or why it could not be asked. */
async function loadState(page: Page): Promise<object> {
  let timer: NodeJS.Timeout | undefined;
  const silent = new Promise<object>((resolve) => {
    timer = setTimeout(() => resolve({ unasked: `no answer within ${STATE_TIMEOUT_MS} ms` }), STATE_TIMEOUT_MS);
  });
  const asked = page.evaluate(() => ({
    readyState: document.readyState,
    characterSet: document.characterSet,
    widthAttribute: document.documentElement.getAttribute("data-sphinx-preview-width"),
    figures: [...document.querySelectorAll("[data-render-state]")]
      .map((figure) => `${figure.className}: ${figure.getAttribute("data-render-state")}`),
  })).catch((error: unknown) => ({ unasked: String(error) }));
  try {
    return await Promise.race([asked, silent]);
  } finally {
    clearTimeout(timer);
  }
}
