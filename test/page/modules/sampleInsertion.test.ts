/** Where the actions that insert a sample block put it: after the block that holds the caret. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { withLongerFences } from "../../../src/page/modules/editActionHelpers";
import { createEditActions } from "../../../src/page/modules/editActions";
import { createMarkdownTableTools } from "../../../src/page/modules/markdownTable";

const registry = createEditActions([], createMarkdownTableTools());

type Sample = readonly [string, string?];

// The actions that insert a sample, with their argument, by family.
const CONTAINERS: ReadonlyArray<Sample> = [["details"], ["admonition", "note"], ["dropdown"]];
const TERMS: ReadonlyArray<Sample> = [["deflist"], ["math", "display"], ["math", "aligned"], ["figure", "pic.png"]];
const FORMS: ReadonlyArray<Sample> = [["card"], ["grid"]];
const STARTERS: ReadonlyArray<Sample> = [["vegaLite"], ["vega"], ["tabs"], ["plantuml"], ["mermaid"]];
const TABLES: ReadonlyArray<Sample> = [["table", "2x2"], ["htmlTable"], ["tableCaption"]];
/** The actions above that do not wrap a selection. */
const NOT_WRAPPING = [...FORMS, ...STARTERS, ...TABLES];

/** The edit of an action on `value`, the text it gives and the words it selects. */
function apply(id: string, value: string, start: number, end: number, arg?: string) {
  const edit = registry.byId.get(id)!.apply({
    value, selectionStart: start, selectionEnd: end, scope: "block", ...(arg === undefined ? {} : { arg }),
  });
  assert.ok(edit, `${id} ${JSON.stringify(value)}`);
  const result = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  return { edit, result, selected: result.slice(edit.selectionStart, edit.selectionEnd) };
}

/** The caret mark of a text: `‸` where the pipes of a table are text, else `|`. */
const caretMark = (marked: string): string => (marked.includes("‸") ? "‸" : "|");

/**
 * `|` is the caret (or `«` `»` a selection), `§` the place where the sample goes; without `§` it goes
 * at the end of the selection, which splits the line. In a text with table pipes the caret is `‸`.
 */
function assertPlace(id: string, marked: string, arg?: string): void {
  let value = "";
  let start = -1;
  let end = -1;
  let expected = -1;
  const caret = caretMark(marked);
  for (const char of marked) {
    if (char === caret) start = end = value.length;
    else if (char === "«") start = value.length;
    else if (char === "»") end = value.length;
    else if (char === "§") expected = value.length;
    else value += char;
  }
  const { edit } = apply(id, value, start, end, arg);
  assert.deepEqual([edit.start, edit.end], [expected === -1 ? end : expected, expected === -1 ? end : expected],
    `${id} on ${JSON.stringify(marked)}`);
}

