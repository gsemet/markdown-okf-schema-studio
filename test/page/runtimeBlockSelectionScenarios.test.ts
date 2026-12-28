import * as assert from "node:assert/strict";
import { test } from "node:test";

import { EDIT_MODE_CSS } from "../../src/core/preview/styles/editModeStyles";
import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  altKey, insertPointAfterLine, MOVE_IDENTIFIERS, moveButton, moveMessages, openMoveTextarea, openTableCellEditorForTab,
  patchMessage, plainClick, shiftKey,
} from "./runtimeTestSupport";

/** Block selection scenarios: anchor, growth, clearing and the keys that stay with other controls. */

const SELECTED = "data-sphinx-preview-block-selected";

function selectedLines(harness: RuntimeHarness): number[] {
  return harness.mappings
    .filter((block) => block.getAttribute(SELECTED) !== null)
    .map((block) => Number(block.getAttribute("data-sphinx-source-line")));
}

function announcement(harness: RuntimeHarness): string | undefined {
  return harness.createdElements.find((element) =>
    element.className.split(" ").includes("sphinx-preview-selection-status"))?.textContent;
}

function shiftClick(harness: RuntimeHarness, block: RuntimeElement): void {
  harness.dispatchDocument("click", {
    target: block, shiftKey: true, preventDefault: () => undefined, stopPropagation: () => undefined,
  });
}

function addBlock(harness: RuntimeHarness, line: number): RuntimeElement {
  const block = new RuntimeElement({
    "data-sphinx-preview-document": "file:///active.md",
    "data-sphinx-source-end-line": String(line),
    "data-sphinx-source-file": "/workspace/active.md",
    "data-sphinx-source-line": String(line),
  }, { scrollY: 0 }, line * 10);
  harness.mappings.push(block);
  return block;
}

function key(name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { key: name, preventDefault: () => undefined, stopPropagation: () => undefined, ...extra };
}

/** A keydown on `target`; says whether the page took the key. */
function press(harness: RuntimeHarness, name: string, target: RuntimeElement, extra: Record<string, unknown> = {}): boolean {
  let taken = false;
  harness.dispatchDocument("keydown", key(name, { target, preventDefault: () => { taken = true; }, ...extra }));
  return taken;
}

