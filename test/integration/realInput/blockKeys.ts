import * as assert from "node:assert/strict";
import * as path from "node:path";
import * as vscode from "vscode";
import { type Page } from "playwright-core";

import { lineDelta } from "../../shared/lineDelta";
import {
  bufferText,
  caretToEnd,
  closeAllEditors,
  createFixture,
  type Evidence,
  findCurrentFrame,
  focusedCaret,
  lines,
  MOD,
  openSidePreview,
  openStudioEditor,
  press,
  setEditMode,
  settledRenders,
  typeText,
  waitFor,
  waitForEditor,
  waitForRender,
  withCurrentFrame,
} from "./harness";
import { captureAfter, leaveEditModeOff, pressInTextEditor, SMOKE, TABLE_DOCUMENT, waitForCaretAtEnd, waitForNoBlockEditor, withDocument, withSmokeDocument } from "./common";

export async function scenarioParagraphBlurCommit(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-s1", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "Second paragraph." }).click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await press(page, "End");
    const rendersBefore = await settledRenders();
    const changes: vscode.TextDocumentContentChangeEvent[] = [];
    const listener = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document === document) changes.push(...event.contentChanges);
    });
    const expected = SMOKE.replace("Second paragraph.", "Second paragraph. Added.");
    try {
      await typeText(page, " Added.");
      // The autosave puts the typed text in the document while the editor stays open.
      await waitFor("the autosave to reach the source buffer", () => bufferText(document) === expected);
    } finally {
      listener.dispose();
    }
    assert.deepEqual([changes.map((change) => change.rangeLength).filter((length) => length !== 0),
      changes.map((change) => change.text).join("")], [[], " Added."], "the autosave replaces the typed text only");
    assert.equal(await settledRenders(), rendersBefore, "the autosave renders nothing");
    assert.equal(await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-preview-block-editor]").count()), 1,
      "the editor is still open");
    await withCurrentFrame(page, (frame) => frame.locator("h1", { hasText: "Smoke document" }).click());

    await waitFor("the paragraph edit to reach the source buffer on blur", () =>
      bufferText(document) === expected);
    assert.deepEqual(lines(bufferText(document)), lines(expected));
    // Autosave already applied the text, so only the blur commit re-renders the preview.
    await waitForRender(document);
    await waitFor("the paragraph to render with the committed text and no open block editor", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      const paragraphs = await current.locator("p", { hasText: "Second paragraph. Added." }).count();
      const openValues = await current.locator("[data-sphinx-preview-block-editor] textarea")
        .evaluateAll((areas) => areas.map((area) => (area as HTMLTextAreaElement).value));
      return paragraphs === 1 && !openValues.some((value) => value.includes("Second paragraph"));
    });
    // @accepts_req StRS-MDOKFSTUDIO-EDIT-004#S1
    assert.equal(await settledRenders(), rendersBefore + 1, "the saved block is rendered once");
    await captureAfter(evidence, page, "block-editing/r01-paragraph-blur-commit",
      "Edit mode on; the paragraph gained ` Added.` and the heading click moved focus out. "
      + "The buffer line reads `Second paragraph. Added.`; nothing else changed.");
  });
}

/** T42: a comment highlight opens its popover, not the editor; plain text of the block still edits. */
export async function scenarioReviewComments(page: Page, evidence: Evidence): Promise<void> {
  const text = "# Review\n\nThe second paragraph has needle text here.\n\nAnother block without the quote.\n";
  const sidecar = {
    version: 1,
    document: "smoke.md",
    threads: [
      {
        id: "t1",
        anchor: { line: 3, endLine: 3, quote: "needle", prefix: "has ", suffix: " text" },
        resolved: false,
        createdAt: "2026-10-21T10:00:00Z",
        comments: [{ id: "c1", author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "<b>Why?</b>" }],
      },
      {
        id: "t2",
        anchor: { line: 5, endLine: 5, quote: "not in the block", prefix: "", suffix: "" },
        resolved: false,
        createdAt: "2026-10-21T10:00:00Z",
        comments: [{ id: "c2", author: "Bob", createdAt: "2026-10-21T10:00:00Z", body: "Second" }],
      },
    ],
  };
  const fixture = createFixture("realinput-comments", {
    "smoke.md": text,
    "smoke.comments.json": `${JSON.stringify(sidecar, null, 2)}\n`,
  });
  try {
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(fixture.path("smoke.md")));
    try {
      await openSidePreview(document);
      await waitForRender(document);
      await setEditMode(page, true);
      const paragraph = "p:has-text('The second paragraph')";
      // T45: the quote of t2 is nowhere in the document, so the host orphans it (D25) instead of
      // leaving a badge on whatever block sits at its old line.
      await waitFor("the highlight and the orphaned entry", () => withCurrentFrame(page, async (frame) =>
        await frame.locator("mark[data-okf-comment-thread]").count() === 1
        && await frame.locator("button[data-okf-comment-badge]").count() === 0
        && await frame.locator("[data-okf-comment-orphan]").count() === 1));
      await withCurrentFrame(page, async (frame) => {
        assert.equal(await frame.locator(paragraph).first().evaluate((element) => element.textContent),
          "The second paragraph has needle text here.", "the highlight adds no text");
        assert.equal(await frame.locator("mark[data-okf-comment-thread]").textContent(), "needle");
      });
      await withCurrentFrame(page, (frame) => frame.locator("mark[data-okf-comment-thread]").click());
      await waitFor("the popover", () => withCurrentFrame(page, async (frame) =>
        await frame.locator("[data-okf-comment-popover]").count() === 1));
      await withCurrentFrame(page, async (frame) => {
        assert.equal(await frame.locator("[data-sphinx-preview-block-editor]").count(), 0, "no editor opened");
        const popover = frame.locator("[data-okf-comment-popover]");
        assert.match(await popover.textContent() ?? "", /<b>Why\?<\/b>/u);
        assert.equal(await popover.locator("b").count(), 0, "the body is text");
      });
      await captureAfter(evidence, page, "review-annotations/r02-review-thread-popover", "Edit mode on; the popover shows the thread and no editor is open.");
      // Plain text of the same block still edits (the click lands on the first words).
      await withCurrentFrame(page, async (frame) => {
        const target = frame.locator(paragraph).first();
        const box = await target.boundingBox();
        assert.ok(box);
        await target.click({ position: { x: 30, y: box.height / 2 } });
      });
      await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
      await withCurrentFrame(page, async (frame) => {
        assert.equal(await frame.locator("[data-okf-comment-popover]").count(), 0, "the popover closed");
      });
    } finally {
      await leaveEditModeOff();
      await closeAllEditors();
    }
  } finally {
    fixture.dispose();
  }
}

