import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

const registry = createEditActions([], createMarkdownTableTools());

/** `[` `]` mark a selection, `|` a caret; the result uses the same notation. */
function strike(input: string): string | undefined {
  const caret = input.indexOf("|");
  const start = caret !== -1 ? caret : input.indexOf("[");
  const end = caret !== -1 ? caret : input.indexOf("]") - 1;
  const value = caret !== -1 ? input.replace("|", "") : input.replace("[", "").replace("]", "");
  const edit = registry.byId.get("strikethrough")!.apply({ value, selectionStart: start, selectionEnd: end, scope: "block" });
  if (!edit) return undefined;
  const result = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  return edit.selectionStart === edit.selectionEnd
    ? result.slice(0, edit.selectionStart) + "|" + result.slice(edit.selectionStart)
    : `${result.slice(0, edit.selectionStart)}[${result.slice(edit.selectionStart, edit.selectionEnd)}]${result.slice(edit.selectionEnd)}`;
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the strikethrough button removes a single tilde pair instead of adding two more", () => {
  const rows: Array<[string, string]> = [
    ["say ~[foo]~ now", "say [foo] now"],
    ["say [~foo~] now", "say [foo] now"],
    ["say ~fo|o~ now", "say fo|o now"],
    ["say ~~[foo]~~ now", "say [foo] now"],
    ["say [foo] now", "say ~~[foo]~~ now"],
  ];
  for (const [input, expected] of rows) assert.equal(strike(input), expected, input);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the strikethrough button still wraps three tildes and unequal runs, with the written pair", () => {
  assert.equal(strike("say ~~~[foo]~~~ now"), "say ~~~~~[foo]~~~~~ now");
  assert.equal(strike("say ~[foo]~~ now"), "say ~~~[foo]~~~~ now");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the strikethrough button does not remove single tildes glued between two letters or digits", () => {
  const rows: Array<[string, string]> = [
    ["5~1|0~20", "5~1~~|~~0~20"],
    ["5~[10]~20", "5~~~[10]~~~20"],
    ["say ~fo|o~ now", "say fo|o now"],
  ];
  for (const [input, expected] of rows) assert.equal(strike(input), expected, input);
});
