/**
 * The block editor in Chromium on the real preview: its frame (border, font of the text box, a text box
 * that grows with its text without a scrollbar of its own) and the browser undo of its key edits.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Browser, Page } from "playwright-core";

import type { FrontmatterResult } from "../../src/core/frontmatter/okfFrontmatter";

import { buildPage, drawn, hintOver, launch, openPage, TIMEOUT_MS } from "./chromiumPage";

const BODY = "# Title\n\nThe paragraph that is edited in this test.\n\nAnother paragraph.\n";

/** Turns edit mode on, clicks the paragraph and answers the source the page asks for. */
async function openParagraphEditor(page: Page, source = "The paragraph that is edited in this test.\n"): Promise<void> {
  await page.click("[data-sphinx-preview-edit-toggle]");
  await hintOver(page);
  await page.click("#sphinx-myst-preview-content p");
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS });
  const open = await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
    .find((message) => message.type === "previewEditOpen")!);
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewEditSource",
    documentId: open.documentId,
    revision: open.revision,
    requestId: open.requestId,
    editId: open.editId,
    originalText: source,
  });
  await page.waitForSelector(".sphinx-preview-block-editor textarea", { timeout: TIMEOUT_MS });
  await drawn(page);
}

const measure = (page: Page) => page.evaluate(() => {
  const frame = document.querySelector<HTMLElement>(".sphinx-preview-block-editor")!;
  const textarea = frame.querySelector("textarea")!;
  const frameStyle = getComputedStyle(frame);
  const textStyle = getComputedStyle(textarea);
  const frameBox = frame.getBoundingClientRect();
  const column = document.getElementById("sphinx-myst-preview-content")!.getBoundingClientRect();
  return {
    borders: [frameStyle.borderTopWidth, frameStyle.borderRightWidth, frameStyle.borderBottomWidth, frameStyle.borderLeftWidth],
    borderStyle: frameStyle.borderTopStyle,
    fontFamily: textStyle.fontFamily,
    fontSize: textStyle.fontSize,
    tabSize: textStyle.tabSize,
    inside: frameBox.left >= column.left - 0.5 && frameBox.right <= column.right + 0.5,
    height: textarea.clientHeight,
    scrollHeight: textarea.scrollHeight,
    lineHeight: Number.parseFloat(textStyle.lineHeight),
  };
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S11
// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S12
test("the editor frame is a one pixel frame with monospace text, and its text box grows with the text", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 900, height: 600 });
  // The editor font size VS Code gives the webview, on its root element.
  await page.evaluate(() => { document.documentElement.style.setProperty("--vscode-editor-font-size", "14px"); });
  await openParagraphEditor(page);

  for (const width of [900, 460]) {
    await page.setViewportSize({ width, height: 600 });
    await drawn(page);
    const frame = await measure(page);
    assert.deepEqual(frame.borders, ["1px", "1px", "1px", "1px"], `the border at ${width} px`);
    assert.equal(frame.borderStyle, "solid");
    assert.match(frame.fontFamily, /monospace/u, `a monospace font at ${width} px`);
    assert.equal(frame.fontSize, "13px", `one pixel smaller than the editor font size at ${width} px`);
    assert.equal(frame.tabSize, "4");
    assert.equal(frame.inside, true, `the frame stays inside the column at ${width} px`);
  }

  const oneLine = await measure(page);
  await page.click(".sphinx-preview-block-editor textarea");
  await page.keyboard.press("Control+End");
  for (let line = 0; line < 30; line += 1) await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("last line");
  await drawn(page);
  const grown = await measure(page);
  assert.ok(grown.height >= oneLine.height + 29 * grown.lineHeight, `the box grew: ${oneLine.height} -> ${grown.height}`);
  assert.ok(grown.scrollHeight <= grown.height + 1, "no scrollbar inside the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-008#S10
test("the paragraph gives way to its editor, where pressing Done or Cancel keeps the focus in the text box", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  const paragraph = () => page.evaluate(() => {
    const block = document.querySelector<HTMLElement>("#sphinx-myst-preview-content p")!;
    return {
      editing: block.getAttribute("data-sphinx-preview-editing"),
      display: getComputedStyle(block).display,
      editorNext: block.nextElementSibling?.querySelector("textarea") !== null,
    };
  });
  await openParagraphEditor(page);
  assert.deepEqual(await paragraph(), { editing: "true", display: "none", editorNext: true });

  const done = page.getByRole("button", { name: "Done editing" });
  const cancel = page.getByRole("button", { name: "Cancel editing and restore the original text" });
  const background = (element: Element) => getComputedStyle(element).backgroundColor;
  assert.notEqual(await done.evaluate(background), await cancel.evaluate(background), "Done is the primary button");

  await page.click(".sphinx-preview-block-editor textarea");
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" More.");
  for (const button of [done, cancel]) {
    await button.hover();
    await page.mouse.down();
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), "TEXTAREA", "the text box keeps the focus");
    assert.equal(await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .filter((message) => message.type === "previewEditSave" && message.final === true).length), 0, "no blur save");
    // Released away from the button: no click.
    await page.mouse.move(1, 1);
    await page.mouse.up();
  }

  await cancel.click();
  await page.waitForSelector(".sphinx-preview-block-editor", { state: "detached", timeout: TIMEOUT_MS });
  const closed = await paragraph();
  assert.equal(closed.editing, null);
  assert.equal(closed.display, "block");
});