/**
 * The toolbar Comments button hides every review mark: the former highlight is plain text, out of
 * the Tab order, and a real click on it edits its block (edit mode) instead of opening the popover.
 */
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S9
export async function scenarioHiddenReviewMarks(page: Page): Promise<void> {
  const text = "# Review\n\nThe second paragraph has needle text here.\n";
  const sidecar = {
    version: 1,
    document: "smoke.md",
    threads: [{
      id: "t1",
      anchor: { line: 3, endLine: 3, quote: "needle", prefix: "has ", suffix: " text" },
      resolved: false,
      createdAt: "2026-10-21T10:00:00Z",
      comments: [{ id: "c1", author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "Why?" }],
    }],
  };
  const fixture = createFixture("realinput-comments-hidden", {
    "smoke.md": text,
    "smoke.comments.json": `${JSON.stringify(sidecar, null, 2)}\n`,
  });
  const mark = "mark[data-okf-comment-thread]";
  const commentsState = (): Promise<string | null> => withCurrentFrame(page, (frame) =>
    frame.locator("html").getAttribute("data-sphinx-preview-comments"));
  let pressed = false;
  let expanded = false;
  const pressComments = async (wanted: "on" | "off"): Promise<void> => {
    await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-preview-comments-toggle]").click());
    await waitFor(`the Comments button to turn comments ${wanted}`, async () => await commentsState() === wanted);
  };
  try {
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(fixture.path("smoke.md")));
    try {
      await openSidePreview(document);
      await waitForRender(document);
      await waitFor("the highlight", () => withCurrentFrame(page, async (frame) => await frame.locator(mark).count() === 1));
      // The Comments button sits in the toolbar rows a fresh workspace keeps collapsed.
      if (await withCurrentFrame(page, (frame) => frame.locator("html").getAttribute("data-sphinx-preview-toolbar-state")) === "collapsed") {
        await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-preview-toolbar-collapse]").click());
        expanded = true;
      }
      assert.equal(await commentsState(), "on", "comments start shown");
      await pressComments("off");
      pressed = true;
      await withCurrentFrame(page, async (frame) => {
        const state = await frame.locator(mark).evaluate((element) => {
          (element as HTMLElement).focus();
          return {
            tabIndex: (element as HTMLElement).tabIndex,
            focused: element.ownerDocument.activeElement === element,
            background: getComputedStyle(element).backgroundColor,
          };
        });
        assert.deepEqual(state, { tabIndex: -1, focused: false, background: "rgba(0, 0, 0, 0)" },
          "the former highlight is plain text, out of the Tab order");
      });
      // A real click on it in edit mode edits the block, as a click on plain text does.
      await setEditMode(page, true);
      await withCurrentFrame(page, (frame) => frame.locator(mark).click());
      await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
      await withCurrentFrame(page, async (frame) => {
        assert.equal(await frame.locator("[data-okf-comment-popover]").count(), 0, "no thread popover");
      });
      await press(page, "Escape");
      await waitForNoBlockEditor(page, "the block editor to close");
      await setEditMode(page, false);
      // Show comments again: the highlight is back in the Tab order.
      await pressComments("on");
      pressed = false;
      await withCurrentFrame(page, async (frame) => {
        assert.equal(await frame.locator(mark).getAttribute("tabindex"), "0");
      });
    } finally {
      // The Comments choice and the toolbar state are stored for the workspace: put them back.
      if (pressed) await pressComments("on");
      if (expanded) await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-preview-toolbar-collapse]").click());
      await leaveEditModeOff();
      await closeAllEditors();
    }
  } finally {
    fixture.dispose();
  }
}

/**
 * StRS review-annotations REVIEW-012: the TODO action of the edition palette wraps each line of the
 * block in a TODO comment, one undo restores the lines, and the committed source holds the comment.
 */
