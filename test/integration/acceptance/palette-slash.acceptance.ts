/**
 * Acceptance of the editing use cases of the palette, the slash menu and the clipboard in a trusted
 * window: the writer's real clicks and keys in the preview, VS Code's own file dialog and the real
 * clipboard. `scenarioPalette` (EDIT-012 S1), `scenarioSlashMenu` (EDIT-015 S1) and
 * `realWindowGaps.ts` (EDIT-016 S1) accept the other paths of these use cases.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import { ACCEPTANCE_REPORT_ROOT } from "../../reportPaths";
import type { WindowKind } from "../../shared/acceptanceCampaign";
import { previewGroupUnlocksSettledForTests } from "../extensionApi";
import { waitForPageSettled, waitForTextInput } from "../realInput/flushBeforeNavigate";
import {
  findCurrentFrame,
  MOD,
  openSidePreview,
  setEditMode,
  typeText,
  waitFor,
  waitForEditor,
  withCurrentFrame,
} from "../realInput/harness";
import { step } from "../stepWatchdog";
import { prepareWorkbench, previewState, waitForShownPreview, withFixturePreview } from "./support";

export const windowKind: WindowKind = "trusted";

const GROUP = "palette-slash";
const PALETTE = "[data-sphinx-edit-palette='true']";
const MODE = "[data-edit-palette-mode-select]";
const POPOVER = "[data-edit-popover]";
const SLASH = "[data-slash-menu]";
const EDITOR = "[data-sphinx-preview-block-editor] textarea";
const START = process.platform === "darwin" ? "Meta+ArrowUp" : "Control+Home";
const SENTENCE = "Alpha paragraph.";

/** A 1 by 1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

const lines = (...parts: string[]): string => parts.join("\n");

/** What `read` finds in the preview's frame, or `undefined` when no frame shows the current render. */
async function inFrame<T>(page: Page, read: (frame: NonNullable<Awaited<ReturnType<typeof findCurrentFrame>>>) => Promise<T>):
Promise<T | undefined> {
  const frame = await findCurrentFrame(page);
  return frame === undefined ? undefined : read(frame);
}

const value = (page: Page): Promise<string | undefined> => inFrame(page, (frame) => frame.locator(EDITOR).inputValue());

async function expectValue(page: Page, expected: string, what: string): Promise<void> {
  try {
    await waitFor(what, async () => await value(page) === expected);
  } catch (error) {
    throw new Error(`${String(error)} Text box: ${JSON.stringify(await value(page))}`);
  }
}

const count = (page: Page, selector: string): Promise<number | undefined> =>
  inFrame(page, (frame) => frame.locator(selector).count());

const attributes = async (page: Page, selector: string, name: string): Promise<string[]> =>
  await inFrame(page, (frame) => frame.locator(selector)
    .evaluateAll((elements, attribute) => elements.map((element) => element.getAttribute(attribute) ?? ""), name)) ?? [];

const mode = (page: Page): Promise<string | undefined> =>
  inFrame(page, async (frame) => await frame.locator(PALETTE).getAttribute("data-palette-mode") ?? "");

const buttonNames = (page: Page): Promise<string[]> => attributes(page, `${PALETTE} [data-edit-action]`, "data-edit-action");
const optionValues = (page: Page): Promise<string[]> => attributes(page, `${POPOVER} [data-edit-option]`, "data-edit-option");

const click = (page: Page, selector: string): Promise<void> =>
  withCurrentFrame(page, (frame) => frame.locator(selector).click());

const action = (page: Page, name: string): Promise<void> => click(page, `${PALETTE} [data-edit-action='${name}']`);

/** The writer clicks the paragraph `text`: its editor opens with the caret at the end. */
async function openParagraph(page: Page, text: string): Promise<void> {
  await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: text }).click());
  await waitForEditor(page, EDITOR);
  await waitForTextInput(page, EDITOR, "the opened editor");
}

