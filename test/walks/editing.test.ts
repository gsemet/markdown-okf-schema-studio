/**
 * Walks of the editing use cases on the walk bench (`bench.ts`), EDIT-001 to EDIT-010: one test per
 * use-case path, each from its starting state to its final result, as the writer goes through it.
 * EDIT-011 to EDIT-019 are in `editing-palette.test.ts`.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { drawn, hintOver } from "../page/chromiumPage";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";
import {
  clickEdit, CONTENT, done, DONE, EDITOR, editMode, editorOpen, editToggle, END, expectDocument, gone, lines, MOD,
  openBlock, present, shows,
} from "./editingSteps";

const GROUP = "block-editing";
const SELECTED = "[data-sphinx-preview-block-selected]";
const BALANCE_EDGES = "markdownOkfSchemaStudio.preview.rawCopy.balanceEdges";

/** A two-section document of one paragraph, one table and one list. */
const SMOKE = lines("# Smoke document", "", "First paragraph line one", "continues on line two.", "",
  "Second paragraph.", "", "| Name | Value |", "|------|-------|", "| alpha | one |", "| beta | two |", "",
  "- item one", "- item two", "");

/** Waits until the preview's content has not been built again for a moment, and answers how often it was. */
async function settledRenders(walk: Walk): Promise<number> {
  let count = walk.renders();
  let since = Date.now();
  await until("the preview to stop rendering", () => {
    if (walk.renders() !== count) {
      count = walk.renders();
      since = Date.now();
    }
    return Date.now() - since > 800;
  });
  return count;
}

// @tests_req StRS-MDOKFSTUDIO-EDIT-001#S1
test("a click ticks a task: one character, one undo step, one refresh", async (t) => {
  const source = lines("# Release checklist", "", "- [ ] Write the change specification", "- [x] Review the plan", "",
    "| Step | Done |", "|------|------|", "| Unit tests | [ ] |", "| E2E screenshots | [x] |", "",
    "Inline markers such as `[ ]` in code stay literal.", "");
  const walk = await openWalk(t, { files: { "checklist.md": source }, open: "checklist.md" });
  if (!walk) return;
  const box = walk.page.locator(`${CONTENT} input.myst-checkbox[data-myst-checkbox-line="3"]`);
  assert.equal(await box.isChecked(), false, "the task [ ] shows an empty checkbox");
  const before = await settledRenders(walk);
  await box.click();
  const ticked = source.replace("- [ ] Write", "- [x] Write");
  await expectDocument(walk, ticked, "the source to hold [x] for the task, and nothing else to change");
  await until("the checkbox to be shown ticked", () => box.isChecked());
  assert.equal(await settledRenders(walk), before + 1, "the preview refreshes once");
  await walk.undoInEditor();
  await expectDocument(walk, source, "one undo to restore the document");
  await until("the checkbox to be shown empty again", async () => !await box.isChecked());
});

/** Paragraphs hard-wrapped at about 40 characters, so that a reflow would move them. */
function reflowDocument(): string {
  const words = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november".split(" ");
  const paragraph = (seed: number): string => {
    const rotated = words.slice(seed).concat(words.slice(0, seed)).join(" ");
    const out: string[] = [];
    let line = "";
    for (const word of `${rotated} ${rotated}`.split(" ")) {
      if (line.length + word.length + 1 > 40 && line.length > 0) {
        out.push(line);
        line = word;
      } else {
        line = line.length === 0 ? word : `${line} ${word}`;
      }
    }
    out.push(line);
    return out.slice(0, 4).join("\n");
  };
  return lines("# Reflow document", "", paragraph(0), "", paragraph(3), "", paragraph(6), "",
    "| Name | Value |", "|------|-------|", "| alpha | one |", "");
}