// @accepts_req StRS-MDOKFSTUDIO-REVIEW-004#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-028#S7
export async function scenarioTodoToggle(page: Page): Promise<void> {
  await withSmokeDocument("realinput-todo", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    const area = "[data-sphinx-preview-block-editor] textarea";
    const value = (): Promise<string> => withCurrentFrame(page, (frame) => frame.locator(area).inputValue());
    const original = "First paragraph line one\ncontinues on line two.";
    const wrapped = "<!-- TODO: First paragraph line one -->\n<!-- TODO: continues on line two. -->";
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "First paragraph" }).click());
    await waitForEditor(page, area);
    await press(page, MOD + "+a");
    await withCurrentFrame(page, (frame) => frame.locator("[data-edit-action='todo']").click());
    await waitFor("the TODO comment around each line", async () => await value() === wrapped);
    await press(page, MOD + "+z");
    await waitFor("one undo to restore the lines", async () => await value() === original);
    await press(page, MOD + "+a");
    await withCurrentFrame(page, (frame) => frame.locator("[data-edit-action='todo']").click());
    await waitFor("the TODO comment again", async () => await value() === wrapped);
    await press(page, MOD + "+Enter");
    await waitFor("the source to hold the TODO comment around the lines", () =>
      bufferText(document) === SMOKE.replace(original, wrapped));
    await leaveEditModeOff();
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S3
export async function scenarioCtrlEnterCommit(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-s2", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "First paragraph" }).click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await caretToEnd(page);
    await waitForCaretAtEnd(page);
    await typeText(page, " X");
    await press(page, `${MOD}+Enter`);

    const expected = SMOKE.replace("continues on line two.", "continues on line two. X");
    await waitFor("the Cmd/Ctrl+Enter edit to reach the source buffer", () =>
      bufferText(document) === expected);
    assert.equal(lines(bufferText(document))[3], "continues on line two. X");
    await waitForRender(document);
    await waitForNoBlockEditor(page, "the block editor to close after the re-render");
    await captureAfter(evidence, page, "block-editing/r02-mod-enter-commit",
      "Edit mode on; the first paragraph gained ` X` and Cmd/Ctrl+Enter saved it. The editor is closed "
      + "after the re-render, and buffer line 4 reads `continues on line two. X`.");
  });
}

/**
 * T37: Alt+Up/Down on a focused block, and Cmd/Ctrl+Alt+Up/Down inside its text box.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-024#S2
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-024#S6
 */
export async function scenarioBlockMoveKeys(page: Page, evidence: Evidence): Promise<void> {
  const document3 = (order: string[]): string =>
    ["# Move keys", "", ...order.flatMap((name) => [name.includes(" ") ? name : name + " paragraph.", ""])].join("\n");
  await withDocument("realinput-move-keys", document3(["Alpha", "Beta", "Gamma"]), async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    const activeText = (): Promise<string> => withCurrentFrame(page, (frame) =>
      frame.evaluate(() => window.document.activeElement?.textContent ?? ""));
    const expectOrder = async (order: string[], description: string): Promise<void> => {
      await waitFor(description, () => bufferText(document) === document3(order));
      await waitForRender(document);
      await waitForNoBlockEditor(page, "no block editor after " + description);
    };
    // Focus the down arrow of Alpha's bar, then Alt+Down twice: each move waits for the render.
    await withCurrentFrame(page, (frame) =>
      frame.locator("[data-sphinx-insert-after-line] button[data-sphinx-move='down']").nth(1).focus());
    const rendersBefore = await settledRenders();
    await press(page, "Alt+ArrowDown");
    await expectOrder(["Beta", "Alpha", "Gamma"], "the first Alt+Down to move Alpha below Beta");
    assert.equal(await settledRenders(), rendersBefore + 1, "a move renders once");
    await waitFor("the focus to follow Alpha", async () => (await activeText()).includes("Alpha"));
    await press(page, "Alt+ArrowDown");
    await expectOrder(["Beta", "Gamma", "Alpha"], "the second Alt+Down to move Alpha below Gamma");
    await waitFor("the focus to stay on Alpha", async () => (await activeText()).includes("Alpha"));
    // One undo step per move.
    await pressInTextEditor(page, document, "undo");
    // @accepts_req StRS-MDOKFSTUDIO-EDIT-007#S2
    await expectOrder(["Beta", "Alpha", "Gamma"], "one undo to revert the second move only");
    await pressInTextEditor(page, document, "redo");
    await expectOrder(["Beta", "Gamma", "Alpha"], "one redo to restore the second move");
    await captureAfter(evidence, page, "block-editing/r21-alt-down-moves-block",
      "Edit mode on; Alt+Down was pressed twice on Alpha's block: the order is Beta, Gamma, Alpha.");

    // In the text box: the chord saves, moves, and reopens on the block with the caret in place.
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "Beta paragraph." }).click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await press(page, "Home");
    await press(page, "ArrowRight");
    await press(page, "ArrowRight");
    await typeText(page, "!");
    await press(page, MOD + "+Alt+ArrowDown");
    await waitFor("the chord to save the edit and move the block", () =>
      bufferText(document) === document3(["Gamma", "Be!ta paragraph.", "Alpha"]));
    await waitForRender(document);
    await waitFor("the editor to reopen on the moved block with the caret after `Be!`", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      const value = await current.locator("[data-sphinx-preview-block-editor] textarea")
        .evaluateAll((areas) => areas.map((area) => (area as HTMLTextAreaElement).value));
      const caret = await focusedCaret(current);
      return value.length === 1 && value[0].startsWith("Be!ta paragraph.") && caret?.start === 3 && caret.end === 3;
    });
    await press(page, MOD + "+Alt+ArrowUp");
    await waitFor("the chord to move the block back up", () =>
      bufferText(document) === document3(["Be!ta paragraph.", "Gamma", "Alpha"]));
    await waitForRender(document);
    // Plain Alt+Arrow in the text box is not a move (macOS: word navigation).
    const before = bufferText(document);
    await press(page, "Alt+ArrowDown");
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
    assert.equal(bufferText(document), before, "plain Alt+Arrow moved nothing");
    await captureAfter(evidence, page, "block-editing/r22-move-chord-keeps-editor",
      "The Cmd/Ctrl+Alt chord saved `Be!ta`, moved the block down and back up; the editor stays open on it.");
  });
}

