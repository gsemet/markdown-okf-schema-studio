/**
 * Walks of the preview use cases: one test per use-case path, each from its starting state to its
 * final result, as the user goes through it. The walk bench (`bench.ts`) shows one preview; the walks
 * that need the window around it (the text editor, its cursor, another document) use the simulated
 * window (`vscodeWindow.ts`).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Locator, Page } from "playwright-core";

import { setRenderOverrideForTests } from "../../src/core/render/renderPipeline";
import {
  belowToolbar, columnBox, firstElementTop, FORCED_COLOURS, fromReadingLine, readingBlockLine, startsBelowBand, pageOverflow, pressToolbar, recordedMotion,
  stickyBand, tocEntries, toolbarHint, toolbarLayout, watchToolbarHint,
  SCRIPT_PAIRS, tableBox, textRoom, textSizes, textUnderToolbar, THEME_CYCLE, themeColours, underToolbar, FAILING_PARAGRAPH,
  failingRender, RENDER_FAILURE_REASON, updatedBlocks, watchMotion, watchUpdatedBlocks,
} from "../shared/previewPageFacts";
import { fixtures, openWalk, TIMEOUT_MS, until } from "./bench";
import { openWindow, type VsWindow } from "./vscodeWindow";

const CONTENT = "#sphinx-myst-preview-content";
const PREVIEW = "markdown-okf-schema-studio.openPreview";
const RENDERING = "rendering-core";
const LAYOUT = "layout-width";
const ZOOM = "theme-zoom";
const NAV = "toolbar-navigation";
const DEPTH = "markdownOkfSchemaStudio.preview.stickyHeadingDepth";
const WIDTH = "data-sphinx-preview-width-toggle";
const THEME = "data-sphinx-preview-theme-toggle";
const EDIT = "data-sphinx-preview-edit-toggle";
const MAX_WIDTH = "markdownOkfSchemaStudio.preview.maxContentWidth";

const status = (page: Page): Promise<string | null> =>
  page.locator("[data-sphinx-preview-status] > strong").first().textContent();
const content = (page: Page): Promise<string> => page.locator(CONTENT).innerText();
const shows = (page: Page, text: string): Promise<void> =>
  until(`the page to show "${text}"`, async () => (await content(page)).includes(text));
const ready = (page: Page): Promise<void> => until("Preview ready", async () => await status(page) === "Preview ready");
const root = (page: Page, attribute: string): Promise<string | null> => page.locator("html").getAttribute(attribute);
const topOf = (element: Locator): Promise<number> => element.evaluate((node) => node.getBoundingClientRect().top);
/** Lets a change of the layout finish before what it left is read. */
const settle = (page: Page): Promise<void> => page.waitForTimeout(500);

