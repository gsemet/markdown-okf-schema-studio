import * as assert from "node:assert/strict";
import { type Page } from "playwright-core";
import * as vscode from "vscode";

import { withDocument } from "./common";
import { bufferText, openSidePreview, waitFor, waitForRender, withCurrentFrame } from "./harness";

const CODE = ["```python", "first = 1", "answer = 42", "```"].join("\n");
const START = "<!-- COMMENT:t_0000000b:start -->";
const END = "<!-- COMMENT:t_0000000b:end -->";
const target = (line: number, to: number, text: string): string =>
  `<target kind="code" block="1" start="${line}:1" end="${line}:${to}">\n${text}\n</target>`;
const DOCUMENT = [
  "# Retarget",
  "",
  START,
  "",
  CODE,
  "",
  END,
  "",
  "<!-- COMMENT:t_0000000b:thread",
  target(2, 6, "answer"),
  '<comment id="c_0000000b" name="Ada" date="2026-12-10T10:00:00.000Z">',
  "Why this value?",
  "</comment>",
  "-->",
  "",
].join("\n");

const MARK = '[data-okf-comment-thread="t_0000000b"]';
const END_GRIP = '[data-okf-comment-grip="end"]';

/**
 * The grip at the end of a code target dragged with the mouse, then, once the passage is gone from
 * the code, "Set target" on a word selected with the mouse: each writes the thread block alone, in
 * one step of the editor's undo.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-061#S8
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-062#S7
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S8
 */
export async function scenarioCommentRetarget(page: Page): Promise<void> {
  await withDocument("realinput-comment-retarget", DOCUMENT, async (document) => {
    const text = (): string => bufferText(document).replace(/\r\n/gu, "\n");
    const count = (selector: string) => withCurrentFrame(page, (frame) => frame.locator(selector).count());
    const boxOf = (selector: string, hasText?: RegExp) => withCurrentFrame(page, async (frame) => {
      const found = frame.locator(selector);
      const box = await (hasText ? found.filter({ hasText }) : found).first().boundingBox();
      assert.ok(box, selector);
      return box;
    });
    const highlighted = () => withCurrentFrame(page, async (frame) =>
      (await frame.locator(MARK).allTextContents()).join(""));
    await openSidePreview(document);
    await waitForRender(document);

    await withCurrentFrame(page, (frame) => frame.locator(MARK).first().click());
    await waitFor("a grip at each end", async () => await count("[data-okf-comment-grip]") === 2);

    const grip = await boxOf(END_GRIP);
    const value = await boxOf("#sphinx-myst-preview-content code span", /^42$/u);
    await page.mouse.move(grip.x, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(value.x + value.width - 1, value.y + value.height / 2, { steps: 12 });
    await waitFor("the highlight to follow the pointer", async () => await highlighted() === "answer = 42");
    await page.mouse.up();
    const dragged = DOCUMENT.replace(target(2, 6, "answer"), target(2, 11, "answer = 42"));
    await waitFor("the thread block to take the dragged passage", () => text() === dragged);

    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to restore the target", () => text() === DOCUMENT);

    // The passage leaves the code: the badge says so, and a new selection takes the thread.
    const change = new vscode.WorkspaceEdit();
    const from = document.getText().indexOf("answer = 42");
    change.replace(document.uri,
      new vscode.Range(document.positionAt(from), document.positionAt(from + "answer = 42".length)), "total = 7");
    assert.equal(await vscode.workspace.applyEdit(change), true);
    await waitForRender(document);
    await waitFor("the badge of the lost passage", async () => await count("[data-okf-comment-badge]") === 1
      && await count(MARK) === 0);
    // The popover of the drag stays open through a render; the badge opens it otherwise.
    if (await count("[data-okf-comment-popover]") === 0) {
      await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-badge]").click());
    }
    await waitFor("the popover", async () => await count("[data-okf-comment-popover]") === 1);

    // Names are plain text in the highlighted code: the word is dragged over from the "7" of its line,
    // which stands, in a fixed-width font, eight characters after the start of the line.
    const number = await boxOf("#sphinx-myst-preview-content code span", /^7$/u);
    const y = number.y + number.height / 2;
    await page.mouse.move(number.x - 8 * number.width + 1, y);
    await page.mouse.down();
    await page.mouse.move(number.x - 3 * number.width, y, { steps: 8 });
    await page.mouse.up();
    await waitFor("Set target beside Comment", async () => await count("[data-okf-comment-retarget] button") === 1
      && await count("[data-okf-comment-create]") === 1);
    await withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-retarget] button").click());
    await waitFor("the thread block to take the selection", () => text().includes(target(2, 5, "total")));
    assert.ok(text().includes("total = 7\n```"), "the code is as edited");
    await waitForRender(document);
    await waitFor("the highlight of the new target and no badge", async () => await highlighted() === "total"
      && await count("[data-okf-comment-badge]") === 0);
  });
}

