import * as assert from "node:assert/strict";
import { test } from "node:test";

import MarkdownIt from "markdown-it";

import type { CommentThread } from "../../../src/core/comments/commentModel";
import type { CommentSelection, SelectionEdge } from "../../../src/core/comments/inFileFormat";
import { planJsonMove } from "../../../src/core/comments/inFileMove";
import rawCopyScan = require("../../../src/core/mapping/rawCopyScan");
import { CANNOT_PLACE_COMMENT, onlyPassage, planNewThread, type NewThread, type SourceRange } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planDelete } from "../../../src/core/comments/inFileThreads";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";
import { RAW_COPY_PLACEHOLDER } from "../../../src/core/mapping/rawCopyKinds";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { parseHtml, textContent } from "../render/dom";

const S = "<!-- COMMENT:t_1:start -->";
const E = "<!-- COMMENT:t_1:end -->";
const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};

/** One end of a selection: the element on `line`..`endLine` whose rendered text is `text`. */
const edge = (line: number, text: string, offset: number, endLine = line): SelectionEdge => ({ line, endLine, text, offset });

/** The selection from the word `from` to the end of the word `to` of one rendered element. */
function words(line: number, text: string, from: string, to = from, endLine = line): CommentSelection {
  assert.ok(text.includes(from) && text.includes(to), text);
  return {
    kind: "range",
    start: edge(line, text, text.indexOf(from), endLine),
    end: edge(line, text, text.indexOf(to) + to.length, endLine),
  };
}

/** The source range from the `nth` `from` to the end of the next `to` (`from` itself by default). */
function around(source: string, from: string, to = from, nth = 0): SourceRange {
  let start = -1;
  for (let index = 0; index <= nth; index += 1) start = source.indexOf(from, start + 1);
  assert.ok(start >= 0, `${from} in ${source}`);
  const end = source.indexOf(to, start) + to.length;
  assert.ok(end >= start + to.length, `${to} in ${source}`);
  return { kind: "offsets", start, end };
}

async function place(source: string, selection: CommentSelection | SourceRange): Promise<string> {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed, `${source}: ${"refused" in placed ? placed.refused : ""}`);
  return applyTextEdits(source, placed.edits);
}

/** The Studio page without the marker elements, the source line numbers and the space between tags. */
async function studio(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

/** A plain CommonMark reader with GitHub tables (markdown-it's default preset) and HTML on. */
const plainReader = new MarkdownIt({ html: true });

/**
 * A footnote's first word under its start marker (R3) is the text of the footnote to a reader that has no footnotes:
 * the indented line under a definition it does not know would be a code block, so it is read glued.
 */
const glued = (source: string): string =>
  source.replace(/(\[\^[^\]\s]+\]:[ \t]*<!-- COMMENT:[^\s:]+:start -->)[ \t]*\r?\n[ \t>]* {4}/gu, "$1");

/** What the plain reader shows. */
const visible = (source: string): string =>
  textContent(parseHtml(plainReader.render(glued(source)))).replace(/\s+/gu, " ").trim();

/** The plain reader's page without the thread markers and blocks and the space between tags. */
const plain = (source: string): string => plainReader.render(glued(source))
  .replace(/<!--\s*COMMENT:[^\s:]+:(?:start|end|thread)\b[\s\S]*?-->/gu, "")
  // The line break a marker alone on its line leaves at the start of a paragraph or an item, and the space before it.
  .replace(/[ \t]+\n/gu, "\n")
  .replace(/>\s+</gu, "><")
  .replace(/(<(?:p|li|dd|dt|td|th)>)\s+/gu, "$1")
  // A plain reader shows `:::{note}`, `[!NOTE]` and `[^1]:` as text, and a start marker alone on the line under
  // them splits that paragraph: the accepted cost of the marker on a line of its own (R2, R3).
  .replace(/(:{3,}\{[^}\n]*\}[^<\n]*|\[!NOTE\]|\[\^[^\]\s]+\]:)(?:<\/p>\s*<p>|\n)/gu, "$1 ")
  .trim();