/** Edit mode on, then the editor of the paragraph `text`, with the buttons of `wanted`. */
async function openEditor(
  page: Page, document: vscode.TextDocument, text: string, wanted: "gfm" | "myst",
): Promise<void> {
  await setEditMode(page, true);
  // Nothing may replace the page under the editor, so the caret stays in its box.
  await waitForPageSettled(page, "before the editor opens", document);
  await openParagraph(page, text);
  if (await mode(page) !== wanted) {
    await withCurrentFrame(page, async (frame) => { await frame.locator(MODE).selectOption(wanted); });
    await waitFor(`the ${wanted} palette`, async () => await mode(page) === wanted);
  }
  await waitForTextInput(page, EDITOR, `the editor with the ${wanted} palette`);
}

/** The writer selects the first `word` of the text box from the keyboard. */
async function select(page: Page, word: string): Promise<void> {
  const at = (await value(page) ?? "").indexOf(word);
  assert.ok(at >= 0, `the text box holds no ${word}`);
  await page.keyboard.press(START);
  for (let index = 0; index < at; index += 1) await page.keyboard.press("ArrowRight");
  for (let index = 0; index < word.length; index += 1) await page.keyboard.press("Shift+ArrowRight");
}

/** Done, then the document holds `expected`. */
async function doneWrites(page: Page, document: vscode.TextDocument, expected: string): Promise<void> {
  await click(page, "button[aria-label='Done editing']");
  await waitFor("the edit to be written to the document",
    () => document.getText().replace(/\r\n/gu, "\n") === expected);
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-011#S1
async function switchesThePaletteMode(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    await openEditor(page, document, SENTENCE, "myst");
    const before = await buttonNames(page);
    await page.keyboard.press(`${MOD}+Shift+M`);
    await waitFor("the focus on the mode select", async () => await inFrame(page, (frame) =>
      frame.evaluate((selector) => window.document.activeElement === window.document.querySelector(selector), MODE)) === true);
    // A native list takes the arrows of the closed select everywhere but on macOS.
    if (process.platform === "darwin") {
      await withCurrentFrame(page, async (frame) => { await frame.locator(MODE).selectOption("gfm"); });
    } else {
      await page.keyboard.press("ArrowUp");
    }
    await waitFor("the GFM palette", async () => await mode(page) === "gfm");
    const gfm = await buttonNames(page);
    assert.ok(before.includes("admonition") && gfm.includes("alert") && !gfm.includes("admonition"),
      `the buttons of the chosen mode: ${before.join(" ")} then ${gfm.join(" ")}`);

    // The writer closes the preview tab and opens a new one.
    const tabs = vscode.window.tabGroups.all.flatMap((group) => group.tabs)
      .filter((tab) => tab.input instanceof vscode.TabInputWebview);
    assert.equal(tabs.length, 1, "one preview tab");
    await vscode.window.tabGroups.close(tabs);
    await waitFor("the preview to be closed", () => previewState() === undefined);
    await previewGroupUnlocksSettledForTests();
    await openSidePreview(document);
    await waitForShownPreview(document);
    await setEditMode(page, true);
    await waitForPageSettled(page, "the new preview", document);
    await openParagraph(page, SENTENCE);
    assert.equal(await mode(page), "gfm", "the new preview's palette has the same mode");
    assert.deepEqual(await buttonNames(page), gfm);
  });
}

