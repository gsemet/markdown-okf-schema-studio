/**
 * Walks of the editing use cases on the walk bench (`bench.ts`), EDIT-011 to EDIT-019, the palette,
 * the slash menu and the clipboard: one test per use-case path, each from its starting state to its
 * final result, as the writer goes through it. EDIT-001 to EDIT-010 are in `editing.test.ts`.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";
import {
  clickEdit, done, EDITOR, END, expectDocument, gone, lines, MOD, openBlock, present,
} from "./editingSteps";

const PALETTE = "[data-sphinx-edit-palette='true']";
const MODE = "[data-edit-palette-mode-select]";
const POPOVER = "[data-edit-popover]";
const SLASH = "[data-slash-menu]";
const START = process.platform === "darwin" ? "Meta+ArrowUp" : "Control+Home";

// The documents the walks in real VS Code open too.
const GROUP = "palette-slash";
const SENTENCE = "Alpha paragraph.";
const DOCUMENT = fixtures(GROUP, "palette.md")["palette.md"]!;

/** A 1 by 1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

const action = (walk: Walk, name: string) => walk.page.locator(`${PALETTE} [data-edit-action='${name}']`);

const mode = (walk: Walk): Promise<string | null> => walk.page.locator(PALETTE).getAttribute("data-palette-mode");

const value = (walk: Walk): Promise<string> => walk.page.locator(EDITOR).inputValue();

async function expectValue(walk: Walk, expected: string, what: string): Promise<void> {
  await until(what, async () => await value(walk) === expected)
    .catch(async () => assert.equal(await value(walk), expected, what));
}

const caretInText = (walk: Walk): Promise<boolean> =>
  walk.page.evaluate((selector) => document.activeElement === document.querySelector(selector), EDITOR);

/** The writer selects the first `word` of the text box from the keyboard. */
async function select(walk: Walk, word: string): Promise<void> {
  const at = (await value(walk)).indexOf(word);
  assert.ok(at >= 0, `the text box holds no ${word}`);
  await walk.page.keyboard.press(START);
  for (let step = 0; step < at; step += 1) await walk.page.keyboard.press("ArrowRight");
  for (let step = 0; step < word.length; step += 1) await walk.page.keyboard.press("Shift+ArrowRight");
}

/** A preview of `files` in edit mode, the editor of the paragraph `text` open, the caret at its end. */
async function openEditor(
  t: TestContext, files: Record<string, string | Uint8Array> = { "palette.md": DOCUMENT }, text = SENTENCE,
): Promise<Walk | undefined> {
  const walk = await openWalk(t, { files, open: "palette.md" });
  if (!walk) return undefined;
  await clickEdit(walk);
  await openBlock(walk, "p", text);
  return walk;
}

/** The writer chooses the MyST buttons with the palette's select. */
async function chooseMyst(walk: Walk): Promise<void> {
  await walk.page.locator(MODE).selectOption("myst");
  await until("the MyST palette", async () => await mode(walk) === "myst" && await caretInText(walk));
}

const buttonNames = (walk: Walk): Promise<string[]> => walk.page.locator(`${PALETTE} [data-edit-action]`)
  .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-edit-action") ?? ""));

const optionValues = (walk: Walk): Promise<string[]> => walk.page.locator(`${POPOVER} [data-edit-option]`)
  .evaluateAll((options) => options.map((option) => option.getAttribute("data-edit-option") ?? ""));

const slashIds = (walk: Walk): Promise<string[]> => walk.page.locator(`${SLASH} [data-slash-id]`)
  .evaluateAll((options) => options.map((option) => option.getAttribute("data-slash-id") ?? ""));

