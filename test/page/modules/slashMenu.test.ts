import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createEditActions } from "../../../src/page/modules/editActions";
import type { EditActionMode } from "../../../src/page/modules/editActions";
import { createEditPalette } from "../../../src/page/modules/editPalette";
import type { EditPaletteMenuEntry } from "../../../src/page/modules/editPalette";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";
import { createSlashMenu } from "../../../src/page/modules/slashMenu";
import { PALETTE_ICONS } from "../../../src/core/palette/paletteIcons";
import { CALLOUT_ICONS, calloutIconFor } from "../../../src/core/preview/calloutIcons";
import type { TextEdit } from "../../../src/page/modules/textEditing";
import { isSafeOkfColor } from "../../../src/core/security/spanColors";
import { FakeDocument, FakeElement } from "./fakeDom";

/** A text box that applies edits like the page's native path: one replacement per call. */
class FakeBox {
  public selectionStart = 0;
  public selectionEnd = 0;
  public readonly attrs = new Map<string, string>();
  public readonly edits: TextEdit[] = [];
  public caret = { left: 140, top: 120, bottom: 138 };
  public constructor(public value = "") {
    this.selectionStart = value.length;
    this.selectionEnd = value.length;
  }
  public focus(): void {}
  public setAttribute(name: string, value: string): void { this.attrs.set(name, value); }
  public removeAttribute(name: string): void { this.attrs.delete(name); }
  public getBoundingClientRect() { return { left: 100, top: 100, bottom: 400 }; }
  public apply(edit: TextEdit): void {
    this.edits.push(edit);
    this.value = this.value.slice(0, edit.start) + edit.text + this.value.slice(edit.end);
    this.selectionStart = edit.selectionStart;
    this.selectionEnd = edit.selectionEnd;
  }
}

class FakeWindow {
  public innerHeight = 800;
  public innerWidth = 1000;
  public readonly listeners = new Map<string, Array<() => void>>();
  public addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  public removeEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((item) => item !== listener));
  }
  public fire(type: string): void { for (const listener of this.listeners.get(type) ?? []) listener(); }
}

interface Setup {
  doc: FakeDocument;
  box: FakeBox;
  win: FakeWindow;
  palette: ReturnType<typeof createEditPalette>;
  slash: ReturnType<typeof createSlashMenu>;
  panels: string[];
  hostPicks: string[];
  type(text: string): void;
  key(key: string, extra?: Record<string, unknown>): { consumed: boolean; prevented: number };
  menu(): FakeElement | undefined;
  ids(): string[];
  active(): string | null;
}

const tools = createMarkdownTableTools();

function setup(mode: EditActionMode, initial = "", scope: "block" | "cell" = "block"): Setup {
  const doc = new FakeDocument();
  const box = new FakeBox(initial);
  const win = new FakeWindow();
  const panels: string[] = [];
  const hostPicks: string[] = [];
  const palette = createEditPalette(doc as unknown as Document, {
    actions: createEditActions(["python", "js"], tools, isSafeOkfColor),
    getControl: () => box,
    applyTextEdit: (edit) => box.apply(edit),
    openPanel: (action) => { panels.push(action.id); },
    pickHost: (kind, done) => { hostPicks.push(kind); done("pic.png"); },
    mode,
    scope,
  });
  const slash = createSlashMenu(doc as unknown as Document, win as unknown as Window, {
    getControl: () => box,
    getEntries: () => palette.menuEntries(),
    run: (key, range) => palette.runMenuEntry(key, range),
    getCaretRect: () => box.caret,
  });
  const menu = (): FakeElement | undefined => doc.body.querySelector("[data-slash-menu]") ?? undefined;
  return {
    doc, box, win, palette, slash, panels, hostPicks, menu,
    type(text) {
      for (const char of text) {
        const at = box.selectionStart;
        box.value = box.value.slice(0, at) + char + box.value.slice(box.selectionEnd);
        box.selectionStart = at + 1;
        box.selectionEnd = at + 1;
        slash.handleInput({ data: char, inputType: "insertText" });
      }
    },
    key(key, extra = {}) {
      let prevented = 0;
      const consumed = slash.handleKey({ key, preventDefault: () => { prevented += 1; }, stopPropagation: () => undefined, ...extra });
      return { consumed, prevented };
    },
    ids: () => (menu()?.querySelectorAll("[data-slash-id]") ?? []).map((option) => option.getAttribute("data-slash-id") ?? ""),
    active: () => menu()?.querySelectorAll("[data-slash-id]").find((option) => option.getAttribute("aria-selected") === "true")?.getAttribute("data-slash-id") ?? null,
  };
}

function backspace(h: Setup): void {
  const at = h.box.selectionStart;
  h.box.value = h.box.value.slice(0, at - 1) + h.box.value.slice(at);
  h.box.selectionStart = at - 1;
  h.box.selectionEnd = at - 1;
  h.slash.handleInput({ data: null, inputType: "deleteContentBackward" });
}

/** Calls the listeners registered on the element (the fake `fire` only reaches the document). */
function emit(element: FakeElement, type: string, event: Record<string, unknown> = {}): void {
  for (const listener of element.listeners.get(type) ?? []) {
    listener({ preventDefault: () => undefined, stopPropagation: () => undefined, ...event });
  }
}

function reset(h: Setup): void {
  h.slash.close();
  h.box.value = "";
  h.box.selectionStart = h.box.selectionEnd = 0;
}

const buttonIds = (root: FakeElement): string[] =>
  root.childNodes.flatMap((child) => {
    const id = (child as FakeElement).getAttribute?.("data-edit-action");
    return id ? [id] : [];
  });

// ---------------------------------------------------------------------------------------------
// Trigger rules

