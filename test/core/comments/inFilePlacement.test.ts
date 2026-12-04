import * as assert from "node:assert/strict";
import { test } from "node:test";

import MarkdownIt from "markdown-it";

import type { CommentThread } from "../../../src/core/comments/commentModel";
import type { CommentSelection, SelectionEdge } from "../../../src/core/comments/inFileFormat";
import { planJsonMove } from "../../../src/core/comments/inFileMove";
import { CANNOT_PLACE_COMMENT, planNewThread, type NewThread, type SourceRange } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";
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

/** What the plain reader shows. */
const visible = (source: string): string =>
  textContent(parseHtml(plainReader.render(source))).replace(/\s+/gu, " ").trim();

/** The plain reader's page without the thread markers and blocks and the space between tags. */
const plain = (source: string): string => plainReader.render(source)
  .replace(/<!--\s*COMMENT:[^\s:]+:(?:start|end|thread)\b[\s\S]*?-->/gu, "")
  .replace(/>\s+</gu, "><")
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("a table cell, a list item and an admonition line take inline markers, their first character too", async () => {
  const rows: Array<[string, SourceRange, string]> = [
    [PIPE, around(PIPE, "120"), `| Backend | ${S}120${E} ms |`],
    [PIPE, around(PIPE, "120 ms"), `| Backend | ${S}120 ms${E} |`],
    [PIPE, around(PIPE, "Backend"), `| ${S}Backend${E} | 120 ms |`],
    [PIPE, around(PIPE, "120", "Frontend"), `| ${S}120 ms |\n| Frontend${E} | 80 ms |`],
    [PIPE, around(PIPE, "Time", "Backend"), `| Step | ${S}Time |\n| --- | --- |\n| Backend${E} |`],
    // A table without outer pipes: a body row starts after the header row, never after the delimiter row.
    ...((bare: string): Array<[string, SourceRange, string]> => [
      [bare, around(bare, "Backend"), `Step | Time${S}\n--- | ---\nBackend${E} | 120 ms`],
    ])("Intro.\n\nStep | Time\n--- | ---\nBackend | 120 ms\n"),
    ...((directive: string): Array<[string, SourceRange, string]> => [
      [directive, around(directive, "120"), `| Backend | ${S}120${E} ms |`],
    ])("Intro.\n\n:::{table} Timings\n| Step | Time |\n| --- | --- |\n| Backend | 120 ms |\n:::\n"),
    [LIST_TABLE, around(LIST_TABLE, "ms"), `  - 120 ${S}ms${E}`],
    [LIST_TABLE, around(LIST_TABLE, "120 ms"), `* - Backend${S}\n  - 120 ms${E}`],
    ...((list: string): Array<[string, SourceRange, string]> => [
      [list, around(list, "Second"), `- First item${S}\n- Second${E} item text`],
    ])("Intro.\n\n- First item\n- Second item text\n- Third\n"),
    ...((nested: string): Array<[string, SourceRange, string]> => [
      [nested, around(nested, "nested"), `- Outer${S}\n  - nested${E} item`],
    ])("Intro.\n\n- Outer\n  - nested item\n"),
    ...((cell: string): Array<[string, SourceRange, string]> => [
      [cell, around(cell, "inner two"), `- inner one${S}\n    - inner two${E}`],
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
      [nestedNote, around(nestedNote, "Inner"), `Outer text.${S}\n:::{tip}\nInner${E} text.`],
    ])("Intro.\n\n::::{note}\nOuter text.\n:::{tip}\nInner text.\n:::\n::::\n"),
    [ALERT, around(ALERT, "body"), `> Alert ${S}body${E} text.`],
    [ALERT, around(ALERT, "Alert"), `Intro.${S}\n\n> [!NOTE]\n> Alert${E} body`],
    ...((titled: string): Array<[string, SourceRange, string]> => [
      [titled, around(titled, "First"), `:::{note} My title${S}\nFirst${E} line.`],
    ])("Intro.\n\n:::{note} My title\nFirst line.\n:::\n"),
    [NOTE, around(NOTE, "First"), `Intro.${S}\n\n:::{note}\nFirst${E} line`],
    [NOTE, around(NOTE, "Next"), `Second line.${S}\n\nNext${E} paragraph.`],
    // The first block of the document: a start marker line before it.
    ["- Only item text\n", around("- Only item text\n", "Only"), `${S}\n- Only${E} item text`],
    [":::{note}\nFirst line.\n:::\n", around(":::{note}\nFirst line.\n:::\n", "First"), `${S}\n:::{note}\nFirst${E} line.`],
    // A line before the start that ends in a hard break (two spaces or a backslash): the start marker
    // goes before the break, which a marker after it would turn into text or escape.
    ["Intro.\n\n- first line  \n- Second item\n", around("Intro.\n\n- first line  \n- Second item\n", "Second"),
      `- first line${S}  \n- Second${E} item`],
    ["Intro.\n\n- one\\\n- Two words\n", around("Intro.\n\n- one\\\n- Two words\n", "Two"), `- one${S}\\\n- Two${E} words`],
    ["Intro.\n\n- one\\\\\n- Two words\n", around("Intro.\n\n- one\\\\\n- Two words\n", "Two"), `- one\\\\${S}\n- Two${E} words`],
    ["Intro.\n\nFirst line  \nSecond line.\n", around("Intro.\n\nFirst line  \nSecond line.\n", "Second"),
      `First line${S}  \nSecond${E} line.`],
    ["Intro.\n\nFirst line\\\nSecond line.\n", around("Intro.\n\nFirst line\\\nSecond line.\n", "Second"),
      `First line${S}\\\nSecond${E} line.`],
    ...((bare: string): Array<[string, SourceRange, string]> => [
      [bare, around(bare, "Frontend"), `Backend | 120 ms${S}  \nFrontend${E} | 80 ms`],
    ])("Intro.\n\nStep | Time\n--- | ---\nBackend | 120 ms  \nFrontend | 80 ms\n"),
    ...((cells: string): Array<[string, SourceRange, string]> => [
      [cells, around(cells, "120 ms"), `* - Backend${S}  \n  - 120 ms${E}`],
    ])("Intro.\n\n:::{list-table}\n* - Backend  \n  - 120 ms\n:::\n"),
    ...((noted: string): Array<[string, SourceRange, string]> => [
      [noted, around(noted, "Second"), `First line.${S}\\\nSecond${E} line.`],
    ])("Intro.\n\n:::{note} T\nFirst line.\\\nSecond line.\n:::\n"),
    // An item after an item that ends in a fence: an indented marker line inside the previous item.
    ...((fenced: string): Array<[string, SourceRange, string]> => [
      [fenced, around(fenced, "two"), `  \`\`\`\n  ${S}\n- two${E} words`],
    ])("Intro.\n\n- one\n\n  ```\n  code\n  ```\n- two words\n"),
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
test("inside a backtick-fenced directive the markers stay inline, which a plain reader shows in its code block", async () => {
  const source = "Intro.\n\n```{warning}\nBody text here.\n```\n";
  const after = await place(source, around(source, "text"));
  assert.ok(after.includes(`Body ${S}text${E} here.`), after);
  assert.equal(await studio(after), await studio(source));
  // The known limit: such a reader shows the whole fence as code, the markers with it.
  assert.match(visible(after), /COMMENT:t_1:start/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S3
test("a new thread block stays outside the passage of an earlier thread of the same block", async () => {
  const older = "<!-- COMMENT:t_0:thread\n-->";
  const source = `<!-- COMMENT:t_0:start -->\nOnly paragraph.\n<!-- COMMENT:t_0:end -->\n\n${older}\n\nAfter.\n`;
  const after = await place(source, { kind: "block", line: 2, endLine: 2 });
  assert.ok(after.includes(`${S}\nOnly paragraph.\n${E}\n<!-- COMMENT:t_0:end -->\n\n${older}\n\n<!-- COMMENT:t_1:thread\n`), after);
  assert.match(after, /\n-->\n\nAfter\.\n$/u);
  await assertUnchanged(source, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S5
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

async function move(source: string, thread: CommentThread): Promise<string> {
  const plan = await planJsonMove(source, thread);
  assert.ok("edits" in plan, "refused" in plan ? plan.refused : "");
  return applyTextEdits(source, (plan as { edits: TextEdit[] }).edits);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-229#S4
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-229#S6
test("a move into a document that would swallow the thread is refused", async () => {
  assert.deepEqual(await planJsonMove("Text.\n\n```\nunclosed\n", jsonThread("not found anywhere", 1)), {
    refused: CANNOT_PLACE_COMMENT,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("a tab set or a radio group below the passage does not refuse the comment", async () => {
  // Their ids hold their source line, which the thread moves down.
  for (const below of ["::::{tab-set}\n:::{tab-item} One\nBody.\n:::\n::::\n", "- ( ) a\n- (x) b\n"]) {
    const source = `Alpha beta gamma.\n\n${below}`;
    const written = await place(source, words(1, "Alpha beta gamma.", "beta"));
    assert.ok(written.startsWith(`Alpha ${S}beta${E} gamma.\n`), written);
    assert.equal((await readThreadSource(written)).threads[0]!.reason, undefined);
  }
});
