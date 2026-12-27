/**
 * Acceptance of review use cases that no other real-window test walks from start to end: opening a
 * thread from its highlight, the inline threads of a document, and a review with an agent through the
 * comments of a file. Each walk works on the page with the mouse and the keyboard; in the last one the
 * test plays the agent only, with the commands of the shipped review skill.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Frame, Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { readReviewSkill, type SkillRun, startSkillCommand, watcherStarted } from "../../shared/reviewSkill";
import { currentPreviewFrame, MOD, setEditMode, typeText, withCurrentFrame } from "../realInput/harness";
import { step } from "../stepWatchdog";
import { waitForFirstClickReady } from "../windowFocus";
import { prepareWorkbench, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "review-annotations";
const CONTENT = "#sphinx-myst-preview-content";
const MARK = `${CONTENT} mark[data-okf-comment-thread]`;
const POPOVER = "[data-okf-comment-popover]";
const BLOCK_EDITOR = "[data-sphinx-preview-block-editor] textarea";
/** The repository root, from `out/test/integration/acceptance/`. */
const REPOSITORY_ROOT = path.resolve(__dirname, "../../../..");

/** Waits until the reading of the current page equals `expected`. */
async function reads<T>(page: Page, what: string, read: (frame: Frame) => Promise<T>, expected: T): Promise<void> {
  const wanted = JSON.stringify(expected);
  await waitForState(what, () => withCurrentFrame(page, read), (state) => JSON.stringify(state) === wanted);
}

const click = (page: Page, selector: string, text?: string): Promise<void> => withCurrentFrame(page, (frame) =>
  frame.locator(selector, text === undefined ? {} : { hasText: text }).first().click());

const highlights = (frame: Frame): Promise<string[]> => frame.locator(MARK).allInnerTexts();

/** The messages of the open thread popover: who and what. */
const messages = (frame: Frame): Promise<string[][]> => frame.locator(`${POPOVER} [data-okf-comment-entry]`)
  .evaluateAll((entries) => entries.map((entry) => ["strong", "[data-okf-comment-body]"]
    .map((part) => entry.querySelector(part)?.textContent ?? "")));

const textReaches = (document: vscode.TextDocument, what: string, done: (text: string) => boolean): Promise<string> =>
  waitForState(what, () => document.getText(), done);

/** Runs a walk with `name` as the comment author, so that no page shows who runs the test. */
async function asAuthor(name: string, run: () => Promise<void>): Promise<void> {
  const settings = () => vscode.workspace.getConfiguration("markdownOkfSchemaStudio.comments");
  const before = settings().inspect<string>("authorName")?.globalValue;
  await settings().update("authorName", name, vscode.ConfigurationTarget.Global);
  try {
    await run();
  } finally {
    await settings().update("authorName", before, vscode.ConfigurationTarget.Global);
  }
}

/** Path "open a thread from its highlight": the marked passage opens the list of its comments. */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-001#S1
async function opensAThreadFromItsHighlight(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["highlight.md"], async () => {
    await reads(page, "the highlight of the thread", highlights, ["in week 3"]);
    await reads(page, "no popover before the click", (frame) => frame.locator(POPOVER).count(), 0);

    await waitForFirstClickReady(page);
    await click(page, MARK);
    const dates = await (await currentPreviewFrame(page)).evaluate(() =>
      ["2026-10-21T10:00:00.000Z", "2026-10-22T09:30:00.000Z"].map((at) => new Date(at).toLocaleString()));
    await reads(page, "each comment with its author, date and text", (frame) =>
      frame.locator(`${POPOVER} [data-okf-comment-entry]`).evaluateAll((entries) => entries.map((entry) =>
        ["strong", "[data-okf-comment-head] span", "[data-okf-comment-body]"]
          .map((part) => entry.querySelector(part)?.textContent ?? ""))),
    [["Ada", dates[0]!, "Which week exactly?"], ["Grace", dates[1]!, "The third week of the release."]]);
  });
}

/** Opens the chip of the inline thread of the page and checks what the open thread lists. */
async function openInlineThread(page: Page): Promise<string> {
  const comment = `${CONTENT} .okf-comment[data-okf-comment-kind="thread"]`;
  await reads(page, "the green chip names the first author",
    (frame) => frame.locator(`${comment} > .okf-chip`).allInnerTexts(), ["Ada"]);
  await waitForFirstClickReady(page);
  await click(page, `${comment} > .okf-chip`);
  await reads(page, "one entry per message, with its author and text", async (frame) => [
    await frame.locator(`${comment} .okf-thread-author`).allInnerTexts(),
    (await frame.locator(`${comment} .okf-thread-text`).allInnerTexts()).map((text) => text.trim()),
  ], [["Ada"], ["first message"]]);
  return comment;
}

