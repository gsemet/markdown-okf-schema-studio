import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PALETTE_ACTIONS, PALETTE_ACTION_IDS } from "../../src/core/palette/paletteActions";
import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  allDescendants,
  openBlockEditorWithSource,
  paletteButton,
  paletteMenu,
  paletteOf,
  typeKey,
} from "./runtimeTestSupport";

/** The popovers of the edit palette in the running page: how they open, close and keep the editor. */

const click = { preventDefault: () => undefined, stopPropagation: () => undefined };

const editing = (harness: RuntimeHarness): string | null => harness.mappings[1].getAttribute("data-sphinx-preview-editing");

const endings = (harness: RuntimeHarness, from: number): unknown[] => harness.messages.slice(from)
  .filter((message) => message.type === "previewEditCancel" || (message.type === "previewEditSave" && message.final === true));

const finalSaves = (harness: RuntimeHarness): number => harness.messages
  .filter((message) => message.type === "previewEditSave" && message.final === true).length;

const inMenu = (harness: RuntimeHarness, found: (element: RuntimeElement) => boolean): RuntimeElement => {
  const element = allDescendants(paletteMenu(harness)!).find(found);
  assert.ok(element, "in the open popover");
  return element;
};

const emojiFilter = (harness: RuntimeHarness): RuntimeElement =>
  inMenu(harness, (element) => element.getAttribute("data-emoji-filter") !== null);

const colourCode = (harness: RuntimeHarness): RuntimeElement => {
  const inputs = () => allDescendants(paletteMenu(harness)!).filter((element) => element.tagName === "INPUT");
  if (inputs().length === 0) inMenu(harness, (element) => element.getAttribute("data-color-tab") === "code").dispatch("click", click);
  return inputs()[0]!;
};

