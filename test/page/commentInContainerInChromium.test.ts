/**
 * A comment on text inside a table cell, a list item or an admonition (CR 543, Amendment 1), in
 * Chromium on the real preview: the words are selected, the Comment button opens the box and Save
 * posts the selection; the test plays the host's part with the host's planner (the thread is written
 * into the Markdown text), then shows the written text with its threads and reads the highlight.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { Page } from "playwright-core";

import type { CommentSelection } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, closePages, drawn, fileBrowser, openPage, TIMEOUT_MS } from "./chromiumPage";
import { grips, highlighted, postThreads } from "./textGripsPage";
import { testSteps } from "../shared/testSteps";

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

/** Selects the first `word` of the page's text. */
const selectWord = (page: Page, word: string): Promise<void> => page.evaluate((word) => {
  const walker = document.createTreeWalker(document.querySelector("#sphinx-myst-preview-content")!, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode()!;
  while (!node.textContent!.includes(word)) node = walker.nextNode()!;
  const range = document.createRange();
  range.setStart(node, node.textContent!.indexOf(word));
  range.setEnd(node, node.textContent!.indexOf(word) + word.length);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}, word);

/** What the page holds when saving a comment fails: the selection, the Comment button, the box, the messages. */
async function commentPageState(page: Page): Promise<string> {
  const element = async (selector: string) => ({
    exists: await page.locator(selector).count() > 0,
    visible: await page.locator(selector).first().isVisible(),
  });
  return JSON.stringify({
    selection: await page.evaluate(() => window.getSelection()?.toString() ?? ""),
    createButton: await element("[data-okf-comment-create]"),
    composeBox: await element("[data-okf-comment-compose-input]"),
    posted: await page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted.map((message) => message.type)),
  });
}

/** Saves a comment on the current selection and returns the selection the page posts. */
async function saveComment(page: Page): Promise<CommentSelection> {
  try {
    await page.click("[data-okf-comment-create]", { timeout: TIMEOUT_MS });
    await page.fill("[data-okf-comment-compose-input]", "About this.", { timeout: TIMEOUT_MS });
    await page.click("[data-okf-comment-compose-save]", { timeout: TIMEOUT_MS });
    const created = await page.waitForFunction(() => (window as unknown as { __posted: Posted[] }).__posted
      .find((message) => message.type === "previewCommentCreate"), undefined, { timeout: TIMEOUT_MS });
    return ((await created.jsonValue()) as unknown as { selection: CommentSelection }).selection;
  } catch (error) {
    const state = await commentPageState(page).catch((reason: unknown) => `unreadable: ${String(reason)}`);
    throw new Error(`${String(error)}\nThe page at the failure: ${state}`, { cause: error });
  }
}

/** The written text shown with its threads: the highlights of `t_1`, each with its text and its cell. */
async function highlights(
  page: Page,
  written: string,
  shown = "mark[data-okf-comment-thread=t_1]",
): Promise<Array<{ text: string; cell: string | null }>> {
  const ready = (await page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted))
    .find((message) => message.type === "previewReady")!;
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewComments", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
    threads: await postedDocumentThreads(written),
  });
  await page.waitForSelector(shown, { timeout: TIMEOUT_MS });
  await drawn(page);
  return page.evaluate(() => [...document.querySelectorAll("mark[data-okf-comment-thread=t_1]")].map((mark) => ({
    text: mark.textContent!,
    cell: mark.closest("td, th")?.textContent?.trim() ?? null,
  })));
}

