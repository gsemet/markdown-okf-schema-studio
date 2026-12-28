/**
 * Acceptance of the layout use cases of the preview in a trusted window: the page never scrolls
 * sideways, the reader and the settings choose the width of the text column, and a document starts
 * clear of the top and of the floating toolbar. The pane is as wide as half the window allows, so a
 * narrower pane is a narrower window.
 */
import * as assert from "node:assert/strict";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import {
  belowToolbar, columnBox, firstElementTop, pageOverflow, pressToolbar, tableBox, textUnderToolbar, underToolbar,
} from "../../shared/previewPageFacts";
import { closeAllEditors, openSidePreview, setViewport } from "../realInput/harness";
import { CONTENT, inPreview, runPaths, showsText, untilPreview } from "./previewWalk";
import { prepareWorkbench, waitForShownPreview, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "layout-width";
const WIDTH = "data-sphinx-preview-width-toggle";
const THEME = "data-sphinx-preview-theme-toggle";
const EDIT = "data-sphinx-preview-edit-toggle";
const COLLAPSE = "[data-sphinx-preview-toolbar-collapse]";
/** Window widths: beside its text editor the preview pane is about half of one. */
const WIDE = 1400;
const NARROW = 960;
const PHONE = 830;

const paneOf = (page: Page, width: number): Promise<void> => setViewport(page, { width, height: 900 });
const press = (page: Page, attribute: string): Promise<void> => inPreview(page, (frame) => pressToolbar(frame, attribute));
const root = (page: Page, attribute: string): Promise<string | null> =>
  inPreview(page, (frame) => frame.locator("html").getAttribute(attribute));
const untilRoot = (page: Page, attribute: string, value: string): Promise<string | null> => untilPreview(
  page, `${attribute}="${value}"`, (frame) => frame.locator("html").getAttribute(attribute), (read) => read === value,
);
const topOf = (frame: Frame, text: string): Promise<number> =>
  frame.getByText(text).evaluate((element) => element.getBoundingClientRect().top);
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 700));

/** The stored choice of an earlier path may have left the toolbar either way: the chevron is pressed only when needed. */
async function toolbarTo(page: Page, state: "expanded" | "collapsed"): Promise<void> {
  if (await root(page, "data-sphinx-preview-toolbar-state") !== state) {
    await inPreview(page, (frame) => frame.locator(COLLAPSE).click());
  }
  await untilRoot(page, "data-sphinx-preview-toolbar-state", state);
}

