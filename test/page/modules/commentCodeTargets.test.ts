/**
 * The review threads on a passage of a code block, in the page (requirements REVIEW-239 and
 * REVIEW-240): the passage is highlighted inside the code, whose text stays as it is, and a passage
 * that is no longer there shows as a badge on its block that says so.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { FakeDocument, FakeElement } from "./commentDom";
import { provideGlobalElement } from "./fakeDom";

const NOT_FOUND = "Target not found: the commented passage is no longer in this code block.";

function setup() {
  const document = new FakeDocument();
  provideGlobalElement(FakeElement);
  const window = { innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined };
  const comments = installCommentThreads(document as never, window as never, {});
  const marker = (parent: FakeElement, end: "start" | "end", id = "t_1"): void => {
    document.add("span", { [`data-okf-comment-${end}`]: id, hidden: "" }, parent);
  };
  /** A Shiki code block: one span per line, each token in its own span. */
  const codeBlock = (parent: FakeElement, ...lines: string[][]) => {
    const pre = document.add("pre", {}, parent);
    const code = document.add("code", { "data-line": "3" }, pre);
    for (const tokens of lines) {
      const line = document.add("span", { class: "myst-code-line" }, code);
      for (const token of tokens) document.add("span", {}, line, token);
      line.appendChild(document.createTextNode("\n"));
    }
    return { pre, code };
  };
  const marks = () => document.querySelectorAll("[data-okf-comment-thread]");
  const badges = () => document.querySelectorAll("[data-okf-comment-badge]");
  const popover = () => document.querySelector("[data-okf-comment-popover]");
  const open = (holder: FakeElement) => document.fire("click", { target: holder });
  return { document, comments, marker, codeBlock, marks, badges, popover, open };
}

/** A thread of the document with a code target, as the host posts it. */
const thread = (target: Record<string, unknown>, overrides: Record<string, unknown> = {}) => ({
  id: "t_1",
  source: "document",
  orphaned: false,
  anchor: { line: 1, endLine: 9, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-10T10:00:00Z",
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-10T10:00:00Z", body: "Why this?" }],
  target: { kind: "code", block: 1, ...target },
  ...overrides,
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-239#S1
test("the passage is highlighted across token spans and lines, and the code reads as before", () => {
  const { document, comments, marker, codeBlock, marks, badges, popover, open } = setup();
  marker(document.content, "start");
  const { code } = codeBlock(document.content, ["const", " first = 1;"], ["const", " second = 2;"]);
  marker(document.content, "end");
  const before = code.textContent;
  const from = before.indexOf("first");
  const to = before.indexOf(" second");

  comments.setThreads([thread({ from, to })]);

  assert.equal(marks().map((mark) => mark.textContent).join(""), "first = 1;\nconst");
  assert.equal(code.textContent, before);
  assert.equal(badges().length, 0);
  open(marks()[0]!);
  assert.ok(popover()!.textContent.includes("Why this?"));
  assert.ok(!popover()!.textContent.includes(NOT_FOUND));

  comments.setThreads([]);
  assert.equal(marks().length, 0);
  assert.equal(code.textContent, before);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-239#S2
test("in a container only the passage of the code block of its rank is highlighted", () => {
  const { document, comments, marker, codeBlock, marks, badges } = setup();
  marker(document.content, "start");
  const aside = document.add("aside", { "data-line": "1", "data-end-line": "9" });
  document.add("p", { "data-line": "2" }, aside, "same text");
  const first = codeBlock(aside, ["same text"]);
  const second = codeBlock(aside, ["same text"]);
  marker(document.content, "end");

  comments.setThreads([thread({ block: 2, from: 0, to: 4 })]);

  assert.deepEqual(marks().map((mark) => mark.textContent), ["same"]);
  assert.ok(marks()[0]!.parentNode!.parentNode!.parentNode === second.code);
  assert.ok(marks()[0]!.parentNode!.parentNode!.parentNode !== first.code);
  assert.equal(badges().length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-240#S2
test("a passage that is not found shows a badge on its code block that says so, and no orphan", () => {
  const { document, comments, marker, codeBlock, marks, badges, popover, open } = setup();
  marker(document.content, "start");
  const aside = document.add("aside", { "data-line": "1", "data-end-line": "9" });
  const { pre } = codeBlock(aside, ["changed"]);
  marker(document.content, "end");

  comments.setThreads([thread({}, { targetNotFound: true })]);

  assert.equal(marks().length, 0);
  assert.equal(badges().length, 1);
  assert.equal(badges()[0]!.parentNode, aside, "beside the code block, not on the container");
  assert.equal(pre.nextSibling, badges()[0]);
  assert.equal(document.querySelectorAll("[data-okf-comment-orphan]").length, 0);
  open(badges()[0]!);
  assert.equal(popover()!.querySelector("[data-okf-comment-target]")!.textContent, NOT_FOUND);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-240#S3
test("a thread whose code block is gone badges the whole block between its markers", () => {
  const { document, comments, marker, badges, popover, open } = setup();
  const p = document.add("p", { "data-line": "1" });
  marker(p, "start");
  p.appendChild(document.createTextNode("No code any more."));
  marker(p, "end");

  comments.setThreads([thread({}, { targetNotFound: true, anchor: { line: 1, endLine: 1, quote: "", prefix: "", suffix: "" } })]);

  assert.equal(badges().length, 1);
  assert.equal(badges()[0]!.parentNode, p);
  open(badges()[0]!);
  assert.ok(popover()!.textContent.includes(NOT_FOUND));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-239#S3
test("a passage an earlier thread highlights entirely gets a plain badge on the code block", () => {
  const { document, comments, marker, codeBlock, marks, badges, popover, open } = setup();
  marker(document.content, "start", "t_1");
  marker(document.content, "start", "t_2");
  codeBlock(document.content, ["const a = 1;"]);
  marker(document.content, "end", "t_1");
  marker(document.content, "end", "t_2");

  comments.setThreads([thread({ from: 0, to: 12 }), thread({ from: 6, to: 7 }, { id: "t_2" })]);

  assert.deepEqual(marks().map((mark) => mark.textContent), ["const a = 1;"]);
  assert.equal(badges().length, 1);
  open(badges()[0]!);
  assert.ok(!popover()!.textContent.includes(NOT_FOUND));
});
