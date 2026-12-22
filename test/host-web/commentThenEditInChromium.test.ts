/**
 * An edit after a comment (CR-632), through `createStudio`: a comment action that only changes its
 * thread is taken by the page in place, and the next edit must still be planned from the page as it is.
 * Each case acts as a reader does (a selection and a click for the comment, the popover for its
 * deletion), then sets a text from the application, and compares the page with a second Studio that
 * started with that text. The edit is accepted as a delta where it can be, and the frame never loads a
 * new document. The comment is created on a section in the middle of a long document, so the blocks
 * below it change line; the last case brings a block back to its former lines in the middle of the
 * patch, where a record that kept the old lines would leave the new ones on the page. Two cases fix the path of
 * the edit to the whole content (CR-654), and one deletes the thread in place (a passage inside a line, between
 * two plain paragraphs) before the edit that brings the thread and the blocks below back.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Frame, Page } from "playwright-core";

import { differenceOf, stateOf } from "../page/editEqualityCorpus";
import { TIMEOUT_MS } from "../page/chromiumPage";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import { callStudio, changesHeard, launchHost, openHostPage, shownFrame, startStudio } from "./hostPage";

const TEXT = documentOf(sections(120));
/** The text where the section 30 holds a plain paragraph after its own, in place of its code block (see the case that deletes a thread in place). */
const PLAIN = documentOf(sections(120).map((part, index) => index === 29 ? part.replace(/```ts[\s\S]*?```\n/u, "A paragraph after the commented one.\n") : part));
const POPOVER = "[data-okf-comment-popover]";
const MARK = "#sphinx-myst-preview-content mark[data-okf-comment-thread]";

/** Records, in every frame, the content patches and the thread changes it receives. */
const recordMessages = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    (window as unknown as { __alive: boolean }).__alive = true;
    window.addEventListener("message", (event) => {
      const data = event.data as { type?: string; delta?: unknown } | null;
      if (data?.type === "previewContentPatch") seen.push(data.delta !== undefined ? "delta" : "full");
      if (data?.type === "previewThreadChange") seen.push("thread");
    });
  });
};

const seenBy = (frame: Frame): Promise<string[]> => frame.evaluate(() => [...(window as unknown as { __seen: string[] }).__seen]);

const settle = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))));

/**
 * Selects the first `word` of the text the page shows and comments on it; with `inBlock`, the first
 * `word` of the text node of the paragraph that holds `inBlock`.
 */