/**
 * T39: Shift+click across three blocks, Shift+Up shrinks, Cmd or Ctrl+C copies, Escape clears; CR 157: Right and Escape walk into and out of a table; nothing is edited.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-038#S1
 */
export async function scenarioBlockSelection(page: Page, evidence: Evidence): Promise<void> {
  const text = ["# Selection", "", "Alpha paragraph.", "", "Beta paragraph.", "", "Gamma paragraph.", "",
    "| Head one | Head two |", "| --- | --- |", "| cell a | cell b |", ""].join("\n");
  await withDocument("realinput-block-selection", text, async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    const selected = (): Promise<string[]> => withCurrentFrame(page, (frame) =>
      frame.evaluate(() => Array.from(window.document.querySelectorAll("[data-sphinx-preview-block-selected]"))
        .map((element) => element.textContent ?? "")));
    const announced = (): Promise<string> => withCurrentFrame(page, (frame) =>
      frame.evaluate(() => window.document.querySelector(".sphinx-preview-selection-status")?.textContent ?? ""));
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("p", { hasText: "Alpha paragraph." }).click({ modifiers: ["Shift"] });
      await frame.locator("p", { hasText: "Gamma paragraph." }).click({ modifiers: ["Shift"] });
    });
    await waitFor("three blocks to be selected", async () => (await selected()).length === 3);
    assert.equal(await announced(), "3 blocks selected");
    await waitForNoBlockEditor(page, "Shift+click opens no block editor");
    await captureAfter(evidence, page, "block-editing/r20-shift-click-selects-blocks",
      "Shift+click on Alpha then Gamma outlines the three body blocks; no editor is open.");
    await press(page, "Shift+ArrowUp");
    await waitFor("Shift+Up to shrink the selection", async () => (await selected()).length === 2);
    assert.equal(await announced(), "2 blocks selected");
    // Copy puts the exact Markdown of the selected blocks on the clipboard and changes no text.
    const savedClipboard = await vscode.env.clipboard.readText();
    try {
      await vscode.env.clipboard.writeText("sentinel");
      await press(page, `${MOD}+C`);
      await waitFor("Cmd or Ctrl+C to copy the selected blocks", async () =>
        (await vscode.env.clipboard.readText()) === "Alpha paragraph.\n\nBeta paragraph.");
    } finally {
      await vscode.env.clipboard.writeText(savedClipboard);
    }
    assert.equal(bufferText(document), text, "copying changes nothing in the document");
    await press(page, "Escape");
    await waitFor("Escape to clear the selection", async () => (await selected()).length === 0);
    // CR 157: with the keyboard on the table, Right goes down into its first cell and Escape back up.
    const cellFocus = (): Promise<string[]> => withCurrentFrame(page, (frame) =>
      frame.evaluate(() => Array.from(window.document.querySelectorAll("[data-sphinx-preview-cell-focus]"))
        .map((element) => (element.textContent ?? "").trim())));
    for (let step = 0; step < 8 && !(await selected()).some((entry) => entry.includes("Head one")); step += 1) {
      await press(page, "ArrowDown");
    }
    await waitFor("the table to be selected from the keyboard", async () =>
      (await selected()).some((entry) => entry.includes("Head one")));
    await press(page, "ArrowRight");
    await waitFor("Right to select the first header cell", async () => (await cellFocus()).join() === "Head one");
    assert.equal((await selected()).length, 0, "the cell, not the table block, is outlined");
    await press(page, "ArrowRight");
    await waitFor("Right to move to the next cell", async () => (await cellFocus()).join() === "Head two");
    await press(page, "Escape");
    await waitFor("Escape to select the table block again", async () =>
      (await cellFocus()).length === 0 && (await selected()).some((entry) => entry.includes("Head one")));
    await waitForNoBlockEditor(page, "the structural keys open no block editor");
    assert.equal(bufferText(document), text, "selecting changes nothing in the document");
  });
  await scenarioSelectCopyPaste(page);
  await scenarioCutCopyListBeforeBlankLines(page, evidence);
  await scenarioPasteAfterListBeforeBlankLines(page, evidence);
}

/** Selected blocks copied and pasted: the copies are new blocks after the selection. */
async function scenarioSelectCopyPaste(page: Page): Promise<void> {
  const text = ["# Paste", "", "Alpha paragraph.", "", "Beta paragraph.", "", "Gamma paragraph.", ""].join("\n");
  await withDocument("realinput-block-paste", text, async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("p", { hasText: "Alpha paragraph." }).click({ modifiers: ["Shift"] });
      await frame.locator("p", { hasText: "Gamma paragraph." }).click({ modifiers: ["Shift"] });
    });
    await waitFor("three blocks to be selected", async () => (await selectedBlocks(page)).length === 3);
    assert.equal(await withCurrentFrame(page, (frame) => frame.locator("[data-sphinx-preview-block-editor]").count()), 0,
      "Shift+click opens no editor");
    const savedClipboard = await vscode.env.clipboard.readText();
    try {
      await vscode.env.clipboard.writeText("sentinel");
      await press(page, `${MOD}+C`);
      const copied = "Alpha paragraph.\n\nBeta paragraph.\n\nGamma paragraph.";
      await waitFor("the three blocks to be copied", async () =>
        (await pageStatusText(page)) === "Copied as Markdown" && (await vscode.env.clipboard.readText()) === copied);
      await press(page, `${MOD}+V`);
      // @accepts_req StRS-MDOKFSTUDIO-EDIT-008#S1
      await waitFor("the copied blocks to be pasted after the selection", () => bufferText(document) === text.replace(
        "Gamma paragraph.", `Gamma paragraph.\n\n${copied}`));
    } finally {
      await vscode.env.clipboard.writeText(savedClipboard);
    }
    await waitForRender(document);
  });
}

