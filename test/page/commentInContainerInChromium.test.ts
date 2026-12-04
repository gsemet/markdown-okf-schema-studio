/**
 * A comment on text inside a table cell, a list item or an admonition (CR 543, Amendment 1), in
 * Chromium on the real preview: the words are selected, the Comment button opens the box and Save
 * posts the selection; the test plays the host's part with the host's planner (the thread is written
 * into the Markdown text), then shows the written text with its threads and reads the highlight.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

import type { CommentSelection } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const THREAD = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-04T00:00:00.000Z", body: "About this." }],
};
const S = "<!-- COMMENT:t_1:start -->";
const E = "<!-- COMMENT:t_1:end -->";
const PIPE = "Intro.\n\n| Step | Time |\n| --- | --- |\n| Backend | 120 ms |\n| Frontend | 80 ms |\n";

interface Posted {
  type: string;
  [field: string]: unknown;
}

/** Selects the characters `from` to `to` of the first non-blank text node of the first `selector` whose text is `text`. */
async function selectIn(page: Page, selector: string, text: string, from: number, to: number): Promise<void> {
  await page.evaluate(([selector, text, from, to]) => {
    const element = [...document.querySelectorAll(`#sphinx-myst-preview-content ${selector}`)]
      .find((candidate) => candidate.textContent!.trim() === text)!;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode()!;
    while (node.textContent!.trim() === "") node = walker.nextNode()!;
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, [selector, text, from, to] as const);
}

/** Saves a comment on the current selection and returns the selection the page posts. */
async function saveComment(page: Page): Promise<CommentSelection> {
  await page.click("[data-okf-comment-create]", { timeout: TIMEOUT_MS });
  await page.fill("[data-okf-comment-compose-input]", "About this.");
  await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
  const created = await page.waitForFunction(() => (window as unknown as { __posted: Posted[] }).__posted
    .find((message) => message.type === "previewCommentCreate"), undefined, { timeout: TIMEOUT_MS });
  return ((await created.jsonValue()) as unknown as { selection: CommentSelection }).selection;
}

/** The written text shown with its threads: the highlights of `t_1`, each with its text and its cell. */
async function highlights(page: Page, written: string): Promise<Array<{ text: string; cell: string | null }>> {
  const ready = (await page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted))
    .find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
    threads: await postedDocumentThreads(written),
  });
  await page.waitForSelector("mark[data-okf-comment-thread=t_1]", { timeout: TIMEOUT_MS });
  await drawn(page);
  return page.evaluate(() => [...document.querySelectorAll("mark[data-okf-comment-thread=t_1]")].map((mark) => ({
    text: mark.textContent!,
    cell: mark.closest("td, th")?.textContent?.trim() ?? null,
  })));
}

