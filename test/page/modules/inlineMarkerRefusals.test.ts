import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

const registry = createEditActions([], createMarkdownTableTools());

/** `[` and `]` mark a selection, `|` a caret; `undefined` when the action returns no edit. */
function run(id: string, input: string): string | undefined {
  const caret = input.indexOf("|");
  const start = caret !== -1 ? caret : input.indexOf("[");
  const end = caret !== -1 ? caret : input.lastIndexOf("]") - 1;
  const value = caret !== -1 ? input.slice(0, caret) + input.slice(caret + 1)
    : input.slice(0, start) + input.slice(start + 1, end + 1) + input.slice(end + 2);
  const edit = registry.byId.get(id)!.apply({ value, selectionStart: start, selectionEnd: end, scope: "block" });
  if (!edit) return undefined;
  const result = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  const a = edit.selectionStart;
  const b = edit.selectionEnd;
  return a === b
    ? result.slice(0, a) + "|" + result.slice(a)
    : result.slice(0, a) + "[" + result.slice(a, b) + "]" + result.slice(b);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-080#S5
test("a line or block action refuses a selection outside the text or starting after its end", () => {
  for (const id of ["heading", "bulletList", "quote", "rule", "codeFence"]) {
    const apply = (selectionStart: number, selectionEnd: number) => registry.byId.get(id)!.apply({
      value: "hello", selectionStart, selectionEnd, scope: "block", ...(id === "heading" ? { arg: "2" } : {}),
    });
    assert.equal(apply(0, 9), undefined, id + " beyond the text");
    assert.equal(apply(-1, 2), undefined, id + " negative");
    assert.equal(apply(3, 1), undefined, id + " start after end");
    assert.ok(apply(1, 3), id + " inside the text");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S2
test("Italic with the caret between two spaces writes an empty pair around it", () => {
  assert.equal(run("italic", "say | now"), "say *|* now");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S8
test("a selection that holds its whole marker run is not refused: the markers are handled as usual", () => {
  assert.equal(run("bold", "[*foo*]"), "**[*foo*]**");
  assert.equal(run("bold", "[**foo**]"), "[foo]");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S8
test("Subscript, Superscript and Key (MyST) refuse a backtick, Subscript and Superscript a line break", () => {
  for (const id of ["sub", "sup", "roleKbd"]) {
    assert.equal(run(id, "x[a`b]"), undefined, id + " over a backtick");
  }
  for (const id of ["sub", "sup"]) {
    assert.equal(run(id, "x[a\nb]"), undefined, id + " over a line break");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S6
test("Key (MyST) never removes a role the text already has", () => {
  const once = run("roleKbd", "press [Ctrl] now")!;
  assert.equal(once, "press {kbd}`[Ctrl]` now");
  assert.notEqual(run("roleKbd", once), "press [Ctrl] now");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S10
test("Inline code gives no edit beside a bare backtick that may belong to another span", () => {
  for (const input of ["x `[foo] y", "x [foo]` y", "x `fo|o y", "`a`|", "x ``[`a]`` y"]) {
    assert.equal(run("inlineCode", input), undefined, input);
  }
});
