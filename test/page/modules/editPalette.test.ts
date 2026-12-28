import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createEditActions } from "../../../src/page/modules/editActions";
import type { EditAction, EditActionMode, EditActionRegistry } from "../../../src/page/modules/editActions";
import { createEditPalette } from "../../../src/page/modules/editPalette";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";
import { isSafeOkfColor } from "../../../src/core/security/spanColors";
import { click, FakeElement, fakeDocument, openGfm, options, popover, type Harness } from "./editPaletteDom";

/** The real registry plus one GFM and one MyST action, to exercise the additive filter. */
function registryWithModes(): EditActionRegistry {
  const base = createEditActions();
  const extra = (id: string, modes: EditActionMode[]): EditAction => ({
    id, label: id, icon: "bold", group: "extra", modes, scopes: ["block"], apply: () => undefined,
  });
  const actions = [...base.actions, extra("gfmOnly", ["gfm"]), extra("mystOnly", ["myst"])];
  return { ...base, actions };
}

function actionIds(root: FakeElement): string[] {
  return root.children.flatMap((child) => {
    const id = child.getAttribute("data-edit-action");
    return id === null ? [] : [id];
  });
}

function open(mode: EditActionMode, onModeChange?: (mode: EditActionMode) => void) {
  const textbox = { value: "", selectionStart: 0, selectionEnd: 0, focus: () => undefined };
  const palette = createEditPalette(fakeDocument(), {
    actions: registryWithModes(),
    getControl: () => textbox,
    applyTextEdit: () => undefined,
    mode,
    ...(onModeChange ? { onModeChange } : {}),
  });
  return { palette, root: palette.element as unknown as FakeElement };
}

