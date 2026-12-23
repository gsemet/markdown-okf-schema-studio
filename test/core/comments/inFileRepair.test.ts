import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { CommentSelection } from "../../../src/core/comments/inFileFormat";
import { planMarkerRepair } from "../../../src/core/comments/inFileRepair";
import { planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits } from "../../../src/core/edits/textEdit";

const S = "<!-- COMMENT:t_1:start -->";
const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};

/** The selection of the words `from` to `to` of the rendered text of one element on `line`. */
function words(line: number, text: string, from: string, to = from): CommentSelection {
  const edge = (offset: number) => ({ line, endLine: line, text, offset });
  return { kind: "range", start: edge(text.indexOf(from)), end: edge(text.indexOf(to) + to.length) };
}

async function written(source: string, selection: CommentSelection): Promise<string> {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed, source);
  return applyTextEdits(source, placed.edits);
}

/** The text as the old planner wrote it: the start marker moved from the heading to just after `anchor`. */
function oldPlacement(fixed: string, anchor: string): string {
  assert.ok(fixed.includes(`## ${S}`) || fixed.includes(`# ${S}`), fixed);
  const without = fixed.replace(S, "");
  const at = without.indexOf(anchor) + anchor.length;
  assert.ok(at >= anchor.length, anchor);
  return without.slice(0, at) + S + without.slice(at);
}

/** What a reader finds of the threads: the ids, the messages and the resolved state. */
async function threadsOf(source: string): Promise<unknown> {
  const { threads } = await readThreadSource(source);
  return threads.map((thread) => ({ id: thread.id, resolved: thread.resolved, comments: thread.comments, reason: thread.reason }));
}

async function repair(source: string): Promise<string> {
  const edits = await planMarkerRepair(source);
  return applyTextEdits(source, edits);
}

