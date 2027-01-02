import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { checkFrontmatterCandidate, planFrontmatterSave } from "../../src/core/edits/frontmatterEdit";
import { analyzeFrontmatter } from "../../src/core/frontmatter/okfFrontmatter";
import { renderPropertiesTable } from "../../src/core/frontmatter/propertiesTable";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { createRuntimeHarness, RuntimeElement } from "./runtimeHarness";
import {
  frontmatterSaves,
  openBlockEditorWithSource,
  openFrontmatterValueEditor,
  openTextFieldEditor,
  patchMessage,
  t21ClickEvent,
  propertiesMessage,
  cellMarkup,
} from "./runtimeTestSupport";

/**
 * Page-side behaviour of the frontmatter editors (features/frontmatter*.ts) that the neighbouring
 * runtimeFrontmatter*.test.ts files do not assert: guards between editors, native inputs, the
 * refusals shown in the editor, and the pin fields of a save.
 */

const click = (target: RuntimeElement) => ({
  target,
  preventDefault: () => undefined,
  stopPropagation: () => undefined,
});

/** The status paragraph of the open field editor. */
function editorStatus(harness: ReturnType<typeof createRuntimeHarness>): RuntimeElement {
  const status = harness.createdElements.filter((element) =>
    element.tagName === "P" && element.getAttribute("role") === "status").at(-1);
  assert.ok(status);
  return status;
}

