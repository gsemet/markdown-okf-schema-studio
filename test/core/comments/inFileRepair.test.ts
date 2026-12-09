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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-235#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-235#S2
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
  const shown = await written("Intro.\n\nShown text.\n\n## Title here\n", words(5, TITLE, "Title", "here"));
  quiet.push(["shown text before the heading", oldPlacement(shown, "Intro.")]);
  // The thread's end is before the heading's text: no passage begins in it.
  quiet.push(["an end before the heading", oldPlacement(await written("Intro.\n\n## Title here\n", words(3, TITLE, "Title")), "Intro.")
    .replace("<!-- COMMENT:t_1:end -->", "")
    .replace("Intro.", "Intro.<!-- COMMENT:t_1:end -->")]);
  for (const [name, source] of quiet) {
    assert.deepEqual(await planMarkerRepair(source), [], name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-235#S1
test("a repair deletes the marker comment alone and inserts it unchanged", async () => {
  const first = await written("Intro.\n\n## Title here\n", words(3, TITLE, "Title", "here"));
  const old = oldPlacement(first, "Intro.");
  const edits = await planMarkerRepair(old);
  assert.deepEqual(edits.map((edit) => edit.text), ["", S]);
  assert.equal(edits[0]!.start, old.indexOf(S));
  assert.equal(edits[0]!.end, old.indexOf(S) + S.length);
  assert.equal(edits[1]!.start, edits[1]!.end);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-235#S1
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
  // A start alone on its own line was never written by the old planner: left as written, both threads still read.
  const apart = old.replace(`${S}${S2}`, `${S}\n${S2}`);
  assert.deepEqual(await planMarkerRepair(apart), []);
  assert.deepEqual((await readThreadSource(apart)).threads.map((thread) => thread.id).sort(), ["t_1", "t_2"]);
});
