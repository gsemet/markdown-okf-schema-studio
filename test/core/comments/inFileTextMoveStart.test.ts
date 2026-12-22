import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { CommentSelection } from "../../../src/core/comments/inFileFormat";
import { CANNOT_PLACE_COMMENT, planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { resolveStart } from "../../../src/core/comments/inFileStart";
import { planTextMove } from "../../../src/core/comments/inFileTextMove";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";

const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};
const OTHER: NewThread = { ...THREAD, id: "t_2", comments: [{ ...THREAD.comments[0]!, id: "c_2", body: "and this?" }] };
const STALE = "stale";
const TEXT = "First words here today.";
const TAIL = "Tail words stay put.";

/** The selection from character `from` to character `to` of the rendered `text` of the element on `line`. */
function span(line: number, text: string, from: number, to: number): Extract<CommentSelection, { kind: "range" }> {
  const edge = (offset: number) => ({ line, endLine: line, text, offset });
  return { kind: "range", start: edge(from), end: edge(to) };
}

/** The source with a thread on the selection of the text, written as a new comment is. */
async function write(source: string, selection: CommentSelection, thread: NewThread): Promise<string> {
  const placed = await planNewThread(source, selection, thread);
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  return applyTextEdits(source, placed.edits);
}

/** The Studio page without the marker elements, the source line numbers, the space between tags and the second space a task box keeps. */
async function studio(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/(<input\b[^>]*>)[ \t]{2,}/gu, "$1 ")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

/** The edits that give `before` back from `after` (what one undo step does). */
function inverse(before: string, edits: ReadonlyArray<{ start: number; end: number; text: string }>) {
  let shift = 0;
  return [...edits].sort((left, right) => left.start - right.start).map((edit) => {
    const start = edit.start + shift;
    shift += edit.text.length - (edit.end - edit.start);
    return { start, end: start + edit.text.length, text: before.slice(edit.start, edit.end) };
  });
}

interface Block {
  name: string;
  /** The document before the block, and the block with the first character of TEXT on its own line: `{TEXT}` is replaced. */
  source: string;
  /** The 1-based line of the element that holds TEXT. */
  line: number;
}

/** The blocks of the specification's section 5b, where the start edge was refused (or lost its grips) on `main`. */
const BLOCKS: Block[] = [
  { name: "an untitled admonition", source: "Intro.\n\n:::{note}\n{TEXT}\n:::\n", line: 4 },
  { name: "an untitled admonition with option lines", source: "Intro.\n\n:::{note}\n:class: tip\n:name: one\n{TEXT}\n:::\n", line: 6 },
  { name: "an untitled admonition fenced with backticks", source: "Intro.\n\n```{note}\n{TEXT}\n```\n", line: 4 },
  { name: "a GitHub alert", source: "Intro.\n\n> [!NOTE]\n> {TEXT}\n", line: 4 },
  { name: "a task item", source: "Intro.\n\n- [ ] {TEXT}\n", line: 3 },
  { name: "a paragraph under a target line", source: "Intro.\n\n(tgt)=\n{TEXT}\n", line: 4 },
  { name: "a footnote", source: "Intro.\n\nx[^1]\n\n[^1]: {TEXT}\n", line: 5 },
  { name: "the first cell of a list-table", source: "Intro.\n\n:::{list-table}\n* - {TEXT}\n  - B\n:::\n", line: 4 },
  { name: "the first paragraph of a tab", source: "Intro.\n\n::::{tab-set}\n:::{tab-item} One\n{TEXT}\n:::\n::::\n", line: 5 },
  { name: "a quote after a table", source: "> | a | b |\n> | - | - |\n> | 1 | 2 |\n>\n> {TEXT}\n", line: 5 },
  { name: "a quote after raw HTML", source: "> <div>raw</div>\n>\n> {TEXT}\n", line: 3 },
  { name: "a quote after display math", source: "> $$\n> x\n> $$\n>\n> {TEXT}\n", line: 5 },
  { name: "a list item after a rule", source: "- a\n- ***\n- {TEXT}\n", line: 3 },
  { name: "the second paragraph of a quote", source: "> One.\n>\n> {TEXT}\n", line: 3 },
];

/** The document: the block with TEXT in it, then a paragraph of its own holding a second thread. */
function documentOf(block: Block, eol: string): string {
  return `${block.source.replace("{TEXT}", TEXT)}\n${TAIL}\n`.replace(/\n/gu, eol);
}

/** The 1-based line of the text the page shows for the block: the first line that holds its first word. */
const lineOf = (document: string): number => document.split(/\r?\n/u).findIndex((line) => line.includes("First")) + 1;

const MIDDLE: [number, number] = [TEXT.indexOf("words"), TEXT.indexOf("words") + "words".length];