const LIST_BEFORE_BLANK_LINES = ["# Clip", "", "Alpha paragraph.", "", "- item a", "- item b", "", "", "Omega paragraph.", ""]
  .join("\n");
const LIST_MARKDOWN = "- item a\n- item b";

type SelectedBlock = { text: string; line: number; endLine: number };

function selectedBlocks(page: Page): Promise<SelectedBlock[]> {
  return withCurrentFrame(page, (frame) =>
    frame.evaluate(() => Array.from(window.document.querySelectorAll("[data-sphinx-preview-block-selected]"))
      .map((element) => ({
        text: element.textContent ?? "",
        line: Number(element.getAttribute("data-sphinx-source-line")),
        endLine: Number(element.getAttribute("data-sphinx-source-end-line")),
      }))));
}

/**
 * Opens the side preview of `document` in edit mode and selects the list that ends on two blank lines. Asserts
 * that the page maps the list up to a blank line, so the host plans a range that ends on it.
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-029#S6
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-029#S7
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-030#S5
 */
async function selectListFollowedByBlankLines(page: Page, document: vscode.TextDocument): Promise<void> {
  await openSidePreview(document);
  await waitForRender(document);
  await setEditMode(page, true);
  await withCurrentFrame(page, (frame) => frame.locator("ul", { hasText: "item a" }).click({ modifiers: ["Shift"] }));
  await waitFor("exactly the list to be selected", async () => {
    const blocks = await selectedBlocks(page);
    return blocks.length === 1 && blocks[0].text.includes("item a");
  });
  const [list] = await selectedBlocks(page);
  assert.ok(list.endLine > list.line, "the list is mapped on several lines");
  assert.equal(document.lineAt(list.endLine - 1).text.trim(), "",
    "the page sends a range whose last line is blank in the document");
}

/** The text of the page's selection status line ("" when absent). */
async function pageStatusText(page: Page): Promise<string> {
  return withCurrentFrame(page, (frame) => frame.evaluate(() =>
    window.document.querySelector(".sphinx-preview-selection-status")?.textContent ?? ""));
}

/** Copy then cut of a list followed by two blank lines: the clipboard holds the list, the cut leaves one separator. */
async function scenarioCutCopyListBeforeBlankLines(page: Page, evidence: Evidence): Promise<void> {
  await withDocument("realinput-cut-list-blank", LIST_BEFORE_BLANK_LINES, async (document) => {
    await selectListFollowedByBlankLines(page, document);
    const savedClipboard = await vscode.env.clipboard.readText();
    try {
      await vscode.env.clipboard.writeText("sentinel");
      await press(page, `${MOD}+C`);
      await waitFor("Cmd or Ctrl+C to copy the list without its blank lines", async () =>
        (await vscode.env.clipboard.readText()) === LIST_MARKDOWN);
      assert.equal(bufferText(document), LIST_BEFORE_BLANK_LINES, "copying changes nothing in the document");
      // The host writes the clipboard before the page gets the copy result, and the page drops a clipboard
      // key while that result is pending: wait for the page's notice (it lasts 4 s) before pressing again.
      // A copy keeps the block selection, so the list is still selected.
      await waitFor("the page to report the copy", async () => (await pageStatusText(page)) === "Copied as Markdown");
      assert.equal((await selectedBlocks(page)).length, 1, "a copy keeps the list selected");
      await vscode.env.clipboard.writeText("sentinel");
      await press(page, `${MOD}+X`);
      try {
        await waitFor("Cmd or Ctrl+X to cut the list", async () =>
          (await vscode.env.clipboard.readText()) === LIST_MARKDOWN
          && bufferText(document) === ["# Clip", "", "Alpha paragraph.", "", "Omega paragraph.", ""].join("\n"));
      } catch (error) {
        throw new Error(`${String(error)} Page status: "${await pageStatusText(page).catch(() => "unreadable")}".`);
      }
      await waitForRender(document);
      await captureAfter(evidence, page, "block-editing/r25-cut-list-trailing-blank",
        "A list followed by two blank lines was copied and cut: the clipboard held the list alone, and the "
        + "document keeps one blank line between Alpha and Omega.");
      // The cut list, still on the clipboard, is pasted at another place: after Omega.
      await withCurrentFrame(page, (frame) =>
        frame.locator("p", { hasText: "Omega paragraph." }).click({ modifiers: ["Shift"] }));
      await waitFor("Omega to be selected", async () => (await selectedBlocks(page)).length === 1);
      await press(page, `${MOD}+V`);
      // @accepts_req StRS-MDOKFSTUDIO-EDIT-009#S2
      await waitFor("the cut list to be pasted after Omega", () => bufferText(document)
        === ["# Clip", "", "Alpha paragraph.", "", "Omega paragraph.", "", "- item a", "- item b", ""].join("\n"));
    } finally {
      await vscode.env.clipboard.writeText(savedClipboard);
    }
  });
}

