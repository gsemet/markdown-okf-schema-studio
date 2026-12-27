import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  formatThreadDate,
  isThreadSource,
  newThreadSnippet,
  parseThreadBody,
  threadDeleteRange,
  threadReplyEdit,
} from "../../../src/core/comments/inlineThread";
import { trimBlankEnd, trimLineFeedEnd } from "../../../src/core/comments/trimEnds";
import { seededTexts, within } from "../../shared/hostileInputs";

const BODY = [
  " THREAD",
  "User 1 (2026-10-16 10:47):",
  "  this comment is a text",
  "  that can span across several lines",
  "User 2 (2026-10-16 10:52):",
  "  this a response.",
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S3
test("a thread body is read as messages with author, date and text", () => {
  assert.deepEqual(parseThreadBody(BODY), [
    { author: "User 1", date: "2026-10-16 10:47", text: "this comment is a text\nthat can span across several lines" },
    { author: "User 2", date: "2026-10-16 10:52", text: "this a response." },
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S2
test("CRLF line ends and trailing spaces or tabs do not change the messages", () => {
  const crlf = BODY.replace(/\n/gu, " \t\r\n");
  assert.deepEqual(parseThreadBody(crlf), parseThreadBody(BODY));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S4
test("blank lines inside a message are kept, and a tab indent is accepted", () => {
  const messages = parseThreadBody("THREAD\nAda (2026-01-02 03:04):\n\tfirst\n\n  second\n");
  assert.equal(messages?.[0].text, "first\n\nsecond");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S5
test("what is not a thread is refused", () => {
  assert.equal(parseThreadBody("THREADS\nA (2026-01-02 03:04):\n  x"), undefined);
  assert.equal(parseThreadBody("TODO THREAD"), undefined);
  assert.equal(parseThreadBody("THREAD"), undefined, "no message");
  assert.equal(parseThreadBody("THREAD\nstray text\nA (2026-01-02 03:04):\n  x"), undefined);
  assert.equal(parseThreadBody("THREAD\nA (2026-1-2 3:04):\n  x"), undefined, "date format");
});

test("the date is written in local time as YYYY-MM-DD HH:MM", () => {
  assert.equal(formatThreadDate(new Date(2026, 0, 5, 9, 7)), "2026-01-05 09:07");
});

test("a new thread snippet holds the header and an indented caret line", () => {
  const snippet = newThreadSnippet("Ada", "2026-10-16 10:47");
  assert.equal(snippet.text, "<!-- THREAD\nAda (2026-10-16 10:47):\n  \n-->");
  assert.equal(snippet.text.slice(0, snippet.caret).endsWith("):\n  "), true);
});

const LINES = ["<!-- THREAD", "Ada (2026-10-16 10:47):", "  hello", "-->"];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S1
test("a reply goes above the closing marker and nothing else changes", () => {
  const edit = threadReplyEdit(LINES, "Bob", "2026-10-17 08:00", "hi\nthere");
  assert.deepEqual(edit, {
    fromLine: 3,
    lineCount: 1,
    lines: ["Bob (2026-10-17 08:00):", "  hi", "  there", "-->"],
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S2
test("a reply keeps the indentation and the text after the closing marker", () => {
  const edit = threadReplyEdit(["  <!-- THREAD", "Ada (2026-10-16 10:47):", "  hello", "  --> "], "Bob", "2026-10-17 08:00", "x");
  assert.deepEqual(edit?.lines, ["Bob (2026-10-17 08:00):", "  x", "  --> "]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S4
test("a thread closed on the last message line is split before the reply", () => {
  const edit = threadReplyEdit(["<!-- THREAD", "Ada (2026-10-16 10:47):", "  hello -->"], "Bob", "2026-10-17 08:00", "x");
  assert.deepEqual(edit?.lines, ["  hello", "Bob (2026-10-17 08:00):", "  x", "-->"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S5
test("a reply cannot close the comment early, and an empty reply or a non-thread is refused", () => {
  const edit = threadReplyEdit(LINES, "Bob", "2026-10-17 08:00", "a --> b");
  assert.deepEqual(edit?.lines.slice(0, 2), ["Bob (2026-10-17 08:00):", "  a -- > b"]);
  assert.equal(threadReplyEdit(LINES, "Bob", "2026-10-17 08:00", "  \n "), undefined);
  assert.equal(threadReplyEdit(["<!-- note -->"], "Bob", "2026-10-17 08:00", "x"), undefined);
  assert.equal(isThreadSource(LINES), true);
  assert.equal(isThreadSource(["<!-- TODO x -->"]), false);
  assert.equal(isThreadSource([...LINES, "<!-- other -->"]), false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S3
test("an author is written on one line", () => {
  const edit = threadReplyEdit(LINES, "Ada\nLovelace\t", "2026-10-17 08:00", "x");
  assert.equal(edit?.lines[0], "Ada Lovelace (2026-10-17 08:00):");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-032#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-032#S2
test("deleting takes one surrounding blank line when both neighbours are blank", () => {
  assert.deepEqual(threadDeleteRange(4, "", ""), { fromOffset: 0, count: 5 });
  assert.deepEqual(threadDeleteRange(4, "text", ""), { fromOffset: 0, count: 4 });
  assert.deepEqual(threadDeleteRange(4, "", "text"), { fromOffset: 0, count: 4 });
  assert.deepEqual(threadDeleteRange(4, undefined, ""), { fromOffset: 0, count: 5 });
  assert.deepEqual(threadDeleteRange(4, "", undefined), { fromOffset: -1, count: 5 });
  assert.deepEqual(threadDeleteRange(4, undefined, undefined), { fromOffset: 0, count: 4 });
});

const HEAD = "THREAD\nAda (2026-10-16 10:47):\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S4
test("trailing spaces and tabs and trailing blank lines go, a trailing non-breaking space and inner blank lines stay", () => {
  const messages = parseThreadBody(`${HEAD}  one \t \n\n  two\u00a0\t\n\n\nBob (2026-10-16 10:52):\n  three\n`);
  assert.deepEqual(messages?.map((message) => message.text), ["one\n\ntwo\u00a0", "three"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S4
test("a message line with a very long run of spaces is read without waiting", () => {
  const spaces = " ".repeat(200_000);
  const messages = within(3_000, () => parseThreadBody(`${HEAD}  a${spaces}b`));
  assert.equal(messages?.[0]?.text, `a${spaces}b`);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S4
test("a message with a very long run of blank lines is read without waiting", () => {
  const messages = within(3_000, () => parseThreadBody(`${HEAD}  a\n${"\n".repeat(200_000)}  b`));
  assert.equal(messages?.[0]?.text, `a${"\n".repeat(200_001)}b`);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S4
test("a reply with a long run of spaces keeps its text", () => {
  const text = `a${" ".repeat(5_000)}b \t`;
  const edit = threadReplyEdit(LINES, "Bob", "2026-10-17 08:00", text);
  assert.deepEqual(edit?.lines, ["Bob (2026-10-17 08:00):", `  a${" ".repeat(5_000)}b`, "-->"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S4
test("a last line of the thread with a very long run of spaces is split before the reply, without waiting", () => {
  const spaces = " ".repeat(200_000);
  const lines = ["<!-- THREAD", "Ada (2026-10-16 10:47):", `  a${spaces}b -->`];
  const edit = within(3_000, () => threadReplyEdit(lines, "Bob", "2026-10-17 08:00", "x"));
  assert.deepEqual(edit, { fromLine: 2, lineCount: 1, lines: [`  a${spaces}b`, "Bob (2026-10-17 08:00):", "  x", "-->"] });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-029#S4
test("removing trailing spaces, tabs and line breaks gives what the former expressions gave", () => {
  const pieces = ["a", "-->", " ", "  ", "\t", "\n", "\r\n", "\r", "\u00a0", "\u2003", "\u2028"];
  let blankEnds = 0;
  let lineEnds = 0;
  for (const value of seededTexts(pieces, 5_000, 7)) {
    const withoutBlanks = value.replace(/[ \t]+$/u, "");
    const withoutLineFeeds = value.replace(/\n+$/u, "");
    assert.equal(trimBlankEnd(value), withoutBlanks, JSON.stringify(value));
    assert.equal(trimLineFeedEnd(value), withoutLineFeeds, JSON.stringify(value));
    if (withoutBlanks !== value) blankEnds += 1;
    if (withoutLineFeeds !== value) lineEnds += 1;
  }
  assert.ok(blankEnds > 1_000 && lineEnds > 500, `only ${blankEnds} blank ends and ${lineEnds} line ends`);
});
