/**
 * The threads written in the Markdown file, in the page (requirements REVIEW-227 and REVIEW-028):
 * each is highlighted between its two marker elements, never found by a quote, and an orphaned one
 * is listed with its reason and the same actions.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { FakeDocument, FakeElement } from "./commentDom";
import { provideGlobalElement } from "./fakeDom";

const SENTENCE = "Say it twice.";

function setup() {
  const document = new FakeDocument();
  const sent: unknown[][] = [];
  provideGlobalElement(FakeElement);
  const window = { innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined };
  const comments = installCommentThreads(document as never, window as never, {
    reply: (...args) => { sent.push(["reply", ...args]); },
    resolve: (...args) => { sent.push(["resolve", ...args]); },
    remove: (...args) => { sent.push(["delete", ...args]); },
  });
  return { document, comments, sent };
}

/** A thread of the document as the host posts it: lines, no quote. */
const thread = (overrides: Record<string, unknown> = {}) => ({
  id: "t_1",
  source: "document",
  orphaned: false,
  anchor: { line: 1, endLine: 1, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-03T10:00:00Z",
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T10:00:00Z", body: "Why this?" }],
  ...overrides,
});

const text = (document: FakeDocument, parent: FakeElement, value: string): void => {
  parent.appendChild(document.createTextNode(value));
};
const marker = (document: FakeDocument, parent: FakeElement, end: "start" | "end", id = "t_1"): void => {
  document.add("span", { [`data-okf-comment-${end}`]: id, hidden: "" }, parent);
};
const marks = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-thread]");
const badges = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-badge]");
const orphans = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-orphan]");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("of the same sentence written twice only the one between the markers is highlighted", () => {
  const { document, comments } = setup();
  const first = document.add("p", { "data-line": "1" }, document.content, SENTENCE);
  const second = document.add("p", { "data-line": "3" }, document.content);
  marker(document, second, "start");
  text(document, second, SENTENCE);
  marker(document, second, "end");

  comments.setThreads([thread({ anchor: { line: 3, endLine: 3, quote: "", prefix: "", suffix: "" } })]);

  assert.deepEqual(marks(document).map((mark) => [mark.parentNode, mark.textContent]), [[second, SENTENCE]]);
  assert.equal(first.textContent, SENTENCE);
  assert.equal(badges(document).length + orphans(document).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
test("a thread of the document over two blocks is highlighted in both, from marker to marker", () => {
  const { document, comments } = setup();
  const first = document.add("p", { "data-line": "1" }, document.content, "Before ");
  marker(document, first, "start");
  text(document, first, "one end.");
  const second = document.add("p", { "data-line": "3" }, document.content, "Second ");
  marker(document, second, "end");
  text(document, second, "after.");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 3, quote: "", prefix: "", suffix: "" } })]);

  // The white space at either end of the passage is never highlighted (SwRS-MDOKFSTUDIO-REVIEW-226#S1).
  assert.deepEqual(marks(document).map((mark) => mark.textContent), ["one end.", "Second"]);
  assert.equal(first.textContent + second.textContent, "Before one end.Second after.");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S3
test("markers around only a code block put the badge on it, the thread not orphaned", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  const code = document.add("pre", { "data-line": "3", "data-end-line": "5" }, document.content, "run it");
  marker(document, document.content, "end");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 6, quote: "", prefix: "", suffix: "" } })]);

  assert.equal(marks(document).length, 0);
  assert.equal(orphans(document).length, 0);
  assert.deepEqual(badges(document).map((badge) => badge.previousSibling), [code]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-028#S2
test("an orphaned thread of the document shows its reason and offers the same actions", () => {
  const { document, comments, sent } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content);
  marker(document, paragraph, "start");
  text(document, paragraph, SENTENCE);

  comments.setThreads([thread({ orphaned: true, reason: "the end marker is missing" })]);

  assert.equal(marks(document).length + badges(document).length, 0, "never attached elsewhere");
  const [entry] = orphans(document);
  assert.equal(entry!.querySelector("[data-okf-orphan-quote]")!.textContent, "the end marker is missing");
  assert.equal(entry!.querySelector("[data-okf-orphan-meta]")!.textContent, "Ada: Why this? (1 comment)");
  assert.deepEqual(sent, [], "nothing is sent for showing it");

  entry!.fire("click");
  const popover = document.querySelector("[data-okf-comment-popover]")!;
  assert.deepEqual(
    popover.querySelectorAll("button").map((button) => button.textContent).filter((label) => label !== ""),
    ["Resolve", "Delete", "Reply"],
  );
  popover.querySelector("[data-okf-comment-resolve]")!.fire("click");
  assert.deepEqual(sent, [["resolve", "t_1", true]]);
});