async function comment(frame: Frame, word: string, inBlock = ""): Promise<void> {
  await frame.evaluate(({ wanted, block }) => {
    const walker = document.createTreeWalker(document.querySelector("#sphinx-myst-preview-content")!, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode()!;
    while (!node.textContent!.includes(wanted) || !(node.parentElement!.closest("p")?.textContent ?? "").includes(block)) node = walker.nextNode()!;
    node.parentElement!.scrollIntoView({ block: "center" });
    const range = document.createRange();
    range.setStart(node, node.textContent!.indexOf(wanted));
    range.setEnd(node, node.textContent!.indexOf(wanted) + wanted.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, { wanted: word, block: inBlock });
  await frame.click("[data-okf-comment-create]");
  await frame.fill("[data-okf-comment-compose-input]", "A note.");
  await frame.click("[data-okf-comment-compose-save]");
  await frame.waitForSelector(MARK, { timeout: TIMEOUT_MS });
}

/** Deletes the thread under the first highlight. */
async function deleteThread(frame: Frame): Promise<void> {
  await frame.click(MARK);
  await frame.waitForSelector(POPOVER);
  await frame.click(`${POPOVER} [data-okf-comment-delete]`);
  await frame.click("[data-okf-comment-delete-yes]");
  await frame.waitForSelector(MARK, { state: "detached", timeout: TIMEOUT_MS });
}

/** Waits until the frame shows what a Studio started with `text` shows, or fails with the difference. */
async function sameAsLoaded(page: Page, text: string, label: string): Promise<void> {
  const fresh = await openHostPage(page.context().browser()!);
  try {
    await startStudio(fresh.page, { text, mode: "readwrite", files: { "doc.md": text } });
    let difference: string | undefined = "not compared";
    const frame = await shownFrame(page);
    // Both sides are read again on each attempt: the marks of a thread are decorated after the load too.
    for (let attempt = 0; attempt < 24 && difference !== undefined; attempt += 1) {
      difference = differenceOf(await stateOf(frame), await stateOf(await shownFrame(fresh.page)));
      if (difference !== undefined) await frame.waitForTimeout(250);
    }
    assert.equal(difference, undefined, `${label}: the edited Studio is not the loaded one: ${difference}`);
  } finally {
    await fresh.context.close();
  }
}

/** Sets `text` from the application and waits for the patch the frame gets for it; the path it took. */
async function setText(page: Page, text: string): Promise<string> {
  const before = (await seenBy(await shownFrame(page))).length;
  assert.equal(await callStudio(page, "setText", text), "done");
  const frame = await shownFrame(page);
  await frame.waitForFunction((count) => (window as unknown as { __seen: string[] }).__seen.length > count, before, { timeout: TIMEOUT_MS });
  await settle(frame);
  return (await seenBy(frame)).at(-1)!;
}

type Case = {
  name: string;
  /** The text the Studio starts with (the long document by default). */
  text?: string;
  /** What the reader does to the document; the texts the Studio reported for it, in order. */
  act: (frame: Frame, page: Page) => Promise<string[]>;
  /** The text the application sets, from the texts the Studio reported. */
  edit: (heard: string[]) => string;
  /** The path the edit must take, when it is fixed: a delta, or the whole content. */
  path?: "delta" | "full";
  /** How many thread changes the page must have taken in place (at least one when unset). */
  threadChanges?: number;
};

const CASES: Case[] = [
  {
    name: "a comment is created, then a block elsewhere is edited",
    act: async (frame, page) => { await comment(frame, "Body paragraph 30"); return changesHeard(page, 1); },
    edit: ([text]) => text!.replace("Body paragraph 100 with", "Body paragraph 100 edited with"),
    path: "delta",
  },
  {
    name: "a comment is created and deleted, then a block elsewhere is edited",
    act: async (frame, page) => {
      await comment(frame, "Body paragraph 30");
      await deleteThread(frame);
      return changesHeard(page, 2);
    },
    edit: (heard) => heard[1]!.replace("Body paragraph 100 with", "Body paragraph 100 edited with"),
    path: "delta",
  },
  {
    name: "a comment is created, then an edit brings the blocks back to their former lines",
    act: async (frame, page) => { await comment(frame, "Body paragraph 30"); return changesHeard(page, 1); },
    // The text without the comment, with a block above and a block below the shifted ones changed: the
    // blocks between them are in the middle of the patch, at the lines they had before the comment.
    edit: () => TEXT.replace("Body paragraph 3 with", "Body paragraph 3 edited with").replace("Body paragraph 110 with", "Body paragraph 110 edited with"),
  },
  {
    name: "a comment is created, then an edit of the first and the last chunk brings the blocks back, whole",
    act: async (frame, page) => { await comment(frame, "Body paragraph 30"); return changesHeard(page, 1); },
    // The same shape, with the last chunk changed too: the chunk cuts after the comment are not those of the
    // text, so the host sends the whole content, not a delta, and the blocks are matched by the whole path.
    edit: () => TEXT.replace("Body paragraph 3 with", "Body paragraph 3 edited with").replace("Body paragraph 118 with", "Body paragraph 118 edited with"),
    path: "full",
  },
  {
    // A passage inside a line, between two plain paragraphs: its deletion is a thread change too (a marker at the start of a line, or a block
    // after it that is a code block, is rendered instead of taken in place).
    text: PLAIN,
    name: "a comment is created and deleted in place, then an edit brings the thread and the blocks below back, whole",
    act: async (frame, page) => {
      await comment(frame, "enough words", "Body paragraph 30 with");
      await deleteThread(frame);
      return changesHeard(page, 2);
    },
    // The text with the comment, as the Studio reported it before the deletion, with the same two edits: the
    // blocks below the thread come back to the lines they had with it, after a thread change that removed them.
    edit: (heard) => heard[0]!.replace("Body paragraph 3 with", "Body paragraph 3 edited with").replace("Body paragraph 110 with", "Body paragraph 110 edited with"),
    path: "full",
    threadChanges: 2,
  },
];

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S16
for (const wanted of CASES) {
  test(`CR-632: ${wanted.name}: the page is the loaded page`, { timeout: 6 * TIMEOUT_MS }, async (t) => {
    const browser = await launchHost(t);
    if (!browser) return;
    try {
      const { context, page } = await openHostPage(browser, [], recordMessages);
      try {
        const start = wanted.text ?? TEXT;
        const frame = await startStudio(page, { text: start, mode: "readwrite", files: { "doc.md": start } });
        await settle(frame);
        const heard = await wanted.act(frame, page);
        const reported = heard.at(-1)!;
        await settle(frame);
        const taken = (await seenBy(await shownFrame(page))).filter((name) => name === "thread").length;
        assert.equal(wanted.threadChanges ? taken === wanted.threadChanges : taken > 0, true, `the page took the comment in place (${taken} thread changes: ${(await seenBy(await shownFrame(page))).join()})`);
        const edited = wanted.edit(heard);
        assert.notEqual(edited, reported);
        const path = await setText(page, edited);
        if (wanted.path) assert.equal(path, wanted.path, `the edit takes the ${wanted.path} path`);
        assert.equal(await (await shownFrame(page)).evaluate(() => (window as unknown as { __alive: boolean }).__alive), true, "no new document was loaded");
        // The line a block below the comment says it has.
        const line = edited.split("\n").findIndex((text) => /paragraph 60(?!\d)/u.test(text)) + 1;
        assert.equal(
          await (await shownFrame(page)).locator("p:has-text('Body paragraph 60 with')").first().getAttribute("data-line"),
          String(line),
          "the block says the line it has in the text",
        );
        await sameAsLoaded(page, edited, wanted.name);
      } finally {
        await context.close();
      }
    } finally {
      await browser.close();
    }
  });
}
