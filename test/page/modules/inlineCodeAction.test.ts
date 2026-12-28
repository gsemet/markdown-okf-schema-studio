// The palette and `/` menu additions that close the GFM gaps: Heading 6, inline code, the two list
// buttons and the alert icons. Each row of the table of the change, in a text block and a table cell.
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PALETTE_ACTIONS } from "../../../src/core/palette/paletteActions";
import { PALETTE_ICONS } from "../../../src/core/palette/paletteIcons";
import { createEditActions } from "../../../src/page/modules/editActions";
import type { EditActionMode, EditActionScope } from "../../../src/page/modules/editActions";
import { createEditPalette } from "../../../src/page/modules/editPalette";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";
import { createSlashMenu } from "../../../src/page/modules/slashMenu";
import { isSafeOkfColor } from "../../../src/core/security/spanColors";
import { FakeDocument, FakeElement } from "./fakeDom";

const registry = createEditActions([], createMarkdownTableTools());

/** `[` `]` mark a selection, `|` a caret; the result uses the same notation, `undefined` for no edit. */
function run(id: string, input: string, scope: EditActionScope = "block", arg?: string): string | undefined {
  const caret = input.indexOf("|");
  let start: number;
  let end: number;
  let value: string;
  if (caret !== -1) {
    value = input.replace("|", "");
    start = caret;
    end = caret;
  } else {
    start = input.indexOf("[");
    end = input.indexOf("]") - 1;
    value = input.replace("[", "").replace("]", "");
  }
  const action = registry.byId.get(id);
  assert.ok(action, "action " + id);
  const edit = action.apply({
    value, selectionStart: start, selectionEnd: end, scope, ...(arg === undefined ? {} : { arg }),
  });
  if (!edit) return undefined;
  const result = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  const a = edit.selectionStart;
  const b = edit.selectionEnd;
  return a === b
    ? result.slice(0, a) + "|" + result.slice(a)
    : result.slice(0, a) + "[" + result.slice(a, b) + "]" + result.slice(b);
}

// ---------------------------------------------------------------------------------------------
// Heading 6