for (const eol of ["\n", "\r\n"]) {
  for (const block of BLOCKS) {
    /** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S5 */
    test(`${block.name}: the start edge moves to its first character and the end edge to its last, and back (${eol === "\n" ? "LF" : "CRLF"})`, async () => {
      const source = documentOf(block, eol);
      const tailLine = source.split(/\r?\n/u).length - 1;
      const withOther = await write(source, span(tailLine, TAIL, TAIL.indexOf("words"), TAIL.indexOf("words") + 5), OTHER);
      const text = await write(withOther, span(block.line, TEXT, ...MIDDLE), THREAD);
      const before = await studio(source);
      assert.equal(await studio(text), before, "the thread written on the middle words");
      const threadBlock = (value: string): string => value.slice(value.indexOf("<!-- COMMENT:t_1:thread"), value.indexOf("<!-- COMMENT:t_2:thread"));
      const otherPart = (value: string): string => value.replace(/<!-- COMMENT:t_1:(?:start|end) -->(?:\r?\n)?/gu, "");
      let current = text;
      // The start edge to the first character, then the end edge to the last one.
      for (const [from, to] of [[0, MIDDLE[1]], [0, TEXT.length]] as const) {
        const thread = (await readThreadSource(current)).threads.find((one) => one.id === "t_1")!;
        assert.equal(thread.retarget, "text", block.name);
        const planned = await planTextMove(current, thread, span(lineOf(current), TEXT, from, to), undefined, STALE);
        assert.ok("edits" in planned, `${block.name}: ${"refused" in planned ? planned.refused : ""}`);
        const after = applyTextEdits(current, planned.edits);
        const read = (await readThreadSource(after)).threads.find((one) => one.id === "t_1")!;
        assert.equal(read.retarget, "text", `${block.name}: both grips stay`);
        assert.equal(read.reason, undefined, block.name);
        const at = resolveStart(after, read);
        assert.equal(at === undefined ? "" : after.slice(at, at + "First".length), "First", `${block.name}: the passage starts on the first character`);
        assert.equal(threadBlock(after), threadBlock(current), `${block.name}: the thread block is unchanged`);
        assert.equal(after.slice(after.indexOf("<!-- COMMENT:t_2:thread")), current.slice(current.indexOf("<!-- COMMENT:t_2:thread")), block.name);
        assert.equal(otherPart(after).includes("<!-- COMMENT:t_2:start -->"), true, block.name);
        assert.equal(await studio(after), before, `${block.name}: the page is unchanged`);
        if (eol === "\r\n") assert.doesNotMatch(after, /(?<!\r)\n/u, `${block.name}: every line break stays CRLF`);
        // One undo step gives the former source back exactly.
        assert.equal(applyTextEdits(after, inverse(current, planned.edits)), current, `${block.name}: undo`);
        current = after;
      }
      // The move back is accepted and writes what a new comment on those words writes.
      const thread = (await readThreadSource(current)).threads.find((one) => one.id === "t_1")!;
      const back = await planTextMove(current, thread, span(lineOf(current), TEXT, ...MIDDLE), undefined, STALE);
      assert.ok("edits" in back, `${block.name}: ${"refused" in back ? back.refused : ""}`);
      assert.equal(applyTextEdits(current, back.edits), text, `${block.name}: back`);
    });
  }
}

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("an empty passage, crossed edges and a passage in another block are still refused", async () => {
  const source = `Intro.\n\n${TEXT}\n\nOther paragraph here.\n`;
  const text = await write(source, span(3, TEXT, ...MIDDLE), THREAD);
  const thread = (await readThreadSource(text)).threads[0]!;
  assert.deepEqual(await planTextMove(text, thread, span(3, TEXT, 6, 6), undefined, STALE), { refused: CANNOT_PLACE_COMMENT });
  assert.deepEqual(await planTextMove(text, thread, span(3, TEXT, 10, 6), undefined, STALE), { refused: CANNOT_PLACE_COMMENT });
  // A passage wholly in another block of the document.
  assert.deepEqual(await planTextMove(text, thread, span(text.slice(0, text.indexOf("Other paragraph")).split("\n").length, "Other paragraph here.", 0, 5), undefined, STALE), { refused: CANNOT_PLACE_COMMENT });
  assert.equal(thread.retarget, "text");
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S5 */
test("a word of a container title posted as a text edge of the opening line has both grips and moves inside the title", async () => {
  const source = "Intro.\n\n:::{admonition} Heads up now\nBody words here.\n:::\n";
  const title = "Heads up now";
  const edge = (offset: number) => ({ line: 3, endLine: 3, text: title, offset });
  const text = await write(source, { kind: "range", start: edge(0), end: edge(5) }, THREAD);
  assert.ok(text.includes(`:::{admonition} ${"<!-- COMMENT:t_1:start -->"}Heads<!-- COMMENT:t_1:end --> up now`), text);
  const thread = (await readThreadSource(text)).threads[0]!;
  assert.equal(thread.retarget, "text", "both grips");
  // The end edge moves to the end of the title, the passage stays in the title and the page does not change.
  const planned = await planTextMove(text, thread, span(3, title, 0, title.length), undefined, STALE);
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  const after = applyTextEdits(text, planned.edits);
  assert.ok(after.includes(`${"<!-- COMMENT:t_1:start -->"}Heads up now<!-- COMMENT:t_1:end -->`), after);
  assert.equal(await studio(after), await studio(source));
  // A selection from the title to the body is still placed (as the whole container, Q11).
  const wide = await planNewThread(source, { kind: "range", start: edge(0), end: { line: 4, endLine: 4, text: "Body words here.", offset: 4 } }, THREAD);
  assert.ok("edits" in wide);
});
