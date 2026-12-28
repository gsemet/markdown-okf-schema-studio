/** The type picker of the palette: the list that opens on the type of an alert or an admonition. */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { click, FakeElement, openGfm, options, popover, type Harness } from "./editPaletteDom";

// CR 244: the type picker, a list of types with their icons that opens when the caret is on the
// type of an alert or an admonition.
const pickerOptions = (h: Harness): string[] =>
  options(popover(h.root)!).map((e) => String(e.getAttribute("data-edit-option")));
const pick = (h: Harness, value: string): void =>
  options(popover(h.root)!).find((e) => e.getAttribute("data-edit-option") === value)!.dispatch("click", click);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
test("CR 244: the caret on the type of a GFM alert lists the five types with icons; a pick changes the type only", () => {
  const h = openGfm("> [!NOTE]\n> Mind the gap", 6);
  h.palette.updateAvailability();
  assert.deepEqual(pickerOptions(h), ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
  for (const item of options(popover(h.root)!)) {
    assert.ok(item.styles.get("--sphinx-edit-type-icon")?.startsWith("url("), "an icon per type");
  }
  assert.equal(h.edits.length, 0, "opening the list edits nothing");
  pick(h, "WARNING");
  assert.equal(h.textbox.value, "> [!WARNING]\n> Mind the gap");
  assert.equal(popover(h.root), undefined);
  h.palette.updateAvailability();
  assert.equal(popover(h.root), undefined, "the pick does not reopen the list under the caret");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S2
test("CR 244: a caret off the type, or in a plain quote, shows no type list", () => {
  const h = openGfm("> [!NOTE]\n> Mind the gap", 14);
  h.palette.updateAvailability();
  assert.equal(popover(h.root), undefined);
  const quote = openGfm("> Mind the gap", 6);
  quote.palette.updateAvailability();
  assert.equal(popover(quote.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S2
test("CR 244: arrows move, Enter picks and Escape closes the list, which stays closed on the same type", () => {
  const h = openGfm("> [!NOTE]\n> x", 6);
  h.palette.updateAvailability();
  assert.equal(h.palette.handleKey({ key: "ArrowDown" }), true);
  assert.equal(h.palette.handleKey({ key: "ArrowDown" }), true);
  assert.equal(h.palette.handleKey({ key: "Enter" }), true);
  assert.equal(h.textbox.value, "> [!TIP]\n> x");
  const e = openGfm("> [!NOTE]\n> x", 6);
  e.palette.updateAvailability();
  assert.equal(e.palette.handleKey({ key: "Escape" }), true);
  assert.equal(popover(e.root), undefined);
  assert.equal(e.textbox.value, "> [!NOTE]\n> x");
  e.palette.updateAvailability();
  assert.equal(popover(e.root), undefined, "the key release after Escape does not reopen it");
  e.textbox.selectionStart = e.textbox.selectionEnd = 12;
  e.palette.updateAvailability();
  e.textbox.selectionStart = e.textbox.selectionEnd = 5;
  e.palette.updateAvailability();
  assert.ok(popover(e.root), "back on the type, the list opens again");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
test("CR 244: the caret on the type of a MyST admonition lists the admonition types; a pick changes the type only", () => {
  const h = openGfm(":::{note} Title\nBody\n:::", 6, undefined, "myst");
  h.palette.updateAvailability();
  assert.deepEqual(pickerOptions(h), [
    "note", "tip", "important", "warning", "caution", "danger", "attention", "error", "hint", "seealso",
  ]);
  assert.ok(options(popover(h.root)!)[0].styles.get("--sphinx-edit-type-icon")?.startsWith("url("));
  pick(h, "danger");
  assert.equal(h.textbox.value, ":::{danger} Title\nBody\n:::");
  assert.equal(h.edits.length, 1);
  const off = openGfm(":::{note}\nBody\n:::", 14, undefined, "myst");
  off.palette.updateAvailability();
  assert.equal(popover(off.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S2
test("CR 244: the MyST list does not open in GFM mode, nor the GFM list in strict mode", () => {
  const gfm = openGfm(":::{note}\nBody\n:::", 6);
  gfm.palette.updateAvailability();
  assert.equal(popover(gfm.root), undefined);
  const strict = openGfm("> [!NOTE]\n> x", 6, undefined, "strict");
  strict.palette.updateAvailability();
  assert.equal(popover(strict.root), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S1
test("the type list opens in every mode of its syntax with no type lit, and a pick keeps the caret where it was", () => {
  for (const [mode, text] of [["myst", "> [!NOTE]\n> x"], ["full", "> [!NOTE]\n> x"], ["full", ":::{note}\nx\n:::"]] as const) {
    const h = openGfm(text, 5, undefined, mode);
    h.palette.updateAvailability();
    assert.ok(popover(h.root), mode + " " + text);
    assert.equal(options(popover(h.root)!).some((item) => item.getAttribute("data-active") !== null), false, "none lit");
  }
  const h = openGfm("> [!TIP]\n> Mind the gap", 14);
  h.textbox.selectionStart = h.textbox.selectionEnd = 6;
  h.palette.updateAvailability();
  pick(h, "CAUTION");
  assert.equal(h.textbox.value, "> [!CAUTION]\n> Mind the gap");
  assert.ok(h.textbox.selectionStart >= 4 && h.textbox.selectionStart <= 11, "the caret stays on the type");
  assert.equal(h.textbox.selectionStart, h.textbox.selectionEnd);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S2
test("a selection, or a caret elsewhere on the head line, shows no type list, and an open list closes when the caret leaves", () => {
  const selected = openGfm("> [!NOTE]\n> x", 4);
  selected.textbox.selectionEnd = 8;
  selected.palette.updateAvailability();
  assert.equal(popover(selected.root), undefined, "a selection");
  const title = openGfm(":::{note} Title\nBody\n:::", 12, undefined, "myst");
  title.palette.updateAvailability();
  assert.equal(popover(title.root), undefined, "the title of the head line");
  const left = openGfm("> [!NOTE]\n> x", 6);
  left.palette.updateAvailability();
  assert.ok(popover(left.root));
  left.textbox.selectionStart = left.textbox.selectionEnd = 12;
  left.palette.updateAvailability();
  assert.equal(popover(left.root), undefined, "the caret left the type");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-124#S2
test("the type list sits above the caret line when there is room above it, under it otherwise", () => {
  const top = (caretTop: number): string | undefined => {
    const h = openGfm("> [!NOTE]\n> x", 6, { left: 0, top: caretTop, bottom: caretTop + 20 });
    h.root.getBoundingClientRect = () => ({ left: 0, top: 100, bottom: 130 });
    Object.assign(FakeElement.prototype, { offsetHeight: 20 });
    try {
      h.palette.updateAvailability();
    } finally {
      delete (FakeElement.prototype as { offsetHeight?: number }).offsetHeight;
    }
    return popover(h.root)!.styles.get("inset-block-start");
  };
  assert.equal(top(200), "78px", "above: the caret top less the list and a gap");
  assert.equal(top(140), "62px", "no room above: under the caret line");
});