const TITLE = "Title here";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("a start marker the old planner wrote before a heading moves after its # marks", async () => {
  const rows: Array<[string, string, string, number]> = [
    ["the issue", "...scanner output.\n\n## Title here\n\nText.\n", "...scanner output.", 3],
    ["no blank line", "Scanner output.\n## Title here\n\nText.\n", "Scanner output.", 2],
    ["trailing spaces", "Scanner output.   \n\n## Title here\n\nText.\n", "Scanner output.", 3],
    ["a trailing backslash", "Scanner output\\\n\n## Title here\n\nText.\n", "Scanner output", 3],
    ["a note", "Intro.\n\n:::{note}\n## Title here\n:::\n", "Intro.", 4],
    ["a note with an option", "Intro.\n\n:::{note}\n:class: tip\n\n## Title here\n:::\n", "Intro.", 6],
    ["CRLF line endings", "Scanner output.\r\n\r\n## Title here\r\n\r\nText.\r\n", "Scanner output.", 3],
  ];
  for (const [name, clean, anchor, line] of rows) {
    const fixed = await written(clean, words(line, TITLE, "Title", "here"));
    const old = oldPlacement(fixed, anchor);
    assert.notEqual(old, fixed, name);
    const edits = await planMarkerRepair(old);
    assert.equal(edits.length, 2, name);
    const repaired = applyTextEdits(old, edits);
    assert.equal(repaired, fixed, name);
    // Only the marker moved: the same threads are read before and after.
    assert.deepEqual(await threadsOf(repaired), await threadsOf(old), name);
    assert.equal(repaired.replace(S, ""), old.replace(S, ""), name);
    // Nothing more to repair.
    assert.deepEqual(await planMarkerRepair(repaired), [], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S2
test("a start marker anywhere else is left as written", async () => {
  const quiet: Array<[string, string]> = [
    ["a correct placement", await written("Scanner output.\n\n## Title here\n", words(3, TITLE, "Title", "here"))],
    ["before a paragraph", await written("Intro.\n\nWords here.\n\nMore.\n", words(3, "Words here.", "Words", "here"))],
    ["a start in a heading", await written("Intro.\n\n## Title here today\n", words(3, "Title here today", "here"))],
    ["a list item", await written("Intro.\n\n- one\n- two item\n", words(4, "two item", "two", "item"))],
    ["a setext heading", await written("Intro.\n\nTitle here\n=========\n", words(3, "Title here", "Title", "here"))],
    ["a source with no marker", "Intro.\n\n## Title here\n"],
    ["no source at all", ""],
  ];
  // The thread's end is before the heading's text: no passage begins in it.
  quiet.push(["an end before the heading", oldPlacement(await written("Intro.\n\n## Title here\n", words(3, TITLE, "Title")), "Intro.")
    .replace("<!-- COMMENT:t_1:end -->", "")
    .replace("Intro.", "Intro.<!-- COMMENT:t_1:end -->")]);
  for (const [name, source] of quiet) {
    assert.deepEqual(await planMarkerRepair(source), [], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("a repair deletes the marker comment alone and inserts it unchanged", async () => {
  const first = await written("Intro.\n\n## Title here\n", words(3, TITLE, "Title", "here"));
  const old = oldPlacement(first, "Intro.");
  const edits = await planMarkerRepair(old);
  assert.deepEqual(edits.map((edit) => edit.text), ["", S]);
  assert.equal(edits[0]!.start, old.indexOf(S));
  assert.equal(edits[0]!.end, old.indexOf(S) + S.length);
  assert.equal(edits[1]!.start, edits[1]!.end);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("two misplaced starts for one heading are both repaired, in source order", async () => {
  const second = { ...THREAD, id: "t_2", comments: [{ ...THREAD.comments[0]!, id: "c_2", body: "and this?" }] };
  const S2 = "<!-- COMMENT:t_2:start -->";
  const first = await written("Intro.\n\n## Title here\n", words(3, TITLE, "Title", "here"));
  const placed = await planNewThread(first, words(3, TITLE, "Title", "here"), second);
  assert.ok("edits" in placed);
  const fixed = applyTextEdits(first, placed.edits);
  assert.ok(fixed.includes(`## ${S}${S2}`) || fixed.includes(`## ${S2}${S}`), fixed);
  // The old planner: both starts after the previous line's text, on that line.
  const old = fixed.replace(S, "").replace(S2, "").replace("Intro.", `Intro.${S}${S2}`);
  const edits = await planMarkerRepair(old);
  assert.equal(edits.length, 4);
  assert.deepEqual(edits, await planMarkerRepair(old));
  const repaired = applyTextEdits(old, edits);
  assert.equal(repaired, fixed.replace(`${S2}${S}`, `${S}${S2}`));
  assert.equal(repaired.replace(S, "").replace(S2, ""), old.replace(S, "").replace(S2, ""));
  const after = (await readThreadSource(repaired)).threads;
  assert.deepEqual(after.map((thread) => thread.id).sort(), ["t_1", "t_2"]);
  assert.ok(after.every((thread) => !thread.reason));
  assert.deepEqual(await threadsOf(repaired), await threadsOf(old));
  assert.deepEqual(await planMarkerRepair(repaired), []);
  // Two starts alone on lines of their own above a heading are not the catalogue's place for it (R1): both move.
  const apart = old.replace(`${S}${S2}`, `${S}\n${S2}`);
  assert.equal((await repair(apart)).replace(S2, "").replace(S, ""), old.replace(S, "").replace(S2, "").replace("Intro.", "Intro.\n\n").replace("Intro.\n\n\n\n", "Intro.\n\n"));
  assert.deepEqual((await readThreadSource(await repair(apart))).threads.map((thread) => thread.id).sort(), ["t_1", "t_2"]);
});

const E = "<!-- COMMENT:t_1:end -->";

/** The selection of the characters `word` of `source`, found after `after` when given. */
function offsetsOf(source: string, word: string): CommentSelection {
  const start = source.indexOf(word);
  assert.ok(start >= 0, word);
  return { kind: "offsets", start, end: start + word.length } as unknown as CommentSelection;
}

/**
 * The text as the planner wrote it before CR 653: the start marker at the end of the text line that
 * `anchor` ends, outside every container and list around the word. The planner's text `fixed` loses its
 * start marker, with the line break and indentation that put the word under it.
 */
function beforeCatalogue(fixed: string, anchor: string): string {
  // The old planner never added the space the catalogue writes between a task box and the marker
  // (the item keeps the spaces its author wrote), so the old state does not have it either.
  const unspaced = fixed.replace(new RegExp(`(\\[[ xX]\\] ) (?=${S})`, "u"), "$1");
  const without = unspaced.replace(new RegExp(`${S}(?:\\r?\\n[ \\t>]*)?`, "u"), "");
  const at = without.indexOf(anchor) + anchor.length;
  assert.ok(at >= anchor.length, anchor);
  return without.slice(0, at) + S + without.slice(at);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("an old start marker at the end of the line before the word moves to the catalogue's place", async () => {
  const rows: Array<[string, string, string, string]> = [
    ["a paragraph after a paragraph (R2)", "Intro.\n\nInner text here.\n", "Inner", "Intro."],
    ["a later list item (R3)", "Intro.\n\n- one\n- Inner two\n", "Inner", "- one"],
    ["the first list item (R3)", "Intro.\n\n- Inner one\n- two\n", "Inner", "Intro."],
    ["a numbered item in a quote", "Intro.\n\n> 1. one\n> 2. Inner two\n", "Inner", "> 1. one"],
    ["an untitled admonition", "Intro.\n\n:::{note}\nInner text here.\n:::\n", "Inner", "Intro."],
    ["a nested admonition", "Intro.\n\n::::{note}\n:::{tip}\nInner text here.\n:::\n::::\n", "Inner", "Intro."],
    ["a footnote (R3)", "Text[^1].\n\n[^1]: Inner note here.\n", "Inner", "Text[^1]."],
    ["an alert body", "Intro.\n\n> [!NOTE]\n> Inner text here.\n", "Inner", "Intro."],
    ["a word of an admonition title (R1)", "Intro.\n\n:::{admonition} Title two\nBody text.\n:::\n", "Title", "Intro."],
    ["a table header cell without outer pipes (R1)", "Intro.\n\nName | Value\n--- | ---\nInner | 2\n", "Name", "Intro."],
    ["a task item (R1)", "Intro.\n\n- [ ] Inner task\n", "Inner", "Intro."],
    ["CRLF line endings", "Intro.\r\n\r\nInner text here.\r\n", "Inner", "Intro."],
  ];
  for (const [name, clean, word, anchor] of rows) {
    const fixed = await written(clean, offsetsOf(clean, word));
    const old = beforeCatalogue(fixed, anchor);
    assert.notEqual(old, fixed, name);
    const repaired = await repair(old);
    assert.equal(repaired, fixed, name);
    // The same thread is read, and nothing more to repair.
    assert.deepEqual(await threadsOf(repaired), await threadsOf(old), name);
    assert.deepEqual(await planMarkerRepair(repaired), [], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("a start glued after the box of a task item gets the second space that keeps the checkbox", async () => {
  const clean = "Intro.\n\n- [x] Inner task\n";
  const fixed = await written(clean, offsetsOf(clean, "Inner"));
  assert.ok(fixed.includes(`- [x]  ${S}Inner`), fixed);
  const old = fixed.replace(`[x]  ${S}`, `[x] ${S}`);
  assert.equal(await repair(old), fixed);
  assert.deepEqual(await threadsOf(await repair(old)), await threadsOf(old));
  assert.deepEqual(await planMarkerRepair(fixed), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("an old start in a container title and an end in its body become a whole-container passage (Q11)", async () => {
  const clean = "Intro.\n\n:::{admonition} Title two\nInner text here.\n:::\n\nAfter.\n";
  const selection = offsetsOf(clean, "Title two\nInner");
  const fixed = await written(clean, selection);
  assert.ok(fixed.includes(`${S}\n:::{admonition}`) && fixed.includes(`:::\n${E}`), fixed);
  const old = fixed.replace(`${S}\n`, "").replace(`\n${E}`, "").replace("Intro.", `Intro.${S}`).replace("Inner", `Inner${E}`);
  assert.equal(await repair(old), fixed);
  assert.deepEqual(await threadsOf(await repair(old)), await threadsOf(old));
  assert.deepEqual(await planMarkerRepair(fixed), []);
  // An end beyond the container, or in the title, does not make a whole-container passage.
  const titleOnly = fixed.replace(`${S}\n`, "").replace(`\n${E}`, "").replace(":::{admonition} Title two", `:::{admonition} ${S}Title${E} two`);
  assert.deepEqual(await planMarkerRepair(titleOnly), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S2
test("a start marker already at a place of the catalogue, or a whole-block passage, does not move", async () => {
  const rows: Array<[string, string, string]> = [
    ["a word in the middle of a paragraph", "Intro.\n\nSome words here.\n", "words"],
    ["a continuation line", "Intro.\n\nFirst line\nsecond words here.\n", "second"],
    ["a list item", "Intro.\n\n- one\n- Inner two\n", "Inner"],
    ["a footnote", "Text[^1].\n\n[^1]: Inner note here.\n", "Inner"],
    ["a nested admonition", "Intro.\n\n::::{note}\n:::{tip}\nInner text here.\n:::\n::::\n", "Inner"],
    ["a title word", "Intro.\n\n:::{admonition} Title two\nBody.\n:::\n", "Title"],
    ["a heading word", "Intro.\n\n## Title two\n", "Title"],
    ["a table cell", "Intro.\n\nName | Value\n--- | ---\nInner | 2\n", "Inner"],
  ];
  for (const [name, clean, word] of rows) {
    assert.deepEqual(await planMarkerRepair(await written(clean, offsetsOf(clean, word))), [], name);
  }
  // A passage around a whole block: start alone before it, end alone after it.
  const block = "Intro.\n\n```ts\nconst a = 1;\n```\n";
  assert.deepEqual(await planMarkerRepair(await written(block, offsetsOf(block, "const"))), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("an old start is repaired beside another thread's markers, each one moved to its own place", async () => {
  const second = { ...THREAD, id: "t_2", comments: [{ ...THREAD.comments[0]!, id: "c_2", body: "and this?" }] };
  const clean = "Intro.\n\nInner text here.\n\nMore words here.\n";
  const one = await written(clean, offsetsOf(clean, "Inner"));
  const placed = await planNewThread(one, offsetsOf(one, "More"), second);
  assert.ok("edits" in placed);
  const both = applyTextEdits(one, placed.edits);
  const S2 = "<!-- COMMENT:t_2:start -->";
  const old = both.replace(`${S}\n`, "").replace(`${S2}\n`, "").replace("Intro.", `Intro.${S}`).replace(" text here.", ` text here.${S2}`);
  assert.equal(await repair(old), both);
  assert.deepEqual(await planMarkerRepair(both), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S3
test("a marker is repaired beside thread blocks that hold one another", async () => {
  const clean = "...scanner output.\n\n## Title here\n\nText.\n\n<!-- COMMENT:t_8:thread\n<!-- COMMENT:t_9:thread\n-->\n";
  const fixed = await written(clean, words(3, TITLE, "Title", "here"));
  assert.equal(await repair(oldPlacement(fixed, "...scanner output.")), fixed);
});