const PROPERTIES: FrontmatterResult = {
  present: true,
  fields: [{
    name: "status", value: "draft", valueKind: "scalar", nullable: false, fieldType: "text",
    doc: null, enums: null, issues: [], known: true,
  }],
  orderMode: "yaml",
  schemaFound: false,
  missingRequiredFields: [],
  info: [],
  summary: { errors: 0, warnings: 0, infos: 0 },
};

const GUARDED = "---\nstatus: draft\n---\n\n(intro)=\n## Intro\n\n- ( ) first\n- (x) second\n\n"
  + "<!-- THREAD\nAda (2026-10-16 10:47):\n  Why?\n-->\n";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
test("with a property field editor open, a rename, a thread reply or Delete and a radio option are refused with their reason", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(GUARDED, PROPERTIES);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  const posted = () => page.evaluate(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .map((message) => message.type));
  await page.click("[data-sphinx-preview-edit-toggle]");
  await page.click('[data-okf-properties] tr td:last-child');
  await page.waitForSelector("[data-okf-properties] :is(input, textarea)", { timeout: TIMEOUT_MS });
  // A changed value: the blur of the next click posts its save, and the editor stays open until the answer.
  await page.fill("[data-okf-properties] :is(input, textarea)", "final");
  const before = (await posted()).length;

  await page.click(".okf-anchor");
  const rename = page.locator("[data-okf-label-rename] input");
  assert.equal(await rename.isDisabled(), true, "the rename field opens disabled");
  assert.match(await page.locator("[data-okf-label-rename]").innerText(), /Save or cancel the open edit before renaming a label\./u);

  await page.click(".okf-comment-inline > summary, .okf-chip");
  await page.fill("[data-okf-thread-actions] textarea", "Because.");
  for (const action of ["[data-okf-thread-reply]", "[data-okf-thread-delete]"]) {
    await page.click(action);
    assert.equal(await page.locator(".okf-thread-status").innerText(), "Save or cancel the open edit before changing a thread.", action);
  }
  assert.equal(await page.inputValue("[data-okf-thread-actions] textarea"), "Because.", "the typed reply is kept");

  await page.click('[role="radio"]');
  assert.match(await page.locator(".sphinx-preview-frontmatter-editor").innerText(), /Save or cancel this edit before choosing an option\./u);
  assert.deepEqual((await posted()).slice(before).filter((type) =>
    ["previewLabelRename", "previewThreadReply", "previewThreadDelete", "previewCheckboxToggle"].includes(type)), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S3
test("an undo in the text box takes back each key edit of the editor and leaves it open", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await openParagraphEditor(page, "- a\n");
  const textarea = page.locator(".sphinx-preview-block-editor textarea");
  const select = (start: number, end: number) => textarea.evaluate(
    (element, range) => (element as HTMLTextAreaElement).setSelectionRange(range[0]!, range[1]!), [start, end]);
  // [name, selection, key, value after the key]. The undo command is the one VS Code's key binding runs.
  const edits: Array<[string, [number, number], string, string]> = [
    ["a list item continued with Enter", [3, 3], "Enter", "- a\n- "],
    ["an indentation by Tab", [3, 3], "Tab", "  - a"],
    ["a marker wrap", [2, 3], "*", "- *a*"],
    ["a palette shortcut", [2, 3], "Control+b", "- **a**"],
  ];
  for (const [name, [start, end], key, edited] of edits) {
    await select(start, end);
    await textarea.press(key);
    assert.equal(await textarea.inputValue(), edited, name);
    await page.evaluate(() => document.execCommand("undo"));
    assert.equal(await textarea.inputValue(), "- a", `the undo of ${name}`);
  }
  assert.equal(await page.locator(".sphinx-preview-block-editor textarea").count(), 1, "the editor stays open");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S1
test("a URL pasted over a selection becomes a link in one step that an undo takes back, and it autosaves", { timeout: 180_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, await buildPage(BODY));
  await openParagraphEditor(page, "see the docs\n");
  const textarea = page.locator(".sphinx-preview-block-editor textarea");
  const prevented = await textarea.evaluate((element) => {
    const box = element as HTMLTextAreaElement;
    box.setSelectionRange(0, box.value.length);
    const data = new DataTransfer();
    data.setData("text/plain", "https://example.com/docs");
    const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    box.dispatchEvent(event);
    return event.defaultPrevented;
  });
  const linked = "[see the docs](https://example.com/docs)";
  assert.equal(prevented, true, "the default paste is prevented");
  assert.equal(await textarea.inputValue(), linked);
  assert.deepEqual(await textarea.evaluate((element) => {
    const box = element as HTMLTextAreaElement;
    return [box.selectionStart, box.selectionEnd];
  }), [linked.length, linked.length], "the caret is after the link");
  await page.waitForFunction((text) => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((message) => message.type.startsWith("previewEdit") && JSON.stringify(message).includes(text)), "[see the docs]",
    { timeout: TIMEOUT_MS });
  await page.evaluate(() => document.execCommand("undo"));
  assert.equal(await textarea.inputValue(), "see the docs", "one undo restores the text");
});

const WRAPPED = "# Title\n\nA paragraph whose source is wrapped over\nthree short lines so that the rendered text\nis joined again in reading mode.\n\nAnother paragraph.\n";

/** The computed style and box of the wrapped paragraph, and the elements of the content outside the insert points. */
const reading = (page: Page) => page.evaluate(() => {
  const content = document.getElementById("sphinx-myst-preview-content")!;
  const paragraph = content.querySelector<HTMLElement>("p")!;
  const style = getComputedStyle(paragraph);
  const box = paragraph.getBoundingClientRect();
  return {
    // Custom properties only carry the height of the toolbar to the sticky headers: they style nothing here.
    style: Object.fromEntries(Array.from(style).filter((name) => !name.startsWith("--"))
      .map((name) => [name, style.getPropertyValue(name)])),
    box: [box.left, box.top, box.width, box.height],
    elements: Array.from(content.querySelectorAll("*")).filter((element) => !element.closest(".sphinx-preview-insert-point"))
      .map((element) => element.tagName),
    inserts: content.querySelectorAll(".sphinx-preview-insert-point").length,
  };
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-002#S7
test("edit mode keeps the wrapping of a paragraph and adds only the cursor, the hover outline and the insert points", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(WRAPPED);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await page.setViewportSize({ width: 900, height: 600 });
  await page.mouse.move(0, 599);
  await drawn(page);
  const before = await reading(page);
  await page.click("[data-sphinx-preview-edit-toggle]");
  await page.mouse.move(0, 599);
  await drawn(page);
  const changed = (to: typeof before) => Object.keys(to.style).filter((name) => before.style[name] !== to.style[name]).sort();
  const on = await reading(page);
  assert.deepEqual(changed(on), ["cursor"]);
  assert.deepEqual(on.box, before.box, "the paragraph keeps its wrapping and hides the source line breaks");
  assert.deepEqual(on.elements, before.elements, "nothing but insert points is added");
  assert.deepEqual([before.inserts, on.inserts > 0], [0, true]);
  await page.hover("#sphinx-myst-preview-content p");
  await drawn(page);
  const hovered = await reading(page);
  assert.deepEqual(changed(hovered), ["cursor", "outline-color", "outline-offset", "outline-style", "outline-width"]);
  assert.deepEqual(hovered.box, before.box, "the outline moves nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-003#S1
test("the default keys change nothing by themselves; the VS Code command undoes one change, which autosaves", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await openParagraphEditor(page, "a\n");
  const textarea = page.locator(".sphinx-preview-block-editor textarea");
  const saved = () => page.evaluate(() => (window as unknown as { __posted: Array<{ type: string; editedText?: string }> }).__posted
    .filter((message) => message.type === "previewEditSave").at(-1)?.editedText);
  const command = async (name: string): Promise<void> => {
    const open = await page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .find((message) => message.type === "previewEditOpen")!);
    await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
      type: "previewEditCommand", documentId: open.documentId, revision: open.revision, requestId: open.requestId, command: name,
    });
  };
  await textarea.evaluate((element) => (element as HTMLTextAreaElement).setSelectionRange(0, 1));
  await textarea.press("*");
  await textarea.press("Control+b");
  const changed = await textarea.inputValue();
  const autosaved = (text: string) => page.waitForFunction((wanted) =>
    (window as unknown as { __posted: Array<{ type: string; editedText?: string }> }).__posted
      .filter((message) => message.type === "previewEditSave").at(-1)?.editedText === wanted, text, { timeout: TIMEOUT_MS });
  await autosaved(changed + "\n");
  for (const key of ["Control+z", "Control+a", "Control+Shift+k"]) await textarea.press(key);
  assert.equal(await textarea.inputValue(), changed, "no key of the page runs the command");
  assert.deepEqual(await textarea.evaluate((element) => [(element as HTMLTextAreaElement).selectionStart,
    (element as HTMLTextAreaElement).selectionEnd]), [3, 4], "nor selects all");
  await command("undo");
  assert.equal(await textarea.inputValue(), "*a*", "only the last change is undone");
  await autosaved("*a*\n");
  assert.equal(await saved(), "*a*\n", "the autosave follows the undone text");
  await command("selectAll");
  assert.deepEqual(await textarea.evaluate((element) => [(element as HTMLTextAreaElement).selectionStart,
    (element as HTMLTextAreaElement).selectionEnd, String(window.getSelection())]), [0, 3, "*a*"]);
  assert.equal(await page.locator(".sphinx-preview-block-editor textarea").count(), 1, "the editor stays open");
});

const ENDING_BLOCKS = [
  "# Title", "",
  "```python", "value = 1", "```", "",
  "![diagram](diagram.svg)", "",
  ":::{figure} diagram.svg", "The caption.", ":::", "",
].join("\n");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>';

// @tests_req SwRS-MDOKFSTUDIO-EDIT-017#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-017#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-017#S8
test("the plus after a figure, an image and a code block follows the whole block and opens an empty editor", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(ENDING_BLOCKS, undefined, undefined, { "diagram.svg": SVG });
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await page.click("[data-sphinx-preview-edit-toggle]");
  await drawn(page);
  const bars = await page.evaluate(() => [...document.querySelectorAll("#sphinx-myst-preview-content .sphinx-preview-insert-point")]
    .map((point) => {
      const before = point.previousElementSibling!;
      const kind = before.tagName === "P" && before.querySelector("img") ? "image" : before.tagName.toLowerCase();
      return [kind, point.getAttribute("data-sphinx-insert-after-line")];
    }));
  assert.deepEqual(bars, [["h1", "1"], ["pre", "5"], ["image", "7"], ["figure", "11"]]);

  await page.click('.sphinx-preview-insert-point[data-sphinx-insert-after-line="11"] button[aria-label="Insert a block here"]');
  const posted = () => page.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
    .find((message) => message.type === "previewEditOpen"));
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS });
  const open = (await posted())!;
  assert.deepEqual([open.insertAfterLine, open.line, open.endLine], [11, 11, 11]);
  await page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); }, {
    type: "previewEditSource", documentId: open.documentId, revision: open.revision, requestId: open.requestId,
    editId: open.editId, originalText: "",
  });
  await page.waitForSelector(".sphinx-preview-block-editor textarea", { timeout: TIMEOUT_MS });
  await drawn(page);
  const editor = await page.evaluate(() => {
    const textarea = document.querySelector<HTMLTextAreaElement>(".sphinx-preview-block-editor textarea")!;
    return {
      value: textarea.value,
      placeholder: textarea.getAttribute("placeholder"),
      focused: document.activeElement === textarea,
      status: document.querySelector("[data-sphinx-preview-block-editor]")!.textContent,
      plusShown: document.querySelector<HTMLElement>('.sphinx-preview-insert-point[data-sphinx-insert-after-line="11"] button')!
        .checkVisibility(),
    };
  });
  assert.equal(editor.value, "");
  assert.equal(editor.placeholder, 'Type Markdown, for example "## Heading" or "- item"');
  assert.equal(editor.focused, true, "the empty text box has the focus");
  assert.match(String(editor.status), /New block/u);
  assert.equal(editor.plusShown, false, "the frame takes the place of the bar");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-017#S7