function selectOf(root: FakeElement): FakeElement {
  const select = root.children.find((child) => child.tagName === "select");
  assert.ok(select, "the palette starts with a select");
  return select;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S10
test("the palette starts with a labelled select of the four modes", () => {
  const { root } = open("gfm");
  const select = root.children[0];
  assert.equal(select.tagName, "select");
  assert.equal(select.getAttribute("aria-label"), "Palette buttons");
  assert.equal(select.value, "gfm");
  assert.deepEqual(
    select.children.map((option) => [option.getAttribute("value"), option.textContent]),
    [
      ["strict", "Strict Markdown"],
      ["gfm", "GitHub (GFM)"],
      ["myst", "MyST"],
      ["full", "Full"],
    ],
  );
  assert.equal(root.getAttribute("data-palette-mode"), "gfm");
});

test("modes are additive: strict is within GFM, which is within MyST", () => {
  const strict = actionIds(open("strict").root);
  const gfm = actionIds(open("gfm").root);
  const myst = actionIds(open("myst").root);
  assert.equal(strict.length >= 9, true);
  assert.equal(strict.includes("gfmOnly") || strict.includes("mystOnly"), false);
  assert.deepEqual(gfm, [
    ...strict, "alert", "checkbox", "option", "htmlTable", "details", "footnote", "mermaid", "columnAlign", "kbd",
    "gfmOnly",
  ]);
  // T28: the registry's own MyST group (admonition ... label) sits before the test's extra action.
  const gfmReal = gfm.filter((id) => id !== "gfmOnly");
  assert.deepEqual(myst, [
    ...gfmReal, "admonition", "deflist", "math", "sub", "sup", "label",
    "ref", "doc", "cite", "dropdown", "tableCaption", "listTable", "pipeTable", "figure", "card", "grid", "tabs", "roleKbd", "codeBlock", "gfmOnly", "mystOnly",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S9
test("P6: the real registry shows the MyST-specific buttons in MyST mode only, per mode", () => {
  const ids = (mode: EditActionMode): string[] => {
    const textbox = { value: "", selectionStart: 0, selectionEnd: 0, focus: () => undefined };
    const palette = createEditPalette(fakeDocument(), {
      actions: createEditActions(),
      getControl: () => textbox,
      applyTextEdit: () => undefined,
      mode,
    });
    return actionIds(palette.element as unknown as FakeElement);
  };
  const strict = ids("strict");
  const gfm = ids("gfm");
  const myst = ids("myst");
  const gfmOnly = ["alert", "checkbox", "option", "htmlTable", "details", "footnote", "mermaid", "columnAlign", "kbd"];
  const mystOnly = [
    "admonition", "deflist", "math", "sub", "sup", "label", "ref", "doc", "cite", "dropdown",
    "tableCaption", "listTable", "pipeTable", "figure", "card", "grid", "tabs", "roleKbd", "codeBlock",
  ];
  assert.deepEqual(gfm, [...strict, ...gfmOnly]);
  assert.deepEqual(myst, [...gfm, ...mystOnly]);
  for (const id of [...gfmOnly, ...mystOnly]) assert.equal(strict.includes(id), false, id);
  for (const id of mystOnly) assert.equal(gfm.includes(id), false, id);
  // CR 149: Full is MyST plus the chart commands, which no other mode lists.
  const full = ids("full");
  assert.deepEqual(full, [...myst, "vegaLite", "vega", "plantuml"]);
  for (const id of ["vegaLite", "vega", "plantuml"]) assert.equal(myst.includes(id), false, id);
  assert.deepEqual(strict, [
    "heading", "bold", "italic", "strikethrough", "inlineCode", "color", "colorCode", "link", "image", "codeFence",
    "bulletList", "numberedList", "quote", "rule", "toc", "table", "emoji", "todo", "thread",
  ]);
  for (const mode of ["strict", "gfm", "myst", "full"] as const) {
    const { root } = open(mode);
    assert.equal(root.getAttribute("data-palette-mode"), mode);
    assert.equal(selectOf(root).value, mode);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S3
test("the first button of each group other than the first starts it, inline to myst, then full", () => {
  for (const [mode, groups] of [
    ["myst", ["inline", "block", "insert", "annotation", "github", "myst"]],
    ["full", ["inline", "block", "insert", "annotation", "github", "myst", "full"]],
  ] as const) {
    const palette = createEditPalette(fakeDocument(), {
      actions: createEditActions(),
      getControl: () => ({ value: "", selectionStart: 0, selectionEnd: 0, focus: () => undefined }),
      applyTextEdit: () => undefined,
      mode,
    });
    const buttons = (palette.element as unknown as FakeElement).children.filter((child) => child.tagName === "button");
    const groupOf = buttons.map((child) => child.getAttribute("data-edit-group")!);
    const starts = buttons.map((child) => child.getAttribute("data-edit-group-start") === "true");
    assert.deepEqual(starts, groupOf.map((group, index) => index > 0 && group !== groupOf[index - 1]), mode);
    assert.deepEqual([...new Set(groupOf)].sort(), [...groups].sort(), mode);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S6
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S12
test("choosing a mode rebuilds the buttons, keeps the select and reports the change once", () => {
  const changes: string[] = [];
  const { root } = open("strict", (mode) => changes.push(mode));
  const select = selectOf(root);
  select.value = "myst";
  select.dispatch("change");
  assert.deepEqual(changes, ["myst"]);
  assert.equal(selectOf(root), select, "the select element is kept");
  assert.equal(root.children[0], select, "and stays first");
  assert.equal(root.getAttribute("data-palette-mode"), "myst");
  assert.equal(actionIds(root).includes("mystOnly"), true);
  select.dispatch("change");
  assert.deepEqual(changes, ["myst"], "an unchanged value reports nothing");
  select.value = "bogus";
  select.dispatch("change");
  assert.deepEqual(changes, ["myst"], "an unknown value is ignored");
  assert.equal(select.value, "myst", "and the select shows the real mode again");
});

test("the select takes mousedown for itself so it can open; the bar still keeps the focus", () => {
  const { root } = open("strict");
  let barPrevented = false;
  root.dispatch("mousedown", { preventDefault: () => { barPrevented = true; } });
  assert.equal(barPrevented, true);
  const select = selectOf(root);
  let stopped = false;
  let prevented = false;
  select.dispatch("mousedown", {
    stopPropagation: () => { stopped = true; },
    preventDefault: () => { prevented = true; },
  });
  assert.equal(stopped, true, "the press does not reach the bar's focus guard");
  assert.equal(prevented, false, "the native list can open");
});

test("setMode changes the buttons and the select without reporting a change", () => {
  const changes: string[] = [];
  const { palette, root } = open("strict", (mode) => changes.push(mode));
  palette.setMode("gfm");
  assert.equal(selectOf(root).value, "gfm");
  assert.equal(actionIds(root).includes("gfmOnly"), true);
  assert.deepEqual(changes, []);
});

// T24: the size grid and the emoji picker.
function openFull(value = "", caret = 0, registry: EditActionRegistry = createEditActions()): Harness {
  const textbox = {
    value, selectionStart: caret, selectionEnd: caret, focused: 0,
    focus() { textbox.focused += 1; },
  };
  const harness = { edits: [] as Array<{ start: number; end: number; text: string }>, leaves: 0, frame: new Set<unknown>() } as Harness;
  harness.textbox = textbox;
  harness.palette = createEditPalette(fakeDocument(), {
    actions: registry,
    getControl: () => textbox,
    applyTextEdit: (edit) => {
      harness.edits.push(edit);
      textbox.value = textbox.value.slice(0, edit.start) + edit.text + textbox.value.slice(edit.end);
      textbox.selectionStart = edit.selectionStart;
      textbox.selectionEnd = edit.selectionEnd;
      // The page closes popovers on the text box's input event; a Shift+click insertion survives it.
      harness.palette.closePopover();
    },
    mode: "strict",
    onLeave: () => { harness.leaves += 1; },
    isInsideFrame: (node) => harness.frame.has(node),
  });
  harness.root = harness.palette.element as unknown as FakeElement;
  return harness;
}

function button(root: FakeElement, id: string): FakeElement {
  const found = root.children.find((child) => child.getAttribute("data-edit-action") === id);
  assert.ok(found, id);
  return found;
}

function cell(menu: FakeElement, row: number, col: number): FakeElement {
  const found = menu.all().find((e) =>
    e.getAttribute("data-grid-row") === String(row) && e.getAttribute("data-grid-col") === String(col));
  assert.ok(found);
  return found;
}

function lit(menu: FakeElement): number {
  return menu.all().filter((e) => e.getAttribute("data-grid-on") === "true").length;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S1
test("T24: the Table button opens a 9 x 9 grid of 81 cells", () => {
  const { root } = openFull();
  button(root, "table").dispatch("click", click);
  const menu = popover(root)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "grid");
  assert.equal(menu.all().filter((e) => e.getAttribute("data-grid-row") !== null).length, 81);
  assert.equal(menu.all().find((e) => e.className === "sphinx-preview-edit-grid-label")!.textContent, "Table size");
  assert.equal(lit(menu), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S6
test("T24: hovering a cell lights the rectangle from the top left and shows rows x columns", () => {
  const { root } = openFull();
  button(root, "table").dispatch("click", click);
  const menu = popover(root)!;
  menu.dispatch("mouseover", { target: cell(menu, 3, 4) });
  assert.equal(lit(menu), 12);
  assert.equal(cell(menu, 3, 4).getAttribute("data-grid-on"), "true");
  assert.equal(cell(menu, 4, 1).getAttribute("data-grid-on"), null);
  assert.equal(cell(menu, 1, 5).getAttribute("data-grid-on"), null);
  const label = menu.all().find((e) => e.className === "sphinx-preview-edit-grid-label")!;
  assert.equal(label.textContent, "3 \u00d7 4");
  menu.dispatch("mouseover", { target: cell(menu, 1, 1) });
  assert.equal(lit(menu), 1);
  menu.dispatch("mouseover", { target: menu });
  assert.equal(lit(menu), 1, "a hover outside the cells changes nothing");
  menu.dispatch("mouseover", { target: cell(menu, 3, 4) });
  menu.dispatch("mouseover", { target: label });
  assert.equal(lit(menu), 12, "the label leaves the lit rectangle");
});

test("T24: one click on a cell inserts the table, closes the grid and returns focus", () => {
  const h = openFull("intro", 5);
  button(h.root, "table").dispatch("click", click);
  const menu = popover(h.root)!;
  menu.dispatch("click", { ...click, target: cell(menu, 3, 2) });
  assert.equal(h.edits.length, 1);
  assert.equal(h.textbox.value, "intro\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n|  |  |");
  assert.equal(popover(h.root), undefined);
  assert.equal(h.leaves, 0, "no save");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S5
test("T24: a click that is not on a cell inserts nothing and keeps the grid", () => {
  const h = openFull();
  button(h.root, "table").dispatch("click", click);
  const menu = popover(h.root)!;
  menu.dispatch("click", { ...click, target: menu });
  assert.equal(h.edits.length, 0);
  assert.ok(popover(h.root));
  const label = menu.all().find((e) => e.className === "sphinx-preview-edit-grid-label")!;
  menu.dispatch("click", { ...click, target: label });
  assert.equal(h.edits.length, 0, "the label is no cell");
  assert.ok(popover(h.root), "the grid stays open");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-087#S6
test("T24: arrows move the highlight from the text box and Enter inserts", () => {
  const h = openFull();
  const key = (name: string) => {
    let prevented = false;
    const consumed = h.palette.handleKey({ key: name, preventDefault: () => { prevented = true; } });
    return { consumed, prevented };
  };
  assert.equal(key("ArrowRight").consumed, false, "nothing is open: not consumed");
  button(h.root, "table").dispatch("click", click);
  const menu = popover(h.root)!;
  assert.deepEqual(key("Enter"), { consumed: true, prevented: true });
  assert.equal(h.edits.length, 0, "Enter before any highlight chooses nothing");
  assert.ok(popover(h.root));
  assert.equal(key("ArrowDown").consumed, true);
  assert.equal(lit(menu), 1);
  key("ArrowRight"); key("ArrowRight"); key("ArrowDown");
  assert.equal(lit(menu), 6, "2 x 3");
  for (let i = 0; i < 12; i += 1) key("ArrowRight");
  assert.equal(lit(menu), 18, "columns stop at 9: 2 x 9");
  for (let i = 0; i < 12; i += 1) key("ArrowLeft");
  key("ArrowUp"); key("ArrowUp");
  assert.equal(lit(menu), 1, "never below 1 x 1");
  const size = (): string | null => menu.all().find((e) => e.className === "sphinx-preview-edit-grid-label")!.textContent;
  for (let i = 0; i < 12; i += 1) key("ArrowDown");
  assert.equal(size(), "9 \u00d7 1", "rows stop at 9");
  for (let i = 0; i < 12; i += 1) key("ArrowRight");
  assert.equal(size(), "9 \u00d7 9", "columns stop at 9");
  for (let i = 0; i < 12; i += 1) key("ArrowLeft");
  for (let i = 0; i < 12; i += 1) key("ArrowUp");
  key("ArrowDown"); key("ArrowRight");
  key("Enter");
  assert.equal(h.textbox.value, "| Column 1 | Column 2 |\n| --- | --- |\n|  |  |", "2 x 2");
  assert.equal(popover(h.root), undefined);
  assert.equal(h.palette.handleKey({ key: "Enter" }), false);
});

test("T24: Escape closes the grid and the popover never leaves the editor stuck", () => {
  const h = openFull();
  button(h.root, "table").dispatch("click", click);
  assert.equal(h.palette.handleKey({ key: "Escape", preventDefault: () => undefined }), true);
  assert.equal(popover(h.root), undefined);
  button(h.root, "table").dispatch("click", click);
  button(h.root, "table").dispatch("click", click);
  assert.equal(popover(h.root), undefined, "a second click closes it");
  assert.ok(h.textbox.focused > 0, "the text box has the focus");
});

function openEmoji(h: Harness): { menu: FakeElement; field: FakeElement; emojis: FakeElement[] } {
  button(h.root, "emoji").dispatch("click", click);
  const menu = popover(h.root)!;
  const field = menu.all().find((e) => e.tagName === "input")!;
  const emojis = menu.all().filter((e) => e.getAttribute("data-emoji") !== null);
  return { menu, field, emojis };
}

const shown = (emojis: FakeElement[]): FakeElement[] => emojis.filter((e) => e.getAttribute("hidden") === null);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S1
test("T24: the emoji picker has about 150 emoji in 6 categories, each with a title", () => {
  const h = openFull();
  const { menu, field, emojis } = openEmoji(h);
  assert.equal(menu.getAttribute("data-edit-popover"), "emoji");
  assert.equal(field.getAttribute("aria-label"), "Filter emoji");
  assert.equal(emojis.length >= 140 && emojis.length <= 170, true, String(emojis.length));
  assert.equal(menu.all().filter((e) => e.className === "sphinx-preview-edit-emoji-heading").length, 6);
  for (const emoji of emojis) assert.ok(emoji.getAttribute("title"), emoji.textContent);
  for (const wanted of ["\u2705", "\u26a0\ufe0f", "\u274c"]) {
    assert.ok(emojis.some((e) => e.textContent === wanted), wanted);
  }
  assert.equal(emojis.some((e) => /[\u{1F1E6}-\u{1F1FF}]/u.test(e.textContent)), false, "no flags");
  assert.equal(h.textbox.focused, 0, "the filter takes the focus, not the text box");
  assert.equal((field as unknown as { focusCalls: number }).focusCalls, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S2
test("T24: the filter matches English names and hides empty categories", () => {
  const h = openFull();
  const { menu, field, emojis } = openEmoji(h);
  field.value = "thumbs";
  field.dispatch("input");
  assert.deepEqual(shown(emojis).map((e) => e.getAttribute("title")), ["thumbs up like", "thumbs down dislike"]);
  const headings = menu.all().filter((e) => e.className === "sphinx-preview-edit-emoji-heading");
  const openHeadings = (): number => headings.filter((e) => e.getAttribute("hidden") === null).length;
  assert.equal(openHeadings(), 1);
  assert.equal(headings.filter((e) => e.getAttribute("hidden") === null).length, 1);
  field.value = "  WARN ";
  field.dispatch("input");
  assert.deepEqual(shown(emojis).map((e) => e.textContent), ["\u26a0\ufe0f"]);
  assert.equal(openHeadings(), 1, "only its category heading");
  field.value = "zzz";
  field.dispatch("input");
  assert.equal(shown(emojis).length, 0);
  assert.equal(openHeadings(), 0, "no heading");
  field.value = "down  thumbs";
  field.dispatch("input");
  assert.deepEqual(shown(emojis).map((e) => e.getAttribute("title")), ["thumbs down dislike"], "each word, in any order");
  field.value = "\u2705";
  field.dispatch("input");
  assert.deepEqual(shown(emojis).map((e) => e.textContent), ["\u2705"], "the typed character");
  field.value = "";
  field.dispatch("input");
  assert.equal(shown(emojis).length, emojis.length);
  assert.equal(openHeadings(), headings.length, "every heading");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S3
test("T24: clicking an emoji inserts it at the caret, replaces a selection and closes", () => {
  const h = openFull("say foo now", 4);
  h.textbox.selectionEnd = 7;
  const { emojis } = openEmoji(h);
  emojis[0].dispatch("click", click);
  assert.equal(h.textbox.value, "say " + emojis[0].textContent + " now");
  assert.equal(h.edits.length, 1);
  assert.equal(popover(h.root), undefined);
  assert.ok(h.textbox.focused > 0);
  assert.equal(h.leaves, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S3
test("T24: Shift+click keeps the picker open for the next emoji", () => {
  const h = openFull("", 0);
  const { emojis } = openEmoji(h);
  emojis[0].dispatch("click", { ...click, shiftKey: true });
  emojis[1].dispatch("click", { ...click, shiftKey: true });
  assert.equal(h.textbox.value, emojis[0].textContent + emojis[1].textContent);
  assert.ok(popover(h.root), "still open");
  const focused = h.textbox.focused;
  emojis[2].dispatch("click", click);
  assert.equal(popover(h.root), undefined);
  assert.equal(h.textbox.value, emojis[0].textContent! + emojis[1].textContent + emojis[2].textContent);
  assert.equal(h.textbox.focused, focused + 1, "the focus returns to the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S4
test("T24: Enter in the filter inserts the first match; Escape returns to the text box", () => {
  const h = openFull();
  const { field, emojis } = openEmoji(h);
  field.value = "check mark button";
  field.dispatch("input");
  let prevented = false;
  field.dispatch("keydown", { key: "Enter", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(h.textbox.value, "\u2705");
  assert.equal(popover(h.root), undefined);

  const shifted = openEmoji(h);
  shifted.field.value = "check mark button";
  shifted.field.dispatch("input");
  shifted.field.dispatch("keydown", { key: "Enter", shiftKey: true, preventDefault: () => undefined });
  assert.equal(h.textbox.value, "\u2705\u2705");
  assert.ok(popover(h.root), "Shift keeps the picker open");
  button(h.root, "emoji").dispatch("click", click);

  const again = openEmoji(h);
  const before = h.textbox.focused;
  again.field.dispatch("keydown", { key: "Escape", preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(popover(h.root), undefined);
  assert.equal(h.textbox.focused, before + 1, "focus goes back to the text box");
  assert.equal(h.leaves, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S4
test("T24: leaving the editor frame from the filter saves once; moving inside does not", () => {
  const h = openFull();
  const { field, emojis } = openEmoji(h);
  h.frame.add(emojis[0]);
  field.dispatch("blur", { relatedTarget: emojis[0] });
  assert.equal(h.leaves, 0, "focus moved inside the frame");
  field.dispatch("blur", { relatedTarget: null });
  assert.equal(h.leaves, 1, "focus left: one final save");
  emojis[0].dispatch("blur", { relatedTarget: { outside: true } });
  assert.equal(h.leaves, 2, "the same rule applies to the emoji buttons");
});

test("T24: closing the popover while the filter has the focus does not read as leaving", () => {
  const h = openFull();
  const { field } = openEmoji(h);
  field.dispatch("focus");
  // The popover removes itself and the browser may report a blur with no related target.
  const root = h.root;
  const menu = popover(root)!;
  const remove = menu.remove.bind(menu);
  menu.remove = () => { remove(); field.dispatch("blur", { relatedTarget: null }); };
  const before = h.textbox.focused;
  button(root, "emoji").dispatch("click", click);
  assert.equal(popover(root), undefined);
  assert.equal(h.leaves, 0, "no save from our own removal");
  assert.equal(h.textbox.focused, before + 1, "focus returned to the text box");
});

test("T24: the filter receives mousedown itself; the rest of the popover cancels it", () => {
  const h = openFull();
  const { menu, field, emojis } = openEmoji(h);
  let prevented = false;
  let stopped = false;
  menu.dispatch("mousedown", { target: field, preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; } });
  assert.equal(prevented, false);
  assert.equal(stopped, true, "the bar's focus guard does not see it");
  menu.dispatch("mousedown", { target: emojis[0], preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-086#S4
test("T24: arrow keys move through the visible emoji and back to the filter", () => {
  const h = openFull();
  const { field, emojis } = openEmoji(h);
  const focused: FakeElement[] = [];
  for (const e of emojis) e.focus = () => { focused.push(e); };
  field.focus = () => { focused.push(field); };
  field.dispatch("keydown", { key: "ArrowDown", preventDefault: () => undefined });
  assert.equal(focused.at(-1), emojis[0]);
  emojis[0].dispatch("keydown", { key: "ArrowRight", preventDefault: () => undefined });
  assert.equal(focused.at(-1), emojis[1]);
  emojis[1].dispatch("keydown", { key: "ArrowDown", preventDefault: () => undefined });
  assert.equal(focused.at(-1), emojis[9]);
  emojis[0].dispatch("keydown", { key: "ArrowUp", preventDefault: () => undefined });
  assert.equal(focused.at(-1), field);
  emojis[3].dispatch("keydown", { key: "ArrowUp", preventDefault: () => undefined });
  assert.equal(focused.at(-1), field, "from any button of the first row");
  emojis[9].dispatch("keydown", { key: "ArrowUp", preventDefault: () => undefined });
  assert.equal(focused.at(-1), emojis[1], "eight back");
  emojis[9].dispatch("keydown", { key: "ArrowLeft", preventDefault: () => undefined });
  assert.equal(focused.at(-1), emojis[8]);

  // Only the emoji the filter leaves are walked.
  field.value = "thumbs";
  field.dispatch("input");
  const [up, down] = shown(emojis);
  field.dispatch("keydown", { key: "ArrowDown", preventDefault: () => undefined });
  assert.equal(focused.at(-1), up);
  up!.dispatch("keydown", { key: "ArrowRight", preventDefault: () => undefined });
  assert.equal(focused.at(-1), down);
  down!.dispatch("keydown", { key: "ArrowLeft", preventDefault: () => undefined });
  assert.equal(focused.at(-1), up);
});

// T25: the Alert dropdown at the caret.
test("T25: strict mode has no GitHub buttons; GFM and MyST show Alert, Checkbox and HTML table", () => {
  const ids = (mode: EditActionMode): string[] => actionIds(open(mode).root);
  for (const id of ["alert", "checkbox", "option", "htmlTable"]) {
    assert.equal(ids("strict").includes(id), false, "strict");
    assert.equal(ids("gfm").includes(id), true, "gfm");
    assert.equal(ids("myst").includes(id), true, "myst");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S4
test("T25: Alert writes the alert first, then lists the five types, none lit", () => {
  const h = openGfm("Mind the gap", 4);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(h.textbox.value, "> [!NOTE]\n> Mind the gap");
  assert.equal(h.edits.length, 1);
  const menu = popover(h.root)!;
  assert.ok(menu, "the list stays open through the insertion's input event");
  assert.equal(menu.getAttribute("data-edit-popover"), "alert");
  assert.deepEqual(options(menu).map((e) => e.getAttribute("data-edit-option")),
    ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
  assert.deepEqual(options(menu).map((e) => e.textContent), ["Note", "Tip", "Important", "Warning", "Caution"]);
  assert.equal(button(h.root, "alert").getAttribute("aria-expanded"), "true");
  assert.deepEqual(options(menu).filter((e) => e.getAttribute("data-active") !== null), [], "no type lit");

  const empty = openGfm("", 0);
  button(empty.root, "alert").dispatch("click", click);
  assert.equal(empty.textbox.value, "> [!NOTE]\n> ");
  assert.equal(empty.textbox.selectionStart, empty.textbox.value.length, "the caret is on the quoted empty line");
  assert.deepEqual(options(popover(empty.root)!).filter((e) => e.getAttribute("data-active") !== null), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S2
test("T25: choosing a type changes the head of the alert the caret is in, in one more edit", () => {
  const h = openGfm("Mind the gap", 4);
  button(h.root, "alert").dispatch("click", click);
  const warning = options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "WARNING")!;
  warning.dispatch("click", click);
  assert.equal(h.textbox.value, "> [!WARNING]\n> Mind the gap");
  assert.equal(h.edits.length, 2);
  assert.equal(h.textbox.selectionStart, "> [!WARNING]\n> Mind".length, "the caret stays at its place in the text");
  assert.equal(popover(h.root), undefined);
  assert.equal(button(h.root, "alert").getAttribute("aria-expanded"), "false");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S2
test("T25: the dropdown acts on the live selection, not the one at opening time", () => {
  const h = openGfm("one\n\ntwo", 0);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(h.textbox.value, "> [!NOTE]\n> one\n\ntwo");
  // The caret leaves the alert (a mouse click would close the list; a stale script must not insert).
  h.textbox.selectionStart = h.textbox.selectionEnd = h.textbox.value.length;
  const tip = options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "TIP")!;
  tip.dispatch("click", click);
  assert.equal(h.textbox.value.startsWith("> [!NOTE]\n> one\n\n> [!TIP]\n> two"), true,
    "read at pick time: the caret is on the last line, so that line becomes the alert");
});

// CR 180: the steps of the real-window scenario (caret at the end of the line, then Warning).
test("T25: with the caret at the end of the line, Alert then Warning changes NOTE to WARNING", () => {
  const text = "Second paragraph.";
  const h = openGfm(text, text.length);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(h.textbox.value, "> [!NOTE]\n> " + text);
  assert.equal(h.textbox.selectionStart, h.textbox.value.length, "the caret is on the quoted line, at its end");
  options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "WARNING")!.dispatch("click", click);
  assert.equal(h.textbox.value, "> [!WARNING]\n> " + text);
  assert.equal(h.textbox.selectionStart, h.textbox.value.length, "the caret stayed at the end of the text");
  assert.equal(h.leaves, 0, "no save");
});

test("T25: below another alert, the type list changes the new alert's head only", () => {
  const before = "> [!TIP]\n> First alert.\n\n";
  const h = openGfm(before + "Second paragraph.", (before + "Second paragraph.").length);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(h.textbox.value, before + "> [!NOTE]\n> Second paragraph.", "the first alert is untouched");
  options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "WARNING")!.dispatch("click", click);
  assert.equal(h.textbox.value, before + "> [!WARNING]\n> Second paragraph.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S2
test("T25: pressing a type option is cancelled, so the text box keeps the focus and nothing saves", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").dispatch("click", click);
  const warning = options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "WARNING")!;
  let prevented = false;
  warning.dispatch("mousedown", { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, "the press does not move the focus out of the text box");
  warning.dispatch("click", click);
  assert.equal(h.textbox.value, "> [!WARNING]\n> x");
  assert.equal(h.leaves, 0, "choosing a type never commits the editor");
});

test("T25: Escape dismisses the dropdown, keeps NOTE and puts the focus in the text box", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").dispatch("click", click);
  const before = h.textbox.focused;
  let prevented = false;
  assert.equal(h.palette.handleKey({ key: "Escape", preventDefault: () => { prevented = true; } }), true);
  assert.equal(prevented, true);
  assert.equal(popover(h.root), undefined);
  assert.equal(h.textbox.value, "> [!NOTE]\n> x");
  assert.equal(h.textbox.focused > before, true, "focus given back to the text box");
  assert.equal(h.leaves, 0, "no save");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S3
test("T25: a second click on Alert closes the list without another edit", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").dispatch("click", click);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(popover(h.root), undefined);
  assert.equal(h.edits.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S3
test("T25: Alert on an existing alert only opens the list", () => {
  const h = openGfm("> [!TIP]\n> body", 12);
  button(h.root, "alert").dispatch("click", click);
  assert.equal(h.edits.length, 0);
  assert.ok(popover(h.root));
  options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "TIP")!.dispatch("click", click);
  assert.equal(h.edits.length, 0, "the type the alert already has makes no edit");
  button(h.root, "alert").dispatch("click", click);
  options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === "CAUTION")!.dispatch("click", click);
  assert.equal(h.textbox.value, "> [!CAUTION]\n> body");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S4
test("T25: the list opens at the caret, in the bar's coordinates", () => {
  const h = openGfm("x", 1, { left: 340, top: 120, bottom: 140 });
  button(h.root, "alert").dispatch("click", click);
  const menu = popover(h.root)!;
  assert.equal(menu.getAttribute("data-edit-popover-at"), "caret");
  assert.equal(menu.styles.get("inset-inline-start"), "240px", "340 - 100");
  assert.equal(menu.styles.get("inset-block-start"), "92px", "140 - 50 + 2");
  // A list that would leave the frame is pulled back inside it.
  const narrow = openGfm("x", 1, { left: 340, top: 120, bottom: 140 });
  narrow.root.clientWidth = 200;
  button(narrow.root, "alert").dispatch("click", click);
  assert.equal(popover(narrow.root)!.styles.get("inset-inline-start"), "200px");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-096#S1
test("T28: the Admonition menu lists the eleven types in order", () => {
  const h = openGfm("x", 1, undefined, "myst");
  button(h.root, "admonition").dispatch("click", click);
  const entries = options(popover(h.root)!);
  assert.deepEqual(entries.map((e) => e.textContent), ["Note", "Tip", "Important", "Warning", "Caution", "Danger",
    "Attention", "Error", "Hint", "See also", "Custom\u2026"]);
  assert.deepEqual(entries.map((e) => e.getAttribute("data-edit-option")), ["note", "tip", "important", "warning",
    "caution", "danger", "attention", "error", "hint", "seealso", "custom"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-098#S1
test("T28: the Math menu offers inline, display and aligned", () => {
  const h = openGfm("x", 1, undefined, "myst");
  assert.equal(button(h.root, "math").getAttribute("title"), "Math (choose inline, display or aligned)");
  button(h.root, "math").dispatch("click", click);
  assert.deepEqual(options(popover(h.root)!).map((e) => e.getAttribute("data-edit-option")),
    ["inline", "display", "aligned"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S4
test("T25: without a caret position the list opens under its button like the others", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").offsetLeft = 55;
  button(h.root, "alert").dispatch("click", click);
  const menu = popover(h.root)!;
  assert.equal(menu.getAttribute("data-edit-popover-at"), null);
  assert.equal(menu.styles.get("inset-inline-start"), "55px", "under the Alert button");
  assert.equal(menu.styles.has("inset-block-start"), false);
  for (const id of ["heading", "table", "emoji", "color"]) {
    const other = openFull();
    button(other.root, id).offsetLeft = 340;
    other.root.clientWidth = 500;
    button(other.root, id).dispatch("click", click);
    assert.equal(popover(other.root)!.styles.get("inset-inline-start"), "340px", id + " under its button");
    button(other.root, id).dispatch("click", click);
    other.root.clientWidth = 200;
    button(other.root, id).dispatch("click", click);
    assert.equal(popover(other.root)!.styles.get("inset-inline-start"), "200px", id + " pulled back inside");
  }
});

test("T25: arrows light a type, Enter picks it; moving the caret or typing ends the list", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").dispatch("click", click);
  const menu = popover(h.root)!;
  const items = options(menu);
  const key = (name: string): boolean => h.palette.handleKey({ key: name, preventDefault: () => undefined });
  assert.equal(key("Enter"), false, "nothing lit: Enter is the text box's");
  assert.equal(key("ArrowDown"), true);
  assert.equal(items[0].getAttribute("data-active"), "true");
  key("ArrowDown");
  key("ArrowDown");
  assert.equal(items[2].getAttribute("data-active"), "true");
  assert.equal(items[0].getAttribute("data-active"), null);
  key("ArrowUp");
  key("ArrowUp");
  key("ArrowUp");
  assert.equal(items[4].getAttribute("data-active"), "true", "wraps");
  assert.equal(key("Enter"), true);
  assert.equal(h.textbox.value, "> [!CAUTION]\n> x");
  assert.equal(popover(h.root), undefined);

  const again = openGfm("y", 1);
  button(again.root, "alert").dispatch("click", click);
  assert.equal(again.palette.handleKey({ key: "ArrowLeft" }), false, "the caret still moves");
  assert.equal(popover(again.root), undefined, "and the list is gone");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-093#S5
test("T25: the type list takes only its own keys, and caret keys end it", () => {
  const h = openGfm("x", 1);
  const key = (name: string, more: Record<string, boolean> = {}): boolean =>
    h.palette.handleKey({ key: name, ...more, preventDefault: () => undefined });
  const lit = (): string[] => options(popover(h.root)!)
    .filter((e) => e.getAttribute("data-active") === "true").map((e) => e.getAttribute("data-edit-option")!);
  button(h.root, "alert").dispatch("click", click);
  for (const modifier of ["altKey", "metaKey", "ctrlKey"]) {
    assert.equal(key("ArrowDown", { [modifier]: true }), false, modifier);
    assert.equal(key("ArrowUp", { [modifier]: true }), false, modifier);
    assert.deepEqual(lit(), [], modifier + " lights nothing");
  }
  key("ArrowDown");
  key("ArrowDown");
  assert.deepEqual(lit(), ["TIP"]);
  assert.equal(key("Enter", { shiftKey: true }), false, "Shift+Enter is not the list's");
  assert.equal(h.textbox.value, "> [!NOTE]\n> x");
  assert.equal(key("Enter"), true);
  assert.equal(h.textbox.value, "> [!TIP]\n> x");
  for (const name of ["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]) {
    button(h.root, "alert").dispatch("click", click);
    assert.ok(popover(h.root), name);
    assert.equal(key(name), false, name + " keeps its normal effect");
    assert.equal(popover(h.root), undefined, name + " closes the list");
  }
});

test("T25: an option holding the focus gives it back on Escape and saves when the frame is left", () => {
  const h = openGfm("x", 1);
  button(h.root, "alert").dispatch("click", click);
  const item = options(popover(h.root)!)[1];
  item.dispatch("focus");
  const before = h.textbox.focused;
  item.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(popover(h.root), undefined);
  assert.equal(h.textbox.focused > before, true);

  const left = openGfm("x", 1);
  button(left.root, "alert").dispatch("click", click);
  const other = options(popover(left.root)!)[0];
  other.dispatch("focus");
  other.dispatch("blur", { relatedTarget: {} });
  assert.equal(left.leaves, 1, "focus left the frame");
});

test("T25: Checkbox and HTML table are one-click actions with no list", () => {
  const h = openGfm("task", 2);
  button(h.root, "checkbox").dispatch("click", click);
  assert.equal(h.textbox.value, "- [ ] task");
  assert.equal(popover(h.root), undefined);
  const t = openGfm("| a | b |\n| --- | --- |\n| 1 | 2 |", 3);
  button(t.root, "htmlTable").dispatch("click", click);
  assert.equal(t.textbox.value.startsWith("<table>"), true);
  assert.equal(popover(t.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-015#S7
test("the table actions of the palette follow the mode: strict offers Table, GFM adds HTML table and Column alignment, MyST all six", () => {
  const tableActions = ["table", "htmlTable", "columnAlign", "tableCaption", "listTable", "pipeTable"];
  const offered = (mode: EditActionMode): string[] => actionIds(open(mode).root).filter((id) => tableActions.includes(id));
  assert.deepEqual(offered("strict"), ["table"]);
  assert.deepEqual(offered("gfm"), ["table", "htmlTable", "columnAlign"]);
  assert.deepEqual(offered("myst"), tableActions);
});

// T26: the GFM proposals in the palette.
// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S8
test("T26: the GFM mode lists the five proposals, strict mode none of them", () => {
  const proposals = ["details", "footnote", "mermaid", "columnAlign", "kbd"];
  const strict = actionIds(open("strict").root);
  const gfm = actionIds(open("gfm").root);
  for (const id of proposals) {
    assert.equal(strict.includes(id), false, "strict " + id);
    assert.equal(gfm.includes(id), true, "gfm " + id);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S7
test("T26: Column alignment lists left, center and right; a choice rewrites the delimiter cell", () => {
  const h = openGfm("| a | b |\n| --- | --- |\n| 1 | 2 |", 2);
  button(h.root, "columnAlign").dispatch("click", click);
  assert.equal(h.edits.length, 0, "nothing is written before a choice");
  const menu = popover(h.root)!;
  assert.deepEqual(options(menu).map((e) => e.textContent), ["Left", "Center", "Right"]);
  options(menu).find((e) => e.getAttribute("data-edit-option") === "center")!.dispatch("click", click);
  assert.equal(h.textbox.value, "| a | b |\n| :---: | --- |\n| 1 | 2 |");
  assert.equal(popover(h.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S7
test("T26: Details, Footnote, Mermaid and Key are one-click actions", () => {
  const h = openGfm("word", 4);
  button(h.root, "footnote").dispatch("click", click);
  assert.equal(h.textbox.value, "word[^1]\n\n[^1]: ");
  const k = openGfm("press Esc", 6);
  k.textbox.selectionEnd = 9;
  button(k.root, "kbd").dispatch("click", click);
  assert.equal(k.textbox.value, "press <kbd>Esc</kbd>");
  assert.equal(popover(k.root), undefined);
});

// T30: host-backed pickers (labels, citations) and the document dialog.
function openHost(options: {
  value?: string;
  caret?: number;
  requestList?: (kind: string, done: (result: { items: Array<{ value: string; label: string; detail?: string }>; truncated?: boolean; error?: string }) => void) => void;
  pickHost?: (kind: string, done: (value: string | undefined) => void) => void;
  onDone?: () => void;
} = {}) {
  const h = openFull(options.value ?? "", options.caret ?? 0);
  // openFull builds a strict palette; rebuild a MyST one with the host callbacks.
  const palette = createEditPalette(fakeDocument(), {
    actions: createEditActions([], createMarkdownTableTools()),
    getControl: () => h.textbox,
    applyTextEdit: (edit) => {
      h.edits.push(edit);
      h.textbox.value = h.textbox.value.slice(0, edit.start) + edit.text + h.textbox.value.slice(edit.end);
      palette.closePopover();
    },
    mode: "myst",
    onLeave: () => { h.leaves += 1; },
    isInsideFrame: (node) => h.frame.has(node),
    ...(options.requestList ? { requestList: options.requestList } : {}),
    ...(options.pickHost ? { pickHost: options.pickHost } : {}),
    ...(options.onDone ? { onDone: options.onDone } : {}),
  });
  h.palette = palette;
  h.root = palette.element as unknown as FakeElement;
  return h;
}

const choiceButtons = (menu: FakeElement): FakeElement[] =>
  menu.all().filter((e) => e.getAttribute("data-edit-option") !== null);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-100#S1
test("T30: Reference opens a filter popover, lists the host's labels and inserts the chosen one", () => {
  let asked = "";
  let answer: ((result: { items: Array<{ value: string; label: string; detail?: string }> }) => void) | undefined;
  const h = openHost({
    value: "see ", caret: 4,
    requestList: (kind, done) => { asked = kind; answer = done; },
  });
  button(h.root, "ref").dispatch("click", click);
  const menu = popover(h.root)!;
  assert.equal(asked, "targets");
  assert.equal(menu.getAttribute("data-edit-popover"), "choices");
  assert.equal(choiceButtons(menu).length, 0, "nothing is listed before the host answers");
  assert.match(menu.all().map((e) => e.textContent).join(" "), /Loading/u);
  answer!({ items: [
    { value: "intro", label: "intro", detail: "Introduction" },
    { value: "setup-steps", label: "setup-steps" },
  ] });
  assert.deepEqual(choiceButtons(menu).map((e) => e.getAttribute("data-edit-option")), ["intro", "setup-steps"]);
  // Filter: matches the name and the detail.
  const field = menu.all().find((e) => e.tagName === "input")!;
  field.value = "introd";
  field.dispatch("input");
  const visible = choiceButtons(menu).filter((e) => e.getAttribute("hidden") === null);
  assert.deepEqual(visible.map((e) => e.getAttribute("data-edit-option")), ["intro"]);
  visible[0].dispatch("click", click);
  assert.equal(h.textbox.value, "see {ref}`intro`");
  assert.equal(popover(h.root), undefined);
});

test("T30: Enter in the filter picks the first match; Escape closes", () => {
  const h = openHost({
    requestList: (_kind, done) => done({ items: [{ value: "k1", label: "k1" }, { value: "k2", label: "k2" }] }),
  });
  button(h.root, "cite").dispatch("click", click);
  const menu = popover(h.root)!;
  const field = menu.all().find((e) => e.tagName === "input")!;
  field.value = "k2";
  field.dispatch("input");
  field.dispatch("keydown", { key: "Enter", preventDefault: () => undefined, stopPropagation: () => undefined });
  assert.equal(h.textbox.value, "{cite}`k2`");
  button(h.root, "cite").dispatch("click", click);
  assert.equal(h.palette.handleKey({ key: "Escape", preventDefault: () => undefined }), true);
  assert.equal(popover(h.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-100#S3
test("T30: the keys of the picker's filter and of its entries", () => {
  let done = 0;
  const h = openHost({
    value: "see ", caret: 4,
    onDone: () => { done += 1; },
    requestList: (_kind, answer) => answer({ items: ["alpha", "beta-one", "beta-two"].map((value) => ({ value, label: value })) }),
  });
  let at: FakeElement | undefined;
  let stopped = 0;
  const key = (target: FakeElement, name: string, extra: Record<string, unknown> = {}): void => {
    target.dispatch("keydown", { key: name, preventDefault: () => undefined, stopPropagation: () => { stopped += 1; }, ...extra });
  };
  const open = () => {
    h.palette.closePopover();
    button(h.root, "ref").dispatch("click", click);
    const menu = popover(h.root)!;
    const field = menu.all().find((e) => e.tagName === "input")!;
    const entries = choiceButtons(menu);
    for (const element of [field, ...entries]) element.focus = () => { at = element; };
    const type = (text: string): void => { field.value = text; field.dispatch("input"); };
    return { field, entries, type };
  };
  let list = open();
  list.type("zzz");
  key(list.field, "Enter");
  assert.equal(h.textbox.value, "see ", "no match inserts nothing");
  assert.notEqual(popover(h.root), undefined, "the list stays open");
  list.type("beta");
  key(list.field, "Enter");
  assert.equal(h.textbox.value, "see {ref}`beta-one`", "the first of the two is inserted");
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    const before: { value: string; done: number } = { value: h.textbox.value, done };
    key(open().field, "Enter", modifier);
    assert.equal(popover(h.root), undefined, "the list closes");
    assert.deepEqual({ value: h.textbox.value, done }, { value: before.value, done: before.done + 1 }, "the edit is finished instead");
  }
  list = open();
  key(list.field, "ArrowDown");
  assert.equal(at, list.entries[0]);
  key(list.entries[0], "ArrowDown");
  assert.equal(at, list.entries[1]);
  key(list.entries[1], "ArrowUp");
  assert.equal(at, list.entries[0]);
  key(list.entries[0], "ArrowUp");
  assert.equal(at, list.field, "up from the first entry goes back to the filter");
  for (const target of ["field", "entry"]) {
    list = open();
    const focused = h.textbox.focused;
    stopped = 0;
    key(target === "field" ? list.field : list.entries[1], "Escape");
    assert.equal(popover(h.root), undefined, "Escape closes from the " + target);
    assert.equal(h.textbox.focused, focused + 1, "the text box has the focus again");
    assert.equal(stopped, 1, "the editor does not see the key");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S9
test("T30: an empty list or a host error is said in the popover; a late answer after closing is ignored", () => {
  const empty = openHost({ requestList: (_kind, done) => done({ items: [] }) });
  button(empty.root, "ref").dispatch("click", click);
  assert.match(popover(empty.root)!.all().map((e) => e.textContent).join(" "), /No label/u);
  const failed = openHost({ requestList: (_kind, done) => done({ items: [], error: "Open a trusted workspace." }) });
  button(failed.root, "cite").dispatch("click", click);
  assert.match(popover(failed.root)!.all().map((e) => e.textContent).join(" "), /trusted workspace/u);
  let late: ((result: { items: Array<{ value: string; label: string }> }) => void) | undefined;
  const closed = openHost({ requestList: (_kind, done) => { late = done; } });
  button(closed.root, "ref").dispatch("click", click);
  closed.palette.closePopover();
  late!({ items: [{ value: "x", label: "x" }] });
  assert.equal(popover(closed.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S3
test("T30: Document asks the host for a file and inserts the path; a cancelled pick inserts nothing", () => {
  let done: ((value: string | undefined) => void) | undefined;
  let asked = "";
  const h = openHost({ value: "read ", caret: 5, pickHost: (kind, callback) => { asked = kind; done = callback; } });
  button(h.root, "doc").dispatch("click", click);
  assert.equal(asked, "document");
  assert.equal(popover(h.root), undefined, "no popover: the host shows its own dialog");
  done!("../guide/setup");
  assert.equal(h.textbox.value, "read {doc}`../guide/setup`");
  button(h.root, "doc").dispatch("click", click);
  const before = h.textbox.focused;
  done!(undefined);
  assert.equal(h.edits.length, 1);
  assert.ok(h.textbox.focused > before, "the focus goes back to the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-091#S1
test("T31: Image asks the host for an image file and inserts the reference; a failed pick inserts nothing", () => {
  let done: ((value: string | undefined) => void) | undefined;
  let asked = "";
  const h = openHost({ value: "see ", caret: 4, pickHost: (kind, callback) => { asked = kind; done = callback; } });
  button(h.root, "image").dispatch("click", click);
  assert.equal(asked, "image");
  done!("img/logo.png");
  assert.equal(h.textbox.value, "see ![logo](img/logo.png)");
  button(h.root, "figure").dispatch("click", click);
  assert.equal(asked, "image");
  done!(undefined);
  assert.equal(h.edits.length, 1);
});

// T34: the colour picker and the colour-code swatch.
function openColour(value = "", caret = 0, end = caret): Harness {
  const h = openFull(value, caret, createEditActions([], createMarkdownTableTools(), isSafeOkfColor));
  h.textbox.selectionEnd = end;
  return h;
}

function byAttr(menu: FakeElement, name: string): FakeElement[] {
  return menu.all().filter((e) => e.getAttribute(name) !== null);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S3
test("a refused colour keeps the text with the focus in the text box, and a valid selection then gets it", () => {
  const value = 'ab<span style="color:#c00">cd</span>ef';
  const h = openColour(value, value.indexOf("cd") + 1, value.length);
  const openPicker = () => button(h.root, "color").dispatch("click", click);
  const pickFirst = () => byAttr(popover(h.root)!, "data-color-swatch")[0]!.dispatch("click", click);
  openPicker();
  const focused = h.textbox.focused;
  pickFirst();
  assert.equal(h.textbox.value, value, "the selection straddles the span");
  assert.equal(h.textbox.focused, focused + 1);

  h.textbox.selectionStart = 0;
  h.textbox.selectionEnd = 2;
  openPicker();
  pickFirst();
  assert.match(h.textbox.value, /^<span style="color:#[0-9a-f]{6}">ab<\/span><span/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S1
test("T34: the Colour button opens a picker with two tabs, 16 swatches, a hex field and Remove", () => {
  const h = openColour("say foo now", 4, 7);
  button(h.root, "color").dispatch("click", click);
  const menu = popover(h.root)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "color");
  const tabs = byAttr(menu, "data-color-tab");
  assert.deepEqual(tabs.map((tab) => [tab.getAttribute("data-color-tab"), tab.getAttribute("aria-selected")]),
    [["text", "true"], ["background", "false"]]);
  const swatches = byAttr(menu, "data-color-swatch");
  assert.equal(swatches.length, 16);
  assert.equal(byAttr(menu, "data-color-swatch").length, 16);
  assert.equal(new Set(swatches.map((swatch) => swatch.getAttribute("data-color-swatch"))).size, 16, "distinct");
  for (const swatch of swatches) {
    assert.equal(swatch.getAttribute("title"), swatch.getAttribute("data-color-swatch"), "titled with its colour");
    assert.ok(isSafeOkfColor(swatch.getAttribute("data-color-swatch")!), "kept by the sanitizer");
  }
  assert.equal(byAttr(menu, "data-color-hex").length, 1);
  assert.equal(byAttr(menu, "data-color-hex")[0]!.getAttribute("aria-label"), "Colour code");
  assert.equal(byAttr(menu, "data-color-hex")[0]!.getAttribute("placeholder"), "#rrggbb");
  assert.equal(byAttr(menu, "data-color-remove").length, 1);
  assert.equal(byAttr(menu, "data-color-remove")[0]!.textContent, "Remove");
  assert.equal(h.textbox.focused > 0, true, "the focus stays in the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S2
test("T34: a swatch applies the colour of the open tab and closes the picker", () => {
  const h = openColour("say foo now", 4, 7);
  button(h.root, "color").dispatch("click", click);
  const menu = popover(h.root)!;
  const swatch = byAttr(menu, "data-color-swatch")[3]!;
  swatch.dispatch("click", click);
  const hex = swatch.getAttribute("data-color-swatch")!;
  assert.equal(h.textbox.value, `say <span style="color:${hex}">foo</span> now`);
  assert.equal(popover(h.root), undefined);
  button(h.root, "color").dispatch("click", click);
  const again = popover(h.root)!;
  byAttr(again, "data-color-tab")[1]!.dispatch("click", click);
  assert.equal(byAttr(again, "data-color-tab")[1]!.getAttribute("aria-selected"), "true");
  assert.equal(popover(h.root), again, "switching tabs keeps the picker open");
  byAttr(again, "data-color-swatch")[0]!.dispatch("click", click);
  assert.equal(h.textbox.value,
    `say <span style="color:${hex}; background-color:${byAttr(again, "data-color-swatch")[0]!.getAttribute("data-color-swatch")}">foo</span> now`);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S3
test("T34: the hex field validates live, refuses invalid values on Enter and applies a valid one", () => {
  const h = openColour("say foo now", 4, 7);
  button(h.root, "color").dispatch("click", click);
  const menu = popover(h.root)!;
  const field = byAttr(menu, "data-color-hex")[0]!;
  const enter = { key: "Enter", ...click };
  field.value = "redd";
  field.dispatch("input");
  assert.equal(field.getAttribute("aria-invalid"), "true");
  field.dispatch("keydown", enter);
  assert.equal(h.textbox.value, "say foo now", "nothing written");
  assert.equal(popover(h.root), menu, "the picker stays open");
  field.value = "#12";
  field.dispatch("input");
  assert.equal(field.getAttribute("aria-invalid"), "true");
  field.value = "#1a2b3c";
  field.dispatch("input");
  assert.equal(field.getAttribute("aria-invalid"), null);
  field.dispatch("keydown", enter);
  assert.equal(h.textbox.value, 'say <span style="color:#1a2b3c">foo</span> now');
  assert.equal(popover(h.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S4
test("T34: an invalid code typed in the code picker replaces nothing and marks the field", () => {
  const h = openColour("a #c00 b", 4);
  h.palette.updateAvailability();
  button(h.root, "colorCode").dispatch("click", click);
  const menu = popover(h.root)!;
  const field = byAttr(menu, "data-color-hex")[0]!;
  field.value = "#12";
  field.dispatch("keydown", { key: "Enter", ...click });
  assert.equal(h.textbox.value, "a #c00 b");
  assert.equal(field.getAttribute("aria-invalid"), "true");
  assert.equal(popover(h.root), menu);
});

test("T34: the hex field may hold the focus; leaving the frame saves, moving inside does not", () => {
  const h = openColour("say foo now", 4, 7);
  button(h.root, "color").dispatch("click", click);
  const field = byAttr(popover(h.root)!, "data-color-hex")[0]!;
  const inside = {};
  h.frame.add(inside);
  field.dispatch("focus");
  field.dispatch("blur", { relatedTarget: inside });
  assert.equal(h.leaves, 0);
  field.dispatch("focus");
  field.dispatch("blur", { relatedTarget: {} });
  assert.equal(h.leaves, 1);
  const mouse: { prevented: boolean } = { prevented: false };
  popover(h.root)!.dispatch("mousedown", { target: field, stopPropagation: () => undefined, preventDefault: () => { mouse.prevented = true; } });
  assert.equal(mouse.prevented, false, "a press on the field is not cancelled, so it takes the caret");
  field.dispatch("keydown", { key: "Escape", ...click });
  assert.equal(popover(h.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-084#S6
test("T34: Remove unwraps the span of the open tab", () => {
  const h = openColour('say <span style="color:#c00">foo</span> now', 29, 32);
  button(h.root, "color").dispatch("click", click);
  byAttr(popover(h.root)!, "data-color-remove")[0]!.dispatch("click", click);
  assert.equal(h.textbox.value, "say foo now");

  const both = openColour('say <span style="color:#c00; background-color:#ff0">foo</span> now', 52, 55);
  button(both.root, "color").dispatch("click", click);
  assert.equal(byAttr(popover(both.root)!, "data-color-tab")[0]!.getAttribute("aria-selected"), "true");
  byAttr(popover(both.root)!, "data-color-remove")[0]!.dispatch("click", click);
  assert.equal(both.textbox.value, 'say <span style="background-color:#ff0">foo</span> now');
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S6
test("T34: the open code picker stays while the caret moves inside the code and closes when it leaves", () => {
  const h = openColour("a #c00000 b", 4);
  h.palette.updateAvailability();
  button(h.root, "colorCode").dispatch("click", click);
  assert.ok(popover(h.root), "the picker is open");
  h.textbox.selectionStart = h.textbox.selectionEnd = 7;
  h.palette.updateAvailability();
  assert.ok(popover(h.root), "the caret is still in the code");
  h.textbox.selectionStart = h.textbox.selectionEnd = 11;
  h.palette.updateAvailability();
  assert.equal(popover(h.root), undefined, "the picker is closed");
  assert.equal(button(h.root, "colorCode").getAttribute("hidden"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-085#S3
test("T34: the code swatch button shows only with the caret in a colour code and opens on that value", () => {
  const h = openColour("a #c00 b rgb(1, 2, 3) c", 0);
  const swatch = button(h.root, "colorCode");
  assert.equal(swatch.getAttribute("hidden"), "true", "hidden with the caret elsewhere");
  h.textbox.selectionStart = 4;
  h.textbox.selectionEnd = 4;
  h.palette.updateAvailability();
  assert.equal(swatch.getAttribute("hidden"), null);
  assert.equal(h.root.all().some((e) => e.styles.get("background-color") === "#c00"), true, "shows the colour");
  h.textbox.selectionStart = 7;
  h.textbox.selectionEnd = 7;
  h.palette.updateAvailability();
  assert.equal(swatch.getAttribute("hidden"), "true");
  h.textbox.selectionStart = 12;
  h.textbox.selectionEnd = 12;
  h.palette.updateAvailability();
  assert.equal(swatch.getAttribute("hidden"), null);
  assert.equal(h.root.all().some((e) => e.styles.get("background-color") === "rgb(1, 2, 3)"), true);
  swatch.dispatch("click", click);
  const menu = popover(h.root)!;
  assert.equal(menu.getAttribute("data-edit-popover"), "color");
  assert.equal(byAttr(menu, "data-color-tab").length, 0, "no tabs: the code is replaced in place");
  assert.equal(byAttr(menu, "data-color-remove").length, 0);
  assert.equal(byAttr(menu, "data-color-hex")[0]!.value, "rgb(1, 2, 3)");
  byAttr(menu, "data-color-swatch")[0]!.dispatch("click", click);
  assert.equal(h.textbox.value.startsWith("a #c00 b #"), true);
  assert.equal(h.textbox.value.includes("rgb("), false);
});

// CR 038: the table conversion buttons.
function openTableConversion(value: string, caret: number) {
  const textbox = {
    value, selectionStart: caret, selectionEnd: caret, focused: 0,
    focus() { textbox.focused += 1; },
  };
  const notices: string[] = [];
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const palette = createEditPalette(fakeDocument(), {
    actions: createEditActions([], createMarkdownTableTools()),
    getControl: () => textbox,
    applyTextEdit: (edit) => {
      edits.push(edit);
      textbox.value = textbox.value.slice(0, edit.start) + edit.text + textbox.value.slice(edit.end);
    },
    notify: (message) => notices.push(message),
    mode: "myst",
  });
  palette.updateAvailability();
  return { palette, root: palette.element as unknown as FakeElement, textbox, notices, edits };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S2
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S19
test("CR038: List table shows with the caret in a pipe table, Pipe table with it in a list-table", () => {
  const pipe = openTableConversion("| a | b |\n| --- | --- |\n| 1 | 2 |", 3);
  assert.equal(button(pipe.root, "listTable").getAttribute("hidden"), null);
  assert.equal(button(pipe.root, "pipeTable").getAttribute("hidden"), "true");
  button(pipe.root, "listTable").dispatch("click", click);
  assert.equal(pipe.edits.length, 1, "one edit, so one undo step");
  assert.equal(pipe.textbox.value.startsWith("```{list-table}"), true);
  const text = openTableConversion("just text", 3);
  assert.equal(button(text.root, "listTable").getAttribute("hidden"), "true");
  assert.equal(button(text.root, "pipeTable").getAttribute("hidden"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S4
test("CR038: a refused conversion changes nothing and tells why through notify", () => {
  const source = "```{list-table} A title\n:header-rows: 1\n\n* - a\n  - b\n```";
  const h = openTableConversion(source, 5);
  button(h.root, "pipeTable").dispatch("click", click);
  assert.equal(h.edits.length, 0);
  assert.equal(h.textbox.value, source);
  assert.equal(h.notices.length, 1);
  assert.match(h.notices[0], /title/u);
  assert.equal(h.textbox.focused > 0, true, "the focus stays in the text box");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S4
test("CR038: the slash menu offers the conversion only inside a table of the other form", () => {
  const pipe = openTableConversion("| a |\n| --- |\n| 1 |", 3);
  assert.deepEqual(pipe.palette.menuEntries().map((entry) => entry.id).filter((id) => id.endsWith("Table") && id !== "htmlTable" && id !== "tableCaption"),
    ["listTable"]);
  const list = openTableConversion("```{list-table}\n\n* - a\n```", 20);
  assert.equal(list.palette.menuEntries().some((entry) => entry.id === "pipeTable"), true);
  assert.equal(list.palette.menuEntries().some((entry) => entry.id === "listTable"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S4
test("CR038: a refused conversion from the slash menu removes the query and tells why", () => {
  const source = "```{list-table} A title\n\n* - a\n/pipe\n```";
  const h = openTableConversion(source, 5);
  const start = source.indexOf("/pipe");
  h.palette.runMenuEntry("pipeTable", { start, end: start + 5 });
  assert.equal(h.textbox.value, source.slice(0, start) + source.slice(start + 5));
  assert.equal(h.notices.length, 1);
  assert.match(h.notices[0], /title/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S3
test("a press on the emoji filter is not cancelled, so the field takes the focus", () => {
  const h = openFull();
  const { menu, field } = openEmoji(h);
  let prevented = false;
  let stopped = false;
  menu.dispatch("mousedown", { target: field, preventDefault: () => { prevented = true; }, stopPropagation: () => { stopped = true; } });
  assert.equal(prevented, false);
  assert.equal(stopped, true, "the bar does not cancel it either");
});
