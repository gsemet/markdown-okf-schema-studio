/**
 * A selection on a page that holds a MyST `% text` comment line, in Chromium on the built preview. The
 * line stays in the page as a DOM comment node, wherever it is: the Comment button opens the box, Save
 * writes the thread around the passage, and Ctrl/Cmd+C copies the Markdown.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Page } from "playwright-core";

import type { CommentSelection } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { around, boundary, hostSays, posted } from "./textGripsPage";

const CONTENT = "#sphinx-myst-preview-content";
const paragraph = (rank: number): string => `${CONTENT} > p:nth-of-type(${rank})`;

/** The page of the request: a comment line between two lines. */
const BETWEEN = "one\n% a comment line\ntwo\n";
const LAST_LINE = "% a last comment line";
const AT_END = `Alpha words here.\n\nSome **bold** words.\n\n${LAST_LINE}\n`;
const IN_ITEM = "Intro.\n\n- first item\n  % a comment line\n- second item\n\nAfter.\n";
const IN_DEFINITION = "Intro.\n\nTerm\n: Definition text\n  % a comment line\n\nAfter.\n";

/** Runs `run` on a tab of the built page of `source`, and fails on any error the page raised meanwhile. */
async function onPage(t: TestContext, source: string, run: (page: Page) => Promise<void>): Promise<void> {
  const pagePath = await buildPage(source);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const errors: string[] = [];
    const page = await openPage(browser, pagePath, async (tab) => { tab.on("pageerror", (error) => errors.push(error.message)); });
    // An error comes first: it names the cause of what `run` then misses.
    try {
      await run(page);
      await drawn(page);
    } finally {
      assert.deepEqual(errors, [], "the page raised no error");
    }
  } finally {
    await browser.close();
  }
}

/** Drags the mouse from the character `from` of the text of one element to the character `to` of another. */
async function drag(page: Page, from: readonly [string, number], to: readonly [string, number]): Promise<void> {
  const start = await boundary(page, from[0], from[1]);
  const end = await boundary(page, to[0], to[1]);
  // A press inside a selection would drag its text instead of selecting.
  await page.evaluate(() => window.getSelection()!.removeAllRanges());
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  await drawn(page);
}

async function tripleClick(page: Page, selector: string): Promise<void> {
  await page.click(selector, { clickCount: 3 });
  await drawn(page);
}

const selectedText = (page: Page): Promise<string> => page.evaluate(() => window.getSelection()!.toString().trim());

/** Presses the Comment button and waits for the box. */
async function openBox(page: Page, expected: string): Promise<void> {
  assert.equal(await selectedText(page), expected, "the gesture selected the passage");
  await page.click("[data-okf-comment-create]", { timeout: TIMEOUT_MS });
  await page.waitForSelector("[data-okf-comment-compose-input]", { timeout: 5_000 });
}

type Gesture = readonly [name: string, source: string, select: (page: Page) => Promise<void>, expected: string];

