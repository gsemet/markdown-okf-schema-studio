/**
 * Acceptance of the theme and zoom use cases of the preview in a trusted window: the Theme button
 * changes the colours without motion when the system asks for reduced motion, and the theme and the
 * zoom a reader chose are those of the next preview of the workspace.
 */
import * as assert from "node:assert/strict";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import {
  FORCED_COLOURS, pressToolbar, recordedMotion, textSizes, themeColours, watchMotion,
} from "../../shared/previewPageFacts";
import { closeAllEditors, openSidePreview, setViewport } from "../realInput/harness";
import { inPreview, runPaths, showsText, untilPreview } from "./previewWalk";
import { prepareWorkbench, waitForShownPreview, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "theme-zoom";
const THEME = "data-sphinx-preview-theme-toggle";

const press = (page: Page, attribute: string): Promise<void> => inPreview(page, (frame) => pressToolbar(frame, attribute));
const root = (page: Page, attribute: string): Promise<string | null> =>
  inPreview(page, (frame) => frame.locator("html").getAttribute(attribute));
const untilRoot = (page: Page, attribute: string, value: string): Promise<string | null> => untilPreview(
  page, `${attribute}="${value}"`, (frame) => frame.locator("html").getAttribute(attribute), (read) => read === value,
);
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 700));
const motion = (page: Page): Promise<string[] | undefined> => inPreview(page, (frame) => frame.evaluate(recordedMotion));

/** Presses Theme until the page shows `mode`: the stored choice of an earlier path may be any of the four. */
async function chooseTheme(page: Page, mode: string): Promise<void> {
  for (let count = 0; count < 4 && await root(page, "data-sphinx-preview-theme-mode") !== mode; count += 1) {
    await press(page, THEME);
    await settle();
  }
  await untilRoot(page, "data-sphinx-preview-theme-mode", mode);
}

/** Closes the preview and every editor, and opens a preview of `document`. */
async function openAgain(document: vscode.TextDocument): Promise<void> {
  await closeAllEditors();
  await openSidePreview(document);
  await waitForShownPreview(document);
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-007#S2
async function changesTheThemeWithoutMotion(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  try {
    await withFixturePreview(GROUP, ["theme-page.md"], async () => {
      await showsText(page, "Reading 30:");
      await chooseTheme(page, "current");

      // Without the preference the same press fades the colours: the recorder sees it.
      await inPreview(page, (frame) => frame.evaluate(watchMotion));
      await press(page, THEME);
      await untilPreview(page, "the recorder to see the colour transition", (frame) => frame.evaluate(recordedMotion),
        (seen) => seen?.some((entry) => entry.startsWith("transition background-color")) === true);
      await untilRoot(page, "data-sphinx-preview-theme-mode", "dark");
      await settle();

      await page.emulateMedia({ reducedMotion: "reduce" });
      await untilPreview(page, "the preview to hear the reduced-motion preference",
        (frame) => frame.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches),
        (matches) => matches);
      await inPreview(page, (frame) => frame.evaluate(watchMotion));
      await press(page, THEME);
      assert.equal((await inPreview(page, (frame) => frame.evaluate(themeColours))).page, FORCED_COLOURS.white.page,
        "the new colour is there at once");
      await settle();
      assert.deepEqual(await motion(page), [], "nothing moved");
      await chooseTheme(page, "cream");
    });
  } finally {
    await page.emulateMedia({ reducedMotion: null });
  }
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-008#S1
async function findsTheThemeInTheNextPreview(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["theme-page.md", "theme-other.md"], async (document) => {
    await showsText(page, "Reading 30:");
    await chooseTheme(page, "white");

    const other = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(document.uri, "..", "theme-other.md"));
    await openAgain(other);
    await showsText(page, "a second preview");
    await untilRoot(page, "data-sphinx-preview-theme-mode", "white");
    assert.equal(await inPreview(page, (frame) => frame.locator(`[${THEME}]`).getAttribute("aria-label")),
      "Preview theme: White theme");
    assert.equal(await inPreview(page, (frame) => frame.evaluate(() => getComputedStyle(window.document.body).backgroundColor)),
      FORCED_COLOURS.white.page);
    // Back to the default for the paths after this one.
    await chooseTheme(page, "cream");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-009#S1
async function keepsTheZoom(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["zoom-page.md"], async (document) => {
    await showsText(page, "The text grows");
    const sizes = () => inPreview(page, (frame) => frame.evaluate(textSizes));
    const at100 = await sizes();
    const is110 = async (when: string): Promise<void> => {
      await untilRoot(page, "data-sphinx-preview-zoom", "110");
      await settle();
      const now = await sizes();
      assert.ok(Math.abs(now.font - at100.font * 1.1) < 0.1, `${when}: text of ${now.font} px from ${at100.font}`);
      assert.ok(Math.abs(now.column - at100.column * 1.1) <= 1, `${when}: column of ${now.column} px from ${at100.column}`);
    };
    await press(page, "data-sphinx-preview-zoom-in");
    await is110("after Zoom in");
    await openAgain(document);
    await showsText(page, "The text grows");
    await is110("in the preview opened again");
    await press(page, "data-sphinx-preview-zoom-out");
    await untilRoot(page, "data-sphinx-preview-zoom", "100");
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    // The pane is half of the window: a column narrower than it can grow with the zoom.
    await setViewport(page, { width: 2400, height: 900 });
    await runPaths(page, [
      ["preview-007-s2-reduced-motion", changesTheThemeWithoutMotion],
      ["preview-008-s1-theme-kept", findsTheThemeInTheNextPreview],
      ["preview-009-s1-zoom", keepsTheZoom],
    ]);
  } finally {
    await setViewport(page, { width: 1400, height: 900 });
    await browser.close();
  }
}