/** Paste after a list followed by two blank lines: one blank line on each side of the new block, none gained. */
async function scenarioPasteAfterListBeforeBlankLines(page: Page, evidence: Evidence): Promise<void> {
  await withDocument("realinput-paste-list-blank", LIST_BEFORE_BLANK_LINES, async (document) => {
    await selectListFollowedByBlankLines(page, document);
    const savedClipboard = await vscode.env.clipboard.readText();
    try {
      await vscode.env.clipboard.writeText("Pasted paragraph.");
      await press(page, `${MOD}+V`);
      await waitFor("Cmd or Ctrl+V to paste after the list", () =>
        bufferText(document) === ["# Clip", "", "Alpha paragraph.", "", "- item a", "- item b", "", "Pasted paragraph.", "",
          "Omega paragraph.", ""].join("\n"));
    } finally {
      await vscode.env.clipboard.writeText(savedClipboard);
    }
    await waitForRender(document);
    await captureAfter(evidence, page, "block-editing/r26-paste-after-list-trailing-blank",
      "A paragraph was pasted after a list followed by two blank lines: it sits between the list and Omega "
      + "with one blank line on each side.");
  });
}

/**
 * T41: select two blocks, Alt+Up/Down moves the span, the selection follows
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S2
 * @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S5
 */
export async function scenarioBlockMoveSelection(page: Page, evidence: Evidence): Promise<void> {
  const document4 = (order: string[]): string =>
    ["# Move span", "", ...order.flatMap((name) => [name + " paragraph.", ""])].join("\n");
  await withDocument("realinput-move-selection", document4(["Alpha", "Beta", "Gamma", "Delta"]), async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    const selected = (): Promise<string[]> => withCurrentFrame(page, (frame) =>
      frame.evaluate(() => Array.from(window.document.querySelectorAll("[data-sphinx-preview-block-selected]"))
        .map((element) => element.textContent ?? "")));
    await withCurrentFrame(page, async (frame) => {
      await frame.locator("p", { hasText: "Alpha paragraph." }).click({ modifiers: ["Shift"] });
      await frame.locator("p", { hasText: "Beta paragraph." }).click({ modifiers: ["Shift"] });
    });
    await waitFor("two blocks to be selected", async () => (await selected()).length === 2);
    await press(page, "Alt+ArrowDown");
    await waitFor("the span to move below Gamma", () =>
      bufferText(document) === document4(["Gamma", "Alpha", "Beta", "Delta"]));
    await waitForRender(document);
    await waitFor("the selection to follow Alpha and Beta", async () => {
      const blocks = await selected();
      return blocks.length === 2 && blocks[0].includes("Alpha") && blocks[1].includes("Beta");
    });
    await press(page, "Alt+ArrowDown");
    await waitFor("the span to move below Delta", () =>
      bufferText(document) === document4(["Gamma", "Delta", "Alpha", "Beta"]));
    await waitForRender(document);
    await waitFor("the selection to stay on Alpha and Beta", async () => (await selected()).length === 2);
    await press(page, "Alt+ArrowUp");
    await waitFor("the span to move back up", () =>
      bufferText(document) === document4(["Gamma", "Alpha", "Beta", "Delta"]));
    await captureAfter(evidence, page, "block-editing/r23-alt-arrows-move-selection",
      "Alpha and Beta were selected, then moved down twice and up once with Alt+Arrow: the order is Gamma, "
      + "Alpha, Beta, Delta and both stay selected.");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S2
export async function scenarioArrowNavigation(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-s3", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "Second paragraph." }).click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await caretToEnd(page);
    await waitForCaretAtEnd(page);
    await typeText(page, " Moved on.");
    await press(page, "ArrowDown");

    await waitFor("ArrowDown to save the changed paragraph", () =>
      bufferText(document) === SMOKE.replace("Second paragraph.", "Second paragraph. Moved on."));
    await waitFor("the table block editor after ArrowDown", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      const textarea = current.locator("[data-sphinx-preview-block-editor] textarea");
      if (await textarea.count() !== 1) return false;
      return (await textarea.inputValue()).startsWith("| Name | Value |");
    });
    // @accepts_req StRS-MDOKFSTUDIO-EDIT-005#S2
    await waitFor("the caret at the start of the table editor", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      const caret = await focusedCaret(current);
      return caret?.start === 0 && caret.end === 0;
    });
    await captureAfter(evidence, page, "block-editing/r03-arrow-down-into-table",
      "Edit mode on; ArrowDown at the end of the paragraph moved the raw Markdown editor to the table, "
      + "whose textarea starts with `| Name | Value |`.");
  });
}

/** A table whose cells the writer edits one after the other; `**y**` shows as bold. */
const THREE_CELLS = [
  "# Edit one cell", "", "| Name | Note |", "| --- | --- |", "| one | **y** |", "| two | x |", "| three | z |", "",
].join("\n");

/**
 * The cell editor of a cell showing bold text holds its raw text, the text is saved before Enter,
 * and Done and leaving the cell save and close it too.
 */
