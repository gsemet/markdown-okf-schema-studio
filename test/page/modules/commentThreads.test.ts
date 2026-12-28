import * as assert from "node:assert/strict";
import { test } from "node:test";

import { COMMENT_CSS } from "../../../src/core/preview/styles/commentStyles";
import { sanitize } from "../../../src/page/modules/commentThreadData";
import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { FakeDocument, FakeElement, FakeText } from "./commentDom";
import { provideGlobalElement } from "./fakeDom";

function setup() {
  const document = new FakeDocument();
  const window = { innerWidth: 800, innerHeight: 600 };
  provideGlobalElement(FakeElement);
  const comments = installCommentThreads(document as never, window as never);
  return { document, comments };
}

const thread = (overrides: Record<string, unknown> = {}) => ({
  id: "t1",
  anchor: { line: 1, endLine: 1, quote: "needle", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: "c1", author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: "Why this?" }],
  ...overrides,
});

const marks = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-thread]");
const badges = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-badge]");

test("T42: the first occurrence of the quote is wrapped in a mark", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "a needle and another needle");
  comments.setThreads([thread()]);
  assert.equal(marks(document).length, 1);
  assert.equal(marks(document)[0].textContent, "needle");
  assert.equal(marks(document)[0].getAttribute("data-okf-comment-thread"), "t1");
  assert.equal(paragraph.textContent, "a needle and another needle");
  assert.equal(badges(document).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S5
test("T42: a quote that spans an element boundary gets a badge, not a mark", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "a nee");
  document.add("em", {}, paragraph, "dle b");
  comments.setThreads([thread()]);
  assert.equal(marks(document).length, 0);
  assert.equal(badges(document).length, 1);
  assert.equal(badges(document)[0].parentNode, paragraph);
  assert.equal(paragraph.textContent, "a needle b", "a badge adds no text");
  assert.equal(paragraph.getAttribute("data-okf-comment-badged"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S6
test("T42: code, math, mermaid, plantuml and the properties table are never wrapped", () => {
  const { document, comments } = setup();
  const pre = document.add("pre", { "data-line": "1" });
  document.add("code", {}, pre, "needle");
  const math = document.add("div", { "data-line": "2", class: "math-display" }, document.content, "needle");
  document.add("figure", { "data-line": "3", class: "myst-mermaid-figure" }, document.content, "needle");
  document.add("figure", { "data-line": "4", class: "myst-plantuml-figure" }, document.content, "needle");
  const properties = document.add("section", { "data-okf-properties": "", "data-line": "5" });
  document.add("td", {}, properties, "needle");
  comments.setThreads([1, 2, 3, 4, 5].map((line) => thread({
    id: `t${line}`, anchor: { line, endLine: line, quote: "needle", prefix: "", suffix: "" },
  })));
  assert.equal(marks(document).length, 0);
  assert.equal(pre.textContent, "needle");
  assert.equal(math.textContent, "needle");
  // The code block keeps its children: the badge sits after it.
  assert.equal(pre.childNodes.length, 1);
  assert.ok(badges(document).some((badge) => badge.previousSibling === pre));
});

test("a figure of a registered diagram kind is never wrapped either", () => {
  const { document, comments } = setup();
  document.add("figure", { "data-line": "1", class: "myst-diagram-figure myst-sketch-figure" }, document.content, "needle");
  comments.setThreads([thread({ id: "t1", anchor: { line: 1, endLine: 1, quote: "needle", prefix: "", suffix: "" } })]);
  assert.equal(marks(document).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S4
test("a figure and a paragraph of the line hold the same quote: the paragraph gets the mark", () => {
  const { document, comments } = setup();
  const lines = { "data-line": "1", "data-end-line": "6" };
  const figure = document.add("figure", { ...lines, class: "myst-mermaid-figure" }, document.content, "needle");
  const paragraph = document.add("p", lines, document.content, "needle");
  comments.setThreads([thread({ anchor: { line: 3, endLine: 3, quote: "needle", prefix: "", suffix: "" } })]);
  assert.equal(marks(document).length, 1);
  assert.equal(marks(document)[0].parentNode, paragraph);
  assert.equal(figure.childNodes.length, 1, "the figure keeps its one text node");
  assert.equal(badges(document).length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S1
test("T42: the block that covers the line is searched, not another with the same text", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "needle");
  const second = document.add("p", { "data-line": "3", "data-end-line": "4" }, document.content, "needle too");
  comments.setThreads([thread({ anchor: { line: 4, endLine: 4, quote: "needle", prefix: "", suffix: "" } })]);
  assert.equal(marks(document).length, 1);
  assert.equal(marks(document)[0].parentNode, second);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S7
test("T42: re-applying is idempotent and survives replaced content", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "a needle b");
  document.add("p", { "data-line": "3" }, document.content, "none here");
  comments.setThreads([thread(), thread({ id: "t2", anchor: { line: 3, endLine: 3, quote: "absent", prefix: "", suffix: "" } })]);
  const shape = () => `${marks(document).length}/${badges(document).length}/${document.content.textContent}`;
  const first = shape();
  comments.apply();
  comments.apply();
  assert.equal(shape(), first);
  assert.equal(first, "1/1/a needle bnone here");
  assert.equal(paragraph.childNodes.length, 3);
  // A content patch replaces the nodes: apply puts the threads back.
  document.content.textContent = "";
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  assert.equal(marks(document).length, 0);
  comments.apply();
  assert.equal(marks(document).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S3
test("T42: blocks inside an open editor are left alone (O10)", () => {
  const { document, comments } = setup();
  const editing = document.add("p", { "data-line": "1", "data-sphinx-preview-editing": "true" }, document.content, "a needle");
  const editor = document.add("div", { "data-sphinx-preview-block-editor": "true" });
  document.add("textarea", {}, editor, "needle");
  comments.setThreads([thread()]);
  assert.equal(marks(document).length, 0);
  assert.equal(badges(document).length, 0);
  assert.equal(editing.textContent, "a needle");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-001#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S4
test("T42: the popover shows author, date and bodies as text, never as HTML", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  const hostile = "<img src=x onerror=alert(1)><b>bold</b>";
  comments.setThreads([thread({
    resolved: true,
    comments: [
      { id: "c1", author: "<script>x</script>", createdAt: "2026-10-21T10:00:00Z", body: hostile },
      { id: "c2", author: "Bob", createdAt: "not a date <i>", body: "second" },
    ],
  })]);
  const mark = marks(document)[0];
  assert.equal(mark.getAttribute("data-okf-comment-resolved"), "true");
  const calls = mark.fire("click");
  assert.equal(calls.prevented, 1);
  assert.equal(calls.stopped, 1, "the click never reaches the handlers that edit or reveal the block");
  const popover = document.querySelector("[data-okf-comment-popover]");
  assert.ok(popover);
  assert.match(popover.textContent, /Resolved/u);
  assert.ok(popover.textContent.includes(hostile));
  assert.ok(popover.textContent.includes("<script>x</script>"));
  assert.ok(popover.textContent.includes("not a date <i>"));
  const elements = popover.descendants().map((element) => element.tagName.toLowerCase());
  assert.ok(!elements.includes("img") && !elements.includes("script") && !elements.includes("b") && !elements.includes("i"),
    `unexpected elements: ${elements}`);
  // Clicking again closes it; Escape closes it too.
  mark.fire("click");
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
  mark.fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"));
  document.fire("keydown", { key: "Escape", target: document });
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
});

test("T42: hostile ids and malformed threads are tolerated", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([null, 3, { id: 4 }, thread({ id: '"] , body {x' }), thread({ id: "t2", comments: "x" })]);
  assert.equal(marks(document).length, 1);
  assert.equal(comments.openThread('"] , body {x'), true);
  comments.setThreads("nope");
  assert.equal(marks(document).length, 0);
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
});

test("T42 r2: included content and blocks under a skipped ancestor are never chosen", () => {
  const { document, comments } = setup();
  const included = document.add("div", { "data-line": "1", "data-sphinx-preview-included": "true" }, document.content);
  const inner = document.add("p", { "data-line": "1" }, included, "needle in the other file");
  const own = document.add("p", { "data-line": "1", "data-end-line": "5" }, document.content, "needle here");
  const figure = document.add("figure", { "data-line": "7", class: "myst-mermaid-figure" });
  const inFigure = document.add("p", { "data-line": "7" }, figure, "needle");
  comments.setThreads([
    thread(),
    thread({ id: "t2", anchor: { line: 7, endLine: 7, quote: "needle", prefix: "", suffix: "" } }),
  ]);
  assert.equal(marks(document).length, 1);
  assert.equal(marks(document)[0].parentNode, own, "the real block wins over the included one");
  assert.equal(inner.textContent, "needle in the other file");
  assert.equal(inFigure.textContent, "needle");
  assert.equal(badges(document).every((badge) => badge.parentNode !== inFigure && badge.parentNode !== included), true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S2
test("T42 r2: a quote at index 0 leaves no empty text node and clear restores the structure", () => {
  const { document, comments } = setup();
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "needle and more");
  const em = document.add("em", {}, paragraph, "tail");
  const original = paragraph.childNodes.map((node) => (node as any).nodeValue ?? `<${(node as FakeElement).tagName}>`);
  comments.setThreads([thread()]);
  assert.ok(paragraph.childNodes.every((node) => !(node instanceof FakeText) || node.nodeValue !== ""), "no empty text node");
  assert.equal(paragraph.childNodes.length, 3);
  comments.setThreads([]);
  const restored = paragraph.childNodes.map((node) => (node as any).nodeValue ?? `<${(node as FakeElement).tagName}>`);
  assert.deepEqual(restored, original);
  assert.equal(paragraph.childNodes[1], em);
  // A mark in the middle also restores one text node.
  comments.setThreads([thread({ anchor: { line: 1, endLine: 1, quote: "and", prefix: "", suffix: "" } })]);
  comments.setThreads([]);
  assert.deepEqual(paragraph.childNodes.map((node) => (node as any).nodeValue ?? `<${(node as FakeElement).tagName}>`), original);
});

test("T42 r2: an open popover survives a re-apply while its thread exists", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  assert.ok(document.querySelector("[data-okf-comment-popover]"));
  comments.setThreads([thread()]);
  comments.apply();
  assert.ok(document.querySelector("[data-okf-comment-popover]"), "same thread: still open");
  comments.setThreads([thread({ id: "other" })]);
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null, "thread gone: closed");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S6
test("T42 r2: Escape stops propagation only when it closed a popover", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  assert.equal(document.fire("keydown", { key: "Escape", target: document }).stopped, 0);
  marks(document)[0].fire("click");
  assert.equal(document.fire("keydown", { key: "Escape", target: document }).stopped, 1);
});

function setupWithReply() {
  const document = new FakeDocument();
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const window = {
    innerWidth: 800, innerHeight: 600,
    setTimeout: (callback: () => void) => { timers.set(nextTimer, callback); return nextTimer++; },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const replies: Array<[string, string]> = [];
  const hooks = { reply: (threadId: string, body: string) => { replies.push([threadId, body]); } };
  provideGlobalElement(FakeElement);
  const comments = installCommentThreads(document as never, window as never, hooks as never);
  const fireTimers = () => { for (const [id, callback] of [...timers]) { timers.delete(id); callback(); } };
  return { document, comments, replies, fireTimers };
}

const popoverOf = (document: FakeDocument) => document.querySelector("[data-okf-comment-popover]")!;
const sendButton = (document: FakeDocument) =>
  popoverOf(document).querySelectorAll("button").find((candidate) => candidate.textContent === "Reply")!;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S12
test("T43: the popover has a reply box that posts the thread id and the trimmed body", () => {
  const { document, comments, replies } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread({ id: "<t&1>" })]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  assert.ok(input, "a reply box");
  document.fire("click", { target: sendButton(document) });
  assert.deepEqual(replies, [], "an empty reply is not sent");
  (input as any).value = "  Because it is.  ";
  document.fire("click", { target: sendButton(document) });
  assert.deepEqual(replies, [["<t&1>", "Because it is."]], "the id is sent as data, unchanged");
  assert.equal((input as any).value, "  Because it is.  ", "the text stays until the host answers");
  assert.equal(sendButton(document).getAttribute("disabled"), "true");
  document.fire("click", { target: sendButton(document) });
  assert.equal(replies.length, 1, "no second send while waiting");
  assert.equal(comments.result({ kind: "reply", threadId: "<t&1>", ok: true }), true);
  assert.equal((input as any).value, "", "ok empties the box");
  assert.equal(sendButton(document).hasAttribute("disabled"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S16
test("T43 r2: a refused reply keeps the text and shows the reason as text", () => {
  const { document, comments, replies } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  (input as any).value = "Keep me";
  document.fire("click", { target: sendButton(document) });
  assert.equal(comments.result({ kind: "reply", threadId: "other", ok: true }), false, "another thread's answer is ignored");
  assert.equal(comments.result({ kind: "reply", threadId: "t1", ok: false, reason: "<i>unsaved changes</i>" }), true);
  assert.equal((input as any).value, "Keep me");
  const alert = popoverOf(document).querySelector("[data-okf-comment-error]")!;
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, "<i>unsaved changes</i>");
  assert.equal(alert.childNodes.length, 1);
  document.fire("click", { target: sendButton(document) });
  assert.equal(replies.length, 2, "the reply can be sent again");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S15
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S16
test("T43 r2: no answer keeps the text, says so, and a late ok still empties the box", () => {
  const { document, comments, replies, fireTimers } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  (input as any).value = "Slow";
  document.fire("click", { target: sendButton(document) });
  fireTimers();
  assert.equal((input as any).value, "Slow");
  assert.match(popoverOf(document).querySelector("[data-okf-comment-error]")!.textContent, /No answer/u);
  assert.equal(sendButton(document).hasAttribute("disabled"), false);
  assert.equal(replies.length, 1);
  comments.result({ kind: "reply", threadId: "t1", ok: true });
  assert.equal((input as any).value, "");
  // Text typed after the send stays when the host accepts the reply.
  (input as any).value = "First";
  document.fire("click", { target: sendButton(document) });
  (input as any).value = "Next thought";
  comments.result({ kind: "reply", threadId: "t1", ok: true });
  assert.equal((input as any).value, "Next thought");
});

test("T43 r2: a reply draft survives the threads being posted again while the thread exists", () => {
  const { document, comments } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  (popoverOf(document).querySelector("textarea") as any).value = "Half typed";
  comments.setThreads([thread({ resolved: true })]);
  assert.equal((popoverOf(document).querySelector("textarea") as any).value, "Half typed");
  comments.setThreads([thread({ id: "other" })]);
  // A typed reply outlives its thread (REVIEW-085); without one the popover closes, as above.
  assert.equal((popoverOf(document).querySelector("textarea") as any).value, "Half typed", "thread gone: kept");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-error]")!.textContent,
    "This thread was removed. Your reply was not sent.");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S13
test("T43: Cmd/Ctrl+Enter sends a reply and keys typed in the reply box stay there", () => {
  const { document, comments, replies } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  (input as any).value = "ok";
  const plain = document.fire("keydown", { key: "a", target: input });
  assert.equal(plain.stopped, 1, "other handlers do not see typing");
  const send = document.fire("keydown", { key: "Enter", ctrlKey: true, target: input });
  assert.equal(send.stopped, 1);
  assert.deepEqual(replies, [["t1", "ok"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S11
test("T43: no reply box without a reply hook (read-only previews)", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const popover = document.querySelector("[data-okf-comment-popover]")!;
  assert.equal(popover.querySelector("textarea"), null);
  assert.equal(popover.querySelectorAll("button").length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S14
test("T43: a reply over 10000 characters is cut by the box and refused by the page", () => {
  const { document, comments, replies } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  assert.equal(input.getAttribute("maxlength"), "10000");
  (input as any).value = "x".repeat(10_001);
  document.fire("click", { target: sendButton(document) });
  assert.deepEqual(replies, []);
  (input as any).value = "x".repeat(10_000);
  document.fire("click", { target: sendButton(document) });
  assert.deepEqual(replies, [["t1", "x".repeat(10_000)]]);
});

// ---- T44: resolve, delete, orphaned threads ----

function setupWithActions() {
  const document = new FakeDocument();
  const timers = new Map<number, () => void>();
  const delays: number[] = [];
  let nextTimer = 1;
  const window = {
    innerWidth: 800, innerHeight: 600,
    setTimeout: (callback: () => void, delay: number) => { delays.push(delay); timers.set(nextTimer, callback); return nextTimer++; },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const calls: Array<[string, ...unknown[]]> = [];
  const hooks = {
    reply: (threadId: string, body: string) => { calls.push(["reply", threadId, body]); },
    resolve: (threadId: string, resolved: boolean) => { calls.push(["resolve", threadId, resolved]); },
    remove: (threadId: string) => { calls.push(["delete", threadId]); },
  };
  provideGlobalElement(FakeElement);
  const comments = installCommentThreads(document as never, window as never, hooks as never);
  const fireTimers = () => { for (const [id, callback] of [...timers]) { timers.delete(id); callback(); } };
  return { document, comments, calls, fireTimers, delays };
}

const press = (document: FakeDocument, selector: string) => {
  const target = document.querySelector(selector);
  assert.ok(target, `${selector} exists`);
  document.fire("click", { target });
};
const orphanBox = (document: FakeDocument) => document.querySelector("[data-okf-orphans]");
const orphanItems = (document: FakeDocument) => document.querySelectorAll("[data-okf-comment-orphan]");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S1
test("T44: Resolve sends the flag, waits for ok, and the mark changes style after the re-post", () => {
  const { document, comments, calls } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const resolveButton = () => popoverOf(document).querySelector("[data-okf-comment-resolve]")!;
  assert.equal(resolveButton().textContent, "Resolve");
  press(document, "[data-okf-comment-resolve]");
  assert.deepEqual(calls, [["resolve", "t1", true]]);
  assert.equal(resolveButton().getAttribute("disabled"), "true", "no second send while waiting");
  assert.equal(marks(document)[0].hasAttribute("data-okf-comment-resolved"), false, "no success assumed before ok");
  assert.equal(comments.result({ kind: "resolve", threadId: "t1", ok: true }), true);
  comments.setThreads([thread({ resolved: true })]);
  assert.equal(marks(document)[0].getAttribute("data-okf-comment-resolved"), "true");
  assert.equal(resolveButton().textContent, "Reopen", "the open popover now offers Reopen");
  press(document, "[data-okf-comment-resolve]");
  assert.deepEqual(calls[1], ["resolve", "t1", false]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S3
test("T44: a refused resolve shows the reason as text in an alert and can be retried", () => {
  const { document, comments, calls, fireTimers } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  press(document, "[data-okf-comment-resolve]");
  assert.equal(comments.result({ kind: "resolve", threadId: "other", ok: true }), false);
  assert.equal(comments.result({ kind: "resolve", threadId: "t1", ok: false, reason: "<b>no write</b>" }), true);
  const alert = popoverOf(document).querySelector("[data-okf-comment-action-error]")!;
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, "<b>no write</b>");
  assert.equal(alert.childNodes.length, 1);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-resolve]")!.hasAttribute("disabled"), false);
  press(document, "[data-okf-comment-resolve]");
  assert.equal(calls.length, 2);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-action-error]"), null, "the error goes while retrying");
  fireTimers();
  assert.match(popoverOf(document).querySelector("[data-okf-comment-action-error]")!.textContent, /No answer/u);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-resolve]")!.hasAttribute("disabled"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S2
test("T44: Delete asks inside the popover first; No cancels, Yes sends and waits for ok", () => {
  const { document, comments, calls } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  press(document, "[data-okf-comment-delete]");
  assert.deepEqual(calls, [], "the first press only asks");
  const confirm = popoverOf(document).querySelector("[data-okf-comment-confirm]")!;
  assert.match(confirm.textContent, /Delete thread\?/u);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-delete]"), null, "Delete is replaced by the question");
  press(document, "[data-okf-comment-delete-no]");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-confirm]"), null);
  assert.ok(popoverOf(document).querySelector("[data-okf-comment-delete]"));
  assert.deepEqual(calls, []);
  press(document, "[data-okf-comment-delete]");
  press(document, "[data-okf-comment-delete-yes]");
  assert.deepEqual(calls, [["delete", "t1"]]);
  assert.equal(marks(document).length, 1, "the thread stays until the host re-posts the list");
  press(document, "[data-okf-comment-delete-yes]");
  assert.equal(calls.length, 1, "no second send while waiting");
  comments.result({ kind: "delete", threadId: "t1", ok: true });
  comments.setThreads([]);
  assert.equal(marks(document).length, 0);
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S3
test("T44: a refused delete keeps the thread, shows the reason and returns to the buttons", () => {
  const { document, comments } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  press(document, "[data-okf-comment-delete]");
  press(document, "[data-okf-comment-delete-yes]");
  comments.result({ kind: "delete", threadId: "t1", ok: false, reason: "the comments file is read-only" });
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-action-error]")!.textContent, "the comments file is read-only");
  assert.ok(popoverOf(document).querySelector("[data-okf-comment-delete]"), "Delete is offered again");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-confirm]"), null);
  assert.equal(marks(document).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S2
test("T44: the pending question survives the threads being posted again", () => {
  const { document, comments } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  press(document, "[data-okf-comment-delete]");
  comments.setThreads([thread()]);
  assert.ok(popoverOf(document).querySelector("[data-okf-comment-confirm]"));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S2
test("T44: Escape closes the popover and forgets the question", () => {
  const { document, comments } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  press(document, "[data-okf-comment-delete]");
  document.fire("keydown", { key: "Escape" });
  marks(document)[0].fire("click");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-confirm]"), null);
  // A press outside the popover that asks closes it too.
  press(document, "[data-okf-comment-delete]");
  document.fire("pointerdown", { target: document.content.childNodes[0] });
  assert.equal(popoverOf(document), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S7
test("CR 174: the trace names what closed an open popover, and a re-apply that keeps it is silent", () => {
  const document = new FakeDocument();
  provideGlobalElement(FakeElement);
  const traced: Array<[string, string]> = [];
  const comments = installCommentThreads(document as never, { innerWidth: 800, innerHeight: 600 } as never,
    undefined, (event, detail) => { traced.push([event, detail]); });
  const paragraph = document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  comments.setThreads([thread({ resolved: true })]);
  assert.ok(popoverOf(document), "the popover stays open across a re-apply");
  assert.deepEqual(traced, [], "nothing closed it");
  comments.setThreads([]);
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  comments.setThreads([thread({ id: "t2" })]);
  marks(document)[0].fire("click");
  paragraph.fire("pointerdown");
  marks(document)[0].fire("click");
  document.fire("keydown", { key: "Escape" });
  assert.deepEqual(traced, [
    ["comment popover closed", "re-apply without threads, thread t1"],
    ["comment popover closed", "re-apply without the thread, thread t1, 1 thread(s)"],
    ["comment popover closed", "pointerdown outside on p, thread t2"],
    ["comment popover closed", "Escape, thread t2"],
  ]);
  marks(document)[0].fire("click");
  marks(document)[0].fire("click");
  comments.close();
  assert.deepEqual(traced.slice(4), [["comment popover closed", "toggled, thread t2"]], "a closed popover records nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S1
test("CR 186: the popover stays open through a reply and a resolve in the host's order, with no close traced", () => {
  // The review-threads stress scenario: the host posts the threads, then its answer; a content
  // update re-applies the threads in between. On the same page nothing here closes the popover.
  const document = new FakeDocument();
  provideGlobalElement(FakeElement);
  const traced: Array<[string, string]> = [];
  const calls: unknown[][] = [];
  const window = { innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined };
  const comments = installCommentThreads(document as never, window as never, {
    reply: (threadId: string, body: string) => { calls.push(["reply", threadId, body]); },
    resolve: (threadId: string, resolved: boolean) => { calls.push(["resolve", threadId, resolved]); },
  } as never, (event, detail) => { traced.push([event, detail]); });
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  (popoverOf(document).querySelector("textarea") as any).value = "Added.";
  press(document, "[data-okf-comment-reply-send]");
  const second = { id: "c2", author: "Ada", createdAt: "2026-10-21T11:00:00Z", body: "Added." };
  const replied = thread({ comments: [...thread().comments, second] });
  comments.setThreads([replied]);
  const resolveButton = () => popoverOf(document).querySelector("[data-okf-comment-resolve]")!;
  assert.equal(resolveButton().getAttribute("disabled"), "true", "Resolve waits for the reply's answer");
  comments.result({ kind: "reply", threadId: "t1", ok: true });
  assert.equal(resolveButton().hasAttribute("disabled"), false);
  press(document, "[data-okf-comment-resolve]");
  comments.apply();
  comments.setThreads([{ ...replied, resolved: true }]);
  comments.apply();
  comments.result({ kind: "resolve", threadId: "t1", ok: true });
  assert.deepEqual(calls, [["reply", "t1", "Added."], ["resolve", "t1", true]]);
  assert.equal(popoverOf(document).querySelectorAll("[data-okf-comment-entry]").length, 2);
  assert.equal(resolveButton().textContent, "Reopen");
  assert.equal(resolveButton().hasAttribute("disabled"), false);
  assert.deepEqual(traced, [], "no close on the way");
});

test("T44: without resolve and delete hooks (read-only) the popover has neither button", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-resolve]"), null);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-delete]"), null);
  const reply = setupWithReply();
  reply.document.add("p", { "data-line": "1" }, reply.document.content, "a needle b");
  reply.comments.setThreads([thread()]);
  marks(reply.document)[0].fire("click");
  assert.equal(popoverOf(reply.document).querySelector("[data-okf-comment-resolve]"), null, "hooks decide, not the reply hook");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S1
test("T44: a thread with no block at its line and no quote anywhere goes to the Orphaned comments box", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "plain text");
  comments.setThreads([
    thread({ id: "gone", anchor: { line: 40, endLine: 40, quote: "<i>vanished</i>", prefix: "", suffix: "" } }),
    thread({ id: "kept", anchor: { line: 1, endLine: 1, quote: "plain", prefix: "", suffix: "" } }),
  ]);
  const box = orphanBox(document)!;
  assert.ok(box, "the box exists");
  assert.match(box.textContent, /Orphaned comments/u);
  const items = orphanItems(document);
  assert.deepEqual(items.map((item) => item.getAttribute("data-okf-comment-orphan")), ["gone"]);
  assert.match(items[0].textContent, /<i>vanished<\/i>/u, "the quote is shown as text");
  assert.equal(items[0].querySelector("i"), null);
  assert.equal(marks(document).length, 1, "the placed thread is not orphaned");
  assert.equal(badges(document).length, 0);
});

test("T44: the box lives outside the content, after it, and is re-created after content is replaced", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "plain");
  comments.setThreads([thread({ id: "gone", anchor: { line: 9, endLine: 9, quote: "lost", prefix: "", suffix: "" } })]);
  const box = orphanBox(document)!;
  assert.equal(box.closest("main"), null, "not inside the patched content");
  assert.equal(box.parentNode, document.body);
  assert.equal(document.body.childNodes.indexOf(box), document.body.childNodes.indexOf(document.content) + 1, "right after the content");
  // A patch replaces the content children and may drop anything else; apply() rebuilds the box.
  document.content.textContent = "";
  document.body.removeChild(box);
  document.add("p", { "data-line": "1" }, document.content, "new text");
  comments.apply();
  assert.equal(document.querySelectorAll("[data-okf-orphans]").length, 1);
  comments.apply();
  assert.equal(document.querySelectorAll("[data-okf-orphans]").length, 1, "no duplicate box");
  assert.equal(document.content.querySelectorAll("[data-okf-orphans]").length, 0);
});

const movedThread = (quote: string) => thread({ anchor: { line: 1, endLine: 1, quote, prefix: "", suffix: "" } });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S7
test("T44 r2: a long quote that occurs once elsewhere is placed, not orphaned", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "3", "data-end-line": "3" }, document.content, "move along, the unique needle phrase here");
  comments.setThreads([movedThread("unique needle phrase")]);
  assert.equal(marks(document).length, 1);
  assert.equal(marks(document)[0].textContent, "unique needle phrase");
  assert.equal(orphanBox(document), null, "no box when nothing is orphaned");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S7
test("T44 r2: a quote repeated elsewhere is orphaned, not marked on the first copy", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "3", "data-end-line": "3" }, document.content, "a repeated phrase here");
  document.add("p", { "data-line": "5", "data-end-line": "5" }, document.content, "again a repeated phrase there");
  comments.setThreads([movedThread("repeated phrase")]);
  assert.equal(marks(document).length, 0);
  assert.equal(orphanItems(document).length, 1);
  assert.equal(document.content.querySelectorAll("mark").length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S7
test("T44 r2: a short quote is orphaned even when it occurs once elsewhere", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "3", "data-end-line": "3" }, document.content, "move along, needle here");
  comments.setThreads([movedThread("needle")]);
  assert.equal(marks(document).length, 0);
  assert.equal(orphanItems(document).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-018#S3
test("T44 r2: a pending reply disables Resolve and Delete, and a pending resolve disables Reply", () => {
  const { document, comments, calls } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  (popoverOf(document).querySelector("textarea") as any).value = "Typed";
  document.fire("click", { target: sendButton(document) });
  assert.deepEqual(calls, [["reply", "t1", "Typed"]]);
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-resolve]")!.getAttribute("disabled"), "true");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-delete]")!.getAttribute("disabled"), "true");
  press(document, "[data-okf-comment-resolve]");
  press(document, "[data-okf-comment-delete]");
  assert.equal(calls.length, 1, "nothing else is sent while the reply is in flight");
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-confirm]"), null);
  comments.result({ kind: "reply", threadId: "t1", ok: true });
  assert.equal(popoverOf(document).querySelector("[data-okf-comment-resolve]")!.hasAttribute("disabled"), false);
  press(document, "[data-okf-comment-resolve]");
  (popoverOf(document).querySelector("textarea") as any).value = "Second";
  assert.equal(sendButton(document).getAttribute("disabled"), "true");
  document.fire("click", { target: sendButton(document) });
  assert.equal(calls.length, 2, "no reply while a resolve is in flight");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S4
test("T44: the box goes away when the orphan is resolved away, and its entries open the popover", () => {
  const { document, comments, calls } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "text");
  comments.setThreads([thread({ id: "gone", resolved: true, anchor: { line: 9, endLine: 9, quote: "lost", prefix: "", suffix: "" } })]);
  const item = orphanItems(document)[0];
  assert.equal(item.getAttribute("data-okf-comment-resolved"), "true", "resolved orphans are styled");
  item.fire("click");
  assert.ok(popoverOf(document), "an orphan opens the popover (resolve and delete stay possible)");
  assert.deepEqual(calls, [], "a click on the entry only opens the popover");
  press(document, "[data-okf-comment-resolve]");
  assert.deepEqual(calls, [["resolve", "gone", false]]);
  comments.setThreads([]);
  assert.equal(orphanBox(document), null);
  assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S4
test("T44: orphans are never reported to the host as changes (the page only displays them)", () => {
  const { document, comments, calls } = setupWithActions();
  comments.setThreads([thread({ anchor: { line: 7, endLine: 7, quote: "lost", prefix: "", suffix: "" } })]);
  comments.apply();
  assert.deepEqual(calls, []);
});

// ---- T45: the page trusts the host's re-anchoring verdict ----

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S6
test("T45: orphaned true goes to the box even when the quote is on the page", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([{ ...thread(), orphaned: true }]);
  assert.equal(marks(document).length, 0);
  assert.equal(badges(document).length, 0);
  assert.deepEqual(orphanItems(document).map((item) => item.getAttribute("data-okf-comment-orphan")), ["t1"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S7
test("T45: orphaned false trusts the host lines and does not search the quote elsewhere", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a long unique needle phrase here");
  const moved = { anchor: { line: 40, endLine: 40, quote: "long unique needle phrase", prefix: "", suffix: "" } };
  comments.setThreads([{ ...thread(moved), orphaned: false }]);
  assert.equal(marks(document).length, 0, "no placement by the page quote search");
  assert.equal(orphanItems(document).length, 1);
  // Without the verdict the T44 fallback still places a long unique quote.
  comments.setThreads([thread(moved)]);
  assert.equal(marks(document).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S6
test("T45: orphaned false with a block at the line places the thread as before", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([{ ...thread(), orphaned: false }]);
  assert.equal(marks(document).length, 1);
  assert.equal(orphanItems(document).length, 0);
  // The same quote in another block: only the block of the line is searched.
  const other = document.add("p", { "data-line": "3" }, document.content, "another needle");
  comments.setThreads([{ ...thread(), orphaned: false }]);
  assert.equal(marks(document).length, 1);
  assert.notEqual(marks(document)[0].parentNode, other);
});

// Comments hidden by the toolbar Comments button or by the preview.showComments setting.
const HIDDEN_BY = [["data-sphinx-preview-comments", "off", "on"], ["data-okf-show-comments", "false", "true"]] as const;

/** A highlight, a badge (quote across an element boundary) and an orphan entry. */
function setupAllMarks() {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  const split = document.add("p", { "data-line": "2" }, document.content, "a nee");
  document.add("em", {}, split, "dle b");
  comments.setThreads([
    thread({ id: "mark" }),
    thread({ id: "badge", anchor: { line: 2, endLine: 2, quote: "needle", prefix: "", suffix: "" } }),
    thread({ id: "orphan", anchor: { line: 40, endLine: 40, quote: "gone", prefix: "", suffix: "" } }),
  ]);
  const holders = [marks(document)[0], badges(document)[0], orphanItems(document)[0]];
  assert.equal(holders.filter(Boolean).length, 3, "a highlight, a badge and an orphan entry");
  return { document, comments, holders };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-010#S2
test("comments hidden: a click, Enter or Space on a highlight, badge or orphan entry opens nothing and is not swallowed", () => {
  for (const [name, off] of HIDDEN_BY) {
    const { document, comments, holders } = setupAllMarks();
    document.setAttribute(name, off);
    comments.visibilityChanged();
    for (const holder of holders) {
      const label = `${name}=${off}, ${holder.tagName} ${holder.attrs.keys().next().value}`;
      for (const [type, event] of [["click", {}], ["dblclick", {}], ["keydown", { key: "Enter" }], ["keydown", { key: " " }]] as const) {
        const calls = holder.fire(type, event);
        assert.deepEqual(calls, { prevented: 0, stopped: 0 }, `${label}: ${type} ${JSON.stringify(event)} reaches the other handlers`);
        assert.equal(document.querySelector("[data-okf-comment-popover]"), null, `${label}: ${type} opens no popover`);
      }
    }
    assert.equal(comments.openThread("mark"), false, `${name}=${off}: the page opens no thread either`);
    assert.equal(document.querySelector("[data-okf-comment-popover]"), null);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S8
test("comments hidden: highlights leave the Tab order and come back when comments are shown", () => {
  const focusable = (mark: FakeElement) => ["tabindex", "role", "aria-haspopup"].map((name) => mark.getAttribute(name));
  for (const [name, off, on] of HIDDEN_BY) {
    const { document, comments } = setupAllMarks();
    assert.deepEqual(focusable(marks(document)[0]), ["0", "button", "dialog"]);
    document.setAttribute(name, off);
    comments.visibilityChanged();
    assert.deepEqual(focusable(marks(document)[0]), [null, null, null], `${name}=${off}: the highlight is plain text`);
    // Threads posted again while hidden (a new thread, a render) stay out of the Tab order.
    comments.apply();
    assert.deepEqual(focusable(marks(document)[0]), [null, null, null], `${name}=${off}: still plain text after a re-apply`);
    document.setAttribute(name, on);
    comments.visibilityChanged();
    assert.deepEqual(focusable(marks(document)[0]), ["0", "button", "dialog"], `${name}=${on}: back in the Tab order`);
    const calls = marks(document)[0].fire("click");
    assert.deepEqual(calls, { prevented: 1, stopped: 1 });
    assert.ok(document.querySelector("[data-okf-comment-popover]"), "a shown highlight opens its popover again");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-027#S9
test("comments hidden: an open popover closes and does not come back with the threads or with Show", () => {
  for (const [name, off, on] of HIDDEN_BY) {
    const { document, comments } = setupAllMarks();
    marks(document)[0].fire("click");
    assert.ok(document.querySelector("[data-okf-comment-popover]"));
    document.setAttribute(name, off);
    comments.visibilityChanged();
    assert.equal(document.querySelector("[data-okf-comment-popover]"), null, `${name}=${off}: the popover closed`);
    comments.apply();
    assert.equal(document.querySelector("[data-okf-comment-popover]"), null, `${name}=${off}: not reopened by a re-apply`);
    document.setAttribute(name, on);
    comments.visibilityChanged();
    assert.equal(document.querySelector("[data-okf-comment-popover]"), null, `${name}=${on}: Show opens nothing by itself`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S7
test("a thread reply and a resolve (the path of delete too) each wait 15 seconds for the host's answer", () => {
  const { document, comments, calls, delays } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  (input as any).value = "Later";
  document.fire("click", { target: sendButton(document) });
  assert.equal(comments.result({ kind: "reply", threadId: "t1", ok: true }), true);
  press(document, "[data-okf-comment-resolve]");
  assert.deepEqual(calls.map((call) => call[0]), ["reply", "resolve"]);
  const answerDelays = delays.filter((delay) => delay > 0);
  assert.deepEqual(answerDelays, [15000, 15000], "one 15 s answer timer per sent action");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S17
test("CR 618: undo and redo keys in the reply box run one native command and stay in the box", () => {
  const { document, comments, replies } = setupWithReply();
  document.add("p", { "data-line": "1" }, document.content, "a needle b");
  comments.setThreads([thread()]);
  marks(document)[0].fire("click");
  const input = popoverOf(document).querySelector("textarea")!;
  const commands: string[] = [];
  (document as any).execCommand = (command: string) => { commands.push(command); return true; };
  const undo = document.fire("keydown", { key: "z", ctrlKey: true, target: input });
  const redo = document.fire("keydown", { key: "y", ctrlKey: true, target: input });
  assert.deepEqual(commands, ["undo", "redo"]);
  assert.deepEqual([undo.prevented, undo.stopped, redo.prevented, redo.stopped], [1, 1, 1, 1]);
  assert.deepEqual(replies, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-009#S8
test("a resolved thread is drawn resolved on its highlight, badge and orphan entry; an open one is not", () => {
  const { document, comments } = setup();
  document.add("p", { "data-line": "1" }, document.content, "a needle here");
  document.add("p", { "data-line": "3" }, document.content, "no quote here");
  document.add("p", { "data-line": "5" }, document.content, "another needle");
  const at = (line: number, quote: string) => ({ line, endLine: line, quote, prefix: "", suffix: "" });
  comments.setThreads([
    thread({ id: "done", resolved: true, anchor: at(1, "needle") }),
    thread({ id: "done-badge", resolved: true, anchor: at(3, "absent") }),
    thread({ id: "done-orphan", resolved: true, orphaned: true, anchor: at(9, "lost") }),
    thread({ id: "open", anchor: at(5, "needle") }),
    thread({ id: "open-badge", anchor: at(3, "also absent") }),
    thread({ id: "open-orphan", orphaned: true, anchor: at(9, "lost too") }),
  ]);
  const drawn = (element: FakeElement) => element.getAttribute("data-okf-comment-resolved") ?? "open";
  assert.deepEqual(marks(document).map((mark) => [mark.getAttribute("data-okf-comment-thread"), drawn(mark)]),
    [["done", "true"], ["open", "open"]]);
  const named = (name: string) => (element: FakeElement) => [element.getAttribute(name), drawn(element)];
  assert.deepEqual(badges(document).map(named("data-okf-comment-badge")), [["done-badge", "true"], ["open-badge", "open"]]);
  assert.deepEqual(orphanItems(document).map(named("data-okf-comment-orphan")),
    [["done-orphan", "true"], ["open-orphan", "open"]]);
  assert.match(orphanItems(document)[0].textContent, /, resolved\)$/u);
  assert.doesNotMatch(orphanItems(document)[1].textContent, /resolved/u);
  // The stylesheet draws a resolved highlight and badge differently from an open one.
  assert.match(COMMENT_CSS, /mark\[data-okf-comment-thread\]\[data-okf-comment-resolved="true"\] \{\s*background: transparent;\s*text-decoration: underline dotted;/u);
  assert.match(COMMENT_CSS, /button\[data-okf-comment-badge\]\[data-okf-comment-resolved="true"\] \{\s*opacity: 0\.4;/u);
  // The orphaned comments entry says it in words and has no style of its own.
  assert.doesNotMatch(COMMENT_CSS, /data-okf-(comment-)?orphan[^{},]*data-okf-comment-resolved/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S11
test("the page takes only the well-formed threads of the message, each under its own key", () => {
  const { document, comments, calls } = setupWithActions();
  document.add("p", { "data-line": "1" }, document.content, "a needle and a pin");
  const at = (quote: string) => ({ line: 1, endLine: 1, quote, prefix: "", suffix: "" });
  comments.setThreads([thread()]);
  assert.equal(marks(document).length, 1);
  comments.setThreads("nope");
  assert.equal(marks(document).length, 0, "not a list: no thread is kept");

  // Two threads with one id: an entry each, and the actions on both name that id.
  comments.setThreads([thread({ id: "dup", anchor: at("needle") }), thread({ id: "dup", anchor: at("pin") })]);
  assert.equal(new Set(marks(document).map((mark) => mark.getAttribute("data-okf-comment-thread"))).size, 2);
  for (const index of [0, 1]) {
    marks(document)[index].fire("click");
    press(document, "[data-okf-comment-resolve]");
    comments.result({ kind: "resolve", threadId: "dup", ok: true });
  }
  assert.deepEqual(calls, [["resolve", "dup", true], ["resolve", "dup", true]]);

  const bad = [
    null, thread({ id: "" }), thread({ id: 4 }), thread({ anchor: { ...at("x"), line: 0 } }),
    thread({ anchor: { ...at("x"), line: 1.5 } }), thread({ comments: "x" }),
  ];
  assert.deepEqual(sanitize([...bad, thread({ id: "good" })]).map((value) => value.id), ["good"]);
  const many = sanitize(Array.from({ length: 1001 }, (_, index) => thread({ id: `t${index}` })));
  assert.deepEqual([many.length, many.at(-1)!.id], [1000, "t999"]);
  const entry = { id: "c", author: "a", createdAt: "d", body: "b" };
  const talkative = sanitize([thread({ comments: Array.from({ length: 201 }, (_, index) => ({ ...entry, id: `c${index}` })) })]);
  assert.deepEqual([talkative[0].comments.length, talkative[0].comments.at(-1)!.id], [200, "c199"]);
  const [odd] = sanitize([thread({ comments: [{ id: "c", author: 7, createdAt: null, body: "x".repeat(10001) }] })]);
  assert.deepEqual([odd.comments[0].author, odd.comments[0].createdAt], ["", ""]);
  assert.equal(odd.comments[0].body, "x".repeat(10000));
});