/** Path "reply to an inline thread": the reply typed under the messages is written in the thread comment. */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-005#S1
async function repliesToAnInlineThread(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["inline-thread.md"], async (document) => {
    const before = document.getText();
    const comment = await openInlineThread(page);

    await click(page, `${comment} [data-okf-thread-actions] textarea`);
    await typeText(page, "A reply.");
    await click(page, `${comment} [data-okf-thread-reply]`);
    const after = await textReaches(document, "the reply in the document", (text) => text !== before);
    const reply = /Nora \(\d{4}-\d{2}-\d{2} \d{2}:\d{2}\):\n {2}A reply\.\n/u.exec(after);
    assert.ok(reply, after);
    assert.equal(after, before.replace("  first message\n", `  first message\n${reply[0]}`),
      "the reply stands in the thread comment above its closing marker, and no other line changes");
  });
}

/** Path "delete an inline thread": no question is asked, and the lines of the thread go. */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-005#S2
async function deletesAnInlineThread(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["inline-thread.md"], async (document) => {
    const comment = await openInlineThread(page);
    await click(page, `${comment} [data-okf-thread-delete]`);
    await textReaches(document, "the thread to leave the document", (text) => !text.includes("THREAD"));
    assert.equal(document.getText(), "# Notes\n\nFirst paragraph.\n\nLast paragraph.\n",
      "the lines of the thread and one blank line are gone");
    assert.equal(await page.locator(".monaco-dialog-box").count(), 0, "no question is asked");
    await reads(page, "no thread chip left", (frame) => frame.locator(`${CONTENT} .okf-comment`).count(), 0);
  });
}

/** Path "start a discussion from a block editor": Thread writes the markers and the thread around the block. */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-005#S3
async function startsADiscussionFromABlockEditor(page: Page): Promise<void> {
  const sentence = "A paragraph to discuss.";
  await withFixturePreview(GROUP, ["discuss.md"], async (document) => {
    await waitForFirstClickReady(page);
    await setEditMode(page, true);
    try {
      await click(page, `${CONTENT} p`, sentence);
      await click(page, "[data-edit-action='thread']");
      await waitForState("the markers and the thread block in the text box", () => withCurrentFrame(page, (frame) =>
        frame.locator(BLOCK_EDITOR).inputValue()), (text) =>
        /<!-- COMMENT:(t_[0-9a-f]+):start -->\nA paragraph to discuss\.\n<!-- COMMENT:\1:end -->/u.test(text)
        && /<comment id="c_[0-9a-f]+" name="Nora"/u.test(text));
      await typeText(page, "Is this still true?");
      await click(page, "button[aria-label=\"Done editing\"]");
      await textReaches(document, "the discussion in the document", (text) => text.includes("Is this still true?"));

      await reads(page, "the paragraph highlighted, and no control of edit mode", highlights, [sentence]);
      await click(page, MARK);
      await reads(page, "one thread with the message", messages, [["Nora", "Is this still true?"]]);
    } finally {
      await setEditMode(page, false);
    }
  });
}

/** Selects `word` in the paragraph that holds it with a double-click. */
async function doubleClickWord(page: Page, word: string): Promise<void> {
  await withCurrentFrame(page, async (frame) => {
    const paragraph = frame.locator(`${CONTENT} p`, { hasText: word }).first();
    const position = await paragraph.evaluate((element, wanted) => {
      const node = Array.from(element.childNodes).find((child) => child.textContent!.includes(wanted))!;
      const range = document.createRange();
      const at = node.textContent!.indexOf(wanted);
      range.setStart(node, at);
      range.setEnd(node, at + wanted.length);
      const box = range.getBoundingClientRect();
      const origin = element.getBoundingClientRect();
      return { x: box.x - origin.x + box.width / 2, y: box.y - origin.y + box.height / 2 };
    }, word);
    await paragraph.dblclick({ position });
  });
}

/** Saves with the keyboard, from the page. */
async function saveWithTheKeyboard(page: Page, document: vscode.TextDocument): Promise<void> {
  await page.keyboard.press(`${MOD}+s`);
  await waitForState("the document to be saved", () => document.isDirty, (dirty) => !dirty);
}

