/**
 * Moving the target of a comment on a code block in the page (requirements REVIEW-241 and
 * REVIEW-242): the grips at both ends of the highlight of the open thread, and the "Set target"
 * button of a selection in a code block.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { COMMENT_REVIEW_POPOVER_CSS } from "../../../src/core/preview/styles/reviewCommentStyles";
import { draggedPassage } from "../../../src/page/modules/codeRetarget";
import { installCommentCompose } from "../../../src/page/modules/commentCompose";
import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import { FakeDocument, FakeElement, FakeNode, FakeText, provideGlobalElement } from "./fakeDom";

interface Sent { threadId: string; target: any }

const textNodes = (node: FakeNode): FakeText[] => (node instanceof FakeText
  ? [node] : (node as FakeElement).childNodes.flatMap(textNodes));

/** The text node and offset of a character offset of `code`, as the page holds it now. */
const caretIn = (code: FakeElement, offset: number): { offsetNode: FakeText; offset: number } => {
  let at = offset;
  const nodes = textNodes(code);
  for (const node of nodes) {
    if (at < node.nodeValue.length) return { offsetNode: node, offset: at };
    at -= node.nodeValue.length;
  }
  const last = nodes.at(-1)!;
  return { offsetNode: last, offset: last.nodeValue.length };
};

