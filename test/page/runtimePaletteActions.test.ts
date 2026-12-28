import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PLANTUML_FILE_REQUEST_EVENT } from "../../src/page/modules/plantumlFileRequests";
import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  allDescendants,
  figureHarness,
  linkField,
  linkPanelOf,
  cellEditorOf,
  openBlockEditorWithSource,
  openTableCellEditorForTab,
  paletteButton,
  paletteMenu,
  paletteOf,
  shiftKey,
  stubExecCommand,
  typeKey,
} from "./runtimeTestSupport";

/**
 * Palette actions that reach the host or a panel: MyST buttons, file dialogs, the figure form,
 * colours, the table cell bar and pasting (modules/figurePanel.ts, pasteImage.ts, pasteHtml.ts).
 */

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-096#S2
test("T28: the MyST buttons show in MyST mode only", () => {
  const ids = ["admonition", "deflist", "math", "sub", "sup", "label"];
  for (const mode of ["strict", "gfm"] as const) {
    const harness = createRuntimeHarness({ initialPaletteMode: mode });
    openBlockEditorWithSource(harness);
    for (const id of ids) {
      assert.equal(harness.createdElements.some((e) => e.getAttribute("data-edit-action") === id), false, mode + " " + id);
    }
  }
  const myst = createRuntimeHarness({ initialPaletteMode: "myst" });
  openBlockEditorWithSource(myst);
  for (const id of ids) assert.ok(paletteButton(myst, id), id);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S3
test("T30: the editor stays open while the host's file dialog has the focus, and the answer is inserted", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Read ";
  textarea.selectionStart = 5;
  textarea.selectionEnd = 5;
  paletteButton(harness, "doc").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewPickDocument");
  assert.equal(typeof request.editId, "string");
  assert.equal(request.documentId, "file:///active.md");
  // The native dialog takes the focus: the blur of the text box is not leaving.
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), false);
  harness.dispatchMessage({
    type: "previewPickDocumentResult", editId: request.editId, ok: true, path: "../guide/setup",
    revision: 99, requestId: 99,
  });
  assert.equal(textarea.value, "Read {doc}`../guide/setup`");
  // A cancelled dialog inserts nothing, gives the text box the focus, and a departure saves again.
  const focus = trackFocus(textarea);
  paletteButton(harness, "doc").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  const second = harness.messages.at(-1)!;
  harness.dispatchMessage({
    type: "previewPickDocumentResult", editId: second.editId, ok: true, cancelled: true, revision: 99, requestId: 100,
  });
  assert.equal(textarea.value, "Read {doc}`../guide/setup`");
  assert.equal(focus.focused.at(-1), textarea, "the text box has the focus again");
  focus.restore();
  // Once answered, a real departure saves again.
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), true);
});

test("T30: a cancelled file dialog inserts nothing and the blur saves again", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph. changed";
  textarea.dispatch("input");
  paletteButton(harness, "doc").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  const request = harness.messages.at(-1)!;
  harness.dispatchMessage({ type: "previewPickDocumentResult", editId: request.editId, ok: true, cancelled: true });
  assert.equal(textarea.value.includes("{doc}"), false);
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), true);
});

const paletteClick = { preventDefault: () => undefined, stopPropagation: () => undefined };

// @tests_req SwRS-MDOKFSTUDIO-EDIT-091#S1
test("T31: Image keeps the editor open while the file dialog has the focus, then inserts the reference", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "See ";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  paletteButton(harness, "image").dispatch("click", paletteClick);
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewPickImage");
  assert.equal(typeof request.editId, "string");
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), false);
  harness.dispatchMessage({
    type: "previewPickImageResult", editId: request.editId, ok: true, path: "img/my logo.png",
    revision: 99, requestId: 99,
  });
  assert.equal(textarea.value, "See ![my logo](<img/my logo.png>)");
  assert.equal(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd), "my logo");
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), true);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-091#S4
test("T31: a stale image answer, a refusal and a cancel insert nothing", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "See ";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  paletteButton(harness, "image").dispatch("click", paletteClick);
  const request = harness.messages.at(-1)!;
  harness.dispatchMessage({ type: "previewPickImageResult", editId: "other-edit", ok: true, path: "a.png" });
  assert.equal(textarea.value, "See ", "an answer for another edit id is ignored");
  harness.dispatchMessage({ type: "previewPickImageResult", editId: request.editId, ok: false, reason: "Outside the workspace." });
  assert.equal(textarea.value, "See ");
  const status = harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null);
  assert.equal(status?.textContent, "Outside the workspace.", "the page shows the reason of the refusal");
  paletteButton(harness, "image").dispatch("click", paletteClick);
  const second = harness.messages.at(-1)!;
  let focused = 0;
  textarea.focus = () => { focused += 1; };
  harness.dispatchMessage({ type: "previewPickImageResult", editId: second.editId, ok: true, cancelled: true });
  assert.equal(textarea.value, "See ");
  assert.equal(focused, 1, "a cancel focuses the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S10
test("an out-of-date answer to a list request is shown in the popover at once, without the timeout", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  openBlockEditorWithSource(harness);
  paletteButton(harness, "ref").dispatch("click", paletteClick);
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewListTargets");
  const note = (): RuntimeElement | undefined => harness.createdElements.find((element) =>
    element.className === "sphinx-preview-edit-choice-note" && !element.removed);
  assert.equal(note()?.textContent, "Loading...");
  const reason = "The preview is out of date. Try again once it has refreshed.";
  harness.dispatchMessage({ type: "previewListTargetsResult", editId: request.editId, ok: false, reason });
  assert.equal(note()?.textContent, reason);
  harness.advanceTimers(6000);
  assert.equal(note()?.textContent, reason, "the timeout of the answered request changes nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S8
test("closing the editor forgets a pending list request, and a PlantUML include request is still answered", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  const answers: unknown[] = [];
  harness.dispatchDocument(PLANTUML_FILE_REQUEST_EVENT, {
    detail: { request: { path: "common.puml", from: null }, accepted: false, respond: (answer: unknown) => answers.push(answer) },
  });
  const include = harness.messages.at(-1)!;
  assert.equal(include.type, "previewPlantUmlInclude");
  const textarea = openBlockEditorWithSource(harness);
  paletteButton(harness, "ref").dispatch("click", paletteClick);
  const list = harness.messages.at(-1)!;
  assert.equal(list.type, "previewListTargets");
  const frame = textarea.parentElement!;
  const key = { key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined };
  textarea.dispatch("keydown", key);
  textarea.dispatch("keydown", key);
  assert.equal(frame.removed, true, "the editor is torn down");
  const before = harness.messages.length;
  harness.advanceTimers(6000);
  harness.dispatchMessage({ type: "previewListTargetsResult", editId: list.editId, ok: true, items: [{ value: "x", label: "x" }] });
  assert.equal(harness.createdElements.some((element) => element.getAttribute("data-edit-option") === "x"), false);
  assert.equal(harness.createdElements.some((element) =>
    String(element.textContent).includes("The editor did not answer")), false, "no failure is shown");
  assert.equal(harness.messages.length, before, "nothing more is sent");
  harness.dispatchMessage({ type: "previewPlantUmlIncludeResult", editId: include.editId, ok: true, id: "/docs/common.puml", text: "A -> B" });
  // The answers come from the page's realm: compare their JSON.
  assert.equal(JSON.stringify(answers), JSON.stringify([{ ok: true, id: "/docs/common.puml", text: "A -> B" }]));
});

test("T31: Done saves while the file dialog is still open, so the editor is never stuck", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Second paragraph. edited";
  textarea.dispatch("input");
  paletteButton(harness, "image").dispatch("click", paletteClick);
  textarea.dispatch("keydown", { key: "Enter", metaKey: true, preventDefault: () => undefined });
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), true);
});