async function setMaxWidth(value: number | undefined): Promise<void> {
  await vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview")
    .update("maxContentWidth", value, vscode.ConfigurationTarget.Global);
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-004#S1
async function scrollsAWideTableInItsBox(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  await withFixturePreview(GROUP, ["layout-wide-table.md"], async () => {
    const box = () => inPreview(page, (frame) => frame.locator(`${CONTENT} table`).evaluate(tableBox));
    await untilPreview(page, "the table to be marked as overflowing",
      (frame) => frame.locator(`${CONTENT} table`).getAttribute("data-sphinx-table-overflow"), (mark) => mark === "true");
    const before = await box();
    assert.ok(before.hidden > 0 && before.lastColumnOut > 0, `columns start out of sight: ${JSON.stringify(before)}`);
    assert.ok(await inPreview(page, (frame) => frame.evaluate(pageOverflow)) <= 1, "the page does not widen");

    await inPreview(page, (frame) => frame.locator(`${CONTENT} table`).hover());
    await page.mouse.wheel(10_000, 0);
    await untilPreview(page, "the last column", (frame) => frame.locator(`${CONTENT} table`).evaluate(tableBox),
      (table) => table.lastColumnOut <= 1);
    assert.equal(await inPreview(page, (frame) => frame.evaluate(() => window.scrollX)), 0, "the page stays still");
    assert.ok(await inPreview(page, (frame) => frame.evaluate(pageOverflow)) <= 1, "the page does not widen");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-004#S2
async function neverScrollsSidewaysForLongWords(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  await withFixturePreview(GROUP, ["layout-long-words.md"], async () => {
    await showsText(page, "The last paragraph of the page.");
    for (const width of [WIDE, NARROW]) {
      await paneOf(page, width);
      const seen = new Set<string>();
      for (let mode = 0; mode < 3; mode += 1) {
        for (let theme = 0; theme < 4; theme += 1) {
          await press(page, THEME);
          const shown = `${await root(page, "data-sphinx-preview-width")} width, `
            + `${await root(page, "data-sphinx-preview-theme-mode")} theme`;
          seen.add(shown);
          assert.ok(await inPreview(page, (frame) => frame.evaluate(pageOverflow)) <= 1,
            `${width} px window, ${shown}: the page scrolls sideways`);
        }
        await press(page, WIDTH);
      }
      assert.equal(seen.size, 12, `every width mode in every theme: ${[...seen].join("; ")}`);
    }
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-005#S1
async function cyclesTheWidthModes(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  await setMaxWidth(400);
  try {
    await withFixturePreview(GROUP, ["layout-reading.md"], async (document) => {
      const line = "Opening of part 4.";
      const table = () => inPreview(page, (frame) => frame.locator(`${CONTENT} table`).evaluate(tableBox));
      const column = () => inPreview(page, (frame) => frame.evaluate(columnBox));
      await inPreview(page, (frame) => frame.getByText("Opening of part 1.").hover());
      await page.mouse.wheel(0, await inPreview(page, (frame) => topOf(frame, line)) - 120);
      await untilPreview(page, "the line to lie near the top", (frame) => topOf(frame, line),
        (top) => Math.abs(top - 120) < 40);
      await settle();
      const at = await inPreview(page, (frame) => topOf(frame, line));

      for (const mode of ["auto", "full", "margin"]) {
        await press(page, WIDTH);
        await untilRoot(page, "data-sphinx-preview-width", mode);
        await settle();
        const width = (await column()).width;
        if (mode === "auto") assert.ok((await table()).width > width + 1, "the wide table leaves the column");
        else if (mode === "margin") assert.ok((await table()).width <= width + 1, "the table stays in the column");
        else assert.ok(width > 500, `Full width lifts the limit of 400 px: ${width}`);
        const top = await inPreview(page, (frame) => topOf(frame, line));
        assert.ok(Math.abs(top - at) <= 40, `${mode}: the reading line moved from ${at} to ${top}`);
      }

      await press(page, WIDTH);
      await closeAllEditors();
      await openSidePreview(document);
      await waitForShownPreview(document);
      await untilRoot(page, "data-sphinx-preview-width", "auto");
      assert.equal(await inPreview(page, (frame) => frame.locator(`[${WIDTH}]`).getAttribute("aria-label")), "Width: Auto");
      await untilPreview(page, "the table out of the column", async (frame) => ({
        table: (await frame.locator(`${CONTENT} table`).evaluate(tableBox)).width,
        column: (await frame.evaluate(columnBox)).width,
      }), (widths) => widths.table > widths.column + 1);
      // Back to Margin for the paths after this one.
      await press(page, WIDTH);
      await press(page, WIDTH);
      await untilRoot(page, "data-sphinx-preview-width", "margin");
    });
  } finally {
    await setMaxWidth(undefined);
  }
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-005#S2
async function followsTheMaximumWidthSetting(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  try {
    await withFixturePreview(GROUP, ["layout-reading.md"], async () => {
      await showsText(page, "Opening of part 1.");
      assert.ok((await inPreview(page, (frame) => frame.evaluate(columnBox))).width > 450, "the pane is wider than 400 px");
      await setMaxWidth(400);
      const column = await untilPreview(page, "a column of 400 px", (frame) => frame.evaluate(columnBox),
        (box) => Math.abs(box.width - 400) <= 1);
      assert.ok(Math.abs(column.left - column.right) <= 1, `the column is centred: ${JSON.stringify(column)}`);
    });
  } finally {
    await setMaxWidth(undefined);
  }
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-006#S1
async function startsEveryDocumentBelowTheTop(page: Page): Promise<void> {
  await paneOf(page, WIDE);
  await withFixturePreview(GROUP, ["layout-first.md"], async () => {
    const startsAt40 = async (when: string): Promise<void> => {
      await settle();
      const top = await inPreview(page, (frame) => frame.evaluate(firstElementTop));
      assert.ok(Math.abs(top - 40) <= 4, `${when}: the first element starts ${top} px below the top`);
    };
    await startsAt40("read mode");
    await press(page, EDIT);
    await untilRoot(page, "data-sphinx-preview-edit-mode", "on");
    await startsAt40("edit mode");
    await press(page, EDIT);
    await untilRoot(page, "data-sphinx-preview-edit-mode", "off");

    await paneOf(page, PHONE);
    await toolbarTo(page, "expanded");
    await startsAt40("a narrow pane");
    const pane = await inPreview(page, (frame) => frame.evaluate(() => window.innerWidth));
    assert.ok(pane < 420, `the pane is narrow: ${pane} px`);
    assert.deepEqual(await inPreview(page, (frame) => frame.evaluate(textUnderToolbar)), [],
      "no line of text lies under the toolbar");
    const below = await inPreview(page, (frame) => frame.locator(`${CONTENT} table`).evaluate(belowToolbar));
    assert.ok(below >= 0, `the table starts below the toolbar: ${below}`);
    await toolbarTo(page, "collapsed");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-PREVIEW-006#S2
async function keepsTheFirstEditorClearOfTheToolbar(page: Page): Promise<void> {
  await paneOf(page, PHONE);
  await withFixturePreview(GROUP, ["layout-first.md"], async () => {
    await press(page, EDIT);
    await untilRoot(page, "data-sphinx-preview-edit-mode", "on");
    const editor = "[data-sphinx-preview-block-editor]";
    // A press on the toolbar leaves the editor: the writer opens the first block again after one.
    const clear = async (when: string): Promise<void> => {
      await inPreview(page, async (frame) => {
        if (await frame.locator(editor).count() === 0) await frame.locator(`${CONTENT} h1`).click({ position: { x: 10, y: 10 } });
        await frame.locator(editor).waitFor();
      });
      await settle();
      // The open editor is the text box and the edition palette on top of it.
      for (const part of [editor, "[data-sphinx-edit-palette]"]) {
        assert.equal(await inPreview(page, (frame) => frame.locator(part).evaluate(underToolbar)), false,
          `${when}: the toolbar covers the editor or its palette`);
      }
    };
    await toolbarTo(page, "expanded");
    await clear("expanded toolbar");
    await toolbarTo(page, "collapsed");
    await clear("collapsed toolbar");
    await press(page, WIDTH);
    await untilRoot(page, "data-sphinx-preview-width", "auto");
    await clear("another width mode");
    await paneOf(page, WIDE);
    await clear("a wider pane");
    // Back to the state the other paths start from.
    await press(page, WIDTH);
    await press(page, WIDTH);
    await untilRoot(page, "data-sphinx-preview-width", "margin");
    await toolbarTo(page, "collapsed");
    await press(page, EDIT);
    await untilRoot(page, "data-sphinx-preview-edit-mode", "off");
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await runPaths(page, [
      ["preview-004-s1-wide-table", scrollsAWideTableInItsBox],
      ["preview-004-s2-long-words", neverScrollsSidewaysForLongWords],
      ["preview-005-s1-width-button", cyclesTheWidthModes],
      ["preview-005-s2-setting", followsTheMaximumWidthSetting],
      ["preview-006-s1-top", startsEveryDocumentBelowTheTop],
      ["preview-006-s2-first-editor", keepsTheFirstEditorClearOfTheToolbar],
    ]);
  } finally {
    await paneOf(page, WIDE);
    await browser.close();
  }
}
