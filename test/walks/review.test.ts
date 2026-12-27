/**
 * The use case walks of the review annotations area: each walk is one path of a user use case, from
 * its starting state to its final result, as the reader or the writer goes through it. The walks on
 * the bench (`bench.ts`) drive the real session and page; the walks that need a rename or Git run on
 * the window in memory (`vscodeWindow.ts`), around the real activation of the extension.
 *
 * REVIEW-008 S1, the agent that answers a comment, is walked by test/core/comments/reviewSkillReply.test.ts.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test, type TestContext } from "node:test";

import type { Locator, Page } from "playwright-core";

import { fixtures, openWalk, TIMEOUT_MS, until, type Walk, type WalkSetup } from "./bench";
import { openWindow, STUDIO_VIEW, type VsWindow } from "./vscodeWindow";

const GROUP = "review-annotations";
const CONTENT = "#sphinx-myst-preview-content";
const MOD = process.platform === "darwin" ? "Meta" : "Control";
/** The keys that move the caret of a text box to its start and to its end. */
const TEXT_START = process.platform === "darwin" ? "Meta+ArrowUp" : "Control+Home";
const TEXT_END = process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End";
const PREVIEW = "markdown-okf-schema-studio.openPreview";
const MARK = "mark[data-okf-comment-thread]";
const POPOVER = "[data-okf-comment-popover]";
const COMPOSE = "[data-okf-comment-compose]";
const BLOCK_EDITOR = "[data-sphinx-preview-block-editor] textarea";
const FIXTURES = path.resolve(__dirname, "../../..", "test", "integration", "fixtures");

/** One of the review fixtures the walks in VS Code open too. */
const review = (...names: string[]): Record<string, string> => fixtures(GROUP, ...names);

/** A bench walk on one review document. */
const open = (t: TestContext, name: string, more: string[] = [], setup: Partial<WalkSetup> = {}): Promise<Walk | undefined> =>
  openWalk(t, { files: review(name, ...more), open: name, ...setup });

/** Waits until the reading of the page equals `expected`, and shows the last reading when it never does. */
async function reads<T>(what: string, read: () => Promise<T>, expected: T): Promise<void> {
  let last: T | undefined;
  let failure: unknown;
  try {
    await until(what, async () => {
      try {
        return JSON.stringify(last = await read()) === JSON.stringify(expected);
      } catch (error) {
        // The page is loading another document: read it again.
        failure = error;
        return false;
      }
    });
  } catch {
    assert.deepEqual(last, expected, `${what}${failure ? ` (last reading error: ${String(failure)})` : ""}`);
  }
}

/** The highlighted passages, in the order of the page. */
const highlights = (page: Page): Promise<string[]> => page.locator(`${CONTENT} ${MARK}`).allInnerTexts();

/** The colour a reader gives the text of an element: "gray", "green", or else its value. */
const colourOf = (locator: Locator): Promise<string> => locator.evaluate((element) => {
  const value = getComputedStyle(element).color;
  const [red = 0, green = 0, blue = 0] = (value.match(/[\d.]+/g) ?? []).map(Number);
  // Neither black nor white, which the text around a chip can be.
  if (Math.max(red, green, blue) - Math.min(red, green, blue) <= 16 && red >= 64 && red <= 224) return "gray";
  return green - Math.max(red, blue) >= 32 ? "green" : value;
});

/** The messages of the open thread popover: who, when and what. */
const messages = (page: Page): Promise<string[][]> => page.locator(`${POPOVER} [data-okf-comment-entry]`)
  .evaluateAll((entries) => entries.map((entry) => ["strong", "[data-okf-comment-head] span", "[data-okf-comment-body]"]
    .map((part) => entry.querySelector(part)?.textContent ?? "")));

/** An instant as the page of this browser writes it. */
const shownDate = (page: Page, iso: string): Promise<string> => page.evaluate((at) => new Date(at).toLocaleString(), iso);

interface Box { x: number; y: number; width: number; height: number }

