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

function setup(selected?: () => FakeElement | undefined) {
  const document = new FakeDocument();
  const sent: unknown[][] = [];
  provideGlobalElement(FakeElement);
  // `selected` is where text is selected, when it is: the selection the page reads at a click.
  const window = {
    innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined,
    getSelection: () => {
      const at = selected?.();
      return { isCollapsed: at === undefined, rangeCount: at ? 1 : 0, getRangeAt: () => ({ commonAncestorContainer: at }) };
    },
  };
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

const MARKED = ["data-okf-comment-thread", "data-okf-comment-resolved", "tabindex", "role", "aria-haspopup"];
const markedWith = (element: FakeElement): Array<string | null> => MARKED.map((name) => element.getAttribute(name));

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a thread of the document over two blocks is highlighted in both, from marker to marker", () => {
  const { document, comments } = setup();
  const first = document.add("p", { "data-line": "1" }, document.content, "Before ");
  marker(document, first, "start");
  text(document, first, "one end.");
  const second = document.add("p", { "data-line": "3" }, document.content, "Second ");
  marker(document, second, "end");
  text(document, second, "after.");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 3, quote: "", prefix: "", suffix: "" } })]);

  // The white space at either end of the passage is never highlighted (SwRS-MDOKFSTUDIO-REVIEW-046#S1).
  assert.deepEqual(marks(document).map((mark) => mark.textContent), ["one end.", "Second"]);
  assert.equal(first.textContent + second.textContent, "Before one end.Second after.");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("the controls of edit mode between the markers are never highlighted", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  document.add("p", { "data-line": "4" }, document.content, SENTENCE);
  const bar = document.add("div", { class: "sphinx-preview-insert-point" }, document.content);
  for (const label of ["+", "\u2191", "\u2193", "\u00d7"]) document.add("button", { type: "button" }, bar, label);
  marker(document, document.content, "end");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 8, quote: "", prefix: "", suffix: "" } })]);

  assert.deepEqual(marks(document).map((mark) => mark.textContent), [SENTENCE]);
});

/** A code block as the preview renders it: the `data-line` is on the `code` inside the `pre`, never on the `pre`. */
const codeBlock = (document: FakeDocument, parent: FakeElement, attrs: Record<string, string> = {}) => {
  const pre = document.add("pre", { tabindex: "0", ...attrs }, parent);
  const code = document.add("code", { "data-line": "3", "data-end-line": "5" }, pre, "run it");
  return { pre, code };
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
// The earlier test of this name built the code block as a bare `pre` that carried `data-line`, which the
// renderer never writes (it is on the `code` inside): the thread was orphaned on the page but not here.
test("markers around only a code block frame it and put the badge below it, the thread not orphaned", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  const { pre } = codeBlock(document, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 6, quote: "", prefix: "", suffix: "" } })]);

  assert.deepEqual(marks(document), [pre], "the block takes the highlight itself, no text is wrapped");
  assert.deepEqual(markedWith(pre), ["t_1", null, "0", "button", "dialog"]);
  assert.equal(orphans(document).length, 0);
  assert.deepEqual(badges(document).map((badge) => badge.previousSibling), [pre]);

  pre.fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"), "pressing the block opens its thread");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S3
test("markers around only a diagram show the badge on it and frame nothing", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  const diagram = document.add("div", { "data-line": "3", "data-end-line": "5", class: "mermaid" }, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread({ anchor: { line: 1, endLine: 6, quote: "", prefix: "", suffix: "" } })]);

  assert.equal(marks(document).length + orphans(document).length, 0);
  assert.deepEqual(badges(document).map((badge) => badge.parentNode), [diagram], "a diagram holds its badge");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
test("the frame of a code block leaves with its thread, and the block keeps its tab stop and its text", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  const { pre, code } = codeBlock(document, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread({ resolved: true })]);
  assert.deepEqual(markedWith(pre), ["t_1", "true", "0", "button", "dialog"]);

  comments.setThreads([]);
  // A code block is a tab stop of its own (it can be copied): only what the thread added goes.
  assert.deepEqual(markedWith(pre), [null, null, "0", null, null]);
  assert.equal(badges(document).length, 0);
  assert.equal(code.textContent, "run it");
  assert.equal(pre.parentNode, document.content);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
test("of two threads around one code block the one whose start marker comes first frames it, the other gets a badge", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start", "t_1");
  marker(document, document.content, "start", "t_2");
  const { pre } = codeBlock(document, document.content);
  marker(document, document.content, "end", "t_2");
  marker(document, document.content, "end", "t_1");

  comments.setThreads([thread(), thread({ id: "t_2" })]);
  assert.deepEqual(marks(document).map((mark) => [mark, mark.getAttribute("data-okf-comment-thread")]), [[pre, "t_1"]]);
  assert.deepEqual(badges(document).map((badge) => badge.getAttribute("data-okf-comment-badge")).sort(), ["t_1", "t_2"]);

  // A change of the second thread alone leaves the block with the first.
  comments.setThreads([thread(), thread({ id: "t_2", resolved: true })]);
  assert.deepEqual(marks(document).map((mark) => [mark, mark.getAttribute("data-okf-comment-thread")]), [[pre, "t_1"]]);

  // The thread that framed it goes: the block passes to the other one, which keeps its badge.
  comments.setThreads([thread({ id: "t_2" })]);
  assert.deepEqual(marks(document).map((mark) => [mark, mark.getAttribute("data-okf-comment-thread")]), [[pre, "t_2"]]);
  assert.deepEqual(badges(document).map((badge) => badge.getAttribute("data-okf-comment-badge")), ["t_2"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
test("text and a code block between the markers are highlighted together, with no badge", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content);
  marker(document, paragraph, "start");
  text(document, paragraph, "see this");
  const { pre } = codeBlock(document, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread()]);

  assert.deepEqual(marks(document).map((mark) => mark.tagName), ["mark", "pre"]);
  assert.ok(marks(document).includes(pre));
  assert.equal(badges(document).length + orphans(document).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-060#S3
test("a code target whose block rank is gone puts the badge below the first code block there is", () => {
  const { document, comments } = setup();
  marker(document, document.content, "start");
  const { pre } = codeBlock(document, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread({ target: { kind: "code", block: 2 }, targetNotFound: true })]);

  assert.equal(marks(document).length + orphans(document).length, 0, "the block is not framed");
  assert.deepEqual(badges(document).map((badge) => badge.previousSibling), [pre]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S7
test("with the comments hidden a framed code block stays a tab stop and no click opens its thread", () => {
  const { document, comments } = setup();
  document.setAttribute("data-sphinx-preview-comments", "off");
  marker(document, document.content, "start");
  const { pre } = codeBlock(document, document.content);
  marker(document, document.content, "end");

  comments.setThreads([thread()]);

  assert.deepEqual(markedWith(pre), ["t_1", null, "0", null, null], "no role and no popup, the tab stop is the block's own");
  pre.fire("click");
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S8
test("a click that ends a selection inside the framed code block neither opens nor closes its popover", () => {
  let at: FakeElement | undefined;
  const { document, comments } = setup(() => at);
  marker(document, document.content, "start");
  const { pre, code } = codeBlock(document, document.content);
  marker(document, document.content, "end");
  comments.setThreads([thread()]);

  at = code;
  pre.fire("click");
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null, "a selection is not a press");

  at = undefined;
  pre.fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"), "a plain click opens it");

  at = code;
  pre.fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"), "the click that ends a selection keeps it open");

  at = undefined;
  pre.fire("click");
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null, "a plain click closes it");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S2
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S1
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S2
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