// @tests_req StRS-MDOKFSTUDIO-EDIT-011#S1
test("the palette mode chosen from the keyboard is the one a new preview opens with", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  const before = await buttonNames(walk);
  assert.equal(await mode(walk), "gfm", "the palette starts with the GFM buttons");

  await walk.page.keyboard.press(`${MOD}+Shift+M`);
  await until("the focus on the mode select", () =>
    walk.page.evaluate((selector) => document.activeElement === document.querySelector(selector), MODE));
  // A native list takes the arrows of the closed select everywhere but on macOS.
  if (process.platform === "darwin") await walk.page.locator(MODE).selectOption("myst");
  else await walk.page.keyboard.press("ArrowDown");
  await until("the MyST palette", async () => await mode(walk) === "myst");
  const myst = await buttonNames(walk);
  assert.ok(myst.includes("admonition") && !before.includes("admonition"),
    `the buttons of the chosen mode: ${before.join(" ")} then ${myst.join(" ")}`);

  const reopened = await walk.reopen();
  await clickEdit(reopened);
  await openBlock(reopened, "p", SENTENCE);
  assert.equal(await mode(reopened), "myst", "the new preview's palette has the same mode");
  assert.deepEqual(await buttonNames(reopened), myst);
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-012#S1
test("the palette stays in reach over a tall editor, a press keeps the caret, and Done saves", async (t) => {
  const tall = Array.from({ length: 80 }, (_, index) => `line ${index + 1} of a tall paragraph`).join("\n");
  const source = lines("# Tall document", "", tall, "", "Last paragraph.", "");
  const walk = await openEditor(t, { "palette.md": source }, "line 1 of a tall paragraph");
  if (!walk) return;
  const palette = walk.page.getByRole("toolbar", { name: "Edition palette" });
  const box = walk.page.locator(EDITOR);
  const bounds = async (locator: typeof box): Promise<{ y: number; height: number }> => {
    const found = await locator.boundingBox();
    assert.ok(found, "shown");
    return found;
  };
  await walk.page.keyboard.press(START);
  // The writer scrolls to the top of the document: the palette then sits above the editor's frame.
  await walk.page.mouse.move(500, 400);
  await walk.page.mouse.wheel(0, -5000);
  const onTop = async (): Promise<boolean> => {
    const [bar, frame] = [await bounds(palette), await bounds(box)];
    return frame.y > 0 && bar.y + bar.height <= frame.y + 1;
  };
  await until("the palette on top of the editor", onTop);

  for (let step = 0; step < 6; step += 1) await walk.page.keyboard.press("Shift+ArrowRight");
  await walk.page.mouse.wheel(0, 700);
  await until("the top of the editor scrolled out of view", async () => (await bounds(box)).y < -200);
  const stuck = await bounds(palette);
  assert.ok(stuck.y >= 0 && stuck.y + stuck.height <= 700, `the palette is still in view: ${JSON.stringify(stuck)}`);

  await action(walk, "bold").click();
  await expectValue(walk, tall.replace("line 1", "**line 1**"), "the selected words in bold");
  assert.equal(await caretInText(walk), true, "the text box keeps the focus");
  await done(walk);
  await expectDocument(walk, source.replace("line 1 of", "**line 1** of"), "the edit to be saved");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-012#S2
test("the palette, a popover and the slash menu each fade in softly", async (t) => {
  const walk = await openWalk(t, { files: { "palette.md": DOCUMENT }, open: "palette.md" });
  if (!walk) return;
  await walk.page.emulateMedia({ reducedMotion: "no-preference" });
  await clickEdit(walk);
  // What the page animates: the opacity each fade starts from, and the one it ends at.
  await walk.page.evaluate(() => {
    const fades: Array<{ what: string; from: string; to?: string }> = [];
    Object.assign(window, { walkFades: fades });
    const named = (element: Element): string | undefined =>
      ["sphinx-preview-edit-palette", "sphinx-preview-edit-palette-menu", "sphinx-preview-slash-menu"]
        .find((name) => element.classList.contains(name));
    document.addEventListener("transitionrun", (event) => {
      const element = event.target as Element;
      const what = named(element);
      if (!what || event.propertyName !== "opacity") return;
      const running = element.getAnimations()
        .find((animation) => (animation as CSSTransition).transitionProperty === "opacity");
      const frames = (running?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
      fades.push({ what, from: String(frames[0]?.opacity) });
    }, true);
    document.addEventListener("transitionend", (event) => {
      const element = event.target as Element;
      const fade = fades.find((entry) => entry.what === named(element) && entry.to === undefined);
      if (fade && event.propertyName === "opacity") fade.to = getComputedStyle(element).opacity;
    }, true);
  });
  const faded = async (name: string): Promise<void> => {
    const read = (): Promise<{ from: string; to?: string } | undefined> => walk.page.evaluate((what) =>
      (window as unknown as { walkFades: Array<{ what: string; from: string; to?: string }> }).walkFades
        .find((fade) => fade.what === what), name);
    await until(`the fade of ${name}`, async () => (await read())?.to !== undefined);
    assert.deepEqual(await read(), { what: name, from: "0", to: "1" }, `${name} starts transparent, ends shown`);
  };

  await openBlock(walk, "p", SENTENCE);
  await faded("sphinx-preview-edit-palette");
  await action(walk, "heading").click();
  await faded("sphinx-preview-edit-palette-menu");
  await walk.page.keyboard.press("Escape");
  await gone(walk, POPOVER);
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.type("/");
  await faded("sphinx-preview-slash-menu");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-013#S1
test("Image asks a file dialog, and the picked file is referred to from the document's folder", async (t) => {
  const walk = await openEditor(t, { "palette.md": DOCUMENT, "images/photo.png": PNG });
  if (!walk) return;
  await action(walk, "image").click();
  const dialog = await walk.fileDialog();
  assert.equal(await present(walk, EDITOR), 1, "the editor stays open while the dialog is shown");
  dialog.choose("images/photo.png");
  await expectValue(walk, `${SENTENCE}![photo](images/photo.png)`, "the image reference in the text");
  await done(walk);
  await expectDocument(walk, DOCUMENT.replace(SENTENCE, `${SENTENCE}![photo](images/photo.png)`), "it to be saved");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-013#S2
test("the Colour picker wraps the selection in a colour span", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await select(walk, "Alpha");
  await action(walk, "color").click();
  const picker = walk.page.locator(POPOVER);
  assert.deepEqual(await picker.locator("[data-color-tab]").allTextContents(), ["Text", "Background"]);
  assert.equal(await picker.locator("[data-color-swatch]").count(), 16, "sixteen swatches");
  assert.equal(await picker.locator("[data-color-hex]").count(), 1, "a colour code field");
  assert.equal(await picker.locator("[data-color-remove]").textContent(), "Remove");
  await picker.locator("[data-color-swatch='#1e88e5']").click();
  await expectValue(walk, `<span style="color:#1e88e5">Alpha</span> paragraph.`, "the colour span");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-014#S1
test("Reference lists the labels of the document and writes the chosen one", async (t) => {
  const source = fixtures(GROUP, "labels.md")["labels.md"]!;
  const walk = await openEditor(t, { "palette.md": source }, "See here.");
  if (!walk) return;
  await chooseMyst(walk);
  await action(walk, "ref").click();
  await until("the labels", async () => await present(walk, `${POPOVER} [data-edit-option]`) > 0);
  assert.deepEqual(await optionValues(walk), ["alpha", "beta"], "the labels outside code fences");
  await walk.page.locator(`${POPOVER} [data-edit-option='beta']`).click();
  await expectValue(walk, "See here.{ref}`beta`", "the reference in the text");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-014#S2
test("Code block lists text and the highlighted languages, and fences the lines", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await select(walk, "Alpha");
  await action(walk, "codeFence").click();
  const [first, ...languages] = await optionValues(walk);
  assert.equal(first, "text", "text comes first");
  assert.ok(languages.includes("python") && languages.length > 10, `the languages: ${languages.join(" ")}`);
  assert.deepEqual(languages, [...new Set(languages)].sort(), "each language once, sorted");
  await walk.page.locator(`${POPOVER} [data-edit-option='python']`).click();
  await expectValue(walk, lines("```python", SENTENCE, "```"), "the fenced lines");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-015#S1
test("a slash lists the commands, a query narrows them, Enter runs one, one undo takes it back", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.type("/");
  await walk.page.locator(SLASH).waitFor({ timeout: TIMEOUT_MS });
  const listed = await slashIds(walk);
  for (const id of ["bold", "heading:2", "alert:NOTE"]) assert.ok(listed.includes(id), `${id}: ${listed.join(" ")}`);
  assert.ok(!listed.some((id) => id.startsWith("admonition")), `only the commands of the mode: ${listed.join(" ")}`);

  await walk.page.keyboard.type("h2");
  await until("Heading 2 first", async () => (await slashIds(walk))[0] === "heading:2");
  await walk.page.keyboard.press("Enter");
  await expectValue(walk, `${SENTENCE}\n## `, "the heading to be written");
  await gone(walk, SLASH);
  await walk.page.keyboard.press(`${MOD}+z`);
  await expectValue(walk, `${SENTENCE}\n/h2`, "one undo to bring the query back");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-015#S2
test("an alternative name finds a command, and a click runs it", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.press("Enter");
  await walk.page.keyboard.type("/hr");
  const lit = walk.page.locator(`${SLASH} [data-active='true']`);
  await until("the horizontal rule lit", async () => await lit.getAttribute("data-slash-id") === "rule");
  await lit.click();
  await gone(walk, SLASH);
  await until("the rule in the text", async () => /^---$/mu.test(await value(walk)));
  assert.ok(!(await value(walk)).includes("/hr"), "the query is replaced");
  await done(walk);
  await until("the rule to be saved", () => /^---$/mu.test(walk.documentText()));
});

/** The writer's clipboard, holding the given types: what another program put there. */
async function copy(walk: Walk, types: Record<string, string>): Promise<void> {
  await walk.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: walk.origin });
  await walk.page.evaluate(async (offered) => {
    const items: Record<string, Blob> = {};
    for (const [type, content] of Object.entries(offered)) {
      items[type] = type === "image/png"
        ? new Blob([Uint8Array.from(atob(content), (character) => character.charCodeAt(0))], { type })
        : new Blob([content], { type });
    }
    await navigator.clipboard.write([new ClipboardItem(items)]);
  }, types);
}

// @tests_req StRS-MDOKFSTUDIO-EDIT-016#S1
test("a pasted screenshot is saved beside the document and referred to in its own paragraph", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await copy(walk, { "image/png": PNG.toString("base64") });
  // The browser may encode the image again as it takes it: these are the bytes the clipboard holds.
  const held = Buffer.from(await walk.page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return Array.from(new Uint8Array(await (await item.getType("image/png")).arrayBuffer()));
  }));
  await walk.page.keyboard.press(`${MOD}+v`);
  await expectValue(walk, `${SENTENCE}\n\n![image.png](image.png)`, "the reference as a paragraph of its own");
  assert.ok(held.equals(Buffer.from(await walk.bytesOf("image.png"))), "image.png holds the clipboard's image");
  await done(walk);
  await expectDocument(walk, DOCUMENT.replace(SENTENCE, `${SENTENCE}\n\n![image.png](image.png)`), "it to be saved");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-016#S2
test("rich text pasted over a selection arrives as Markdown", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await select(walk, SENTENCE);
  await copy(walk, {
    "text/html": "<h2>Title</h2><p><strong>bold</strong> and <a href=\"https://example.com/\">a link</a></p>"
      + "<ul><li>one</li><li>two</li></ul>",
    "text/plain": "Title bold and a link one two",
  });
  await walk.page.keyboard.press(`${MOD}+v`);
  await expectValue(walk, lines("## Title", "", "**bold** and [a link](https://example.com/)", "", "- one", "- two"),
    "the Markdown of each element in place of the selection");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-017#S1
test("Bold wraps the selected word, and one undo takes it back", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await select(walk, "Alpha");
  await action(walk, "bold").click();
  await expectValue(walk, "**Alpha** paragraph.", "the word between two asterisks");
  await walk.page.keyboard.press(`${MOD}+z`);
  await expectValue(walk, SENTENCE, "one undo to give the text back");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-018#S1
test("Alert quotes the lines under a note head with the five types listed, one undo takes it back", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  assert.equal(await mode(walk), "gfm");
  await action(walk, "alert").click();
  await expectValue(walk, lines("> [!NOTE]", `> ${SENTENCE}`), "the alert");
  await walk.page.locator(POPOVER).waitFor({ timeout: TIMEOUT_MS });
  assert.deepEqual(await optionValues(walk), ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
  await walk.page.keyboard.press(`${MOD}+z`);
  await expectValue(walk, SENTENCE, "one undo to give the text back");
});

// @tests_req StRS-MDOKFSTUDIO-EDIT-019#S1
test("Admonition wraps the lines in a colon fence of the chosen type, one undo takes it back", async (t) => {
  const walk = await openEditor(t);
  if (!walk) return;
  await chooseMyst(walk);
  await select(walk, "Alpha");
  await action(walk, "admonition").click();
  await walk.page.locator(`${POPOVER} [data-edit-option='warning']`).click();
  await expectValue(walk, lines(":::{warning}", SENTENCE, ":::"), "the colon fence");
  await walk.page.keyboard.press(`${MOD}+z`);
  await expectValue(walk, SENTENCE, "one undo to give the text back");
});