/** Selects, saves, writes the thread as the host does, and returns the written text and its highlights. */
async function commentOn(
  t: Parameters<typeof launch>[0],
  source: string,
  select: (page: Page) => Promise<void>,
  check: (selection: CommentSelection) => void = () => undefined,
): Promise<{ written: string; marks: Array<{ text: string; cell: string | null }> } | undefined> {
  const pagePath = await buildPage(source);
  const browser = await launch(t);
  if (!browser) return undefined;
  try {
    const page = await openPage(browser, pagePath);
    await select(page);
    const selection = await saveComment(page);
    check(selection);
    const placed = await planNewThread(source, selection, THREAD);
    assert.ok("edits" in placed, JSON.stringify(placed));
    const written = applyTextEdits(source, placed.edits);
    const shown = await openPage(browser, await buildPage(written, undefined, pagePath));
    return { written, marks: await highlights(shown, written) };
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S1
test("a comment on words of a pipe table cell is written around those words and highlights only them",
  { timeout: 120_000 }, async (t) => {
    const result = await commentOn(t, PIPE, (page) => selectIn(page, "td", "120 ms", 0, 3), (selection) => {
      assert.equal(selection.kind, "range", "the page posts the two ends of the words, not the whole table");
    });
    if (!result) return;
    assert.ok(result.written.includes(`| Backend | ${S}120${E} ms |`), result.written);
    assert.deepEqual(result.marks, [{ text: "120", cell: "120 ms" }]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("a comment over two cells highlights the text of each cell between the ends", { timeout: 120_000 }, async (t) => {
  const result = await commentOn(t, PIPE, async (page) => {
    await page.evaluate(() => {
      const cells = [...document.querySelectorAll("#sphinx-myst-preview-content td")];
      const first = cells.find((cell) => cell.textContent!.trim() === "120 ms")!.firstChild!;
      const last = cells.find((cell) => cell.textContent!.trim() === "Frontend")!.firstChild!;
      const range = document.createRange();
      range.setStart(first, 0);
      range.setEnd(last, 8);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
  });
  if (!result) return;
  assert.ok(result.written.includes(`| Backend | ${S}120 ms |\n| Frontend${E} | 80 ms |`), result.written);
  assert.deepEqual(result.marks, [{ text: "120 ms", cell: "120 ms" }, { text: "Frontend", cell: "Frontend" }]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("a comment on the first word of an untitled note highlights that word, not the title or the line break",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n:::{note}\nFirst line of note.\n:::\n";
    const result = await commentOn(t, source, (page) => selectIn(page, "p", "First line of note.", 0, 5));
    if (!result) return;
    // The start of a line takes no marker: the start marker ends the line of text before the note.
    assert.ok(result.written.includes(`Intro.${S}\n\n:::{note}\nFirst${E} line`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["First"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("a comment on the first word of a list item highlights that word only", { timeout: 120_000 }, async (t) => {
  const source = "Intro.\n\n- First item\n- Second item text\n";
  const result = await commentOn(t, source, (page) => selectIn(page, "li", "Second item text", 0, 6));
  if (!result) return;
  assert.ok(result.written.includes(`- First item${S}\n- Second${E} item text`), result.written);
  assert.deepEqual(result.marks.map((mark) => mark.text), ["Second"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S1
test("a selection that starts inside a code span of a cell is written and highlighted around the whole code span",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n| A | B |\n| --- | --- |\n| x `foobar` y | z |\n";
    const result = await commentOn(t, source, (page) => page.evaluate(() => {
      const code = document.querySelector("#sphinx-myst-preview-content td code")!;
      const after = code.nextSibling!;
      const range = document.createRange();
      range.setStart(code.firstChild!, 2);
      range.setEnd(after, after.textContent!.indexOf("y") + 1);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    }), (selection) => assert.equal(selection.kind, "range", "the page posts the two ends, not the whole table"));
    if (!result) return;
    assert.ok(result.written.includes(`| x ${S}\`foobar\` y${E} | z |`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["foobar", " y"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
test("a selection inside a role or inline math of a list item is written and highlighted around the whole construct",
  { timeout: 120_000 }, async (t) => {
    for (const [source, selector, written, marked] of [
      ["Intro.\n\n- Role {abbr}`HTML (markup)` end\n- other\n", "abbr", `- Role ${S}{abbr}\`HTML (markup)\`${E} end`, "HTML"],
      ["Intro.\n\n- Sum $a+b$ here\n- other\n", ".math-inline", `- Sum ${S}$a+b$${E} here`, "a+b"],
    ] as const) {
      const result = await commentOn(t, source, (page) => page.evaluate((selector) => {
        const element = document.querySelector(`#sphinx-myst-preview-content li ${selector}`)!;
        const range = document.createRange();
        range.selectNodeContents(element);
        window.getSelection()!.removeAllRanges();
        window.getSelection()!.addRange(range);
      }, selector), (selection) => assert.equal(selection.kind, "range", `${selector}: the page posts the two ends, not the whole list`));
      if (!result) return;
      assert.ok(result.written.includes(written), result.written);
      assert.equal(result.marks.map((mark) => mark.text).join("").replace(/\s+/gu, ""), marked.replace(/\s+/gu, ""), selector);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("a comment on the first word of a list item after a hard break highlights that word only", { timeout: 120_000 }, async (t) => {
  const source = "Intro.\n\n- first line  \n- Second item\n";
  const result = await commentOn(t, source, (page) => selectIn(page, "li", "Second item", 0, 6));
  if (!result) return;
  // The start marker goes before the two spaces: after them, the spaces would become text.
  assert.ok(result.written.includes(`- first line${S}  \n- Second${E} item`), result.written);
  assert.deepEqual(result.marks.map((mark) => mark.text), ["Second"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("a comment on a line after a backslash hard break highlights the selected word only", { timeout: 120_000 }, async (t) => {
  const source = "Intro.\n\nFirst line\\\nSecond line.\n";
  const result = await commentOn(t, source, (page) => page.evaluate(() => {
    // The text after the line break is its own text node.
    const walker = document.createTreeWalker(document.querySelector("#sphinx-myst-preview-content")!, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && !node.textContent!.includes("Second")) node = walker.nextNode();
    const from = node!.textContent!.indexOf("Second");
    const range = document.createRange();
    range.setStart(node!, from);
    range.setEnd(node!, from + 6);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }));
  if (!result) return;
  assert.ok(result.written.includes(`First line${S}\\\nSecond${E} line.`), result.written);
  assert.deepEqual(result.marks.map((mark) => mark.text.trim()).filter(Boolean), ["Second"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("after an item ending in a literal backslash, the highlight also takes that backslash (known limit)",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n- one\\\n- Two words\n";
    const result = await commentOn(t, source, (page) => selectIn(page, "li", "Two words", 0, 3));
    if (!result) return;
    // A marker after the backslash would escape its `<`: it goes before it, and the backslash, shown
    // as text at the end of the item, is highlighted with the selection.
    assert.ok(result.written.includes(`- one${S}\\\n- Two${E} words`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["\\", "Two"]);
  });
