import * as assert from "node:assert/strict";
import { test } from "node:test";

import { markerText, serializeThreadBlock, type ThreadComment } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planDelete, planReply, planResolve, type DocumentThread } from "../../../src/core/comments/inFileThreads";
import { classifyThreadChange, type ThreadActionKind } from "../../../src/core/comments/threadOnlyChange";
import { isThreadChangeUpdate, mapLine } from "../../../src/core/comments/threadChangeUpdate";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";

const DATE = "2026-12-03T13:00:00.000Z";
const message = (id: string, body: string): ThreadComment => ({ id, author: "Ada", createdAt: DATE, body });
const START = markerText("t_1", "start");
const END = markerText("t_1", "end");
const BLOCK = serializeThreadBlock("t_1", false, [message("c_1", "first")], "\n");

async function threadOf(source: string): Promise<DocumentThread> {
  const { threads } = await readThreadSource(source);
  assert.equal(threads.length, 1, source);
  return threads[0]!;
}

async function classify(source: string, kind: ThreadActionKind, edits?: TextEdit[]) {
  const thread = await threadOf(source);
  const planned = edits ?? (kind === "reply"
    ? planReply(source, thread, message("c_2", "second"))
    : kind === "resolve" ? planResolve(source, thread, true) : planDelete(source, thread));
  assert.ok(Array.isArray(planned), "the plan has edits");
  return classifyThreadChange({ before: source, edits: planned as TextEdit[], thread, kind });
}