// @tests_req SwRS-MDOKFSTUDIO-EDIT-083#S2
test("the code block languages list text first, then each other name once, sorted", () => {
  const list = createEditActions(["yaml", "text", "python", "yaml", "c", "text"]).byId.get("codeFence")!.options!;
  assert.deepEqual(list.map((option) => [option.value, option.label]),
    [["text", "text"], ["c", "c"], ["python", "python"], ["yaml", "yaml"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S4
test("a line of one to six number signs is a heading: level 1 replaces the prefix", () => {
  for (let signs = 1; signs <= 6; signs += 1) {
    const line = "#".repeat(signs) + " |word";
    assert.equal(run("heading", line, "block", "1"), signs === 1 ? undefined : "# |word", line);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S2
test("Heading 6: the level list offers 0 to 6 and level 6 writes six number signs", () => {
  assert.deepEqual(
    PALETTE_ACTIONS.heading.options.map((option) => option.value + ":" + option.label),
    ["0:Paragraph", "1:Heading 1", "2:Heading 2", "3:Heading 3", "4:Heading 4", "5:Heading 5", "6:Heading 6"],
  );
  assert.equal(run("heading", "|word", "block", "6"), "###### |word");
  assert.equal(run("heading", "## |word", "block", "6"), "###### |word");
  assert.equal(run("heading", "###### |word", "block", "0"), "|word");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-081#S5
test("Heading 6: level 6 on a level 6 line and level 7 make no edit", () => {
  assert.equal(run("heading", "###### |word", "block", "6"), undefined);
  assert.equal(run("heading", "|word", "block", "7"), undefined);
});

// ---------------------------------------------------------------------------------------------
// Inline code, in a text block and in a table cell

const SCOPES: EditActionScope[] = ["block", "cell"];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("inline code wraps the selection, the word at the caret, and puts the caret between two backticks", () => {
  for (const scope of SCOPES) {
    assert.equal(run("inlineCode", "say [foo] now", scope), "say `[foo]` now", scope);
    assert.equal(run("inlineCode", "say fo|o now", scope), "say `[foo]` now", scope);
    assert.equal(run("inlineCode", "say | now", scope), "say `|` now", scope);
    assert.equal(run("inlineCode", "|", scope), "`|`", scope);
    assert.equal(run("inlineCode", "a[ foo ]b", scope), "a `[foo]` b", scope);
    assert.equal(run("inlineCode", "[a\nb]", scope), "`[a\nb]`", scope);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("inline code removes its backticks, whether inside or around the selection", () => {
  for (const scope of SCOPES) {
    assert.equal(run("inlineCode", "say `[foo]` now", scope), "say [foo] now", scope);
    assert.equal(run("inlineCode", "say [`foo`] now", scope), "say [foo] now", scope);
    assert.equal(run("inlineCode", "say `fo|o` now", scope), "say fo|o now", scope);
    assert.equal(run("inlineCode", "x `|` y", scope), "x | y", scope);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("inline code toggled twice gives the text back", () => {
  for (const scope of SCOPES) {
    const wrapped = run("inlineCode", "say [foo] now", scope)!;
    assert.equal(wrapped, "say `[foo]` now");
    assert.equal(run("inlineCode", wrapped, scope), "say [foo] now");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("inline code with a backtick in the selection uses a longer run, padded where CommonMark needs it", () => {
  for (const scope of SCOPES) {
    assert.equal(run("inlineCode", "say [a`b] now", scope), "say ``[a`b]`` now", scope);
    assert.equal(run("inlineCode", "say [`b] now", scope), "say `` [`b] `` now", scope);
    assert.equal(run("inlineCode", "say [a``b`c] now", scope), "say ```[a``b`c]``` now", scope);
    // The text stays the same: the longer run, and its padding, come off again.
    assert.equal(run("inlineCode", "say ``[a`b]`` now", scope), "say [a`b] now", scope);
    assert.equal(run("inlineCode", "say [``a`b``] now", scope), "say [a`b] now", scope);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("inline code padding is added for a backtick at an edge and removed again", () => {
  assert.equal(run("inlineCode", "x [`b] y"), "x `` [`b] `` y");
  assert.equal(run("inlineCode", "x [b`] y"), "x `` [b`] `` y");
  assert.equal(run("inlineCode", "x `` [`b] `` y"), "x [`b] y", "the padding comes off with the run");
  assert.equal(run("inlineCode", "x [`` `b ``] y"), "x [`b] y");
  assert.equal(run("inlineCode", "x [`a` and `b`] y"), "x `` [`a` and `b`] `` y", "two spans are not one");
});

// ---------------------------------------------------------------------------------------------
// The registry: where each addition lives

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S3
test("inline code sits beside Strikethrough in the inline group, for blocks and cells, with its own icon", () => {
  const ids = registry.actions.map((action) => action.id);
  assert.equal(ids[ids.indexOf("strikethrough") + 1], "inlineCode");
  const descriptor = registry.byId.get("inlineCode")!;
  assert.equal(descriptor.group, "inline");
  assert.deepEqual(descriptor.scopes, ["block", "cell"]);
  assert.deepEqual(descriptor.modes, ["strict"]);
  assert.notEqual(descriptor.icon, "code");
  assert.notEqual(descriptor.icon, "codeBlock");
  assert.notEqual(PALETTE_ICONS.inlineCode, PALETTE_ICONS.code);
  assert.notEqual(PALETTE_ICONS.inlineCode, PALETTE_ICONS.codeBlock);
  assert.deepEqual(registry.byId.get("bold")!.scopes, descriptor.scopes);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S3
test("the two list buttons are in the block group, with no shortcut, block scope only", () => {
  const ids = registry.actions.map((action) => action.id);
  assert.equal(ids.indexOf("numberedList"), ids.indexOf("bulletList") + 1);
  for (const id of ["bulletList", "numberedList"]) {
    const action = registry.byId.get(id)!;
    assert.equal(action.group, "block");
    assert.equal(action.shortcut, undefined);
    assert.deepEqual(action.scopes, ["block"]);
    assert.equal(Object.hasOwn(action.slash ?? {}, "menuOnly"), false, "the menuOnly flag is gone");
  }
});

// ---------------------------------------------------------------------------------------------
// The shortcut Ctrl+E, Cmd+E

const key = (init: Record<string, unknown>, mac = false) => registry.shortcutFor({ key: "", code: "", ...init }, mac);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S5
test("no palette shortcut matches AltGr, a composition, Alt, a plain key or B, I, K or E with Shift", () => {
  for (const letter of ["b", "i", "k", "e"]) {
    const init = { key: letter, code: "Key" + letter.toUpperCase() };
    assert.ok(key({ ...init, ctrlKey: true }), letter + " is a shortcut");
    for (const [name, refused] of Object.entries({
      shift: { ctrlKey: true, shiftKey: true },
      altGr: { ctrlKey: true, altKey: true },
      altGraph: { ctrlKey: true, getModifierState: (state: string) => state === "AltGraph" },
      composing: { ctrlKey: true, isComposing: true },
      alt: { altKey: true },
      plain: {},
    })) {
      assert.equal(key({ ...init, ...refused }), undefined, letter + " " + name);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S1
test("Ctrl+E on Windows and Cmd+E on macOS run inline code, matched on the typed letter", () => {
  assert.equal(key({ key: "e", code: "KeyE", ctrlKey: true })?.id, "inlineCode");
  assert.equal(key({ key: "E", code: "KeyE", ctrlKey: true })?.id, "inlineCode");
  assert.equal(key({ key: "e", code: "KeyE", metaKey: true }, true)?.id, "inlineCode");
  // The physical E key of a layout that types another letter is that other letter's shortcut.
  assert.equal(key({ key: "k", code: "KeyE", ctrlKey: true })?.id, "link");
  assert.equal(key({ key: "d", code: "KeyE", ctrlKey: true }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S5
test("Ctrl+E never matches on macOS, with Shift or Alt, or with no command key", () => {
  assert.equal(key({ key: "e", code: "KeyE", ctrlKey: true }, true), undefined);
  assert.equal(key({ key: "e", code: "KeyE", metaKey: true }), undefined);
  assert.equal(key({ key: "e", code: "KeyE", ctrlKey: true, shiftKey: true }), undefined);
  assert.equal(key({ key: "e", code: "KeyE", ctrlKey: true, altKey: true }), undefined);
  assert.equal(key({ key: "e", code: "KeyE" }), undefined);
  assert.equal(key({ key: "e", code: "KeyE", ctrlKey: true, isComposing: true }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S3
test("the label of the inline code shortcut names Ctrl or Cmd", () => {
  const action = registry.byId.get("inlineCode")!;
  assert.equal(registry.shortcutLabel(action, false), "Ctrl+E");
  assert.equal(registry.shortcutLabel(action, true), "Cmd+E");
});

// ---------------------------------------------------------------------------------------------
// The palette and the `/` menu

class FakeBox {
  public selectionStart = 0;
  public selectionEnd = 0;
  public readonly value = "";
  public focus(): void {}
  public setAttribute(): void {}
  public removeAttribute(): void {}
  public getBoundingClientRect() { return { left: 100, top: 100, bottom: 400 }; }
}

function setup(mode: EditActionMode, scope: EditActionScope = "block") {
  const doc = new FakeDocument();
  const box = new FakeBox();
  const palette = createEditPalette(doc as unknown as Document, {
    actions: createEditActions(["python"], createMarkdownTableTools(), isSafeOkfColor),
    getControl: () => box,
    applyTextEdit: () => undefined,
    openPanel: () => undefined,
    pickHost: () => undefined,
    mode,
    scope,
  });
  const slash = createSlashMenu(doc as unknown as Document, { addEventListener() {}, removeEventListener() {} } as unknown as Window, {
    getControl: () => box,
    getEntries: () => palette.menuEntries(),
    run: (entryKey, range) => palette.runMenuEntry(entryKey, range),
    getCaretRect: () => ({ left: 100, top: 100, bottom: 118 }),
  });
  const buttons = (): string[] =>
    (palette.element as unknown as FakeElement).childNodes.flatMap((child) => {
      const id = (child as FakeElement).getAttribute?.("data-edit-action");
      return id ? [id] : [];
    });
  const first = (query: string): string | undefined => slash.match(query, palette.menuEntries())[0]?.key;
  return { palette, slash, buttons, first };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S8
test("the `/` menu offers Heading 6 as /h6 and the new inline code entry, and /code still finds the code block", () => {
  const h = setup("strict");
  const keys = h.palette.menuEntries().map((entry) => entry.key);
  assert.deepEqual(keys.filter((entry) => entry.startsWith("heading:")), [
    "heading:1", "heading:2", "heading:3", "heading:4", "heading:5", "heading:6", "heading:0",
  ]);
  assert.equal(h.first("h6"), "heading:6");
  assert.equal(h.first("heading6"), "heading:6");
  assert.ok(keys.includes("inlineCode"));
  assert.equal(h.first("code"), "codeFence", "/code still lists the code block first");
  assert.ok(h.slash.match("code", h.palette.menuEntries()).some((entry) => entry.key === "inlineCode"), "and Inline code after it");
  assert.equal(h.first("inline code"), "inlineCode");
  assert.equal(h.first("backtick"), "inlineCode");
  const aliases = h.palette.menuEntries().find((entry) => entry.key === "inlineCode")!.aliases;
  assert.equal(aliases.includes("code"), false, "no alias ties /code with the code block");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S3
test("the palette shows inline code after Strikethrough and the list buttons in the block group", () => {
  const buttons = setup("strict").buttons();
  assert.equal(buttons[buttons.indexOf("strikethrough") + 1], "inlineCode");
  assert.equal(buttons.indexOf("numberedList"), buttons.indexOf("bulletList") + 1);
  assert.ok(buttons.indexOf("bulletList") > buttons.indexOf("codeFence"));
  assert.ok(buttons.indexOf("bulletList") < buttons.indexOf("quote"));
  const shortcut = setup("strict").palette.menuEntries().find((entry) => entry.key === "inlineCode")!.shortcut;
  assert.equal(shortcut, "Ctrl+E");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-012#S4
test("the table cell palette has inline code but not the lists, in every mode", () => {
  for (const mode of ["strict", "gfm", "myst", "full"] as const) {
    for (const scope of SCOPES) {
      const buttons = setup(mode, scope).buttons();
      assert.ok(buttons.includes("inlineCode"), mode + " " + scope);
      assert.equal(buttons.includes("bulletList"), scope === "block", mode + " " + scope);
      assert.equal(buttons.includes("numberedList"), scope === "block", mode + " " + scope);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-116#S7
test("each alert type of the `/` menu has the icon of the admonition of the same name", () => {
  const entries = setup("myst").palette.menuEntries();
  const icons = new Set<string>();
  for (const type of ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]) {
    const alert = entries.find((entry) => entry.key === "alert:" + type)!;
    const admonition = entries.find((entry) => entry.key === "admonition:" + type.toLowerCase())!;
    assert.ok(alert.icon.includes("<svg"), type);
    assert.equal(alert.icon, admonition.icon, type);
    icons.add(alert.icon);
  }
  assert.equal(icons.size, 5, "five different icons");
  const gfm = setup("gfm").palette.menuEntries();
  for (const type of ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]) {
    assert.equal(gfm.find((entry) => entry.key === "alert:" + type)!.icon,
      entries.find((entry) => entry.key === "alert:" + type)!.icon, type + " in GFM mode");
  }
  const alertButton = entries.find((entry) => entry.key === "alert")!;
  assert.ok(!icons.has(alertButton.icon));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-130#S3
test("every palette mode shows the two list buttons with their icons; a table cell editor offers neither", () => {
  for (const mode of ["strict", "gfm", "myst"] as const) {
    const buttons = setup(mode).buttons();
    const at = buttons.indexOf("bulletList");
    assert.equal(buttons[at + 1], "numberedList", mode);
    assert.ok(at > buttons.indexOf("codeFence") && at < buttons.indexOf("quote"), mode);
    const cell = setup(mode, "cell");
    const keys = cell.palette.menuEntries().map((entry) => entry.key);
    for (const id of ["bulletList", "numberedList"]) {
      assert.equal(cell.buttons().includes(id), false, mode + " cell button " + id);
      assert.equal(keys.includes(id), false, mode + " cell entry " + id);
    }
  }
  assert.deepEqual(["bulletList", "numberedList"].map((id) => registry.byId.get(id as "bulletList")!.icon),
    ["bulletList", "numberedList"]);
});