test("a block editor on existing text has no placeholder", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  await openParagraphEditor(page);
  assert.equal(await page.getAttribute(".sphinx-preview-block-editor textarea", "placeholder"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-037#S1
test("the Start writing hint of an empty document is 0.75em in the description foreground", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage("");
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  // The status the host writes on a page it rendered: the button shows on such a page only.
  await page.evaluate(() => { document.body.insertAdjacentHTML("afterbegin", '<aside data-sphinx-preview-status="success" hidden></aside>'); });
  await page.click("[data-sphinx-preview-edit-toggle]");
  await page.waitForSelector("[data-sphinx-preview-start-hint]", { timeout: TIMEOUT_MS });
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("[data-sphinx-preview-start-hint]")!.style.setProperty("--studio-descriptionForeground", "rgb(1, 2, 3)");
  });
  const hint = await page.evaluate(() => {
    const element = document.querySelector<HTMLElement>("[data-sphinx-preview-start-hint]")!;
    const style = getComputedStyle(element);
    return {
      color: style.color,
      ratio: Number.parseFloat(style.fontSize) / Number.parseFloat(getComputedStyle(element.parentElement!).fontSize),
    };
  });
  assert.equal(hint.color, "rgb(1, 2, 3)");
  assert.ok(Math.abs(hint.ratio - 0.75) < 0.01, `ratio ${hint.ratio}`);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-134#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-134#S2
test("a horizontal rule takes a click 10 px off its line and keeps the spacing of a bare rule", { timeout: 180_000 }, async (t) => {
  // Enough lines before the rule to put it below the floating toolbar, which it would clear.
  const above = "A line.\n\n".repeat(5);
  const pagePath = await buildPage(`${above}Before the rule.\n\n---\n\nAfter the rule.\n`);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openPage(browser, pagePath);
  const gap = () => page.evaluate(() => {
    const rule = document.querySelector("#sphinx-myst-preview-content hr")!;
    return rule.nextElementSibling!.getBoundingClientRect().top - rule.previousElementSibling!.getBoundingClientRect().bottom;
  });
  await drawn(page);
  const spaced = await gap();
  // The same rule bare: its 1 px line with the margin the padding was taken from.
  const rule = page.locator("#sphinx-myst-preview-content hr");
  await rule.evaluate((element) => {
    (element as HTMLElement).style.setProperty("padding", "0", "important");
    (element as HTMLElement).style.setProperty("margin", "2em 0", "important");
  });
  await drawn(page);
  assert.equal(await gap(), spaced, "the padding comes out of the margin");
  await rule.evaluate((element) => {
    (element as HTMLElement).style.removeProperty("padding");
    (element as HTMLElement).style.removeProperty("margin");
  });

  // A page per click: the first open waits for its source, which would hold back a second one.
  for (const offset of [-10, 10]) {
    const clicked = await openPage(browser, pagePath);
    await clicked.click("[data-sphinx-preview-edit-toggle]");
    await hintOver(clicked);
    const box = (await clicked.locator("#sphinx-myst-preview-content hr").boundingBox())!;
    // The middle of the column: the insert point of the gap has its own buttons at the left edge.
    await clicked.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + offset);
    await clicked.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((message) => message.type === "previewEditOpen"), undefined, { timeout: TIMEOUT_MS });
    assert.deepEqual(await clicked.evaluate(() => (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .filter((message) => message.type === "previewEditOpen").map((message) => message.line)), [13],
    `a click ${offset} px off the line opens the rule's block`);
  }
});

/** What can stand above a horizontal rule, each followed by one in `RULES_BODY`. The paragraph is first. */
const ABOVE_RULES = [
  ["paragraph", "Before the rule."],
  ["list", "- An item"],
  ["code block", "```text\ncode\n```"],
  ["heading", "## A heading"],
  ["table", "| a |\n| - |\n| b |"],
  ["admonition", ":::{note}\nIn a note.\n:::"],
  ["figure", ":::{figure} missing.png\nA caption.\n:::"],
  ["card", ":::{card} A card\nIts body.\n:::"],
  ["quote", "> A quote"],
  ["labelled rule", "Before the labelled rule.\n\n(my-rule)="],
] as const;
/** A rule under each kind of block; enough lines first to clear the floating toolbar. */
const RULES_BODY = `${"A line.\n\n".repeat(5)}${ABOVE_RULES.map(([, block]) => `${block}\n\n---\n\n`).join("")}After the rules.\n`;

/** A tab on the page of `RULES_BODY`, edit mode on. */
async function openRules(browser: Browser, pagePath: string): Promise<Page> {
  const page = await openPage(browser, pagePath);
  await page.evaluate(() => { document.documentElement.style.setProperty("--vscode-editor-font-size", "14px"); });
  await page.click("[data-sphinx-preview-edit-toggle]");
  await hintOver(page);
  await drawn(page);
  return page;
}

/** For each rule: the block above it, the top of its box, and the buttons of the insert point before it. */
const rulesAndButtons = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll("#sphinx-myst-preview-content hr")].map((rule) => {
    let point = rule.previousElementSibling!;
    while (!point.classList.contains("sphinx-preview-insert-point")) point = point.previousElementSibling!;
    const box = (selector: string) => {
      const { left, right, top, bottom } = point.querySelector(selector)!.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    return {
      ruleTop: rule.getBoundingClientRect().top,
      up: box('[data-sphinx-move="up"]'),
      down: box('[data-sphinx-move="down"]'),
      remove: box(".sphinx-preview-delete"),
    };
  }));

