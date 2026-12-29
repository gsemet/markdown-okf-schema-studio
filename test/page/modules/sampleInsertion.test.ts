/** Where the actions that insert a sample block put it: after the paragraph that holds the caret. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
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
  assert.ok(edit, id);
  const result = value.slice(0, edit.start) + edit.text + value.slice(edit.end);
  return { edit, result, selected: result.slice(edit.selectionStart, edit.selectionEnd) };
}

/**
 * `|` is the caret (or `«` `»` a selection), `§` the place where the sample goes; without `§` it goes
 * at the end of the selection, which splits the line.
 */
function assertPlace(id: string, marked: string, arg?: string): void {
  let value = "";
  let start = -1;
  let end = -1;
  let expected = -1;
  for (const char of marked) {
    if (char === "|") start = end = value.length;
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
    "```{note}\none t|wo§\n```",
  );
});

test("a list item, a quote, code, math, a table and a definition list are split at the caret, as before", () => {
  assertPlaces(
    "- one t|wo\n  more",
    "- one\nla|zy",
    "> one t|wo",
    "> one\nla|zy",
    "```\nfoo b|ar\n```",
    "    indented c|ode",
    ":::{code-block}\nfoo b|ar\n:::",
    "$$\na = |b\n$$",
    "| a |\n| - |\n| b|b |",
    "Term\n: Defi|nition",
    "Te|rm\n: Definition",
    "[^1]: a no|te",
    "<div>\nte|xt\n</div>",
    "<!-- a com|ment -->",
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

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("inside an HTML block or a math block, at the caret, as before", () => {
  assertPlaces(
    "<h3>\nte|xt\n</h3>",
    "text\n<hr>\nmo|re",
    "<span>\nte|xt",
    "\\begin{align}\na| = b\n\\end{align}",
    "$$y$$ here\nmo|re $$",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
test("a `#` line or an underline inside an HTML comment or another HTML block is no heading: at the caret", () => {
  assertPlaces(
    "<!--\n# Ti|tle\n-->",
    "<!--\nTitle\n=|==\n-->",
    "<!--\n```\ncode\n```\n## Oth|er\n-->",
    "<h3>\n# Ti|tle",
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
    // Still definition lists: below a comment or a reference definition, and after a lazy line.
    "<!-- c -->\nTe|rm\n: def",
    "[ref]: http://example.org\nTe|rm\n: def",
    "Term\n\n: one\nlazy\n: t|wo",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-094#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-097#S1
test("a definition list with blank lines or several definitions is never cut: at the caret", () => {
  assertPlaces(
    "Te|rm\n\n: Definition",
    "Te|rm\n\n~ Definition",
    "Te|rm\n~ Definition",
    "Term\n\n: Defi|nition",
    "Term\n\n~ Defi|nition",
    "Term\n~ Defi|nition",
    "Te|rm\n: one\n: two",
    "Term\n: one\n: tw|o",
    "Te|rm\n\n: one\n\n: two",
    "Term\n\n: o|ne\n\n: two",
    "Term\n\n: one\n\n: t|wo",
    "Term\n: one\n\nOth|er\n\n: two",
    "Term\n: one\n\n  mo|re of it\n\n  and more",
    "Term\n\n: one\nlazy\n\n  mo|re",
    "[ref]: http://example.org\nTe|rm\n\n: Definition",
    ":::{note}\nTe|rm\n\n: Definition\n:::",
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