/** The preview beside the text editor of the window, as "Open Preview" opens it. */
async function sidePreview(window: VsWindow): Promise<Page> {
  await window.run(PREVIEW);
  await until("the preview tab", () => window.tabs("preview").length === 1);
  const page = await window.page(window.tabs("preview")[0]!);
  await ready(page);
  return page;
}

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-001#S1
test("walk PREVIEW-001 S1: the preview follows the text and an undo glows", async (t) => {
  const file = "preview-follow.md";
  const files = fixtures(RENDERING, file);
  const window = await openWindow(t, { files });
  if (!window) return;
  window.openFile(file);
  const page = await sidePreview(window);
  await page.evaluate(watchUpdatedBlocks);

  window.moveCursor(file, 5);
  window.type(file, "Typed now. ");
  await shows(page, "Typed now. The last paragraph");
  assert.equal(fs.readFileSync(window.pathOf(file), "utf8"), files[file], "the file on the disk is unchanged");
  assert.deepEqual(await page.evaluate(updatedBlocks), [], "typing glows nowhere");

  window.undo(file);
  await until("the undone text to go from the page", async () => !(await content(page)).includes("Typed now."));
  await until("the updated block to glow", async () => (await page.evaluate(updatedBlocks)).length > 0);
  assert.deepEqual(await page.evaluate(updatedBlocks), ["The last paragraph is where the writer types."]);
  await until("the glow to go", async () => await page.locator("[data-sphinx-preview-updated]").count() === 0);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-001#S2
test("walk PREVIEW-001 S2: Arabic text stands on the right, English text on the left", async (t) => {
  const walk = await openWalk(t, { files: fixtures(RENDERING, "preview-scripts.md"), open: "preview-scripts.md" });
  if (!walk) return;
  for (const [selector, arabic, english] of SCRIPT_PAIRS) {
    const right = await walk.page.locator(`${CONTENT} ${selector}`, { hasText: arabic }).first().evaluate(textRoom);
    assert.ok(right.right < 3 && right.left > 20, `Arabic ${selector} is aligned right: ${JSON.stringify(right)}`);
    const left = await walk.page.locator(`${CONTENT} ${selector}`, { hasText: english }).first().evaluate(textRoom);
    assert.ok(left.left < 3 && left.right > 20, `English ${selector} is aligned left: ${JSON.stringify(left)}`);
  }
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-002#S1
test("walk PREVIEW-002 S1: an included file stands in place of its directive", async (t) => {
  const walk = await openWalk(t, {
    files: fixtures(RENDERING, "preview-include.md", "preview-included-part.md"), open: "preview-include.md",
  });
  if (!walk) return;
  const directiveLine = walk.documentText().split("\n").findIndex((line) => line.includes("{include}")) + 1;
  const included = walk.page.locator(`${CONTENT} [data-sphinx-preview-included]`);
  await included.first().waitFor({ timeout: TIMEOUT_MS });
  // The innermost text blocks: a list item of the page holds its paragraph.
  const blocks = await walk.page.locator(`${CONTENT} h2, ${CONTENT} p, ${CONTENT} li:not(:has(p))`).evaluateAll((elements) =>
    elements.map((element) => ({
      text: (element.textContent ?? "").trim(),
      line: element.closest("[data-line]")?.getAttribute("data-line"),
      included: element.closest("[data-sphinx-preview-included]") !== null,
    })));
  assert.deepEqual(blocks.map((block) => [block.text, block.included]), [
    ["Before the include.", false],
    ["The included part", true],
    ["This paragraph lives in its own file.", true],
    ["and so does this item", true],
    ["After the include.", false],
  ]);
  for (const block of blocks.filter((entry) => entry.included)) {
    assert.equal(block.line, String(directiveLine), `"${block.text}" maps to the line of the directive`);
  }
  assert.doesNotMatch(await content(walk.page), /\{include\}/u);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-003#S1
test("walk PREVIEW-003 S1: a failed render leaves the last good page, marked stale", async (t) => {
  const walk = await openWalk(t, { files: fixtures(RENDERING, "preview-failure.md"), open: "preview-failure.md" });
  if (!walk) return;
  await ready(walk.page);

  // The render of the added paragraph fails. The failure is simulated (see `failingRender`).
  setRenderOverrideForTests(failingRender);
  try {
    await walk.typeInEditor(`\n${FAILING_PARAGRAPH}\n`);
    await until("Preview is stale", async () => await status(walk.page) === "Preview is stale");
  } finally {
    setRenderOverrideForTests(undefined);
  }
  const reason = walk.page.locator("[data-sphinx-preview-status-message]").first();
  assert.equal(await reason.innerText(), RENDER_FAILURE_REASON);
  assert.ok(await walk.page.getByText("This paragraph is on the last good page.").isVisible(), "the last good page stays");

  // The next normal text renders again: the failure was the render's own.
  await walk.replaceInEditor(FAILING_PARAGRAPH, "");
  await walk.typeInEditor("\nA good paragraph again.\n");
  await shows(walk.page, "A good paragraph again.");
  await until("Preview recovered", async () => await status(walk.page) === "Preview recovered");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-003#S2
test("walk PREVIEW-003 S2: a construct of a full build shows a placeholder and a warning", async (t) => {
  const walk = await openWalk(t, { files: fixtures(RENDERING, "preview-unknown.md"), open: "preview-unknown.md" });
  if (!walk) return;
  const placeholder = walk.page.locator(`${CONTENT} .myst-unresolved`);
  await placeholder.waitFor({ timeout: TIMEOUT_MS });
  assert.match(await placeholder.innerText(), /\{futurewidget\}/u);
  assert.match(await placeholder.innerText(), /The body of the construct stays readable\./u);
  const line = walk.documentText().split("\n").indexOf("```{futurewidget}") + 1;
  const warnings = walk.page.locator("[data-sphinx-preview-diagnostics] li[data-sphinx-preview-diagnostic-severity=\"warning\"]");
  const listed = (await warnings.allInnerTexts()).join("\n");
  assert.ok(listed.includes(`preview-unknown.md:${line}`) && listed.includes("{futurewidget}"),
    `the status region lists the warning with its line ${line}: ${listed}`);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-004#S1
test("walk PREVIEW-004 S1: a wide table scrolls in its own box", async (t) => {
  const walk = await openWalk(t, { files: fixtures(LAYOUT, "layout-wide-table.md"), open: "layout-wide-table.md" });
  if (!walk) return;
  const table = walk.page.locator(`${CONTENT} table`);
  await table.waitFor({ timeout: TIMEOUT_MS });
  await until("the table to be marked as overflowing", async () =>
    await table.getAttribute("data-sphinx-table-overflow") === "true");
  const before = await table.evaluate(tableBox);
  assert.ok(before.hidden > 0 && before.lastColumnOut > 0, `the table starts with columns out of sight: ${JSON.stringify(before)}`);
  assert.ok(await walk.page.evaluate(pageOverflow) <= 1, "the page does not widen");

  await table.hover();
  await walk.page.mouse.wheel(10_000, 0);
  await until("the last column", async () => (await table.evaluate(tableBox)).lastColumnOut <= 1);
  assert.equal(await walk.page.evaluate(() => window.scrollX), 0, "the page stays still");
  assert.ok(await walk.page.evaluate(pageOverflow) <= 1, "the page does not widen");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-004#S2
test("walk PREVIEW-004 S2: long words and URLs never make the page scroll sideways", async (t) => {
  const walk = await openWalk(t, { files: fixtures(LAYOUT, "layout-long-words.md"), open: "layout-long-words.md" });
  if (!walk) return;
  await shows(walk.page, "The last paragraph of the page.");
  for (const width of [1400, 460]) {
    await walk.page.setViewportSize({ width, height: 700 });
    const seen = new Set<string>();
    for (let mode = 0; mode < 3; mode += 1) {
      for (let theme = 0; theme < 4; theme += 1) {
        await pressToolbar(walk.page, THEME);
        const shown = `${await root(walk.page, "data-sphinx-preview-width")} width, `
          + `${await root(walk.page, "data-sphinx-preview-theme-mode")} theme`;
        seen.add(shown);
        assert.ok(await walk.page.evaluate(pageOverflow) <= 1, `${width} px, ${shown}: the page scrolls sideways`);
      }
      await pressToolbar(walk.page, WIDTH);
    }
    assert.equal(seen.size, 12, `every width mode in every theme: ${[...seen].join("; ")}`);
  }
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-005#S1
test("walk PREVIEW-005 S1: the Width button cycles the modes, keeps the line and is remembered", async (t) => {
  const walk = await openWalk(t, {
    files: fixtures(LAYOUT, "layout-reading.md"), open: "layout-reading.md", settings: { [MAX_WIDTH]: 500 },
  });
  if (!walk) return;
  const line = (): Locator => walk.page.getByText("Opening of part 4.");
  const table = (): Locator => walk.page.locator(`${CONTENT} table`);
  await table().waitFor({ timeout: TIMEOUT_MS });
  await walk.page.mouse.move(500, 350);
  await walk.page.mouse.wheel(0, await topOf(line()) - 120);
  await until("the line to lie near the top", async () => Math.abs(await topOf(line()) - 120) < 5);
  const at = await topOf(line());

  for (const mode of ["auto", "full", "margin"]) {
    await pressToolbar(walk.page, WIDTH);
    await settle(walk.page);
    assert.equal(await root(walk.page, "data-sphinx-preview-width"), mode);
    const column = await walk.page.evaluate(columnBox);
    const box = await table().evaluate(tableBox);
    if (mode === "auto") assert.ok(box.width > column.width + 1, `the wide table leaves the column: ${box.width}`);
    else if (mode === "margin") assert.ok(box.width <= column.width + 1, `the table stays in the column: ${box.width}`);
    else assert.ok(column.width > 600, `Full width lifts the limit of 500 px: ${column.width}`);
    const top = await topOf(line());
    assert.ok(Math.abs(top - at) <= 40, `${mode}: the reading line moved from ${at} to ${top}`);
  }

  await pressToolbar(walk.page, WIDTH);
  const again = await walk.reopen();
  const reopened = again.page.locator(`${CONTENT} table`);
  await reopened.waitFor({ timeout: TIMEOUT_MS });
  await until("the reopened preview in Auto", async () => await root(again.page, "data-sphinx-preview-width") === "auto");
  assert.equal(await again.page.locator(`[${WIDTH}]`).getAttribute("aria-label"), "Width: Auto");
  await until("the table out of the column", async () =>
    (await reopened.evaluate(tableBox)).width > (await again.page.evaluate(columnBox)).width + 1);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-005#S2
test("walk PREVIEW-005 S2: the text column is as wide as the setting says", async (t) => {
  const walk = await openWalk(t, { files: fixtures(LAYOUT, "layout-reading.md"), open: "layout-reading.md" });
  if (!walk) return;
  await walk.page.setViewportSize({ width: 1400, height: 700 });
  await shows(walk.page, "Opening of part 1.");
  assert.equal(Math.round((await walk.page.evaluate(columnBox)).width), 960);

  walk.changeSettings({ [MAX_WIDTH]: 600 });
  await until("a column of 600 px", async () => Math.abs((await walk.page.evaluate(columnBox)).width - 600) <= 1);
  const column = await walk.page.evaluate(columnBox);
  assert.ok(Math.abs(column.left - column.right) <= 1, `the column is centred: ${JSON.stringify(column)}`);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-006#S1
test("walk PREVIEW-006 S1: a document starts 40 px below the top, clear of the toolbar", async (t) => {
  const walk = await openWalk(t, { files: fixtures(LAYOUT, "layout-first.md"), open: "layout-first.md" });
  if (!walk) return;
  const startsAt40 = async (when: string): Promise<void> => {
    await settle(walk.page);
    const top = await walk.page.evaluate(firstElementTop);
    assert.ok(Math.abs(top - 40) <= 4, `${when}: the first element starts ${top} px below the top`);
  };
  await startsAt40("read mode");
  await pressToolbar(walk.page, EDIT);
  await until("edit mode", async () => await root(walk.page, "data-sphinx-preview-edit-mode") === "on");
  await startsAt40("edit mode");
  await pressToolbar(walk.page, EDIT);

  await walk.page.setViewportSize({ width: 393, height: 700 });
  await walk.page.locator("[data-sphinx-preview-toolbar-collapse]").click();
  await until("the expanded toolbar", async () => await root(walk.page, "data-sphinx-preview-toolbar-state") === "expanded");
  await startsAt40("a narrow pane");
  assert.deepEqual(await walk.page.evaluate(textUnderToolbar), [], "no line of text lies under the toolbar");
  const below = await walk.page.locator(`${CONTENT} table`).evaluate(belowToolbar);
  assert.ok(below >= 0, `the table starts below the toolbar: ${below}`);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-006#S2
test("walk PREVIEW-006 S2: the open editor of the first block stays clear of the toolbar", async (t) => {
  const walk = await openWalk(t, { files: fixtures(LAYOUT, "layout-first.md"), open: "layout-first.md" });
  if (!walk) return;
  await walk.page.setViewportSize({ width: 393, height: 700 });
  await pressToolbar(walk.page, EDIT);
  await until("edit mode", async () => await root(walk.page, "data-sphinx-preview-edit-mode") === "on");
  const editor = walk.page.locator("[data-sphinx-preview-block-editor]");
  // A press on the toolbar leaves the editor: the writer opens the first block again after one.
  const open = async (): Promise<void> => {
    if (await editor.count() === 0) await walk.page.locator(`${CONTENT} h1`).click({ position: { x: 10, y: 10 } });
    await editor.waitFor({ timeout: TIMEOUT_MS });
  };
  const clear = async (when: string): Promise<void> => {
    await open();
    await settle(walk.page);
    // The open editor is the text box and the edition palette on top of it.
    for (const part of [editor, walk.page.locator("[data-sphinx-edit-palette]")]) {
      assert.equal(await part.evaluate(underToolbar), false, `${when}: the toolbar covers the editor or its palette`);
    }
  };
  const state = (): Promise<string | null> => root(walk.page, "data-sphinx-preview-toolbar-state");
  const chevron = walk.page.locator("[data-sphinx-preview-toolbar-collapse]");
  if (await state() === "collapsed") await chevron.click();
  await until("the expanded toolbar", async () => await state() === "expanded");
  await clear("expanded toolbar");
  await chevron.click();
  await until("the collapsed toolbar", async () => await state() === "collapsed");
  await clear("collapsed toolbar");
  await pressToolbar(walk.page, WIDTH);
  await until("Auto width", async () => await root(walk.page, "data-sphinx-preview-width") === "auto");
  await clear("another width mode");
  await walk.page.setViewportSize({ width: 1000, height: 700 });
  await clear("a wider pane");
});

/** The theme mode the page shows now. */
const themeMode = (page: Page): Promise<string | null> => root(page, "data-sphinx-preview-theme-mode");

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-007#S1
test("walk PREVIEW-007 S1: the Theme button goes through four modes, each painting the whole page", async (t) => {
  const walk = await openWalk(t, { files: fixtures(ZOOM, "theme-page.md"), open: "theme-page.md" });
  if (!walk) return;
  await shows(walk.page, "Reading 30:");
  await walk.page.mouse.move(300, 350);
  await walk.page.mouse.wheel(0, 600);
  await walk.page.locator("[data-sphinx-preview-sticky-headings]").waitFor({ state: "visible", timeout: TIMEOUT_MS });
  assert.equal(await themeMode(walk.page), "cream", "a new workspace starts in Cream");

  for (const [mode, label, tooltip] of THEME_CYCLE) {
    await pressToolbar(walk.page, THEME);
    assert.equal(await themeMode(walk.page), mode);
    const button = walk.page.locator(`[${THEME}]`);
    assert.equal(await button.getAttribute("aria-label"), label);
    assert.equal(await button.getAttribute("title"), tooltip);
    if (mode === "current") continue;
    await settle(walk.page);
    assert.deepEqual(await walk.page.evaluate(themeColours), FORCED_COLOURS[mode as "dark"], `${mode} colours`);
  }
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-007#S2
test("walk PREVIEW-007 S2: with reduced motion the new colours are there at once", async (t) => {
  const walk = await openWalk(t, { files: fixtures(ZOOM, "theme-page.md"), open: "theme-page.md" });
  if (!walk) return;
  await walk.page.emulateMedia({ reducedMotion: "no-preference" });
  await shows(walk.page, "Reading 30:");
  await pressToolbar(walk.page, THEME);
  await settle(walk.page);

  // Without the preference the same press fades the colours: the recorder sees it.
  await walk.page.evaluate(watchMotion);
  await pressToolbar(walk.page, THEME);
  await until("the recorder to see the colour transition", async () =>
    (await walk.page.evaluate(recordedMotion))!.some((motion) => motion.startsWith("transition background-color")));
  await settle(walk.page);

  await walk.page.emulateMedia({ reducedMotion: "reduce" });
  await walk.page.evaluate(watchMotion);
  await pressToolbar(walk.page, THEME);
  assert.equal((await walk.page.evaluate(themeColours)).page, FORCED_COLOURS.white.page, "the new colour is there at once");
  await settle(walk.page);
  assert.deepEqual(await walk.page.evaluate(recordedMotion), [], "nothing moved");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-008#S1
test("walk PREVIEW-008 S1: the chosen theme is found in the next preview of the workspace", async (t) => {
  const walk = await openWalk(t, { files: fixtures(ZOOM, "theme-page.md", "theme-other.md"), open: "theme-page.md" });
  if (!walk) return;
  for (let press = 0; press < 3; press += 1) await pressToolbar(walk.page, THEME);
  assert.equal(await themeMode(walk.page), "white");

  const again = await walk.reopen("theme-other.md");
  await shows(again.page, "a second preview");
  assert.equal(await themeMode(again.page), "white");
  assert.equal(await again.page.locator(`[${THEME}]`).getAttribute("aria-label"), "Preview theme: White theme");
  assert.equal(await again.page.evaluate(() => getComputedStyle(document.body).backgroundColor), FORCED_COLOURS.white.page);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-009#S1
test("walk PREVIEW-009 S1: Zoom in enlarges text and column and is remembered", async (t) => {
  const walk = await openWalk(t, { files: fixtures(ZOOM, "zoom-page.md"), open: "zoom-page.md" });
  if (!walk) return;
  await walk.page.setViewportSize({ width: 1400, height: 700 });
  await shows(walk.page, "The text grows");
  const at100 = await walk.page.evaluate(textSizes);
  const is110 = async (page: Page, when: string): Promise<void> => {
    assert.equal(await root(page, "data-sphinx-preview-zoom"), "110");
    const sizes = await page.evaluate(textSizes);
    assert.ok(Math.abs(sizes.font - at100.font * 1.1) < 0.1, `${when}: text of ${sizes.font} px from ${at100.font}`);
    assert.ok(Math.abs(sizes.column - at100.column * 1.1) <= 1, `${when}: column of ${sizes.column} px from ${at100.column}`);
  };
  await pressToolbar(walk.page, "data-sphinx-preview-zoom-in");
  await is110(walk.page, "after Zoom in");

  const again = await walk.reopen();
  await again.page.setViewportSize({ width: 1400, height: 700 });
  await shows(again.page, "The text grows");
  await is110(again.page, "in the preview opened again");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-010#S1
test("walk PREVIEW-010 S1: the four rows collapse, and a new preview opens collapsed and shows it", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-guide.md"), open: "navigation-guide.md" });
  if (!walk) return;
  const chevron = (): Locator => walk.page.locator("[data-sphinx-preview-toolbar-collapse]");
  const state = (): Promise<string | null> => root(walk.page, "data-sphinx-preview-toolbar-state");
  const hidden = (): Promise<boolean> =>
    walk.page.locator("[data-sphinx-preview-toolbar-more]").evaluate((rows) => rows.hasAttribute("hidden"));
  await shows(walk.page, "Opening words of the guide.");
  await chevron().click();
  await until("the expanded toolbar", async () => await state() === "expanded");
  await settle(walk.page);
  assert.deepEqual(await walk.page.evaluate(toolbarLayout), { rows: [4, 4, 4, 4], untitled: 0, outside: 0, overlapping: 0 });

  await chevron().click();
  await until("the collapsed toolbar", async () => await state() === "collapsed");
  await until("rows 2 to 4 hidden", hidden);

  await walk.context.addInitScript(watchToolbarHint);
  const again = await walk.reopen();
  await shows(again.page, "Opening words of the guide.");
  await until("the rows to unroll once and roll up", async () => {
    const seen = await again.page.evaluate(toolbarHint);
    return seen.includes("unrolled") && seen[seen.length - 1] === "rolled up";
  });
  await settle(again.page);
  assert.equal((await again.page.evaluate(toolbarHint)).filter((entry) => entry === "unrolled").length, 1);
  assert.equal(await root(again.page, "data-sphinx-preview-toolbar-state"), "collapsed", "the choice is still collapsed");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-011#S1
test("walk PREVIEW-011 S1: a folded section stays folded over an edit and a refresh", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-guide.md"), open: "navigation-guide.md" });
  if (!walk) return;
  const chevron = walk.page.locator(`${CONTENT} h2`, { hasText: "Rivers" }).locator("[data-okf-fold-toggle]");
  const seen = (text: string): Promise<boolean> => walk.page.getByText(text, { exact: false }).first().isVisible();
  const folded = async (when: string): Promise<void> => {
    await until(`${when}: the section to be hidden`, async () => !(await seen("River note 1:")));
    for (const inside of ["Salmon note 1:", "A level five heading"]) assert.equal(await seen(inside), false, `${when}: ${inside}`);
    assert.ok(await seen("Forest note 1:"), `${when}: the next section of the same level is shown`);
  };
  await chevron.click();
  await folded("after the press");

  await walk.typeInEditor("\nA line typed at the end.\n");
  await shows(walk.page, "A line typed at the end.");
  await folded("after the edit");
  await pressToolbar(walk.page, "data-sphinx-preview-refresh");
  await settle(walk.page);
  await ready(walk.page);
  await shows(walk.page, "A line typed at the end.");
  await folded("after the refresh");

  await chevron.click();
  await until("the section to be shown", () => seen("River note 1:"));
  assert.ok(await seen("Salmon note 1:"));
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-012#S1
test("walk PREVIEW-012 S1: the find bar walks the matches and replaces them all in one edit", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-find.md"), open: "navigation-find.md" });
  if (!walk) return;
  const source = walk.documentText();
  const count = (): Promise<string | null> => walk.page.locator("[data-find-count]").textContent();
  await shows(walk.page, "A second apple");
  await walk.page.locator(CONTENT).click({ position: { x: 5, y: 5 } });
  await walk.page.keyboard.press("ControlOrMeta+f");
  await until("the find field to hold the focus", () => walk.page.evaluate(() =>
    document.activeElement?.hasAttribute("data-find-input") === true));
  await walk.page.keyboard.type("apple");
  await until("three matches", async () => await count() === "1 of 3");
  assert.equal(await walk.page.evaluate(() => CSS.highlights.get("studio-find")?.size), 3);
  await walk.page.keyboard.press("Enter");
  assert.equal(await count(), "2 of 3");

  const edits = walk.documentChanges();
  await walk.page.locator("[data-find-toggle-replace]").click();
  await walk.page.locator("[data-find-replace-input]").fill("pear");
  await walk.page.locator("[data-find-replace-all]").click();
  await until("the document to change", () => walk.documentText() !== source);
  assert.equal(walk.documentText(), source.replaceAll("apple", "pear"));
  assert.equal(walk.documentChanges() - edits, 1, "by one edit");
  await shows(walk.page, "A second pear");
});

/** Scrolls the page until the paragraph `text` starts just under the sticky band. */
const readAt = async (page: Page, text: string): Promise<void> => {
  await page.mouse.move(300, 350);
  await page.mouse.wheel(0, await topOf(page.locator(`${CONTENT} p`, { hasText: text }).first()) - 40);
};

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-013#S1
test("walk PREVIEW-013 S1: the band shows the section being read and its parents", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-guide.md"), open: "navigation-guide.md" });
  if (!walk) return;
  await shows(walk.page, "Mountain note 16:");
  assert.deepEqual(await walk.page.evaluate(stickyBand), { lines: [], shadow: false, textUnder: false });
  await readAt(walk.page, "Spawning note 4:");
  await until("the band of the section", async () => (await walk.page.evaluate(stickyBand)).lines.length === 3);
  await settle(walk.page);
  assert.deepEqual(await walk.page.evaluate(stickyBand), {
    lines: ["## Rivers", "### Salmon", "#### Spawning"], shadow: true, textUnder: true,
  });
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-013#S2
test("walk PREVIEW-013 S2: a depth of 1 set with the preview open leaves one line", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-guide.md"), open: "navigation-guide.md" });
  if (!walk) return;
  await shows(walk.page, "Mountain note 16:");
  const lines = async (): Promise<string[]> => (await walk.page.evaluate(stickyBand)).lines;
  await readAt(walk.page, "Salmon note 3:");
  await until("the band of the section", async () => (await lines()).length === 3);
  assert.deepEqual(await lines(), ["# Field guide", "## Rivers", "### Salmon"]);

  walk.changeSettings({ [DEPTH]: 1 });
  await until("a band of one line", async () => (await lines().catch(() => [])).length === 1);
  assert.deepEqual(await lines(), ["### Salmon"]);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-014#S1
test("walk PREVIEW-014 S1: the table of contents opens and jumps to a heading", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, "navigation-guide.md"), open: "navigation-guide.md" });
  if (!walk) return;
  await shows(walk.page, "Mountain note 16:");
  assert.equal((await walk.page.evaluate(tocEntries)).visible, false);
  await pressToolbar(walk.page, "data-sphinx-preview-toc-toggle");
  await until("the column and its entries", async () => {
    const toc = await walk.page.evaluate(tocEntries);
    return toc.visible && toc.entries.length > 0;
  });
  assert.deepEqual((await walk.page.evaluate(tocEntries)).entries,
    ["Field guide", "Rivers", "Salmon", "Spawning", "Forests", "Mountains"]);

  await walk.page.locator("[data-sphinx-preview-toc-entry] button", { hasText: "Forests" }).click();
  await until("the heading at the reading line", async () =>
    Math.abs(await walk.page.evaluate(fromReadingLine, "Forests")) <= 4);
  await until("the entry to be marked", async () => (await walk.page.evaluate(tocEntries)).current === "Forests");
});

const TRAIL = "navigation-trail.md";
const OTTER = "navigation-otter.md";
const ANCHOR = "data-sphinx-preview-anchor";
const EXPORT = "data-sphinx-preview-export";
const BACK = "[data-sphinx-preview-back]";
const CURRENT = "[data-sphinx-preview-current]";
const FOLLOW = "markdownOkfSchemaStudio.preview.scrollPreviewWithEditor";
const MARK = "markdownOkfSchemaStudio.preview.markEditorSelection";
/** The 1-based line of the file that holds `text`. */
const lineOf = (source: string, text: string): number => source.split("\n").findIndex((line) => line.includes(text)) + 1;
/** The distance of a heading from the reading line, in whole pixels. */
const offLine = async (page: Page, text: string): Promise<number> => Math.abs(await page.evaluate(fromReadingLine, text));

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-015#S1
test("walk PREVIEW-015 S1: a link followed from an open editor keeps the text, and Back returns", async (t) => {
  const files = fixtures(NAV, TRAIL, OTTER);
  const window = await openWindow(t, { files });
  if (!window) return;
  window.openFile(TRAIL);
  const page = await sidePreview(window);
  await readAt(page, "Mill note 20:");
  await settle(page);
  await pressToolbar(page, EDIT);
  await until("edit mode", async () => await root(page, "data-sphinx-preview-edit-mode") === "on");
  await settle(page);
  await page.locator(`${CONTENT} p`, { hasText: "Mill note 24:" }).click();
  const editor = page.locator("[data-sphinx-preview-block-editor] textarea");
  await editor.waitFor();
  await editor.press("End");
  await editor.pressSequentially(" Seen.");

  const reading = await page.evaluate(readingBlockLine);
  assert.ok(reading > lineOf(files[TRAIL]!, "## The mill"), "the reader is down in the document");
  // At once: the editor is still open and unsaved when the link is clicked.
  await page.locator(`${CONTENT} a`, { hasText: "otter" }).click({ modifiers: ["ControlOrMeta"] });
  await shows(page, "Otters swim in the mill race");
  assert.match(window.textOf(TRAIL), /Mill note 24: .* Seen\./u, "the typed text is in the document");
  await until("Back to be enabled", () => page.locator(BACK).isEnabled());

  await pressToolbar(page, "data-sphinx-preview-back");
  await shows(page, "Mill note 24:");
  await until("the line that was left to be selected", () => window.tabs("text").some((tab) => tab.isActive
    && tab.label === TRAIL && tab.editor!.selection.active.line === reading - 1));
});

// A hand holds the button: the editor must not save, and move the link, between press and release.
for (const [what, typed] of [["typed text", " Seen."], ["unchanged text", ""]] as const) {
  // @tests_req StRS-MDOKFSTUDIO-PREVIEW-015#S1
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S5
  test(`walk PREVIEW-015 S1: a held press on a link opens it from an editor with ${what}`, async (t) => {
    const window = await openWindow(t, { files: fixtures(NAV, TRAIL, OTTER) });
    if (!window) return;
    window.openFile(TRAIL);
    const page = await sidePreview(window);
    await readAt(page, "Mill note 20:");
    await settle(page);
    await pressToolbar(page, EDIT);
    await until("edit mode", async () => await root(page, "data-sphinx-preview-edit-mode") === "on");
    await settle(page);
    await page.locator(`${CONTENT} p`, { hasText: "Mill note 24:" }).click();
    const editor = page.locator("[data-sphinx-preview-block-editor] textarea");
    await editor.waitFor();
    if (typed) {
      await editor.press("End");
      await editor.pressSequentially(typed);
    }

    const box = await page.locator(`${CONTENT} a`, { hasText: "otter" }).boundingBox();
    await page.keyboard.down("Control");
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.keyboard.up("Control");
    await shows(page, "Otters swim in the mill race");
    assert.equal(window.textOf(TRAIL).includes(" Seen."), Boolean(typed), "the typed text is in the document");
  });
}

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-016#S1
test("walk PREVIEW-016 S1: a link in view names its file, and a click opens it", async (t) => {
  const window = await openWindow(t, { files: fixtures(NAV, TRAIL, OTTER) });
  if (!window) return;
  window.openFile(TRAIL);
  const page = await sidePreview(window);
  const link = page.locator(`${CONTENT} a`, { hasText: "otter" });
  assert.notEqual(await link.getAttribute("title"), OTTER, "out of view, the target is not asked for");
  await readAt(page, "Mill note 22:");
  await until("the tooltip to be the path", async () => await link.getAttribute("title") === OTTER);

  await link.click();
  await shows(page, "Otters swim in the mill race");
  assert.ok(window.tabs("text").some((tab) => tab.label === OTTER && tab.isActive), "the file is open");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-016#S2
test("walk PREVIEW-016 S2: a link to a heading puts it at the reading line, below the band", async (t) => {
  const walk = await openWalk(t, { files: fixtures(NAV, TRAIL, OTTER), open: TRAIL });
  if (!walk) return;
  await shows(walk.page, "Pond note 20:");
  await walk.page.locator(`${CONTENT} a`, { hasText: "pond" }).click();
  await until("the heading at the reading line", async () => await offLine(walk.page, "The pond") <= 4);
  await until("the band", async () => (await walk.page.evaluate(stickyBand)).lines.length > 0);
  await settle(walk.page);
  assert.equal((await walk.page.evaluate(stickyBand)).lines[0], "# Trail notes");
  assert.equal(await walk.page.locator(`${CONTENT} h2`, { hasText: "The pond" }).evaluate(startsBelowBand), true);
  assert.ok(await offLine(walk.page, "The pond") <= 4);
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-017#S1
test("walk PREVIEW-017 S1: with Anchor on, the two panes scroll together", async (t) => {
  const file = "navigation-guide.md";
  const files = fixtures(NAV, file);
  const vs = await openWindow(t, { files, settings: { [FOLLOW]: { globalValue: false } } });
  if (!vs) return;
  vs.openFile(file);
  const page = await sidePreview(vs);
  const button = page.locator(`[${ANCHOR}]`);
  const forests = lineOf(files[file]!, "## Forests");
  vs.scrollEditor(file, forests);
  await settle(page);
  assert.equal(await button.getAttribute("aria-pressed"), "false");
  assert.equal(await page.evaluate(() => scrollY), 0, "the preview does not follow yet");

  await pressToolbar(page, ANCHOR);
  await until("the button to say so", async () => await button.getAttribute("aria-pressed") === "true");
  await until("the first visible line in the preview", async () => await offLine(page, "Forests") <= 4);

  vs.scrollEditor(file, lineOf(files[file]!, "## Mountains"));
  await until("the preview to follow the editor", async () => await offLine(page, "Mountains") <= 4);
  await settle(page);

  await readAt(page, "Forest note 1:");
  const top = (): number => vs.editor(file).visibleRanges[0]!.start.line + 1;
  await until("the editor to follow the preview", () => top() >= forests - 5 && top() <= forests + 2);

  await pressToolbar(page, "data-sphinx-preview-refresh");
  await settle(page);
  await ready(page);
  assert.equal(await button.getAttribute("aria-pressed"), "true", "the choice is kept");
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-017#S2
test("walk PREVIEW-017 S2: the block of the cursor is outlined", async (t) => {
  const file = "navigation-guide.md";
  const files = fixtures(NAV, file);
  const window = await openWindow(t, { files });
  if (!window) return;
  window.openFile(file);
  const page = await sidePreview(window);
  window.setSetting(MARK, true);
  await settle(page);
  await ready(page);

  for (const note of ["River note 2:", "River note 3:"]) {
    window.moveCursor(file, lineOf(files[file]!, note));
    window.type(file, "Marked. ");
    await until(`${note} to be outlined`, async () => await page.locator(CURRENT).count() === 1
      && (await page.locator(CURRENT).innerText()).includes(note));
    assert.notEqual(await page.locator(CURRENT).evaluate((block) => getComputedStyle(block).outlineStyle), "none");
  }
});

// @tests_req StRS-MDOKFSTUDIO-PREVIEW-018#S1
test("walk PREVIEW-018 S1: Export writes the page as read, in one file", async (t) => {
  const file = "navigation-export.md";
  const walk = await openWalk(t, { files: fixtures(NAV, file, "navigation-mark.svg"), open: file });
  if (!walk) return;
  await shows(walk.page, "Each count was made at dawn");
  await walk.page.locator(`${CONTENT} mark[data-okf-comment-thread]`).waitFor();
  // A new workspace starts in Cream: Current comes next, then Dark.
  await pressToolbar(walk.page, THEME);
  await pressToolbar(walk.page, THEME);
  await until("the dark theme", async () => await root(walk.page, "data-sphinx-preview-theme-mode") === "dark");
  await pressToolbar(walk.page, WIDTH);
  await walk.page.locator(`${CONTENT} h2`, { hasText: "Method" }).locator("[data-okf-fold-toggle]").click();
  await until("the section to be folded", async () => !(await walk.page.getByText("Each count was made").isVisible()));
  const width = await root(walk.page, "data-sphinx-preview-width");
  assert.ok(width, "a width mode is chosen");

  walk.answerSaveDialog("field-report.html");
  await pressToolbar(walk.page, EXPORT);
  let exported = "";
  await until("the file to be written", async () => {
    exported = await walk.textOf("field-report.html").catch(() => "");
    return exported.includes("</html>");
  });

  const exportedPage = await walk.context.newPage();
  await exportedPage.setContent(exported);
  assert.equal(await exportedPage.locator("html").getAttribute("data-sphinx-preview-theme-mode"), "dark");
  assert.equal(await exportedPage.locator("html").getAttribute("data-sphinx-preview-width"), width);
  assert.match(exported, /<style data-studio-export-preview>/u);
  assert.match(exported, /<img[^>]+src="data:image\/svg\+xml;base64,/u);
  assert.doesNotMatch(exported, /<script/iu);
  assert.ok(await exportedPage.getByText("Each count was made at dawn").isVisible(), "the folded section is open");
  assert.match(await exportedPage.locator("body").innerText(), /twelve herons/u);
  assert.doesNotMatch(await exportedPage.locator("body").innerHTML(), /Count them again|data-okf-comment/u, "no comment");
  assert.equal(await exportedPage.locator("body :is(button, input, textarea, select, [contenteditable])").count(), 0);
  await exportedPage.close();
});