test("two thread blocks with one ID get an entry each, and an action names the ID they have", () => {
  const { document, comments, sent } = setup();
  const reason = "another thread block uses this ID";
  comments.setThreads([thread({ orphaned: true, reason }), thread({ orphaned: true, reason, resolved: true })]);

  const entries = orphans(document);
  assert.equal(entries.length, 2);
  entries[1]!.fire("click");
  document.querySelector("[data-okf-comment-resolve]")!.fire("click");
  assert.deepEqual(sent, [["resolve", "t_1", false]]);
});

test("a marker element does not turn the quote of a comments file thread into a badge", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "a nee");
  marker(document, paragraph, "start", "t_other");
  text(document, paragraph, "dle here");

  comments.setThreads([thread({
    id: "t_json", source: "json", orphaned: false,
    anchor: { line: 1, endLine: 1, quote: "needle", prefix: "", suffix: "" },
  })]);

  assert.deepEqual(marks(document).map((mark) => mark.textContent), ["nee", "dle"]);
  assert.equal(badges(document).length, 0);
});

const MARKED = ["data-okf-comment-thread", "data-okf-comment-resolved", "tabindex", "role", "aria-haspopup"];
const markedWith = (element: FakeElement): Array<string | null> => MARKED.map((name) => element.getAttribute(name));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S1
test("an image between the markers takes the highlight itself, opens the thread, and loses it with the thread", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content);
  document.add("img", { src: "before.png" }, paragraph);
  marker(document, paragraph, "start");
  const image = document.add("img", { src: "a.png", alt: "alt" }, paragraph);
  marker(document, paragraph, "end");
  document.add("img", { src: "after.png" }, paragraph);

  comments.setThreads([thread()]);

  assert.deepEqual(marks(document), [image], "only the image of the passage, never wrapped");
  assert.equal(image.parentNode, paragraph);
  assert.deepEqual(markedWith(image), ["t_1", null, "0", "button", "dialog"]);
  assert.equal(badges(document).length + orphans(document).length, 0);

  image.fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"), "the image opens its thread");

  comments.setThreads([thread({ resolved: true })]);
  assert.equal(image.getAttribute("data-okf-comment-resolved"), "true");

  comments.setThreads([]);
  assert.deepEqual(markedWith(image), [null, null, null, null, null]);
  assert.equal(image.parentNode, paragraph);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
test("text and a linked image of one passage are highlighted together; two threads on one image take one", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content);
  marker(document, paragraph, "start", "t_1");
  marker(document, paragraph, "start", "t_2");
  text(document, paragraph, "see ");
  const link = document.add("a", { href: "b.md" }, paragraph);
  const image = document.add("img", { src: "a.png" }, link);
  marker(document, paragraph, "end", "t_1");
  marker(document, paragraph, "end", "t_2");

  comments.setThreads([thread(), thread({ id: "t_2" })]);

  assert.deepEqual(marks(document).map((mark) => [mark.tagName, mark.getAttribute("data-okf-comment-thread")]), [
    ["mark", "t_1"],
    ["img", "t_1"],
  ]);
  assert.equal(image.parentNode, link);
});