async function savesACellByEnterDoneAndLeaving(page: Page): Promise<void> {
  const CELL = "[data-sphinx-preview-table-cell-editor] textarea";
  await withDocument("realinput-s4-done", THREE_CELLS, async (document) => {
    const closedShowing = async (description: string, expected: string, shown: string): Promise<void> => {
      await waitFor(`${description} to reach the source buffer`, () => bufferText(document) === expected);
      await waitForRender(document);
      await waitForNoBlockEditor(page, `the cell editor to close after ${description}`);
      await waitFor(`the cell to show ${shown}`, async () => await withCurrentFrame(page, (frame) =>
        frame.locator("td").filter({ hasText: new RegExp(`^${shown}$`, "u") }).count()) === 1);
    };
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);

    await withCurrentFrame(page, (frame) =>
      frame.locator("td").filter({ has: frame.locator("strong", { hasText: /^y$/u }) }).click());
    await waitForEditor(page, "td [aria-label='Markdown table cell editor'] textarea");
    assert.equal(await withCurrentFrame(page, (frame) => frame.locator(CELL).inputValue()), "**y**",
      "the cell editor holds the raw text");
    await press(page, "End");
    await typeText(page, "es");
    const typed = THREE_CELLS.replace("| one | **y** |", "| one | **y**es |");
    await waitFor("the typed text to be saved before Enter", () => bufferText(document) === typed);
    assert.equal(await withCurrentFrame(page, (frame) => frame.locator(CELL).count()), 1,
      "the cell editor is still open after the save");
    await press(page, "Enter");
    await closedShowing("Enter", typed, "yes");

    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^x$/u }).click());
    await waitForEditor(page, CELL);
    await press(page, "End");
    await typeText(page, "1");
    await withCurrentFrame(page, (frame) => frame.getByRole("button", { name: "Done editing" }).click());
    const done = typed.replace("| two | x |", "| two | x1 |");
    await closedShowing("Done", done, "x1");

    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^z$/u }).click());
    await waitForEditor(page, CELL);
    // Focus loss within 500 ms of a pointer press is treated as part of the click.
    await new Promise((resolve) => setTimeout(resolve, 700));
    await press(page, "End");
    await typeText(page, "9");
    // The writer leaves the cell: a click on the empty room below the table.
    const table = await withCurrentFrame(page, (frame) => frame.locator("#sphinx-myst-preview-content table").boundingBox());
    assert.ok(table, "the table has a box");
    await page.mouse.click(table.x + 5, table.y + table.height + 80);
    await closedShowing("leaving the cell", done.replace("| three | z |", "| three | z9 |"), "z9");
  });
}

// @accepts_req StRS-MDOKFSTUDIO-TABLE-001#S1
export async function scenarioTableCellEnter(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-s4", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^one$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    await typeText(page, "1");
    await press(page, "Enter");

    await waitFor("the table cell edit to reach the source buffer", () =>
      bufferText(document).includes("| alpha | one1 |"));
    // Autosave already applied the cell text, so only the Enter commit re-renders the table.
    await waitForRender(document);
    await waitFor("the table cell editor to close after the re-render", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      if (await current.locator("[data-sphinx-preview-table-cell-editor]").count() !== 0) return false;
      return await current.locator("td", { hasText: /^one1$/u }).count() === 1;
    });
    const tableRows = lines(bufferText(document)).filter((line) => line.startsWith("|"));
    assert.equal(tableRows.length, 4, "the table keeps its header, separator and two rows");
    await captureAfter(evidence, page, "table-editing/r01-cell-enter-saves",
      "Edit mode on; the cell `one` was edited with End, `1` and Enter. The buffer contains "
      + "`| alpha | one1 |` and the table still has four lines.");
  });
  await savesACellByEnterDoneAndLeaving(page);
}

/**
 * RI-T35: Cmd/Ctrl+B in a table cell bolds the selection and Enter saves the cell; then the Bold
 * button of the table bar does the same on the other cell.
 * @accepts_req StRS-MDOKFSTUDIO-TABLE-007#S1
 * @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S1
 * @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S2
 */
export async function scenarioTableCellBold(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-t35", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^one$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    for (let index = 0; index < "one".length; index += 1) await press(page, "Shift+ArrowLeft");
    await press(page, `${MOD}+b`);
    await waitFor("the bold shortcut to reach the table cell", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      return await current.locator("[data-sphinx-preview-table-cell-editor] textarea").inputValue() === "**one**";
    });
    await press(page, "Enter");
    await waitFor("the bold table cell to reach the source buffer", () =>
      bufferText(document).includes("| alpha | **one** |"));
    await waitFor("the table cell editor to close after the re-render", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      return await current.locator("[data-sphinx-preview-table-cell-editor]").count() === 0;
    });
    await captureAfter(evidence, page, "table-editing/r08-cell-bold-shortcut",
      "Edit mode on; the cell `one` was selected, bolded with Cmd/Ctrl+B and saved with Enter. The "
      + "buffer contains `| alpha | **one** |`.");

    // The other cell, with a real click on the Bold button instead of the shortcut.
    await waitForRender(document);
    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^two$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    await press(page, "Shift+Home");
    await withCurrentFrame(page, (frame) =>
      frame.getByRole("group", { name: "Cell formatting" }).getByRole("button", { name: "Bold" }).click());
    await waitFor("the Bold button to format the table cell", async () => await withCurrentFrame(page, (frame) =>
      frame.locator("[data-sphinx-preview-table-cell-editor] textarea").inputValue()) === "**two**");
    await press(page, "Enter");
    await waitFor("the second bold cell to reach the source buffer", () =>
      bufferText(document).includes("| beta | **two** |"));
    await waitForRender(document);
    await waitForNoBlockEditor(page, "the table cell editor to close after the Bold button round");
    await waitFor("the cell to show the bold text", async () => await withCurrentFrame(page, (frame) =>
      frame.locator("td strong").filter({ hasText: /^two$/u }).count()) === 1);
  });
}

/**
 * RI-T35b: Cmd/Ctrl+E in a table cell turns the selection into inline code, keeps the cell editor open
 * and focused (Ctrl+E is Quick Open in VS Code on Windows and Linux), and Enter saves the cell.
 * @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S3
 */