/** Records, in the page, the opacity each fade of the palette, a popover and the slash menu starts from and ends at. */
async function recordFades(page: Page): Promise<void> {
  await withCurrentFrame(page, (frame) => frame.evaluate(() => {
    const fades: Array<{ what: string; from: string; to?: string }> = [];
    Object.assign(window, { acceptedFades: fades });
    const named = (element: Element): string | undefined =>
      ["sphinx-preview-edit-palette", "sphinx-preview-edit-palette-menu", "sphinx-preview-slash-menu"]
        .find((name) => element.classList.contains(name));
    window.document.addEventListener("transitionrun", (event) => {
      const element = event.target as Element;
      const what = named(element);
      if (!what || event.propertyName !== "opacity") return;
      const running = element.getAnimations()
        .find((animation) => (animation as CSSTransition).transitionProperty === "opacity");
      const frames = (running?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
      fades.push({ what, from: String(frames[0]?.opacity) });
    }, true);
    window.document.addEventListener("transitionend", (event) => {
      const element = event.target as Element;
      const fade = fades.find((entry) => entry.what === named(element) && entry.to === undefined);
      if (fade && event.propertyName === "opacity") fade.to = getComputedStyle(element).opacity;
    }, true);
  }));
}

async function faded(page: Page, name: string): Promise<void> {
  const read = () => inFrame(page, (frame) => frame.evaluate((what) =>
    (window as unknown as { acceptedFades: Array<{ what: string; from: string; to?: string }> }).acceptedFades
      .find((fade) => fade.what === what), name));
  await waitFor(`the fade of ${name}`, async () => (await read())?.to !== undefined);
  assert.deepEqual(await read(), { what: name, from: "0", to: "1" }, `${name} starts transparent, ends shown`);
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-012#S2
async function fadesInSoftly(page: Page): Promise<void> {
  // The system preference of this path, whatever the machine's own.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  try {
    await withFixturePreview(GROUP, ["palette.md"], async () => {
      await setEditMode(page, true);
      await recordFades(page);
      await openParagraph(page, SENTENCE);
      await faded(page, "sphinx-preview-edit-palette");
      await action(page, "heading");
      await faded(page, "sphinx-preview-edit-palette-menu");
      await page.keyboard.press("Escape");
      await waitFor("the popover to close", async () => await count(page, POPOVER) === 0);
      await waitForTextInput(page, EDITOR, "the editor after the popover");
      await page.keyboard.press("Enter");
      await typeText(page, "/");
      await faded(page, "sphinx-preview-slash-menu");
    });
  } finally {
    await page.emulateMedia({ reducedMotion: null });
  }
}

/** The dialog open over the editor. Its path field and the window's chrome, which name folders of the machine, are masked. */
async function captureFileDialog(page: Page): Promise<void> {
  const folder = path.join(ACCEPTANCE_REPORT_ROOT, GROUP);
  fs.mkdirSync(folder, { recursive: true });
  await page.screenshot({
    path: path.join(folder, "image-file-dialog.png"),
    mask: [".quick-input-widget .quick-input-box", ".quick-input-widget .quick-input-message",
      ".part.titlebar", ".part.statusbar", ".notifications-toasts"].map((selector) => page.locator(selector)),
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-013#S1
async function insertsAnImage(page: Page): Promise<void> {
  const files = vscode.workspace.getConfiguration("files");
  const before = files.inspect<boolean>("simpleDialog.enable")?.globalValue;
  // VS Code's own file dialog, inside the window, where the test can reach its entries.
  await files.update("simpleDialog.enable", true, vscode.ConfigurationTarget.Global);
  try {
    await withFixturePreview(GROUP, ["palette.md"], async (document) => {
      const photo = path.join(path.dirname(document.uri.fsPath), "images", "photo.png");
      fs.mkdirSync(path.dirname(photo), { recursive: true });
      fs.writeFileSync(photo, PNG);
      const source = document.getText().replace(/\r\n/gu, "\n");
      await openEditor(page, document, SENTENCE, "myst");
      await action(page, "image");
      const input = page.locator(".quick-input-widget .quick-input-box input");
      await input.waitFor({ state: "visible", timeout: 20_000 });
      assert.equal(await count(page, EDITOR), 1, "the editor stays open while the dialog is shown");
      const entry = (name: string) => page.locator(".quick-input-widget .monaco-list-row")
        .filter({ has: page.getByText(name, { exact: true }) });
      await entry("images").waitFor({ state: "visible", timeout: 20_000 });
      await captureFileDialog(page);
      // The writer opens the subfolder, then picks the file in it.
      await entry("images").click();
      await entry("photo.png").click();
      await input.waitFor({ state: "hidden", timeout: 20_000 });
      await expectValue(page, `${SENTENCE}![photo](images/photo.png)`, "the image reference in the text");
      await doneWrites(page, document, source.replace(SENTENCE, `${SENTENCE}![photo](images/photo.png)`));
    });
  } finally {
    await files.update("simpleDialog.enable", before, vscode.ConfigurationTarget.Global);
  }
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-013#S2
async function coloursASelection(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    const source = document.getText().replace(/\r\n/gu, "\n");
    await openEditor(page, document, SENTENCE, "myst");
    await select(page, "Alpha");
    await action(page, "color");
    await waitFor("the colour picker", async () => await count(page, `${POPOVER} [data-color-swatch]`) === 16);
    assert.deepEqual(await inFrame(page, (frame) => frame.locator(`${POPOVER} [data-color-tab]`).allTextContents()),
      ["Text", "Background"]);
    assert.equal(await count(page, `${POPOVER} [data-color-hex]`), 1, "a colour code field");
    assert.equal(await count(page, `${POPOVER} [data-color-remove]`), 1, "a Remove button");
    await click(page, `${POPOVER} [data-color-swatch='#1e88e5']`);
    const coloured = `<span style="color:#1e88e5">Alpha</span> paragraph.`;
    await expectValue(page, coloured, "the colour span");
    await doneWrites(page, document, source.replace(SENTENCE, coloured));
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-014#S1
async function refersToALabel(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["labels.md"], async (document) => {
    const source = document.getText().replace(/\r\n/gu, "\n");
    await openEditor(page, document, "See here.", "myst");
    await action(page, "ref");
    await waitFor("the labels", async () => (await optionValues(page)).length > 0);
    assert.deepEqual(await optionValues(page), ["alpha", "beta"], "the labels outside code fences");
    await click(page, `${POPOVER} [data-edit-option='beta']`);
    await expectValue(page, "See here.{ref}`beta`", "the reference in the text");
    await doneWrites(page, document, source.replace("See here.", "See here.{ref}`beta`"));
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-014#S2
async function fencesCodeInALanguage(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    const source = document.getText().replace(/\r\n/gu, "\n");
    await openEditor(page, document, SENTENCE, "myst");
    await select(page, "Alpha");
    await action(page, "codeFence");
    await waitFor("the languages", async () => (await optionValues(page)).length > 0);
    const [first, ...languages] = await optionValues(page);
    assert.equal(first, "text", "text comes first");
    assert.ok(languages.includes("python") && languages.length > 10, `the languages: ${languages.join(" ")}`);
    assert.deepEqual(languages, [...new Set(languages)].sort(), "each language once, sorted");
    await click(page, `${POPOVER} [data-edit-option='python']`);
    const fenced = lines("```python", SENTENCE, "```");
    await expectValue(page, fenced, "the fenced lines");
    await doneWrites(page, document, source.replace(SENTENCE, fenced));
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-015#S2
async function findsACommandByAnotherName(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    await openEditor(page, document, SENTENCE, "myst");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await typeText(page, "/hr");
    const lit = `${SLASH} [data-active='true']`;
    await waitFor("the horizontal rule lit",
      async () => (await attributes(page, lit, "data-slash-id")).join() === "rule");
    await click(page, lit);
    await waitFor("the menu to close", async () => await count(page, SLASH) === 0);
    await waitFor("the rule in place of the query", async () => {
      const text = await value(page) ?? "";
      return /^---$/mu.test(text) && !text.includes("/hr");
    });
    await click(page, "button[aria-label='Done editing']");
    await waitFor("the rule to be written to the document", () => /^---\r?$/mu.test(document.getText()));
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-016#S2
async function pastesRichText(page: Page): Promise<void> {
  const previous = await vscode.env.clipboard.readText();
  try {
    await withFixturePreview(GROUP, ["palette.md"], async (document) => {
      const source = document.getText().replace(/\r\n/gu, "\n");
      await openEditor(page, document, SENTENCE, "myst");
      await select(page, SENTENCE);
      // What another program put on the clipboard. The workbench page asks no one for this right.
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.evaluate(async () => {
        const html = "<h2>Title</h2><p><strong>bold</strong> and <a href=\"https://example.com/\">a link</a></p>"
          + "<ul><li>one</li><li>two</li></ul>";
        await navigator.clipboard.write([new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob(["Title bold and a link one two"], { type: "text/plain" }),
        })]);
      });
      await page.keyboard.press(`${MOD}+v`);
      const markdown = lines("## Title", "", "**bold** and [a link](https://example.com/)", "", "- one", "- two");
      await expectValue(page, markdown, "the Markdown of each element in place of the selection");
      await doneWrites(page, document, source.replace(SENTENCE, markdown));
    });
  } finally {
    await vscode.env.clipboard.writeText(previous);
  }
}

/** The writer presses Undo in the text box: one press gives the text back. */
async function oneUndoGivesBack(page: Page, text: string): Promise<void> {
  await page.keyboard.press(`${MOD}+z`);
  await expectValue(page, text, "one undo to give the text back");
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-017#S1
async function boldsAWordAndTakesItBack(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    await openEditor(page, document, SENTENCE, "myst");
    await select(page, "Alpha");
    await action(page, "bold");
    await expectValue(page, "**Alpha** paragraph.", "the word between two asterisks");
    await oneUndoGivesBack(page, SENTENCE);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-018#S1
async function insertsAnAlert(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    await openEditor(page, document, SENTENCE, "gfm");
    await action(page, "alert");
    await expectValue(page, lines("> [!NOTE]", `> ${SENTENCE}`), "the alert");
    await waitFor("the five types", async () => (await optionValues(page)).length > 0);
    assert.deepEqual(await optionValues(page), ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
    await oneUndoGivesBack(page, SENTENCE);
  });
}

// @accepts_req StRS-MDOKFSTUDIO-EDIT-019#S1
async function wrapsLinesInAnAdmonition(page: Page): Promise<void> {
  await withFixturePreview(GROUP, ["palette.md"], async (document) => {
    await openEditor(page, document, SENTENCE, "myst");
    await select(page, "Alpha");
    await action(page, "admonition");
    await click(page, `${POPOVER} [data-edit-option='warning']`);
    await expectValue(page, lines(":::{warning}", SENTENCE, ":::"), "the colon fence");
    await oneUndoGivesBack(page, SENTENCE);
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true, "this acceptance file runs in a trusted window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("editing-011-s1-switch-the-palette-mode", () => switchesThePaletteMode(page));
    await step("editing-012-s2-soft-fade", () => fadesInSoftly(page));
    await step("editing-013-s1-insert-an-image", () => insertsAnImage(page));
    await step("editing-013-s2-colour-a-selection", () => coloursASelection(page));
    await step("editing-014-s1-refer-to-a-label", () => refersToALabel(page));
    await step("editing-014-s2-fence-code-in-a-language", () => fencesCodeInALanguage(page));
    await step("editing-015-s2-find-a-command-by-another-name", () => findsACommandByAnotherName(page));
    await step("editing-016-s2-paste-rich-text", () => pastesRichText(page));
    await step("editing-017-s1-bold-and-undo", () => boldsAWordAndTakesItBack(page));
    await step("editing-018-s1-insert-an-alert", () => insertsAnAlert(page));
    await step("editing-019-s1-wrap-in-an-admonition", () => wrapsLinesInAnAdmonition(page));
  } finally {
    await browser.close();
  }
}