function setup() {
  const document = new FakeDocument();
  provideGlobalElement(FakeElement);
  // The fake document is its own <html>: the visibility of comments is read from it.
  (document as any).documentElement = document;
  (document as any).getElementById = (id: string) => (id === "sphinx-myst-preview-content" ? document.content : null);
  // The character under the pointer of the next move.
  let pointed: { code: FakeElement; offset: number } | undefined;
  (document as any).caretPositionFromPoint = () => (pointed ? caretIn(pointed.code, pointed.offset) : null);
  let selection: any;
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let nextTimer = 1;
  const frames: Array<() => void> = [];
  const window: any = {
    innerWidth: 800, innerHeight: 600, getSelection: () => selection,
    addEventListener: () => undefined,
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
    setTimeout: (callback: () => void, delay = 0) => { timers.set(nextTimer, { callback, delay }); return nextTimer++; },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const sent: Sent[] = [];
  const threads = installCommentThreads(document as never, window as never, {
    reply: () => undefined,
    resolve: () => undefined,
    remove: () => undefined,
    retarget: (threadId, target) => { sent.push({ threadId, target }); },
  });
  const compose = installCommentCompose(document as never, window as never, {
    post: () => undefined, busy: () => false, beforeOpen: () => threads.close(), selection: threads.selected,
  });
  /** Runs the timers due within `delay` milliseconds, in the order they were set. */
  const elapse = (delay = 0) => {
    for (const [id, timer] of [...timers]) if (timer.delay <= delay && timers.delete(id)) timer.callback();
  };
  const frame = () => { for (const callback of frames.splice(0)) callback(); };

  const marker = (parent: FakeElement, end: "start" | "end", id = "t_1"): void => {
    document.add("span", { [`data-okf-comment-${end}`]: id, hidden: "" }, parent);
  };
  /** A Shiki code block: one span per line, each token in its own span. */
  const codeBlock = (parent: FakeElement, ...lines: string[][]) => {
    const pre = document.add("pre", { "data-line": "3", "data-end-line": "9" }, parent);
    const code = document.add("code", { "data-line": "3", "data-end-line": "9" }, pre);
    for (const tokens of lines) {
      const line = document.add("span", { class: "myst-code-line" }, code);
      for (const token of tokens) document.add("span", {}, line, token);
      line.appendChild(document.createTextNode("\n"));
    }
    return code;
  };
  /** A thread whose markers wrap the one code block of the given lines. */
  const wrapped = (...lines: string[][]) => {
    marker(document.content, "start");
    const code = codeBlock(document.content, ...lines);
    marker(document.content, "end");
    return code;
  };

  const marks = () => document.querySelectorAll("[data-okf-comment-thread]");
  const highlighted = () => marks().map((mark) => mark.textContent).join("");
  const grips = () => document.querySelectorAll("[data-okf-comment-grip]");
  const grip = (end: "start" | "end") => grips().find((element) => element.getAttribute("data-okf-comment-grip") === end)!;
  const popover = () => document.querySelector("[data-okf-comment-popover]");
  const setTarget = () => document.querySelector("[data-okf-comment-retarget]")?.querySelector("button") ?? null;
  const open = () => document.fire("click", { target: document.querySelector("[data-okf-comment-badge]") ?? marks()[0]! });

  const press = (end: "start" | "end") => document.fire("pointerdown", { target: grip(end), button: 0 });
  const move = (code: FakeElement, offset: number, y = 20) => {
    pointed = { code, offset };
    document.fire("pointermove", { target: code, clientX: 20, clientY: y, buttons: 1 });
  };
  const release = () => document.fire("pointerup", { target: document.body });

  const select = (code: FakeElement, from: number, to: number) => {
    const start = caretIn(code, from);
    const end = caretIn(code, to);
    selectNodes([start.offsetNode, start.offset], [end.offsetNode, end.offset], code.textContent.slice(from, to));
  };
  const selectNodes = (start: [FakeText, number], end: [FakeText, number], text: string) => {
    selection = {
      rangeCount: 1,
      isCollapsed: false,
      toString: () => text,
      removeAllRanges: () => { selection = undefined; },
      getRangeAt: () => ({
        startContainer: start[0], startOffset: start[1], endContainer: end[0], endOffset: end[1],
        getBoundingClientRect: () => ({ left: 200, top: 40, right: 300, bottom: 60 }),
      }),
    };
    document.fire("selectionchange", { target: document.body });
    frame();
  };
  const collapse = () => {
    selection = undefined;
    document.fire("selectionchange", { target: document.body });
    frame();
  };
  /** A press on the page: the selection collapses, as in a browser, until the next one is made. */
  const pressOn = (target: FakeElement) => {
    document.fire("pointerdown", { target, button: 0 });
    document.fire("mousedown", { target, button: 0 });
    collapse();
  };
  const lift = (target: FakeElement) => {
    document.fire("pointerup", { target });
    document.fire("mouseup", { target });
    elapse();
  };
  const clickSetTarget = () => document.fire("click", { target: setTarget()! });

  return {
    document, threads, compose, sent, elapse, marker, codeBlock, wrapped, marks, highlighted, grips, grip, popover,
    setTarget, open, press, move, release, select, selectNodes, collapse, pressOn, lift, clickSetTarget,
  };
}

/** A thread of the document as the host posts it. */
const posted = (target: Record<string, unknown> | undefined, overrides: Record<string, unknown> = {}) => ({
  id: "t_1",
  source: "document",
  orphaned: false,
  anchor: { line: 1, endLine: 9, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-10T10:00:00Z",
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-10T10:00:00Z", body: "Why this?" }],
  ...(target ? { target: { kind: "code", block: 1, ...target } } : {}),
  retarget: "codeBlock",
  ...overrides,
});

const LINES = [["const", " first", " = 1;"], ["const", " second", " = 2;"]];
const TEXT = "const first = 1;\nconst second = 2;";
const FROM = TEXT.indexOf("first");
const TO = FROM + "first".length;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S1
test("a found target has no grip with its popover closed and one at each end with it open", () => {
  const { threads, wrapped, grips, marks, popover, open, document } = setup();
  const code = wrapped(...LINES);
  const before = code.textContent;
  threads.setThreads([posted({ from: FROM, to: TO })]);
  assert.equal(grips().length, 0);

  open();

  assert.deepEqual(grips().map((element) => element.getAttribute("data-okf-comment-grip")), ["start", "end"]);
  assert.equal(marks()[0]!.previousSibling, grips()[0]);
  assert.equal(marks().at(-1)!.nextSibling, grips()[1]);
  assert.equal(code.textContent, before);

  // The same threads posted again: still one grip at each end.
  threads.setThreads([posted({ from: FROM, to: TO })]);
  assert.equal(grips().length, 2);

  document.fire("keydown", { target: document.body, key: "Escape" });
  assert.equal(popover(), null);
  assert.equal(grips().length, 0);

  threads.setThreads([posted({}, { targetNotFound: true })]);
  open();
  assert.ok(popover());
  assert.equal(grips().length, 0, "a target that is not found");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S2
test("dragging the end grip across tokens and a line break sends the new passage, and the popover stays", () => {
  const { threads, sent, wrapped, highlighted, grips, popover, open, press, move, release, marks, document } = setup();
  const code = wrapped(...LINES);
  const before = code.textContent;
  threads.setThreads([posted({ from: FROM, to: TO })]);
  open();

  const calls = press("end");
  assert.equal(calls.prevented, 1, "the press starts no text selection");
  const to = TEXT.indexOf(" second") + " second".length;
  // The stylesheet hides the popover while the root carries this attribute.
  assert.equal(document.getAttribute("data-okf-grip-dragging"), "true");
  assert.match(COMMENT_REVIEW_POPOVER_CSS,
    /html\[data-okf-grip-dragging\] \[data-okf-comment-popover\] \{\s*visibility: hidden;/u);
  move(code, to);
  assert.equal(highlighted(), TEXT.slice(FROM, to), "the highlight follows the pointer");
  assert.equal(grips().length, 2);
  assert.equal(sent.length, 0, "nothing is sent during the drag");
  release();
  assert.equal(document.getAttribute("data-okf-grip-dragging"), null, "the popover shows again");
  // The click that ends the gesture must not toggle the popover of the highlight under it.
  document.fire("click", { target: marks()[0]! });

  assert.deepEqual(sent, [{
    threadId: "t_1",
    target: {
      kind: "code", block: 1, start: { line: 1, column: 7 }, end: { line: 2, column: 12 },
      text: "first = 1;\nconst second",
    },
  }]);
  assert.ok(popover(), "the popover stays open");
  assert.equal(highlighted(), TEXT.slice(FROM, to), "the highlight stays until the host answers");
  assert.equal(code.textContent, before);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S3
test("a grip stops one character short of the other end, at the ends of the block and at 10 000", () => {
  const { threads, sent, wrapped, highlighted, open, press, move, release } = setup();
  const code = wrapped(["abc \u{1F600} def"]);
  threads.setThreads([posted({ from: 4, to: 10 })]);
  open();

  press("start");
  move(code, 12);
  assert.equal(highlighted(), "f", "one character short of the end");
  move(code, 2, 0);
  assert.equal(highlighted(), "abc \u{1F600} def", "above the block: its first character");
  move(code, 6);
  assert.equal(highlighted(), " def", "a character outside the BMP is one step");
  move(code, 4);
  assert.equal(highlighted(), "\u{1F600} def");
  move(code, 5);
  assert.equal(highlighted(), " def", "between the two halves: past the character");
  release();
  assert.equal(sent[0]!.target.text, " def");

  assert.deepEqual(draggedPassage("a".repeat(10005), 3, 10, "end", 10005), { from: 3, to: 10003 });
  assert.deepEqual(draggedPassage("a".repeat(10005), 10002, 10004, "start", 0), { from: 4, to: 10004 });
  assert.deepEqual(draggedPassage("abc", 1, 2, "end", 0), { from: 1, to: 2 });
  assert.deepEqual(draggedPassage("one\ntwo", 0, 2, "end", 4), { from: 0, to: 3 }, "not on the line break");
  assert.deepEqual(draggedPassage("one\ntwo", 5, 7, "start", 3), { from: 4, to: 7 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S4
test("Escape cancels a drag, and a release where it started sends nothing", () => {
  const { threads, sent, wrapped, highlighted, popover, open, press, move, release, document } = setup();
  const code = wrapped(...LINES);
  threads.setThreads([posted({ from: FROM, to: TO })]);
  open();

  press("end");
  move(code, TO + 4);
  document.fire("keydown", { target: document.body, key: "Escape" });
  assert.equal(highlighted(), "first", "the highlight is back");
  assert.ok(popover(), "Escape cancels the drag, not the popover");
  release();

  press("end");
  move(code, TO + 4);
  move(code, TO);
  release();

  assert.deepEqual(sent, []);
  assert.equal(highlighted(), "first");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-086#S4
test("a refused drag puts the highlight back and shows why; the actions wait for the answer", () => {
  const { threads, wrapped, highlighted, popover, open, press, move, release, sent, grips } = setup();
  const code = wrapped(...LINES);
  threads.setThreads([posted({ from: FROM, to: TO })]);
  open();
  press("end");
  move(code, TO + 4);
  release();
  for (const control of ["resolve", "delete", "reply-send"]) {
    assert.ok(popover()!.querySelector(`[data-okf-comment-${control}]`)!.hasAttribute("disabled"), control);
  }

  assert.equal(threads.result({ kind: "retarget", threadId: "t_1", ok: false, reason: "The file is read-only." }), true);

  assert.equal(highlighted(), "first");
  assert.equal(grips().length, 2);
  const alert = popover()!.querySelector("[data-okf-comment-action-error]")!;
  assert.equal(alert.textContent, "The file is read-only.");
  assert.equal(alert.getAttribute("role"), "alert");
  assert.ok(!popover()!.querySelector("[data-okf-comment-resolve]")!.hasAttribute("disabled"));
  assert.equal(sent.length, 1);

  // An accepted one: the highlight stays at the new place.
  press("end");
  move(code, TO + 4);
  release();
  assert.equal(threads.result({ kind: "retarget", threadId: "t_1", ok: true }), true);
  assert.equal(highlighted(), TEXT.slice(FROM, TO + 4));
  assert.equal(popover()!.querySelector("[data-okf-comment-action-error]"), null);
});

/** The number of characters of `code` that stand before `element`. */
const offsetOf = (code: FakeElement, element: FakeElement): number => {
  let count = 0;
  const walk = (node: FakeNode): boolean => {
    if (node === element) return true;
    if (node instanceof FakeText) count += node.nodeValue.length;
    return (node instanceof FakeElement ? node.childNodes : []).some(walk);
  };
  assert.ok(walk(code), "the element is in the code");
  return count;
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S9
for (const [name, first] of [["part of", 11], ["all of", 16]] as const) {
  test(`with an earlier passage over ${name} it, the grips hold the stored ends and a drag moves one of them`, () => {
    const t = setup();
    for (const id of ["t_1", "t_2"]) t.marker(t.document.content, "start", id);
    const code = t.codeBlock(t.document.content, LINES[0]!);
    for (const id of ["t_1", "t_2"]) t.marker(t.document.content, "end", id);
    const line = "const first = 1;";
    const nodes = textNodes(code).length;
    t.threads.setThreads([posted({ from: 0, to: first }), posted({ from: 6, to: 15 }, { id: "t_2" })]);
    const own = () => t.marks().filter((mark) => mark.getAttribute("data-okf-comment-thread") === "t_2")
      .map((mark) => mark.textContent).join("");
    const ends = () => [offsetOf(code, t.grip("start")), offsetOf(code, t.grip("end"))];
    const rest = line.slice(Math.max(6, first), 15);
    t.document.fire("click", {
      target: t.document.querySelectorAll("[data-okf-comment-thread], [data-okf-comment-badge]")
        .find((holder) => ["data-okf-comment-thread", "data-okf-comment-badge"].some((a) => holder.getAttribute(a) === "t_2"))!,
    });

    assert.deepEqual(ends(), [6, 15]);
    for (const [end, to, from, until] of [["start", 8, 8, 15], ["start", 2, 2, 15], ["end", 9, 6, 9]] as const) {
      t.press(end);
      t.move(code, to);
      assert.equal(own(), line.slice(from, until), `${end} to ${to}: the highlight follows`);
      assert.deepEqual(ends(), [from, until]);
      t.release();
      assert.equal(t.sent.at(-1)!.target.text, line.slice(from, until));
      assert.equal(own(), line.slice(from, until));
      t.threads.result({ kind: "retarget", threadId: "t_2", ok: false, reason: "No." });
      assert.equal(own(), rest, "back to what the earlier thread leaves");
      assert.deepEqual(ends(), [6, 15]);
      assert.equal(code.textContent, `${line}\n`);
    }

    t.document.fire("keydown", { target: t.document.body, key: "Escape" });
    t.threads.setThreads([]);
    assert.equal(textNodes(code).length, nodes, "the text the grips cut is whole again");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S1
test("markers inside a block around its code: no grips, and a thread with no target can take one", () => {
  const t = setup();
  const aside = t.document.add("aside", { "data-line": "1", "data-end-line": "12" });
  t.marker(aside, "start");
  const code = t.codeBlock(aside, ...LINES);
  t.marker(aside, "end");
  t.threads.setThreads([posted(undefined, { retarget: "innerCodeBlock" })]);
  t.open();
  t.select(code, 0, 5);

  assert.equal(t.grips().length, 0);
  assert.ok(t.setTarget());
  t.threads.setThreads([posted({ from: FROM, to: TO }, { retarget: "innerCodeBlock" })]);
  assert.equal(t.grips().length, 0, "a found target");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S1
for (const [name, tag] of [["an admonition", "aside"], ["a list item", "li"], ["a quote", "blockquote"]] as const) {
  test(`code in ${name} has no grips, and a selection in it sets the target`, () => {
    const { threads, sent, document, marker, codeBlock, grips, setTarget, open, select, clickSetTarget } = setup();
    marker(document.content, "start");
    const container = document.add(tag, { "data-line": "1", "data-end-line": "12" });
    const code = codeBlock(container, ...LINES);
    marker(document.content, "end");
    threads.setThreads([posted({ from: FROM, to: TO }, { retarget: "content" })]);
    open();
    assert.equal(grips().length, 0);
    assert.equal(setTarget(), null, "nothing selected");

    const from = TEXT.indexOf("second");
    select(code, from, from + "second".length);

    assert.equal(setTarget()!.textContent, "Set target");
    assert.ok(document.querySelector("[data-okf-comment-create]"), "beside the Comment button");
    clickSetTarget();
    assert.deepEqual(sent, [{
      threadId: "t_1",
      target: { kind: "code", block: 1, start: { line: 2, column: 7 }, end: { line: 2, column: 12 }, text: "second" },
    }]);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S2
test("in an admonition with two code blocks the second is rank 2, and its text offers nothing", () => {
  const { threads, sent, document, marker, codeBlock, setTarget, open, select, selectNodes, clickSetTarget } = setup();
  marker(document.content, "start");
  const aside = document.add("aside", { "data-line": "1", "data-end-line": "12" });
  const text = document.add("p", { "data-line": "2" }, aside, "Some words");
  codeBlock(aside, ["one"]);
  const second = codeBlock(aside, ["two"]);
  marker(document.content, "end");
  const after = codeBlock(document.content, ["three"]);
  threads.setThreads([posted({ from: 0, to: 3 }, { retarget: "content" })]);
  open();

  selectNodes([text.childNodes[0] as FakeText, 0], [text.childNodes[0] as FakeText, 4], "Some");
  assert.equal(setTarget(), null, "the text of a container takes no target");
  select(after, 0, 5);
  assert.equal(setTarget(), null, "a code block outside the markers");
  select(second, 0, 3);
  clickSetTarget();

  assert.equal(sent[0]!.target.block, 2);
  assert.equal(sent[0]!.target.text, "two");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S3
test("Set target is offered for a whole-block thread on code, not for a text thread, a long passage or a diagram", () => {
  const { threads, document, marker, codeBlock, setTarget, open, select } = setup();
  marker(document.content, "start");
  const code = codeBlock(document.content, ["a".repeat(10001)]);
  const figure = document.add("div", { class: "myst-mermaid-figure" });
  const diagram = codeBlock(figure, ["graph TD"]);
  marker(document.content, "end");
  threads.setThreads([posted(undefined)]);
  open();

  select(code, 0, 10001);
  assert.equal(setTarget(), null, "over 10 000");
  select(code, 0, 10000);
  assert.ok(setTarget(), "a whole-block thread on a code block");
  select(diagram, 0, 5);
  assert.equal(setTarget(), null, "a mermaid fence");

  // A text thread, or a thread with no target on a container: the host posts no `retarget`.
  threads.setThreads([posted(undefined, { retarget: undefined })]);
  select(code, 0, 5);
  assert.equal(setTarget(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-241#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-230#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-152#S7
test("no grip and no Set target while the comments are hidden", () => {
  const { threads, document, wrapped, grips, setTarget, open, select } = setup();
  const code = wrapped(...LINES);
  threads.setThreads([posted({ from: FROM, to: TO })]);
  open();
  select(code, 0, 5);
  assert.equal(grips().length, 2);
  assert.ok(setTarget());

  document.setAttribute("data-sphinx-preview-comments", "off");
  threads.visibilityChanged();

  assert.equal(grips().length, 0);
  assert.equal(setTarget(), null);
  select(code, 0, 5);
  assert.equal(setTarget(), null);

  // The setting off, comments otherwise shown: no thread is posted and no selection offers a target.
  document.setAttribute("data-sphinx-preview-comments", "on");
  document.setAttribute("data-okf-show-comments", "false");
  threads.setThreads([]);
  threads.visibilityChanged();
  select(code, 0, 5);
  assert.equal(grips().length, 0);
  assert.equal(setTarget(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S4
test("a press outside closes the popover; Set target stays for that thread until the selection collapses", () => {
  const t = setup();
  const code = t.wrapped(...LINES);
  t.threads.setThreads([posted({}, { targetNotFound: true })]);
  t.open();

  t.pressOn(code);
  assert.equal(t.popover(), null, "closed as before");
  t.select(code, 0, 5);
  t.lift(code);
  t.elapse(500);
  assert.ok(t.setTarget(), "still offered for the thread that was open");

  t.pressOn(t.document.body);
  assert.equal(t.setTarget(), null);
  t.lift(t.document.body);
  t.elapse(500);
  t.select(code, 0, 5);
  assert.equal(t.setTarget(), null, "the selection collapsed: the thread is forgotten");

  // A first click, then a selection: the thread is still known.
  t.open();
  t.pressOn(code);
  t.lift(code);
  t.pressOn(code);
  t.select(code, 6, 11);
  t.lift(code);
  t.elapse(500);
  assert.ok(t.setTarget(), "a double click selects after a first click");
  t.clickSetTarget();
  assert.equal(t.sent[0]!.target.text, "first");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-218#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S5
test("with a reply draft the press outside asks, Set target is offered and the draft is kept", () => {
  const t = setup();
  const code = t.wrapped(...LINES);
  t.threads.setThreads([posted({ from: FROM, to: TO })]);
  t.open();
  (t.popover()!.querySelector("textarea") as any).value = "half a reply";

  t.pressOn(code);
  assert.ok(t.popover()!.querySelector("[data-okf-comment-discard]"), "Discard or Keep editing, as before");
  t.press("end");
  t.release();
  assert.ok(t.popover(), "a press on a grip is not a press outside");
  t.select(code, 0, 5);
  t.lift(code);
  const calls = t.document.fire("mousedown", { target: t.setTarget()! });
  assert.ok(calls.prevented > 0, "the press keeps the selection");
  t.document.fire("pointerdown", { target: t.setTarget()!, button: 0 });
  t.clickSetTarget();

  assert.equal(t.sent.length, 1);
  assert.equal((t.popover()!.querySelector("textarea") as any).value, "half a reply");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S6
test("Set target waits for the answer, shows a refusal and changes nothing, and goes once accepted", () => {
  const { threads, sent, wrapped, highlighted, setTarget, open, select, clickSetTarget, document, elapse } = setup();
  const code = wrapped(...LINES);
  threads.setThreads([posted({ from: FROM, to: TO })]);
  open();
  select(code, 0, 5);

  clickSetTarget();
  assert.ok(setTarget()!.hasAttribute("disabled"));
  clickSetTarget();
  assert.equal(sent.length, 1, "one message while the answer is awaited");
  assert.equal(highlighted(), "first", "nothing moves before the answer");

  threads.result({ kind: "retarget", threadId: "t_1", ok: false, reason: "The document changed meanwhile. Try again." });
  const alert = () => document.querySelector("[data-okf-comment-retarget]")?.querySelector("[role]") ?? null;
  assert.equal(alert()!.textContent, "The document changed meanwhile. Try again.");
  assert.ok(!setTarget()!.hasAttribute("disabled"));
  assert.equal(highlighted(), "first");

  clickSetTarget();
  assert.equal(alert(), null);
  elapse(15000);
  assert.match(alert()!.textContent, /No answer from the editor/);

  clickSetTarget();
  threads.result({ kind: "retarget", threadId: "t_1", ok: true });
  assert.equal(setTarget(), null);
  assert.equal(sent.length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-242#S8
test("a refusal that arrives after the selection collapsed still shows its reason, until a press elsewhere", () => {
  const t = setup();
  const code = t.wrapped(...LINES);
  t.threads.setThreads([posted({ from: FROM, to: TO })]);
  t.open();
  t.select(code, 0, 5);
  t.clickSetTarget();
  t.collapse();
  t.elapse(500);

  t.threads.result({ kind: "retarget", threadId: "t_1", ok: false, reason: "This file is read-only in VS Code." });

  const alert = () => t.document.querySelector("[data-okf-comment-retarget]")?.querySelector("[role]") ?? null;
  assert.equal(alert()!.textContent, "This file is read-only in VS Code.");
  assert.equal(alert()!.getAttribute("role"), "alert");
  assert.ok(t.setTarget()!.hasAttribute("disabled"), "no passage is selected");
  t.threads.setThreads([posted({ from: FROM, to: TO })]);
  assert.ok(alert(), "the same threads posted again keep it");

  t.pressOn(t.document.body);
  assert.equal(t.setTarget(), null);
});
