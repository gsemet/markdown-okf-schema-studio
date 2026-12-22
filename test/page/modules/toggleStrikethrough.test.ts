import * as assert from "node:assert/strict";
import { test } from "node:test";

import { renderMyst } from "../../../src/core/render/mystRenderer";
import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";
import { findElements, parseHtml, textContent } from "../../core/render/dom";

const registry = createEditActions([], createMarkdownTableTools());

/** `[` `]` mark a selection, `|` a caret; the result uses the same notation. */
function strike(input: string, scope: "block" | "cell" = "block"): string | undefined {
  const caret = input.indexOf("|");
  const start = caret !== -1 ? caret : input.indexOf("[");
  const end = caret !== -1 ? caret : input.indexOf("]") - 1;
  const value = caret !== -1 ? input.replace("|", "") : input.replace("[", "").replace("]", "");
  const edit = registry.byId.get("strikethrough")!.apply({ value, selectionStart: start, selectionEnd: end, scope });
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

/** The rows of EDIT-129 S4: the text between two single tildes, one at least glued, is struck by a press. */
const GLUED_ROWS: Array<[string, string, string]> = [
  ["5~1|0~20", "5~~1|0~~20", "10"],
  ["5~[10]~20", "5~~[10]~~20", "10"],
  ["5[~10~]20", "5~~[10]~~20", "10"],
  ["a~|b~c", "a~~|b~~c", "b"],
  ["1~2~3|~4", "1~2~~3|~~4", "3"],
  ["~x|~y", "~~x|~~y", "x"],
  ["a~[x]~ b", "a~~[x]~~ b", "x"],
];

/** The struck text of the markdown the button gave: one `del` holding the word. */
async function struckWords(marked: string): Promise<string[]> {
  const { html } = await renderMyst(marked.replace(/[|[\]]/gu, "") + "\n");
  return findElements(parseHtml(html), (e) => e.tagName === "del" || e.tagName === "s").map((e) => textContent(e));
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S4
// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the strikethrough button turns single tildes glued to the text into pairs, so the text is struck", async () => {
  for (const scope of ["block", "cell"] as const) {
    for (const [input, expected, word] of GLUED_ROWS) {
      const result = strike(input, scope);
      assert.equal(result, expected, `${scope}: ${input}`);
      assert.deepEqual(await struckWords(result!), [word], `${scope}: ${input}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-129#S4
// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the strikethrough button still removes a single pair that strikes, and a second press removes the pairs it made", () => {
  for (const scope of ["block", "cell"] as const) {
    assert.equal(strike("say ~fo|o~ now", scope), "say fo|o now", scope);
    assert.equal(strike("5~~1|0~~20", scope), "51|020", scope);
  }
});