const document = (inner: string): string => `# Title\n\nIntro paragraph.\n\n${inner}\n\n${BLOCK}\n\nAfter text.\n\nTail.\n`;
const inlineDocument = document(`A ${START}passage${END} here.`);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("a reply adds lines inside the thread block and moves the lines after it", async () => {
  const update = await classify(inlineDocument, "reply");
  assert.ok(update && isThreadChangeUpdate(update));
  const before = inlineDocument.split("\n");
  const closing = before.indexOf("-->") + 1;
  assert.deepEqual(update.remove, []);
  assert.deepEqual(update.add, []);
  assert.equal(update.lineMap.length, 1);
  assert.equal(mapLine(update.lineMap, closing - 1), closing - 1, "a line above the closing line stays");
  assert.equal(mapLine(update.lineMap, closing + 2), closing + 2 + update.lineMap[0]!.delta, "a line below moves");
  assert.ok(update.lineMap[0]!.delta > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("resolve and reopen change one header line and move no line", async () => {
  const resolved = await classify(inlineDocument, "resolve");
  assert.deepEqual(resolved, { lineMap: [], blankRuns: resolved!.blankRuns, remove: [], add: [] });
  const text = applyTextEdits(inlineDocument, planResolve(inlineDocument, await threadOf(inlineDocument), true));
  const reopened = await classify(text, "resolve", planResolve(text, await threadOf(text), false));
  assert.deepEqual(reopened?.lineMap, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("a delete removes both inline markers and the block lines with one blank line", async () => {
  const update = await classify(inlineDocument, "delete");
  assert.ok(update);
  assert.deepEqual(update.remove, [{ id: "t_1", side: "start" }, { id: "t_1", side: "end" }]);
  const lines = inlineDocument.split("\n");
  const first = lines.indexOf("<!-- COMMENT:t_1:thread") + 1;
  const removed = BLOCK.split("\n").length + 1;
  assert.equal(mapLine(update.lineMap, first + removed), first);
  assert.equal(mapLine(update.lineMap, first - 2), first - 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("the blank runs of the new text are the ones a render would write", async () => {
  const update = await classify(`Para.\n\n\n\nMore ${START}x${END} text.\n\n\n${BLOCK}\n\n\nEnd.\n`, "delete");
  assert.ok(update);
  assert.match(update.blankRuns, /^(?:\d+-\d+)( \d+-\d+)*$/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("an edit outside the thread block is not thread-only", async () => {
  const thread = await threadOf(inlineDocument);
  const edits: TextEdit[] = [{ start: 0, end: 0, text: "x" }];
  assert.equal(classifyThreadChange({ before: inlineDocument, edits, thread, kind: "reply" }), undefined);
  const text = inlineDocument.indexOf("Intro");
  assert.equal(classifyThreadChange({ before: inlineDocument, edits: [{ start: text, end: text + 5, text: "Outro" }], thread, kind: "resolve" }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("an edit that closes the block comment early or opens another is not thread-only", async () => {
  const thread = await threadOf(inlineDocument);
  const closing = inlineDocument.indexOf("-->", thread.block.start);
  for (const text of ["-->\n", "<!-- x\n"]) {
    assert.equal(classifyThreadChange({ before: inlineDocument, edits: [{ start: closing, end: closing, text }], thread, kind: "reply" }), undefined, text);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("a delete of a thread placed on whole blocks removes the two marker lines, each with its line break", async () => {
  const text = `# Title\n\n${START}\nFirst.\n${END}\n\n${BLOCK}\n\nTail.\n`;
  const update = await classify(text, "delete");
  assert.ok(update && isThreadChangeUpdate(update));
  assert.deepEqual(update.remove, [{ id: "t_1", side: "start", lineBreak: "after" }, { id: "t_1", side: "end", lineBreak: "after" }]);
  const lines = text.split("\n");
  assert.equal(mapLine(update.lineMap, lines.indexOf("Tail.") + 1), 5, "the lines below move up by the marker lines, the block and a blank line");
  assert.equal(mapLine(update.lineMap, 1), 1);
  assert.equal(mapLine(update.lineMap, lines.indexOf("First.") + 1), 3);
  // Markers set apart from their block by a blank line, a heading as the block.
  const spaced = `Intro.\n\n${START}\n\n## Head\n\n${END}\n\n${BLOCK}\n\nTail.\n`;
  assert.ok(await classify(spaced, "delete"), "spaced markers");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("the end marker of the last block of the page takes the line break the renderer wrote before it", async () => {
  const update = await classify(`# Title\n\n${START}\nLast.\n${END}\n\n${BLOCK}\n`, "delete");
  assert.ok(update);
  assert.deepEqual(update.remove.map((one) => one.lineBreak), ["after", "before"]);
  // Something that renders follows the end marker: its line break is the one after it.
  const followed = await classify(`${START}\nBlock.\n${END}\n\n${BLOCK}\n\nTail.\n`, "delete");
  assert.deepEqual(followed?.remove.map((one) => one.lineBreak), ["after", "after"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("a delete of hand-written markers on lines of their own in a list item", async () => {
  const text = `- item one\n\n  para two\n\n  ${START}\n\n  para three\n\n  ${END}\n\n  para four\n\n  ${BLOCK.replace(/\n/gu, "\n  ")}\n\n  para five\n\n- next\n`;
  const update = await classify(text, "delete");
  assert.ok(update && isThreadChangeUpdate(update));
  assert.deepEqual(update.remove.map((one) => [one.side, one.lineBreak]), [["start", "after"], ["end", "after"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a delete whose marker lines would join paragraphs, touch a list or a quote, or sit in a tight list item is not thread-only", async () => {
  const cases: Record<string, string> = {
    "a marker line between two paragraph lines": `Para a.\n${START}\nPara b.\n\nWords.\n${END}\n\n${BLOCK}\n`,
    "a block that is a list": `${START}\n- one\n- two\n${END}\n\n${BLOCK}\n\nTail.\n`,
    "a block that is a quote": `${START}\n> quote\n${END}\n\n${BLOCK}\n\nTail.\n`,
    "a block that is a table": `${START}\n| a |\n| - |\n${END}\n\n${BLOCK}\n\nTail.\n`,
    "a marker in a tight list item": `- item\n  ${START}\n  text\n  ${END}\n\n${BLOCK}\n`,
    "a marker line touching text in a list item": `- one\n\n  para\n  ${START}\n  text\n\n  ${END}\n\n${BLOCK}\n`,
    "markers that differ in indentation": `Intro.\n\n  ${START}\n\n  Text.\n\n${END}\n\n${BLOCK}\n\nTail.\n`,
  };
  for (const [name, text] of Object.entries(cases)) assert.equal(await classify(text, "delete"), undefined, name);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a delete whose markers sit at a line start, after a space, or with an image is not thread-only", async () => {
  for (const inner of [`${START}Word${END} starts the line.`, `A ${START}passage ${END}`, `A ${START}passage${END}*`, `Image ![x](a.png) ${START}passage${END}z`]) {
    assert.equal(await classify(document(inner), "delete"), undefined, inner);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a delete of a block between two lists, quotes or code blocks is not thread-only", async () => {
  for (const [before, after] of [["- one", "- two"], ["> quote", "> quote"], ["    code", "    more"], ["1. one", "2. two"]]) {
    const text = `${before}\n\n${BLOCK}\n\n${after}\n`;
    assert.equal(await classify(text.replace("\n\n<!-- COMMENT", "\n\nA ".concat(START, "x", END, " y.\n\n<!-- COMMENT")), "delete"), undefined, before);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a delete that leaves two paragraphs touching is not thread-only", async () => {
  const text = `A ${START}x${END} y.\n\n${BLOCK}\nNext line.\n`;
  const thread = await threadOf(text);
  assert.ok(classifyThreadChange({ before: text, edits: planDelete(text, thread), thread, kind: "delete" }));
  const touching = `Para a.\n${BLOCK}\nPara b with ${START}x${END} z.\n`;
  assert.equal(await classify(touching, "delete"), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("an action the rule cannot show returns not thread-only", async () => {
  const thread = await threadOf(inlineDocument);
  assert.equal(classifyThreadChange({ before: inlineDocument, edits: [], thread, kind: "reply" }), undefined);
  assert.equal(classifyThreadChange({ before: inlineDocument, edits: [{ start: 3, end: 2, text: "" }], thread, kind: "reply" }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S3
test("the lines of thread blocks that hold one another show nothing: a delete above them is thread-only", async () => {
  const text = `# Title\n\n${START}\nLast.\n${END}\n\n${BLOCK}\n\n<!-- COMMENT:t_8:thread\n<!-- COMMENT:t_9:thread\n-->\n`;
  const thread = (await readThreadSource(text)).threads.find((one) => one.id === "t_1")!;
  const update = classifyThreadChange({ before: text, edits: planDelete(text, thread), thread, kind: "delete" });
  assert.deepEqual(update?.remove.map((one) => one.lineBreak), ["after", "before"]);
});