export async function scenarioTableCellInlineCode(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-t35-code", async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("td").filter({ hasText: /^one$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    for (let index = 0; index < "one".length; index += 1) await press(page, "Shift+ArrowLeft");
    await press(page, `${MOD}+e`);
    await waitFor("the inline code shortcut to reach the table cell", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      return await current.locator("[data-sphinx-preview-table-cell-editor] textarea").inputValue() === "`one`";
    });
    assert.equal(await page.locator(".quick-input-widget:visible").count(), 0, "Quick Open did not open");
    const current = await findCurrentFrame(page);
    assert.ok(current !== undefined, "the preview frame is still there");
    assert.equal(await current.locator("[data-sphinx-preview-table-cell-editor]").count(), 1, "the cell editor stays open");
    assert.equal(
      await current.evaluate(() => window.document.activeElement?.closest("[data-sphinx-preview-table-cell-editor]") !== null),
      true,
      "the cell editor keeps the focus",
    );
    await captureAfter(evidence, page, "table-editing/r09-cell-inline-code-shortcut",
      "Edit mode on; the cell `one` was selected and Cmd/Ctrl+E turned it into inline code. The cell text "
      + "box reads `one` in backticks, the cell editor is still open and focused and no Quick Open is shown.");
    await press(page, "Enter");
    await waitFor("the inline code table cell to reach the source buffer", () =>
      bufferText(document).includes("| alpha | `one` |"));
    await waitFor("the table cell editor to close after the re-render", async () => {
      const closed = await findCurrentFrame(page);
      if (closed === undefined) return false;
      return await closed.locator("[data-sphinx-preview-table-cell-editor]").count() === 0;
    });
  });
}

/**
 * RI-T04: one cell edit changes exactly one source line, in a padded and in a compact table.
 * @accepts_req StRS-MDOKFSTUDIO-TABLE-006#S1
 * @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S1
 * @tests_req SwRS-MDOKFSTUDIO-TABLE-014#S2
 */
export async function scenarioTableMinimalDiff(page: Page, evidence: Evidence): Promise<void> {
  await withDocument("realinput-t04", TABLE_DOCUMENT, async (document) => {
    await openSidePreview(document);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("td", { hasText: /^second$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    await typeText(page, " X");
    await press(page, "Enter");

    const paddedEdited = TABLE_DOCUMENT.replace("| first    | second   |", "| first    | second X |");
    await waitFor("the padded table cell edit to reach the source buffer", () =>
      bufferText(document) === paddedEdited);
    assert.deepEqual(lineDelta(TABLE_DOCUMENT, bufferText(document)), {
      removed: ["| first    | second   |"],
      added: ["| first    | second X |"],
    });
    await waitForRender(document);
    await waitFor("the padded cell editor to close and show the edited value", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      if (await current.locator("[data-sphinx-preview-table-cell-editor]").count() !== 0) return false;
      return await current.locator("td", { hasText: /^second X$/u }).count() === 1;
    });
    await captureAfter(evidence, page, "table-editing/r02-padded-table-minimal-diff",
      "Edit mode on; the padded table cell `second` gained ` X` and Enter saved it. The buffer changed "
      + "only the line `| first    | second X |`; the alignment padding is kept.");

    await withCurrentFrame(page, (frame) => frame.locator("td", { hasText: /^Ana$/u }).click());
    await waitForEditor(page, "[data-sphinx-preview-table-cell-editor] textarea");
    await press(page, "End");
    await typeText(page, " Lee");
    await press(page, "Enter");

    const compactEdited = paddedEdited.replace("| Plan | Ana |", "| Plan | Ana Lee |");
    await waitFor("the compact table cell edit to reach the source buffer", () =>
      bufferText(document) === compactEdited);
    assert.deepEqual(lineDelta(paddedEdited, bufferText(document)), {
      removed: ["| Plan | Ana |"],
      added: ["| Plan | Ana Lee |"],
    });
    await waitForRender(document);
    await waitFor("the compact cell editor to close and show the edited value", async () => {
      const current = await findCurrentFrame(page);
      if (current === undefined) return false;
      if (await current.locator("[data-sphinx-preview-table-cell-editor]").count() !== 0) return false;
      return await current.locator("td", { hasText: /^Ana Lee$/u }).count() === 1;
    });
    await captureAfter(evidence, page, "table-editing/r03-compact-table-minimal-diff",
      "Edit mode on; the compact table cell `Ana` gained ` Lee` and Enter saved it. The buffer changed "
      + "only the line `| Plan | Ana Lee |`; the compact `|---|---|` delimiter is untouched.");
  });
}

export async function scenarioOpenWithEditor(page: Page, evidence: Evidence): Promise<void> {
  await withSmokeDocument("realinput-s5", async (document) => {
    await openStudioEditor(document.uri);
    await waitForRender(document);
    await setEditMode(page, true);
    await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: "Second paragraph." }).click());
    await waitForEditor(page, "[data-sphinx-preview-block-editor] textarea");
    await press(page, "End");
    await typeText(page, " Z");
    await press(page, `${MOD}+Enter`);

    const expected = SMOKE.replace("Second paragraph.", "Second paragraph. Z");
    await waitFor("the Open With edit to reach the source buffer", () =>
      bufferText(document) === expected);
    assert.ok(bufferText(document).includes("Second paragraph. Z"));
    // Autosave already applied the text, so only Cmd/Ctrl+Enter re-renders and closes the editor.
    await waitForRender(document);
    await waitForNoBlockEditor(page, "the block editor to close after Cmd/Ctrl+Enter");
    await waitFor("the paragraph to render with the committed text", async () => {
      const current = await findCurrentFrame(page);
      return current !== undefined
        && await current.locator("p", { hasText: "Second paragraph. Z" }).count() === 1;
    });
    await captureAfter(evidence, page, "lifecycle-sync/r01-open-with-editor",
      "Opened with the Studio Open With editor (no side preview); edit mode on; Cmd/Ctrl+Enter saved "
      + "`Second paragraph. Z` to the buffer.");
  });
}