// T32: the figure editor (form above the text box, palette Figure inside a figure, hover button).
const figureSource = [
  ":::{figure} images/chip.png",
  ":alt: A chip",
  ":width: 60%",
  ":class: with-border",
  "",
  "The chip.",
  ":::",
].join("\n");

function figurePanelOf(harness: RuntimeHarness): RuntimeElement | undefined {
  return harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-figure-panel") !== null && !element.removed);
}

function figureField(harness: RuntimeHarness, name: string): RuntimeElement {
  const field = harness.createdElements.find((element) =>
    element.getAttribute("data-figure-field") === name && !element.removed);
  assert.ok(field, "figure field " + name);
  return field;
}

/** Records the elements of the page that take the focus and have their text selected. */
function trackFocus(control: RuntimeElement) {
  const proto = Object.getPrototypeOf(control) as { focus: (options?: FocusOptions) => void; select?: () => void };
  const original = proto.focus;
  const focused: RuntimeElement[] = [];
  const selected: RuntimeElement[] = [];
  proto.focus = function focus(this: RuntimeElement, options?: FocusOptions): void {
    focused.push(this);
    original.call(this, options);
  };
  proto.select = function select(this: RuntimeElement): void { selected.push(this); };
  return { focused, selected, restore: (): void => { proto.focus = original; delete proto.select; } };
}

