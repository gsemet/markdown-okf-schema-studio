import * as assert from "node:assert/strict";
import { test } from "node:test";

import { type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { allDescendants, figureHarness, paletteButton } from "./runtimeTestSupport";

/** The card and grid forms of the edit palette (modules/directivePanel.ts). */

const paletteClick = { preventDefault: () => undefined, stopPropagation: () => undefined };

// Card and grid forms: the toolbar buttons and the slash menu open a form that writes the directive.
function directivePanelOf(harness: RuntimeHarness, kind: string): RuntimeElement | undefined {
  return harness.createdElements.find((element) =>
    element.getAttribute("data-sphinx-directive-panel") === kind && !element.removed);
}

function directiveField(harness: RuntimeHarness, name: string): RuntimeElement {
  const field = harness.createdElements.find((element) =>
    element.getAttribute("data-directive-field") === name && !element.removed);
  assert.ok(field, "directive field " + name);
  return field;
}

function directiveAction(harness: RuntimeHarness, name: string): RuntimeElement {
  const button = harness.createdElements.find((element) =>
    element.getAttribute("data-directive-action") === name && !element.removed);
  assert.ok(button, "directive action " + name);
  return button;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-125#S1
test("CR245: the Card button opens the card form and Insert writes the directive", () => {
  const { harness, textarea } = figureHarness("Intro.", 6);
  assert.equal(directivePanelOf(harness, "card"), undefined);
  paletteButton(harness, "card").dispatch("click", paletteClick);
  const panel = directivePanelOf(harness, "card");
  assert.ok(panel, "the form opens");
  assert.equal(panel.parentElement, textarea.parentElement);
  const around = textarea.parentElement!.childElements;
  assert.equal(around.indexOf(panel), around.indexOf(textarea) - 1, "between the palette and the text box");
  assert.deepEqual(["title", "header", "footer", "link"].map((name) => directiveField(harness, name).getAttribute("aria-label")),
    ["Title", "Header", "Footer", "Link"]);
  directiveField(harness, "title").value = "Decision";
  directiveField(harness, "header").value = "Accepted";
  directiveField(harness, "link").value = "https://example.org";
  directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(directivePanelOf(harness, "card"), undefined, "the form closes");
  assert.match(
    textarea.value,
    /^Intro\.\n\n:::\{card\} Decision\n:header: Accepted\n:link: https:\/\/example\.org\n\nContent\n:::/u,
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-125#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-125#S2
test("CR245: Escape and Cancel close the card form and leave the text unchanged, typing closes it", () => {
  const { harness, textarea } = figureHarness("Intro.", 6);
  paletteButton(harness, "card").dispatch("click", paletteClick);
  directiveField(harness, "title").dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(directivePanelOf(harness, "card"), undefined);
  assert.equal(textarea.value, "Intro.");


  const cancelled = figureHarness("Intro.", 6);
  paletteButton(cancelled.harness, "card").dispatch("click", paletteClick);
  directiveField(cancelled.harness, "title").value = "Dropped";
  directiveAction(cancelled.harness, "cancel").dispatch("click", { preventDefault: () => undefined });
  assert.ok(!directivePanelOf(cancelled.harness, "card"), "Cancel closes");
  assert.equal(cancelled.textarea.value, "Intro.");

  const typed = figureHarness("Intro.", 6);
  paletteButton(typed.harness, "card").dispatch("click", paletteClick);
  assert.ok(directivePanelOf(typed.harness, "card"));
  typed.textarea.value = "Intro. more";
  typed.textarea.dispatch("input", {});
  assert.ok(!directivePanelOf(typed.harness, "card"), "typing in the text box closes the form");
  assert.equal(typed.textarea.value, "Intro. more");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S1
test("CR245: the Grid button opens the grid form; a bad value keeps it open, a good one writes the grid", () => {
  const { harness, textarea } = figureHarness("Intro.", 6);
  paletteButton(harness, "grid").dispatch("click", paletteClick);
  assert.ok(directivePanelOf(harness, "grid"), "the form opens");
  directiveField(harness, "columns").value = "1 2 3 3";
  directiveField(harness, "cards").value = "40";
  directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.ok(directivePanelOf(harness, "grid"), "the form stays open");
  assert.equal(textarea.value, "Intro.");
  directiveField(harness, "cards").value = "3";
  directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(directivePanelOf(harness, "grid"), undefined);
  assert.match(textarea.value, /^Intro\.\n\n::::\{grid\} 1 2 3 3\n:gutter: 2\n\n:::\{grid-item-card\} Card 1\n/u);
  assert.equal(textarea.value.match(/\{grid-item-card\}/gu)?.length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-125#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S1
test("CR245: the slash menu opens the card and the grid forms and removes the typed query", () => {
  for (const [query, kind] of [["/card", "card"], ["/grid", "grid"]] as const) {
    const { harness, textarea } = figureHarness("Intro.\n", 7);
    textarea.value = "Intro.\n/";
    textarea.selectionStart = textarea.selectionEnd = textarea.value.length;
    textarea.dispatch("input", { data: "/", inputType: "insertText" });
    textarea.value = "Intro.\n" + query;
    textarea.selectionStart = textarea.selectionEnd = textarea.value.length;
    textarea.dispatch("input", { data: query.slice(-1), inputType: "insertText" });
    textarea.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
    assert.ok(directivePanelOf(harness, kind), "the " + kind + " form opens");
    assert.equal(textarea.value, "Intro.\n", "the query is removed");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S2
test("the grid form sits under the palette, says why it refuses a value, and Escape or Cancel leave the text", () => {
  for (const way of ["Escape", "cancel"]) {
    const { harness, textarea } = figureHarness("Intro.", 6);
    paletteButton(harness, "grid").dispatch("click", paletteClick);
    const panel = directivePanelOf(harness, "grid")!;
    const around = textarea.parentElement!.childElements;
    assert.equal(around.indexOf(panel), around.indexOf(textarea) - 1);
    assert.deepEqual(
      ["columns", "gutter", "cards", "headers", "footers", "links"]
        .map((name) => String(directiveField(harness, name).getAttribute("aria-label")).split(" ")[0]),
      ["Columns", "Gutter", "Cards", "Headers", "Footers", "Links"]);
    const status = allDescendants(panel).find((element) => element.getAttribute("data-directive-status") !== null)!;
    for (const [name, value, why] of [["columns", "13", /^Columns/u], ["gutter", "6", /^Gutter/u], ["cards", "25", /^Cards/u]] as const) {
      const field = directiveField(harness, name);
      const good = field.value;
      field.value = value;
      directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
      assert.match(status.textContent, why);
      assert.ok(directivePanelOf(harness, "grid"), "the form stays open");
      assert.equal(textarea.value, "Intro.");
      field.value = good;
    }
    if (way === "Escape") directiveField(harness, "columns").dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
    else directiveAction(harness, "cancel").dispatch("click", { preventDefault: () => undefined });
    assert.ok(!directivePanelOf(harness, "grid"), way);
    assert.equal(textarea.value, "Intro.");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S1
test("CR245: the grid form has per-card header, footer and link fields; too many entries keep it open", () => {
  const { harness, textarea } = figureHarness("Intro.", 6);
  paletteButton(harness, "grid").dispatch("click", paletteClick);
  directiveField(harness, "cards").value = "2";
  directiveField(harness, "headers").value = "Alpha|Beta|Gamma";
  directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.ok(directivePanelOf(harness, "grid"), "the form stays open");
  assert.equal(textarea.value, "Intro.");
  directiveField(harness, "headers").value = "Alpha|Beta";
  directiveField(harness, "footers").value = "|End";
  directiveField(harness, "links").value = "https://example.org";
  directiveAction(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(directivePanelOf(harness, "grid"), undefined);
  assert.match(textarea.value, /:::\{grid-item-card\} Card 1\n:link: https:\/\/example\.org\n\nAlpha\n\^\^\^\nContent\n:::/u);
  assert.match(textarea.value, /:::\{grid-item-card\} Card 2\n\nBeta\n\^\^\^\nContent\n\+\+\+\nEnd\n:::/u);
});