async function boxOf(locator: Locator): Promise<Box> {
  await locator.first().waitFor({ timeout: TIMEOUT_MS });
  const box = await locator.first().boundingBox();
  assert.ok(box, "the element is drawn");
  return box;
}

/** The box of the first occurrence of `word` in the paragraph that holds it. */
const wordBox = (page: Page, word: string): Promise<Box> => page.locator(`${CONTENT} p`, { hasText: word }).first()
  .evaluate((paragraph, wanted) => {
    const texts = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const at = node.textContent!.indexOf(wanted);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + wanted.length);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x, y, width, height };
    }
    throw new Error(`no text ${wanted}`);
  }, word);

/** How far apart two boxes lie, across and down; 0 where they overlap. */
const apart = (left: Box, right: Box): { across: number; down: number } => ({
  across: Math.max(0, left.x - right.x - right.width, right.x - left.x - left.width),
  down: Math.max(0, left.y - right.y - right.height, right.y - left.y - left.height),
});

function assertNear(element: Box, target: Box, what: string): void {
  const { across, down } = apart(element, target);
  assert.ok(across <= 40 && down <= 40, `${what}: ${across} px across and ${down} px down`);
}

/** The thread block of `id` in a document, from its first line to its end. */
function threadBlock(text: string, id: string): string {
  const block = new RegExp(`<!-- COMMENT:${id}:thread[\\s\\S]*?\\n-->`, "u").exec(text);
  assert.ok(block, `the document holds the thread ${id}`);
  return block[0];
}

/** Turns the edit mode of the page on. */
async function editMode(page: Page): Promise<void> {
  const toggle = page.locator("[data-sphinx-preview-edit-toggle]");
  if (await toggle.getAttribute("data-edit-mode") !== "on") await toggle.click();
}

/** Opens the block editor on the paragraph that holds `text`. */
async function editParagraph(page: Page, text: string): Promise<Locator> {
  await editMode(page);
  await page.locator(`${CONTENT} p`, { hasText: text }).click();
  const area = page.locator(BLOCK_EDITOR);
  await area.waitFor({ timeout: TIMEOUT_MS });
  return area;
}

/** Presses a button of the preview toolbar, opening the toolbar first when it is collapsed. */
async function press(page: Page, button: string): Promise<void> {
  const state = (): Promise<string | null> => page.locator("html").getAttribute("data-sphinx-preview-toolbar-state");
  await until("the toolbar", async () => await state() !== null);
  if (await state() === "collapsed") {
    await page.locator("[data-sphinx-preview-toolbar-collapse]").click();
    await until("the view controls", async () => await state() === "expanded");
  }
  await page.locator(`[${button}]`).click();
}