/**
 * What takes the pointer around the top of each rule's zone, at the left edge of the column and at the centre of each
 * button: `stolen` lists where something else than the rule does, between the top of the zone and the line; `missed`
 * the buttons that do not take the pointer at their own centre.
 */
const pointerAtRules = (page: Page) => page.evaluate(() => {
  const stolen: string[] = [];
  const missed: string[] = [];
  [...document.querySelectorAll("#sphinx-myst-preview-content hr")].forEach((rule, index) => {
    rule.scrollIntoView({ block: "center" });
    let point = rule.previousElementSibling!;
    while (!point.classList.contains("sphinx-preview-insert-point")) point = point.previousElementSibling!;
    const zone = rule.getBoundingClientRect();
    const columns = [{ name: "left edge", x: zone.left + 0.5 }];
    for (const button of point.querySelectorAll("button.sphinx-preview-move, button.sphinx-preview-delete")) {
      const { left, right, top, bottom } = button.getBoundingClientRect();
      const name = button.getAttribute("aria-label")!;
      const x = (left + right) / 2;
      if (document.elementFromPoint(x, (top + bottom) / 2) !== button) missed.push(`rule ${index}: ${name}`);
      columns.push({ name, x });
    }
    for (const { name, x } of columns) {
      let deepest: number | undefined;
      let taker = "";
      for (let y = 0.25; y <= 12; y += 0.25) {
        const hit = document.elementFromPoint(x, zone.top + y);
        if (hit === rule) continue;
        deepest = y;
        taker = hit?.getAttribute("aria-label") ?? hit?.tagName ?? "nothing";
      }
      if (deepest !== undefined) stolen.push(`rule ${index}, at the x of ${name}: ${taker} down to ${deepest} px`);
    }
  });
  window.scrollTo(0, 0);
  return { stolen, missed };
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-134#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
test("the buttons of the insert point in front of a horizontal rule end above the zone of the rule", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(RULES_BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const page = await openRules(browser, pagePath);
  for (const zoom of [100, 70, 200]) {
    await page.evaluate((value) => {
      document.documentElement.style.setProperty("--sphinx-preview-zoom", String(value / 100));
      document.documentElement.setAttribute("data-sphinx-preview-zoom", String(value));
    }, zoom);
    await drawn(page);
    const rules = await rulesAndButtons(page);
    assert.equal(rules.length, ABOVE_RULES.length);
    rules.forEach(({ ruleTop, up, down, remove }, index) => {
      for (const [name, button] of Object.entries({ up, down, remove })) {
        assert.ok(button.bottom <= ruleTop + 0.01, `rule ${index} at ${zoom} %: ${name} ends ${button.bottom - ruleTop} px into the rule`);
        assert.ok(button.bottom - button.top > 5, `rule ${index} at ${zoom} %: ${name} stays a button`);
      }
      assert.ok(Math.abs(remove.left - down.right) < 0.5, `rule ${index} at ${zoom} %: Delete block touches the down arrow`);
    });
    // The box is not all that takes the pointer: a glyph larger than its button would too.
    const { stolen, missed } = await pointerAtRules(page);
    const under = (text: string) => text.replace(/^rule (\d+)/u, (_, index) => `the rule under the ${ABOVE_RULES[Number(index)]![0]}`);
    assert.deepEqual(stolen.map(under), [], `at ${zoom} %, the pointer in the zone of a rule reaches the rule`);
    assert.deepEqual(missed.map(under), [], `at ${zoom} %, each button takes the pointer at its centre`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-134#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-048#S2
test("a click 10 px above a rule opens it at the x of each button, and Delete block still deletes the block above", { timeout: 180_000 }, async (t) => {
  const pagePath = await buildPage(RULES_BODY);
  const browser = await launch(t);
  if (!browser) return;
  t.after(() => browser.close());
  const lines = RULES_BODY.split("\n");
  type Posted = { type: string; line?: number; ranges?: unknown };
  const posted = (page: Page) => page.evaluate(() => (window as unknown as { __posted: Posted[] }).__posted
    .filter((message) => /previewEditOpen|Delete|Move/u.test(message.type)));

  for (const target of ["left edge", "up", "down", "remove"] as const) {
    const page = await openRules(browser, pagePath);
    const [rule] = await rulesAndButtons(page);
    const box = (await page.locator("#sphinx-myst-preview-content hr").first().boundingBox())!;
    const x = target === "left edge" ? box.x + 0.5 : (rule![target].left + rule![target].right) / 2;
    await page.mouse.click(x, box.y + box.height / 2 - 10);
    await drawn(page);
    assert.deepEqual((await posted(page)).map(({ type, line }) => ({ type, line })),
      [{ type: "previewEditOpen", line: lines.indexOf("---") + 1 }], `a click at the x of ${target}`);
  }

  const page = await openRules(browser, pagePath);
  const [rule] = await rulesAndButtons(page);
  await page.mouse.click((rule!.remove.left + rule!.remove.right) / 2, (rule!.remove.top + rule!.remove.bottom) / 2);
  await drawn(page);
  const messages = await posted(page);
  assert.deepEqual(messages.map((message) => message.type), ["previewBlocksDelete"]);
  assert.match(JSON.stringify(messages[0]), new RegExp(`\\b${lines.indexOf("Before the rule.") + 1}\\b`, "u"));
  // In front of any other block the buttons keep their round box.
  const heights = await page.evaluate(() => {
    const points = [...document.querySelectorAll("#sphinx-myst-preview-content .sphinx-preview-insert-point")]
      .filter((point) => point.querySelector(".sphinx-preview-delete") && point.nextElementSibling?.tagName === "P");
    return points.map((point) => {
      const { width, height } = point.querySelector(".sphinx-preview-delete")!.getBoundingClientRect();
      return width - height;
    });
  });
  assert.ok(heights.length > 0);
  assert.deepEqual(heights.filter((difference) => Math.abs(difference) > 0.5), []);
});
