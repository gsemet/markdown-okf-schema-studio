/**
 * Requirement test of the click on an Excalidraw drawing, with the real page runtime and the
 * shipped drawer in headless Chromium: a drawing of a file is a link to that file (reading mode
 * follows it, edit mode follows it on Ctrl+click and edits the block on a plain click), a drawing
 * written in the document only reveals its lines in reading mode and edits in edit mode.
 * Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Locator, Page } from "playwright-core";

import { openPreviewPage } from "./chartPage";
import { CASCADIA, sampleScene } from "./excalidrawScenes";

interface Posted {
  readonly type: string;
  readonly request?: string;
  readonly line?: number;
}

const DOCUMENT = [
  "# Click",
  "",
  "```{excalidraw} drawings/a.excalidraw",
  "```",
  "",
  "```excalidraw",
  sampleScene([{ text: "In the document", fontFamily: CASCADIA }]),
  "```",
  "",
].join("\n");

const posted = (page: Page): Promise<Posted[]> => page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted);

/** The messages posted by `action`, once the page has posted `count` of them or `settle` ms have passed. */
async function postedBy(page: Page, action: () => Promise<void>): Promise<Posted[]> {
  const before = (await posted(page)).length;
  await action();
  await page.waitForTimeout(400);
  return (await posted(page)).slice(before);
}

const IMAGES = ".myst-excalidraw-figure .myst-excalidraw-diagram > img";

const FILES = { "drawings/a.excalidraw": sampleScene([{ text: "From a file", fontFamily: CASCADIA }]) };

/** Opens the page, waits for its two drawings, and runs `check` with the page and the two pictures. */
async function withDrawings(t: TestContext, check: (page: Page, file: Locator, inDocument: Locator) => Promise<void>): Promise<void> {
  const opened = await openPreviewPage(DOCUMENT, FILES, "light", "cream", "excalidraw", { pageRuntime: true });
  if (!opened) {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  try {
    const { page, problems } = opened;
    await page.waitForFunction(() => document.querySelectorAll('.myst-excalidraw-diagram[data-render-state="rendered"]').length === 2, undefined, { timeout: 60_000 });
    assert.equal(await page.locator("a.myst-diagram-file").count(), 1, "only the drawing of a file is a link");
    assert.equal(await page.locator("a.myst-diagram-file").getAttribute("data-sphinx-preview-navigation"), "drawings/a.excalidraw");
    await check(page, page.locator(IMAGES).nth(0), page.locator(IMAGES).nth(1));
    assert.deepEqual(problems, []);
  } finally {
    await opened.close();
  }
}

const toEditMode = async (page: Page): Promise<void> => {
  await page.locator("[data-sphinx-preview-edit-toggle]").click();
  await page.waitForTimeout(200);
};

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S1
test("reading mode: a click on an Excalidraw drawing of a file follows its link, one of the document reveals its lines", (t) => withDrawings(t, async (page, file, inDocument) => {
  const followed = await postedBy(page, () => file.click());
  assert.deepEqual(followed.filter((message) => message.type === "previewLink").map((message) => message.request), ["drawings/a.excalidraw"]);
  assert.equal(followed.some((message) => message.type === "previewEditOpen"), false, "reading mode opens no editor");
  const revealed = await postedBy(page, () => inDocument.click());
  assert.equal(revealed.some((message) => message.type === "previewReveal"), true, "a drawing of the document reveals its lines");
  assert.equal(revealed.some((message) => message.type === "previewLink" || message.type === "previewEditOpen"), false);
}));

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("edit mode: Ctrl+click on an Excalidraw drawing of a file follows its link and opens no editor", (t) => withDrawings(t, async (page, file) => {
  await toEditMode(page);
  const followed = await postedBy(page, () => file.click({ modifiers: ["Control"] }));
  assert.deepEqual(followed.filter((message) => message.type === "previewLink").map((message) => message.request), ["drawings/a.excalidraw"]);
  assert.equal(followed.some((message) => message.type === "previewEditOpen"), false, "Ctrl+click opens no editor");
}));

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("edit mode: a plain click on an Excalidraw drawing of a file edits its block and opens nothing", (t) => withDrawings(t, async (page, file) => {
  await toEditMode(page);
  const edited = await postedBy(page, () => file.click());
  assert.equal(edited.filter((message) => message.type === "previewEditOpen").length, 1, "the source editor of the block opens");
  assert.equal(edited.some((message) => message.type === "previewLink"), false, "the file is not opened");
}));

// @tests_req SwRS-MDOKFSTUDIO-DIAG-137#S2
test("edit mode: a plain click on an Excalidraw drawing written in the document edits its block", (t) => withDrawings(t, async (page, _file, inDocument) => {
  await toEditMode(page);
  const edited = await postedBy(page, () => inDocument.click());
  assert.equal(edited.filter((message) => message.type === "previewEditOpen").length, 1);
}));