async function opensTheBox(t: TestContext, rows: readonly Gesture[]): Promise<void> {
  for (const [name, source, select, expected] of rows) {
    await t.test(name, (sub) => onPage(sub, source, async (page) => {
      await select(page);
      await openBox(page, expected);
    }));
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S8
test("the box opens on a page with a % comment line between two lines", { timeout: 240_000 }, async (t) => {
  await opensTheBox(t, [
    ["the first paragraph", BETWEEN, (page) => drag(page, [paragraph(1), 0], [paragraph(1), 3]), "one"],
    ["the second paragraph", BETWEEN, (page) => drag(page, [paragraph(2), 0], [paragraph(2), 3]), "two"],
    ["from the first to the second", BETWEEN, (page) => drag(page, [paragraph(1), 0], [paragraph(2), 3]), "one\n\ntwo"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S8
test("the box opens on a page whose last line is a % comment line", { timeout: 240_000 }, async (t) => {
  await opensTheBox(t, [
    ["a word", AT_END, (page) => drag(page, [paragraph(1), 6], [paragraph(1), 11]), "words"],
    ["a triple click on a paragraph", AT_END, (page) => tripleClick(page, paragraph(1)), "Alpha words here."],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S8
test("the box opens on a triple click on a list item or a definition that ends in a % comment line",
  { timeout: 240_000 }, async (t) => {
    await opensTheBox(t, [
      ["a tight list item", IN_ITEM, (page) => tripleClick(page, `${CONTENT} li:first-child p`), "first item"],
      ["a definition", IN_DEFINITION, (page) => tripleClick(page, `${CONTENT} dd`), "Definition text"],
    ]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S8
test("Save on a page ending in a % comment line posts the passage and the thread is written around it",
  { timeout: 120_000 }, (t) => onPage(t, AT_END, async (page) => {
    // The last paragraph: the one right above the comment line.
    await drag(page, [paragraph(2), 10], [paragraph(2), 15]);
    await openBox(page, "words");
    await page.fill("[data-okf-comment-compose-input]", "About this.", { timeout: TIMEOUT_MS });
    await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
    const [message] = await posted(page, "previewCommentCreate");
    const { selection } = message as unknown as { selection: CommentSelection };
    const read = { line: 3, endLine: 3, text: "Some bold words." };
    assert.deepEqual(selection, { kind: "range", start: { ...read, offset: 10 }, end: { ...read, offset: 15 } });
    const placed = await planNewThread(AT_END, selection, {
      id: "t_1",
      resolved: false,
      comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-23T00:00:00.000Z", body: "About this." }],
    });
    assert.ok("edits" in placed, JSON.stringify(placed));
    const written = applyTextEdits(AT_END, placed.edits);
    assert.ok(written.includes(`Some **bold** ${around("t_1", "words")}.\n`), JSON.stringify(written));
    assert.ok(written.split("\n").includes(LAST_LINE), JSON.stringify(written));
  }));

/** Gives the page the source text of its render, copies with the keyboard and returns what the copy event held. */
async function copy(page: Page, source: string): Promise<{ text: string; prevented: boolean }> {
  await hostSays(page, { type: "previewSourceText", text: source });
  await page.evaluate(() => {
    Object.assign(window, { __copied: undefined });
    // On the window: the page's own listener, on the document, has run.
    window.addEventListener("copy", (event) => {
      Object.assign(window, {
        __copied: { text: event.clipboardData!.getData("text/plain"), prevented: event.defaultPrevented },
      });
    }, { once: true });
  });
  await page.keyboard.press("ControlOrMeta+c");
  const copied = await page.waitForFunction(() => (window as unknown as { __copied?: unknown }).__copied,
    undefined, { timeout: TIMEOUT_MS });
  return (await copied.jsonValue()) as { text: string; prevented: boolean };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
test("a copy of a word on a page ending in a % comment line puts its Markdown on the clipboard",
  { timeout: 120_000 }, (t) => onPage(t, AT_END, async (page) => {
    await drag(page, [`${CONTENT} strong`, 0], [`${CONTENT} strong`, 4]);
    assert.equal(await selectedText(page), "bold");
    // The exact cut of the source (the delimiters are added only with `preview.rawCopy.balanceEdges`).
    assert.deepEqual(await copy(page, AT_END), { text: "bold", prevented: true });
    // From inside the bold word to the next one: the closing delimiters are in the Markdown.
    await drag(page, [`${CONTENT} strong`, 0], [paragraph(2), 15]);
    assert.equal(await selectedText(page), "bold words");
    assert.deepEqual(await copy(page, AT_END), { text: "bold** words", prevented: true });
  }));

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
test("a copy from one paragraph to the next gives the source between them, the % comment line included",
  { timeout: 120_000 }, (t) => onPage(t, BETWEEN, async (page) => {
    await drag(page, [paragraph(1), 0], [paragraph(2), 3]);
    // The two paragraphs are the whole document, so the source comes whole.
    assert.deepEqual(await copy(page, BETWEEN), { text: BETWEEN, prevented: true });
  }));