function figureAction(harness: RuntimeHarness, name: string): RuntimeElement {
  const button = harness.createdElements.find((element) =>
    element.getAttribute("data-figure-action") === name && !element.removed);
  assert.ok(button, "figure action " + name);
  return button;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S5
test("T32: the Figure button with the caret inside a figure opens the form, not the file dialog", () => {
  const { harness, textarea } = figureHarness(figureSource, 5);
  const before = harness.messages.length;
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  assert.equal(harness.messages.slice(before).some((message) => message.type === "previewPickImage"), false);
  const panel = figurePanelOf(harness);
  assert.ok(panel, "the form opens");
  const frame = textarea.parentElement!;
  assert.equal(panel.parentElement, frame);
  assert.equal(frame.childElements.indexOf(panel), frame.childElements.indexOf(paletteOf(harness)!) + 1);
  assert.equal(figureField(harness, "source").value, "images/chip.png");
  assert.equal(figureField(harness, "alt").value, "A chip");
  assert.equal(figureField(harness, "width").value, "60%");
  assert.equal(figureField(harness, "caption").value, "The chip.");
  assert.equal(figureField(harness, "align").value, "");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S5
test("T32: the Figure button outside any figure still picks an image", () => {
  const { harness } = figureHarness("Just a paragraph.\n\n" + figureSource, 3);
  const before = harness.messages.length;
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  assert.equal(harness.messages.slice(before).some((message) => message.type === "previewPickImage"), true);
  assert.equal(figurePanelOf(harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S6
test("CR117: inserting a figure from a picked image opens the figure form on its caption", () => {
  const { harness, textarea } = figureHarness("Just a paragraph.", 17);
  const focus = trackFocus(textarea);
  try {
    paletteButton(harness, "figure").dispatch("click", paletteClick);
    const request = harness.messages.at(-1)!;
    assert.equal(request.type, "previewPickImage");
    assert.equal(figurePanelOf(harness), undefined, "no form before the image is chosen");
    harness.dispatchMessage({
      type: "previewPickImageResult", editId: request.editId, ok: true, path: "images/chip.png",
      revision: 99, requestId: 99,
    });
    assert.match(textarea.value, /:::\{figure\} images\/chip\.png\n:alt: chip\n\n\n:::/u);
    assert.ok(figurePanelOf(harness), "the form opens right after the pick");
    assert.equal(figureField(harness, "source").value, "images/chip.png");
    assert.equal(figureField(harness, "alt").value, "chip");
    assert.equal(focus.focused.at(-1), figureField(harness, "caption"), "the caption field has the focus");
    const { focused } = focus;
    assert.equal(focused.at(-1), figureField(harness, "caption"), "the caption field has the focus");
    assert.ok(focus.selected.at(-1) === figureField(harness, "caption"), "its text is selected");
    // Cancel keeps the inserted figure with its default values.
    const inserted = textarea.value;
    figureField(harness, "caption").dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
    assert.equal(figurePanelOf(harness), undefined);
    assert.equal(textarea.value, inserted);
  } finally {
    focus.restore();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S9
test("T32: Apply rewrites the directive in one edit and keeps untouched options byte for byte", () => {
  const { harness, textarea, calls } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  figureField(harness, "width").value = "300px";
  figureField(harness, "caption").value = "The chip, from above.";
  figureField(harness, "align").value = "center";
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.equal(calls.length, 1, "one native edit, so one undo step");
  assert.equal(calls[0].command, "insertText");
  assert.equal(textarea.value, [
    ":::{figure} images/chip.png",
    ":alt: A chip",
    ":width: 300px",
    ":class: with-border",
    ":align: center",
    "",
    "The chip, from above.",
    ":::",
  ].join("\n"));
  assert.equal(figurePanelOf(harness), undefined, "the form closes");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", "the editor stays open");
  // The edit replaces the whole directive found when the form opened, and nothing around it.
  const around = figureHarness("Before.\n\n" + figureSource + "\n\nAfter.", 14);
  paletteButton(around.harness, "figure").dispatch("click", paletteClick);
  figureField(around.harness, "width").value = "300px";
  figureAction(around.harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.equal(around.textarea.value, "Before.\n\n" + figureSource.replace(":width: 60%", ":width: 300px") + "\n\nAfter.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S3
test("T32: Apply without a change writes nothing", () => {
  const { harness, textarea, calls } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  const focus = trackFocus(textarea);
  textarea.setSelectionRange(0, 0);
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  focus.restore();
  assert.ok(focus.focused.at(-1) === textarea, "the focus is back in the text box");
  assert.deepEqual(textarea.selectionRange, [5, 5], "with the selection it had");
  assert.equal(calls.length, 0);
  assert.equal(textarea.value, figureSource);
  assert.equal(figurePanelOf(harness), undefined);
});

test("T32: an invalid width shows an inline error and keeps the form open without editing", () => {
  const { harness, textarea, calls } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  figureField(harness, "width").value = "wide";
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.equal(calls.length, 0);
  assert.ok(figurePanelOf(harness), "still open");
  const error = harness.createdElements.find((element) =>
    element.getAttribute("data-figure-error") === "width")!;
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /px, %, em or rem/u);
  assert.equal(textarea.value, figureSource);
  figureField(harness, "width").value = "40%";
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.equal(calls.length, 1);
  assert.match(textarea.value, /:width: 40%/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S1
test("a matched palette shortcut is consumed, whether the action wraps the selection or refuses it", () => {
  const press = (value: string, start: number, end: number) => {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    textarea.value = value;
    textarea.setSelectionRange(start, end);
    const calls = stubExecCommand(harness, textarea);
    let prevented = false;
    let stopped = false;
    textarea.dispatch("keydown", {
      key: "b", code: "KeyB", ctrlKey: true,
      preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; },
    });
    return { value: textarea.value, writes: calls.length, prevented, stopped };
  };
  assert.deepEqual(press("say foo now", 4, 7), { value: "say **foo** now", writes: 1, prevented: true, stopped: true });
  assert.deepEqual(press("**foo**", 3, 5), { value: "**foo**", writes: 0, prevented: true, stopped: true }, "a refused selection");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S4
test("the figure form names its fields, fills them from the directive and starts in Source", () => {
  const source = [
    ":::{figure} images/chip.png", ":alt: A chip", ":width: 60%", ":align: center", ":name: fig-chip",
    "", "The chip.", "", "The legend.", ":::",
  ].join("\n");
  const { harness, textarea } = figureHarness(source, 5);
  const focus = trackFocus(textarea);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  focus.restore();
  const panel = figurePanelOf(harness)!;
  assert.deepEqual([panel.getAttribute("role"), panel.getAttribute("aria-label")], ["dialog", "Edit figure"]);
  const names = ["source", "alt", "caption", "legend", "width", "align", "name"];
  assert.deepEqual(names.map((name) => figureField(harness, name).getAttribute("aria-label")),
    ["Source", "Alt text", "Caption", "Legend", "Width", "Align", "Name"]);
  assert.deepEqual(names.map((name) => figureField(harness, name).value),
    ["images/chip.png", "A chip", "The chip.", "The legend.", "60%", "center", "fig-chip"]);
  assert.equal(figureAction(harness, "browse").textContent, "Browse...");
  assert.equal(figureField(harness, "width").getAttribute("placeholder"), "60% or 300px");
  assert.deepEqual(figureField(harness, "align").childElements.map((option) => option.textContent),
    ["None", "Left", "Center", "Right"]);
  assert.ok(focus.focused.at(-1) === figureField(harness, "source"), "Source has the focus");
  assert.ok(focus.selected.at(-1) === figureField(harness, "source"), "its text is selected");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S8
test("Enter and Cmd or Ctrl with Enter apply the figure form, except where Enter is a line break or a press", () => {
  const press = (target: string, init: Record<string, unknown>) => {
    const { harness, calls } = figureHarness(figureSource, 5);
    paletteButton(harness, "figure").dispatch("click", paletteClick);
    figureField(harness, "alt").value = "Another chip";
    const stop = ["browse", "apply", "cancel"].includes(target)
      ? figureAction(harness, target) : figureField(harness, target);
    const messages = harness.messages.length;
    let prevented = false;
    stop.dispatch("keydown", { key: "Enter", preventDefault: () => { prevented = true; }, ...init });
    return { writes: calls.length, open: figurePanelOf(harness) !== undefined, prevented, messages: harness.messages.length - messages };
  };
  const applied = { writes: 1, open: false, prevented: true, messages: 0 };
  const left = { writes: 0, open: true, prevented: false, messages: 0 };
  for (const field of ["source", "alt", "width", "name"]) assert.deepEqual(press(field, {}), applied, field);
  for (const target of ["width", "caption", "legend", "apply", "browse"]) {
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      assert.deepEqual(press(target, modifier), applied, target + " " + JSON.stringify(modifier));
    }
  }
  for (const target of ["caption", "legend", "browse", "apply", "cancel"]) assert.deepEqual(press(target, {}), left, target);
  assert.deepEqual(press("width", { isComposing: true }), left, "a key of a composition");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S9
test("an invalid figure form shows each problem under its field and focuses the first one", () => {
  const { harness, textarea, calls } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  figureField(harness, "source").value = "";
  figureField(harness, "width").value = "wide";
  const focus = trackFocus(textarea);
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  focus.restore();
  const problem = (name: string) => harness.createdElements.find((element) => element.getAttribute("data-figure-error") === name)!;
  for (const [name, message] of [["source", "Choose or type the image path."], ["width", "Use a number with px, %, em or rem, for example 60% or 300px."]]) {
    assert.deepEqual([problem(name).getAttribute("role"), problem(name).hidden, problem(name).textContent], ["alert", false, message]);
    assert.equal(figureField(harness, name).getAttribute("aria-invalid"), "true", name);
  }
  assert.equal(problem("alt").hidden, true);
  assert.deepEqual(focus.focused.map((element) => element.getAttribute("data-figure-field")), ["source"], "the first invalid field");
  assert.equal(calls.length, 0);
  assert.ok(figurePanelOf(harness));
  // With the path filled in, the width is the one invalid field: it has the focus.
  figureField(harness, "source").value = "chip.png";
  const again = trackFocus(textarea);
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  again.restore();
  assert.deepEqual(again.focused.map((element) => element.getAttribute("data-figure-field")), ["width"]);
  assert.equal(problem("source").hidden, true);
  assert.equal(problem("width").hidden, false);
  assert.equal(calls.length, 0);
  assert.equal(textarea.value, figureSource);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S8
test("a refused Browse keeps Source and says why; a path that arrives after the form closed is ignored", () => {
  const browse = () => {
    const { harness, textarea, calls } = figureHarness(figureSource, 5);
    paletteButton(harness, "figure").dispatch("click", paletteClick);
    figureAction(harness, "browse").dispatch("click", { preventDefault: () => undefined });
    const editId = harness.messages.at(-1)!.editId;
    const answer = (result: Record<string, unknown>) =>
      harness.dispatchMessage({ type: "previewPickImageResult", editId, revision: 99, requestId: 99, ...result });
    const status = () => harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null)!;
    return { harness, textarea, calls, answer, status };
  };
  const refused = browse();
  refused.answer({ ok: false, reason: "Pick a png, jpeg, gif, webp or svg image." });
  assert.equal(figureField(refused.harness, "source").value, "images/chip.png");
  assert.equal(refused.status().textContent, "Pick a png, jpeg, gif, webp or svg image.");
  for (const result of [{ ok: true, path: "img/late.png" }, { ok: false, reason: "Too late." }]) {
    const { harness, textarea, calls, answer, status } = browse();
    figureAction(harness, "cancel").dispatch("click", { preventDefault: () => undefined });
    status().textContent = "";
    answer(result);
    assert.equal(figurePanelOf(harness), undefined);
    assert.equal(textarea.value, figureSource, "nothing is written");
    assert.equal(calls.length, 0);
    assert.equal(status().textContent, result.ok ? "" : "Too late.", "a late refusal is still said");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S5
test("T32: focus moves inside the editor frame keep the editor open; leaving it saves", () => {
  const { harness, textarea } = figureHarness(figureSource, 5);
  textarea.value = figureSource + "\nmore";
  textarea.dispatch("input");
  textarea.setSelectionRange(5, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  const saved = () => harness.messages.some((message) => message.type === "previewEditSave" && message.final === true);
  figureField(harness, "alt").dispatch("blur", { relatedTarget: figureField(harness, "width") });
  figureField(harness, "width").dispatch("blur", { relatedTarget: textarea });
  assert.equal(saved(), false);
  figureField(harness, "width").dispatch("blur", { relatedTarget: null });
  assert.equal(saved(), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T32: Escape in the form closes it and gives the focus back to the text box", () => {
  const { harness, textarea, calls } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  const focus = trackFocus(textarea);
  let prevented = false;
  figureField(harness, "alt").dispatch("keydown", { key: "Escape", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(figurePanelOf(harness), undefined);
  assert.equal(calls.length, 0);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.deepEqual(textarea.selectionRange, [5, 5]);
  assert.ok(focus.focused.at(-1) === textarea, "the text box has the focus");

  paletteButton(harness, "figure").dispatch("click", paletteClick);
  // The helpers find the first field or button: here the ones of the second form.
  const latest = (name: string, value: string) =>
    [...harness.createdElements].reverse().find((element) => element.getAttribute(name) === value)!;
  latest("data-figure-field", "alt").value = "never written";
  focus.focused.length = 0;
  latest("data-figure-action", "cancel").dispatch("click", { preventDefault: () => undefined });
  focus.restore();
  assert.equal(figurePanelOf(harness), undefined, "Cancel closes the form");
  assert.ok(focus.focused.at(-1) === textarea, "Cancel gives the focus back");
  assert.equal(textarea.value, figureSource, "Cancel writes nothing");
  assert.equal(calls.length, 0);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S7
test("T32: Browse asks the host for an image, keeps the editor open, and fills Source", () => {
  const { harness, textarea } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  const focus = trackFocus(textarea);
  figureAction(harness, "browse").dispatch("click", { preventDefault: () => undefined });
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewPickImage");
  figureField(harness, "source").dispatch("blur", { relatedTarget: null });
  textarea.dispatch("blur");
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), false);
  harness.dispatchMessage({
    type: "previewPickImageResult", editId: request.editId, ok: true, path: "img/other.png",
    revision: 99, requestId: 99,
  });
  focus.restore();
  assert.ok(focus.focused.at(-1) === figureField(harness, "source"), "Source has the focus");
  assert.equal(figureField(harness, "source").value, "img/other.png");
  assert.ok(figurePanelOf(harness));
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.match(textarea.value, /^:::\{figure\} img\/other\.png\n/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T32: typing in the text box closes the form", () => {
  const { harness, textarea } = figureHarness(figureSource, 5);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  textarea.dispatch("input");
  assert.equal(figurePanelOf(harness), undefined);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-106#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S5
test("T32: a Markdown image alone in its paragraph converts to a figure", () => {
  const { harness, textarea, calls } = figureHarness("![A chip](images/chip.png)", 4);
  const focus = trackFocus(textarea);
  paletteButton(harness, "figure").dispatch("click", paletteClick);
  focus.restore();
  assert.equal(harness.messages.some((message) => message.type === "previewPickImage"), false, "no file dialog");
  assert.equal(figurePanelOf(harness)!.getAttribute("aria-label"), "Convert image to figure");
  assert.ok(focus.focused.at(-1) === figureAction(harness, "apply"), "the submit button has the focus");
  assert.ok(figurePanelOf(harness));
  assert.equal(figureField(harness, "alt").value, "A chip");
  assert.equal(figureAction(harness, "apply").textContent, "Convert to figure");
  figureField(harness, "caption").value = "Top view.";
  figureAction(harness, "apply").dispatch("click", { preventDefault: () => undefined });
  assert.equal(calls.length, 1);
  assert.equal(textarea.value, ":::{figure} images/chip.png\n:alt: A chip\n\nTop view.\n:::");
});

function hoverFigure(harness: RuntimeHarness): RuntimeElement {
  const figure = new RuntimeElement({
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": "20",
    "data-sphinx-source-end-line": "26",
  }, harness.windowState, 100, 80, "figure");
  harness.dispatchDocument("mouseover", { target: figure });
  harness.flushFrames(); // the hover follows the pointer once per frame
  return figure;
}

function editFigureButton(harness: RuntimeHarness): RuntimeElement | undefined {
  return harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-figure-edit") !== null);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-137#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-137#S2
test("T32: hovering a figure in edit mode shows Edit figure; outside edit mode it does not", () => {
  const off = createRuntimeHarness();
  hoverFigure(off);
  assert.equal(editFigureButton(off), undefined);
  const harness = createRuntimeHarness();
  harness.editModeButton.dispatch("click");
  const figure = hoverFigure(harness);
  const button = editFigureButton(harness)!;
  assert.ok(button);
  assert.equal(button.getAttribute("hidden"), null);
  assert.equal(button.parentElement, harness.body, "out of the content, which a patch replaces");
  let prevented = false;
  button.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, "a press does not move the focus");
  // Moving from the figure onto the button is not leaving the figure.
  harness.dispatchDocument("mouseout", { target: figure, relatedTarget: button });
  harness.flushFrames();
  assert.equal(button.getAttribute("hidden"), null);
  harness.dispatchDocument("mouseout", { target: figure, relatedTarget: harness.body });
  harness.flushFrames();
  assert.notEqual(button.getAttribute("hidden"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-105#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-137#S1
test("T32: Edit figure opens the block editor and, once the source arrives, the form", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "myst" });
  harness.editModeButton.dispatch("click");
  const figure = hoverFigure(harness);
  editFigureButton(harness)!.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  const open = harness.messages.at(-1)!;
  assert.equal(open.type, "previewEditOpen");
  assert.equal(open.line, 20);
  assert.equal(figure.getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(figurePanelOf(harness), undefined, "nothing before the source arrives");
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: open.editId,
    originalText: figureSource + "\n\n:::{figure} images/later.png\n:::\n",
  });
  assert.ok(figurePanelOf(harness), "the form opens with the editor");
  assert.equal(figureField(harness, "source").value, "images/chip.png");

});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-137#S1
test("T32: while the editor of a figure is open its Edit figure button is hidden", () => {
  const harness = createRuntimeHarness();
  harness.editModeButton.dispatch("click");
  const figure = hoverFigure(harness);
  assert.equal(editFigureButton(harness)!.getAttribute("hidden"), null);
  // A click on the figure itself opens its editor, without the form.
  harness.dispatchDocument("click", { target: figure, preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(harness.messages.at(-1)!.type, "previewEditOpen");
  assert.notEqual(editFigureButton(harness)!.getAttribute("hidden"), null, "gone as the editor opens");
  harness.dispatchDocument("mouseout", { target: figure, relatedTarget: harness.body });
  harness.flushFrames();
  harness.dispatchDocument("mouseover", { target: figure });
  harness.flushFrames();
  assert.notEqual(editFigureButton(harness)!.getAttribute("hidden"), null, "and a hover does not bring it back");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S1
// T34: the colour picker and the colour-code swatch in the real page script.
test("T34: the code swatch appears and disappears as the caret moves into and out of a colour code", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "Use #c00 or plain text";
  textarea.setSelectionRange(0, 0);
  textarea.dispatch("keyup", { key: "Home" });
  const swatch = paletteButton(harness, "colorCode");
  assert.equal(swatch.getAttribute("hidden"), "true");
  textarea.setSelectionRange(6, 6);
  textarea.dispatch("keyup", { key: "ArrowRight" });
  assert.equal(swatch.getAttribute("hidden"), null, "caret inside #c00");
  textarea.setSelectionRange(15, 15);
  textarea.dispatch("mouseup");
  assert.equal(swatch.getAttribute("hidden"), "true", "caret in plain text");
  textarea.value = "Use #c00 or #00f";
  textarea.setSelectionRange(16, 16);
  textarea.dispatch("input");
  assert.equal(swatch.getAttribute("hidden"), null, "typing next to a code shows it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S2
test("T34: the picker edits the text box as one undo step and keeps the editor open", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  const count = harness.messages.length;
  paletteButton(harness, "color").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "color");
  const swatches = allDescendants(menu).filter((e) => e.getAttribute("data-color-swatch") !== null);
  assert.equal(swatches.length, 16);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  swatches[0].dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, `say <span style="color:${swatches[0].getAttribute("data-color-swatch")}">foo</span> now`);
  assert.equal(calls.length, 1);
  assert.equal(paletteMenu(harness), undefined);
  assert.equal(harness.messages.length, count, "no commit");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd), "foo", "the text stays selected");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S1
test("the Colour button of the table cell editor opens the same picker", () => {
  const harness = createRuntimeHarness();
  openTableCellEditorForTab(harness);
  paletteButton(harness, "color").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "color");
  const count = (attribute: string): number =>
    allDescendants(menu).filter((element) => element.getAttribute(attribute) !== null).length;
  assert.deepEqual(
    [count("data-color-tab"), count("data-color-swatch"), count("data-color-hex"), count("data-color-remove")],
    [2, 16, 1, 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S3
test("T34: the hex field takes the focus without saving, and the code swatch replaces a code in place", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "Use #c00 here";
  textarea.setSelectionRange(6, 6);
  textarea.dispatch("keyup");
  paletteButton(harness, "colorCode").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  const field = allDescendants(menu).find((e) => e.getAttribute("data-color-hex") !== null)!;
  assert.equal(field.value, "#c00");
  textarea.dispatch("blur", { relatedTarget: field });
  assert.equal(harness.messages.some((message) => message.type === "previewEditSave" && message.final === true), false,
    "focus moved inside the frame");
  field.value = "#00ff88";
  field.dispatch("input");
  field.dispatch("keydown", { key: "Enter", preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, "Use #00ff88 here");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S4
test("Ctrl or Cmd with Enter in the emoji filter closes the picker and finishes the edit", () => {
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    stubExecCommand(harness, textarea);
    textarea.value = "typed text";
    textarea.dispatch("input");
    paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
    const field = allDescendants(paletteMenu(harness)!).find((e) => e.getAttribute("data-emoji-filter") !== null)!;
    field.dispatch("keydown", { key: "Enter", ...modifier, preventDefault: () => undefined, stopPropagation: () => undefined });
    assert.equal(paletteMenu(harness), undefined, "the picker is closed");
    assert.equal(textarea.value, "typed text", "no emoji is inserted");
    const saves = harness.messages.filter((message) => message.type === "previewEditSave" && message.final === true);
    assert.equal(saves.length, 1, "the edit is finished");
  }
});

// T35: the inline palette group merged into the table cell bar.
function cellBar(harness: RuntimeHarness): RuntimeElement {
  const bars = harness.createdElements.filter((element) =>
    element.getAttribute("data-sphinx-table-menu") === "true" && onPage(element));
  assert.equal(bars.length, 1, "one table bar is on the page");
  return bars[0]!;
}

/** The wrapper that holds the rule and the inline group: they wrap together. */
function cellGroupWrapper(harness: RuntimeHarness): RuntimeElement | undefined {
  // The fake DOM keeps the wrappers of earlier renders in the bar: the one that holds the group is
  // the current one.
  return cellBar(harness).childElements.filter((child) =>
    child.className === "sphinx-preview-table-menu-cell-group")
    .find((wrapper) => wrapper.childElements.some((child) => child.getAttribute("data-sphinx-edit-palette") === "cell"));
}

function cellGroup(harness: RuntimeHarness): RuntimeElement | undefined {
  return cellGroupWrapper(harness)?.childElements.find((child) =>
    child.getAttribute("data-sphinx-edit-palette") === "cell");
}

function openCellEditorWithPalette(platform?: string) {
  // The inline group was written for a workspace that stored the MyST palette mode.
  const harness = createRuntimeHarness(platform === undefined ? { initialPaletteMode: "myst" } : { platform, initialPaletteMode: "myst" });
  const opened = openTableCellEditorForTab(harness);
  const control = opened.input();
  const calls = stubExecCommand(harness, control);
  return { harness, ...opened, control, calls };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S3
test("a URL pasted in the text box of a table cell editor keeps the native paste", () => {
  const { control } = openCellEditorWithPalette();
  const before = control.value;
  const pasted = htmlPasteEvent("", "https://example.com/docs");
  control.dispatch("paste", pasted.event);
  assert.equal(pasted.wasPrevented(), false);
  assert.equal(control.value, before);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S6
test("T35: the cell bar keeps the table operations and adds the inline group after a separator", () => {
  const { harness } = openCellEditorWithPalette();
  const bar = cellBar(harness);
  assert.deepEqual(
    bar.childElements.filter((child) => child.tagName === "BUTTON")
      .map((button) => button.getAttribute("data-sphinx-table-operation")),
    ["Insert row before selected row", "Insert row after selected row", "Delete selected row",
      "Insert column before selected column", "Insert column after selected column",
      "Delete selected column", "Convert to list-table"],
  );
  const group = cellGroup(harness);
  assert.ok(group, "the inline group is inside the table bar");
  const wrapper = cellGroupWrapper(harness)!;
  const separator = wrapper.childElements.find((child) => child.getAttribute("role") === "separator");
  assert.ok(separator, "a separator inside the wrapper of the group, so it wraps with the group");
  assert.equal(wrapper.childElements.indexOf(separator) + 1, wrapper.childElements.indexOf(group));
  assert.equal(bar.childElements.some((child) => child.getAttribute("role") === "separator"), false);
  assert.equal(group.childElements.some((child) => child.tagName === "SELECT"), false, "no mode select");
  const ids = group.childElements.map((child) => child.getAttribute("data-edit-action"));
  for (const id of ["bold", "italic", "strikethrough", "link", "emoji", "color", "kbd", "sub", "sup"]) {
    assert.ok(ids.includes(id), id);
  }
  for (const id of ["heading", "quote", "rule", "table", "image", "codeFence", "alert", "todo", "details"]) {
    assert.equal(ids.includes(id), false, "block action " + id + " is not in a cell");
  }
  assert.equal(paletteOf(harness), undefined, "no separate palette bar");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S6
test("the cell formatting group holds the buttons of the mode and no mode select", () => {
  const gfm = ["bold", "color", "colorCode", "emoji", "inlineCode", "italic", "kbd", "link", "strikethrough"];
  for (const [mode, expected] of [["gfm", gfm], ["myst", [...gfm, "roleKbd", "sub", "sup"].sort()]] as const) {
    const harness = createRuntimeHarness({ initialPaletteMode: mode });
    openTableCellEditorForTab(harness);
    const group = cellGroup(harness)!;
    assert.deepEqual(group.childElements.map((child) => child.getAttribute("data-edit-action")).sort(), [...expected], mode);
    assert.equal(group.childElements.some((child) => child.tagName === "SELECT"), false, "no mode select");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S6
test("Key (MyST) pressed in a table cell wraps the selection in the kbd role", () => {
  const { harness, control, calls } = openCellEditorWithPalette();
  control.value = "press Ctrl now";
  control.setSelectionRange(6, 10);
  paletteButton(harness, "roleKbd").dispatch("click", { preventDefault: () => undefined });
  assert.equal(control.value, "press {kbd}`Ctrl` now");
  assert.equal(calls.length, 1);
});

test("T35: every inline cell button keeps the focus in the cell on mousedown", () => {
  const { harness } = openCellEditorWithPalette();
  const controls = cellGroup(harness)!.childElements.filter((child) =>
    child.getAttribute("data-edit-action") !== null);
  assert.ok(controls.length >= 9);
  for (const control of controls) {
    let prevented = false;
    control.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true, String(control.getAttribute("data-edit-action")));
  }
});

test("T35: Bold in a cell is one native edit, keeps the cell open and Enter still saves it", () => {
  const { harness, control, calls } = openCellEditorWithPalette();
  control.value = "say foo now";
  control.setSelectionRange(4, 7);
  const count = harness.messages.length;
  paletteButton(harness, "bold").dispatch("click", { preventDefault: () => undefined });
  assert.equal(control.value, "say **foo** now");
  assert.equal(calls.length, 1);
  assert.equal(harness.messages.length, count, "no commit");
  typeKey(control, "Enter");
  const save = harness.messages.at(-1);
  assert.equal(save?.type, "previewEditSave");
  assert.equal(save?.final, true);
  assert.match(String(save?.editedText), /\| say \*\*foo\*\* now \| y \|/u);
});

test("T35: the bold shortcut works in a cell and stays out of the browser", () => {
  const { control } = openCellEditorWithPalette();
  control.value = "foo";
  control.setSelectionRange(0, 3);
  let stopped = false;
  control.dispatch("keydown", {
    key: "b", code: "KeyB", ctrlKey: true,
    preventDefault: () => undefined, stopPropagation: () => { stopped = true; },
  });
  assert.equal(control.value, "**foo**");
  assert.equal(stopped, true);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S3
for (const [platform, init] of [
  [undefined, { ctrlKey: true }],
  ["MacIntel", { metaKey: true }],
] as const) {
  test(`T35: the inline code shortcut (${platform === undefined ? "Ctrl+E" : "Cmd+E"}) works in an open cell editor and stays out of the browser`, () => {
    const { harness, control } = openCellEditorWithPalette(platform);
    control.value = "say foo now";
    control.setSelectionRange(4, 7);
    const count = harness.messages.length;
    let stopped = false;
    let prevented = false;
    control.dispatch("keydown", {
      key: "e", code: "KeyE", ...init,
      preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; },
    });
    assert.equal(control.value, "say `foo` now");
    assert.equal(stopped, true, "the event is stopped");
    assert.equal(prevented, true, "its default is prevented");
    assert.equal(harness.messages.length, count, "no commit: the cell stays open");
  });
}

test("T35: block-only shortcuts do nothing in a cell", () => {
  const { control } = openCellEditorWithPalette();
  control.value = "foo";
  control.setSelectionRange(0, 3);
  control.dispatch("keydown", {
    key: "/", code: "Slash", ctrlKey: true, preventDefault: () => undefined, stopPropagation: () => undefined,
  });
  assert.equal(control.value, "foo", "the comment toggle is a block action");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-013#S2
// @tests_req SwRS-MDOKFSTUDIO-TABLE-013#S3
test("T35: link text and URL with a pipe are escaped and newlines become spaces in a cell", () => {
  const { harness, control } = openCellEditorWithPalette();
  control.value = "see a|b";
  control.setSelectionRange(4, 7);
  control.dispatch("keydown", {
    key: "k", code: "KeyK", ctrlKey: true,
    preventDefault: () => undefined, stopPropagation: () => undefined,
  });
  assert.ok(linkPanelOf(harness), "the link panel opens from the cell");
  assert.equal(linkField(harness, "text").value, "a|b");
  linkField(harness, "text").value = "a|b\nc";
  linkField(harness, "url").value = "https://x.org/?a|b";
  linkField(harness, "url").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(control.value, "see [a\\|b c](https://x.org/?a\\|b)");
  assert.equal(control.selectionStart, control.value.length, "caret after the link");
  assert.equal(linkPanelOf(harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-013#S4
test("T35: already escaped pipes stay single and a colour span escapes its pipes", () => {
  const { harness, control } = openCellEditorWithPalette();
  control.value = "x a\\|b y";
  control.setSelectionRange(2, 6);
  paletteButton(harness, "bold").dispatch("click", { preventDefault: () => undefined });
  assert.equal(control.value, "x **a\\|b** y");
  control.value = "foo";
  control.setSelectionRange(0, 3);
  paletteButton(harness, "color").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  const swatch = allDescendants(menu).find((e) => e.getAttribute("data-color-swatch") !== null)!;
  swatch.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.match(control.value, /^<span style="color:#[0-9a-f]+">foo<\/span>$/u);
  control.value = "a|b";
  control.setSelectionRange(0, 3);
  paletteButton(harness, "color").dispatch("click", { preventDefault: () => undefined });
  const again = allDescendants(paletteMenu(harness)!).find((e) => e.getAttribute("data-color-swatch") !== null)!;
  again.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.match(control.value, /^<span style="color:#[0-9a-f]+">a\\\|b<\/span>$/u, "the colour from the bar escapes");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-006#S4
// @tests_req SwRS-MDOKFSTUDIO-TABLE-006#S6
test("T35: a popover opened from the cell bar keeps the editor open, outside focus still commits", () => {
  const { harness, control } = openCellEditorWithPalette();
  control.value = "foo";
  control.dispatch("input");
  control.setSelectionRange(0, 3);
  paletteButton(harness, "emoji").dispatch("click", { preventDefault: () => undefined });
  const menu = paletteMenu(harness)!;
  assert.ok(menu, "the emoji picker opens");
  assert.equal(cellBar(harness).childElements.includes(cellGroupWrapper(harness)!), true);
  const filter = allDescendants(menu).find((e) => e.tagName === "INPUT")!;
  const doc = harness.document as unknown as { activeElement?: unknown };
  doc.activeElement = filter;
  control.dispatch("blur", { relatedTarget: filter });
  harness.flushTimers();
  assert.equal(harness.messages.some((m) => m.final === true), false, "focus moved into the bar");
  doc.activeElement = undefined;
  filter.dispatch("blur", { relatedTarget: null });
  harness.flushTimers();
  assert.equal(harness.messages.at(-1)?.final, true, "focus left to nowhere: the cell commits");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S2
test("T35: the link panel opened from the cell keeps the editor open and clicking outside commits", () => {
  const { harness, control } = openCellEditorWithPalette();
  control.value = "foo";
  control.dispatch("input");
  control.setSelectionRange(0, 3);
  paletteButton(harness, "link").dispatch("click", { preventDefault: () => undefined });
  const panel = linkPanelOf(harness)!;
  assert.ok(panel);
  // It sits inside the table bar, under its buttons.
  const bar = cellBar(harness);
  assert.ok(allDescendants(bar).includes(panel), "inside the table bar");
  assert.equal(bar.childElements.at(-1), panel, "under the buttons");
  const doc = harness.document as unknown as { activeElement?: unknown };
  doc.activeElement = linkField(harness, "url");
  control.dispatch("blur", { relatedTarget: linkField(harness, "url") });
  harness.flushTimers();
  assert.equal(harness.messages.some((m) => m.final === true), false);
  doc.activeElement = undefined;
  linkField(harness, "url").dispatch("blur", { relatedTarget: null });
  harness.flushTimers();
  assert.equal(harness.messages.at(-1)?.final, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S4
test("the link panel of a link with a title keeps the title and replaces the whole link in one step", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  textarea.value = 'see [docs](https://example.org "Site") now';
  textarea.setSelectionRange(7, 7);
  paletteButton(harness, "link").dispatch("click", { preventDefault: () => undefined });
  assert.equal(linkField(harness, "text").value, "docs");
  assert.equal(linkField(harness, "url").value, "https://example.org");
  linkField(harness, "url").value = "https://new.org";
  linkField(harness, "url").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(textarea.value, 'see [docs](https://new.org "Site") now');
  assert.equal(textarea.selectionStart, 'see [docs](https://new.org "Site")'.length, "the caret is after the link");
  assert.equal(textarea.selectionEnd, textarea.selectionStart);
  assert.equal(calls.length, 1, "one undo step restores it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S5
test("a reference-style link of each form opens prefilled and becomes an inline link", () => {
  for (const [form, text] of [["[docs][d]", "docs"], ["[d][]", "d"], ["[d]", "d"]]) {
    const harness = createRuntimeHarness();
    const textarea = openBlockEditorWithSource(harness);
    stubExecCommand(harness, textarea);
    textarea.value = "see " + form + "\n\n[d]: https://example.org";
    textarea.setSelectionRange(6, 6);
    paletteButton(harness, "link").dispatch("click", { preventDefault: () => undefined });
    assert.equal(linkField(harness, "text").value, text, form);
    assert.equal(linkField(harness, "url").value, "https://example.org", form);
    const insert = allDescendants(linkPanelOf(harness)!).find((e) => e.getAttribute("data-link-action") === "insert")!;
    insert.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
    assert.equal(textarea.value, "see [" + text + "](https://example.org)\n\n[d]: https://example.org", form);
  }
});

test("T35: table operations keep the inline group in the rebuilt bar", () => {
  const { harness } = openCellEditorWithPalette();
  const group = cellGroup(harness)!;
  harness.createdElements.filter((element) =>
    element.getAttribute("aria-label") === "Insert row after selected row").at(-1)?.dispatch("click");
  // The fake DOM does not empty a parent on `textContent = ""`, so check identity, not counts.
  assert.equal(cellGroup(harness), group, "the same group is moved into the rebuilt bar");
  assert.equal(group.parentElement?.parentElement, cellBar(harness));
  assert.equal(group.removed, false);
});

/** True when neither `element` nor an element above it was removed. */
function onPage(element: RuntimeElement): boolean {
  for (let node: RuntimeElement | undefined = element; node; node = node.parentElement) {
    if (node.removed) return false;
  }
  return true;
}

// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S6
// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S7
test("T35: the cell group leaves with the editor", () => {
  const { harness, control, input, cells, click } = openCellEditorWithPalette();
  const bar = cellBar(harness);
  const group = cellGroup(harness)!;
  const stillThere = (move: string): void => {
    assert.equal(cellBar(harness), bar, move + " keeps the bar");
    assert.equal(cellGroup(harness), group, move + " keeps the group with the editor");
    assert.equal(onPage(group), true, move);
  };
  control.dispatch("keydown", { key: "Tab", preventDefault: () => undefined });
  assert.equal(cellEditorOf(harness).parentElement, cells[1]![1], "Tab moves the editor");
  stillThere("a move by Tab");
  click(cells[2][0]!);
  assert.equal(cellEditorOf(harness).parentElement, cells[2]![0], "the click moves the editor");
  stillThere("a move by a click");
  input().dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  const left = (name: string, value: string): RuntimeElement[] => harness.createdElements
    .filter((element) => element.getAttribute(name) === value && onPage(element));
  assert.deepEqual(left("data-sphinx-table-menu", "true"), [], "no table bar is left");
  assert.deepEqual(left("data-sphinx-edit-palette", "cell"), [], "no cell group is left");
});

function pasteEvent(items: Array<Record<string, unknown>>, text = "") {
  let prevented = false;
  return {
    event: {
      clipboardData: { getData: (type: string) => (type === "text/plain" ? text : ""), items },
      preventDefault: () => { prevented = true; },
    },
    wasPrevented: () => prevented,
  };
}

function imageItem(type = "image/png", size = 8): Record<string, unknown> {
  const file = { type, size, dataUrl: "data:" + type + ";base64,aGVsbG8=" };
  return { kind: "file", type, getAsFile: () => file };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S1
test("T38: pasting an image posts it to the host with the selection remembered", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "See  here";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  const paste = pasteEvent([imageItem()]);
  textarea.dispatch("paste", paste.event);
  assert.equal(paste.wasPrevented(), true);
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewPasteImage");
  assert.equal(request.mime, "image/png");
  assert.equal(request.dataBase64, "aGVsbG8=");
  assert.equal(typeof request.editId, "string");
  const status = harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null);
  assert.equal(status?.textContent, "Saving image…");
  harness.dispatchMessage({ type: "previewPasteImageResult", editId: request.editId, ok: true, fileName: "image.png" });
  // CR 050: the image is a paragraph of its own; the spaces around the caret go with the breaks.
  assert.equal(textarea.value, "See\n\n![image.png](image.png)\n\nhere");
  assert.equal(textarea.value.slice(textarea.selectionStart, textarea.selectionEnd), "image.png");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S2
test("T38: text on the clipboard wins over an image, and other items are ignored", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  const both = pasteEvent([imageItem()], "some text");
  textarea.dispatch("paste", both.event);
  assert.equal(both.wasPrevented(), false, "the native text paste stays");
  const svg = pasteEvent([imageItem("image/svg+xml")]);
  textarea.dispatch("paste", svg.event);
  assert.equal(svg.wasPrevented(), false, "SVG is not an allowed type");
  const none = pasteEvent([]);
  textarea.dispatch("paste", none.event);
  assert.equal(none.wasPrevented(), false);
  assert.equal(harness.messages.length, before, "nothing was posted");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-111#S2
test("T38: an image over 10 MB is refused in the editor without a message to the host", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  const paste = pasteEvent([imageItem("image/png", 10 * 1024 * 1024 + 1)]);
  textarea.dispatch("paste", paste.event);
  assert.equal(paste.wasPrevented(), true);
  assert.equal(harness.messages.length, before);
  const status = harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null);
  assert.equal(status?.textContent, "The image is larger than 10 MB and was not pasted.");
  assert.match(String(status?.textContent), /larger than 10 MB/u);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S9
test("T38: a reply for another edit is ignored and a refusal shows its reason", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "See ";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  textarea.dispatch("paste", pasteEvent([imageItem()]).event);
  const request = harness.messages.at(-1)!;
  harness.dispatchMessage({ type: "previewPasteImageResult", editId: "other-edit", ok: true, fileName: "image.png" });
  assert.equal(textarea.value, "See ");
  harness.dispatchMessage({ type: "previewPasteImageResult", editId: request.editId, ok: false, reason: "Save the document before pasting an image." });
  assert.equal(textarea.value, "See ");
  const status = harness.createdElements.find((element) => element.getAttribute("data-sphinx-preview-edit-status") !== null);
  assert.equal(status?.textContent, "Save the document before pasting an image.");
});

function htmlPasteEvent(html: string, text = "") {
  let prevented = false;
  return {
    event: {
      clipboardData: {
        getData: (type: string) => (type === "text/html" ? html : type === "text/plain" ? text : ""),
        items: [],
      },
      preventDefault: () => { prevented = true; },
    },
    wasPrevented: () => prevented,
  };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S1
test("T1: pasting rich text asks the host for Markdown and inserts the answer over the selection", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "See  here";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 4;
  const paste = htmlPasteEvent("<b>bold</b>", "bold");
  textarea.dispatch("paste", paste.event);
  assert.equal(paste.wasPrevented(), true);
  const request = harness.messages.at(-1)!;
  assert.equal(request.type, "previewPasteHtml");
  assert.equal(request.html, "<b>bold</b>");
  assert.equal(textarea.value, "See  here", "nothing is inserted before the answer");
  harness.dispatchMessage({ type: "previewPasteHtmlResult", editId: request.editId, ok: true, markdown: "**bold**" });
  assert.equal(textarea.value, "See **bold** here");
  assert.equal(textarea.selectionStart, 12);
  assert.equal(textarea.selectionEnd, 12);
});

test("T1: a failed or empty conversion inserts the plain text of the clipboard", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "A: ";
  textarea.selectionStart = 3;
  textarea.selectionEnd = 3;
  textarea.dispatch("paste", htmlPasteEvent("<b>x</b>", "plain x").event);
  harness.dispatchMessage({ type: "previewPasteHtmlResult", editId: harness.messages.at(-1)!.editId, ok: false, reason: "boom" });
  assert.equal(textarea.value, "A: plain x");
});

test("T1: Cmd+Shift+V, an image paste and a clipboard without HTML stay untouched", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  textarea.dispatch("keydown", { key: "v", shiftKey: true, metaKey: true });
  const plain = htmlPasteEvent("<b>bold</b>", "bold");
  textarea.dispatch("paste", plain.event);
  assert.equal(plain.wasPrevented(), false, "paste as plain text stays native");
  const next = htmlPasteEvent("<b>bold</b>", "bold");
  textarea.dispatch("paste", next.event);
  assert.equal(next.wasPrevented(), true, "the next ordinary paste is converted again");
  const before2 = harness.messages.length;
  const noHtml = htmlPasteEvent("", "text only");
  textarea.dispatch("paste", noHtml.event);
  assert.equal(noHtml.wasPrevented(), false);
  assert.equal(harness.messages.length, before2);
  assert.equal(before2, before + 1);
  const image = pasteEvent([imageItem()]);
  textarea.dispatch("paste", image.event);
  assert.equal(harness.messages.at(-1)!.type, "previewPasteImage");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S2
test("CR 145: a pasted URL makes a link over a selection, an autolink alone and an image for a picture", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  const before = harness.messages.length;
  textarea.value = "See the docs here";
  textarea.selectionStart = 4;
  textarea.selectionEnd = 12;
  const link = htmlPasteEvent("", "https://example.com/docs");
  textarea.dispatch("paste", link.event);
  assert.equal(link.wasPrevented(), true);
  assert.equal(textarea.value, "See [the docs](https://example.com/docs) here");
  assert.equal(textarea.selectionStart, textarea.selectionEnd);
  assert.equal(textarea.selectionStart, 4 + "[the docs](https://example.com/docs)".length);
  textarea.value = "A  B";
  textarea.selectionStart = 2;
  textarea.selectionEnd = 2;
  textarea.dispatch("paste", htmlPasteEvent("", "https://example.com/").event);
  assert.equal(textarea.value, "A <https://example.com/> B");
  textarea.value = "";
  textarea.selectionStart = 0;
  textarea.selectionEnd = 0;
  textarea.dispatch("paste", htmlPasteEvent("", "https://example.com/logo.svg").event);
  assert.equal(textarea.value, "![](https://example.com/logo.svg)");
  assert.equal(harness.messages.length, before, "no host request: the conversion is local");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-122#S3
test("CR 145: Ctrl+Shift+V, other schemes, other text and rich text keep their own paste", () => {
  const harness = createRuntimeHarness();
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "word";
  textarea.selectionStart = 0;
  textarea.selectionEnd = 4;
  textarea.dispatch("keydown", { key: "v", shiftKey: true, ctrlKey: true });
  const raw = htmlPasteEvent("", "https://example.com/");
  textarea.dispatch("paste", raw.event);
  assert.equal(raw.wasPrevented(), false, "paste as plain text stays native");
  for (const text of ["javascript:alert(1)", "two words", "ftp://x.org/a"]) {
    const other = htmlPasteEvent("", text);
    textarea.dispatch("paste", other.event);
    assert.equal(other.wasPrevented(), false, text);
  }
  assert.equal(textarea.value, "word");
  const rich = htmlPasteEvent("<a href='https://example.com/'>x</a>", "https://example.com/");
  textarea.dispatch("paste", rich.event);
  assert.equal(harness.messages.at(-1)!.type, "previewPasteHtml", "rich text still goes to the host");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-074#S1
test("the Table of contents button writes [TOC] set apart after the paragraph, the caret after it", () => {
  const harness = createRuntimeHarness({ initialPaletteMode: "gfm" });
  const textarea = openBlockEditorWithSource(harness);
  textarea.value = "one two\n\nthree";
  textarea.selectionStart = textarea.selectionEnd = 3;
  paletteButton(harness, "toc").dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(textarea.value, "one two\n\n[TOC]\n\nthree");
  assert.equal(textarea.selectionStart, "one two\n\n[TOC]".length);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("Subscript, Superscript, Key and Inline code work in a table cell editor; Strikethrough has no shortcut", () => {
  const written = { sub: "{sub}`2`", sup: "{sup}`2`", kbd: "<kbd>2</kbd>", inlineCode: "`2`" };
  for (const [id, expected] of Object.entries(written)) {
    const { harness, control } = openCellEditorWithPalette();
    control.value = "H 2 O";
    control.setSelectionRange(2, 3);
    paletteButton(harness, id).dispatch("click", { preventDefault: () => undefined });
    assert.equal(control.value, "H " + expected + " O", id);
  }
  const { harness } = openCellEditorWithPalette();
  assert.doesNotMatch(String(paletteButton(harness, "strikethrough").getAttribute("title")), /Ctrl|Cmd|⌘/u);
});