const TEXT_START = "<!-- COMMENT:t_0000000c:start -->";
const TEXT_END = "<!-- COMMENT:t_0000000c:end -->";
const TEXT_THREAD = [
  "<!-- COMMENT:t_0000000c:thread",
  '<comment id="c_0000000c" name="Ada" date="2026-12-10T10:00:00.000Z">',
  "Which words?",
  "</comment>",
  "-->",
].join("\n");
const TEXT_DOCUMENT = [
  "# Retarget text", "", `Alpha ${TEXT_START}beta gamma${TEXT_END} delta epsilon zeta.`, "", TEXT_THREAD, "",
].join("\n");
const TEXT_MARK = '[data-okf-comment-thread="t_0000000c"]';

/**
 * The grip at the end of a comment on text, shown by the pointer over the highlight, dragged with the
 * mouse over two more words: the two markers move in the open document, and one undo gives back
 * the exact text.
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S1
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1
 */
export async function scenarioCommentTextRetarget(page: Page): Promise<void> {
  await withDocument("realinput-comment-text-retarget", TEXT_DOCUMENT, async (opened) => {
    const text = (): string => bufferText(opened).replace(/\r\n/gu, "\n");
    const highlighted = () => withCurrentFrame(page, async (frame) =>
      (await frame.locator(TEXT_MARK).allTextContents()).join(""));
    await openSidePreview(opened);
    await waitForRender(opened);

    // The pointer over the highlight shows a grip at each end.
    const mark = await withCurrentFrame(page, async (frame) => {
      const box = await frame.locator(TEXT_MARK).first().boundingBox();
      assert.ok(box, "the highlight");
      return box;
    });
    await page.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2);
    const grips = () => withCurrentFrame(page, (frame) => frame.locator("[data-okf-comment-text-grip]").count());
    await waitFor("a grip at each end", async () => await grips() === 2);

    const grip = await withCurrentFrame(page, async (frame) => {
      const box = await frame.locator('[data-okf-comment-text-grip="end"]').first().boundingBox();
      assert.ok(box, "the end grip");
      return box;
    });
    // The point after "epsilon": the end of the block's text, found by the range of the words. The
    // grip's box above is in page (window) coordinates, the range's box is in the frame's viewport
    // coordinates, and the mouse takes page coordinates: the same grip is measured in the frame too, and
    // the difference is the frame's offset, added to the target.
    const target = await withCurrentFrame(page, (frame) => frame.evaluate(() => {
      const gripBox = document.querySelector('[data-okf-comment-text-grip="end"]')!.getBoundingClientRect();
      const paragraph = document.querySelector("#sphinx-myst-preview-content p")!;
      const walker = document.createTreeWalker(paragraph, 4);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const at = node.data.indexOf("epsilon");
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(node, at + "epsilon".length - 1);
        range.setEnd(node, at + "epsilon".length);
        const box = range.getBoundingClientRect();
        return { x: box.right - 1, y: box.top + box.height / 2, gripLeft: gripBox.left, gripTop: gripBox.top };
      }
      return undefined;
    }));
    assert.ok(target, "the words to drag over");
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      target.x + (grip.x - target.gripLeft),
      target.y + (grip.y - target.gripTop),
      { steps: 12 });
    await waitFor("the highlight to follow the pointer", async () => (await highlighted()).endsWith("epsilon"));
    await page.mouse.up();
    const moved = TEXT_DOCUMENT.replace(`${TEXT_END} delta epsilon`, " delta epsilon" + TEXT_END);
    await waitFor("the end marker to move in the document", () => text() === moved);

    await vscode.window.showTextDocument(opened, vscode.ViewColumn.One);
    await vscode.commands.executeCommand("undo");
    await waitFor("one undo to restore the exact text", () => text() === TEXT_DOCUMENT);
  });
}
