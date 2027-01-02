/**
 * What the acceptance files of the preview use cases share: the page of the active preview, read and
 * acted on as a reader does, the text editor beside it, and the run of one path after the other.
 */
import * as assert from "node:assert/strict";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import { webviewFrames } from "../../shared/webviewFrames";
import { waitFor, withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { windowFocusReport } from "../windowFocus";
import { previewState, renderTrace, waitForState } from "./support";

export const CONTENT = "#sphinx-myst-preview-content";

/** Runs `read` on the page of the active preview; a page that is replaced meanwhile is read again. */
export const inPreview = <T>(page: Page, read: (frame: Frame) => Promise<T>): Promise<T> => withCurrentFrame(page, read);

/** Reads the page until `done` accepts what `read` returns, and returns it. */
export const untilPreview = <T>(
  page: Page, description: string, read: (frame: Frame) => Promise<T>, done: (value: T) => boolean,
): Promise<T> => waitForState(description, () => inPreview(page, read), done, 30_000);

/**
 * Runs `read` on the page the reader sees, whatever render it holds: after a failed render the page
 * stays on the last good version, which the host has left behind.
 */
export async function inShownPreview<T>(page: Page, read: (frame: Frame) => Promise<T>): Promise<T> {
  let result: { value: T } | undefined;
  await waitFor("a visible preview page", async () => {
    for (const frame of webviewFrames(page.frames())) {
      try {
        if (await frame.locator(CONTENT).count() === 0 || !await (await frame.frameElement()).isVisible()) continue;
        result = { value: await read(frame) };
        return true;
      } catch (error) {
        // A frame that goes away while it is read is not the page.
        if (!/detach|destroyed|cannot find context/iu.test(String(error))) throw error;
      }
    }
    return false;
  });
  return result!.value;
}

export const contentOf = (frame: Frame): Promise<string> => frame.locator(CONTENT).innerText();
export const statusOf = (frame: Frame): Promise<string> =>
  frame.locator("[data-sphinx-preview-status] > strong").first().textContent().then((text) => text ?? "");

export const showsText = (page: Page, text: string): Promise<string> =>
  untilPreview(page, `the page to show ${text}`, contentOf, (content) => content.includes(text));

/** The cursor at the start of a line (1-based) of the text editor in the first column, which holds the keyboard. */
export async function typeAt(page: Page, document: vscode.TextDocument, line: number): Promise<void> {
  const at = new vscode.Position(line - 1, 0);
  const ask = async (): Promise<void> => {
    const editor = await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    editor.selection = new vscode.Selection(at, at);
    editor.revealRange(new vscode.Range(at, at));
    await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
  };
  await ask();
  // A preview that has just opened reports its focus 250 ms late and takes the keyboard back:
  // ask again until the editor has held it for longer than that.
  let since: number | undefined;
  try {
    await waitFor("the text editor to hold the keyboard", async () => {
      const held = vscode.window.tabGroups.activeTabGroup.viewColumn === vscode.ViewColumn.One
        && await page.evaluate(() => globalThis.document.activeElement?.closest(".monaco-editor") != null);
      if (!held) {
        since = undefined;
        await ask();
        return false;
      }
      since ??= Date.now();
      return Date.now() - since >= 500;
    });
  } catch (error) {
    const report = await windowFocusReport(page).catch((failure: unknown) => `no focus report: ${String(failure)}`);
    throw new Error(`${String(error)} ${report}`);
  }
}

export type Path = readonly [name: string, walk: (page: Page) => Promise<void>];

/**
 * Runs each path, one after the other, and fails with every path that failed.
 * `STUDIO_ACCEPTANCE_PATHS` (comma separated name prefixes) runs a part of them.
 */
export async function runPaths(page: Page, paths: readonly Path[]): Promise<void> {
  const only = process.env.STUDIO_ACCEPTANCE_PATHS?.split(",");
  const failed: string[] = [];
  for (const [name, walk] of paths) {
    if (only && !only.some((wanted) => name.startsWith(wanted))) continue;
    try {
      await step(name, () => walk(page));
    } catch (error) {
      failed.push(`${name}: ${String(error)}`);
      console.error(`PATH FAILED ${name} ${renderTrace(previewState())}`, error);
    }
  }
  assert.deepEqual(failed, [], "paths failed");
}