// @tests_req StRS-MDOKFSTUDIO-EDIT-002#S1
test("the Edit button turns edit mode on, then off with what is open saved or closed", async (t) => {
  const source = reflowDocument();
  const walk = await openWalk(t, { files: { "reflow.md": source }, open: "reflow.md" });
  if (!walk) return;
  const paragraphs = walk.page.locator(`${CONTENT} p[data-sphinx-source-line]`);
  const measure = (): Promise<{ height: number; top: number }> => paragraphs.nth(2).evaluate((element) => ({
    height: document.documentElement.scrollHeight,
    top: element.getBoundingClientRect().top + window.scrollY,
  }));
  await hintOver(walk.page);
  assert.equal(await editMode(walk), "off", "the preview shows the document in reading mode");
  const reading = await measure();

  await clickEdit(walk);
  assert.equal(await editToggle(walk).getAttribute("aria-pressed"), "true", "the button shows edit mode");
  const editing = await measure();
  assert.ok(Math.abs(editing.height - reading.height) <= 2 && Math.abs(editing.top - reading.top) <= 2,
    `the reading layout moved: ${JSON.stringify(reading)} then ${JSON.stringify(editing)}`);

  // A changed editor is open as edit mode goes off: it is saved.
  await paragraphs.nth(0).click();
  await editorOpen(walk);
  await walk.page.keyboard.press(END);
  await walk.page.keyboard.type(" Typed before leaving.");
  await clickEdit(walk);
  await until("the typed text to be saved", () => walk.documentText().includes("Typed before leaving."));
  await gone(walk, EDITOR);
  assert.equal(await editToggle(walk).getAttribute("aria-pressed"), "false", "the button shows reading mode");

  // A selection and a hovered block as edit mode goes off: both are cleared.
  await clickEdit(walk);
  await paragraphs.nth(0).click({ modifiers: ["Shift"] });
  await paragraphs.nth(1).click({ modifiers: ["Shift"] });
  await until("two selected blocks", async () => await present(walk, SELECTED) === 2);
  await paragraphs.nth(2).hover();
  await until("the hover outline", async () => await present(walk, "[data-sphinx-preview-edit-hover]") === 1);
  await clickEdit(walk);
  await gone(walk, SELECTED);
  await gone(walk, "[data-sphinx-preview-edit-hover]");
  await gone(walk, EDITOR);
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-002#S2
test("a page that reloads keeps edit mode, and a new preview opens in reading mode", async (t) => {
  const walk = await openWalk(t, { files: { "reflow.md": reflowDocument() }, open: "reflow.md" });
  if (!walk) return;
  await clickEdit(walk);
  await walk.page.evaluate(() => { (window as unknown as { beforeReload?: boolean }).beforeReload = true; });
  // A setting the page reads once, at start: changing it loads the page again.
  walk.changeSettings({ [BALANCE_EDGES]: true });
  await walk.page.waitForFunction(() => !(window as unknown as { beforeReload?: boolean }).beforeReload
    && document.documentElement.getAttribute("data-sphinx-preview-edit-mode") === "on", undefined,
  { timeout: TIMEOUT_MS });
  await shows(walk, "h1", "Reflow document");
  assert.equal(await editToggle(walk).getAttribute("aria-pressed"), "true", "the reloaded page is still in edit mode");

  const reopened = await walk.reopen();
  await shows(reopened, "h1", "Reflow document");
  assert.equal(await editMode(reopened), "off", "a new preview opens in reading mode");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-003#S1
test("a click on a block opens its raw Markdown in a frame with its lines, keys, Done and Cancel", async (t) => {
  const source = "# Affordance document\n\n- outer one\n  - inner a\n  - inner b\n- outer two\n\nAlpha paragraph.\n";
  const walk = await openWalk(t, { files: { "affordance.md": source }, open: "affordance.md" });
  if (!walk) return;
  await clickEdit(walk);
  const paragraph = walk.page.locator(`${CONTENT} p`, { hasText: "Alpha paragraph." });
  await paragraph.click();
  await editorOpen(walk);
  assert.equal(await paragraph.isVisible(), false, "the editor stands in place of the block");
  assert.equal(await walk.page.locator(EDITOR).inputValue(), "Alpha paragraph.", "the frame holds the raw Markdown");
  const status = await walk.page.locator("[data-sphinx-preview-block-editor] [data-sphinx-preview-edit-status]").textContent() ?? "";
  assert.match(status, /^Line 8 · Enter: new line · Tab: indent · Esc: cancel · (?:Ctrl\+Enter|⌘↩): done$/u);
  assert.equal(await walk.page.locator(DONE).isVisible(), true, "Done is at hand");
  assert.equal(await walk.page.locator("button[aria-label='Cancel editing and restore the original text']").isVisible(),
    true, "Cancel is at hand");
  await walk.page.keyboard.press(END);
  await walk.page.keyboard.type(" **R**");
  assert.equal(await walk.page.locator(EDITOR).inputValue(), "Alpha paragraph. **R**", "the writer edits the raw Markdown");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-004#S1
test("typed text is autosaved, and Done renders the saved block once", async (t) => {
  const walk = await openWalk(t, { files: { "smoke.md": SMOKE }, open: "smoke.md" });
  if (!walk) return;
  await clickEdit(walk);
  await openBlock(walk, "p", "Second paragraph.");
  const before = await settledRenders(walk);
  await walk.page.keyboard.type(" Added.");
  const typed = SMOKE.replace("Second paragraph.", "Second paragraph. Added.");
  await expectDocument(walk, typed, "the autosave to put the typed text in the document");
  assert.equal(await settledRenders(walk), before, "the autosave renders nothing");
  assert.equal(await present(walk, EDITOR), 1, "the editor stays open");
  await done(walk);
  await shows(walk, "p", "Second paragraph. Added.");
  assert.equal(await settledRenders(walk), before + 1, "the preview shows the saved block, built once");
  assert.equal(walk.documentText(), typed);
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-004#S2
test("text typed just before a link, Back or another document is saved before the preview leaves", async (t) => {
  const first = lines("---", "type: req", "title: Flush title", "count: 3", "meta:", "  a: 1", "---", "", "# First", "",
    "Go to [the second note](second.md).", "", "Typed target paragraph.", "", "| Name | Value |", "|------|-------|",
    "| alpha | one |", "");
  const second = lines("# Second", "", "Second body.", "", "Back to [the first note](first.md).", "");
  const walk = await openWalk(t, { files: { "first.md": first, "second.md": second }, open: "first.md" });
  if (!walk) return;
  const link = walk.page.locator(`${CONTENT} a`, { hasText: "the second note" });
  const back = walk.page.locator("[data-sphinx-preview-back]");
  await clickEdit(walk);
  await openBlock(walk, "p", "Typed target paragraph.");
  await walk.page.keyboard.type(" Added.");
  await link.click({ modifiers: [MOD] });
  await shows(walk, "h1", "Second");
  await gone(walk, EDITOR);
  const saved = first.replace("Typed target paragraph.", "Typed target paragraph. Added.");
  await expectDocument(walk, saved, "the typed text to be saved in the document left by the link");

  // Another document opens in reading mode; edit mode is switched on in it.
  if (await editMode(walk) !== "on") await clickEdit(walk);
  // Back is in the rows of view controls, which the writer shows.
  await hintOver(walk.page);
  await walk.page.getByRole("button", { name: "Show view controls" }).click();
  await back.waitFor({ timeout: TIMEOUT_MS });
  await openBlock(walk, "p", "Second body.");
  await walk.page.keyboard.type(" Added.");
  await back.click();
  await shows(walk, "h1", "First");
  await gone(walk, EDITOR);
  assert.equal(walk.documentText(), saved);

  // Another document, shown in a text editor, becomes the previewed one.
  if (await editMode(walk) !== "on") await clickEdit(walk);
  await openBlock(walk, "p", "Typed target paragraph.");
  await walk.page.keyboard.type(" Again.");
  await walk.showInEditor("second.md");
  // It holds the text typed just before Back.
  await shows(walk, "p", "Second body. Added.");
  await gone(walk, EDITOR);
  await expectDocument(walk, saved.replace("paragraph. Added.", "paragraph. Added. Again."),
    "the typed text to be saved in the document left for another one");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-005#S1
test("Enter in a list item starts the next item with its marker", async (t) => {
  const source = lines("# List document", "", "- Intake", "  - Dry goods", "    - Refrigerated goods",
    "  - Deduplication", "");
  const walk = await openWalk(t, { files: { "list.md": source }, open: "list.md" });
  if (!walk) return;
  await clickEdit(walk);
  await walk.page.locator(CONTENT).getByText("Refrigerated goods", { exact: true }).first().click();
  await editorOpen(walk);
  await walk.page.keyboard.press(END);
  await walk.page.keyboard.press("Enter");
  assert.match(await walk.page.locator(EDITOR).inputValue(), /Refrigerated goods\n {4}- $/u,
    "the next item starts with its marker");
  await walk.page.keyboard.type("Frozen goods");
  await done(walk);
  await expectDocument(walk, source.replace("    - Refrigerated goods\n", "    - Refrigerated goods\n    - Frozen goods\n"),
    "the new item to be a sibling in the document");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-005#S2
test("ArrowDown on the last line saves the text and opens the next block with the caret at its start", async (t) => {
  const walk = await openWalk(t, { files: { "smoke.md": SMOKE }, open: "smoke.md" });
  if (!walk) return;
  await clickEdit(walk);
  await openBlock(walk, "p", "Second paragraph.");
  await walk.page.keyboard.type(" More.");
  await walk.page.keyboard.press("ArrowDown");
  await until("the editor of the table, the next block", () => walk.page.evaluate((selector) => {
    const area = document.querySelector<HTMLTextAreaElement>(selector);
    return area !== null && area.value.startsWith("| Name | Value |") && document.activeElement === area
      && area.selectionStart === 0 && area.selectionEnd === 0;
  }, EDITOR));
  await expectDocument(walk, SMOKE.replace("Second paragraph.", "Second paragraph. More."), "the changed text to be saved");
});

const PLUS = "button:not([data-sphinx-move]):not(.sphinx-preview-delete)";

// @tests_req StRS-MDOKFSTUDIO-EDIT-006#S1
test("the plus button between two blocks adds a block with a blank line on each side", async (t) => {
  const source = lines("# Incident review checklist", "", "First paragraph.", "");
  const walk = await openWalk(t, { files: { "checklist.md": source }, open: "checklist.md" });
  if (!walk) return;
  await clickEdit(walk);
  await walk.page.locator(`${CONTENT} h1[data-sphinx-source-line]`).hover();
  await walk.page.locator(`h1[data-sphinx-source-line] + .sphinx-preview-insert-point ${PLUS}`).click();
  await editorOpen(walk);
  assert.equal(await walk.page.locator(EDITOR).inputValue(), "", "the insertion editor is empty");
  await walk.page.keyboard.type("- check logs");
  await done(walk);
  await expectDocument(walk, lines("# Incident review checklist", "", "- check logs", "", "First paragraph.", ""),
    "the new block to stand between its neighbours");
  await shows(walk, "li", "check logs");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-006#S2
test("Start writing opens the editor of the first block of an empty document", async (t) => {
  const walk = await openWalk(t, { files: { "empty.md": "" }, open: "empty.md" });
  if (!walk) return;
  await clickEdit(walk);
  await walk.page.getByRole("button", { name: "Start writing" }).click();
  await editorOpen(walk);
  assert.equal(await walk.page.locator(EDITOR).inputValue(), "", "the editor of the first block is empty");
  await walk.page.keyboard.type("# Incident review checklist");
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.type("First paragraph.");
  await done(walk);
  await until("the first blocks in the document", () => walk.documentText().replaceAll("\r\n", "\n")
    === "# Incident review checklist\n\nFirst paragraph.\n");
  await shows(walk, "h1", "Incident review checklist");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-006#S3
test("text typed on a blank-line block takes the place of that line only", async (t) => {
  const source = fixtures(GROUP, "blank-lines.md")["blank-lines.md"]!;
  const walk = await openWalk(t, { files: { "blank-lines.md": source }, open: "blank-lines.md" });
  if (!walk) return;
  await clickEdit(walk);
  const blanks = walk.page.locator(`${CONTENT} .sphinx-preview-blank-lines`);
  await blanks.first().waitFor({ timeout: TIMEOUT_MS });
  const shown = await blanks.count();
  assert.equal(shown, 2, "each extra blank line shows as a block");
  await blanks.first().click();
  await editorOpen(walk);
  await walk.page.keyboard.type("Between.");
  await done(walk);
  await shows(walk, "p", "Between.");
  const before = source.split("\n");
  const after = walk.documentText().split("\n");
  assert.equal(after.length, before.length, `lines added or removed: ${JSON.stringify(walk.documentText())}`);
  const changed = after.flatMap((line, index) => line === before[index] ? [] : [[before[index], line]]);
  assert.deepEqual(changed, [["", "Between."]], `not one blank line replaced: ${JSON.stringify(walk.documentText())}`);
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-007#S1
test("an arrow of an insert point swaps two blocks, and one undo reverts the move", async (t) => {
  const source = fixtures(GROUP, "arrow-move.md")["arrow-move.md"]!;
  const walk = await openWalk(t, { files: { "arrow-move.md": source }, open: "arrow-move.md" });
  if (!walk) return;
  await clickEdit(walk);
  const before = await settledRenders(walk);
  await walk.page.locator(`${CONTENT} p`, { hasText: "Alpha paragraph." }).hover();
  await walk.page.locator("[data-sphinx-insert-after-line='3'] button[data-sphinx-move='down']").click();
  await expectDocument(walk, lines("# Move with an arrow", "", "Beta paragraph.", "", "Alpha paragraph.", "",
    "Gamma paragraph.", ""), "the two blocks to be swapped, the blank separator kept");
  await until("Alpha below Beta in the preview", async () =>
    (await walk.page.locator(`${CONTENT} p`).allTextContents()).join("|")
      === "Beta paragraph.|Alpha paragraph.|Gamma paragraph.");
  assert.equal(await settledRenders(walk), before + 1, "the preview renders once");
  await walk.undoInEditor();
  await expectDocument(walk, source, "one undo to revert the move");
});

/** The writer presses Tab until `selector` holds the focus. */
async function tabTo(walk: Walk, selector: string): Promise<void> {
  for (let press = 0; press < 80; press += 1) {
    await walk.page.keyboard.press("Tab");
    if (await walk.page.evaluate((wanted) => document.activeElement?.matches(wanted) === true, selector)) return;
  }
  assert.fail(`Tab never reached ${selector}`);
}

// @tests_req StRS-MDOKFSTUDIO-EDIT-007#S2
test("Alt+ArrowDown on a focused block moves it, keeps the focus on it, and one undo reverts", async (t) => {
  const source = lines("# Move keys", "", "Alpha paragraph.", "", "Beta paragraph.", "", "Gamma paragraph.", "");
  const walk = await openWalk(t, { files: { "move-keys.md": source }, open: "move-keys.md" });
  if (!walk) return;
  await clickEdit(walk);
  const before = await settledRenders(walk);
  // The writer reaches Alpha's block with the keyboard: the plus button of the bar under it.
  await tabTo(walk, `[data-sphinx-insert-after-line='3'] ${PLUS}`);
  await walk.page.keyboard.press("Alt+ArrowDown");
  await expectDocument(walk, lines("# Move keys", "", "Beta paragraph.", "", "Alpha paragraph.", "",
    "Gamma paragraph.", ""), "the two blocks to be swapped");
  await until("the focus on the moved block", () => walk.page.evaluate(() =>
    document.activeElement?.textContent?.trim() === "Alpha paragraph."));
  assert.equal(await settledRenders(walk), before + 1, "the preview renders once");
  await gone(walk, EDITOR);
  await walk.undoInEditor();
  await expectDocument(walk, source, "one undo to revert the move");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-007#S3
test("a list item dragged by its handle moves, the numbers follow, and one undo reverts", async (t) => {
  const source = lines("# Lists", "", "1. one", "2. two", "3. three", "", "After the list.", "");
  const walk = await openWalk(t, { files: { "lists.md": source }, open: "lists.md" });
  if (!walk) return;
  await clickEdit(walk);
  const item = (text: string) => walk.page.locator(`${CONTENT} li[data-sphinx-source-line]`, { hasText: text });
  const before = await settledRenders(walk);
  await item("two").hover();
  const line = await item("two").getAttribute("data-sphinx-source-line");
  const from = await walk.page.locator(`[data-okf-list-handle-layer] .okf-list-item-handle[data-okf-list-item-line="${line}"]`).boundingBox();
  const to = await item("three").boundingBox();
  assert.ok(from && to, "the handle and the drop target have a box");
  await walk.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await walk.page.mouse.down();
  await walk.page.mouse.move(from.x + from.width / 2 + 6, from.y + from.height / 2 + 8, { steps: 3 });
  await walk.page.mouse.move(to.x + 40, to.y + to.height * 0.8, { steps: 12 });
  await walk.page.waitForTimeout(150);
  await walk.page.mouse.up();
  await expectDocument(walk, lines("# Lists", "", "1. one", "2. three", "3. two", "", "After the list.", ""),
    "the item to move after its sibling and the list to be renumbered");
  await until("the new order in the preview", async () =>
    (await walk.page.locator(`${CONTENT} ol > li`).allTextContents()).map((text) => text.trim()).join("|") === "one|three|two");
  assert.equal(await settledRenders(walk), before + 1, "the preview renders once");
  await walk.undoInEditor();
  await expectDocument(walk, source, "one undo to revert the move");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-008#S1
test("Shift+click selects blocks, which copy as Markdown and paste as new blocks", async (t) => {
  const table = ["| Head one | Head two |", "| --- | --- |", "| cell a | cell b |"];
  const blocks = lines("Alpha paragraph.", "", "Beta paragraph.", "", "Gamma paragraph.");
  const source = lines("# Selection", "", blocks, "", ...table, "");
  const walk = await openWalk(t, { files: { "selection.md": source }, open: "selection.md" });
  if (!walk) return;
  await clickEdit(walk);
  const paragraph = (text: string) => walk.page.locator(`${CONTENT} p`, { hasText: text });
  await paragraph("Alpha paragraph.").click({ modifiers: ["Shift"] });
  await paragraph("Gamma paragraph.").click({ modifiers: ["Shift"] });
  await until("three selected blocks", async () => await present(walk, SELECTED) === 3);
  assert.equal(await present(walk, EDITOR), 0, "selecting opens no editor");
  await walk.page.keyboard.press(`${MOD}+c`);
  await until("the Markdown of the blocks on the clipboard", () => walk.host.clipboard.length > 0);
  assert.equal(walk.host.clipboard.at(-1), blocks);
  assert.equal(walk.documentText(), source, "selecting and copying change nothing");
  await until("the copy to be said", async () =>
    (await walk.page.locator(".sphinx-preview-selection-status").textContent() ?? "").includes("Copied as Markdown"));
  await walk.page.keyboard.press(`${MOD}+v`);
  await expectDocument(walk, lines("# Selection", "", blocks, "", blocks, "", ...table, ""),
    "the blocks to be pasted as new blocks after the selection");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-009#S1
test("an edit of a CRLF document keeps its line endings, and one undo restores every byte", async (t) => {
  const source = SMOKE.replaceAll("\n", "\r\n");
  const walk = await openWalk(t, { files: { "crlf.md": source }, open: "crlf.md" });
  if (!walk) return;
  await clickEdit(walk);
  const before = await settledRenders(walk);
  await openBlock(walk, "p", "Second paragraph.");
  await walk.page.keyboard.type(" twenty");
  await expectDocument(walk, source.replace("Second paragraph.", "Second paragraph. twenty"), "the first words saved");
  await walk.page.keyboard.type(" characters!!");
  const typed = source.replace("Second paragraph.", "Second paragraph. twenty characters!!");
  await expectDocument(walk, typed, "the typed text in the document, with CRLF everywhere");
  await done(walk);
  await shows(walk, "p", "twenty characters!!");
  assert.equal(await settledRenders(walk), before + 1, "the preview renders once");
  assert.equal(walk.documentText(), typed);
  await walk.undoInEditor();
  await expectDocument(walk, source, "one undo to restore every byte");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-009#S2
test("cut blocks leave one separator, and paste puts them in their new place", async (t) => {
  const source = lines("# Clip", "", "Alpha paragraph.", "", "- item a", "- item b", "", "", "Omega paragraph.", "");
  const walk = await openWalk(t, { files: { "clip.md": source }, open: "clip.md" });
  if (!walk) return;
  await clickEdit(walk);
  await walk.page.locator(`${CONTENT} ul`).click({ modifiers: ["Shift"] });
  await until("the selected list", async () => await present(walk, SELECTED) === 1);
  await walk.page.keyboard.press(`${MOD}+x`);
  const cut = lines("# Clip", "", "Alpha paragraph.", "", "Omega paragraph.", "");
  await expectDocument(walk, cut, "the cut blocks to be gone with one blank separator");
  assert.equal(walk.host.clipboard.at(-1), "- item a\n- item b", "the blocks are on the clipboard");
  await gone(walk, `${CONTENT} ul`);
  await walk.page.locator(`${CONTENT} p`, { hasText: "Omega paragraph." }).click({ modifiers: ["Shift"] });
  await until("the selected paragraph", async () => await present(walk, SELECTED) === 1);
  await walk.page.keyboard.press(`${MOD}+v`);
  await expectDocument(walk, lines("# Clip", "", "Alpha paragraph.", "", "Omega paragraph.", "", "- item a", "- item b", ""),
    "the blocks to be in their new place");
  await shows(walk, "li", "item b");
});

/** The writer drags the mouse from before `first` (`skip` characters in) to after the end of `last`. */
async function select(walk: Walk, first: string, last: string, skip = 0): Promise<void> {
  const root = walk.page.locator(CONTENT);
  // The load hint of the toolbar moves the content while it unrolls: points measured before it is over
  // are not those of the drag. It starts two frames after the load, so those are drawn first.
  await drawn(walk.page);
  await hintOver(walk.page);
  // Where those characters are drawn, from the corner of the content: the drag starts and ends there.
  const ends = await root.evaluate((element, { from, to, skipped }) => {
    const origin = element.getBoundingClientRect();
    const at = (text: string, offset: number, side: "left" | "right"): { x: number; y: number } => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const index = node.data.indexOf(text);
        if (index < 0) continue;
        const character = document.createRange();
        character.setStart(node, index + offset);
        character.setEnd(node, index + offset + 1);
        const box = character.getBoundingClientRect();
        return { x: (side === "left" ? box.left + 1 : box.right - 1) - origin.left, y: box.top + box.height / 2 - origin.top };
      }
      throw new Error(`no text ${text}`);
    };
    return { start: at(from, skipped, "left"), end: at(to, to.length - 1, "right") };
  }, { from: first, to: last, skipped: skip });
  const corner = await root.boundingBox();
  assert.ok(corner, "the content has a box");
  await walk.page.mouse.move(corner.x + ends.start.x, corner.y + ends.start.y);
  await walk.page.mouse.down();
  await walk.page.mouse.move(corner.x + ends.end.x, corner.y + ends.end.y, { steps: 10 });
  await walk.page.mouse.up();
}

/** The plain text and the HTML the clipboard holds. */
const clipboard = (walk: Walk): Promise<{ text: string; html: string }> => walk.page.evaluate(async () => {
  const held = { text: "", html: "" };
  for (const item of await navigator.clipboard.read()) {
    if (item.types.includes("text/plain")) held.text = await (await item.getType("text/plain")).text();
    if (item.types.includes("text/html")) held.html = await (await item.getType("text/html")).text();
  }
  return held;
});

/**
 * Copies with the copy key until the clipboard's plain text is `expected` (the host sends the source
 * text of a render after the page is ready, so a first copy may be the browser's own), and answers
 * what the clipboard holds.
 */
async function copy(walk: Walk, expected: string): Promise<{ text: string; html: string }> {
  await walk.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: walk.origin });
  let held = { text: "", html: "" };
  await until("the raw copy", async () => {
    await walk.page.keyboard.press(`${MOD}+c`);
    held = await clipboard(walk);
    return held.text === expected;
  }).catch(() => assert.equal(held.text, expected, "the raw copy"));
  return held;
}

// @tests_req StRS-MDOKFSTUDIO-EDIT-010#S1
test("a copied selection is the Markdown under it as text, and the rendered selection as HTML", async (t) => {
  const source = lines("# Raw copy", "", "Intro with **bold** and a [link](https://example.com/page) here.", "",
    ":::{note} Heads up", "Paragraph before the table.", "", "| Name | Value |", "| ---- | ----- |",
    "| one  | first |", ":::", "", "Closing line.", "", "[ref]: https://example.com/ref", "");
  const walk = await openWalk(t, { files: { "raw-copy.md": source }, open: "raw-copy.md" });
  if (!walk) return;
  await shows(walk, "td", "first");
  await select(walk, "Paragraph before", "first");
  const held = await copy(walk, source.slice(source.indexOf("Paragraph before"), source.indexOf("first |") + "first".length));
  assert.match(held.html, /Paragraph before the table\./u);
  assert.match(held.html, /<table[\s>]/u, "the HTML is the rendered selection");
  assert.doesNotMatch(held.html, /<button[\s>]/u, "the HTML holds no Studio button");
  assert.equal(walk.documentText(), source, "copying changes nothing");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-010#S2
test("with balanced edges on, a copy cut inside a construct gets its missing delimiters", async (t) => {
  const source = lines("# Raw copy balanced", "", ":::{note} Heads up", "Paragraph with a **bold** word.", ":::", "",
    "| Name | Value |", "| ---- | ----- |", "| one  | first row |", "", "Closing line.", "");
  const walk = await openWalk(t, { files: { "balanced.md": source }, open: "balanced.md" });
  if (!walk) return;
  await walk.page.evaluate(() => { (window as unknown as { beforeReload?: boolean }).beforeReload = true; });
  walk.changeSettings({ [BALANCE_EDGES]: true });
  await walk.page.waitForFunction(() => !(window as unknown as { beforeReload?: boolean }).beforeReload, undefined,
    { timeout: TIMEOUT_MS });
  await shows(walk, "td", "first row");
  await select(walk, "bold", "first", 1);
  const held = await copy(walk, ":::{note} Heads up\n**" + source.slice(source.indexOf("old** word"),
    source.indexOf("first row |") + "first row |".length));
  assert.match(held.html, /<strong[^>]*>old<\/strong>/u, "the HTML keeps the cut word bold");
});