/**
 * Path "the agent answers a comment and waits again": the writer comments and resolves on the page,
 * the test waits and replies as an agent that follows the review skill, with its stream wait.
 */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-008#S1
async function answersACommentAsTheAgent(page: Page): Promise<void> {
  const skill = readReviewSkill(path.join(REPOSITORY_ROOT, "skills", "review"));
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-state-"));
  const started: SkillRun[] = [];
  try {
    await withFixturePreview(GROUP, ["review.md"], async (document) => {
      const file = document.uri.fsPath;
      const folder = path.dirname(file);
      const run = (command: string, filled: { thread?: string; body?: string } = {}, added: string[] = []): SkillRun => {
        const begun = startSkillCommand(skill, command, { file, ...filled }, folder, added);
        started.push(begun);
        return begun;
      };
      const prints = (watcher: SkillRun, ...parts: string[]): Promise<string> => waitForState(
        `the watcher to print ${parts.join(" and ")}`, watcher.stdout,
        (printed) => parts.every((part) => printed.includes(part)), 60_000);

      try {
        // The writer started the review on this file: the agent waits.
        const watcher = run(skill.streamWait, {},
          [skill.firstStart, "--delay", "0.5", "--timeout", "120", "--state-dir", state]);
        await waitForState("the watcher to start", () => watcherStarted(state), (ready) => ready, 60_000);

        // The writer comments a word on the page and saves.
        await waitForFirstClickReady(page);
        await doubleClickWord(page, "week");
        await click(page, "[data-okf-comment-create]");
        await waitForState("the comment box with the focus", () => withCurrentFrame(page, (frame) => frame.evaluate(() =>
          window.document.activeElement?.matches("[data-okf-comment-compose-input]") === true)), (focused) => focused);
        await typeText(page, "Is week 3 realistic?");
        await page.keyboard.press(`${MOD}+Enter`);
        const commented = await textReaches(document, "the thread in the document", (text) => text.includes(":thread"));
        const thread = /<!-- COMMENT:(t_[0-9a-f]+):thread/u.exec(commented)![1]!;
        await reads(page, "the highlighted word", highlights, ["week"]);
        await saveWithTheKeyboard(page, document);
        await prints(watcher, `+<!-- COMMENT:${thread}:thread`, "+Is week 3 realistic?");

        // The agent holds the change: it lists the threads and replies; only the watched file is written.
        const listed = await run(skill.list).done;
        assert.equal(listed.code, 0, listed.stderr);
        assert.ok(listed.stdout.includes(`${thread} open`) && listed.stdout.includes("passage: week"), listed.stdout);
        const replied = await run(skill.reply, { thread, body: "Done: week 3 holds." }).done;
        assert.equal(replied.code, 0, replied.stderr);
        assert.deepEqual(fs.readdirSync(folder), [path.basename(file)], "nothing but the watched file was written");

        // VS Code reads the file again: the thread holds the agent's reply and stays open.
        await textReaches(document, "the reply in the document", (text) => text.includes("Done: week 3 holds."));
        await click(page, MARK);
        await reads(page, "the reply under the agent's name", messages,
          [["Nora", "Is week 3 realistic?"], ["Claude", "Done: week 3 holds."]]);
        await reads(page, "the thread open", (frame) =>
          frame.locator(`${POPOVER} [data-okf-comment-resolve]`).innerText(), "Resolve");

        // The agent waits again: the writer resolves the thread and saves, and the same watcher says it.
        await click(page, `${POPOVER} [data-okf-comment-resolve]`);
        await textReaches(document, "the resolved thread", (text) => text.includes(`${thread}:thread resolved`));
        assert.equal(watcher.running(), true, "the watcher still waits");
        await saveWithTheKeyboard(page, document);
        await prints(watcher, `+<!-- COMMENT:${thread}:thread resolved`);
      } finally {
        // Before the folder goes: a watcher still in it would hold it.
        for (const begun of started) begun.stop();
        await Promise.allSettled(started.map((begun) => begun.done));
      }
    });
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await asAuthor("Nora", async () => {
      await step("review-001-s1-highlight", () => opensAThreadFromItsHighlight(page));
      await step("review-005-s1-reply", () => repliesToAnInlineThread(page));
      await step("review-005-s2-delete", () => deletesAnInlineThread(page));
      await step("review-005-s3-discussion", () => startsADiscussionFromABlockEditor(page));
      await step("review-008-s1-agent", () => answersACommentAsTheAgent(page));
    });
  } finally {
    await browser.close();
  }
}