function element(harness: RuntimeHarness, attributes: Record<string, string>, tagName = "div"): RuntimeElement {
  const created = new RuntimeElement(attributes, { scrollY: 0 }, 0, 20, tagName);
  harness.body.appendChild(created);
  return created;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S1
test("after a save that changed the number of blocks nothing is selected", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const textarea = openMoveTextarea(harness, "Current block\n");
  textarea.value = "Current block\n\nAnd another one\n";
  textarea.dispatch("input");
  textarea.dispatch("keydown", { key: "Enter", ctrlKey: true, preventDefault: () => undefined });
  addBlock(harness, 150);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S4
test("a table cell editor keeps Escape and Ctrl+Enter and selects no block when it closes", () => {
  for (const init of [{ key: "Escape" }, { key: "Enter", ctrlKey: true }]) {
    const harness = createRuntimeHarness();
    const { input } = openTableCellEditorForTab(harness, { mapped: true });
    input().dispatch("keydown", { ...init, preventDefault: () => undefined, stopPropagation: () => undefined });
    assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-block-editing"), null, init.key);
    assert.deepEqual(selectedLines(harness), [], init.key);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S2
test("Shift+click starts at the clicked block when the number of blocks changed since the anchor", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  openMoveTextarea(harness, "Current block\n");
  harness.dispatchMessage(patchMessage());
  const added = addBlock(harness, 150);
  shiftClick(harness, added);
  assert.deepEqual(selectedLines(harness), [150], "the old position no longer names the same block");
  assert.equal(announcement(harness), "1 block selected");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S3
test("Shift+Down twice and Shift+Up once grow and shrink from a middle block of five", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  addBlock(harness, 150);
  addBlock(harness, 200);
  const blocks = harness.mappings;
  const focused = (): number[] => blocks.filter((block) => block.focusOptions !== undefined)
    .map((block) => Number(block.getAttribute("data-sphinx-source-line")));
  const step = (name: string, from: number): void => {
    blocks.forEach((block) => { block.focusOptions = undefined; });
    harness.dispatchDocument("keydown", shiftKey(name, { target: blocks[from] }));
  };
  step("ArrowDown", 2);
  assert.deepEqual(selectedLines(harness), [100, 150], "the first press selects two blocks");
  assert.deepEqual(focused(), [150]);
  step("ArrowDown", 3);
  assert.deepEqual(selectedLines(harness), [100, 150, 200]);
  assert.deepEqual(focused(), [200]);
  step("ArrowUp", 4);
  assert.deepEqual(selectedLines(harness), [100, 150], "the anchor stays");
  assert.deepEqual(focused(), [150]);

  const end = createRuntimeHarness({ savedState: { editMode: true } });
  end.dispatchDocument("keydown", shiftKey("ArrowDown", { target: end.mappings[2] }));
  assert.deepEqual(selectedLines(end), [100], "at the end of the document only that block");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S5
test("a plain click clears the selection before the editor opens; Escape in an editor or field does not", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[0]);
  shiftClick(harness, harness.mappings[1]);
  for (const attribute of ["data-sphinx-preview-block-editor", "data-okf-frontmatter-editor"]) {
    assert.equal(press(harness, "Escape", element(harness, { [attribute]: "true" })), false, `${attribute}: its own key`);
    assert.deepEqual(selectedLines(harness), [1, 50]);
  }
  assert.equal(press(harness, "Escape", element(harness, {}, "input")), false, "a field keeps its Escape");
  assert.deepEqual(selectedLines(harness), [1, 50]);
  const selectedAtOpen: number[][] = [];
  const push = harness.messages.push.bind(harness.messages);
  harness.messages.push = (...messages) => {
    if (messages[0]?.type === "previewEditOpen") selectedAtOpen.push(selectedLines(harness));
    return push(...messages);
  };
  harness.dispatchDocument("click", { target: harness.mappings[2], preventDefault: () => undefined });
  assert.deepEqual(selectedAtOpen, [[]], "nothing is selected when the editor is asked for");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S7
test("Shift+Up and Shift+Down in a field or in the properties table stay with that control", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, propertiesMapped: true, mapFrontmatter: true });
  const inputs = [
    element(harness, {}, "input"),
    element(harness, { "data-okf-frontmatter-editor": "true" }),
    harness.currentProperties()!,
  ];
  for (const target of inputs) {
    for (const name of ["ArrowUp", "ArrowDown"]) {
      assert.equal(press(harness, name, target, { shiftKey: true }), false);
      assert.deepEqual(selectedLines(harness), []);
    }
  }
  assert.equal(press(harness, "ArrowDown", harness.mappings[0], { shiftKey: true }), true, "on a block it selects");
  for (const target of inputs) {
    assert.equal(press(harness, "ArrowDown", target, { shiftKey: true }), false);
    assert.deepEqual(selectedLines(harness), [1, 50], "the selection is left as it is");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S4
test("Up, Down and Enter are left to other controls, to reading mode and to modified chords", () => {
  const reading = createRuntimeHarness();
  for (const name of ["ArrowUp", "ArrowDown", "Enter"]) {
    assert.equal(press(reading, name, reading.body), false, `${name} in reading mode`);
  }
  assert.deepEqual(selectedLines(reading), []);
  assert.equal(reading.messages.some((message) => message.type === "previewEditOpen"), false);

  const harness = createRuntimeHarness({ savedState: { editMode: true }, propertiesMapped: true, mapFrontmatter: true });
  const controls = [
    element(harness, {}, "textarea"),
    element(harness, {}, "input"),
    element(harness, { "data-okf-frontmatter-editor": "true" }),
    harness.currentProperties()!,
  ];
  for (const target of controls) {
    assert.equal(press(harness, "ArrowDown", target), false);
    assert.deepEqual(selectedLines(harness), []);
  }
  for (const modifier of ["shiftKey", "altKey", "ctrlKey", "metaKey"]) {
    press(harness, "ArrowDown", harness.body, { [modifier]: true });
    assert.deepEqual(selectedLines(harness), [], modifier);
  }
  assert.equal(press(harness, "ArrowDown", harness.editModeButton), true, "handled as on the page");
  assert.equal(selectedLines(harness).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-004#S4
test("the window coming back leaves the selection alone while a toolbar button holds the focus", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  harness.document.activeElement = harness.zoomInButton;
  harness.dispatchWindow("focus");
  assert.deepEqual(selectedLines(harness), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-028#S5
test("the copy, cut and paste chords stay with the browser in reading mode, fields and without a selection", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, propertiesMapped: true, mapFrontmatter: true });
  const sent = (): number => harness.messages.filter((message) =>
    typeof message.type === "string" && message.type.startsWith("previewBlocks")).length;
  const chord = (name: string, target: RuntimeElement): boolean => press(harness, name, target, { ctrlKey: true });
  assert.equal(chord("v", harness.body), false, "no selection and no focused bar");
  shiftClick(harness, harness.mappings[1]);
  const targets = [
    element(harness, {}, "input"),
    element(harness, {}, "select"),
    element(harness, {}, "textarea"),
    harness.currentProperties()!,
  ];
  for (const target of targets) {
    for (const name of ["c", "x", "v"]) assert.equal(chord(name, target), false);
  }
  assert.equal(sent(), 0);
  harness.editModeButton.dispatch("click");
  for (const name of ["x", "v"]) assert.equal(chord(name, harness.body), false, "reading mode");
  const bar = element(harness, { class: "sphinx-preview-insert-point", "data-sphinx-insert-after-line": "50" });
  bar.className = "sphinx-preview-insert-point";
  assert.equal(chord("v", bar), false, "reading mode pastes nothing, even on a bar");
  chord("c", harness.body);
  assert.equal(sent(), 0, "the block copy does nothing in reading mode");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-028#S6
test("an unanswered clipboard request is forgotten after five seconds", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[1]);
  const cuts = (): number => harness.messages.filter((message) => message.type === "previewBlocksCut").length;
  const cut = (): boolean => press(harness, "x", harness.mappings[1], { ctrlKey: true });
  cut();
  harness.advanceTimers(4999);
  cut();
  assert.equal(cuts(), 1, "still in flight");
  harness.advanceTimers(1);
  cut();
  assert.equal(cuts(), 2);
  harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op: "cut", ok: true });
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S4
test("selected blocks are outlined, a code block on its pre, and a polite status counts them", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const pre = element(harness, {}, "pre");
  pre.appendChild(harness.mappings[1]!);
  shiftClick(harness, harness.mappings[0]!);
  assert.equal(announcement(harness), "1 block selected");
  shiftClick(harness, harness.mappings[1]!);
  assert.equal(harness.mappings[0]!.getAttribute(SELECTED), "true");
  assert.equal(pre.getAttribute(SELECTED), "true", "a code block carries it on its pre");
  assert.equal(harness.mappings[1]!.getAttribute(SELECTED), null);
  assert.equal(announcement(harness), "2 blocks selected");
  const region = harness.createdElements.find((created) => created.className === "sphinx-preview-selection-status")!;
  assert.equal(region.getAttribute("role"), "status");
  assert.equal(region.getAttribute("aria-live"), "polite");
  assert.match(EDIT_MODE_CSS,
    /\[data-sphinx-preview-block-selected="true"\] \{\s*outline: 2px solid var\(--studio-focusBorder, Highlight\);/u);
  press(harness, "Escape", harness.mappings[0]!);
  assert.equal(harness.mappings[0]!.getAttribute(SELECTED), null);
  assert.equal(pre.getAttribute(SELECTED), null);
  assert.equal(announcement(harness), "");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S7
test("a menu keeps Shift+Arrow while a selection exists; a plain Shift+Down on a block selects", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const block = harness.mappings[1]!;
  for (const chord of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    press(harness, "ArrowDown", block, { shiftKey: true, ...chord });
    assert.deepEqual(selectedLines(harness), [], Object.keys(chord)[0]);
  }
  assert.equal(press(harness, "ArrowDown", block, { shiftKey: true }), true, "the same block, plain Shift+Down");
  assert.deepEqual(selectedLines(harness), [50, 100]);
  const item = element(harness, { role: "menuitem" });
  assert.equal(press(harness, "ArrowDown", item, { shiftKey: true }), false);
  assert.equal(press(harness, "ArrowUp", item, { shiftKey: true }), false);
  assert.deepEqual(selectedLines(harness), [50, 100], "the selection is unchanged");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-025#S8
test("Shift+mousedown is prevented on a block, not in a control, properties, editor or insert point", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true }, propertiesMapped: true, mapFrontmatter: true });
  const down = (target: RuntimeElement): boolean => {
    let prevented = false;
    harness.dispatchDocument("mousedown", { target, shiftKey: true, preventDefault: () => { prevented = true; } });
    return prevented;
  };
  const block = harness.mappings[1]!;
  const inside = (attributes: Record<string, string>, tagName = "span", className = ""): RuntimeElement => {
    const child = new RuntimeElement(attributes, { scrollY: 0 }, 0, 20, tagName);
    child.className = className;
    block.appendChild(child);
    return child;
  };
  assert.equal(down(block), true);
  assert.equal(down(inside({})), true, "plain text of the block");
  for (const tagName of ["button", "input", "select", "textarea"]) assert.equal(down(inside({}, tagName)), false, tagName);
  assert.equal(down(inside({ "data-okf-properties": "true" })), false, "the properties table");
  assert.equal(down(inside({ "data-sphinx-preview-block-editor": "true" })), false, "an editor");
  assert.equal(down(inside({}, "div", "sphinx-preview-insert-point")), false, "an insert point");
  assert.equal(down(element(harness, {})), false, "not a block");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-026#S3
test("a save that adds a block selects nothing", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  const textarea = openMoveTextarea(harness, "Current block\n");
  textarea.value = "Current block\n\nsplit\n";
  textarea.dispatch("input");
  shiftClick(harness, harness.mappings[2]!);
  addBlock(harness, 150);
  harness.dispatchMessage(patchMessage());
  assert.deepEqual(selectedLines(harness), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-026#S4
test("Cancel or Escape on the editor that is saving drops the waiting selection", () => {
  for (const how of ["Escape", "Cancel"]) {
    const harness = createRuntimeHarness({ savedState: { editMode: true } });
    const textarea = openMoveTextarea(harness, "Current block\n");
    textarea.value = "Current block, changed\n";
    textarea.dispatch("input");
    shiftClick(harness, harness.mappings[2]!);
    if (how === "Escape") textarea.dispatch("keydown", key("Escape"));
    else {
      harness.createdElements.filter((created) => created.tagName === "BUTTON" && created.textContent === "Cancel")
        .at(-1)!.dispatch("click", plainClick());
    }
    assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-block-editing"), null, `${how}: closed`);
    harness.dispatchMessage(patchMessage());
    assert.deepEqual(selectedLines(harness), [], `${how}: nothing is selected later`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S3
test("Alt+Down on a block outside a two-block selection moves that block alone", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  addBlock(harness, 150);
  shiftClick(harness, harness.mappings[0]!);
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  harness.dispatchDocument("keydown", altKey("ArrowDown", { target: harness.mappings[2] }));
  const moves = moveMessages(harness, before);
  assert.equal(moves.length, 1);
  assert.deepEqual([moves[0]!.line, moves[0]!.endLine, moves[0]!.neighbourLine, moves[0]!.direction], [100, 100, 150, "down"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S6
test("a selection move the host never answers is forgotten after five seconds, with no mark left on the bar", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  shiftClick(harness, harness.mappings[0]!);
  shiftClick(harness, harness.mappings[1]!);
  const before = harness.messages.length;
  const pending = (): string | null => insertPointAfterLine(harness, 52).getAttribute("data-sphinx-move-pending");
  moveButton(harness, 52, "down").dispatch("click", plainClick());
  assert.equal(pending(), "true");
  harness.advanceTimers(5000);
  assert.equal(pending(), null, "the forgotten request leaves no mark");
  moveButton(harness, 52, "down").dispatch("click", plainClick());
  assert.equal(moveMessages(harness, before).length, 2, "the flight is forgotten: the arrow moves again");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-028#S4
test("a refused copy, cut or paste shows the reason for four seconds and keeps the selection", () => {
  for (const [name, op] of [["c", "copy"], ["x", "cut"], ["v", "paste"]] as const) {
    const harness = createRuntimeHarness({ savedState: { editMode: true } });
    shiftClick(harness, harness.mappings[1]!);
    press(harness, name, harness.mappings[1]!, { ctrlKey: true });
    harness.dispatchMessage({ type: "previewBlocksResult", ...MOVE_IDENTIFIERS, op, ok: false, reason: `No ${op}.` });
    assert.equal(announcement(harness), `No ${op}.`);
    assert.deepEqual(selectedLines(harness), [50], op);
    harness.advanceTimers(3999);
    assert.equal(announcement(harness), `No ${op}.`);
    harness.advanceTimers(1);
    assert.equal(announcement(harness), "1 block selected", op);
  }
});