/** Selects, saves, writes the thread as the host does, and returns the written text and its highlights. */
async function commentOn(
  t: Parameters<typeof fileBrowser>[0],
  source: string,
  select: (page: Page) => Promise<void>,
  check: (selection: CommentSelection) => void = () => undefined,
): Promise<{ written: string; marks: Array<{ text: string; cell: string | null }> } | undefined> {
  const pagePath = await buildPage(source);
  const browser = await fileBrowser(t);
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
    await closePages(browser);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
test("a comment on words of a pipe table cell is written around those words and highlights only them",
  { timeout: 120_000 }, async (t) => {
    const result = await commentOn(t, PIPE, (page) => selectIn(page, "td", "120 ms", 0, 3), (selection) => {
      assert.equal(selection.kind, "range", "the page posts the two ends of the words, not the whole table");
    });
    if (!result) return;
    assert.ok(result.written.includes(`| Backend | ${S}120${E} ms |`), result.written);
    assert.deepEqual(result.marks, [{ text: "120", cell: "120 ms" }]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a comment on the first word of an untitled note highlights that word, not the title or the line break",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n:::{note}\nFirst line of note.\n:::\n";
    const result = await commentOn(t, source, (page) => selectIn(page, "p", "First line of note.", 0, 5));
    if (!result) return;
    // The start marker stands alone on the line above the word (CR 653): the line never starts with it followed by text.
    assert.ok(result.written.includes(`:::{note}\n${S}\nFirst${E} line`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["First"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a comment on the first word of a list item highlights that word only", { timeout: 120_000 }, async (t) => {
  const source = "Intro.\n\n- First item\n- Second item text\n";
  const result = await commentOn(t, source, (page) => selectIn(page, "li", "Second item text", 0, 6));
  if (!result) return;
  // The start marker stands alone after the item mark; the text moves to the next line, indented (CR 653).
  assert.ok(result.written.includes(`- First item\n- ${S}\n  Second${E} item text`), result.written);
  assert.deepEqual(result.marks.map((mark) => mark.text), ["Second"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a comment on the first word of a list item after a hard break highlights that word only", { timeout: 120_000 }, async (t) => {
  const source = "Intro.\n\n- first line  \n- Second item\n";
  const result = await commentOn(t, source, (page) => selectIn(page, "li", "Second item", 0, 6));
  if (!result) return;
  // The hard break stays on its line: the start marker stands alone after the next item's mark (CR 653).
  assert.ok(result.written.includes(`- first line  \n- ${S}\n  Second${E} item`), result.written);
  assert.deepEqual(result.marks.map((mark) => mark.text), ["Second"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("after an item ending in a literal backslash, the highlight is the selected word only",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n- one\\\n- Two words\n";
    const result = await commentOn(t, source, (page) => selectIn(page, "li", "Two words", 0, 3));
    if (!result) return;
    // The start marker stands alone after the next item's mark (CR 653): no marker follows the backslash, so
    // the backslash is no longer in the highlight.
    assert.ok(result.written.includes(`- one\\\n- ${S}\n  Two${E} words`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["Two"]);
  });

/** A 40 by 24 grey picture: the images of these documents are drawn, so a highlight can frame them. */
const PICTURE = "iVBORw0KGgoAAAANSUhEUgAAACgAAAAYCAIAAAAH5iiXAAAAJElEQVR42u3NAQkAAAwDoEVf9MU4HC1geiRisVgsFovFYvGfeGn/oEzmVAbtAAAAAElFTkSuQmCC";

/** The highlights of `t_1`: wrapped text, and framed images with the outline the page draws on them. */
const framed = (page: Page): Promise<string[]> => page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>("#sphinx-myst-preview-content [data-okf-comment-thread=t_1]")].map((element) => {
    if (element.tagName !== "IMG") return element.textContent!.trim();
    const style = getComputedStyle(element);
    return `<img ${element.getAttribute("alt")}> ${(element as HTMLImageElement).naturalWidth}px `
      + `${style.outlineStyle} ${style.outlineWidth}`;
  }).filter((entry) => entry !== ""));

/**
 * `commentOn` for a passage with an image or a link: the selection goes from `from` to `to`, each a
 * point `[selector, offset]`, `offset` in the text of the element, or a child index after "before:"
 * (the image itself has no text to start in).
 */
async function commentBetween(
  t: Parameters<typeof fileBrowser>[0],
  source: string,
  from: Point,
  to: Point,
): Promise<{ written: string; marks: string[] } | undefined> {
  const step = testSteps(t);
  step("render the document");
  const pagePath = await buildPage(source);
  fs.writeFileSync(path.join(path.dirname(pagePath), "a.png"), Buffer.from(PICTURE, "base64"));
  step("start Chromium, once for the file");
  const browser = await fileBrowser(t);
  if (!browser) return undefined;
  try {
    step("open the page");
    const page = await openPage(browser, pagePath);
    step("select");
    await page.evaluate(([from, to]) => {
      const point = ([selector, at]: readonly [string, number | "before" | "after"]): [Node, number] => {
        const element = document.querySelector(`#sphinx-myst-preview-content ${selector}`)!;
        if (typeof at === "number") return [element.firstChild!, at < 0 ? element.firstChild!.textContent!.length + 1 + at : at];
        const index = [...element.parentNode!.childNodes].indexOf(element);
        return [element.parentNode!, at === "before" ? index : index + 1];
      };
      const range = document.createRange();
      range.setStart(...point(from));
      range.setEnd(...point(to));
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    }, [from, to] as const);
    step("save the comment");
    const selection = await saveComment(page);
    assert.equal(selection.kind, "range", "the page posts the two ends, not the whole block");
    step("write the thread and render it");
    const placed = await planNewThread(source, selection, THREAD);
    assert.ok("edits" in placed, JSON.stringify(placed));
    const written = applyTextEdits(source, placed.edits);
    const next = await buildPage(written, undefined, pagePath);
    step("open the written page");
    const shown = await openPage(browser, next);
    step("show the highlights");
    await highlights(shown, written, "[data-okf-comment-thread=t_1]");
    return { written, marks: await framed(shown) };
  } finally {
    step("close the pages");
    await closePages(browser);
  }
}

type Point = readonly [selector: string, at: number | "before" | "after"];
/** What `framed` reports for the picture: drawn, with the outline of a highlight. */
const IMAGE = "<img alt text> 40px solid 4px";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("a selection that ends or starts with an image of a cell is written outside the whole image, which is framed",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro.\n\n| A | B |\n| --- | --- |\n| x ![alt text](a.png) y | z |\n";
    const end = await commentBetween(t, source, ["td", 0], ["td img", "after"]);
    if (!end) return;
    assert.ok(end.written.includes(`${S}x ![alt text](a.png)${E} y | z |`), end.written);
    assert.deepEqual(end.marks, ["x", IMAGE]);
    const start = await commentBetween(t, source, ["td img", "before"], ["td:last-child", 1]);
    if (!start) return;
    assert.ok(start.written.includes(`| x ${S}![alt text](a.png) y | z${E} |`), start.written);
    assert.deepEqual(start.marks, [IMAGE, "y", "z"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("an image alone in a list item or first on its line is framed, the markers outside it",
  { timeout: 120_000 }, async (t) => {
    const alone = await commentBetween(t, "Intro.\n\n- First item\n- ![alt text](a.png)\n- Third\n",
      ["li", 0], ["li img", "after"]);
    if (!alone) return;
    assert.ok(alone.written.includes(`![alt text](a.png)${E}\n- Third`), alone.written);
    assert.deepEqual(alone.marks, ["First item", IMAGE]);
    const linked = await commentBetween(t, "Intro.\n\n- First\n- [![alt text](a.png)](b.md)\n",
      ["li", 0], ["li a", "after"]);
    if (!linked) return;
    // An image inside a link: the marker is outside the image, among the text of the link.
    assert.ok(linked.written.includes(`- [![alt text](a.png)${E}](b.md)`), linked.written);
    assert.deepEqual(linked.marks, ["First", IMAGE]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a framed image that is alone in its paragraph stays a centred figure", { timeout: 120_000 }, async (t) => {
  const written = `Intro.${S}\n\n![alt text](a.png)${E}\n\n<!-- COMMENT:t_1:thread\n`
    + `<comment id="c_1" name="Ada" date="2026-12-04T00:00:00.000Z">\nAbout this.\n</comment>\n-->\n`;
  const pagePath = await buildPage("Intro.\n");
  fs.writeFileSync(path.join(path.dirname(pagePath), "a.png"), Buffer.from(PICTURE, "base64"));
  const browser = await fileBrowser(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, await buildPage(written, undefined, pagePath));
    await highlights(page, written, "[data-okf-comment-thread=t_1]");
    assert.deepEqual(await framed(page), [IMAGE]);
    assert.equal(await page.evaluate(() => document
      .querySelector("#sphinx-myst-preview-content img")!.parentElement!.hasAttribute("data-sphinx-preview-figure")), true);
  } finally {
    await closePages(browser);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("a selection that ends or starts inside an autolink or a bare URL is written and highlighted around all of it",
  { timeout: 120_000 }, async (t) => {
    for (const url of ["<https://example.com/x>", "https://example.com/x"]) {
      const source = `Intro.\n\n| A | B |\n| --- | --- |\n| x ${url} y | z |\n`;
      const end = await commentBetween(t, source, ["td", 0], ["td a", 8]);
      if (!end) return;
      assert.ok(end.written.includes(`${S}x ${url}${E} y | z |`), end.written);
      assert.deepEqual(end.marks, ["x", "https://example.com/x"]);
      const start = await commentBetween(t, source, ["td a", 8], ["td:last-child", 1]);
      if (!start) return;
      assert.ok(start.written.includes(`| x ${S}${url} y | z${E} |`), start.written);
      assert.deepEqual(start.marks, ["https://example.com/x", "y", "z"]);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("words under a tag line that opens a block of raw HTML are highlighted by markers around the block",
  { timeout: 120_000 }, async (t) => {
    const rows: Array<[source: string, written: string]> = [
      ["Intro.\n\n<img src=\"a.png\" alt=\"alt text\">\ncaption words\n\nAfter.\n", `${S}\n\n<img src="a.png"`],
      ["Intro.\n\n- <span>\n  caption words\n- two\n\nAfter.\n", `${S}\n- <span>\n  caption words\n- two\n${E}`],
    ];
    for (const [source, written] of rows) {
      const result = await commentOn(t, source, (page) => selectWord(page, "caption"));
      if (!result) return;
      assert.ok(result.written.includes(written), JSON.stringify(result.written));
      assert.ok(result.marks.some((mark) => mark.text.includes("caption words")), JSON.stringify(result.marks));
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
test("a selection beside an image or a URL is written and highlighted on it",
  { timeout: 240_000 }, async (t) => {
    const url = "https://example.com/x";
    const rows: Array<[source: string, from: Point, to: Point, written: string, marks: string[]]> = [
      // A cell of the table starts with an image; the words of another cell are selected.
      ["Intro.\n\n| Step | Look |\n| --- | --- |\n| Login | ![alt text](a.png) |\n", ["td", 0], ["td", 5],
        `| ${S}Login${E} | ![alt text](a.png) |`, ["Login"]],
      // Markup before the image.
      ["Intro.\n\nSee [docs](b.md) ![alt text](a.png) now.\n", ["p + p", 0], ["p + p img", "after"],
        `![alt text](a.png)${E} now.`, ["See", "docs", IMAGE]],
      // A URL before a backslash hard break, and a URL inside underscore emphasis.
      [`Intro.\n\nSee ${url}\\\nnext end.\n`, ["p + p", 0], ["p + p a", -1], `See ${url}${E}\\`, ["See", url]],
      [`Intro.\n\nSee _${url}_ now.\n`, ["p + p", 0], ["p + p a", 8], `See _${url}${E}_ now.`, ["See", url]],
    ];
    for (const [source, from, to, written, marks] of rows) {
      const result = await commentBetween(t, source, from, to);
      if (!result) return;
      assert.ok(result.written.includes(written), `${JSON.stringify(result.written)} holds ${JSON.stringify(written)}`);
      assert.deepEqual(result.marks, marks, source);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("an img tag that is its own block is written and highlighted exactly",
  { timeout: 240_000 }, async (t) => {
    const image = "<img src=\"a.png\" alt=\"alt text\">";
    const rows: Array<[source: string, from: Point, to: Point, written: string, marks: string[]]> = [
      [`Intro.\n\n> ${image}\n\nAfter.\n`, ["blockquote img", "before"], ["blockquote + p", 5],
        `> ${S}\n> ${image}\n\nAfter${E}.`, [IMAGE, "After"]],
      [`Intro.\n\n> ${image}\n\nAfter.\n`, ["p", 0], ["blockquote img", "after"], `> ${image}\n> ${E}`, ["Intro.", IMAGE]],
      // Two tags the page shows in one paragraph: the end marker is between them.
      [`Intro.\n\n${image}\n\n${image}\n`, ["p", 0], ["p + p img", "after"], `${image}\n${E}\n\n`, ["Intro.", IMAGE]],
    ];
    for (const [source, from, to, written, marks] of rows) {
      const result = await commentBetween(t, source, from, to);
      if (!result) return;
      assert.ok(result.written.includes(written), `${JSON.stringify(result.written)} holds ${JSON.stringify(written)}`);
      assert.deepEqual(result.marks, marks, source);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("an img cell of a list-table, a glued address and a list-table in a note keep their markers",
  { timeout: 240_000 }, async (t) => {
    const image = "<img src=\"a.png\" alt=\"alt text\">";
    const rows: Array<[source: string, from: Point, to: Point, written: string, marks: string[]]> = [
      [`Intro.\n\n:::{list-table}\n* - words\n  - B\n* - D\n  - ${image}\n:::\n`, ["td p", 0], ["td img", "after"],
        `  - ${image}\n    ${E}\n:::`, ["words", "B", "D", IMAGE]],
      ["See ab_https://e.org/x now.\n", ["p", 7], ["p", 22], `See ab${S}_https://e.org/x${E} now.`,
        ["_https://e.org/x"]],
      // A list-table inside a note: the page cannot map its words (known limit).
      ["Intro.\n\n::::{note}\n:::{list-table}\n* - lead\n  - words\n:::\n::::\n", ["td p", 0], ["td p", 4],
        `${S}\n::::{note}`, ["lead", "words"]],
    ];
    for (const [source, from, to, written, marks] of rows) {
      const result = await commentBetween(t, source, from, to);
      if (!result) return;
      assert.ok(result.written.includes(written), `${JSON.stringify(result.written)} holds ${JSON.stringify(written)}`);
      assert.deepEqual(result.marks, marks, source);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a comment on a whole heading is written after its # marks and highlights the heading text",
  { timeout: 120_000 }, async (t) => {
    const source = "Intro paragraph.\n\n## Results\n\nBody text.\n";
    const result = await commentOn(t, source, (page) => selectIn(page, "h2", "Results", 0, 7));
    if (!result) return;
    assert.ok(result.written.includes(`Intro paragraph.\n\n## ${S}Results${E}\n`), result.written);
    assert.deepEqual(result.marks.map((mark) => mark.text), ["Results"]);
  });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
test("words of a footnote, a tight item, a table, a paragraph before math, a heading and a backslash line are highlighted alone",
  { timeout: 240_000 }, async (t) => {
    for (const [source, word] of [
      ["Intro.\n\nx[^1]\n\n[^1]: The first note.\n", "first"],
      ["Intro.\n\n- first words here\n  and second line\n- two\n", "second"],
      ["Intro.\n\nAlpha | Beta\n--- | ---\none | two\n", "two"],
      ["Intro.\n\n> | alpha | bravo |\n> | --- | --- |\n> | one | two |\n", "two"],
      ["Intro.\n\nplain words\n$$\nx = 1\n$$\n", "words"],
      ["Intro.\n\n1. item\n\n    ## Head title\n", "title"],
      ["Intro.\n\nsome plain words here\\\n<div>raw</div>\n", "plain"],
      ["Intro.\n\nsome plain words here\\\n---\n", "plain"],
    ] as const) {
      const result = await commentOn(t, source, (page) => selectWord(page, word));
      if (!result) return;
      assert.deepEqual(result.marks.map((mark) => mark.text), [word], JSON.stringify(result.written));
    }
  });

// A marker element that ends the note would bring back the 14px under its last paragraph.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a passage that ends on an img closing a note is framed there and adds no space under the image",
  { timeout: 240_000 }, async (t) => {
    const image = "<img src=\"a.png\" alt=\"alt text\">";
    const source = `Intro.\n\n:::{note}\nwords first\n\n<!-- c -->\n${image}\n:::\n\nAfter.\n`;
    const result = await commentBetween(t, source, ["p.admonition-title + p", 0], [".admonition img", "after"]);
    if (!result) return;
    assert.ok(result.written.includes(`${image}\n${E}\n:::`), JSON.stringify(result.written));
    assert.deepEqual(result.marks, ["words first", IMAGE]);
    const browser = await fileBrowser(t);
    if (!browser) return;
    try {
      const pagePath = await buildPage(source);
      fs.writeFileSync(path.join(path.dirname(pagePath), "a.png"), Buffer.from(PICTURE, "base64"));
      const height = async (target: string): Promise<number> => {
        const page = await openPage(browser, target);
        await page.waitForFunction(() => [...document.images].every((img) => img.complete), undefined, { timeout: TIMEOUT_MS });
        await drawn(page);
        return page.evaluate(() => document.querySelector("#sphinx-myst-preview-content .admonition")!.getBoundingClientRect().height);
      };
      const before = await height(pagePath);
      const after = await height(await buildPage(result.written, undefined, pagePath));
      assert.ok(Math.abs(after - before) < 7, `the note is ${before}px high without markers and ${after}px with them`);
    } finally {
      await closePages(browser);
    }
  });

// The first word of a body, a title or an item, in the places of the catalogue (CR 653): the selected word only is
// highlighted, and both grips show when the pointer is on it.
/**
 * The element and the text of the title a row selects a word in (a real selection of the page, not offsets). A tab title is
 * the label button of the page (chrome a reader cannot select): its word is covered by the planner rows of placementCatalogue.
 */
const TITLE_ELEMENTS: Record<string, [string, string]> = {
  "a word of a card title": [".myst-grid-card-title", "Card one"],
  "a word of an admonition title": ["p.admonition-title", "Heads up now"],
};

const FIRST_WORD_ROWS: Array<[string, string, string]> = [
  ["a nested admonition body", "Intro.\n\n::::{note}\nOuter line.\n\n:::{tip}\nInner words here.\n:::\n::::\n", "Inner"],
  ["the body of a titled admonition", "Intro.\n\n:::{note} Heads up\nBody words here.\n:::\n", "Body"],
  ["the second card of a grid", "Intro.\n\n::::{grid} 2\n\n:::{grid-item-card} One\nFirst card text.\n:::\n\n:::{grid-item-card} Two\nSecond card text.\n:::\n\n::::\n", "Second"],
  ["the body of the first tab", "Intro.\n\n::::{tab-set}\n:::{tab-item} Alpha\nAlpha tab text.\n:::\n:::{tab-item} Beta\nBeta tab text.\n:::\n::::\n", "Alpha"],
  ["a list item", "Intro.\n\n- First item\n- Second item text\n", "Second"],
  ["a GitHub alert", "Intro.\n\n> [!NOTE]\n> Alert words here.\n", "Alert"],
  ["a footnote", "Intro.\n\nx[^1]\n\n[^1]: The first note.\n", "The"],
  ["a word of a card title", "Intro.\n\n::::{grid} 2\n\n:::{grid-item-card} Card one\nFirst card text.\n:::\n\n::::\n", "Card"],
  ["a word of an admonition title", "Intro.\n\n:::{admonition} Heads up now\nBody words here.\n:::\n", "Heads"],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S4
test("the first word of a nested body, a card, a tab, an item, an alert, a footnote or a title is highlighted alone with both grips",
  { timeout: 480_000 }, async (t) => {
    for (const [name, source, word] of FIRST_WORD_ROWS) {
      const pagePath = await buildPage(source);
      const browser = await fileBrowser(t);
      if (!browser) return;
      try {
        const page = await openPage(browser, pagePath);
        // The word of a tab body is the first of its paragraph, not the label of the tab (the other tab is hidden).
        // A word of a title is selected in the title element itself: the page posts it as an edge of the opening line.
        const title = TITLE_ELEMENTS[name];
        if (title) await selectIn(page, title[0], title[1], title[1].indexOf(word), title[1].indexOf(word) + word.length);
        else if (name.includes("tab")) await selectIn(page, "p", `${word} tab text.`, 0, word.length);
        else await selectWord(page, word);
        const selection: CommentSelection = await saveComment(page);
        const placed = await planNewThread(source, selection, THREAD);
        assert.ok("edits" in placed, `${name}: ${JSON.stringify(placed)}`);
        const written = applyTextEdits(source, placed.edits);
        const shown = await openPage(browser, await buildPage(written, undefined, pagePath));
        await postThreads(shown, written);
        assert.equal(await highlighted(shown, "t_1"), word, `${name}: ${JSON.stringify(written)} from ${JSON.stringify(selection)}`);
        await shown.hover("mark[data-okf-comment-thread=t_1]");
        await drawn(shown);
        assert.deepEqual((await grips(shown)).map((grip) => grip.end).sort(), ["end", "start"], `${name}: both grips show`);
      } finally {
        await closePages(browser);
      }
    }
  });

// An old form (CR 652 and before: the start marker glued to the end of the text above the word) is read right at once:
// the highlight is the selected word, whatever the place of the start marker, and nothing is written by opening.
const OLD_FORMS: Array<[string, string, string]> = [
  ["a nested note", `Intro.${S}\n\n::::{note}\n:::{tip}\nInner${E} words here.\n:::\n::::\n`, "Inner"],
  // The title is visible content: the passage starts in it, as the reading rule says (Q11 makes it the whole note at the next save).
  ["a titled admonition body", `Intro.${S}\n\n:::{admonition} Heads up\nBody${E} words here.\n:::\n`, "Heads upBody"],
  ["a second card", `::::{grid} 2\n\n:::{grid-item-card}\nOne.${S}\n:::\n\n:::{grid-item-card}\nInner${E} text.\n:::\n\n::::\n`, "Inner"],
  ["a later list item", `- one${S}\n- Inner${E} two\n`, "Inner"],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S1
test("an old form of a first-word comment highlights what the reading rule resolves, on a page opened as it is", { timeout: 480_000 }, async (t) => {
  const thread = `\n<!-- COMMENT:t_1:thread\n<comment id="c_1" name="Ada" date="2026-12-04T00:00:00.000Z">\nAbout this.\n</comment>\n-->\n`;
  for (const [name, text, word] of OLD_FORMS) {
    const source = text + thread;
    const browser = await fileBrowser(t);
    if (!browser) return;
    try {
      const page = await openPage(browser, await buildPage(source));
      await postThreads(page, source);
      assert.equal(await highlighted(page, "t_1"), word, name);
    } finally {
      await closePages(browser);
    }
  }
});