async function assertUnchanged(before: string, after: string): Promise<void> {
  assert.equal(await studio(after), await studio(before), `Studio page of ${JSON.stringify(after)}`);
  assert.equal(visible(after), visible(before), `CommonMark text of ${JSON.stringify(after)}`);
  assert.equal(plain(after), plain(before), `CommonMark page of ${JSON.stringify(after)}`);
  assert.doesNotMatch(visible(after), /COMMENT:/u);
  const { threads } = await readThreadSource(after);
  const made = threads.filter((thread) => thread.comments.length > 0);
  assert.ok(made.length > 0, after);
  assert.deepEqual(made.map((thread) => thread.reason), made.map(() => undefined), after);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("inline markers surround a passage and the rendered page does not change", async () => {
  const rows: Array<[string, CommentSelection, string]> = [
    ["Alpha beta gamma delta.\n", words(1, "Alpha beta gamma delta.", "beta", "gamma"), `Alpha ${S}beta gamma${E} delta.`],
    ["First line\nsecond line here.\n", words(1, "First line\nsecond line here.", "second", "line here", 2),
      `First line${S}\nsecond line here${E}.`],
    ["Alpha *beta gamma* delta.\n", words(1, "Alpha beta gamma delta.", "gamma", "delta"), `*beta ${S}gamma* delta${E}.`],
    ["Say **beta gamma** here.\n", words(1, "Say beta gamma here.", "ay", "beta"), `S${S}ay **beta${E} gamma**`],
    ["See [the guide](https://example.com/x) now.\n", words(1, "See the guide now.", "guide"), `[the ${S}guide${E}](`],
    ["[TOC]\n\n## The release plan\n\nText.\n", words(3, "The release plan", "release"), `## The ${S}release${E} plan`],
    ["- one item\n- two item here\n", words(2, "two item here", "item here"), `- two ${S}item here${E}`],
    ["> quoted words stay\n", words(1, "quoted words stay", "words"), `> quoted ${S}words${E} stay`],
    [":::{note}\nA noted sentence here.\n:::\n", words(2, "A noted sentence here.", "noted"), `A ${S}noted${E} sentence`],
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
  // The start of the first paragraph takes a marker line before it: the paragraph still renders as one.
  const first = await place("Alpha beta gamma.\n", words(1, "Alpha beta gamma.", "Alpha"));
  assert.ok(first.startsWith(`${S}\nAlpha${E} beta`), first);
  assert.match(await studio(first), /<p\b[^>]*>Alpha beta gamma\.<\/p>/u);
  await assertUnchanged("Alpha beta gamma.\n", first);
});

const PIPE = "Intro.\n\n| Step | Time |\n| --- | --- |\n| Backend | 120 ms |\n| Frontend | 80 ms |\n";
const LIST_TABLE = "Intro.\n\n:::{list-table}\n:header-rows: 1\n\n* - Step\n  - Time\n* - Backend\n  - 120 ms\n:::\n";
const NOTE = "Intro.\n\n:::{note}\nFirst line of note.\nSecond line.\n\nNext paragraph.\n:::\n";
const ALERT = "Intro.\n\n> [!NOTE]\n> Alert body text.\n> More text.\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a table cell, a list item and an admonition line take inline markers, their first character too", async () => {
  const rows: Array<[string, SourceRange, string]> = [
    [PIPE, around(PIPE, "120"), `| Backend | ${S}120${E} ms |`],
    [PIPE, around(PIPE, "120 ms"), `| Backend | ${S}120 ms${E} |`],
    [PIPE, around(PIPE, "Backend"), `| ${S}Backend${E} | 120 ms |`],
    [PIPE, around(PIPE, "120", "Frontend"), `| ${S}120 ms |\n| Frontend${E} | 80 ms |`],
    [PIPE, around(PIPE, "Time", "Backend"), `| Step | ${S}Time |\n| --- | --- |\n| Backend${E} |`],
    // A table without outer pipes: a body row starts after the header row, never after the delimiter row.
    ...((bare: string): Array<[string, SourceRange, string]> => [
      [bare, around(bare, "Backend"), `| --- | --- |\n| ${S}Backend${E} | 120 ms |`],
    ])("Intro.\n\nStep | Time\n--- | ---\nBackend | 120 ms\n"),
    ...((directive: string): Array<[string, SourceRange, string]> => [
      [directive, around(directive, "120"), `| Backend | ${S}120${E} ms |`],
    ])("Intro.\n\n:::{table} Timings\n| Step | Time |\n| --- | --- |\n| Backend | 120 ms |\n:::\n"),
    [LIST_TABLE, around(LIST_TABLE, "ms"), `  - 120 ${S}ms${E}`],
    [LIST_TABLE, around(LIST_TABLE, "120 ms"), `  - ${S}\n    120 ms${E}`],
    ...((list: string): Array<[string, SourceRange, string]> => [
      [list, around(list, "Second"), `- ${S}\n  Second${E} item text`],
    ])("Intro.\n\n- First item\n- Second item text\n- Third\n"),
    ...((nested: string): Array<[string, SourceRange, string]> => [
      [nested, around(nested, "nested"), `  - ${S}\n    nested${E} item`],
    ])("Intro.\n\n- Outer\n  - nested item\n"),
    ...((cell: string): Array<[string, SourceRange, string]> => [
      [cell, around(cell, "inner two"), `    - ${S}\n      inner two${E}`],
    ])("Intro.\n\n:::{list-table}\n* - Cell\n    - inner one\n    - inner two\n  - Other\n:::\n"),
    ...((inNote: string): Array<[string, SourceRange, string]> => [
      [inNote, around(inNote, "two"), `- item ${S}two${E}`],
    ])("Intro.\n\n:::{note}\n- item one\n- item two\n:::\n"),
    ...((tableInNote: string): Array<[string, SourceRange, string]> => [
      [tableInNote, around(tableInNote, "y1"), `| x1 | ${S}y1${E} |`],
    ])("Intro.\n\n:::{note}\n| A | B |\n| --- | --- |\n| x1 | y1 |\n:::\n"),
    ...((nestedNote: string): Array<[string, SourceRange, string]> => [
      [nestedNote, around(nestedNote, "text", "text", 1), `Inner ${S}text${E}.`],
      // The first line of an untitled admonition: the end of the text line before it.
      [nestedNote, around(nestedNote, "Inner"), `:::{tip}\n${S}\nInner${E} text.`],
    ])("Intro.\n\n::::{note}\nOuter text.\n:::{tip}\nInner text.\n:::\n::::\n"),
    [ALERT, around(ALERT, "body"), `> Alert ${S}body${E} text.`],
    [ALERT, around(ALERT, "Alert"), `> [!NOTE]\n> ${S}\n> Alert${E} body`],
    ...((titled: string): Array<[string, SourceRange, string]> => [
      [titled, around(titled, "First"), `:::{note} My title\n${S}\nFirst${E} line.`],
    ])("Intro.\n\n:::{note} My title\nFirst line.\n:::\n"),
    [NOTE, around(NOTE, "First"), `:::{note}\n${S}\nFirst${E} line`],
    [NOTE, around(NOTE, "Next"), `Second line.\n\n${S}\nNext${E} paragraph.`],
    // The first block of the document: a start marker line before it.
    ["- Only item text\n", around("- Only item text\n", "Only"), `- ${S}\n  Only${E} item text`],
    [":::{note}\nFirst line.\n:::\n", around(":::{note}\nFirst line.\n:::\n", "First"), `:::{note}\n${S}\nFirst${E} line.`],
    // A line before the start that ends in a hard break (two spaces or a backslash): the start marker
    // goes before the break, which a marker after it would turn into text or escape.
    ["Intro.\n\n- first line  \n- Second item\n", around("Intro.\n\n- first line  \n- Second item\n", "Second"),
      `- first line  \n- ${S}\n  Second${E} item`],
    ["Intro.\n\n- one\\\n- Two words\n", around("Intro.\n\n- one\\\n- Two words\n", "Two"), `- one\\\n- ${S}\n  Two${E} words`],
    ["Intro.\n\n- one\\\\\n- Two words\n", around("Intro.\n\n- one\\\\\n- Two words\n", "Two"), `- one\\\\\n- ${S}\n  Two${E} words`],
    ["Intro.\n\nFirst line  \nSecond line.\n", around("Intro.\n\nFirst line  \nSecond line.\n", "Second"),
      `First line${S}  \nSecond${E} line.`],
    ["Intro.\n\nFirst line\\\nSecond line.\n", around("Intro.\n\nFirst line\\\nSecond line.\n", "Second"),
      `First line${S}\\\nSecond${E} line.`],
    ...((bare: string): Array<[string, SourceRange, string]> => [
      [bare, around(bare, "Frontend"), `| ${S}Frontend${E} | 80 ms |`],
    ])("Intro.\n\nStep | Time\n--- | ---\nBackend | 120 ms  \nFrontend | 80 ms\n"),
    ...((cells: string): Array<[string, SourceRange, string]> => [
      [cells, around(cells, "120 ms"), `  - ${S}\n    120 ms${E}`],
    ])("Intro.\n\n:::{list-table}\n* - Backend  \n  - 120 ms\n:::\n"),
    ...((noted: string): Array<[string, SourceRange, string]> => [
      [noted, around(noted, "Second"), `First line.${S}\\\nSecond${E} line.`],
    ])("Intro.\n\n:::{note} T\nFirst line.\\\nSecond line.\n:::\n"),
    // An item after an item that ends in a fence: an indented marker line inside the previous item.
    ...((fenced: string): Array<[string, SourceRange, string]> => [
      [fenced, around(fenced, "two"), `- ${S}\n  two${E} words`],
    ])("Intro.\n\n- one\n\n  ```\n  code\n  ```\n- two words\n"),
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("inside a backtick-fenced directive the markers stay inline, which a plain reader shows in its code block", async () => {
  const source = "Intro.\n\n```{warning}\nBody text here.\n```\n";
  const after = await place(source, around(source, "text"));
  assert.ok(after.includes(`Body ${S}text${E} here.`), after);
  assert.equal(await studio(after), await studio(source));
  // The known limit: such a reader shows the whole fence as code, the markers with it.
  assert.match(visible(after), /COMMENT:t_1:start/u);
});

// A plain reader shows an inline marker there, and `main` widens such an end.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("in a backtick-fenced directive an end inside an image or a URL widens around the directive", async () => {
  for (const line of ["see ![alt text](a.png) now", "see https://example.com/x now"]) {
    const source = `Intro.\n\n\`\`\`{note}\n${line}\n\`\`\`\n`;
    const inside = source.indexOf(/text|example/u.exec(line)![0]) + 2;
    // An end in the image or the address, and a start in it: the other end keeps its own place.
    const rows: Array<[number, number, string]> = [
      [source.indexOf("see"), inside, `${S}\n\`\`\`{note}\n${line}\n\`\`\`\n${E}`],
      [inside, source.indexOf("now") + 3, `${S}\n\`\`\`{note}\n${line}${E}\n\`\`\``],
    ];
    for (const [start, end, expected] of rows) {
      const after = await place(source, { kind: "offsets", start, end });
      assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
      assert.equal(await studio(after), await studio(source));
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end that takes no inline marker widens to its whole block", async () => {
  const csv = "```{csv-table}\n:header: Step, Time\n\nBackend, 120 ms\n```";
  const figure = ":::{figure} https://example.com/a.png\nThe caption text.\n:::";
  const mermaid = "```{mermaid}\ngraph TD\n  A --> B\n```";
  const rows: Array<[string, CommentSelection | SourceRange, string]> = [
    [`Intro.\n\n${csv}\n`, around(`Intro.\n\n${csv}\n`, "120"), csv],
    [`Intro.\n\n${figure}\n`, around(`Intro.\n\n${figure}\n`, "caption"), figure],
    [`Intro.\n\n${mermaid}\n`, around(`Intro.\n\n${mermaid}\n`, "A"), mermaid],
    ["Intro.\n\n```js\nconst x = 1;\n```\n", words(4, "const x = 1;", "x"), "```js\nconst x = 1;\n```"],
    ["Intro.\n\n$$\nx = 1\n$$\n", { kind: "block", line: 3, endLine: 5 }, "$$\nx = 1\n$$"],
  ];
  for (const [source, selection, whole] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(whole), `${JSON.stringify(after)} keeps ${JSON.stringify(whole)} whole`);
    assert.ok(after.includes(S) && after.includes(E), after);
    await assertUnchanged(source, after);
  }
  const withFrontmatter = "---\ntitle: A plan\n---\n\nBody text here.\n";
  const after = await place(withFrontmatter, words(5, "Body text here.", "text"));
  assert.ok(after.startsWith("---\ntitle: A plan\n---\n\nBody "), after);
  await assertUnchanged(withFrontmatter, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end inside a code span, a role or inline math goes just outside the whole construct, in any container", async () => {
  const cell = "Intro.\n\n| A | B |\n| --- | --- |\n| x `foobar` y | z |\n";
  const item = "Intro.\n\n- see {sub}`abc` y\n- other\n";
  const rows: Array<[string, CommentSelection | SourceRange, string]> = [
    ["Run `make all` now please.\n", words(1, "Run make all now please.", "all"), `Run ${S}\`make all\`${E} now`],
    ["Role {abbr}`HTML (markup)` end.\n", around("Role {abbr}`HTML (markup)` end.\n", "HTML"), `Role ${S}{abbr}\`HTML (markup)\`${E} end`],
    [cell, around(cell, "obar", "y"), `| x ${S}\`foobar\` y${E} | z |`],
    [cell, around(cell, "x", "foo"), `| ${S}x \`foobar\`${E} y | z |`],
    [item, around(item, "bc", "y"), `- see ${S}{sub}\`abc\` y${E}`],
    ...((math: string): Array<[string, SourceRange, string]> => [
      [math, around(math, "+b"), `| x ${S}$a+b$${E} y | z |`],
    ])("Intro.\n\n| A | B |\n| --- | --- |\n| x $a+b$ y | z |\n"),
    ...((note: string): Array<[string, SourceRange, string]> => [
      [note, around(note, "all"), `run ${S}\`make all\`${E} now`],
    ])("Intro.\n\n:::{note} T\nrun `make all` now\n:::\n"),
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a code span, a role or inline math wrapped over two lines also takes its markers just outside", async () => {
  const para = "Intro.\n\nRun the `make\nall` target and {sub}`a\nb` here and $a +\nb$ too.\n";
  const item = "Intro.\n\n- Run the `make\n  all` target now\n- other\n";
  const quote = "Intro.\n\n> Run the `make\n> all` target now\n";
  const colon = "Intro.\n\n:::{note} T\nRun the {sub}`make\nall` target now\n:::\n";
  const backtick = "Intro.\n\n```{note} T\nRun the $a +\nb$ value now\n```\n";
  const leading = "Intro.\n\nRun the\n`make all` target now\n";
  const wrapsTwice = "Intro.\n\nRun `one\ntwo\nthree` now\n";
  const rows: Array<[string, SourceRange, string]> = [
    // An end inside: the marker goes after the closing delimiter on the next line.
    [para, around(para, "the", "make"), `Run ${S}the \`make\nall\`${E} target`],
    // A start inside: the marker goes before the opening delimiter on the line before.
    [para, around(para, "all", "target"), `Run the ${S}\`make\nall\` target${E} and`],
    [para, around(para, "and", "a\nb"), `target ${S}and {sub}\`a\nb\`${E} here`],
    [para, around(para, "b`", "here"), `and ${S}{sub}\`a\nb\` here${E} and`],
    [para, around(para, "here", "+"), `${S}here and $a +\nb$${E} too`],
    [para, around(para, "b$", "too"), `and ${S}$a +\nb$ too${E}.`],
    [item, around(item, "the", "make"), `- Run ${S}the \`make\n  all\`${E} target`],
    [item, around(item, "all", "now"), `the ${S}\`make\n  all\` target now${E}`],
    [quote, around(quote, "the", "make"), `> Run ${S}the \`make\n> all\`${E} target`],
    [quote, around(quote, "all", "now"), `the ${S}\`make\n> all\` target now${E}`],
    [colon, around(colon, "the", "make"), `Run ${S}the {sub}\`make\nall\`${E} target`],
    [colon, around(colon, "all", "now"), `the ${S}{sub}\`make\nall\` target now${E}`],
    [backtick, around(backtick, "the", "+"), `Run ${S}the $a +\nb$${E} value`],
    [backtick, around(backtick, "b$", "now"), `the ${S}$a +\nb$ value now${E}`],
    // A construct that opens a line: the start goes to the end of the line before (never a line start).
    [leading, around(leading, "all", "target"), `Run the${S}\n\`make all\` target${E} now`],
    [wrapsTwice, around(wrapsTwice, "two", "now"), `Run ${S}\`one\ntwo\nthree\` now${E}`],
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    if (source === backtick) assert.equal(await studio(after), await studio(source));
    else await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end inside an image, an autolink or a bare URL goes just outside all of it, in any container", async () => {
  const forms = [
    "![alt text](a.png)", "![alt [two] text](a_(1).png \"T (x)\")", "![alt text][pic]", "![alt\ntext](a.png)",
    "<https://example.com/x>", "<ada@example.com>", "https://example.com/x", "www.example.com/x",
    "<img src=\"a.png\" alt=\"alt text\">",
  ];
  const definitions = "\n[pic]: a.png\n";
  for (const whole of forms) {
    // A point in the middle of the construct, found whatever its form.
    const inside = /text|example/u.exec(whole)![0];
    const contexts = [`Intro.\n\nSee ${whole} now.\n`, `Intro.\n\n- see ${whole} now\n- other\n`];
    // A construct over two lines fits no table cell.
    if (!whole.includes("\n")) contexts.push(`Intro.\n\n| A | B |\n| --- | --- |\n| x ${whole} y | z |\n`);
    contexts.push(`Intro.\n\n:::{note}\nSee ${whole} now.\n:::\n`);
    for (const context of contexts) {
      const source = context + (whole.includes("[pic]") ? definitions : "");
      const at = source.indexOf(whole);
      const middle = at + whole.indexOf(inside) + 2;
      const ending = await place(source, { kind: "offsets", start: at - 2, end: middle });
      assert.ok(ending.includes(`${whole}${E}`), `${JSON.stringify(ending)}: the end is after ${whole}`);
      await assertUnchanged(source, ending);
      const starting = await place(source, { kind: "offsets", start: middle, end: at + whole.length + 2 });
      assert.ok(starting.includes(`${S}${whole}`), `${JSON.stringify(starting)}: the start is before ${whole}`);
      await assertUnchanged(source, starting);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a reference image is one only where its label is defined: other bracketed words stay words", async () => {
  const rows: Array<[string, string, string, string]> = [
    ["Really![citation needed] ok.\n", "Really", "needed", "[citation needed" + E + "] ok."],
    ["Wow![sic][] more.\n", "Wow", "sic", "![sic" + E + "][]"],
    ["See ![the pic] now.\n\n[The  Pic]: a.png\n", "See", "the", "![the pic]" + E + " now."],
    ["See ![a plan][pic] now.\n\n> [pic]: a.png\n", "See", "plan", "![a plan][pic]" + E + " now."],
  ];
  for (const [source, from, to, expected] of rows) {
    const after = await place(source, around(source, from, to));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an image or a link that opens a line, a cell or a link, or fills its block, still takes inline markers", async () => {
  const cell = (body: string) => `Intro.\n\n| A | B |\n| --- | --- |\n| ${body} | z |\n`;
  const rows: Array<[string, string, string]> = [
    [cell("![alt](a.png)"), "![alt](a.png)", `| ${S}![alt](a.png)${E} |`],
    [cell("<https://example.com/x> y"), "<https://example.com/x>", `| ${S}<https://example.com/x>${E} y |`],
    ["- one\n- ![alt](a.png)\n", "![alt](a.png)", `- one\n- ${S}\n  ![alt](a.png)${E}`],
    ["Intro.\n\n![alt](a.png)\n\nAfter.\n", "![alt](a.png)", `${S}\n![alt](a.png)${E}`],
    ["Intro.\n\n> ![alt](a.png)\n", "![alt](a.png)", `> ${S}\n> ![alt](a.png)${E}`],
    ["Intro.\n\n:::{note}\n![alt](a.png)\n:::\n", "![alt](a.png)", `:::{note}\n${S}\n![alt](a.png)${E}`],
    ["Intro.\n\nSee [![alt](a.png)](b.md) now.\n", "![alt](a.png)", `See [${S}![alt](a.png)${E}](b.md) now.`],
    ["See [go https://example.com/x](b.md) now.\n", "https://example.com/x", `go ${S}https://example.com/x${E}](b.md)`],
  ];
  for (const [source, whole, expected] of rows) {
    const after = await place(source, around(source, whole));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

/** A range as the page posts it: both ends in the element of `line`..`endLine` whose text is `text`. */
const posted = (line: number, endLine: number, text: string, start: number, end: number): CommentSelection =>
  ({ kind: "range", start: edge(line, text, start, endLine), end: edge(line, text, end, endLine) });

// The texts and offsets are those the preview posts; U+E000 stands for an image or another atomic inline.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a page selection beside an image, a URL or a table takes inline markers", async () => {
  const para = (written: string) => `Intro.\n\nSee ${written} now.\n`;
  const seeing = (written: string, text: string, end: number, expected = `${written}${E}`, endLine = 3): [string, CommentSelection, string] =>
    [para(written), posted(3, endLine, text, 0, end), expected];
  const grid = (first: string, second: string) => `\n\n\nStep\nLook\n\n\n\n\n${first}\n${second}\n\n\n`;
  const rows: Array<[string, CommentSelection, string]> = [
    // Another cell of the table starts with an image.
    ["Intro.\n\n| Step | Look |\n| --- | --- |\n| Login | ![alt](a.png) |\n", posted(3, 5, grid("Login", ""), 17, 22),
      `| ${S}Login${E} | ![alt](a.png) |`],
    // Markup before the image.
    seeing("[docs](b.md) ![i](a.png)", "See docs  now.", 10),
    seeing("[![i](a.png)](b.md) [![j](a.png)](c.md)", "See   now.", 7, `[![j](a.png)${E}](c.md)`),
    seeing("<a href=b.md><img src=a.png alt=i></a>", "See  now.", 5, `<img src=a.png alt=i>${E}</a>`),
    seeing("x<br>![i](a.png)", "See x now.", 6),
    seeing("&nbsp;![i](a.png)", "See   now.", 6),
    seeing("x\\\n![i](a.png)", "See x\n now.", 7, `![i](a.png)${E}`, 4),
    // An <img> in uppercase or over two lines, an image label over two lines.
    seeing("<IMG SRC=\"a.png\" ALT=\"alt\">", "See  now.", 5),
    seeing("<img src=\"a.png\"\nalt=\"alt\">", "See  now.", 5, undefined, 4),
    seeing("![alt\ntext](a.png)", "See  now.", 5, undefined, 4),
    // A URL before what ends it, and inside underscore emphasis.
    seeing("https://e.org/x\\\nnext", "See https://e.org/x\nnext now.", 19, `https://e.org/x${E}\\`, 4),
    seeing("_https://e.org/x_", "See https://e.org/x now.", 15, `_https://e.org/x${E}_`),
    ["See https://e.org/x[^1] now.\n\n[^1]: The note.\n", posted(1, 1, "See https://e.org/x now.", 0, 19),
      `https://e.org/x${E}[^1] now.`],
    // A diagram image in a sentence is shown as a link with the image's label.
    ["Intro.\n\nSee ![alt text](d.mmd) now.\n", posted(3, 3, "See alt text now.", 0, 16), `![alt text](d.mmd) now${E}.`],
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// A block of raw HTML drops the marker elements inside it: such a marker would leave no highlight.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("words under a tag line that opens a block of raw HTML widen around it, never markers inside it", async () => {
  const under = "\ncaption words";
  const rows: Array<[string, CommentSelection, string]> = [
    ["Intro.\n\n<img src=\"a.png\">\ncaption words\n\nAfter.\n", posted(3, 4, under, 10, 15),
      `${S}\n\n<img src="a.png">\ncaption words\n\n${E}`],
    ["Intro.\n\n> <img src=\"a.png\">\n> caption words\n\nAfter.\n", posted(3, 4, under, 2, 15),
      `${S}\n> <img src="a.png">\n> caption words\n${E}`],
    ["Intro.\n\n- <img src=\"a.png\">\n  caption words\n\n- two\n", posted(3, 3, under, 2, 15),
      `${S}\n- <img src="a.png">\n  caption words\n\n- two\n${E}`],
    // The page names a tight list item by its first line.
    ["Intro.\n\n- <img src=\"a.png\">\n  caption words\n- two\n", posted(3, 3, under, 2, 9),
      `${S}\n- <img src="a.png">\n  caption words\n- two\n${E}`],
    ["Intro.\n\n- <span>\n  caption words\n- two\n", posted(3, 3, "\ncaption words", 1, 8),
      `${S}\n- <span>\n  caption words\n- two\n${E}`],
  ];
  // A plain reader keeps the blank lines around a block of raw HTML, which show nothing.
  const lines = (html: string): string => html.replace(/\n{2,}/gu, "\n");
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    assert.equal(await studio(after), await studio(source), `Studio page of ${JSON.stringify(after)}`);
    assert.equal(lines(plain(after)), lines(plain(source)), `CommonMark page of ${JSON.stringify(after)}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("a footnote definition of one token, or of one token and a title, widens around the block (known limit)", async () => {
  // A plain CommonMark reader takes such a definition for a link reference definition: no marker
  // fits beside it without changing what that reader shows.
  const rows: Array<[string, string, string]> = [
    ["x[^1]\n\n[^1]: ![alt](a.png)\n", "alt", `${S}\n[^1]: ![alt](a.png)\n${E}`],
    ["x[^1]\n\n[^1]: <https://example.com/x>\n", "example", `${S}\n[^1]: <https://example.com/x>\n${E}`],
    ["x[^1]\n\n[^1]: Word.\n", "Word", `${S}\n[^1]: Word.\n${E}`],
    ["x[^1]\n\n[^1]: See (accessed today)\n", "accessed", `${S}\n[^1]: See (accessed today)\n${E}`],
    ["x[^1]\n\n[^1]: https://e.org/x (accessed today)\n", "accessed", `${S}\n[^1]: https://e.org/x (accessed today)\n${E}`],
    // The widening takes in the whole quote around the definition.
    ["> x[^1]\n>\n> [^1]: <https://example.com/x>\n", "example", `${S}\n> x[^1]\n>\n> [^1]: <https://example.com/x>\n${E}`],
  ];
  for (const [source, from, expected] of rows) {
    const after = await place(source, around(source, from));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    assert.equal(plain(after), plain(source));
  }
});

/** The text the Studio page shows between the two markers of the new thread, an image as `{img}`. */
async function highlighted(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  const between = /data-okf-comment-start="t_1"[^>]*><\/\w+>([\s\S]*?)<(?:span|div)\b[^>]*data-okf-comment-end="t_1"/u.exec(html)?.[1];
  assert.ok(between !== undefined, `no highlight for ${JSON.stringify(source)}`);
  const shown = between.replace(/<img\b[^>]*>/giu, "{img}");
  return textContent(parseHtml(shown)).replace(/\s+/gu, " ").trim();
}

/** The page's selection of `words` in a block of `text` on the lines from `line`. */
function selected(line: number, text: string, words: string): CommentSelection {
  const from = text.indexOf(words);
  assert.ok(from >= 0, `${words} in ${text}`);
  return posted(line, line + text.split("\n").length - 1, text, from, from + words.length);
}

// An image is one character of the page's text: U+E000.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an img tag that is a block of raw HTML of its own takes markers around exactly the selection", async () => {
  const IMG = "<img src=\"a.png\" alt=\"alt\">";
  const image = "\ue000";
  const before = (line: number): CommentSelection =>
    ({ kind: "range", start: edge(1, "Before.", 0), end: edge(line, image, 1) });
  const alone = (line: number): CommentSelection => posted(line, line, image, 0, 1);
  const top = `Before.\n\n${IMG}\n\nAfter.\n`;
  const quote = `Before.\n\n> ${IMG}\n\nAfter.\n`;
  const twice = `Before.\n\n${IMG}\n\n${IMG}\n\nAfter.\n`;
  const outer = `${S}\nBefore.`;
  // [source, selection, written, highlighted]
  const rows: Array<[string, CommentSelection, string, string]> = [
    [top, alone(3), `${S}${IMG}${E}`, "{img}"],
    [top, before(3), `${outer}\n\n${IMG}\n${E}`, "Before. {img}"],
    [top.replace(/\n/gu, "\r\n"), before(3), `${IMG}\r\n${E}`, "Before. {img}"],
    [quote, alone(3), `> ${S}${IMG}${E}`, "{img}"],
    [quote, before(3), `${outer}\n\n> ${IMG}\n> ${E}`, "Before. {img}"],
    [`Before.\n\n> > ${IMG}\n`, before(3), `> > ${IMG}\n> > ${E}`, "Before. {img}"],
    [`Before.\n\n  ${IMG}\n`, before(3), `  ${IMG}\n  ${E}`, "Before. {img}"],
    [`Before.\n\n- one\n\n- ${IMG}\n\n- three\n`, posted(5, 5, image, 0, 1), `- ${S}${IMG}${E}`, "{img}"],
    [`- one\n\n  ${IMG}\n\nAfter.\n`, alone(3), `  ${S}${IMG}${E}`, "{img}"],
    [`Before.\n\n<IMG SRC="a.png">\n`, before(3), `<IMG SRC="a.png">\n${E}`, "Before. {img}"],
    // Two tags that the page shows in one paragraph, a marker between them.
    [twice, before(3), `${outer}\n\n${IMG}\n${E}\n\n<!-- COMMENT:t_1:thread`, "Before. {img}"],
    [twice, alone(3), `Before.\n\n${S}${IMG}${E}\n\n<!-- COMMENT:t_1:thread`, "{img}"],
    [twice, alone(5), `${IMG}\n\n${S}${IMG}${E}`, "{img}"],
  ];
  for (const [source, selection, written, marked] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(written), `${JSON.stringify(after)} holds ${JSON.stringify(written)}`);
    await assertUnchanged(source, after);
    assert.equal(await highlighted(after), marked, JSON.stringify(after));
    // Delete gives the document back.
    const { threads } = await readThreadSource(after);
    assert.equal(applyTextEdits(after, planDelete(after, threads[0]!)!), source);
  }
});

// The end marker goes inside the paragraph the page makes around the image, so it adds no space
// under an image that ends a container (the page test measures the height).
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end on an img block that closes a directive or an alert stays right after the image", async () => {
  const IMG = "<img src=\"a.png\" alt=\"alt\">";
  const written = async (block: string): Promise<string> => {
    const source = `Intro.\n\n${block}\n\nAfter.\n`;
    const after = await place(source, around(source, "words", IMG));
    // A plain reader keeps the blank lines around a block of raw HTML, which show nothing.
    const lines = (html: string): string => html.replace(/\n{2,}/gu, "\n");
    assert.equal(await studio(after), await studio(source), `Studio page of ${JSON.stringify(after)}`);
    assert.equal(lines(plain(after)), lines(plain(source)), `CommonMark page of ${JSON.stringify(after)}`);
    assert.match(await highlighted(after), /words first.*\{img\}/u, after);
    const { threads } = await readThreadSource(after);
    assert.equal(applyTextEdits(after, planDelete(after, threads[0]!)!), source);
    return after;
  };
  // [the block, what it holds with the end marker]
  const rows: Array<[string, string]> = [
    [`:::{note}\nwords first\n\n${IMG}\n:::`, `${IMG}\n${E}\n:::`],
    // A directive fenced with backticks shows its markers as code: an <img> tag there still widens.
    [`\`\`\`{note}\nwords first\n\n${IMG}\n\`\`\``, `\`\`\`\n${E}\n`],
    [`:::{admonition} Mine\nwords first\n\n${IMG}\n\n:::`, `${IMG}\n${E}\n\n:::`],
    [`:::{card}\nwords first\n\n${IMG}\n+++\nFoot\n:::`, `${IMG}\n${E}\n+++`],
    [`::::{note}\n:::{tip}\nwords first\n:::\n\n${IMG}\n::::`, `${IMG}\n${E}\n::::`],
    [`> [!NOTE]\n> words first\n>\n> ${IMG}`, `> ${IMG}\n> ${E}\n`],
    [`:::{note}\nwords first\n\n<!-- c -->\n${IMG}\n:::`, `${IMG}\n${E}\n:::`],
    [`:::{note}\nwords first\n\n${IMG}\n\nmore\n:::`, `${IMG}\n${E}\n\nmore`],
    [`:::{note}\nwords first\n\n> ${IMG}\n:::`, `> ${IMG}\n> ${E}\n:::`],
  ];
  for (const [block, expected] of rows) {
    const after = await written(block);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
  }
  // A selection of the image alone, in a note, an alert and a card: [source, the image's line, written].
  const alone: Array<[string, number, string]> = [
    [`Intro.\n\n:::{note}\n${IMG}\n:::\n`, 4, `:::{note}\n${S}\n${IMG}${E}\n:::`],
    [`Intro.\n\n> [!NOTE]\n> ${IMG}\n`, 4, `> ${IMG}${E}\n`],
    [`Intro.\n\n> [!NOTE]\n> words\n>\n> ${IMG}\n`, 6, `> ${S}${IMG}${E}\n`],
    [`Intro.\n\n::::{card}\n${IMG}\n::::\n`, 4, `${IMG}${E}\n::::`],
  ];
  for (const [source, line, expected] of alone) {
    const after = await place(source, posted(line, line, "", 0, 1));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    assert.equal(await studio(after), await studio(source), `Studio page of ${JSON.stringify(after)}`);
  }
});

// A footnote definition, or a block of raw HTML, above an <img> tag with no blank line holds the
// tag's line: an end marker there would be a last element of the container, or be dropped.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end on an img tag that a footnote or raw HTML holds widens out of the directive or the alert", async () => {
  const IMG = "<img src=\"a.png\" alt=\"alt\">";
  // [the container, written after the image, the first selected text]
  const rows: Array<[string, string, string]> = [
    [`:::{note}\nwords first x[^1]\n\n[^1]: first\n${IMG}\n:::`, `${IMG}\n:::\n${E}`, "words"],
    [`:::{dropdown} Mine\nwords first x[^1]\n\n[^1]: first\n    second\n${IMG}\n:::`, `${IMG}\n:::\n${E}`, "words"],
    [`> [!NOTE]\n> words first x[^1]\n>\n> [^1]: first\n> ${IMG}`, `> ${IMG}\n${E}`, "words"],
    [`:::{note}\nwords first\n\n<div>raw</div>\n${IMG}\n:::`, `${IMG}\n:::\n${E}`, IMG],
  ];
  for (const [block, expected, from] of rows) {
    const source = `Intro.\n\n${block}\n\nAfter.\n`;
    const after = await place(source, around(source, from, IMG));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    assert.equal(await studio(after), await studio(source), `Studio page of ${JSON.stringify(after)}`);
  }
});

// Moving a comment into the source selects by source offsets.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a footnote definition right under body text takes a comment on its first words", async () => {
  const rows: Array<[string, string, string]> = [
    ["x[^1] body\n[^1]: The note.", "The note", `[^1]: ${S}\n    The note${E}.`],
    ["x[^1] body\n[^1]: The note.", "The", `[^1]: ${S}\n    The${E} note.`],
    ["x[^1] y[^2] body\n[^1]: The note.\n[^2]: Another one.", "The note", `[^1]: ${S}\n    The note${E}.\n[^2]:`],
  ];
  for (const [block, passage, expected] of rows) {
    const source = `Intro.\n\n${block}\n\nAfter.\n`;
    const after = await place(source, around(source, passage));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// The texts and offsets are those the preview posts.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("footnote words, tight items, tables, math, headings, backslashes and shortcut links take inline markers", async () => {
  const body = (text: string): string => `Intro.\n\n${text}\n\nAfter.\n`;
  const item = "first words here\nand second line";
  const grid = (head: string): string => `\n\n\n${head}\n\n\n\n\none\ntwo\n\n\n`;
  const bare = "Alpha | Beta\n--- | ---\none | two";
  const quoted = "| alpha | bravo |\n> | --- | --- |\n> | one | two |";
  const math = "plain words\n$$\nx = 1\n$$";
  const backslash = "some plain words here\\";
  const url = "https://e.org/path/page";
  // A line break the page does not show, inside a code span, inline math or a role.
  const code = "run just check now please";
  const formula = `math ${RAW_COPY_PLACEHOLDER} and words`;
  const role = `see ${RAW_COPY_PLACEHOLDER} now please`;
  const key = "Ctrl first words\nand second line";
  const rows: Array<[string, CommentSelection, string]> = [
    [body("x[^1]\n\n[^1]: The first note."), posted(5, 5, "The first note. ", 4, 9), `[^1]: The ${S}first${E} note.`],
    [body("> x[^1]\n>\n> [^1]: The first note."), posted(5, 5, "The first note. ", 4, 9), `> [^1]: The ${S}first${E} note.`],
    [body("> [!NOTE]\n> x[^1]\n>\n> [^1]: The first note."), posted(6, 6, "The first note. ", 4, 9),
      `> [^1]: The ${S}first${E} note.`],
    [body("- first words here\n  and second line\n- two"), posted(3, 3, item, 21, 27), `  and ${S}second${E} line`],
    [body("> - first words here\n>   and second line\n> - two"), posted(3, 3, item, 21, 27), `>   and ${S}second${E} line`],
    [body("- run `just\n  check` now please\n- two"), posted(3, 3, code, 19, 25), `  check\` now ${S}please${E}`],
    [body("> - run `just\n>   check` now please\n> - two"), posted(3, 3, code, 19, 25), `>   check\` now ${S}please${E}`],
    [body("- run `just\n  check` now please\n- two"), posted(3, 3, code, 9, 14), `run ${S}\`just\n  check\`${E} now`],
    [body("- run `a\\b <x>\n  {y} &amp;` now please\n- two"), posted(3, 3, "run a\\b <x> {y} &amp; now please", 26, 32),
      `now ${S}please${E}`],
    [body("run `a\\b\nc\\*d` now please"), posted(3, 4, "run a\\b c\\*d now please", 17, 23), `now ${S}please${E}`],
    [body("- math $x +\n  y$ and words\n- two"), posted(3, 3, formula, 11, 16), `y$ and ${S}words${E}`],
    [body("math $x +\ny$ and words"), posted(3, 4, formula, 11, 16), `y$ and ${S}words${E}`],
    [body("- see {math}`a +\n  b` now please\n- two"), posted(3, 3, role, 10, 16), `now ${S}please${E}`],
    [body("- <kbd>Ctrl</kbd> first words\n  and second line\n- two"), posted(3, 3, key, 21, 27), `  and ${S}second${E} line`],
    [body("- <kbd>Ctrl</kbd> first words\n  and second line\n- two"), posted(3, 3, key, 5, 10), `</kbd> ${S}first${E} words`],
    [body(bare), posted(3, 5, grid("Alpha\nBeta"), 22, 25), `one | ${S}two${E}`],
    [body(bare), posted(3, 5, grid("Alpha\nBeta"), 9, 13), `Alpha | ${S}Beta${E}\n--- | ---`],
    [body(`> ${quoted}`), posted(3, 5, grid("alpha\nbravo"), 23, 26), `> | one | ${S}two${E} |`],
    [body(`> [!NOTE]\n> ${quoted}`), posted(4, 6, grid("alpha\nbravo"), 23, 26), `> | one | ${S}two${E} |`],
    [body(math), posted(3, 6, "plain words\n", 6, 11), `plain ${S}words${E}\n$$`],
    [body(`:::{note}\n${math}\n:::`), posted(4, 7, "plain words\n", 6, 11), `plain ${S}words${E}\n$$`],
    [body("> plain words\n> $$\n> x = 1\n> $$"), posted(3, 6, "plain words\n", 6, 11), `> plain ${S}words${E}\n> $$`],
    [body("1. item\n\n    ## Head title"), posted(5, 5, "Head title", 5, 10), `## Head ${S}title${E}`],
    [body("1. item\n    ## Head title"), posted(4, 4, "Head title", 5, 10), `## Head ${S}title${E}`],
    [body(`${backslash}\n<div>raw</div>`), posted(3, 3, backslash, 5, 10), `some ${S}plain${E} words`],
    [body(`## ${backslash}`), posted(3, 3, backslash, 5, 10), `## some ${S}plain${E} words`],
    [body(`- ${backslash}\n- two`), posted(3, 3, backslash, 5, 10), `- some ${S}plain${E} words`],
    [body(`${backslash}\n---`), posted(3, 4, backslash, 5, 10), `some ${S}plain${E} words`],
    [body("a | b\n--- | --- | ---"), posted(3, 4, "a | b\n--- | --- | ---", 4, 5), `a | ${S}b${E}`],
    [body(":::{list-table}\n* - x\n  - y\\\n:::"), posted(3, 6, "\nx\ny\\\n", 1, 2), `* - ${S}\n    x${E}`],
    [body(`See [${url}] now\n\n[${url}]: b.md`), posted(3, 3, `See ${url} now`, 18, 22), `See ${S}[${url}]${E} now`],
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
  // From body words into a footnote definition that takes no marker, only the end widens.
  const into = body("some body words[^1]\n\n[^1]: Word.");
  const range: CommentSelection = {
    kind: "range", start: edge(3, `some body words${RAW_COPY_PLACEHOLDER}`, 5), end: edge(5, "Word. ", 4),
  };
  const widened = await place(into, range);
  assert.ok(widened.includes(`some ${S}body words[^1]\n\n[^1]: Word.\n${E}`), JSON.stringify(widened));
  await assertUnchanged(into, widened);
  // A marker right after the `: ` of a definition would break it: a passage from its first character
  // starts on a line of its own after the mark, and the text goes under it (R3), in a quote too.
  const starts: Array<[string, number, string]> = [
    [body("x[^1]\n\n[^1]: The first note."), 5, `[^1]: ${S}\n    The first${E} note.`],
    [body("> x[^1]\n>\n> [^1]: The first note."), 5, `> [^1]: ${S}\n>     The first${E} note.`],
  ];
  for (const [source, line, expected] of starts) {
    const after = await place(source, posted(line, line, "The first note. ", 0, 9));
    assert.ok(after.includes(expected), JSON.stringify(after));
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a passage over several blocks puts its thread block below the last one and the thread blocks there", async () => {
  const older = "<!-- COMMENT:t_0:thread\n-->";
  const source = `First paragraph here.\n\n- item one\n- item two\n\n${older}\n\nAfter.\n`;
  const after = await place(source, {
    kind: "range",
    start: edge(1, "First paragraph here.", 6),
    end: edge(4, "item two", "item two".length),
  });
  assert.ok(after.includes(`First ${S}paragraph here.`), after);
  assert.ok(after.includes(`- item two${E}\n`), after);
  assert.ok(after.includes(`${older}\n\n<!-- COMMENT:t_1:thread\n`), "after the thread block already there");
  assert.match(after, /\n-->\n\nAfter\.\n$/u);
  await assertUnchanged(source, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S3
test("a new thread block stays outside the passage of an earlier thread of the same block", async () => {
  const older = "<!-- COMMENT:t_0:thread\n-->";
  const source = `<!-- COMMENT:t_0:start -->\nOnly paragraph.\n<!-- COMMENT:t_0:end -->\n\n${older}\n\nAfter.\n`;
  const after = await place(source, { kind: "block", line: 2, endLine: 2 });
  assert.ok(after.includes(`${S}\nOnly paragraph.\n${E}\n<!-- COMMENT:t_0:end -->\n\n${older}\n\n<!-- COMMENT:t_1:thread\n`), after);
  assert.match(after, /\n-->\n\nAfter\.\n$/u);
  await assertUnchanged(source, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S5
test("a passage with no placement is refused and a block selection ignores its blank lines", async () => {
  const refused = { refused: CANNOT_PLACE_COMMENT };
  const outcome = async (source: string, line: number, endLine: number) => {
    const placed = await planNewThread(source, { kind: "block", line, endLine }, THREAD);
    return "refused" in placed ? { refused: placed.refused } : placed;
  };
  assert.deepEqual(await outcome("Text.\n\n\n\nMore.\n", 2, 3), refused);
  assert.deepEqual(await outcome("Text.\n\n```\nunclosed\n", 3, 4), refused);

  const after = await place("Para.\n\n\nNext.\n", { kind: "block", line: 1, endLine: 3 });
  assert.ok(after.indexOf(E) < after.indexOf("<!-- COMMENT:t_1:thread"), after);
  assert.ok(after.indexOf("<!-- COMMENT:t_1:thread") < after.indexOf("Next."), after);
  await assertUnchanged("Para.\n\n\nNext.\n", after);
});

const jsonThread = (quote: string, line = 3, extra: Partial<CommentThread> = {}): CommentThread => ({
  id: "t_old",
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-11-01T10:00:00+02:00",
  comments: [{ id: "c_old", author: "Ada", createdAt: "2026-11-01T10:00:00+02:00", body: "from the file" }],
  ...extra,
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an img tag alone in a list-table cell takes its markers just outside it, not around the table", async () => {
  const restores = async (written: string, original: string): Promise<void> => {
    const { threads } = await readThreadSource(written);
    assert.equal(applyTextEdits(written, planDelete(written, threads[0]!)!), original);
  };
  const IMG = '<img src="a.png">';
  const source = `Intro.\n\n:::{list-table}\n* - words here\n  - B\n* - D\n  - ${IMG}\n:::\n\nAfter.\n`;
  const after = await place(source, around(source, "words", IMG));
  assert.ok(after.includes(`* - ${S}\n    words here`), after);
  assert.ok(after.includes(`  - ${IMG}\n    ${E}\n:::`), after);
  await assertUnchanged(source, after);
  assert.equal(await highlighted(after), "words here B D {img}");
  await restores(after, source);
  const backtick = source.replace(":::{list-table}", "```{list-table}").replace("\n:::\n", "\n```\n");
  const fenced = await place(backtick, around(backtick, "words", IMG));
  assert.ok(fenced.includes(`  - ${IMG}${E}\n\`\`\``), fenced);
  assert.equal(await studio(fenced), await studio(backtick));
  assert.equal(await highlighted(fenced), "words here B D {img}");
  await restores(fenced, backtick);
});

// A tag written over two lines is part of a paragraph, which keeps its place with a marker after it.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("an end after an img tag written over two lines in a note stays right after it", async () => {
  const tag = "<img src=\"a.png\"\nalt=\"alt\">";
  const source = `Intro.\n\n\`\`\`{note}\nFirst words here.\n\n${tag}\n\`\`\`\n\nAfter.\n`;
  const after = await place(source, around(source, "First", tag));
  assert.ok(after.includes(`${tag}${E}`), after);
  assert.equal(await studio(after), await studio(source));
});

// The list items of an alert keep the lines of their own paragraphs, an `<img>` one included.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("an img tag in a list item of an alert keeps its source line", async () => {
  const { html } = await renderMyst('Intro.\n\n> [!NOTE]\n> - lead\n> - <img src="a.png">\n');
  assert.match(html, /<p data-line="5" data-end-line="5"><img src="a\.png"><\/p>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("a start on a web address glued to the text before it takes in only what holds it to that text", async () => {
  const url = "https://e.org/x";
  const rows: Array<[string, string, string]> = [
    [`See ab_${url} now.\n`, url, `See ab${S}_${url}${E} now.`],
    [`See ab__${url} now.\n`, url, `See ab${S}__${url}${E} now.`],
    [`See ab${url} now.\n`, url, `See ${S}ab${url}${E} now.`],
    ["See ab_www.e.org now.\n", "www.e.org", `See ab${S}_www.e.org${E} now.`],
    [`- one\n- ab_${url}\n`, url, `- ab${S}_${url}${E}`],
    [`| A | B |\n| - | - |\n| x | ab_${url} |\n`, url, `| x | ab${S}_${url}${E} |`],
  ];
  for (const [source, address, expected] of rows) {
    const after = await place(source, around(source, address));
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
    const { threads } = await readThreadSource(after);
    assert.equal(applyTextEdits(after, planDelete(after, threads[0]!)!), source);
  }
});

async function move(source: string, thread: CommentThread): Promise<string> {
  const plan = await planJsonMove(source, thread);
  assert.ok("edits" in plan, "refused" in plan ? plan.refused : "");
  return applyTextEdits(source, (plan as { edits: TextEdit[] }).edits);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S4
test("a moved thread goes around its quote, to the end when not found, with usable IDs and UTC dates", async () => {
  const source = "# Title\n\nThe *quick* brown fox.\n";
  const placed = await move(source, jsonThread("quick brown"));
  assert.ok(placed.includes("<!-- COMMENT:t_old:start -->quick* brown<!-- COMMENT:t_old:end -->"), placed);
  const [thread] = (await readThreadSource(placed)).threads;
  assert.deepEqual(
    [thread!.id, thread!.reason, thread!.comments[0]!.createdAt],
    ["t_old", undefined, "2026-11-01T08:00:00.000Z"],
  );
  await assertUnchanged(source, placed);

  // A quote found twice in a way that cannot be told apart: the markers surround the whole block.
  const twice = await move("# Title\n\nSame words, same words.\n", jsonThread("words"));
  assert.ok(twice.includes("Same words, same words."), twice);
  await assertUnchanged("# Title\n\nSame words, same words.\n", twice);

  const orphan = await move(source, jsonThread("not in the document"));
  assert.ok(orphan.startsWith(source), orphan);
  assert.equal((await readThreadSource(orphan)).threads[0]!.reason, "both markers are missing");

  // The document already uses the ID, and an ID outside the form: both take a new one.
  const used = await move(placed, jsonThread("fox"));
  const ids = (await readThreadSource(used)).threads.map((found) => found.id);
  assert.equal(ids.length, 2);
  assert.equal(new Set(ids).size, 2, ids.join());
  const odd = await move(source, jsonThread("fox", 3, { id: "bad id." }));
  assert.match((await readThreadSource(odd)).threads[0]!.id, /^t_[A-Za-z0-9]+$/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S6
test("a move into a document that would swallow the thread is refused", async () => {
  assert.deepEqual(await planJsonMove("Text.\n\n```\nunclosed\n", jsonThread("not found anywhere", 1)), {
    refused: CANNOT_PLACE_COMMENT,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a tab set or a radio group below the passage does not refuse the comment", async () => {
  // Their ids hold their source line, which the thread moves down.
  for (const below of ["::::{tab-set}\n:::{tab-item} One\nBody.\n:::\n::::\n", "- ( ) a\n- (x) b\n"]) {
    const source = `Alpha beta gamma.\n\n${below}`;
    const written = await place(source, words(1, "Alpha beta gamma.", "beta"));
    assert.ok(written.startsWith(`Alpha ${S}beta${E} gamma.\n`), written);
    assert.equal((await readThreadSource(written)).threads[0]!.reason, undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("words after a hard-break backslash whose next line shows a backslash take inline markers", async () => {
  // The source, the line of its block, the block's rendered text and the commented word.
  const rows: Array<[string, number, string, string]> = [
    ["Match\\\n`\\d+` finds digits.\n", 1, "Match\n\\d+ finds digits.", "digits"],
    [":::{note}\nMatch\\\n`\\d+` finds digits.\n:::\n", 2, "Match\n\\d+ finds digits.", "digits"],
    ["> Server:\\\n> \\\\host\\share is mounted.\n", 1, "Server:\n\\host\\share is mounted.", "mounted"],
    ["End\\\n**\\\\n** is a newline.\n", 1, "End\n\\n is a newline.", "newline"],
    ["End\\\n[\\\\n](u) is a link.\n", 1, "End\n\\n is a link.", "link"],
  ];
  for (const [source, line, text, word] of rows) {
    const after = await place(source, selected(line, text, word));
    assert.ok(after.includes(`${S}${word}${E}`), JSON.stringify(after));
    await assertUnchanged(source, after);
  }
});

// A plain reader shows an inline marker there, and `main` did not read these images.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("in a backtick-fenced directive a passage beside an image only the further reading finds widens around it", async () => {
  const image = "\ue000";
  const forms: Array<[string, string]> = [
    ["<img src=\"a.png\">", image], ["![a [b] c](x.png)", image], ["![a](x_(1).png)", image], ["![label]", image],
    ["![a\nb](x.png)", image], ["[docs](b.md) ![x](y.png)", `docs ${image}`],
  ];
  for (const [written, shown] of forms) {
    const definition = written === "![label]" ? "\n[label]: a.png\n" : "";
    const text = `See ${shown} now`;
    for (const name of ["note", "list-table"]) {
      const [lead, indent] = name === "note" ? ["", ""] : ["* - ", "    "];
      const body = `${lead}See ${written.replace("\n", `\n${indent}`)} now`;
      const source = `Intro.\n\n\`\`\`{${name}}\n${body}\n\`\`\`\n${definition}`;
      const last = 3 + body.split("\n").length;
      // The words after the image, and the words through it.
      for (const [from, to] of [[text.indexOf("now"), text.length], [0, 4 + shown.length]] as const) {
        const after = await place(source, posted(4, last, text, from, to));
        assert.ok(after.includes(`${S}\n\`\`\`{${name}}\n${body}\n\`\`\`\n${E}`), JSON.stringify(after));
        assert.equal(await studio(after), await studio(source));
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a web address in the text of a link is words: part of it takes markers inside it", async () => {
  const url = "https://e.org/path/page";
  const rows: Array<[string, string]> = [
    [`[${url} docs](b.md)\n`, `${url} docs`],
    [`[${url} docs][ref]\n\n[ref]: b.md\n`, `${url} docs`],
    [`[${url} docs](b.md) and ${url} bare.\n`, `${url} docs and ${url} bare.`],
  ];
  for (const [source, text] of rows) {
    const after = await place(source, selected(1, text, "https://e.org"));
    assert.ok(after.includes(`[${S}https://e.org${E}/path/page docs]`), JSON.stringify(after));
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("in a backtick-fenced note, words through an image on the next line of their paragraph stay inline", async () => {
  const source = "Intro.\n\n```{note}\none words\n![x](a.png)\n```\n";
  const text = "one words\n\ue000";
  const after = await place(source, posted(4, 5, text, 4, text.length));
  assert.ok(after.includes(`one ${S}words\n![x](a.png)${E}\n\`\`\``), JSON.stringify(after));
  assert.equal(await studio(after), await studio(source));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S4
test("a start at the first character of a heading's text stays after its # marks", async () => {
  const title = "References for implementation and review";
  const issue = `...scanner output.\n\n## ${title}\n\nText.\n`;
  const rows: Array<[string, string, CommentSelection, string]> = [
    // The case of the issue: the line before the heading is unchanged.
    ["the issue", issue, words(3, title, "References", "review"), `...scanner output.\n\n## ${S}${title}${E}\n`],
    ["no blank line before", "Scanner output.\n## Title here\n", words(2, "Title here", "Title", "here"),
      `Scanner output.\n## ${S}Title here${E}\n`],
    ["first line of the document", "# Title here\n\nText.\n", words(1, "Title here", "Title", "here"), `# ${S}Title here${E}\n`],
    ["in a quote", "Intro.\n\n> ## Title here\n", words(3, "Title here", "Title", "here"), `> ## ${S}Title here${E}\n`],
    ["in a list item", "Intro.\n\n- ## Title here\n", words(3, "Title here", "Title", "here"), `- ## ${S}Title here${E}\n`],
    ["first line of a note", "Intro.\n\n:::{note}\n## Title here\n:::\n", words(4, "Title here", "Title", "here"),
      `:::{note}\n## ${S}Title here${E}\n`],
    ["the first word only", "Intro.\n\n### Title here today\n", words(3, "Title here today", "Title"), `### ${S}Title${E} here today\n`],
  ];
  for (const [name, source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${name}: ${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);

    await assertUnchanged(source, after);
  }
  // A selection that starts in the paragraph before keeps its start there: the selection decides.
  const across = await place("Scanner output here.\n\n## Title here\n", {
    kind: "offsets", start: 8, end: "Scanner output here.\n\n## Title".length,
  });
  assert.ok(across.startsWith(`Scanner ${S}output here.`), across);
  await assertUnchanged("Scanner output here.\n\n## Title here\n", across);
  // The paragraph line is byte for byte what it was.
  assert.ok((await place(issue, words(3, title, "References", "review"))).startsWith("...scanner output.\n\n## "));
});

// Found at its lines, so a comment from an older render of the page is not refused.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S5
test("an indented code block that starts with # is not read as a heading", () => {
  assert.equal(onlyPassage("Intro.\n\n    # a comment\n", words(3, "# a comment\n", "comment")), true);
});

// A scan at each line made a comment on an older render of a large document take minutes.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S5
test("the check that a passage is the only one scans the document once, whatever its length", () => {
  const scanner: typeof rawCopyScan = rawCopyScan;
  const scan = scanner.scanSource;
  let scans = 0;
  scanner.scanSource = (source) => { scans += 1; return scan(source); };
  try {
    const source = `${"Filler line of the document.\n\n".repeat(200)}Alpha beta gamma.\n`;
    assert.equal(onlyPassage(source, words(401, "Alpha beta gamma.", "beta")), true);
  } finally {
    scanner.scanSource = scan;
  }
  assert.equal(scans, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S3
test("a comment placed, and a thread moved, beside comments that hold one another", async () => {
  const overlapping = "<!-- COMMENT:t_8:thread\n<!-- COMMENT:t_9:thread\n-->\n";
  const placed = await place(`Alpha beta gamma.\n\n${overlapping}`, words(1, "Alpha beta gamma.", "beta"));
  assert.ok(placed.startsWith(`Alpha ${S}beta${E} gamma.\n`), placed);
  const thread = (await readThreadSource(placed)).threads.find((one) => one.id === "t_1");
  assert.ok(thread && !thread.reason, `the thread reads back: ${thread?.reason}`);

  // The ID of a moved thread is new when a comment inside another one already names it.
  const moved = await move("Text.\n\n<!-- COMMENT:t_x:thread\n<!-- COMMENT:t_old:end -->\n", jsonThread("not in the document"));
  const ids = (await readThreadSource(moved)).threads.map((one) => one.id);
  assert.equal(ids.length, 2, moved);
  assert.ok(!ids.includes("t_old"), ids.join(" "));
});

// The page shows nothing of the closing tag: a comment near it changes nothing of that, and its
// deletion gives the source back.
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
test("a comment in text between context tags under a line of text is written and deleted", async () => {
  for (const [source, from] of [
    ["Some text.\n<context>\n\nHeld words.\n\n</context>\n", "text"],
    ["Some text.\n<context>\n\nHeld words.\n\n</context>\n", "words"],
    ["Some text.\n<context>\n> [!NOTE]\n> Alerted words.\n</context>\n\nAfter it.\n", "Alerted"],
    ["> Some text.\n> <context>\n>\n> Held words.\n>\n> </context>\n", "Held"],
    ["- Some text.\n  <context>\n\n  Held words.\n\n  </context>\n", "text"],
    ["Some text.\n<outer>\n<inner>\n\nHeld words.\n\n</inner>\n</outer>\n", "words"],
  ] as const) {
    const after = await place(source, around(source, from));
    await assertUnchanged(source, after);
    assert.doesNotMatch(await studio(after), /&#x3C;\//u, after);
    const { threads } = await readThreadSource(after);
    assert.equal(applyTextEdits(after, planDelete(after, threads[0]!)!), source);
  }
});
