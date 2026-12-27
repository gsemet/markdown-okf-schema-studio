import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  createDocumentIndex,
  lineChangesOf,
  reanchor,
  reanchorThreads,
  shiftThreadLines,
  toLineChanges,
} from "../../../src/core/comments/anchoring";
import type { CommentThread } from "../../../src/core/comments/commentModel";
import { within } from "../../shared/hostileInputs";

const thread = (
  id: string,
  anchor: Partial<CommentThread["anchor"]> & { line: number },
): CommentThread => ({
  id,
  anchor: { endLine: anchor.line, quote: "", prefix: "", suffix: "", ...anchor },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "Why?" }],
});

const filler = (count: number, label = "filler"): string[] =>
  Array.from({ length: count }, (_, index) => `${label} line number ${index} with words`);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S2
test("T45: shiftThreadLines follows lines inserted and removed above", () => {
  const threads = [thread("a", { line: 10, endLine: 12, quote: "x" }), thread("b", { line: 3 })];
  const inserted = shiftThreadLines(threads, [{ startLine: 5, endLine: 5, insertedLineCount: 2 }]);
  assert.deepEqual(inserted.map((item) => [item.anchor.line, item.anchor.endLine]), [[12, 14], [3, 3]]);
  const removed = shiftThreadLines(threads, [{ startLine: 4, endLine: 6, insertedLineCount: 0 }]);
  assert.deepEqual(removed.map((item) => [item.anchor.line, item.anchor.endLine]), [[8, 10], [3, 3]]);
  assert.equal(removed[1], threads[1], "an unchanged thread keeps its identity");
  assert.equal(shiftThreadLines(threads, []), threads);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S3
test("T45: shiftThreadLines applies several changes of one event (multi-cursor, undo order)", () => {
  const threads = [thread("a", { line: 20 })];
  const changes = toLineChanges([
    { range: { start: { line: 1 }, end: { line: 1 } }, text: "a\nb\n" },
    { range: { start: { line: 9 }, end: { line: 9 } }, text: "c\r\nd\r\n" },
    { range: { start: { line: 14 }, end: { line: 16 } }, text: "" },
  ]);
  // +2 (line 2), +2 (line 10), -2 (lines 15-17): 20 -> 22
  assert.equal(shiftThreadLines(threads, changes)[0].anchor.line, 22);
  assert.equal(shiftThreadLines(threads, [...changes].reverse())[0].anchor.line, 22);
  // The reverse edit (undo) brings it back.
  const undo = toLineChanges([{ range: { start: { line: 1 }, end: { line: 3 } }, text: "" }]);
  assert.equal(shiftThreadLines(shiftThreadLines(threads, toLineChanges([
    { range: { start: { line: 1 }, end: { line: 1 } }, text: "a\nb\n" },
  ])), undo)[0].anchor.line, 20);
});

/** Where the thread on line `line` of `before` lies once one edit event replaced `[start, end, text]` offsets. */
function lineAfter(before: string, line: number, ...edits: Array<[number, number, string]>): number {
  const lineOf = (offset: number): number => before.slice(0, offset).split("\n").length - 1;
  const after = [...edits].sort((left, right) => right[0] - left[0])
    .reduce((text, [start, end, inserted]) => text.slice(0, start) + inserted + text.slice(end), before);
  const changes = edits.map(([start, end, text]) =>
    ({ start, length: end - start, startLine: lineOf(start), endLine: lineOf(end), text }));
  return shiftThreadLines([thread("a", { line })], lineChangesOf(changes, () => after))[0].anchor.line;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S9
test("lines typed or removed at the start of a thread's line move the thread with its text", () => {
  const text = "one\ntwo\nthree\nfour\n";
  // The thread is on "three" (line 3), which starts at offset 8.
  assert.equal(lineAfter(text, 3, [8, 8, "\n"]), 4, "Enter at the start of the line");
  assert.equal(lineAfter(text, 3, [8, 8, "new\n\n"]), 5, "lines pasted at the start of the line");
  assert.equal(lineAfter(text, 1, [0, 0, "new\n"]), 2, "a line typed before the first line");
  assert.equal(lineAfter(text, 3, [4, 8, ""]), 2, "the line above removed");
  assert.equal(lineAfter(text, 3, [0, 0, "a\n"], [8, 8, "b\n"]), 5, "one event with two insertions");
  assert.equal(lineAfter(text, 3, [13, 13, "\n"]), 3, "Enter at the end of the line");
  assert.equal(lineAfter(text, 3, [10, 10, "\n"]), 3, "Enter inside the line");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S4
test("T45: shiftThreadLines keeps endLine at or after line", () => {
  const shifted = shiftThreadLines([thread("a", { line: 5, endLine: 8 })],
    [{ startLine: 6, endLine: 12, insertedLineCount: 0 }]);
  assert.ok(shifted[0].anchor.endLine >= shifted[0].anchor.line);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S5
test("T45: a quote still inside its lines stays anchored", () => {
  const text = ["# Title", "", "The quick brown fox jumps.", "", "tail"].join("\n");
  const result = reanchor(text, thread("a", { line: 3, quote: "quick brown fox" }));
  assert.deepEqual(result, { state: "anchored", line: 3, endLine: 3 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
test("T45: lines inserted above move the thread to the new line", () => {
  const body = ["# Title", "", ...filler(5), "", "The quick brown fox jumps.", ""].join("\n");
  const result = reanchor(body, thread("a", { line: 3, quote: "quick brown fox" }));
  assert.deepEqual(result, { state: "moved", line: 9, endLine: 9 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S9
test("T45: a deleted quote orphans the thread and keeps its old line", () => {
  const text = ["# Title", "", "Something else entirely.", "", "More unrelated words."].join("\n");
  const result = reanchor(text, thread("a", { line: 3, endLine: 3, quote: "quick brown fox" }));
  assert.deepEqual(result, { state: "orphaned", line: 3, endLine: 3 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S5
test("T45: a long unique quote that moved far away is found", () => {
  const text = [...filler(300), "The quick brown fox jumps over.", ...filler(10)].join("\n");
  const result = reanchor(text, thread("a", { line: 4, quote: "quick brown fox jumps" }));
  assert.equal(result.state, "moved");
  assert.equal(result.line, 301);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S5
test("T45: a short quote is only found inside the +-50 line window", () => {
  const near = [...filler(20), "see the Fox here", ...filler(5)].join("\n");
  assert.equal(reanchor(near, thread("a", { line: 3, quote: "Fox" })).state, "moved");
  const far = [...filler(200), "see the Fox here", ...filler(5)].join("\n");
  assert.deepEqual(reanchor(far, thread("a", { line: 3, quote: "Fox" })), { state: "orphaned", line: 3, endLine: 3 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S3
test("T45: duplicate quotes are decided by prefix and suffix", () => {
  const text = [...filler(10), "Please fix the login flow soon.", ...filler(10),
    "Do not fix the login flow today.", ...filler(5)].join("\n");
  const second = reanchor(text, thread("a", { line: 2, quote: "fix the login flow", prefix: "Do not ", suffix: " today." }));
  assert.equal(second.state, "moved");
  assert.equal(second.line, 22);
  const first = reanchor(text, thread("b", { line: 30, quote: "fix the login flow", prefix: "Please ", suffix: " soon." }));
  assert.equal(first.state, "moved");
  assert.equal(first.line, 11);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S4
test("T45: duplicate quotes without usable context use proximity only inside the window", () => {
  const text = [...filler(10), "Please fix the login flow soon.", ...filler(200),
    "Do not fix the login flow today.", ...filler(5)].join("\n");
  // Old line 205: the second occurrence (line 212) is the only one inside the window.
  const close = reanchor(text, thread("a", { line: 205, quote: "fix the login flow" }));
  assert.equal(close.state, "moved");
  assert.equal(close.line, 212);
  // Old line 110: both occurrences are outside the window.
  assert.equal(reanchor(text, thread("b", { line: 110, quote: "fix the login flow" })).state, "orphaned");
  // Two candidates inside the window at the same distance: no guess.
  const equal = [...filler(10), "fix the login flow here", ...filler(19), "fix the login flow there", ...filler(5)].join("\n");
  assert.equal(reanchor(equal, thread("c", { line: 21, quote: "fix the login flow" })).state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S9
test("T45: markdown markup does not hide the quote", () => {
  const text = ["", "- see **the quick** brown [fox](https://example.com) now", ""].join("\n");
  const result = reanchor(text, thread("a", { line: 9, quote: "the quick brown fox now" }));
  assert.deepEqual(result, { state: "moved", line: 2, endLine: 2 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S8
test("T45: a quote that spans lines is found, and CRLF documents work", () => {
  const text = ["# T", "", "The quick brown", "fox jumps over", "the lazy dog.", ""].join("\r\n");
  const result = reanchor(text, thread("a", { line: 9, quote: "brown fox jumps over the lazy" }));
  assert.deepEqual(result, { state: "moved", line: 3, endLine: 5 });
  assert.equal(reanchor(text, thread("a", { line: 3, endLine: 5, quote: "brown fox jumps" })).state, "anchored");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S7
test("T45: text inside code fences and front matter is never a match", () => {
  const text = ["---", "title: the quick brown fox", "---", "", "```", "the quick brown fox", "```", "", "other"].join("\n");
  assert.equal(reanchor(text, thread("a", { line: 9, quote: "the quick brown fox" })).state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S1
test("T45: a small edit of the quote is followed by the fuzzy search", () => {
  const quote = "the scheduler retries the failed upload twice";
  const text = [...filler(30), "the scheduler retries the failed uploads twice", ...filler(5)].join("\n");
  const result = reanchor(text, thread("a", { line: 28, quote }));
  assert.equal(result.state, "moved");
  assert.equal(result.line, 31);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S2
test("T45: a quote that changed by more than 20 percent is orphaned, not guessed", () => {
  const quote = "the scheduler retries the failed upload twice";
  const text = [...filler(30), "the scheduler stops after the first problem", ...filler(5)].join("\n");
  assert.deepEqual(reanchor(text, thread("a", { line: 31, quote })), { state: "orphaned", line: 31, endLine: 31 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S6
test("T45: two fuzzy matches far apart are ambiguous and orphan the thread", () => {
  const text = [...filler(10), "the scheduler retries the failed uploads twice", ...filler(200),
    "the scheduler retries the failed uploaded twice", ...filler(5)].join("\n");
  const quote = "the scheduler retries the failed upload twice";
  assert.equal(reanchor(text, thread("a", { line: 100, quote })).state, "orphaned");
  const single = [...filler(10), "the scheduler retries the failed uploads twice", ...filler(200)].join("\n");
  assert.deepEqual(reanchor(single, thread("b", { line: 150, quote })), { state: "moved", line: 11, endLine: 11 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S3
test("T45: fuzzy search needs a candidate containing the rarest word", () => {
  // Every word of the quote is gone from the document, so there is no candidate at all.
  const text = [...filler(20), "completely different sentence about nothing relevant"].join("\n");
  assert.equal(reanchor(text, thread("a", { line: 5, quote: "zebra giraffe elephant antelope rhino" })).state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-019#S6
test("T45: a thread without quote stays where it is while the line exists", () => {
  const text = filler(5).join("\n");
  assert.equal(reanchor(text, thread("a", { line: 3 })).state, "anchored");
  assert.equal(reanchor(text, thread("a", { line: 30 })).state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S10
test("T45: reanchorThreads updates moved threads, keeps orphans untouched and loses nothing", () => {
  const text = [...filler(10), "The quick brown fox jumps.", "", "Second remark lives here."].join("\n");
  const threads = [
    thread("moved", { line: 2, quote: "quick brown fox" }),
    thread("orphan", { line: 4, endLine: 6, quote: "this text is gone for good" }),
    thread("same", { line: 13, quote: "Second remark lives" }),
  ];
  const outcome = reanchorThreads(text, threads);
  assert.equal(outcome.changed, true);
  assert.equal(outcome.threads.length, 3);
  const byId = new Map(outcome.threads.map((item) => [item.id, item]));
  assert.equal(byId.get("moved")!.anchor.line, 11);
  assert.deepEqual([byId.get("orphan")!.anchor.line, byId.get("orphan")!.anchor.endLine], [4, 6]);
  assert.equal(byId.get("same"), threads[2]);
  assert.deepEqual([...outcome.orphaned], ["orphan"]);
  assert.deepEqual(byId.get("orphan")!.comments, threads[1].comments);
  assert.equal(reanchorThreads(text, [threads[2]]).changed, false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S7
test("T45: the cost stays bounded for a large document and many fuzzy threads", () => {
  const lines = filler(20000);
  const text = lines.join("\n");
  const threads = Array.from({ length: 200 }, (_, index) =>
    thread(`t${index}`, { line: 10, quote: `${lines[index * 90]}x ${"filler ".repeat(40)}${index}` }));
  const outcome = within(5000, () => reanchorThreads(text, threads), "the bounded fuzzy search");
  assert.equal(outcome.threads.length, 200);
  assert.ok(createDocumentIndex(text) !== undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S3
test("the fuzzy search gives up on a common word, a short quote and a very long text", () => {
  const quote = "the scheduler retries the failed upload twice";
  const target = "the scheduler retries the failed uploads twice";
  // The thread is on a heading that shares no word with its quote.
  const state = (lines: string[], wanted = quote) =>
    reanchor(["# T", "", ...lines].join("\n"), thread("a", { line: 1, quote: wanted })).state;
  assert.equal(state([...filler(10), target]), "moved");
  const common = Array.from({ length: 21 }, () => "the scheduler retries the failed twice");
  assert.equal(state([...common, target]), "orphaned", "the rarest word occurs more than 20 times");
  assert.equal(state(["a big cach size limit"], "big cache size limit"), "moved");
  assert.equal(state(["a big cach"], "big cache"), "orphaned", "under 12 characters only an exact copy counts");
  assert.equal(state([...filler(70_000), target]), "orphaned", "over 2 million characters");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S8
test("a thread after the fuzzy budget is used up is not searched for again", () => {
  const long = `zanzibar ${Array.from({ length: 700 }, (_, index) => `absent${index}`).join(" ")}`;
  const text = ["# T", "", "zanzibar", "", ...filler(300), "the scheduler retries the failed uploads twice"].join("\n");
  const later = thread("later", { line: 1, quote: "the scheduler retries the failed upload twice" });
  const exact = thread("exact", { line: 1, quote: "the failed uploads twice" });
  assert.deepEqual([...reanchorThreads(text, [later]).orphaned], [], "alone it is found by the fuzzy search");
  const outcome = reanchorThreads(text, [thread("spender", { line: 1, quote: long }), later, exact]);
  assert.deepEqual([...outcome.orphaned], ["spender", "later"]);
  assert.equal(outcome.threads[2].anchor.line, 305, "an exact place is still found");
});

// ---- T45 r2 ----

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S6
test("T45r2: text that renders differently from its source stays anchored at the original line", () => {
  const cases: Array<[string, string]> = [
    ["As shown in {cite}`smith2020` the result holds.", "As shown in Smith, 2020 the result holds."],
    ["See {ref}`install-label` now.", "Installation"],
    ["Tom &amp; Jerry went home.", "Tom & Jerry went home."],
    ["A claim[^1] here.", "A claim1 here."],
    ["Text <!-- TODO fix --> after.", "Text after."],
    ["Press {kbd}`Ctrl` to continue.", "Press Ctrl to continue."],
    ["Read the *docs* and [the guide](https://example.com/x) first.", "Read the docs and the guide first."],
    ["Use `code` &lt;here&gt; please.", "Use code <here> please."],
  ];
  for (const [source, quote] of cases) {
    const text = ["# T", "", source, "", "tail"].join("\n");
    const result = reanchor(text, thread("a", { line: 3, quote }));
    assert.deepEqual(result, { state: "anchored", line: 3, endLine: 3 }, `${source} / ${quote}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S13
test("T45r2: a quote that resembles the old lines (60 % of its words, in order) is not orphaned", () => {
  const text = ["# T", "", "The scheduler stops after a first problem happens.", ""].join("\n");
  const kept = reanchor(text, thread("a", { line: 3, quote: "The scheduler stops after the first problem" }));
  assert.equal(kept.state, "anchored");
  const gone = reanchor(text, thread("b", { line: 3, quote: "Completely different words about nothing" }));
  assert.equal(gone.state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S12
test("T45r2: a short quote never re-attaches when the surroundings disagree", () => {
  const text = [...filler(2), "unrelated words here", ...filler(3), "## Overview", ...filler(2)].join("\n");
  const result = reanchor(text, thread("a", { line: 3, quote: "Overview", prefix: "Intro: ", suffix: "of the product" }));
  assert.deepEqual(result, { state: "orphaned", line: 3, endLine: 3 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S12
test("T45r2: several copies and no context match is no move", () => {
  const text = [...filler(10), "Please fix the login flow soon.", ...filler(5), "Do not fix the login flow today.", ...filler(3)].join("\n");
  const result = reanchor(text, thread("a", { line: 18, quote: "fix the login flow", prefix: "Warning: ", suffix: "Never." }));
  assert.equal(result.state, "orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S3
test("T45r2: a copy in the old lines that does not fit the context yields to the copy that does", () => {
  // Copy A moved onto the old lines of copy B (lines inserted above A by an external change).
  const text = [...filler(20), "Intro: fix the login flow here.", ...filler(3), "Between fix the login flow today.", ...filler(2)].join("\n");
  const result = reanchor(text, thread("a", { line: 21, quote: "fix the login flow", prefix: "Between ", suffix: " today." }));
  assert.equal(result.state, "moved");
  assert.equal(result.line, 25);
  // Without a second copy the old lines keep the thread even if the context changed.
  const single = [...filler(20), "Intro: fix the login flow here.", ...filler(2)].join("\n");
  assert.equal(reanchor(single, thread("b", { line: 21, quote: "fix the login flow", prefix: "Between ", suffix: " today." })).state, "anchored");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-020#S11
test("T45r2: the old lines are checked before the candidate cap", () => {
  const many = Array.from({ length: 300 }, () => "x item x").join("\n");
  const text = `${many}\nlast item here`;
  const result = reanchor(text, thread("a", { line: 301, quote: "item" }));
  assert.deepEqual(result, { state: "anchored", line: 301, endLine: 301 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-021#S4
test("T45r2: fuzzy matches must agree on numbers and negations", () => {
  const withText = (sentence: string) => [...filler(30), sentence, ...filler(5)].join("\n");
  const negated = reanchor(withText("You should not enable the cache for every request now."),
    thread("a", { line: 3, quote: "You should enable the cache for every request now." }));
  assert.equal(negated.state, "orphaned");
  const number = reanchor(withText("The timeout is set to 30 seconds by default for each call."),
    thread("b", { line: 3, quote: "The timeout is set to 300 seconds by default for each call." }));
  assert.equal(number.state, "orphaned");
  const typo = reanchor(withText("The timeout is set to 300 seconds by defaults for each call."),
    thread("c", { line: 3, quote: "The timeout is set to 300 seconds by default for each call." }));
  assert.equal(typo.state, "moved");
});