function opened(id: string): { harness: RuntimeHarness; textarea: RuntimeElement } {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph, changed.";
  if (id !== "") paletteButton(harness, id).dispatch("click", click);
  return { harness, textarea };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("typing or a mouse press in the text box closes each popover and keeps the editor, with no save or cancel", () => {
  for (const id of ["heading", "emoji", "table", "color", "codeFence"]) {
    for (const event of ["input", "mousedown"]) {
      const { harness, textarea } = opened(id);
      assert.ok(paletteMenu(harness), id);
      const before = harness.messages.length;
      textarea.dispatch(event, {});
      assert.equal(paletteMenu(harness), undefined, `${id} ${event}`);
      assert.equal(editing(harness), "true", `${id} ${event}`);
      assert.deepEqual(endings(harness, before), [], `${id} ${event}`);
    }
  }
  const figure = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(figure);
  textarea.value = ":::{figure} a.png\n:alt: A\n\nCaption.\n:::";
  textarea.setSelectionRange(5, 5);
  paletteButton(figure, "figure").dispatch("click", click);
  const panel = () => figure.createdElements.find((element) => element.getAttribute("data-sphinx-figure-panel") !== null && !element.removed);
  assert.ok(panel(), "the figure form opens");
  textarea.dispatch("mousedown", {});
  assert.equal(panel(), undefined, "a mouse press closes the form");
  assert.equal(editing(figure), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S2
test("every button with a popover says so and is expanded only while its popover is open", () => {
  const { harness } = opened("");
  const ids: string[] = PALETTE_ACTION_IDS.filter((id) => "popover" in PALETTE_ACTIONS[id]);
  const buttons = harness.createdElements.filter((element) => element.getAttribute("data-edit-action") !== null);
  const popovers = buttons.filter((button) => ids.includes(button.getAttribute("data-edit-action")!));
  assert.ok(popovers.length >= 8, "the buttons with a popover");
  for (const button of buttons) {
    const id = button.getAttribute("data-edit-action")!;
    assert.equal(button.getAttribute("aria-haspopup"), ids.includes(id) ? "menu" : null, id);
  }
  for (const button of popovers) {
    const id = button.getAttribute("data-edit-action")!;
    button.dispatch("click", click);
    assert.deepEqual(popovers.filter((other) => other.getAttribute("aria-expanded") === "true"), [button], id);
    button.dispatch("click", click);
    assert.equal(button.getAttribute("aria-expanded"), "false", id);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S5
test("closing the emoji picker while its filter has the focus gives the focus back and saves nothing", () => {
  for (const closing of ["button", "emoji"]) {
    const { harness, textarea } = opened("emoji");
    const filter = emojiFilter(harness);
    const emoji = inMenu(harness, (element) => element.getAttribute("data-emoji") !== null);
    const written = textarea.value;
    // The filter holds the focus, and the browser blurs it while the picker is removed.
    filter.dispatch("focus");
    const menu = paletteMenu(harness)!;
    const remove = menu.remove.bind(menu);
    menu.remove = () => {
      filter.dispatch("blur", { relatedTarget: null });
      remove();
    };
    const before = harness.messages.length;
    textarea.focusOptions = undefined;
    if (closing === "button") paletteButton(harness, "emoji").dispatch("click", click);
    else emoji.dispatch("click", click);
    assert.equal(paletteMenu(harness), undefined, closing);
    assert.ok(textarea.focusOptions !== undefined, closing + ": the text box has the focus");
    assert.deepEqual(endings(harness, before), [], closing + ": leaving is not read");
    if (closing === "emoji") assert.notEqual(textarea.value, written, "the emoji is inserted");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
test("a blur out of the frame from the mode select, a popover option or the colour code field saves once", () => {
  const select = opened("");
  const control = paletteOf(select.harness)!.childElements[0]!;
  control.dispatch("focus");
  control.dispatch("blur", { relatedTarget: null });
  assert.equal(finalSaves(select.harness), 1, "mode select");

  const option = opened("heading");
  const item = inMenu(option.harness, (element) => element.getAttribute("data-edit-option") !== null);
  item.dispatch("focus");
  item.dispatch("blur", { relatedTarget: null });
  assert.equal(finalSaves(option.harness), 1, "popover option");

  const escaped = opened("heading");
  const held = inMenu(escaped.harness, (element) => element.getAttribute("data-edit-option") !== null);
  escaped.textarea.focusOptions = undefined;
  typeKey(held, "Escape");
  assert.ok(escaped.textarea.focusOptions !== undefined, "Escape gives the focus back");
  assert.equal(finalSaves(escaped.harness), 0);

  const colour = opened("color");
  const field = colourCode(colour.harness);
  field.dispatch("focus");
  field.dispatch("blur", { relatedTarget: null });
  assert.equal(finalSaves(colour.harness), 1, "colour code field");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S4
test("moving from the mode select, the emoji filter or the colour code field back into the frame saves nothing", () => {
  const select = opened("");
  const control = paletteOf(select.harness)!.childElements[0]!;
  control.dispatch("focus");
  control.dispatch("blur", { relatedTarget: select.textarea });
  assert.equal(finalSaves(select.harness), 0, "mode select");

  const emoji = opened("emoji");
  emojiFilter(emoji.harness).dispatch("blur", { relatedTarget: emoji.textarea });
  assert.equal(finalSaves(emoji.harness), 0, "emoji filter");

  const colour = opened("color");
  colourCode(colour.harness).dispatch("blur", { relatedTarget: paletteButton(colour.harness, "bold") });
  assert.equal(finalSaves(colour.harness), 0, "colour code field");
  assert.equal(editing(colour.harness), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S6
test("Cmd or Ctrl with Enter on the mode select saves and closes once; a plain Enter only returns to the text", () => {
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    const { harness, textarea } = opened("");
    const control = paletteOf(harness)!.childElements[0]!;
    control.dispatch("focus");
    textarea.focusOptions = undefined;
    control.dispatch("keydown", { key: "Enter", ...click });
    assert.ok(textarea.focusOptions !== undefined, "plain Enter returns to the text box");
    assert.equal(finalSaves(harness), 0);
    control.dispatch("keydown", { key: "Enter", ...modifier, ...click });
    assert.equal(finalSaves(harness), 1);
    const save = harness.messages.find((message) => message.type === "previewEditSave" && message.final === true)!;
    harness.dispatchMessage({ type: "previewEditSource", documentId: "file:///active.md", revision: 8, requestId: 12, editId: save.editId, done: true });
    assert.equal(editing(harness), null, "the editor is closed");
  }
});