/** With the caret in the middle of a paragraph, each sample goes after it, one blank line on each side. */
function assertAfterParagraph(samples: ReadonlyArray<Sample>): void {
  for (const [id, arg] of samples) {
    const alone = apply(id, "", 0, 0, arg);
    const inside = apply(id, "one two\n\nNext.\n", 3, 3, arg);
    assert.equal(inside.result, `one two\n\n${alone.result}\n\nNext.\n`, `${id} ${arg ?? ""}`);
    assert.equal(inside.selected, alone.selected, `${id} ${arg ?? ""}: the same words selected`);
    assert.equal(inside.edit.selectionStart, "one two\n\n".length + alone.edit.selectionStart, `${id} ${arg ?? ""}`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-096#S1
test("Collapsible, Admonition and Dropdown leave the paragraph of the caret whole", () => {
  assertAfterParagraph(CONTAINERS);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-097#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-098#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-104#S1
test("Definition list, Math block and Figure leave the paragraph of the caret whole", () => {
  assertAfterParagraph(TERMS);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-125#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-126#S1
test("Card and Grid leave the paragraph of the caret whole", () => {
  assertAfterParagraph(FORMS);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-131#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S1
test("the starter charts, tabs and diagrams leave the paragraph of the caret whole", () => {
  assertAfterParagraph(STARTERS);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-015#S3
// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S3
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S5
test("the table actions leave the paragraph of the caret whole", () => {
  assertAfterParagraph(TABLES);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-015#S5
test("an action that does not wrap a selection puts its sample after the paragraph and leaves the selected text", () => {
  for (const [id, arg] of NOT_WRAPPING) {
    const alone = apply(id, "", 0, 0, arg);
    assert.equal(apply(id, "say foo now\n\nNext.", 4, 7, arg).result, `say foo now\n\n${alone.result}\n\nNext.`, id);
  }
  // A selection of a whole line with its break ends on that line, not on the next one.
  assertPlace("mermaid", "«one\n»two§\n\nNext.");
});

// One action of each insert helper: `mermaid` selects words of its sample, `math` counts from its head.
const HELPERS: ReadonlyArray<readonly [string, string?]> = [["mermaid"], ["math", "display"]];
const assertPlaces = (...marked: string[]): void => {
  for (const [id, arg] of HELPERS) for (const text of marked) assertPlace(id, text, arg);
};

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("the sample goes after the last line of the paragraph, never inside the block that follows it", () => {
  assertPlaces(
    "one\ntw|o\nthree§\n\nNext.",
    "o|ne\ntwo§",
    "one t|wo§\n- item",
    "one t|wo§\n```\ncode\n```",
    "one t|wo§\n> quote",
    "one t|wo§\n## Heading",
    "one t|wo§\n:::{note}\nin\n:::",
    "one t|wo§\n(label)=\n## Heading",
    "one t|wo§\n<!-- a comment -->",
    "[ref]: http://example.org\nte|xt§",
    "$$\nx\n$$\nte|xt§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("at the end of a paragraph, before its first character, on a blank line and in an empty text, as before", () => {
  assertPlaces("one two|\n\nNext.", "one\n|\ntwo", "one\n\n|", "|", "|one two", "text\n\n  |indented", "|## Heading");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("after a heading with the caret in it, and after a paragraph inside a directive", () => {
  assertPlaces(
    "# A ti|tle§\ntext",
    "Ti|tle\n===§\n\ntext",
    "Title\n=|==§\ntext",
    "a: 1\nb|: 2\n---§\n\ntext",
    ":::{note}\none t|wo§\n:::",
  );
});

// Until CR-752 each of these was split at the caret; the sample now goes after the whole block.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a list item, a quote, code, math, a table and a definition list are left whole", () => {
  assertPlaces(
    "- one t|wo\n  more§",
    "- one\nla|zy§",
    "> one t|wo§",
    "> one\nla|zy§",
    "```\nfoo b|ar\n```§",
    "    indented c|ode§",
    ":::{code-block}\nfoo b|ar\n:::§",
    "$$\na = |b\n$$§",
    "| a |\n| - |\n| b‸b |§",
    "Term\n: Defi|nition§",
    "Te|rm\n: Definition§",
    "[^1]: a no|te§",
    "<div>\nte|xt\n</div>§",
    "<!-- a com|ment -->§",
  );
});

// Each block below interrupts a paragraph in the renderer, so the sample goes between the two.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("a block tag or a math environment directly after a paragraph: the sample goes between the two", () => {
  assertPlaces(
    "one t|wo§\n<h3>T</h3>",
    "one t|wo§\n<hr>",
    "one t|wo§\n<iframe src=\"a\"></iframe>",
    "one t|wo§\n</div>",
    "one t|wo§\n\\begin{align}\na\n\\end{align}",
    "one t|wo§\n\\begin{pmatrix}\na\n\\end{pmatrix}",
    "\\begin{align}\na\n\\end{align}\nte|xt§",
    "<!-- c -->\nte|xt§",
    "$$y$$\nte|xt§",
    "$$ y $$ (label)\nte|xt§",
    "$$\nx\n$$\n$$\ny\n$$\nte|xt§",
  );
});

// None of these interrupts a paragraph in the renderer: they are lines of the paragraph.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("a line of the paragraph that looks like a block stays in it", () => {
  assertPlaces(
    "one t|wo\n$$y$$ here\nmore§",
    "$$y$$ he|re\nmore§",
    "one t|wo\n$$\nx\n$$§",
    "one t|wo\n<span>x</span>§",
    "one t|wo\n<br>§",
    "one t|wo\n\\begin{align}§",
    "one t|wo\n\\begin{other}\n\\end{other}§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("inside an HTML block or a math block, the sample goes after the block", () => {
  assertPlaces(
    "<h3>\nte|xt\n</h3>§",
    "text\n<hr>\nmo|re§",
    "<span>\nte|xt§",
    "\\begin{align}\na| = b\n\\end{align}§",
    "$$y$$ here\nmo|re $$§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a `#` line or an underline inside an HTML comment or another HTML block is no heading: after the block", () => {
  assertPlaces(
    "<!--\n# Ti|tle\n-->§",
    "<!--\nTitle\n=|==\n-->§",
    "<!--\n```\ncode\n```\n## Oth|er\n-->§",
    "<h3>\n# Ti|tle§",
    ":::{note}\n<!--\n:::\n# Ti|tle§",
    "<!-- c -->\n# Ti|tle§",
  );
});

// A term is one line: the renderer reads these `:` lines as lines of the paragraph above them.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("a `:` line after two lines of text defines nothing: the sample goes after the whole paragraph", () => {
  assertPlaces(
    "one| two\nthree\n: not§",
    "one two\nthr|ee\n: not§",
    "one two\nthree\n: n|ot§",
    "one| two\nthree\n: not\n: again§",
    "one| two\nthree\n: not\n===§",
    "te|xt\n[ref]: http://example.org\nTerm\n: def§",
    // Definition lists: below a comment or a reference definition, and after a lazy line.
    "<!-- c -->\nTe|rm\n: def§",
    "[ref]: http://example.org\nTe|rm\n: def§",
    "Term\n\n: one\nlazy\n: t|wo§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-097#S1
test("a definition list with blank lines or several definitions is never cut: after the whole list", () => {
  assertPlaces(
    "Te|rm\n\n: Definition§",
    "Te|rm\n\n~ Definition§",
    "Te|rm\n~ Definition§",
    "Term\n\n: Defi|nition§",
    "Term\n\n~ Defi|nition§",
    "Term\n~ Defi|nition§",
    "Te|rm\n: one\n: two§",
    "Term\n: one\n: tw|o§",
    "Te|rm\n\n: one\n\n: two§",
    "Term\n\n: o|ne\n\n: two§",
    "Term\n\n: one\n\n: t|wo§",
    "Term\n: one\n\nOth|er\n\n: two§",
    "Te|rm\n: one\n\nOther\n: two§\n\nplain",
    "Term\n: one\n\n  mo|re of it\n\n  and more§",
    "Term\n\n: one\nlazy\n\n  mo|re§",
    "Te|rm\n: one\n\n  - item\n\n: two§",
    "[ref]: http://example.org\nTe|rm\n\n: Definition§",
    ":::{note}\nTe|rm\n\n: Definition§\n:::",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-097#S1
test("a paragraph beside a definition list, or before a `:` line that defines nothing, stays whole", () => {
  assertPlaces(
    "Term\n: one\n\nplain te|xt§",
    "be|fore§\n\nTerm\n\n: Definition",
    "o|ne\ntwo§\n\n: not a definition",
    "Te|rm§\n\n\n: two blank lines",
    "# Ti|tle§\n\n: after a heading",
  );
});

/** One block of each kind, the caret in the middle of it. */
const BLOCKS: readonly string[] = [
  "- one t|wo\n- three",
  "> one t|wo\nstill quoted\n> last",
  "> [!NOTE]\n> one t|wo\nlazy",
  "```python\nfoo(b|ar)\n\nmore\n```",
  "    on|e\n\n    two",
  "```{code-block} python\nfo|o\n```",
  ":::{mermaid}\ngraph TD\n  A-|->B\n:::",
  "$$\na = |b\nc\n$$",
  "\\begin{align}\na &= |b\n\\end{align}",
  "<div>\n<p>te|xt</p>\n</div>",
  "<!-- a\n\nco|mment -->",
  "Te|rm\n: one\n\nOther\n: two",
  "| a |\n| - |\n| b‸b |\n| c |",
  "[^1]: a no|te\n\n    more of it",
];

/** `marked` with the sample of each action after it, `rest` below, and the words of the sample selected. */
function assertAfterBlock(samples: ReadonlyArray<Sample>, marked: string, rest = "\n\nNext.\n"): void {
  const block = marked.replace(caretMark(marked), "");
  const caret = marked.indexOf(caretMark(marked));
  for (const [id, arg] of samples) {
    const alone = apply(id, "", 0, 0, arg);
    const inside = apply(id, block + rest, caret, caret, arg);
    const message = `${id} on ${JSON.stringify(marked)}`;
    const below = `\n\n${rest.replace(/^\n+/u, "")}`;
    assert.equal(inside.result, `${block}\n\n${alone.result}${below}`, message);
    assert.equal(inside.selected, alone.selected, message);
    assert.equal(inside.edit.selectionStart, block.length + 2 + alone.edit.selectionStart, message);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("with the caret in a block, the sample follows the whole block, one blank line on each side", () => {
  for (const marked of BLOCKS) assertAfterBlock(HELPERS, marked, "\n\n## After\n");
  // A missing blank line is added.
  assertAfterBlock(HELPERS, "```\nco|de\n```", "\ntext");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("each block renders as without the sample, and the sample is a block of its own after it", async () => {
  const html = async (source: string): Promise<string> =>
    (await renderMyst(source)).html.replace(/ data-(?:okf-footnote-|end-)?line="\d+"/gu, "").replace(/\n+/gu, "\n");
  for (const marked of BLOCKS) {
    // A footnote definition renders only with a reference to it.
    const lead = marked.startsWith("[^1]") ? "x[^1]\n\n" : "";
    const value = `${lead}${marked.replace(caretMark(marked), "")}\n\n## After\n`;
    const caret = lead.length + marked.indexOf(caretMark(marked));
    const without = await html(value);
    for (const [id, arg] of HELPERS) {
      const sample = await html(apply(id, "", 0, 0, arg).result);
      const expected = without.replace("<h2>After", () => `${sample.trimEnd()}\n<h2>After`);
      assert.equal(await html(apply(id, value, caret, caret, arg).result), expected, `${id} on ${JSON.stringify(marked)}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-096#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-097#S1
test("with the caret in a list item, every sample follows the whole list", () => {
  assertAfterBlock([...CONTAINERS, ...TERMS, ...NOT_WRAPPING], "- one t|wo\n- three");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
// @tests_req SwRS-MDOKFSTUDIO-TABLE-015#S4
test("with nested blocks, the sample follows the outermost one", () => {
  for (const marked of [
    "> - one\n> - t|wo\n> more",
    "- item\n\n  > quo|te\n\n- last",
    "- item\n\n  ```\n  co|de\n  ```\n\n- last",
    "> [!TIP]\n> ```\n> co|de\n> ```",
    "- item\n\n  :::{note}\n  te|xt\n  :::",
  ]) assertAfterBlock(HELPERS, marked);
  assertAfterBlock([...HELPERS, ["table", "2x2"]], "- item\n\n  | a |\n  | - |\n  | b‸b |\n\n- last");
  assertAfterBlock([["table", "2x2"], ["htmlTable"], ["tableCaption"]], "> - one t|wo\n> - three");
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("HTML table and Table with caption work on the table of a list item, which stays in the item", () => {
  const value = "- item\n\n  | a |\n  | - |\n  | bb |\n";
  const caret = value.indexOf("bb") + 1;
  assert.equal(apply("htmlTable", value, caret, caret).result, "- item\n\n  <table>\n    <thead>\n      <tr>\n"
    + "        <th>a</th>\n      </tr>\n    </thead>\n    <tbody>\n      <tr>\n        <td>bb</td>\n      </tr>\n"
    + "    </tbody>\n  </table>\n");
  const captioned = apply("tableCaption", value, caret, caret);
  assert.equal(captioned.result, "- item\n\n  :::{table} Caption\n\n  | a |\n  | - |\n  | bb |\n  :::\n");
  assert.equal(captioned.selected, "Caption");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("before a block the sample goes above it, and from inside it, a blank line included, after it", () => {
  assertPlaces(
    "|- one\n- two",
    "§  |- one\n  - two",
    "|> one\n> two",
    "- one\n|- two§",
    "- one\n|\n- two§",
    "> one\n|> two§",
    "```\na\n|\nb\n```§",
    "- one\n|\n\nNext.",
    "- one\n\n|",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a block ends where the renderer ends it", () => {
  assertPlaces(
    "- o|ne§\n* two",
    "1. o|ne§\n2) two",
    "- o|ne§\n\ntext",
    "- o|ne§\n<div>x</div>",
    "> qu|ote§\n\n> other",
    "- one\n\n\n- t|wo§\n+ three",
    ":::\nco|de\n:::§",
    "```\nnever clo|sed§",
  );
});

// An HTML block opened inside a list item ends with the item: what follows is no HTML.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a heading after a list that holds an HTML line is not cut", () => {
  assertPlaces(
    "- a\n\n  <br>\n# Ti|tle§",
    "- a\n\n  <div>\n# Ti|tle§",
    "- a\n\n  <br>\nTi|tle\n===§",
    "> <br>\n# Ti|tle§",
    "- a\n\n  <br>\n# Ti|tle§\n\nmore",
  );
});

// A comment line, a block break, a rule and the front matter are blocks of their own.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a comment line, a rule, a break and the front matter are not cut either", () => {
  assertPlaces("% a com|ment§", "++|+§", "text\n\n**|*§", "---\nti|tle: a\n---§\n\ntext");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a directive with a Markdown body is written in, and left from its opening, option and closing lines", () => {
  assertPlaces(
    ":::{note}\n- one t|wo\n- three§\n:::",
    "::::{note}\n:::{tip}\nte|xt§\n:::\n::::",
    ":::{no|te}\n- one\n:::§",
    ":::{note}\n:class: |tip\ntext\n:::§",
    ":::{note}\ntext\n:|::§",
    "```{list-table}\n* - a|\n* - b\n```§",
    ":::{figure} a.png\n:alt: a|\n:::§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("from the summary or a tag line of <details> the sample follows it, from its content it stays inside", () => {
  const head = "<details>\n<summary>Summary</summary>\n\n";
  assertPlaces(
    "<details>\n<summary>Sum|mary</summary>\n\ntext\n\n</details>§",
    "<det|ails>\n<summary>Summary</summary>\n\ntext\n\n</details>§",
    `${head}text\n\n</det|ails>§`,
    `${head}te|xt§\n\n</details>`,
    `${head}- one t|wo\n- three§\n\n</details>`,
    "> <details>\n> <summary>Sum|mary</summary>\n>\n> text\n>\n> </details>§",
    "<details>\n<summary>Sum|mary</summary>§\n\nnever closed",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S2
test("with a selection in a list item, a wrapping action is unchanged and the others leave the selected text", () => {
  const value = "- one two three\n- four\n\nNext.";
  const rest = "\n- four\n\nNext.";
  const wrapped: ReadonlyArray<readonly [Sample, string]> = [
    [["details"], `<details>\n<summary>Summary</summary>\n\n- one two three\n\n</details>${rest}`],
    [["admonition", "note"], `:::{note}\n- one two three\n:::${rest}`],
    [["dropdown"], `:::{note} Title\n:class: dropdown\n\n- one two three\n:::${rest}`],
    [["deflist"], `- one two three\n: Definition${rest}`],
    [["math", "display"], `$$\n- one two three\n$$${rest}`],
    [["math", "aligned"], `$$\n\\begin{align}\n- one two three\n\\end{align}\n$$${rest}`],
    [["figure", "pic.png"], `:::{figure} pic.png\n:alt: pic\n\n- one two three\n:::${rest}`],
  ];
  for (const [[id, arg], expected] of wrapped) assert.equal(apply(id, value, 6, 9, arg).result, expected, id);
  for (const [id, arg] of NOT_WRAPPING) {
    const alone = apply(id, "", 0, 0, arg);
    assert.equal(apply(id, value, 6, 9, arg).result, `- one two three\n- four\n\n${alone.result}\n\nNext.`, id);
  }
});

// The line of a definition, a list item, a quote or a footnote may open a fence: its closer is no opener.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a fence opened on a marker line closes where the renderer closes it", () => {
  const rest = "\n\nNext\n\n## Later\n\n```\ncode\n```\n";
  for (const marked of [
    "Term\n: ```\n  co|de\n  ```",
    "Te|rm\n: ```\n  code\n  ```",
    "Term\n\n~ ~~~\n  co|de\n  ~~~",
    "Term\n: one\n: ```\n  co|de\n  ```",
    "Term\n:   ```\n    co|de\n    ```",
    "Term\n: :::{note}\n  te|xt\n  :::",
    "Term\n: - ```\n    co|de\n    ```",
    "Te|rm\n: ```\n  code\n  ```\n\nOther\n: ```\n  more\n  ```",
    "- ```\n  co|de\n  ```",
    "1. ```\n   co|de\n   ```",
    "> ```\n> co|de\n> ```",
    "> - ```\n>   co|de\n>   ```",
    "[^1]: ```\n    co|de\n    ```",
  ]) assertAfterBlock(HELPERS, marked, rest);
  assertPlaces(
    ":::{note}\nTe|rm\n: ```\n  code\n  ```§\n:::",
    "Te|rm\n: <div>\n  x\n  </div>§\n# Title",
    // Two lines of text define nothing: the `:` line is text, and the fence after it opens.
    "one\ntwo\n: ```\n```\nco|de\n```§",
  );
});

// A target labels the block that follows it: a sample between the two would take the label.
// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a `(label)=` line stays with the block that follows it, and the sample goes after that block", () => {
  assertPlaces(
    "(my-la|bel)=\n# Title§",
    "(a)=\n# Ti|tle§\n\ntext",
    "(a)=\n|# Title§",
    "(a)=\n\nte|xt\nmore§",
    "(a)=\n|\n# Title§",
    "(a)=\n(b|)=\n- one\n- two§",
    "(a|)=\n:::{note}\ntext\n:::§",
    "(a)=\n:::{note}\nte|xt§\n:::",
    ":::{note}\n(a|)=\n# Title§\n:::",
    "- one\n\n(a|)=\nTerm\n: def§",
    "(la|bel)=§",
    "text\n\n|(a)=\n# Title",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a definition between a `(label)=` line and its block is passed over, as the renderer does", () => {
  assertPlaces(
    "(a|)=\n[r]: u\n\n# T§",
    "(a)=\n[r]: u\n|# T§",
    "(a)=\n\n[r]: |u\n# T§",
    "(a|)=\n[^1]: note\n\n# T§",
    "(a)=\n[^1]: no|te\n\n# T§",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a `(label)=` line directly under a block is no line of it: the sample goes between the two", async () => {
  const blocks = [
    "- one t|wo\n- three",
    "> one t|wo",
    "> [!NOTE]\n> one t|wo",
    "| a |\n| - |\n| b‸b |",
    "| a | c |\n| - | - |\n| b‸b | d |",
    "x[^1]\n\n[^1]: a no|te",
    "Term\n: Defi|nition",
    "- one t|wo\n\n  :::{note}\n  in\n  :::",
    "- > qu|ote",
    "> - one t|wo",
    "> :::{note}\n> te|xt",
  ];
  for (const marked of blocks) {
    for (const label of ["(x)=", " (x)="]) {
      const rest = `\n${label}\n# Head\n`;
      assertAfterBlock(HELPERS, marked, rest);
      const value = marked.replace(caretMark(marked), "") + rest;
      const caret = marked.indexOf(caretMark(marked));
      for (const [id, arg] of HELPERS) {
        const { html } = await renderMyst(apply(id, value, caret, caret, arg).result);
        assert.match(html, /<h1[^>]* id="x"/u, `${id} on ${JSON.stringify(marked + rest)}: the label names the heading`);
      }
    }
  }
  // In a directive too, and with a table action or the caret in the text below the label.
  assertAfterBlock(HELPERS, ":::{note}\n- one t|wo", "\n(x)=\n# Head\n:::\n");
  assertAfterBlock(HELPERS, ":::{note}\n| a |\n| - |\n| b‸b |", "\n(x)=\n# Head\n:::\n");
  assertAfterBlock([["table", "2x2"]], "| a | c |\n| - | - |\n| b‸b | d |", "\n(x)=\n# Head\n");
  assertPlaces("| a |\n| - |\n| b |\n(x|)=\n# Head§", "| a |\n| - |\n| b |\n(x)=\nfo|o§");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a `(label)=` line indented into a list item, or into a line of text, stays with the block above", () => {
  assertPlaces(
    "- one t|wo\n  (x)=§\n# Head",
    "- > qu|ote\n  (x)=§\n# Head",
    "- | a |\n  | - |\n  | b‸b |\n  (x)=§\n# Head",
    "[^1]: a no|te\n    (x)=§\n# Head",
    "> qu|ote\n    (x)=§\n# Head",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a line the renderer reads as no target stays in the list item, quote or table above it", () => {
  for (const line of ["(x y)=", "(x, y)=", "(été)=", "()="]) {
    assertPlaces(
      `- one t|wo\n${line}§\n# Head`,
      `> one t|wo\n${line}§\n# Head`,
      `> [!NOTE]\n> one t|wo\n${line}§\n# Head`,
      `| a |\n| - |\n| b‸b |\n${line}§\n# Head`,
    );
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a `(label)=` line that ends a list item or a quote labels nothing after it", () => {
  assertPlaces(
    "- item\n\n  (a|)=§\n\nfoo",
    "- item\n\n  (a|)=§\n\n# T",
    "> (a|)=§\n\nfoo",
    "- item\n\n  (a)=\n\n|foo",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a line that only looks like a label is ordinary text", () => {
  assertPlaces("- a|a\n(x y)=\nZed.§", "Term\n: de|f\n(x y)=§\n# Head", "(x |y)=§\n# Head");
  for (const line of ["(x y)=", "(x, y)=", "(été)=", "()=", `(${"a".repeat(101)})=`, "(a)= text"]) {
    assertPlaces(`- one t|wo\n${line}§\n# Head`, `> one t|wo\n${line}§\n# Head`, `| a |\n| - |\n| b‸b |\n${line}§\n# Head`);
  }
});

const ONE = "| a |\n| - |\n| b |";
const TWO = "| a | c |\n| - | - |\n| b | d |";
const inCell = (value: string): number => value.indexOf("| b") + 2;
const plain = async (source: string): Promise<string> =>
  (await renderMyst(source)).html.replace(/ data-[a-z-]+="[^"]*"/gu, "");
const htmlOf = (table: string): string => apply("htmlTable", table, inCell(table), inCell(table)).result;

// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("HTML table and Table with caption take the table only, and the label still names the heading", async () => {
  for (const table of [ONE, TWO]) {
    const below = "(x)=\n# Head\n";
    const value = `${table}\n${below}`;
    const converted = apply("htmlTable", value, inCell(value), inCell(value)).result;
    assert.equal(converted, `${htmlOf(table)}\n\n${below}`);
    const captioned = apply("tableCaption", value, inCell(value), inCell(value)).result;
    assert.equal(captioned, `:::{table} Caption\n\n${table}\n:::\n${below}`);
    for (const result of [converted, captioned]) assert.match(await plain(result), /<h1[^>]* id="x"/u);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("a line of text under a table of two columns is a row of the converted and the captioned table", () => {
  for (const line of ["plain text", "| short |"]) {
    const value = `${TWO}\n${line}\n`;
    const converted = apply("htmlTable", value, inCell(value), inCell(value)).result;
    assert.equal(converted.split("<table>").length, 2, line);
    assert.equal(converted.split("<tr>").length - 1, 3, line);
    assert.match(converted, /<td>(?:plain text|short)<\/td>\n\s*<td><\/td>/u, line);
    assert.equal(apply("tableCaption", value, inCell(value), inCell(value)).result,
      `:::{table} Caption\n\n${TWO}\n${line}\n:::\n`, line);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("a table indented in a definition is converted and captioned whole", () => {
  for (const lead of ["Term\n: text\n\n", "- Term\n  : text\n\n"]) {
    const indent = " ".repeat(lead.startsWith("-") ? 6 : 4);
    const table = TWO.replace(/^/gmu, indent);
    const value = `${lead}${table}\n`;
    const converted = apply("htmlTable", value, inCell(value), inCell(value)).result;
    assert.ok(converted.startsWith(`${lead}${indent}<table>`), converted);
    assert.equal(converted.split("<table>").length, 2, lead);
    assert.match(converted, /<td>d<\/td>/u, lead);
    assert.ok(apply("tableCaption", value, inCell(value), inCell(value)).result
      .includes(`{table} Caption\n\n${table}\n${indent}:::`), lead);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("a table in a definition, a list item or a footnote ends where the indent drops, as in the preview", async () => {
  const rows = (html: string): number => /<tbody>[\s\S]*?<\/tbody>/u.exec(html)![0].split("<tr>").length - 1;
  // The text above the table and the indent of the table.
  const cases: ReadonlyArray<readonly [string, number]> = [
    ["Term\n: text\n\n", 2], ["Term\n: text\n\n", 4], ["Term\n:  text\n\n", 3], ["Term\n~ text\n", 2],
    ["Term\n: text\nlazy\n\n  more\n\n", 5], ["- Term\n  : text\n\n", 4], ["r[^1]\n\n[^1]: Term\n    : text\n\n", 6],
    ["- x\n\n", 2], ["r[^1]\n\n[^1]: n\n\n", 4], ["Term\n: text\n\nPara\n\n", 2], ["", 2],
  ];
  for (const [lead, indent] of cases) {
    const table = ONE.replace(/^/gmu, " ".repeat(indent));
    for (let under = 0; under <= indent; under += 1) {
      const value = `${lead}${table}\n${" ".repeat(under)}after\n`;
      const ends = rows(await plain(value)) === 1;
      const converted = apply("htmlTable", value, inCell(value), inCell(value)).result;
      assert.equal(rows(converted.includes("<tbody>") ? converted : ""), ends ? 1 : 2, JSON.stringify(value));
    }
  }
});

// Each line, under a table of one column, ends it in the preview or is a row of it.
const ENDING: readonly string[] = [
  "(x)=", "# Head", "> quote", "% comment", "+++", "+ + +", "```", "~~~", "```python", ":::", ":::{note}", "***", "---",
  "___", "- item", "* item", "+ item", "1. item", "7) item", "-", "2.", "<div>", "<!-- c -->", "<hr>", "<script>",
  "\\begin{align}\na\n\\end{align}", "    code",
];
const ROWS: readonly string[] = [
  "plain text", "$$", "[^1]: note", "[r]: u", "<span>", "<br>", ": definition", "#hash", "-1", "(x y)=",
  "\\begin{align}", "``` a`b",
];

// @tests_req SwRS-MDOKFSTUDIO-TABLE-016#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
// @tests_req SwRS-MDOKFSTUDIO-TABLE-022#S1
test("the table actions end a table at each line the preview ends it at, and at no other", async () => {
  for (const [line, ends] of [...ENDING.map((line) => [line, true] as const), ...ROWS.map((line) => [line, false] as const)]) {
    const value = `${ONE}\n${line}\n`;
    const body = /<tbody>[\s\S]*?<\/tbody>/u.exec(await plain(value))![0];
    assert.equal(body.split("<tr>").length - 1 === 1, ends, `preview of ${JSON.stringify(line)}`);
    const converted = apply("htmlTable", value, inCell(value), inCell(value)).result;
    if (ends) assert.equal(converted, `${htmlOf(ONE)}\n\n${line}\n`, line);
    else assert.equal(converted.split("<tr>").length - 1, 3, line);
    const listed = apply("listTable", value, inCell(value), inCell(value)).result;
    assert.equal(listed.endsWith(`\n${line}\n`), ends, `convert ${JSON.stringify(line)}`);
    // Column alignment acts only with the caret in a row of the table.
    const below = value.indexOf(line, ONE.length) + 1;
    const aligned = registry.byId.get("columnAlign")!.apply(
      { value, selectionStart: below, selectionEnd: below, scope: "block", arg: "left" });
    assert.equal(aligned === undefined, ends, `align ${JSON.stringify(line)}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-018#S1
test("a table ends where its directive or its list item ends", () => {
  const note = `:::{note}\n${ONE}\n:::\n`;
  assert.equal(apply("htmlTable", note, inCell(note), inCell(note)).result, `:::{note}\n${htmlOf(ONE)}\n\n:::\n`);
  const item = "- x\n\n  | a |\n  | - |\n  | b |\nc\n";
  assert.match(apply("htmlTable", item, inCell(item), inCell(item)).result, /<\/table>\n\nc\n$/u);
});

/** The first text the preview shows from the element whose id is `id`. */
const namedBy = async (source: string, id: string): Promise<string> => {
  const html = await plain(source);
  const at = html.indexOf(`id="${id}"`);
  assert.ok(at >= 0, `${id} in ${JSON.stringify(source)}`);
  return html.slice(html.lastIndexOf("<", at)).replace(/<[^>]*>/gu, "").trim().split("\n")[0]!;
};

/** The sample goes at `§` and the label `id` names the same block as before it. */
async function assertKeeps(marked: string, id: string): Promise<void> {
  assertPlaces(marked);
  const value = marked.replace(/[|§]/gu, "");
  const caret = marked.indexOf("|");
  for (const [action, arg] of HELPERS) {
    const { result } = apply(action, value, caret, caret, arg);
    assert.equal(await namedBy(result, id), await namedBy(value, id), `${action} on ${JSON.stringify(marked)}`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("a reference definition on several lines is passed over whole under a `(label)=` line", async () => {
  await assertKeeps('(a|)=\n[r]:\n  http://u\n  "t"\n# T§', "a");
  await assertKeeps("(a)=\n[r]: u\n  'ti|t'\n# T§", "a");
  await assertKeeps("(a)=\n[r]:\nhttp|://u\n\npara§", "a");
  // A line after the address that is no title is the paragraph the label names.
  assertPlaces("(a|)=\n[r]: u\n'no' title§\n\nnext");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("with footnotes directly under a list, the sample goes after them and before what follows", async () => {
  const end = "\n\nr[^1]";
  await assertKeeps(`- a|a\n[^1]: n§\n  (x)=\n\nZed.${end}`, "x");
  await assertKeeps(`- a|a\n[^1]: n§\n  (x)=\n- b\n\nZed.${end}`, "x");
  await assertKeeps(`- a|a\n[^1]: n§\n- b\n\n(x)=\n\nZed.${end}`, "x");
  await assertKeeps(`- a|a\n[^1]: n§\n- b\n  (x)=\n\nZed.${end}`, "x");
  await assertKeeps(`- a|a\n  (x)=\n    more\n[^1]: n§\n\nZed.${end}`, "x");
  // Indented into the item, the footnote and the target are its lines: the sample still goes between them.
  assertPlaces(`- a|a\n  [^1]: n§\n  (x)=\n\nZed.${end}`);
  assertPlaces("> - a|a\n> [^1]: n§\n\nZed.", "- a|a\n[^1]: n\n[^2]: m\n\n    more§\n\nZed.");
});

const BODY = ":::{note}\nbody\n:::";
/** The action with the caret in `body`, in a text followed by a paragraph. */
async function assertInside(action: Sample, marked: string, fences: (sample: string) => string): Promise<void> {
  const value = `${marked}\n\nAfter.\n`;
  const caret = value.indexOf("body") + 2;
  const alone = apply(action[0], "", 0, 0, action[1]);
  const { result, selected } = apply(action[0], value, caret, caret, action[1]);
  assert.equal(result, `${fences(alone.result)}\n\nAfter.\n`, marked);
  assert.equal(selected, alone.selected, marked);
  const html = await plain(result);
  assert.match(html, /<p>After\.<\/p>\s*$/u, marked);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-096#S1
test("a sample with the fence of the directive around it lengthens that fence in the same edit", async () => {
  await assertInside(["admonition", "tip"], BODY, (sample) => `::::{note}\nbody\n\n${sample}\n\n::::`);
  await assertInside(["mermaid"], "```{note}\nbody\n```", (sample) => `\`\`\`\`{note}\nbody\n\n${sample}\n\n\`\`\`\``);
  await assertInside(["admonition", "tip"], "::::{note}\n:::{tip}\nbody\n:::\n::::",
    (sample) => `:::::{note}\n::::{tip}\nbody\n\n${sample}\n\n::::\n:::::`);
  await assertInside(["mermaid"], BODY, (sample) => `:::{note}\nbody\n\n${sample}\n\n:::`);
  await assertInside(["mermaid"], "```{note} T\n:class: x\nbody\n```",
    (sample) => `\`\`\`\`{note} T\n:class: x\nbody\n\n${sample}\n\n\`\`\`\``);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-017#S1
test("Table with caption lengthens the fence of the directive around the table, indented or quoted", () => {
  const note = `:::{note}\n${ONE}\n:::`;
  const captioned = apply("tableCaption", note, inCell(note), inCell(note));
  assert.equal(captioned.result, `::::{note}\n:::{table} Caption\n\n${ONE}\n:::\n::::`);
  assert.equal(captioned.selected, "Caption");
  const item = "- item\n\n  :::{note}\n\n  | a |\n  | - |\n  | b |\n  :::";
  assert.equal(apply("tableCaption", item, inCell(item), inCell(item)).result,
    "- item\n\n  ::::{note}\n\n  :::{table} Caption\n\n  | a |\n  | - |\n  | b |\n  :::\n  ::::");
  const quoted = "> :::{note}\n> body\n> :::";
  const at = quoted.indexOf("body") + 4;
  const edit = withLongerFences(quoted, { start: at, end: at, text: "\n:::x\n:::", selectionStart: at, selectionEnd: at });
  assert.equal(quoted.slice(0, edit.start) + edit.text + quoted.slice(edit.end), "> ::::{note}\n> body\n:::x\n:::\n> ::::");
  assert.equal(edit.selectionStart, at + 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S3
test("in a backtick directive, a diagram goes at the same place and lengthens its fences", () => {
  for (const body of ["one two", "> quote"]) {
    const value = `\`\`\`{note}\n${body}\n\`\`\``;
    const at = value.indexOf(body) + 3;
    const sample = apply("mermaid", "", 0, 0).result;
    assert.equal(apply("mermaid", value, at, at).result, `\`\`\`\`{note}\n${body}\n\n${sample}\n\n\`\`\`\``);
    assertPlace("math", `\`\`\`{note}\n${body.slice(0, 3)}|${body.slice(3)}§\n\`\`\``, "display");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-083#S3
test("Code block with nothing selected lengthens the fence of the directive around it", async () => {
  for (const [marked, expected] of [
    ["```{note}\nbody|\n```", "````{note}\nbody\n\n```\n|\n```\n````"],
    ["```{note}\nbody\n|\n```", "````{note}\nbody\n```\n|\n```\n````"],
  ]) {
    const value = `${marked!.replace("|", "")}\n\nAfter.\n`;
    const at = marked!.indexOf("|");
    const { edit, result } = apply("codeFence", value, at, at);
    assert.equal(`${result.slice(0, edit.selectionStart)}|${result.slice(edit.selectionStart)}`,
      `${expected}\n\nAfter.\n`, marked);
    assert.match(await plain(result), /<p>After\.<\/p>\s*$/u, marked);
  }
});