// @tests_req StRS-MDOKFSTUDIO-REVIEW-001#S1
test("walk REVIEW-001 S1: a reader opens a thread from its highlight", async (t) => {
  const walk = await open(t, "highlight.md");
  if (!walk) return;
  const { page } = walk;
  // The document holds its thread between two markers: the passage between them is highlighted, and only it.
  await reads("the highlight of the thread", () => highlights(page), ["in week 3"]);
  assert.equal(await page.locator(POPOVER).count(), 0, "no popover before the click");

  await page.locator(`${CONTENT} ${MARK}`).click();
  await reads("each comment with its author, date and text", () => messages(page), [
    ["Ada", await shownDate(page, "2026-10-21T10:00:00.000Z"), "Which week exactly?"],
    ["Grace", await shownDate(page, "2026-10-22T09:30:00.000Z"), "The third week of the release."],
  ]);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-001#S2
test("walk REVIEW-001 S2: a thread comes back after an undo", async (t) => {
  const walk = await open(t, "table-thread.md");
  if (!walk) return;
  const { page } = walk;
  const before = walk.documentText();
  const orphan = page.locator('[data-okf-comment-orphan="t_budget01"]');
  await reads("the highlight of the thread", () => highlights(page), ["twenty"]);

  // The writer removes the row that holds the passage: the thread is listed as orphaned, with its reason.
  await editMode(page);
  await page.locator(`${CONTENT} td`, { hasText: "beta" }).click();
  await page.locator("[data-sphinx-preview-table-cell-editor] textarea").waitFor({ timeout: TIMEOUT_MS });
  await page.locator("[data-sphinx-table-menu] button", { hasText: "Row −" }).click();
  await until("the row to leave the document", () => !walk.documentText().includes("| beta |"));
  await page.keyboard.press("Escape");
  await orphan.waitFor({ timeout: TIMEOUT_MS });
  await reads("the reason", () => orphan.locator("[data-okf-orphan-quote]").innerText(), "both markers are missing");
  await reads("no highlight left", () => highlights(page), []);

  // An undo in the text editor brings the markers back: highlighted again, and the box is gone.
  await walk.undoInEditor();
  assert.equal(walk.documentText(), before);
  await reads("the highlight again", () => highlights(page), ["twenty"]);
  await reads("no orphaned comment", () => page.locator("[data-okf-comment-orphan]").count(), 0);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-002#S1
test("walk REVIEW-002 S1: a reader adds a comment on selected text", async (t) => {
  const walk = await open(t, "quotable.md");
  if (!walk) return;
  const { page } = walk;

  // The reader selects a word with the mouse: the Comment button shows near it.
  const word = await wordBox(page, "quotable");
  await page.mouse.dblclick(word.x + word.width / 2, word.y + word.height / 2);
  const create = page.locator("[data-okf-comment-create]");
  assertNear(await boxOf(create), word, "the Comment button is near the selection");

  // A click opens the box next to the word, inside the window.
  await create.click();
  const box = await boxOf(page.locator(COMPOSE));
  assertNear(box, word, "the comment box is next to its text");
  const view = page.viewportSize()!;
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height,
    `the comment box lies inside the window: ${JSON.stringify(box)}`);

  await page.locator("[data-okf-comment-compose-input]").click();
  await page.keyboard.type("Say which phrase.");
  await page.locator("[data-okf-comment-compose-save]").click();

  // The document holds two markers around the word and the comment under the author's name.
  await until("the comment in the document", () => walk.documentText().includes("Say which phrase."));
  const marked = /<!-- COMMENT:(t_[0-9a-f]+):start -->quotable ?<!-- COMMENT:\1:end -->/u.exec(walk.documentText());
  assert.ok(marked, walk.documentText());
  assert.match(threadBlock(walk.documentText(), marked[1]!), /<comment id="c_[0-9a-f]+" name="Anonymous" date="[^"]+">\nSay which phrase\.\n<\/comment>/u);
  await reads("the word highlighted", async () => (await highlights(page)).map((text) => text.trim()), ["quotable"]);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-002#S2
test("walk REVIEW-002 S2: a reader replies to a thread and resolves it", async (t) => {
  const walk = await open(t, "two-threads.md");
  if (!walk) return;
  const { page } = walk;
  const other = threadBlock(walk.documentText(), "t_import01");
  await page.locator(`${CONTENT} ${MARK}[data-okf-comment-thread="t_export01"]`).click();

  await page.locator("[data-okf-comment-reply-input]").click();
  await page.keyboard.type("Week 3 of the release.");
  await page.locator("[data-okf-comment-reply-send]").click();
  await reads("the reply in the popover", async () => (await messages(page)).map(([author, , body]) => [author, body]),
    [["Ada", "Which week exactly?"], ["Anonymous", "Week 3 of the release."]]);
  assert.match(threadBlock(walk.documentText(), "t_export01"), /Week 3 of the release\./u, "the reply is in the block of its thread");
  assert.equal(threadBlock(walk.documentText(), "t_import01"), other, "and in no other");

  await page.locator("[data-okf-comment-resolve]", { hasText: "Resolve" }).click();
  await until("the block to say resolved", () => walk.documentText().includes("<!-- COMMENT:t_export01:thread resolved\n"));
  await page.locator("[data-okf-comment-resolve]", { hasText: "Reopen" }).waitFor({ timeout: TIMEOUT_MS });
  assert.equal(threadBlock(walk.documentText(), "t_import01"), other);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-003#S1
test("walk REVIEW-003 S1: a thread stays on its text while the document changes", async (t) => {
  const walk = await open(t, "moving.md", ["moving.comments.json"]);
  if (!walk) return;
  const { page } = walk;
  const comments = await walk.textOf("moving.comments.json");
  const passages = ["retry budget", "at start-up"];
  await reads("the thread of the comments file and the thread of the document", () => highlights(page), passages);

  // The writer types lines above both passages: each highlight is still on its passage.
  await walk.typeInEditor("A first new line.\n\n", 3);
  await walk.typeInEditor("A second new line.\n\n", 3);
  await page.locator(`${CONTENT} p`, { hasText: "A second new line." }).waitFor({ timeout: TIMEOUT_MS });
  await reads("each highlight on its passage", () => highlights(page), passages);

  await walk.saveInEditor();
  await until("the document to be saved", () => walk.host.writes.some((write) => write.file === "moving.md"));
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await walk.textOf("moving.comments.json"), comments, "the comments file is byte for byte the same");
  assert.deepEqual(walk.host.writes.filter((write) => write.file.endsWith(".comments.json")), []);
  await reads("each highlight on its passage after the save", () => highlights(page), passages);
});

/** The page of the Studio tab of a file, opened from the Explorer. */
const studio = (window: VsWindow, file: string) => {
  const tab = window.openWith(file, "studio");
  assert.equal(tab.kind, "studio", STUDIO_VIEW);
  return { tab, page: window.page(tab) };
};

// @tests_req StRS-MDOKFSTUDIO-REVIEW-003#S2
test("walk REVIEW-003 S2: the comments file follows a renamed document", async (t) => {
  const window = await openWindow(t, { files: review("moving.md", "moving.comments.json") });
  if (!window) return;
  const sidecar = (file: string): string => window.pathOf(file);
  const before = JSON.parse(fs.readFileSync(sidecar("moving.comments.json"), "utf8")) as { threads: unknown };
  const passages = ["retry budget", "at start-up"];
  const first = studio(window, "moving.md");
  await reads("the highlights before the rename", async () => highlights(await first.page), passages);
  window.closeTab(first.tab);

  window.renameFile("moving.md", "moved.md");
  await until("the comments file under the new name", () =>
    fs.existsSync(sidecar("moved.comments.json")) && !fs.existsSync(sidecar("moving.comments.json")));
  await until("the comments file to name the new document", () =>
    (JSON.parse(fs.readFileSync(sidecar("moved.comments.json"), "utf8")) as { document: string }).document === "moved.md");
  const after = JSON.parse(fs.readFileSync(sidecar("moved.comments.json"), "utf8")) as { threads: unknown };
  assert.deepEqual(after.threads, before.threads, "the same threads under the new name");

  const second = studio(window, "moved.md");
  await reads("the thread on its passage in the renamed document", async () => highlights(await second.page), passages);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-004#S1
test("walk REVIEW-004 S1: a reader opens a comment chip", async (t) => {
  const walk = await open(t, "comment-chips.md");
  if (!walk) return;
  const { page } = walk;
  const comment = page.locator(`${CONTENT} .okf-comment[data-okf-comment-kind="comment"]`);
  const chip = comment.locator("> .okf-chip");
  const body = comment.locator("> .okf-comment-body");
  await reads("one chip labelled comment", () => chip.allInnerTexts(), ["comment"]);
  assert.equal(await colourOf(chip), "gray", "the chip is gray");
  const above = await boxOf(page.locator(`${CONTENT} p`, { hasText: "Some text before." }));
  const below = await boxOf(page.locator(`${CONTENT} p`, { hasText: "Some text after." }));
  const place = await boxOf(chip);
  assert.ok(place.y > above.y && place.y < below.y, "the chip stands where the comment is written");
  assert.equal(await body.isVisible(), false, "its text is hidden before the click");

  await chip.click();
  await reads("the box with the comment text", async () => (await body.isVisible()) ? (await body.innerText()).trim() : "", "a plain note");
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-004#S2
test("walk REVIEW-004 S2: a writer marks lines as TODO", async (t) => {
  const walk = await open(t, "todo.md");
  if (!walk) return;
  const { page } = walk;
  const original = "First paragraph line one\ncontinues on line two.";
  const wrapped = "<!-- TODO: First paragraph line one -->\n<!-- TODO: continues on line two. -->";
  const before = walk.documentText();
  const area = await editParagraph(page, "First paragraph");
  const todo = async (): Promise<void> => {
    // Select both lines with the keyboard (the select-all key is a binding of the workbench).
    await area.press(TEXT_START);
    await area.press(`Shift+${TEXT_END}`);
    await page.locator("[data-edit-action='todo']").click();
  };

  await todo();
  await reads("each line in a TODO comment", () => area.inputValue(), wrapped);
  await todo();
  await reads("both lines unwrapped", () => area.inputValue(), original);
  await todo();
  await reads("each line in a TODO comment again", () => area.inputValue(), wrapped);
  await page.keyboard.press(`${MOD}+Enter`);
  await until("the document to hold the two TODO comments", () => walk.documentText() === before.replace(original, wrapped));
  await reads("two TODO chips", () => page.locator(`${CONTENT} .okf-comment[data-okf-comment-kind="todo"] > .okf-chip`).allInnerTexts(),
    ["TODO", "TODO"]);
});

/** The chip of the inline thread, opened with a click. */
async function openInlineThread(page: Page): Promise<Locator> {
  const comment = page.locator(`${CONTENT} .okf-comment[data-okf-comment-kind="thread"]`);
  const chip = comment.locator("> .okf-chip");
  await reads("the chip names the first author", () => chip.allInnerTexts(), ["Ada"]);
  assert.equal(await colourOf(chip), "green", "the chip is green");
  await chip.click();
  await reads("one entry per message", () => comment.locator(".okf-thread-message").count(), 1);
  await reads("its author", () => comment.locator(".okf-thread-author").allInnerTexts(), ["Ada"]);
  await reads("its text", async () => (await comment.locator(".okf-thread-text").innerText()).trim(), "first message");
  return comment;
}

// @tests_req StRS-MDOKFSTUDIO-REVIEW-005#S1
test("walk REVIEW-005 S1: a writer replies to an inline thread", async (t) => {
  const walk = await open(t, "inline-thread.md");
  if (!walk) return;
  const { page } = walk;
  const before = walk.documentText();
  const comment = await openInlineThread(page);

  await comment.locator("[data-okf-thread-actions] textarea").click();
  await page.keyboard.type("A reply.");
  await comment.locator("[data-okf-thread-reply]").click();
  await until("the reply in the document", () => walk.documentText() !== before);
  const reply = /Anonymous \(\d{4}-\d{2}-\d{2} \d{2}:\d{2}\):\n {2}A reply\.\n/u.exec(walk.documentText());
  assert.ok(reply, walk.documentText());
  assert.equal(walk.documentText(), before.replace("  first message\n", `  first message\n${reply[0]}`),
    "the reply stands in the thread comment above its closing marker, and no other line changes");
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-005#S2
test("walk REVIEW-005 S2: a writer deletes an inline thread", async (t) => {
  const walk = await open(t, "inline-thread.md");
  if (!walk) return;
  const { page } = walk;
  const asked: string[] = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  const comment = await openInlineThread(page);

  await comment.locator("[data-okf-thread-delete]").click();
  await until("the thread to leave the document", () => !walk.documentText().includes("THREAD"));
  assert.equal(walk.documentText(), "# Notes\n\nFirst paragraph.\n\nLast paragraph.\n",
    "the lines of the thread and one blank line are gone");
  assert.deepEqual(asked, [], "no question was asked");
  await reads("no thread chip left", () => page.locator(`${CONTENT} .okf-comment`).count(), 0);
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-005#S3
test("walk REVIEW-005 S3: a writer starts a discussion from a block editor", async (t) => {
  const walk = await open(t, "discuss.md");
  if (!walk) return;
  const { page } = walk;
  const area = await editParagraph(page, "A paragraph to discuss.");

  await page.locator("[data-edit-action='thread']").click();
  await until("the markers and the thread block in the text box", async () => {
    const text = await area.inputValue();
    return /<!-- COMMENT:(t_[0-9a-f]+):start -->\nA paragraph to discuss\.\n<!-- COMMENT:\1:end -->/u.test(text)
      && /<comment id="c_[0-9a-f]+" name="Anonymous"/u.test(text);
  });
  await page.keyboard.type("Is this still true?");
  await page.locator(`button[aria-label="Done editing"]`).click();
  await until("the discussion in the document", () => walk.documentText().includes("Is this still true?"));

  await reads("the paragraph highlighted", () => highlights(page), ["A paragraph to discuss."]);
  await page.locator(`${CONTENT} ${MARK}`).click();
  await reads("one thread with the message", async () => (await messages(page)).map(([author, , body]) => [author, body]),
    [["Anonymous", "Is this still true?"]]);
});

/** A window on a committed document, and the page of its side preview once `change` was made in the text editor. */
async function sidePreview(window: VsWindow): Promise<Page> {
  await window.run(PREVIEW);
  await until("a side preview tab", () => window.tabs("preview").length === 1);
  return window.page(window.tabs("preview")[0]!);
}

/** Where each paragraph and list of the page lies, in the order of the page. */
const places = (page: Page): Promise<Array<[number, number]>> => page.locator(`${CONTENT} :is(p, ul)`)
  .evaluateAll((blocks) => blocks.map((block): [number, number] => {
    const { x, y } = block.getBoundingClientRect();
    return [x, y];
  }));

const marked = (page: Page): Promise<string[]> => page.locator("[data-sphinx-preview-changed]").allInnerTexts()
  .then((texts) => texts.map((text) => text.trim()));

const incoming = (...names: string[]): Record<string, string> =>
  Object.fromEntries(names.map((name) => [name, fs.readFileSync(path.join(FIXTURES, name), "utf8").replace(/\r\n/gu, "\n")]));

/** A committed document with one paragraph edited and one added in the text editor, unsaved, beside its preview. */
async function changedSinceCommit(t: TestContext) {
  const window = await openWindow(t, { files: incoming("incoming-changes.md") });
  if (!window) return undefined;
  window.commit("The notes");
  window.openFile("incoming-changes.md");
  const page = await sidePreview(window);
  window.moveCursor("incoming-changes.md", 5);
  window.type("incoming-changes.md", "Now edited. ");
  window.moveCursor("incoming-changes.md", 11);
  window.type("incoming-changes.md", "\nA paragraph added after the commit.\n");
  return { window, page };
}

const CHANGED = ["Now edited. This paragraph will change in the buffer.", "A paragraph added after the commit."];

// @tests_req StRS-MDOKFSTUDIO-REVIEW-006#S1
test("walk REVIEW-006 S1: a writer sees what changed since the last commit", async (t) => {
  const walk = await changedSinceCommit(t);
  if (!walk) return;
  const { page } = walk;
  await reads("a bar on the edited and on the added paragraph, on no other block", () => marked(page), CHANGED);
  const bars = page.locator("[data-sphinx-preview-change-layer] > *");
  await reads("two bars", () => bars.count(), 2);
  for (const bar of await bars.all()) assert.equal(await bar.isVisible(), true);
  const before = await places(page);

  // The reader presses the Diff button: no bar is visible, and no text moved.
  const diff = page.locator("[data-sphinx-preview-diff-toggle]");
  await press(page, "data-sphinx-preview-diff-toggle");
  await reads("the button offers the bars again", () => diff.getAttribute("aria-label"), "Show changes since last commit");
  await reads("no bar visible", async () => (await Promise.all((await bars.all()).map((bar) => bar.isVisible())))
    .filter(Boolean).length, 0);
  assert.deepEqual(await places(page), before, "the bars take no room");
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-007#S1
test("walk REVIEW-007 S1: a writer compares changed blocks with their last commit", async (t) => {
  const walk = await changedSinceCommit(t);
  if (!walk) return;
  const { window, page } = walk;
  // The writer also removes words of the edited paragraph, so that it has removed and added words.
  window.deleteText("incoming-changes.md", " in the buffer");
  const changed = ["Now edited. This paragraph will change.", CHANGED[1]!];
  await reads("the changed blocks", () => marked(page), changed);
  const cards = page.locator("[data-okf-sbs-card]");

  await press(page, "data-sphinx-preview-sbs-toggle");
  await reads("a card for each changed block", () => cards.count(), 2);
  const edited = cards.filter({ hasText: "will change in the buffer" });
  const base = edited.locator("[data-okf-sbs-side=base]");
  const current = edited.locator("[data-okf-sbs-side=current]");
  assert.ok((await boxOf(base)).x < (await boxOf(current)).x, "the last commit is left, the current text right");
  assert.match(await base.innerText(), /This paragraph will change in the buffer\./u);
  assert.doesNotMatch(await base.innerText(), /Now edited\./u);
  assert.match(await current.innerText(), /Now edited\. This paragraph/u);
  assert.match((await current.locator("[data-okf-sbs-word=added]").allInnerTexts()).join(" "), /Now\s+edited/u);
  assert.doesNotMatch(await current.innerText(), /in the buffer/u);
  assert.match((await base.locator("[data-okf-sbs-word=removed]").allInnerTexts()).join(" "), /in\s+the\s+buffer/u,
    "the removed words are marked");
  assert.equal(await cards.filter({ hasText: "stays as committed" }).count(), 0, "an unchanged block has no card");
  assert.equal(await page.getByText("This paragraph stays as committed.").first().isVisible(), true);

  // Pressed again: the original blocks are back.
  await press(page, "data-sphinx-preview-sbs-toggle");
  await reads("no card", () => cards.count(), 0);
  for (const text of changed) {
    assert.equal(await page.locator(`${CONTENT} p`, { hasText: text }).isVisible(), true, `${text} is back`);
  }
});

// @tests_req StRS-MDOKFSTUDIO-REVIEW-007#S2
test("walk REVIEW-007 S2: a writer keeps the comparison between documents", async (t) => {
  const window = await openWindow(t, { files: incoming("incoming-nav-a.md", "incoming-nav-b.md") });
  if (!window) return;
  window.commit("Two notes");
  for (const [file, name] of [["incoming-nav-a.md", "Alpha"], ["incoming-nav-b.md", "Bravo"]] as const) {
    window.writeFile(file, fs.readFileSync(window.pathOf(file), "utf8")
      .replace(`${name} paragraph will change`, `${name} paragraph changed`));
  }
  window.openFile("incoming-nav-a.md");
  const page = await sidePreview(window);
  const cards = page.locator("[data-okf-sbs-card]");
  /** The page shows one card, the one of the document with `word`, and none of the other's. */
  const cardOf = (word: string) => reads(`the card of ${word} only`, async () =>
    (await cards.allInnerTexts()).map((text) => /(Alpha|Bravo) paragraph changed/u.exec(text)?.[1] ?? text), [word]);
  await reads("the changed block of the first note", () => page.locator("[data-sphinx-preview-changed]").count(), 1);

  await press(page, "data-sphinx-preview-sbs-toggle");
  await cardOf("Alpha");
  await page.locator(`${CONTENT} a`, { hasText: "the second note" }).click();
  await cardOf("Bravo");

  // The writer turns the diff off in the second note: the first one, gone Back to, shows no card.
  await press(page, "data-sphinx-preview-sbs-toggle");
  await reads("no card", () => cards.count(), 0);
  await page.locator("[data-sphinx-preview-back]").click();
  await page.locator(`${CONTENT} p`, { hasText: "Alpha paragraph changed" }).waitFor({ timeout: TIMEOUT_MS });
  await reads("the first note keeps its bar", () => page.locator("[data-sphinx-preview-changed]").count(), 1);
  assert.equal(await cards.count(), 0, "and shows no card");
  assert.equal(await page.locator("html").getAttribute("data-sphinx-preview-sbs"), "off");
});
