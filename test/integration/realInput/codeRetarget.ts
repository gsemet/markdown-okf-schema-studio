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
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S8
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S7
 * @tests_req SwRS-MDOKFSTUDIO-REVIEW-244#S8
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