function openKeyEditor(harness: ReturnType<typeof createRuntimeHarness>): RuntimeElement {
  harness.dispatchDocument("click", click(harness.frontmatterNameCell));
  const input = harness.createdElements.find((element) =>
    element.getAttribute("aria-label") === "Frontmatter key lifecycle");
  assert.ok(input);
  return input;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S7
test("an open field editor blocks the key editor and a second value editor; a block editor blocks the field editor", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  openFrontmatterValueEditor(harness);
  const selects = (): number => harness.createdElements.filter((element) =>
    element.tagName === "SELECT" && element.getAttribute("aria-label") === "Frontmatter lifecycle").length;
  assert.equal(selects(), 1);
  harness.dispatchDocument("click", click(harness.frontmatterNameCell));
  harness.dispatchDocument("click", click(harness.frontmatterValueCell));
  assert.equal(selects(), 1, "no second value editor");
  assert.equal(harness.createdElements.some((element) =>
    element.getAttribute("aria-label") === "Frontmatter key lifecycle"), false, "no key editor");

  const withBlock = createRuntimeHarness({ mapFrontmatter: true });
  openBlockEditorWithSource(withBlock);
  withBlock.dispatchDocument("click", click(withBlock.frontmatterValueCell));
  withBlock.dispatchDocument("click", click(withBlock.frontmatterNameCell));
  assert.equal(withBlock.createdElements.some((element) =>
    element.getAttribute("aria-label") === "Frontmatter lifecycle"), false);
  assert.equal(withBlock.createdElements.some((element) =>
    element.getAttribute("aria-label") === "Frontmatter key lifecycle"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-024#S3
test("number, date and time fields get native inputs; a date-time field stays a text input", () => {
  const expectations: Array<[string, string, string, string | undefined]> = [
    ["number", "3", "3", "number"],
    ["date", '"2026-01-02"', "2026-01-02", "date"],
    ["time", '"10:30"', "10:30", "time"],
    ["date-time", '"2026-01-02T10:30:00Z"', "2026-01-02T10:30:00Z", "text"],
  ];
  for (const [fieldType, raw, shown, inputType] of expectations) {
    const harness = createRuntimeHarness({
      mapFrontmatter: true,
      frontmatterRowAttributes: { "data-okf-type": fieldType, "data-okf-value": raw, "data-okf-value-yaml": shown + "\n" },
    });
    openFrontmatterValueEditor(harness);
    const input = harness.createdElements.find((element) => element.tagName === "INPUT");
    assert.ok(input, fieldType);
    assert.equal(input.type, inputType, fieldType);
    assert.equal(input.value, shown, fieldType);
    assert.equal(input.step === "any", fieldType === "number", fieldType);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S7
// @tests_req SwRS-MDOKFSTUDIO-FM-028#S11
test("turning edit mode off closes a field editor without a save but saves a changed block editor", () => {
  const { harness, textarea } = openTextFieldEditor("original");
  textarea.value = "typed and not saved";
  harness.editModeButton.dispatch("click");
  assert.equal(frontmatterSaves(harness).length, 0);
  assert.equal(harness.frontmatterValueDisplay.getAttribute("hidden"), null, "the value shows again");
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-editing"), null);

  const block = createRuntimeHarness();
  const control = openBlockEditorWithSource(block);
  control.value = "Second paragraph, edited.\n";
  control.dispatch("input");
  block.editModeButton.dispatch("click");
  const saves = block.messages.filter((message) => message.type === "previewEditSave");
  assert.equal(saves.length, 1, "the block editor saves its text");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-024#S5
test("the number input carries no schema limits and a value out of range is refused at save time", () => {
  const harness = createRuntimeHarness({
    mapFrontmatter: true,
    frontmatterRowAttributes: {
      "data-okf-type": "number", "data-okf-value": "5", "data-okf-value-yaml": "5\n",
      "data-okf-minimum": "0", "data-okf-maximum": "10",
    },
  });
  openFrontmatterValueEditor(harness);
  const input = harness.createdElements.find((element) => element.tagName === "INPUT");
  assert.ok(input);
  assert.equal(input.getAttribute("min"), null);
  assert.equal(input.getAttribute("max"), null);
  assert.equal(input.step, "any");
  input.value = "11";
  input.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  const save = frontmatterSaves(harness).at(-1);
  assert.equal(save?.fieldValue, 11, "the page posts the out-of-range value");

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "fmtable-req-050-"));
  try {
    fs.mkdirSync(path.join(root, "_schema"));
    fs.writeFileSync(path.join(root, "_schema", "gauge.schema.yaml"), [
      "type: object",
      "properties:",
      "  type: { const: gauge }",
      "  level: { type: number, minimum: 0, maximum: 10 }",
      "  code: { type: string, minLength: 2, maxLength: 3, pattern: '^[0-9]+$' }",
      "required: [type]",
    ].join("\n"));
    const source = "---\ntype: gauge\nlevel: 5\n---\nBody\n";
    const file = path.join(root, "doc.md");
    fs.writeFileSync(file, source);
    const options = { schemaFiles: nodeSchemaFiles, filePath: file, stopDir: root, strictAdditionalProperties: false };
    const before = analyzeFrontmatter({ ...options, sourceText: source });
    assert.equal(before.schemaFound, true);
    const plan = planFrontmatterSave(source, before, { fieldName: "level", fieldValue: 11 });
    assert.ok(!("error" in plan));
    const candidate = analyzeFrontmatter({ ...options, sourceText: plan.candidateSource });
    const refusal = checkFrontmatterCandidate(plan, candidate, before);
    assert.ok(refusal && refusal.error.startsWith("Schema validation failed: "), JSON.stringify(refusal));
    // Nor do the length and pattern limits of a text field reach the table, or its text box.
    const coded = analyzeFrontmatter({ ...options, sourceText: "---\ntype: gauge\ncode: '12'\n---\nBody\n" });
    assert.match(renderPropertiesTable(coded, true), /data-okf-field="code"/u);
    assert.doesNotMatch(renderPropertiesTable(coded, true), /(?:min|max)length|data-okf-pattern|\spattern=/iu);
    const text = openTextFieldEditor("12");
    for (const limit of ["minlength", "maxlength", "pattern"]) assert.equal(text.textarea.getAttribute(limit), null, limit);
    text.textarea.value = "not a code";
    text.textarea.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
    assert.equal(frontmatterSaves(text.harness).at(-1)?.fieldValue, "not a code", "the page posts it as typed");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-003#S2
test("undo and redo keys in a field editor stop at the control, in the value and the key editor", () => {
  const { harness, textarea } = openTextFieldEditor("text");
  const stopped: string[] = [];
  const press = (control: RuntimeElement, key: string, extra: Record<string, unknown>): void => {
    control.dispatch("keydown", {
      key,
      preventDefault: () => undefined,
      stopPropagation: () => stopped.push(key),
      ...extra,
    });
  };
  press(textarea, "z", { metaKey: true });
  press(textarea, "y", { ctrlKey: true });
  assert.deepEqual(stopped, ["z", "y"]);
  press(textarea, "a", { metaKey: true });
  assert.deepEqual(stopped, ["z", "y"], "other keys are not stopped");

  const keyHarness = createRuntimeHarness({ mapFrontmatter: true });
  keyHarness.editModeButton.dispatch("click");
  const keyInput = openKeyEditor(keyHarness);
  const keyStopped: string[] = [];
  keyInput.dispatch("keydown", {
    key: "Z", metaKey: true, preventDefault: () => undefined, stopPropagation: () => keyStopped.push("Z"),
  });
  assert.deepEqual(keyStopped, ["Z"]);
  assert.equal(harness.messages.some((message) => message.type === "previewFrontmatterSave"), false);
});

/** Opens the raw YAML box of a field the properties table shows as YAML (nested block, no schema). */
function openRawYamlField(options: { platform?: string } = {}): {
  harness: ReturnType<typeof createRuntimeHarness>;
  textarea: RuntimeElement;
} {
  const harness = createRuntimeHarness(options.platform === undefined ? {} : { platform: options.platform });
  harness.frontmatterRow.setAttribute("data-okf-schema-found", "false");
  harness.frontmatterRow.setAttribute("data-okf-type", "unknown");
  harness.frontmatterRow.setAttribute("data-okf-value", '{"owner":"platform","labels":["alpha"]}');
  harness.frontmatterRow.setAttribute("data-okf-value-yaml", "owner: platform\nlabels:\n  - alpha\n");
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", click(harness.frontmatterValueCell));
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  assert.equal(textarea.value, "owner: platform\nlabels:\n  - alpha\n", "the raw YAML box");
  return { harness, textarea };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S6
test("Ctrl+Z in the raw YAML box is cancelled, stopped, and applied as one native undo", () => {
  const { harness, textarea } = openRawYamlField();
  const calls: string[] = [];
  harness.document.execCommand = (command: string): boolean => { calls.push("exec:" + command); return true; };
  textarea.dispatch("keydown", {
    key: "z",
    keyCode: 90,
    ctrlKey: true,
    target: textarea,
    preventDefault: () => calls.push("preventDefault"),
    stopPropagation: () => calls.push("stopPropagation"),
  });
  assert.deepEqual(calls.filter((call) => call !== "stopPropagation" && call !== "preventDefault"), ["exec:undo"]);
  assert.equal(calls.includes("preventDefault"), true);
  assert.equal(calls.includes("stopPropagation"), true);
  assert.equal(frontmatterSaves(harness).length, 0, "no save, no document undo");
});

/** Presses a key on `control`; the page's own record of what it cancelled, stopped and ran. */
function pressUndoKey(
  harness: ReturnType<typeof createRuntimeHarness>,
  control: RuntimeElement,
  init: Record<string, unknown>,
): { prevented: number; stopped: number; commands: string[] } {
  const record = { prevented: 0, stopped: 0, commands: [] as string[] };
  harness.document.execCommand = (command: string): boolean => { record.commands.push(command); return true; };
  control.dispatch("keydown", {
    target: control,
    ...init,
    preventDefault: () => { record.prevented += 1; },
    stopPropagation: () => { record.stopped += 1; },
  });
  return record;
}

const ctrlZ = { key: "z", keyCode: 90, ctrlKey: true };

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-EDIT-015#S6
test("redo keys, Cmd+Y on macOS and an IME composition in the raw YAML box", () => {
  const linux = openRawYamlField();
  const press = (init: Record<string, unknown>) => pressUndoKey(linux.harness, linux.textarea, init);
  assert.deepEqual(press({ key: "Z", keyCode: 90, ctrlKey: true, shiftKey: true }).commands, ["redo"]);
  assert.deepEqual(press({ key: "y", keyCode: 89, ctrlKey: true }).commands, ["redo"]);
  assert.deepEqual(press({ ...ctrlZ, isComposing: true }).commands, [], "no command during a composition");
  assert.equal(press({ ...ctrlZ, isComposing: true }).stopped, 1, "the key still stays in the field");
  assert.deepEqual(press({ key: "z", keyCode: 90, metaKey: true }).commands, [], "Cmd is not the primary key here");

  const mac = openRawYamlField({ platform: "MacIntel" });
  const macPress = (init: Record<string, unknown>) => pressUndoKey(mac.harness, mac.textarea, init);
  const undo = macPress({ key: "z", keyCode: 90, metaKey: true });
  assert.deepEqual([undo.commands, undo.prevented, undo.stopped], [["undo"], 1, 1]);
  assert.deepEqual(macPress({ key: "Z", keyCode: 90, metaKey: true, shiftKey: true }).commands, ["redo"]);
  const cmdY = macPress({ key: "y", keyCode: 89, metaKey: true });
  assert.deepEqual([cmdY.commands, cmdY.prevented, cmdY.stopped], [[], 0, 1], "Cmd+Y: stopped, no command");
  assert.deepEqual(macPress({ key: "z", keyCode: 90, ctrlKey: true }).commands, [], "Ctrl is not the primary key on macOS");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
test("with nothing to undo the key changes nothing and still stays in the field", () => {
  const { harness, textarea } = openRawYamlField();
  harness.document.execCommand = (): boolean => false;
  let stopped = 0;
  textarea.dispatch("keydown", {
    target: textarea, ...ctrlZ, preventDefault: () => undefined, stopPropagation: () => { stopped += 1; },
  });
  assert.equal(stopped, 1);
  assert.equal(textarea.value, "owner: platform\nlabels:\n  - alpha\n");
  assert.equal(frontmatterSaves(harness).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
test("undo applies in the text, number and date inputs of a value, and a select only stops the key", () => {
  for (const [fieldType, raw, shown] of [["number", "3", "3"], ["date", '"2026-01-02"', "2026-01-02"], ["date-time", '"2026-01-02T10:30:00Z"', "2026-01-02T10:30:00Z"]]) {
    const harness = createRuntimeHarness({
      mapFrontmatter: true,
      frontmatterRowAttributes: { "data-okf-type": fieldType!, "data-okf-value": raw!, "data-okf-value-yaml": shown + "\n" },
    });
    openFrontmatterValueEditor(harness);
    const input = harness.createdElements.find((element) => element.tagName === "INPUT");
    assert.ok(input, fieldType);
    const record = pressUndoKey(harness, input, ctrlZ);
    assert.deepEqual([record.commands, record.prevented, record.stopped], [["undo"], 1, 1], fieldType);
  }
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  openFrontmatterValueEditor(harness);
  const select = harness.createdElements.find((element) => element.tagName === "SELECT");
  assert.ok(select);
  const record = pressUndoKey(harness, select, ctrlZ);
  assert.deepEqual([record.commands, record.stopped], [[], 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
test("undo applies in the key editor input, a list item input and both add-field inputs", () => {
  const keyHarness = createRuntimeHarness({ mapFrontmatter: true });
  keyHarness.editModeButton.dispatch("click");
  const keyInput = openKeyEditor(keyHarness);
  assert.deepEqual(pressUndoKey(keyHarness, keyInput, ctrlZ).commands, ["undo"], "key editor");

  const listHarness = createRuntimeHarness();
  listHarness.frontmatterRow.setAttribute("data-okf-type", "list");
  listHarness.frontmatterRow.setAttribute("data-okf-value", '["one","two"]');
  listHarness.frontmatterRow.setAttribute("data-okf-value-yaml", "- one\n- two\n");
  listHarness.editModeButton.dispatch("click");
  listHarness.dispatchDocument("click", click(listHarness.frontmatterValueCell));
  const itemList = listHarness.createdElements.find((element) => element.className === "okf-list-editor-items");
  const item = itemList?.childElements[0]?.querySelector("[data-okf-list-item-input]");
  assert.ok(item);
  const listRecord = pressUndoKey(listHarness, item, ctrlZ);
  assert.deepEqual([listRecord.commands, listRecord.prevented, listRecord.stopped], [["undo"], 1, 1], "list item");

  const freeHarness = createRuntimeHarness();
  freeHarness.frontmatterRow.closest("[data-okf-properties]")?.setAttribute("data-okf-available-fields", "[]");
  freeHarness.editModeButton.dispatch("click");
  freeHarness.dispatchDocument("click", click(freeHarness.frontmatterValueCell));
  const nameInput = freeHarness.createdElements.find((element) =>
    element.getAttribute("aria-label") === "Frontmatter field to add");
  assert.ok(nameInput);
  assert.equal(nameInput.tagName, "INPUT");
  const nameRecord = pressUndoKey(freeHarness, nameInput, ctrlZ);
  assert.deepEqual([nameRecord.commands, nameRecord.prevented, nameRecord.stopped], [["undo"], 1, 1], "New field name");

  const schemaHarness = createRuntimeHarness({ mapFrontmatter: true });
  schemaHarness.editModeButton.dispatch("click");
  schemaHarness.dispatchDocument("click", click(schemaHarness.frontmatterValueCell));
  const picker = schemaHarness.createdElements.find((element) =>
    element.getAttribute("aria-label") === "Frontmatter field to add");
  assert.ok(picker);
  picker.value = "__custom__";
  picker.dispatch("change");
  const custom = schemaHarness.createdElements.find((element) => element.getAttribute("data-okf-custom-key") === "true");
  assert.ok(custom);
  const customRecord = pressUndoKey(schemaHarness, custom, ctrlZ);
  assert.deepEqual([customRecord.commands, customRecord.prevented, customRecord.stopped], [["undo"], 1, 1], "custom key");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-035#S2
test("a field save carries the source line and viewport top of the properties section", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  harness.frontmatterProperties.rectProvider = () => ({ top: 120, height: 60, bottom: 180 });
  harness.frontmatterRow.rectProvider = () => ({ top: 400, height: 30, bottom: 430 });
  harness.frontmatterValueCell.rectProvider = () => ({ top: 400, height: 30, bottom: 430 });
  openFrontmatterValueEditor(harness);
  const select = harness.createdElements.find((element) => element.tagName === "SELECT");
  assert.ok(select);
  select.value = "active";
  select.dispatch("change");
  select.dispatch("blur");
  const save = frontmatterSaves(harness).at(-1);
  assert.equal(save?.fieldValue, "active");
  assert.equal(save?.pinLine, 1);
  assert.equal(save?.pinViewportTop, 120, "the section top, not the row top");

  const empty = createRuntimeHarness({ mapFrontmatter: true });
  empty.frontmatterProperties.rectProvider = () => ({ top: 0, height: 0, bottom: 0 });
  openFrontmatterValueEditor(empty);
  const emptySelect = empty.createdElements.find((element) => element.tagName === "SELECT");
  assert.ok(emptySelect);
  emptySelect.value = "active";
  emptySelect.dispatch("blur");
  const emptySave = frontmatterSaves(empty).at(-1);
  assert.equal(emptySave?.fieldValue, "active");
  assert.equal(emptySave?.pinLine, undefined);
  assert.equal(emptySave?.pinViewportTop, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("Refresh is refused with a message while a field editor is open and works once it is closed", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  openFrontmatterValueEditor(harness);
  assert.equal(harness.refreshButton.disabled, true);
  const before = harness.messages.length;
  harness.refreshButton.dispatch("click");
  assert.equal(harness.messages.slice(before).some((message) => message.type === "previewRefresh"), false);
  assert.equal(editorStatus(harness).textContent, "Save or cancel this edit before refreshing.");

  const select = harness.createdElements.find((element) => element.tagName === "SELECT");
  assert.ok(select);
  select.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(harness.refreshButton.disabled, false);
  const afterClose = harness.messages.length;
  harness.refreshButton.dispatch("click");
  assert.equal(harness.messages.slice(afterClose).some((message) => message.type === "previewRefresh"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("a task-list checkbox click is refused with a message while a field editor is open", () => {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  openFrontmatterValueEditor(harness);
  const before = harness.messages.length;
  let prevented = false;
  harness.checkbox.checked = true;
  harness.dispatchDocument("click", t21ClickEvent(harness.checkbox, { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, "the toggle is cancelled");
  assert.equal(harness.messages.slice(before).some((message) => message.type === "previewCheckboxToggle"), false);
  assert.equal(editorStatus(harness).textContent, "Save or cancel this edit before toggling a checkbox.");

  const free = createRuntimeHarness({ mapFrontmatter: true });
  free.editModeButton.dispatch("click");
  const freeBefore = free.messages.length;
  free.checkbox.checked = true;
  free.dispatchDocument("click", t21ClickEvent(free.checkbox));
  assert.equal(free.messages.slice(freeBefore).some((message) => message.type === "previewCheckboxToggle"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-032#S7
test("a content patch closes an open field editor without a save and drops the waiting properties update", () => {
  const { harness, textarea } = openTextFieldEditor("original");
  textarea.value = "typed";
  harness.dispatchMessage(propertiesMessage(cellMarkup("waiting")));
  const insertions = harness.htmlInsertions.length;
  harness.dispatchMessage(patchMessage());
  assert.equal(frontmatterSaves(harness).length, 0);
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-editing"), null);
  assert.equal(harness.frontmatterValueDisplay.getAttribute("hidden"), null);
  assert.equal(harness.htmlInsertions.slice(insertions).some((entry) => entry.markup.includes("waiting")), false);
  assert.equal(harness.refreshButton.disabled, false);

  const free = createRuntimeHarness({ mapFrontmatter: true });
  const posted = free.messages.length;
  free.dispatchMessage(patchMessage());
  assert.deepEqual(free.messages.slice(posted).map((message) => [message.type, message.revision]),
    [["previewContentPatchReceived", 8], ["previewReady", 8]], "with no editor open the patch is applied and closes nothing else");
  assert.equal(free.getWebviewState !== undefined, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-016#S5
test("ArrowUp at the start of the first body block does not step onto the properties table", () => {
  const harness = createRuntimeHarness({
    firstMappedSourceLine: 5,
    mapFrontmatter: true,
    propertiesMapped: true,
    savedState: { editMode: true },
  });
  const first = harness.mappings[0];
  harness.dispatchDocument("click", { target: first, preventDefault: () => undefined });
  harness.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: harness.messages.at(-1)?.editId,
    originalText: "Current block\n",
  });
  const textarea = harness.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1);
  assert.ok(textarea);
  textarea.setSelectionRange(0, 0);
  const before = harness.messages.length;
  let prevented = false;
  textarea.dispatch("keydown", { key: "ArrowUp", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false);
  assert.equal(harness.messages.length, before);
  assert.equal(harness.createdElements.some((element) =>
    element.getAttribute("data-okf-frontmatter-editor") === "true"), false, "no editor on the properties table");

  const second = createRuntimeHarness({
    firstMappedSourceLine: 5,
    mapFrontmatter: true,
    propertiesMapped: true,
    savedState: { editMode: true },
  });
  const target = second.mappings[1];
  second.dispatchDocument("click", { target, preventDefault: () => undefined });
  second.dispatchMessage({
    type: "previewEditSource",
    documentId: "file:///active.md",
    revision: 7,
    requestId: 11,
    editId: second.messages.at(-1)?.editId,
    originalText: "Next block\n",
  });
  const nextArea = second.createdElements.filter((element) => element.tagName === "TEXTAREA").at(-1);
  assert.ok(nextArea);
  nextArea.setSelectionRange(0, 0);
  const secondBefore = second.messages.length;
  nextArea.dispatch("keydown", { key: "ArrowUp", preventDefault: () => undefined });
  assert.ok(second.messages.length > secondBefore, "the previous body block is the target");
  assert.deepEqual([second.messages.at(-1)?.type, second.messages.at(-1)?.line], ["previewEditOpen", 5]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-023#S5
test("typing in a field or key editor opens neither the slash menu nor the edition palette", () => {
  const slashMenus = (harness: ReturnType<typeof createRuntimeHarness>): RuntimeElement[] =>
    harness.createdElements.filter((element) => element.getAttribute("data-slash-menu") === "true");
  // Control: the block editor opens the menu for the same typing.
  const block = createRuntimeHarness();
  const blockArea = openBlockEditorWithSource(block);
  blockArea.value = "/";
  blockArea.selectionStart = blockArea.selectionEnd = 1;
  blockArea.dispatch("input", { data: "/", inputType: "insertText" });
  assert.equal(slashMenus(block).length, 1);

  const { harness, textarea } = openTextFieldEditor("");
  textarea.value = "/";
  textarea.selectionStart = textarea.selectionEnd = 1;
  textarea.dispatch("input", { data: "/", inputType: "insertText" });
  assert.equal(slashMenus(harness).length, 0);
  assert.equal(textarea.getAttribute("aria-expanded"), null);
  textarea.value = "/abc";
  textarea.setSelectionRange(0, 4);
  harness.dispatchDocument("selectionchange", {});
  assert.equal(harness.createdElements.some((element) =>
    element.getAttribute("data-sphinx-preview-edit-palette") !== null), false);

  const keyHarness = createRuntimeHarness({ mapFrontmatter: true });
  keyHarness.editModeButton.dispatch("click");
  const keyInput = openKeyEditor(keyHarness);
  keyInput.value = "/";
  keyInput.selectionStart = keyInput.selectionEnd = 1;
  keyInput.dispatch("input", { data: "/", inputType: "insertText" });
  assert.equal(slashMenus(keyHarness).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S2
test("the Edit figure button and the Start writing Enter shortcut ignore input while a field editor is open", () => {
  const pressEditFigure = (withFieldEditor: boolean): boolean => {
    const harness = createRuntimeHarness({ mapFrontmatter: true });
    harness.editModeButton.dispatch("click");
    const figure = new RuntimeElement({
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": "20",
      "data-sphinx-source-end-line": "26",
    }, harness.windowState, 100, 80, "figure");
    harness.dispatchDocument("mouseover", { target: figure });
    harness.flushFrames();
    const button = harness.createdElements.find((element) =>
      element.getAttribute("data-sphinx-figure-edit") !== null);
    assert.ok(button);
    if (withFieldEditor) harness.dispatchDocument("click", click(harness.frontmatterValueCell));
    const before = harness.messages.length;
    button.dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
    return harness.messages.slice(before).some((message) => message.type === "previewEditOpen");
  };
  assert.equal(pressEditFigure(false), true, "without a field editor the figure editor opens");
  assert.equal(pressEditFigure(true), false, "with a field editor open nothing opens");

  const pressEnter = (withFieldEditor: boolean): boolean => {
    const empty = createRuntimeHarness({
      mapFrontmatter: true, emptyBody: true, previewStatus: "success", savedState: { editMode: true },
    });
    if (withFieldEditor) empty.dispatchDocument("click", click(empty.frontmatterValueCell));
    const before = empty.messages.length;
    empty.dispatchDocument("keydown", { key: "Enter", target: empty.previewContent, preventDefault: () => undefined });
    return empty.messages.slice(before).some((message) => message.type === "previewEditOpen");
  };
  assert.equal(pressEnter(false), true, "without a field editor Enter opens the Start writing editor");
  assert.equal(pressEnter(true), false, "with a field editor open nothing opens");
});

const FIELD_IDS = { documentId: "file:///active.md", revision: 7, requestId: 11 };

/** Opens the YAML editor of an object field, types `typed` and blurs it (the click's plain save). */
function blurredYamlField(typed: string) {
  const harness = createRuntimeHarness({ mapFrontmatter: true });
  harness.frontmatterRow.setAttribute("data-okf-type", "object");
  harness.frontmatterRow.setAttribute("data-okf-value", JSON.stringify({ a: 1 }));
  harness.frontmatterRow.setAttribute("data-okf-value-yaml", "a: 1\n");
  harness.editModeButton.dispatch("click");
  harness.dispatchDocument("click", click(harness.frontmatterValueCell));
  const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
  assert.ok(textarea);
  textarea.value = typed;
  textarea.dispatch("blur");
  const save = frontmatterSaves(harness).at(-1);
  assert.ok(save);
  return { harness, editId: save.editId };
}

const blockEditorOpens = (harness: ReturnType<typeof createRuntimeHarness>): number =>
  harness.messages.filter((message) => message.type === "previewEditOpen").length;

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S3
test("a refused field value is cancelled and the clicked block opens its editor", () => {
  const { harness, editId } = blurredYamlField("[review");
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.equal(blockEditorOpens(harness), 0, "the block waits for the answer to the save");
  harness.dispatchMessage({
    type: "previewFrontmatterResult", ...FIELD_IDS, editId, error: "Invalid YAML value: unexpected end",
  });
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-editing"), null);
  assert.equal(harness.frontmatterValueDisplay.getAttribute("hidden"), null, "the saved value shows again");
  assert.equal(blockEditorOpens(harness), 1, "the block editor opens");
  assert.equal(frontmatterSaves(harness).length, 1, "the refused text is not saved again");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S3
test("a refused field value is cancelled and a plus insert point opens its editor", () => {
  const { harness, editId } = blurredYamlField("[review");
  const point = harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-insert-after-line") !== null && !element.removed);
  assert.ok(point, "an insertion point");
  point.childElements[0].dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(blockEditorOpens(harness), 0);
  harness.dispatchMessage({ type: "previewFrontmatterResult", ...FIELD_IDS, editId, error: "Invalid YAML value" });
  assert.equal(harness.frontmatterValueCell.getAttribute("data-okf-editing"), null);
  assert.equal(harness.frontmatterValueDisplay.getAttribute("hidden"), null, "the saved value shows again");
  assert.equal(blockEditorOpens(harness), 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S3
test("a valid field value is saved and the clicked block opens its editor", () => {
  const { harness, editId } = blurredYamlField("a: 2");
  harness.dispatchDocument("click", { target: harness.mappings[1], preventDefault: () => undefined });
  assert.equal(blockEditorOpens(harness), 0, "the block waits for the answer to the save");
  harness.dispatchMessage({ type: "previewFrontmatterResult", ...FIELD_IDS, editId, saved: true });
  assert.equal(blockEditorOpens(harness), 1, "the block editor opens once the value is saved");
  assert.equal(frontmatterSaves(harness).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S3
test("a valid field value is saved and a plus insert point opens its editor", () => {
  const { harness, editId } = blurredYamlField("a: 2");
  const point = harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-insert-after-line") !== null && !element.removed);
  assert.ok(point, "an insertion point");
  point.childElements[0].dispatch("click", { preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(blockEditorOpens(harness), 0, "the insert point waits for the answer to the save");
  harness.dispatchMessage({ type: "previewFrontmatterResult", ...FIELD_IDS, editId, saved: true });
  assert.equal(blockEditorOpens(harness), 1);
  assert.equal(frontmatterSaves(harness).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-023#S1
test("a click, Enter or Space on a text value cell opens an editor labelled after the field, inside the cell", () => {
  for (const key of [undefined, "Enter", " "]) {
    const harness = createRuntimeHarness({
      mapFrontmatter: true,
      frontmatterRowAttributes: {
        "data-okf-field": "title", "data-okf-type": "text", "data-okf-value": '"Hello"', "data-okf-value-yaml": "Hello\n",
      },
    });
    if (key === undefined) openFrontmatterValueEditor(harness);
    else {
      harness.editModeButton.dispatch("click");
      harness.dispatchDocument("keydown", { key, target: harness.frontmatterValueCell, preventDefault: () => undefined });
    }
    const control = harness.createdElements.find((element) => element.getAttribute("aria-label") === "Frontmatter title");
    assert.ok(control, `opened by ${key ?? "a click"}`);
    assert.equal(control.parentElement?.parentElement, harness.frontmatterValueCell);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-024#S2
test("an enum value outside the schema starts on the disabled placeholder, and a pick saves only on Enter or blur", () => {
  const open = (value: string) => {
    const harness = createRuntimeHarness({
      mapFrontmatter: true,
      frontmatterRowAttributes: { "data-okf-value": JSON.stringify(value), "data-okf-value-yaml": `${value}\n` },
    });
    openFrontmatterValueEditor(harness);
    const select = harness.createdElements.find((element) => element.tagName === "SELECT");
    assert.ok(select);
    return { harness, select };
  };
  const outside = open("archived");
  const placeholder = outside.select.childElements[0]!;
  assert.equal(placeholder.textContent, "Choose a value...");
  assert.deepEqual([placeholder.disabled, placeholder.selected], [true, true]);
  assert.equal(outside.select.getAttribute("data-okf-empty-select"), "true");
  outside.select.value = "active";
  outside.select.dispatch("change");
  assert.equal(frontmatterSaves(outside.harness).length, 0, "a pick alone saves nothing");
  outside.select.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.deepEqual(frontmatterSaves(outside.harness).map((save) => save.fieldValue), ["active"]);

  const left = open("archived");
  left.select.value = "active";
  left.select.dispatch("change");
  left.select.dispatch("blur");
  assert.deepEqual(frontmatterSaves(left.harness).map((save) => save.fieldValue), ["active"], "a pick saves on blur");

  const unchanged = open("draft");
  unchanged.select.value = "draft";
  unchanged.select.dispatch("blur");
  assert.equal(frontmatterSaves(unchanged.harness).length, 0);
  assert.equal(unchanged.harness.frontmatterValueDisplay.getAttribute("hidden"), null, "the editor closed");
});

// The text box (a string of unknown type) and the YAML box (a list field holding a string).
// @tests_req SwRS-MDOKFSTUDIO-FM-025#S7
test("the box of a field just added starts empty, not with the two quote characters", () => {
  for (const fieldType of ["unknown", "list"]) {
    const harness = createRuntimeHarness({
      mapFrontmatter: true,
      savedState: { editMode: true, pendingFrontmatterEdit: { fieldName: "approver", requestId: "old" } },
      frontmatterRowAttributes: {
        class: "okf-known", "data-okf-field": "approver", "data-okf-type": fieldType,
        "data-okf-value": '""', "data-okf-value-yaml": '""\n',
      },
    });
    const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
    assert.ok(textarea, fieldType);
    assert.equal(textarea.value, "", fieldType);
  }
});

// `written` is the value as the file writes it. The last case has a schema that does not declare
// the field.
const TYPED_TEXT_CASES = [
  { written: "Release notes", typed: "Fix for bug #12", withSchema: false },
  { written: "Short text", typed: "Step 1: install", withSchema: false },
  { written: "Bob", typed: "[draft] Ann", withSchema: false },
  { written: '"1.0"', typed: "2.0", withSchema: false },
  { written: "Release notes", typed: "Fix for bug #12", withSchema: true },
];

for (const { written, typed, withSchema } of TYPED_TEXT_CASES) {
  const where = withSchema ? "a field the schema does not declare" : "a document without a schema";
  // @tests_req SwRS-MDOKFSTUDIO-FM-025#S8
  test(`in ${where}, the text ${typed} typed over ${written} is saved as that text`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "fmtable-typed-text-"));
    try {
      if (withSchema) {
        fs.mkdirSync(path.join(root, "_schema"));
        fs.writeFileSync(path.join(root, "_schema", "note.schema.yaml"), "type: object\nproperties:\n  type: { const: note }\n");
      }
      const source = `---\n${withSchema ? "type: note\n" : ""}title: ${written}\n---\nBody\n`;
      const file = path.join(root, "doc.md");
      fs.writeFileSync(file, source);
      const options = { schemaFiles: nodeSchemaFiles, filePath: file, stopDir: root, strictAdditionalProperties: false };
      const before = analyzeFrontmatter({ ...options, sourceText: source });
      const field = before.fields.find((candidate) => candidate.name === "title");
      assert.ok(field);
      assert.deepEqual([before.schemaFound, field.fieldType ?? "unknown"], [withSchema, "unknown"]);

      const harness = createRuntimeHarness({
        mapFrontmatter: true,
        frontmatterRowAttributes: {
          "data-okf-field": "title", "data-okf-schema-found": String(before.schemaFound), "data-okf-type": "unknown",
          "data-okf-value": JSON.stringify(field.value), "data-okf-value-yaml": `${written}\n`,
        },
      });
      openFrontmatterValueEditor(harness);
      const textarea = harness.createdElements.find((element) => element.tagName === "TEXTAREA");
      assert.ok(textarea);
      const shown = textarea.value;
      textarea.value = typed;
      textarea.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
      const savedByEnter = frontmatterSaves(harness).length;
      textarea.dispatch("blur");
      const saves = frontmatterSaves(harness);
      assert.equal(saves.length, 1);

      const plan = planFrontmatterSave(source, before, saves[0] as unknown as Parameters<typeof planFrontmatterSave>[2]);
      assert.ok(!("error" in plan), JSON.stringify(plan));
      const after = analyzeFrontmatter({ ...options, sourceText: plan.candidateSource });
      assert.equal(after.fields.find((candidate) => candidate.name === "title")?.value, typed, plan.candidateSource);
      assert.deepEqual([shown, savedByEnter, saves[0]?.fieldValueFormat], [field.value, 1, undefined],
        "the text box shows the text without quotes, Enter saves it and it is not read as YAML");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}