// @tests_req SwRS-MDOKFSTUDIO-EDIT-074#S2
test("the slash menu finds Table of contents by each of its names, and not in a table cell", () => {
  for (const mode of ["strict", "gfm", "myst"] as const) {
    const menu = setup(mode);
    for (const query of ["toc", "contents", "table of contents", "outline", "summary"]) {
      assert.equal(menu.slash.match(query, menu.palette.menuEntries())[0]?.key, "toc", mode + " " + query);
    }
  }
  const cell = setup("myst", "", "cell");
  assert.equal(cell.palette.menuEntries().some((entry) => entry.id === "toc"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S2
test("P11: a slash at a line start or after whitespace may open the menu, other slashes may not", () => {
  const { slash } = setup("gfm");
  assert.equal(slash.canOpenAt("/", 0), true);
  assert.equal(slash.canOpenAt("word /", 5), true);
  assert.equal(slash.canOpenAt("line\n/", 5), true);
  assert.equal(slash.canOpenAt("a/b", 1), false, "a path");
  assert.equal(slash.canOpenAt("see http://x", 10), false, "the second slash of a scheme");
  assert.equal(slash.canOpenAt("see http://x", 9), false, "the first slash of a scheme");
  assert.equal(slash.canOpenAt("</div>", 1), false);
  assert.equal(slash.canOpenAt("//", 1), false, "typing // does not open it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S4
test("P11: no menu inside inline code, a fenced block or a fence info string", () => {
  const { slash } = setup("gfm");
  assert.equal(slash.canOpenAt("`a /`", 3), false, "inside a code span with its closing tick after the caret");
  assert.equal(slash.canOpenAt("``a ` /``", 7), false, "a double-tick span");
  assert.equal(slash.canOpenAt("`a` /", 4), true, "after a closed span");
  assert.equal(slash.canOpenAt("`a /", 3), true, "an unmatched tick is no span");
  assert.equal(slash.canOpenAt("```js\n/\n```", 6), false, "inside a fence");
  assert.equal(slash.canOpenAt("```js\nx\n```\n/", 12), true, "after a closed fence");
  assert.equal(slash.canOpenAt("~~~\n  /", 6), false, "a tilde fence");
  assert.equal(slash.canOpenAt("```js /", 6), false, "the info string");
  assert.equal(slash.canOpenAt("`a\n\n/ `", 4), true, "a blank line ends the paragraph");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S2
test("P11: typing a slash opens the menu; a slash in a word, URL or code does not", () => {
  let h = setup("gfm");
  h.type("/");
  assert.ok(h.menu(), "opened");
  h = setup("gfm");
  h.type("path/");
  assert.equal(h.menu(), undefined);
  h = setup("gfm");
  h.type("http://");
  assert.equal(h.menu(), undefined);
  h = setup("gfm");
  h.type("</");
  assert.equal(h.menu(), undefined, "a closing tag");
  h = setup("gfm", "`code ");
  h.type("/");
  assert.ok(h.menu(), "an unmatched tick is no code span");
  h = setup("gfm", "`code  `");
  h.box.selectionStart = h.box.selectionEnd = 6;
  h.type("/");
  assert.equal(h.menu(), undefined, "inside the span");
  h = setup("gfm", "```\n");
  h.type("/");
  assert.equal(h.menu(), undefined, "inside a fenced block being edited");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S6
test("P11: // and / followed by a space close the menu; a paste or composition does not open it", () => {
  let h = setup("gfm");
  h.type("/");
  h.type("/");
  assert.equal(h.menu(), undefined, "// closes");
  assert.equal(h.box.value, "//");
  h = setup("gfm");
  h.type("/ ");
  assert.equal(h.menu(), undefined, "/ plus space closes");
  for (const space of [" ", "\t"]) {
    h = setup("gfm");
    h.type("/h");
    assert.ok(h.menu(), "a letter keeps the menu open");
    h.type(space);
    assert.equal(h.menu(), undefined, "/h plus a space closes");
    assert.equal(h.box.value, "/h" + space);
  }
  h = setup("gfm");
  h.box.value = "/";
  h.box.selectionStart = h.box.selectionEnd = 1;
  h.slash.handleInput({ data: null, inputType: "insertFromPaste" });
  assert.equal(h.menu(), undefined, "paste");
  for (const inputType of ["insertFromPaste", "insertFromDrop", "insertReplacementText", "insertCompositionText"]) {
    h.slash.handleInput({ data: "/", inputType });
    assert.equal(h.menu(), undefined, inputType);
  }
  h.slash.handleInput({ data: "/" });
  assert.ok(h.menu(), "no input type may open it");
  h.slash.close();
  h.slash.handleInput({ data: "/", inputType: "insertCompositionText", isComposing: true });
  assert.equal(h.menu(), undefined, "composition");
  h = setup("gfm");
  h.type("/");
  h.slash.handleInput({ data: "h", inputType: "insertCompositionText", isComposing: true });
  assert.equal(h.menu(), undefined, "a composition started while open closes it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S3
test("P11: a slash typed while text is selected does not open the menu", () => {
  const g = setup("gfm", "x /");
  g.box.selectionStart = 2;
  g.box.selectionEnd = 4;
  g.slash.handleInput({ data: "/", inputType: "insertText" });
  assert.equal(g.menu(), undefined);
  g.box.selectionStart = 1;
  g.box.selectionEnd = 3;
  g.slash.handleInput({ data: "/", inputType: "insertText" });
  assert.equal(g.menu(), undefined, "a selection that ends on the slash");
});

// ---------------------------------------------------------------------------------------------
// One source of truth: the palette's registry and mode filter

const CARET_DEPENDENT = ["colorCode", "listTable", "pipeTable"];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S1
test("P11: the menu lists exactly the actions of the palette for each mode", () => {
  const expected: Record<string, string[]> = {};
  for (const mode of ["strict", "gfm", "myst"] as const) {
    // Thread is offered only when the text box holds a block to surround.
    const h = setup(mode, "A paragraph.\n\n");
    const buttons = buttonIds(h.palette.element as unknown as FakeElement);
    assert.equal(buttons.includes("bulletList") && buttons.includes("numberedList"), true, "the list entries have a button");
    // The caret-dependent buttons are listed only with the caret in what they act on.
    const fromPalette = buttons.filter((id) => !CARET_DEPENDENT.includes(id));
    const fromMenu = [...new Set(h.palette.menuEntries().map((entry) => entry.id))];
    assert.deepEqual(fromMenu, fromPalette, mode + ": same actions, same order");
    expected[mode] = fromMenu;
    h.type("/");
    assert.deepEqual([...new Set(h.ids().map((key) => key.split(":")[0]))].sort(), [...fromPalette].sort(), mode + ": the open menu");
  }
  assert.equal(expected.strict.includes("alert"), false);
  assert.equal(expected.strict.includes("admonition") || expected.strict.includes("figure"), false);
  assert.equal(expected.gfm.includes("figure"), false);
  assert.equal(expected.gfm.includes("alert"), true);
  assert.equal(expected.gfm.includes("admonition"), false);
  assert.equal(expected.myst.includes("admonition"), true);
  assert.equal(expected.myst.includes("figure"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S4
// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S5
// @tests_req SwRS-MDOKFSTUDIO-TABLE-015#S7
test("P11: the table cell palette lists only the actions allowed in a cell", () => {
  const h = setup("myst", "", "cell");
  const entries = h.palette.menuEntries();
  const ids = [...new Set(entries.map((entry) => entry.id))];
  assert.deepEqual(ids, buttonIds(h.palette.element as unknown as FakeElement).filter((id) => !CARET_DEPENDENT.includes(id)));
  assert.equal(ids.includes("bulletList") || ids.includes("numberedList"), false, "no list entries in a cell");
  for (const blockOnly of ["table", "codeFence", "quote", "rule", "toc", "alert", "admonition", "figure", "image"]) {
    assert.equal(ids.includes(blockOnly), false, blockOnly + " is a block action");
  }
  assert.equal(ids.includes("bold"), true);
  assert.equal(ids.includes("emoji"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S3
test("P11: heading is offered as Heading 1 to 6 and Paragraph, alerts and admonitions as their types", () => {
  const entries = setup("myst").palette.menuEntries();
  const keys = entries.map((entry) => entry.key);
  assert.equal(keys.includes("heading"), false, "the level popover itself is not listed");
  assert.deepEqual(keys.filter((key) => key.startsWith("heading:")), ["heading:1", "heading:2", "heading:3", "heading:4", "heading:5", "heading:6", "heading:0"]);
  assert.equal(keys.includes("alert"), true);
  assert.equal(keys.includes("alert:WARNING"), true);
  assert.equal(keys.includes("admonition:note"), true);
  assert.equal(keys.includes("codeFence"), true, "pickers stay listed as their palette button");
  const heading = entries.find((entry) => entry.key === "heading:2")!;
  assert.deepEqual(heading.aliases, ["h2", "heading2"]);
  assert.equal(heading.group, "block");
  assert.ok(heading.icon.includes("<svg"));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S4
test("P11: the MyST slash menu lists every admonition directive, each with its own icon", () => {
  const entries = setup("myst").palette.menuEntries();
  const types = ["note", "tip", "hint", "important", "warning", "caution", "attention", "danger", "error",
    "seealso", "versionadded", "versionchanged", "deprecated"];
  const icons = new Map<string, string>();
  for (const type of types) {
    const entry = entries.find((candidate) => candidate.key === "admonition:" + type);
    assert.ok(entry, type + " is listed");
    assert.ok(entry!.icon.includes("<svg"), type + " has an icon");
    icons.set(type, entry!.icon);
  }
  assert.ok(entries.some((entry) => entry.key === "admonition:custom"), "the custom {admonition} entry stays");
  // The icon follows the callout of the preview: the shape tells the family apart.
  assert.equal(icons.get("tip"), icons.get("versionadded"));
  assert.equal(icons.get("warning"), icons.get("versionchanged"));
  assert.equal(icons.get("danger"), icons.get("deprecated"));
  assert.notEqual(icons.get("note"), icons.get("tip"));
  assert.notEqual(icons.get("caution"), icons.get("danger"));
  assert.notEqual(icons.get("important"), icons.get("seealso"));
  // Each icon is that of the family of the preview badge of the type.
  const families: Array<[keyof typeof CALLOUT_ICONS, string[]]> = [
    ["info", ["note"]], ["bulb", ["tip", "hint", "versionadded"]], ["star", ["important"]],
    ["triangle", ["warning", "attention", "versionchanged"]], ["octagon", ["caution"]],
    ["cross", ["danger", "error", "deprecated"]], ["arrow", ["seealso"]],
  ];
  const drawings = new Set<string>();
  for (const [family, members] of families) {
    const name = "callout" + family.charAt(0).toUpperCase() + family.slice(1) as keyof typeof PALETTE_ICONS;
    drawings.add(PALETTE_ICONS[name]);
    for (const type of members) {
      assert.equal(calloutIconFor(type), CALLOUT_ICONS[family], type + " in the preview");
      assert.equal(icons.get(type), PALETTE_ICONS[name], type + " in the menu");
    }
  }
  assert.equal(drawings.size, 7, "seven different drawings");
  assert.equal(entries.find((candidate) => candidate.key === "admonition:custom")!.icon,
    entries.find((candidate) => candidate.key === "admonition")!.icon, "the Admonition icon");
  const gfm = setup("gfm").palette.menuEntries();
  assert.equal(gfm.some((entry) => entry.id === "admonition"), false, "GFM mode has no MyST admonition");
  assert.equal(gfm.some((entry) => entry.key.startsWith("admonition:")), false, "GFM mode has no MyST admonition");
  const popover = setup("myst");
  emit(paletteButtonOf(popover, "admonition"), "click");
  assert.deepEqual(popoverOf(popover)!.querySelectorAll("[data-edit-option]").map((option) => option.getAttribute("data-edit-option")),
    ["note", "tip", "important", "warning", "caution", "danger", "attention", "error", "hint", "seealso", "custom"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S4
test("P11: /versionadded inserts a valid version admonition with the version selected", () => {
  for (const type of ["versionadded", "versionchanged", "deprecated"]) {
    const h = setup("myst", "");
    h.type("/" + type);
    assert.equal(h.ids()[0], "admonition:" + type, "/" + type + " finds its admonition first");
    h.key("Enter");
    assert.equal(h.box.value, ":::{" + type + "} 1.0\n\n:::");
    assert.equal(h.box.value.slice(h.box.selectionStart, h.box.selectionEnd), "1.0", "the version is selected");
    assert.equal(h.box.edits.length, 1);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S1
test("P11: the colour-code button is listed only with the caret inside a colour code", () => {
  const plain = setup("strict", "text ");
  assert.equal(plain.palette.menuEntries().some((entry) => entry.id === "colorCode"), false);
  const inside = setup("strict", "a #ff0000 b");
  inside.box.selectionStart = inside.box.selectionEnd = 4;
  assert.equal(inside.palette.menuEntries().some((entry) => entry.id === "colorCode"), true);
});

// ---------------------------------------------------------------------------------------------
// Ranking

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S2
test("P11: ranking puts a prefix before a word start before a subsequence", () => {
  const { slash } = setup("gfm");
  const entry = (label: string, aliases: string[] = []): EditPaletteMenuEntry =>
    ({ key: label, id: label, label, group: "block", icon: "", shortcut: "", aliases });
  const entries = [entry("Xaxlxp"), entry("Zebra Alpha"), entry("Alpine"), entry("Other", ["alp"]), entry("Nothing")];
  assert.deepEqual(slash.match("alp", entries).map((item) => item.label), ["Other", "Alpine", "Zebra Alpha"],
    "a subsequence must start at a word start: Xaxlxp no longer matches");
  assert.deepEqual(slash.match("cbl", [entry("Code block"), entry("Cable")]).map((item) => item.label), ["Cable", "Code block"]);
  assert.deepEqual(slash.match("hz", [entry("Horizontal rule")]), [], "two scattered letters never match");
  assert.deepEqual(slash.match("tdo", [entry("Custom admonition")]).map((item) => item.label), [],
    "scattered letters are not a match (t..d..o)");
  assert.deepEqual(slash.match("", entries).map((item) => item.label), entries.map((item) => item.label), "no query keeps the order");
  assert.deepEqual(slash.match("ALPINE", entries).map((item) => item.label), ["Alpine"], "case-insensitive");
  assert.deepEqual(slash.match("q", entries), [], "no match");
  assert.deepEqual(slash.match("a", entries).map((item) => item.label), ["Alpine", "Other", "Zebra Alpha", "Xaxlxp"],
    "one letter: prefix, word start, then contained");
  const labels = (query: string, listed: EditPaletteMenuEntry[]): string[] => slash.match(query, listed).map((item) => item.label);
  assert.deepEqual(labels("alp", [entry("Other", ["alp"]), entry("Alp")]), ["Alp", "Other"], "an exact label before an exact alias");
  assert.deepEqual(labels("cbl", [entry("Code block"), entry("Xcbl")]), ["Xcbl", "Code block"], "contained text before a subsequence");
  assert.deepEqual(labels("al", [entry("Alto"), entry("Alps")]), ["Alto", "Alps"], "a tie keeps the order of the palette");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-028#S8
test("P11: the registry's aliases find the expected command first", () => {
  const first = (mode: EditActionMode, query: string): string | undefined => {
    const h = setup(mode);
    return h.slash.match(query, h.palette.menuEntries())[0]?.key;
  };
  assert.equal(first("strict", "h1"), "heading:1");
  assert.equal(first("strict", "h2"), "heading:2");
  assert.equal(first("strict", "h3"), "heading:3");
  assert.equal(first("strict", "title"), "heading:1");
  assert.equal(first("strict", "table"), "table");
  assert.equal(first("strict", "tab"), "table");
  assert.equal(first("strict", "code"), "codeFence");
  assert.equal(first("strict", "quote"), "quote");
  assert.equal(first("strict", "hr"), "rule");
  assert.equal(first("strict", "toc"), "toc");
  assert.equal(first("myst", "toc"), "toc", "listed in every mode");
  assert.equal(first("strict", "link"), "link");
  assert.equal(first("strict", "image"), "image");
  assert.equal(first("strict", "bold"), "bold");
  assert.equal(first("gfm", "todo"), "todo", "the TODO comment, an exact label");
  assert.equal(first("gfm", "task"), "todo");
  assert.equal(first("gfm", "fixme"), "todo");
  assert.equal(first("gfm", "note"), "alert:NOTE");
  assert.equal(first("gfm", "tip"), "alert:TIP");
  assert.equal(first("gfm", "warning"), "alert:WARNING");
  assert.equal(first("gfm", "mermaid"), "mermaid");
  assert.equal(first("myst", "math"), "math");
  assert.equal(first("myst", "figure"), "figure");
  assert.equal(first("myst", "ref"), "ref");
  assert.equal(first("myst", "admonition"), "admonition", "the picker itself");
  assert.equal(first("myst", "cite"), "cite");
  assert.equal(first("strict", "mermaid"), undefined, "a GFM command is not in Strict");
  // CR 149: the chart commands belong to Full only.
  assert.equal(first("full", "vega"), "vega");
  assert.equal(first("full", "vega-lite"), "vegaLite");
  const chartKeys = (() => { const h = setup("full"); return h.slash.match("chart", h.palette.menuEntries()).map((entry) => entry.key); })();
  assert.ok(chartKeys.includes("vegaLite") && chartKeys.includes("vega"), "/chart lists both chart commands (and Mermaid, which has the alias too)");
  assert.equal(first("myst", "vega"), undefined, "a Full command is not in MyST");
  assert.equal(first("myst", "vega-lite"), undefined);
  assert.equal(first("strict", "zzzz"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S1
test("typing each alias of the examples lists its command, first where the label or alias is exact", () => {
  const typed = (mode: EditActionMode, query: string): string[] => {
    const h = setup(mode, "text ");
    h.type("/" + query);
    return h.ids();
  };
  assert.equal(typed("strict", "hyperlink")[0], "link");
  for (const query of ["ul", "list"]) assert.ok(typed("strict", query).includes("bulletList"), "/" + query);
  for (const query of ["ol", "list"]) assert.ok(typed("strict", query).includes("numberedList"), "/" + query);
  assert.equal(typed("strict", "hr")[0], "rule");
  const table = typed("myst", "table");
  assert.equal(table[0], "table", "the exact label");
  for (const id of ["htmlTable", "tableCaption"]) assert.ok(table.indexOf(id) > 0, id + " follows");
  assert.ok(typed("gfm", "center").includes("columnAlign"));
  assert.equal(typed("gfm", "spoiler")[0], "details");
  assert.equal(typed("myst", "xref")[0], "ref");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S2
test("every command carries the aliases of the table, and each alias lists it", () => {
  const rows: Array<[EditActionMode, string, string]> = [
    ["strict", "bold", "strong, b"], ["strict", "italic", "emphasis, em, i"], ["strict", "strikethrough", "strike, del, delete"],
    ["strict", "color", "color, highlight, background"], ["strict", "link", "url, hyperlink"], ["strict", "image", "img, picture, photo"],
    ["strict", "emoji", "smiley, emoticon, face"], ["strict", "thread", "thread, discussion, comment"],
    ["strict", "codeFence", "code, fence, snippet, pre"], ["strict", "bulletList", "bullet, bullets, ul, unordered, list, -, *"],
    ["strict", "numberedList", "numbered, ol, ordered, list, 1."], ["strict", "quote", "quote, citation, bq"],
    ["strict", "rule", "hr, divider, line, separator"], ["strict", "table", "grid, tbl"], ["gfm", "htmlTable", "table, html"],
    ["gfm", "columnAlign", "align, left, center, right"], ["myst", "tableCaption", "table, caption, list-table"],
    ["myst", "listTable", "list-table, table, convert"], ["myst", "pipeTable", "pipe, table, convert"],
    ["gfm", "checkbox", "todo, task, checklist, tasklist"], ["gfm", "details", "collapse, toggle, spoiler, accordion"],
    ["gfm", "footnote", "fn, endnote"], ["gfm", "kbd", "kbd, key, keyboard, shortcut"], ["myst", "admonition", "callout"],
    ["myst", "deflist", "definition, dl, glossary"], ["myst", "math", "equation, latex, formula, katex"],
    ["myst", "sub", "subscript"], ["myst", "sup", "superscript, power, exponent"], ["myst", "label", "anchor, target"],
    ["myst", "ref", "reference, xref, crossref"], ["myst", "doc", "document, file, page"],
    ["myst", "cite", "cite, citation, bibtex, bibliography"], ["myst", "dropdown", "details, collapse"],
    ["myst", "figure", "fig, image, picture"], ["myst", "roleKbd", "key, kbd, keyboard"],
  ];
  // The two conversions are listed only with the caret in a table of the other form.
  const entriesOf = (mode: EditActionMode, id: string): EditPaletteMenuEntry[] => {
    const text = id === "listTable" ? "| a |\n| --- |\n| 1 |" : id === "pipeTable" ? "```{list-table}\n\n* - a\n```" : "text";
    const h = setup(mode, text);
    h.box.selectionStart = h.box.selectionEnd = id === "listTable" ? 3 : id === "pipeTable" ? 20 : 4;
    return h.palette.menuEntries();
  };
  for (const [mode, id, aliases] of rows) {
    const entries = entriesOf(mode, id);
    const list = aliases.split(", ");
    assert.deepEqual(entries.find((entry) => entry.key === id)?.aliases, list, id);
    const { slash } = setup(mode);
    for (const alias of list) assert.ok(slash.match(alias, entries).some((entry) => entry.key === id), "/" + alias + " lists " + id);
  }
  // Alert has one entry per type, each found by the aliases of the command.
  for (const mode of ["gfm", "myst"] as const) {
    const alerts = entriesOf(mode, "alert").filter((entry) => entry.id === "alert");
    assert.deepEqual(alerts.find((entry) => entry.key === "alert")?.aliases, ["callout", "github"]);
    assert.equal(alerts.length, 6, mode + ": the picker and one entry per type");
    for (const entry of alerts) assert.ok(["callout", "github"].every((alias) => entry.aliases.includes(alias)), entry.key);
    for (const id of ["checkbox", "details", "footnote", "kbd"]) assert.ok(entriesOf(mode, id).some((entry) => entry.id === id), mode + " " + id);
  }
});

// ---------------------------------------------------------------------------------------------
// Keyboard, mouse, accessibility

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S1
test("P11: the arrows move through the list and wrap; typing filters and resets the highlight", () => {
  const h = setup("gfm");
  h.type("/");
  const all = h.ids();
  assert.ok(all.length > 20);
  assert.equal(all[0], "heading:1");
  assert.equal(h.active(), all[0]);
  assert.equal(h.key("ArrowDown").consumed, true);
  assert.equal(h.active(), all[1]);
  h.key("ArrowUp");
  h.key("ArrowUp");
  assert.equal(h.active(), all[all.length - 1], "wraps to the end");
  h.key("ArrowDown");
  assert.equal(h.active(), all[0], "and back to the start");
  h.key("ArrowDown");
  h.type("h");
  assert.equal(h.active(), h.ids()[0], "a new query highlights the best match");
  h.type("2");
  assert.equal(h.ids()[0], "heading:2");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S2
test("P11: the empty query groups by category, a query lists best match first with the category", () => {
  const h = setup("myst");
  h.type("/");
  const groups = h.menu()!.querySelectorAll("[data-slash-group]").map((group) => group.getAttribute("data-slash-group"));
  assert.deepEqual(groups, ["block", "inline", "insert", "annotation", "github", "myst"], "each category once, in order of appearance");
  const headings = h.menu()!.querySelectorAll("[role]").filter((node) => node.getAttribute("role") === "group").length;
  assert.equal(headings, groups.length);
  const labels: Record<string, string> = { block: "Blocks", inline: "Text", insert: "Insert", annotation: "Annotations", github: "GFM", myst: "MyST" };
  const parts = (option: FakeElement): Map<string, FakeElement> => new Map((option.childNodes as FakeElement[])
    .map((node) => [(node as unknown as { className: string }).className.replace("sphinx-preview-slash-", ""), node]));
  assert.deepEqual(h.menu()!.querySelectorAll("[data-slash-group]").map((group) => (group.childNodes[0] as FakeElement).textContent),
    ["Blocks", "Text", "Insert", "Annotations", "GFM", "MyST"]);
  const entries = h.palette.menuEntries();
  assert.deepEqual(h.ids(), groups.flatMap((group) => entries.filter((entry) => entry.group === group).map((entry) => entry.key)),
    "registry order inside each heading");
  for (const option of h.menu()!.querySelectorAll("[data-slash-id]")) {
    const entry = entries.find((candidate) => candidate.key === option.getAttribute("data-slash-id"))!;
    const shown = parts(option);
    assert.equal((shown.get("icon") as unknown as { innerHTML: string }).innerHTML, entry.icon);
    assert.match(entry.icon, /^<(svg|span) /u, entry.key + " has an icon");
    assert.equal(shown.get("label")!.textContent, entry.label);
    assert.equal(shown.get("shortcut")?.textContent ?? "", entry.shortcut);
  }
  assert.ok(entries.some((entry) => entry.shortcut !== ""));
  h.type("tab");
  assert.equal(h.menu()!.querySelectorAll("[data-slash-group]").length, 0, "flat while filtering");
  assert.equal(h.ids()[0], "table", "best match first");
  for (const option of h.menu()!.querySelectorAll("[data-slash-id]")) {
    const entry = entries.find((candidate) => candidate.key === option.getAttribute("data-slash-id"))!;
    assert.equal(parts(option).get("category")!.textContent, labels[entry.group]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S2
test("P11: Enter applies the highlighted command and removes the /query text in one native edit", () => {
  const h = setup("strict", "Intro\n");
  h.type("/h2");
  const outcome = h.key("Enter");
  assert.equal(outcome.consumed, true);
  assert.equal(outcome.prevented, 1);
  assert.equal(h.box.value, "Intro\n## ");
  assert.equal(h.box.selectionStart, 9);
  assert.equal(h.box.edits.length, 1, "one undo step");
  assert.equal(h.menu(), undefined, "closed");
  assert.equal(h.box.attrs.size, 0, "aria attributes removed");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S2
test("P11: Tab applies too, and the menu runs the action as its palette button does", () => {
  // [mode, typed query, action id, text before the slash]
  const cases: Array<[EditActionMode, string, string, string]> = [
    ["strict", "quote", "quote", "Intro\n"],
    ["strict", "hr", "rule", "Intro\n"],
    ["strict", "bold", "bold", "Intro "],
    ["strict", "italic", "italic", "Intro "],
    ["gfm", "checkbox", "checkbox", "Intro\n"],
    ["gfm", "collapsible", "details", "Intro\n"],
    ["gfm", "mermaid", "mermaid", "Intro\n"],
    ["gfm", "footnote", "footnote", "Intro "],
    ["myst", "dl", "deflist", "Intro\n"],
    ["myst", "label", "label", "Intro\n"],
    ["myst", "subscript", "sub", "Intro "],
  ];
  for (const [mode, query, id, before] of cases) {
    const viaMenu = setup(mode, before);
    viaMenu.type("/" + query);
    assert.equal(viaMenu.ids()[0], id, query + " finds " + id);
    assert.equal(viaMenu.key("Tab").consumed, true);
    const viaButton = setup(mode, before);
    const button = (viaButton.palette.element as unknown as FakeElement).childNodes
      .find((child) => (child as FakeElement).getAttribute?.("data-edit-action") === id) as FakeElement;
    emit(button, "click");
    assert.equal(viaMenu.box.value, viaButton.box.value, id + ": same Markdown");
    assert.equal(viaMenu.box.selectionStart, viaButton.box.selectionStart, id + ": same caret");
    assert.equal(viaMenu.box.selectionEnd, viaButton.box.selectionEnd, id + ": same selection");
    assert.equal(viaMenu.box.edits.length, 1, id + ": one undo step");
  }
});

test("P11: variants write what choosing the option in the palette popover writes", () => {
  const h = setup("gfm", "Intro\n");
  h.type("/warning");
  h.key("Enter");
  assert.equal(h.box.value, "Intro\n> [!WARNING]\n> ");
  assert.equal(h.box.edits.length, 1);
  const m = setup("myst", "");
  m.type("/tip adm");
  assert.ok(m.menu() === undefined, "a space ended the command");
  const n = setup("myst", "");
  n.type("/");
  n.type("tip");
  assert.equal(n.ids()[0], "alert:TIP");
  n.key("ArrowDown");
  assert.equal(n.active(), "admonition:tip");
  n.key("Enter");
  assert.match(n.box.value, /^:::\{tip\}/u);
  assert.equal(n.box.edits.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S2
test("P11: the query is removed from the middle of a text and the rest stays", () => {
  const h = setup("strict", "first\nsecond");
  h.box.selectionStart = h.box.selectionEnd = 6;
  h.type("/h1");
  h.key("Enter");
  assert.equal(h.box.value, "first\n# second");
  const g = setup("strict", "word ");
  g.type("/h3");
  g.key("Enter");
  assert.equal(g.box.value, "### word ", "the heading applies to the line");
});

test("P11: a command with a picker removes the /query then behaves like its palette button", () => {
  const table = setup("strict", "Intro\n");
  table.type("/table");
  table.key("Enter");
  assert.equal(table.box.value, "Intro\n", "the text without the query");
  const popup = (table.palette.element as unknown as FakeElement).querySelector("[data-edit-popover]");
  assert.equal(popup?.getAttribute("data-edit-popover"), "grid", "the size grid opens");
  table.palette.handleKey({ key: "ArrowRight" });
  table.palette.handleKey({ key: "ArrowRight" });
  table.palette.handleKey({ key: "ArrowDown" });
  table.palette.handleKey({ key: "Enter" });
  assert.match(table.box.value, /^Intro\n\n?\|/u, "the table is inserted where the query was");

  const code = setup("strict", "");
  code.type("/code");
  code.key("Enter");
  assert.equal(code.box.value, "");
  assert.equal((code.palette.element as unknown as FakeElement).querySelector("[data-edit-popover]")?.getAttribute("data-edit-popover"), "language");

  const link = setup("strict", "see ");
  link.type("/link");
  link.key("Enter");
  assert.equal(link.box.value, "see ");
  assert.deepEqual(link.panels, ["link"], "the link panel opens");

  const image = setup("strict", "");
  image.type("/image");
  image.key("Enter");
  assert.deepEqual(image.hostPicks, ["image"], "the image dialog opens");
  assert.match(image.box.value, /pic\.png/u);

  const alert = setup("gfm", "");
  alert.type("/alert");
  alert.key("Enter");
  assert.equal(alert.box.value, "> [!NOTE]\n> ", "the alert is written");
  assert.equal((alert.palette.element as unknown as FakeElement).querySelector("[data-edit-popover]")?.getAttribute("data-edit-popover"), "alert");
});

test("P11: Escape closes and keeps the typed text; the next Escape is not consumed", () => {
  const h = setup("gfm");
  h.type("/ta");
  const first = h.key("Escape");
  assert.equal(first.consumed, true);
  assert.equal(first.prevented, 1);
  assert.equal(h.box.value, "/ta");
  assert.equal(h.menu(), undefined);
  assert.equal(h.key("Escape").consumed, false, "the editor's own Escape");
  h.type("b");
  assert.equal(h.menu(), undefined, "typing on does not reopen it");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S6
test("P11: Backspace past the slash closes the menu; Backspace inside the query narrows it", () => {
  const h = setup("gfm");
  h.type("/ta");
  const narrow = h.ids().length;
  backspace(h);
  assert.ok(h.menu(), "still open at /t");
  assert.ok(h.ids().length > narrow, "the list of /t is longer than that of /ta");
  backspace(h);
  assert.ok(h.menu(), "open at /");
  assert.equal(h.ids().length > 20, true, "the empty query lists everything");
  backspace(h);
  assert.equal(h.menu(), undefined, "closed once the slash is gone");
  assert.equal(h.box.value, "");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S6
test("P11: no command shows a No command row; Enter and Tab are left to the editor", () => {
  const h = setup("gfm");
  h.type("/zzzz");
  const none = h.menu()!.querySelector("[data-slash-none]")!;
  assert.equal(none.textContent, "No command");
  assert.equal(none.getAttribute("aria-disabled"), "true");
  assert.equal(h.ids().length, 0);
  assert.equal(h.box.attrs.get("aria-activedescendant"), undefined);
  assert.equal(h.doc.body.querySelector("[aria-live]")!.textContent, "No command");
  const enter = h.key("Enter");
  assert.equal(enter.consumed, false);
  assert.equal(enter.prevented, 0);
  assert.equal(h.menu(), undefined);
  assert.equal(h.box.value, "/zzzz", "the text is untouched");
  const tab = setup("gfm");
  tab.type("/zzzz");
  assert.deepEqual(tab.key("Tab"), { consumed: false, prevented: 0 });
  const erased = setup("gfm");
  erased.type("/zzzz");
  for (let count = 0; count < 4; count += 1) backspace(erased);
  assert.ok(erased.menu(), "still open at the slash");
  backspace(erased);
  assert.equal(erased.menu(), undefined);
  assert.equal(erased.box.value, "");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S3
test("P11: click applies, hover highlights, mousedown keeps the focus in the text box", () => {
  const h = setup("strict", "x\n");
  h.type("/");
  const quote = h.menu()!.querySelectorAll("[data-slash-id]").find((option) => option.getAttribute("data-slash-id") === "quote")!;
  emit(quote, "mousemove");
  assert.equal(h.active(), "quote");
  let prevented = 0;
  emit(h.menu()!, "mousedown", { preventDefault: () => { prevented += 1; } });
  assert.equal(prevented, 1, "the press does not move the focus");
  emit(quote, "click");
  assert.equal(h.box.value, "x\n> ");
  assert.equal(h.menu(), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S8
test("P11: modifier chords, composition and the other keys are not taken", () => {
  const h = setup("gfm");
  h.type("/");
  assert.equal(h.key("Enter", { isComposing: true }).consumed, false, "IME composition");
  assert.ok(h.menu(), "composition keys leave it open");
  assert.equal(h.key("Shift").consumed, false);
  assert.ok(h.menu());
  for (const [key, held] of [["Meta", { metaKey: true }], ["Control", { ctrlKey: true }], ["Alt", { altKey: true }]] as const) {
    assert.equal(h.key(key, held).consumed, false);
    assert.ok(h.menu(), key + " alone closes nothing");
  }
  const listed = h.ids().length;
  assert.equal(h.key("a").consumed, false, "typing is left to the text box");
  h.type("a");
  assert.ok(h.menu() && h.ids().length < listed, "the input event narrows the menu");
  assert.equal(h.key("ArrowUp", { altKey: true, metaKey: true }).consumed, false, "block move chord");
  assert.equal(h.menu(), undefined, "a chord closes it");
  const g = setup("gfm");
  g.type("/");
  assert.equal(g.key("a", { metaKey: true }).consumed, false, "Cmd+A");
  assert.equal(g.menu(), undefined);
  const k = setup("gfm");
  k.type("/");
  assert.equal(k.key("m", { altKey: true, metaKey: true }).consumed, false, "comment chord");
  const s = setup("gfm");
  s.type("/");
  assert.equal(s.key("Enter", { shiftKey: true }).consumed, false);
  assert.equal(s.menu(), undefined);
});

test("P11: a slash chord given to the menu never opens it", () => {
  const h = setup("gfm");
  h.type("x ");
  h.slash.handleKey({ key: "/", metaKey: true });
  assert.equal(h.menu(), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S7
test("P11: moving the caret out of the /query closes the menu", () => {
  const h = setup("gfm");
  h.type("/ta");
  h.box.selectionStart = h.box.selectionEnd = 0;
  h.slash.sync();
  assert.equal(h.menu(), undefined, "caret before the slash");
  assert.equal(h.box.value, "/ta");
  const g = setup("gfm");
  g.type("/ta");
  g.box.selectionStart = 1;
  g.box.selectionEnd = 3;
  g.slash.sync();
  assert.equal(g.menu(), undefined, "a selection");
  assert.equal(g.box.value, "/ta");
  const i = setup("gfm");
  i.type("/ta");
  i.box.selectionStart = i.box.selectionEnd = 2;
  i.slash.sync();
  assert.ok(i.menu(), "inside the query stays open");
  assert.equal(i.ids()[0], "todo", "and filters by the text up to the caret: /t");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-119#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-119#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-119#S3
test("P11: ARIA: listbox, options, activedescendant on the text box and a polite live count", () => {
  const h = setup("gfm");
  h.type("/");
  const box = h.menu()!.querySelectorAll("[role]").find((node) => node.getAttribute("role") === "listbox")!;
  assert.equal(h.box.attrs.get("aria-expanded"), "true");
  assert.equal(h.box.attrs.get("aria-controls"), box.getAttribute("id"));
  assert.equal(box.getAttribute("aria-label"), "Commands");
  const options = h.menu()!.querySelectorAll("[data-slash-id]");
  assert.ok(options.every((option) => option.getAttribute("role") === "option"));
  assert.equal(options.filter((option) => option.getAttribute("aria-selected") === "true").length, 1);
  assert.equal(h.box.attrs.get("aria-activedescendant"), options[0].getAttribute("id"));
  h.key("ArrowDown");
  assert.equal(h.box.attrs.get("aria-activedescendant"), options[1].getAttribute("id"));
  const live = h.doc.body.querySelector("[aria-live]")!;
  assert.equal(live.getAttribute("aria-live"), "polite");
  assert.equal(live.textContent, options.length + " commands available");
  h.type("h2");
  assert.equal(live.textContent.endsWith("available"), true);
  assert.equal(h.ids().length, 1);
  const count = h.ids().length;
  assert.equal(live.textContent, count + (count === 1 ? " command" : " commands") + " available");
  assert.equal(live.textContent, "1 command available");
  h.type("zz");
  assert.equal(live.textContent, "No command");
  h.slash.close();
  assert.equal(h.box.attrs.size, 0);
});

test("P11: entry text is set as text, never as markup", () => {
  const h = setup("myst");
  h.type("/");
  const marked = h.menu()!.descendants().filter((node) => ((node as unknown as { innerHTML?: string }).innerHTML ?? "") !== "");
  assert.ok(marked.length > 0);
  // Only the icon holders carry markup: the palette's own static icons.
  assert.ok(marked.every((node) => /^<(svg|span) /u.test((node as unknown as { innerHTML: string }).innerHTML)));
  for (const option of h.menu()!.querySelectorAll("[data-slash-id]")) {
    assert.ok(option.textContent.length > 0);
  }
});

// ---------------------------------------------------------------------------------------------
// Scenarios

const paletteRoot = (h: Setup): FakeElement => h.palette.element as unknown as FakeElement;
const paletteButtonOf = (h: Setup, id: string): FakeElement => paletteRoot(h).childNodes
  .find((child) => (child as FakeElement).getAttribute?.("data-edit-action") === id) as FakeElement;
// @tests_req SwRS-MDOKFSTUDIO-EDIT-123#S4
test("the plain comment shortcut has no palette button and no menu entry; the TODO entry keeps its comment, with no shortcut", () => {
  const h = setup("strict", "text");
  h.box.selectionStart = h.box.selectionEnd = 4;
  assert.equal(paletteButtonOf(h, "comment"), undefined);
  const entries = h.palette.menuEntries();
  assert.equal(entries.some((entry) => entry.id === "comment"), false);
  assert.equal(entries.find((entry) => entry.key === "todo")!.shortcut, "");
  reset(h);
  h.type("/todo");
  h.key("Enter");
  assert.equal(h.box.value, "<!-- TODO:  -->");
});

const popoverOf = (h: Setup): FakeElement | undefined => paletteRoot(h).querySelector("[data-edit-popover]") ?? undefined;
const menuOption = (h: Setup, key: string): FakeElement =>
  h.menu()!.querySelectorAll("[data-slash-id]").find((option) => option.getAttribute("data-slash-id") === key)!;

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S3
test("each heading, alert and admonition variant writes what its popover option writes", () => {
  const cases: Array<[EditActionMode, string, string]> = [
    ["strict", "heading", "## Intro "],
    ["gfm", "alert", "Intro\n"],
    ["myst", "admonition", "Intro\n"],
  ];
  const versions = ["versionadded", "versionchanged", "deprecated"];
  for (const [mode, id, before] of cases) {
    const variants = setup(mode).palette.menuEntries().filter((entry) => entry.id === id && entry.arg !== undefined);
    const listed = setup(mode, before);
    emit(paletteButtonOf(listed, id), "click");
    const values = popoverOf(listed)!.querySelectorAll("[data-edit-option]").map((option) => option.getAttribute("data-edit-option")!);
    assert.deepEqual(variants.map((entry) => entry.arg!).filter((arg) => !versions.includes(arg)).sort(), [...values].sort(),
      id + ": one variant per popover option");
    for (const value of values) {
      const viaMenu = setup(mode, before);
      viaMenu.type("/");
      emit(menuOption(viaMenu, id + ":" + value), "click");
      const viaPopover = setup(mode, before);
      emit(paletteButtonOf(viaPopover, id), "click");
      emit(popoverOf(viaPopover)!.querySelectorAll("[data-edit-option]")
        .find((option) => option.getAttribute("data-edit-option") === value)!, "click");
      assert.equal(viaMenu.box.value, viaPopover.box.value, id + ":" + value + " writes the same");
    }
  }
  const keys = setup("myst").palette.menuEntries().map((entry) => entry.key);
  assert.equal(keys.includes("heading"), false, "the parent entry Heading is not listed");
  for (const picker of ["alert", "admonition", "codeFence"]) assert.ok(keys.includes(picker), picker + " stays listed");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S4
test("typing narrows the list and Backspace widens it again, the first entry lit each time", () => {
  const h = setup("gfm");
  h.type("/t");
  const short = h.ids();
  h.key("ArrowDown");
  h.key("ArrowDown");
  assert.equal(h.active(), short[2], "the third entry is lit");
  h.type("a");
  const narrowed = h.ids();
  assert.ok(narrowed.length > 0 && narrowed.length < short.length, "the list narrows");
  assert.equal(h.active(), narrowed[0]);
  h.key("ArrowDown");
  h.key("ArrowDown");
  backspace(h);
  assert.deepEqual(h.ids(), short, "the list of /t shows again");
  assert.equal(h.active(), short[0]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-119#S4
test("a command label that holds a tag is shown as text, as are its shortcut and category", () => {
  const doc = new FakeDocument();
  const box = new FakeBox("");
  const icon = '<svg viewBox="0 0 1 1"></svg>';
  const slash = createSlashMenu(doc as unknown as Document, new FakeWindow() as unknown as Window, {
    getControl: () => box,
    getEntries: () => [{
      key: "x", id: "x", label: "<img src=x>", group: "<u>g</u>", icon, shortcut: "<i>Ctrl</i>", aliases: ["x"],
    }],
    run: () => undefined,
    getCaretRect: () => box.caret,
  });
  box.value = "/";
  box.selectionStart = box.selectionEnd = 1;
  slash.handleInput({ data: "/", inputType: "insertText" });
  box.value = "/x";
  box.selectionStart = box.selectionEnd = 2;
  slash.handleInput({ data: "x", inputType: "insertText" });
  const nodes = doc.body.querySelector("[data-slash-id]")!.childNodes as unknown as Array<{
    className: string; textContent: string; innerHTML?: string;
  }>;
  const part = (name: string) => nodes.find((node) => node.className === "sphinx-preview-slash-" + name)!;
  assert.equal(part("label").textContent, "<img src=x>");
  assert.equal(part("category").textContent, "<u>g</u>");
  assert.equal(part("shortcut").textContent, "<i>Ctrl</i>");
  for (const name of ["label", "category", "shortcut"]) assert.equal(part(name).innerHTML ?? "", "", name + " is not markup");
  assert.equal(part("icon").innerHTML, icon, "the icon is the only markup");
  slash.close();
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S3
test("an alias two commands share: the MyST one first in MyST mode, an exact label first in GFM", () => {
  const myst = setup("myst");
  const shared = myst.slash.match("collapse", myst.palette.menuEntries(), "myst").map((entry) => entry.key);
  assert.deepEqual(shared.slice(0, 2), ["dropdown", "details"]);
  const gfm = setup("gfm");
  const todo = gfm.slash.match("todo", gfm.palette.menuEntries()).map((entry) => entry.key);
  assert.equal(todo[0], "todo", "the TODO comment, whose label is the exact match");
  assert.ok(todo.includes("checkbox"), "Checkbox has the alias todo too");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S4
test("a command outside its mode or place is not listed", () => {
  const strict = setup("strict", "text ");
  const ids = (h: Setup): string[] => [...new Set(h.palette.menuEntries().map((entry) => entry.id))];
  strict.type("/color");
  assert.equal(strict.ids().includes("colorCode"), false, "the caret is outside a colour code");
  for (const id of ["alert", "checkbox", "htmlTable", "details", "footnote", "mermaid", "kbd"]) {
    assert.equal(ids(setup("strict")).includes(id), false, id + " is a GitHub command");
  }
  for (const mode of ["strict", "gfm", "myst"] as const) {
    const outside = ids(setup(mode, "A paragraph."));
    assert.equal(outside.includes("listTable") || outside.includes("pipeTable"), false, mode + ": outside a table");
  }
  assert.deepEqual(ids(setup("strict", "", "cell")), ["bold", "italic", "strikethrough", "inlineCode", "color", "link", "emoji"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-118#S4
test("/link, /table and the list entries remove the query, then act as their buttons do", () => {
  for (const [query, id] of [["link", "link"], ["table", "table"], ["bulleted", "bulletList"], ["numbered", "numberedList"]] as const) {
    const run = (): Setup => {
      const h = setup("strict", "see ");
      const create = h.doc.createElement.bind(h.doc);
      h.doc.createElement = (tag: string) => Object.assign(create(tag), { focus: () => undefined });
      return h;
    };
    const viaMenu = run();
    viaMenu.type("/" + query);
    assert.equal(viaMenu.ids()[0], id, "/" + query);
    viaMenu.key("Enter");
    const viaButton = run();
    emit(paletteButtonOf(viaButton, id), "click");
    assert.equal(viaMenu.box.value, viaButton.box.value, id + ": as the button");
    assert.deepEqual(viaMenu.panels, viaButton.panels, id + ": same panel");
    assert.equal(popoverOf(viaMenu)?.getAttribute("data-edit-popover"), popoverOf(viaButton)?.getAttribute("data-edit-popover"), id);
    assert.equal(viaMenu.box.edits.length, 1, id + ": one edit");
    if (id === "link") assert.deepEqual([viaMenu.box.value, viaMenu.panels], ["see ", ["link"]]);
    else if (id === "table") assert.deepEqual([viaMenu.box.value, popoverOf(viaMenu)?.getAttribute("data-edit-popover")], ["see ", "grid"]);
    else assert.equal(viaMenu.box.value, (id === "bulletList" ? "- " : "1. ") + "see ");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-121#S5
test("a command found by an alias runs as its palette button, picker or dialog included", () => {
  const cases: Array<[EditActionMode, string, string]> = [
    ["strict", "strong", "bold"], ["strict", "hr", "rule"], ["strict", "img", "image"], ["myst", "xref", "ref"],
    ["myst", "bibtex", "cite"], ["myst", "page", "doc"], ["myst", "fig", "figure"],
  ];
  const popover = (h: Setup): Array<string | null> =>
    [popoverOf(h)?.getAttribute("data-edit-popover") ?? null, popoverOf(h)?.getAttribute("aria-label") ?? null];
  // The pickers with a filter field move the focus into it.
  const picking = (mode: EditActionMode): Setup => {
    const h = setup(mode, "see ");
    const create = h.doc.createElement.bind(h.doc);
    h.doc.createElement = (tag: string) => Object.assign(create(tag), { focus: () => undefined });
    return h;
  };
  for (const [mode, alias, id] of cases) {
    const viaMenu = picking(mode);
    viaMenu.type("/" + alias);
    assert.equal(viaMenu.ids()[0], id, "/" + alias);
    viaMenu.key("Enter");
    const viaButton = picking(mode);
    emit(paletteButtonOf(viaButton, id), "click");
    assert.equal(viaMenu.box.value, viaButton.box.value, alias + ": same Markdown");
    assert.deepEqual(popover(viaMenu), popover(viaButton), alias + ": same picker");
    assert.deepEqual(viaMenu.hostPicks, viaButton.hostPicks, alias + ": same dialog");
    assert.deepEqual(viaMenu.panels, viaButton.panels, alias + ": same panel");
    if (["ref", "cite"].includes(id)) assert.ok(popover(viaMenu)[0], alias + " opens its list");
    if (["image", "figure", "doc"].includes(id)) assert.equal(viaMenu.hostPicks.length, 1, alias + " opens its dialog");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S4
test("a mode that does not list a starter block offers neither its button nor its slash command", () => {
  const charts = ["vegaLite", "vega", "plantuml"];
  const absent: [EditActionMode, string[]][] = [
    ["strict", [...charts, "tabs"]], ["gfm", [...charts, "tabs"]], ["myst", charts],
  ];
  const full = buttonIds(setup("full").palette.element as unknown as FakeElement);
  for (const id of [...charts, "tabs"]) assert.equal(full.includes(id), true, "full lists " + id);
  for (const [mode, ids] of absent) {
    const buttons = buttonIds(setup(mode).palette.element as unknown as FakeElement);
    for (const id of ids) assert.equal(buttons.includes(id), false, mode + " button " + id);
    for (const query of ["/vega", "/tab-set", "/plantuml"]) {
      const h = setup(mode);
      h.type(query);
      const offered = h.ids().map((key) => key.split(":")[0]);
      for (const id of ids) assert.equal(offered.includes(id), false, mode + " " + query + " offers " + id);
    }
  }
});

// ---------------------------------------------------------------------------------------------
// Placement

// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S4
test("P11: the menu opens under the caret inside the viewport and flips above near the bottom", () => {
  const h = setup("gfm");
  const body = h.doc.body as unknown as { appendChild(node: FakeElement): FakeElement };
  const original = body.appendChild.bind(h.doc.body);
  body.appendChild = (node: FakeElement) => {
    (node as unknown as { offsetHeight: number }).offsetHeight = 300;
    (node as unknown as { offsetWidth: number }).offsetWidth = 360;
    return original(node);
  };
  h.type("/");
  const menu = h.menu()!;
  assert.equal(menu.getAttribute("data-slash-placement"), "below");
  assert.equal(menu.styles.get("top"), "142px", "4 px under the caret line");
  assert.equal(menu.styles.get("left"), "140px", "at the caret");
  assert.equal(menu.styles.get("max-height"), "320px");
  reset(h);

  h.box.caret = { left: 140, top: 700, bottom: 718 };
  h.type("/");
  const flipped = h.menu()!;
  assert.equal(flipped.getAttribute("data-slash-placement"), "above");
  assert.equal(flipped.styles.get("top"), "396px", "its bottom edge 4 px above the caret line");
  reset(h);

  h.box.caret = { left: 900, top: 100, bottom: 118 };
  h.type("/");
  const edge = h.menu()!;
  assert.equal(Number.parseInt(edge.styles.get("left") ?? "0", 10) <= 1000 - 360 - 8, true, "kept inside the right edge");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S6
test("P11: the menu follows the caret on scroll and closes when the caret scrolls out of view", () => {
  const h = setup("gfm");
  h.type("/");
  assert.ok((h.win.listeners.get("scroll") ?? []).length > 0, "listens while open");
  h.box.caret = { left: 140, top: 200, bottom: 218 };
  h.win.fire("scroll");
  assert.equal(h.menu()!.styles.get("top"), "222px");
  h.box.caret = { left: 140, top: 240, bottom: 258 };
  h.win.fire("resize");
  assert.equal(h.menu()!.styles.get("top"), "262px", "a resize moves it too");
  h.box.caret = { left: 140, top: 900, bottom: 918 };
  h.win.fire("scroll");
  assert.equal(h.menu(), undefined, "caret below the viewport");
  h.box.caret = { left: 140, top: 200, bottom: 218 };
  reset(h);
  h.type("/");
  h.box.caret = { left: 140, top: -80, bottom: -62 };
  h.win.fire("scroll");
  assert.equal(h.menu(), undefined, "caret above the viewport");
  assert.equal((h.win.listeners.get("scroll") ?? []).length, 0, "listener removed");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S3
test("P11: the menu keeps the same left edge as the query grows", () => {
  const h = setup("gfm");
  h.type("/");
  const left = h.menu()!.styles.get("left");
  h.box.caret = { left: 190, top: 120, bottom: 138 };
  h.type("ta");
  assert.equal(h.menu()!.styles.get("left"), left);
});

// ---------------------------------------------------------------------------------------------
// Round 2: list entries, mode-native ranking, weak matches, scroll inside the menu

test("P11 r2: /bullet /ul /- find the Bulleted list, /num /ol /numbered the Numbered list, /list both", () => {
  const first = (mode: EditActionMode, query: string): string[] => {
    const h = setup(mode);
    return h.slash.match(query, h.palette.menuEntries()).map((entry) => entry.key);
  };
  for (const mode of ["strict", "gfm", "myst"] as const) {
    for (const query of ["bullet", "ul", "-", "unordered"]) assert.equal(first(mode, query)[0], "bulletList", mode + " /" + query);
    for (const query of ["num", "ol", "numbered", "1.", "ordered"]) assert.equal(first(mode, query)[0], "numberedList", mode + " /" + query);
    assert.deepEqual(first(mode, "list").slice(0, 2), ["bulletList", "numberedList"], mode + " /list");
  }
  assert.ok(first("gfm", "list").includes("checkbox") === false || first("gfm", "list").indexOf("checkbox") > 1);
  assert.ok(first("myst", "list").indexOf("deflist") > 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S2
test("P11 r2: choosing the list entries writes the list prefix as one edit", () => {
  for (const mode of ["strict", "gfm", "myst"] as const) {
    const h = setup(mode, "Intro\n");
    h.type("/");
    const keys = h.palette.menuEntries().map((entry) => entry.key);
    assert.ok(keys.includes("bulletList") && keys.includes("numberedList"), mode + " lists both");
    h.type("bullet");
    h.key("Enter");
    assert.equal(h.box.value, "Intro\n- ", mode);
    assert.equal(h.box.value, "Intro\n- ");
    assert.equal(h.box.edits.length, 1);
    assert.equal(h.box.edits.length, 1, mode);
  }
  const n = setup("gfm", "Intro\n");
  n.type("/numbered");
  n.key("Tab");
  assert.equal(n.box.value, "Intro\n1. ");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S3
test("P11 r2: in MyST the MyST entry ranks before its GFM equivalent; GFM and exact labels are unchanged", () => {
  const first = (mode: EditActionMode, query: string): string | undefined => {
    const h = setup(mode);
    const preferred = mode === "myst" ? "myst" : undefined;
    return h.slash.match(query, h.palette.menuEntries(), preferred)[0]?.key;
  };
  for (const query of ["note", "tip", "warn", "warning", "important", "caution"]) {
    assert.match(first("myst", query) ?? "", /^admonition:/u, "myst /" + query);
  }
  assert.equal(first("myst", "kbd"), "roleKbd");
  assert.equal(first("gfm", "kbd"), "kbd");
  assert.equal(first("gfm", "note"), "alert:NOTE", "GFM keeps the alert");
  assert.equal(first("myst", "table"), "table", "an exact label still wins");
  assert.equal(first("myst", "tab"), "table", "and so does a clearly better prefix");
  assert.equal(first("gfm", "tab"), "table");
  assert.equal(first("myst", "image"), "image");
  assert.equal(first("myst", "img"), "image");
  assert.equal(first("myst", "link"), "link");
  assert.equal(first("myst", "alert"), "alert", "an exact label of the picker");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S5
test("P11 r2: the best match being only fuzzy leaves Enter and Tab to the text unless the user moved", () => {
  const h = setup("strict", "x ");
  h.type("/cbl");
  assert.ok(h.ids().length > 0, "a fuzzy match is listed");
  const enter = h.key("Enter");
  assert.equal(enter.consumed, false, "a literal word is not swallowed");
  assert.equal(h.menu(), undefined);
  assert.equal(h.box.value, "x /cbl");
  const g = setup("strict", "x ");
  g.type("/cbl");
  g.key("ArrowDown");
  g.key("ArrowUp");
  assert.equal(g.key("Enter").consumed, true, "after moving the highlight Enter applies");
  const w = setup("strict", "x ");
  w.type("/ori");
  assert.ok(w.ids().length > 0, "/ori lists the commands that contain it");
  assert.equal(w.key("Enter").consumed, false, "a match inside a word is loose: Enter stays a newline");
  assert.equal(w.box.value, "x /ori");
  const p = setup("strict", "x ");
  p.type("/qu");
  assert.equal(p.key("Enter").consumed, true, "a prefix match applies");
  const tab = setup("strict", "x ");
  tab.type("/ori");
  assert.equal(tab.key("Tab").consumed, false, "Tab is left to the text too");
  const shifted = setup("strict", "x ");
  shifted.type("/qu");
  assert.equal(shifted.key("Enter", { shiftKey: true }).consumed, false, "Shift+Enter stays text");
  assert.equal(shifted.box.value, "x /qu");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-120#S6
test("P11 r2: scrolling inside the menu does not move it; page scroll does", () => {
  const h = setup("gfm");
  h.type("/");
  const menu = h.menu()!;
  h.box.caret = { left: 140, top: 300, bottom: 318 };
  for (const listener of h.win.listeners.get("scroll") ?? []) (listener as (event: unknown) => void)({ target: menu.querySelector("[data-slash-id]") });
  assert.equal(menu.styles.get("top"), "142px", "unchanged");
  h.win.fire("scroll");
  assert.equal(menu.styles.get("top"), "322px");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S3
test("the MyST preference is 5 points for an exact match and 8 below it, from three letters on", () => {
  const { slash } = setup("myst");
  const entry = (key: string, group: string, alias: string, label = "-"): EditPaletteMenuEntry =>
    ({ key, id: key, label, group: group as EditPaletteMenuEntry["group"], icon: "", shortcut: "", aliases: [alias] });
  const first = (query: string, ...listed: EditPaletteMenuEntry[]): string => slash.match(query, listed, "myst")[0]!.key;
  assert.equal(first("abc", entry("block", "block", "abc"), entry("myst", "myst", "abc")), "myst", "exact alias: the bonus");
  assert.equal(first("abc", entry("block", "block", "-", "abc"), entry("myst", "myst", "abc")), "block", "an exact label stays first");
  // A prefix loses one point per extra letter.
  assert.equal(first("abc", entry("block", "block", "abcd"), entry("myst", "myst", "abcdefghijk")), "myst", "7 points behind: passes");
  assert.equal(first("abc", entry("block", "block", "abcd"), entry("myst", "myst", "abcdefghijklm")), "block", "9 points behind: stays");
  assert.equal(first("ab", entry("block", "block", "abx"), entry("myst", "myst", "abx")), "block", "two letters: no bonus");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-117#S3
test("P11 r3: the MyST preference needs 3+ letters: /h and /h1 still find Heading first", () => {
  const h = setup("myst");
  const first = (query: string): string | undefined => h.slash.match(query, h.palette.menuEntries(), "myst")[0]?.key;
  assert.match(first("h") ?? "", /^heading:/u);
  assert.equal(first("h1"), "heading:1");
  assert.equal(first("h2"), "heading:2");
  for (const query of ["note", "tip", "warn", "kbd"]) assert.match(first(query) ?? "", /^(admonition:|roleKbd)/u, query);
  assert.equal(first("tab"), "table");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-074#S1
test("/toc chosen in the slash menu writes [TOC] set apart after the paragraph", () => {
  const h = setup("gfm", "para ");
  h.type("/toc");
  h.key("Enter");
  // The space typed before the slash stays on the paragraph's line.
  assert.equal(h.box.value, "para \n\n[TOC]");
  assert.equal(h.box.selectionStart, h.box.value.length);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S3
test("the Full palette adds the chart and PlantUML buttons after those of MyST, and their aliases find them", () => {
  const full = setup("full").palette.element as unknown as FakeElement;
  const myst = buttonIds(setup("myst").palette.element as unknown as FakeElement);
  assert.deepEqual(buttonIds(full), [...myst, "vegaLite", "vega", "plantuml"]);
  for (const [id, label] of [["vegaLite", "Vega-Lite chart"], ["vega", "Vega chart"], ["plantuml", "PlantUML diagram"]]) {
    const button = full.childNodes.find((child) => (child as FakeElement).getAttribute?.("data-edit-action") === id) as FakeElement;
    assert.equal(button.getAttribute("title"), label);
    assert.equal(button.getAttribute("aria-haspopup"), null, id + " is one click");
    assert.equal(setup("full").palette.menuEntries().find((entry) => entry.key === id)!.group, "full", id);
  }
  const found = (mode: EditActionMode, query: string): string[] => {
    const h = setup(mode);
    return h.slash.match(query, h.palette.menuEntries()).map((entry) => entry.key.split(":")[0]!);
  };
  assert.equal(found("full", "vega")[0], "vega");
  for (const id of ["vegaLite", "vega", "mermaid"]) assert.ok(found("full", "chart").includes(id), "/chart lists " + id);
  for (const query of ["plantuml", "uml"]) assert.equal(found("full", query)[0], "plantuml", "/" + query);
  for (const mode of ["myst", "full"] as const) assert.equal(found(mode, "tab-set")[0], "tabs", mode + " /tab-set");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S1
test("a sample chosen with a query typed in the middle of a paragraph goes after it, in one replacement", () => {
  const h = setup("gfm", "one two\n\nNext.");
  h.box.selectionStart = h.box.selectionEnd = 4;
  h.type("/mermaid");
  h.key("Enter");
  assert.equal(h.box.edits.length, 1);
  assert.match(h.box.value, /^one two\n\n```mermaid\n[\s\S]*\n```\n\nNext\.$/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-115#S2
test("a sample chosen with a query typed in the middle of a list item follows the whole list, in one replacement", () => {
  const h = setup("gfm", "- one two\n- three\n\nNext.");
  h.box.selectionStart = h.box.selectionEnd = 6;
  h.type("/mermaid");
  h.key("Enter");
  assert.equal(h.box.edits.length, 1);
  assert.match(h.box.value, /^- one two\n- three\n\n```mermaid\n[\s\S]*\n```\n\nNext\.$/u);
});
