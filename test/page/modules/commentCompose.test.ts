import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installCommentCompose } from "../../../src/page/modules/commentCompose";
import { FakeDocument, FakeElement, FakeNode, FakeText, provideGlobalElement } from "./fakeDom";

interface Posted { type: string; fields: Record<string, any> }

function setup(options: { busy?: () => boolean; revision?: () => number } = {}) {
  const document = new FakeDocument();
  let selection: any;
  // How often the page turned the selection into text: what reading a selection costs.
  let reads = 0;
  const timers = new Map<number, () => void>();
  const delays: number[] = [];
  let nextTimer = 1;
  const frames: Array<() => void> = [];
  const windowListeners = new Map<string, Array<() => void>>();
  const window: any = {
    innerWidth: 800, innerHeight: 600, getSelection: () => selection,
    addEventListener: (type: string, listener: () => void) => {
      windowListeners.set(type, [...(windowListeners.get(type) ?? []), listener]);
    },
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
    setTimeout: (callback: () => void, delay: number) => {
      // Refresh timers run at once; the 15 s answer timer waits for the test.
      if (delay === 0) { callback(); return 0; }
      delays.push(delay);
      timers.set(nextTimer, callback);
      return nextTimer++;
    },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const posted: Posted[] = [];
  // What the host is told of a box itself, apart from what is written: see commentKeptText.test.ts.
  const boxes: Posted[] = [];
  const hooks = {
    post: (type: string, fields: Record<string, any>) => {
      (type.startsWith("previewCommentBox") ? boxes : posted).push({ type, fields });
    },
    busy: options.busy ?? (() => false),
    ...(options.revision ? { revision: options.revision } : {}),
    beforeOpen: () => undefined,
  };
  provideGlobalElement(FakeElement);
  const compose = installCommentCompose(document as never, window as never, hooks);
  const frame = () => { for (const callback of frames.splice(0)) callback(); };
  const scroll = () => { for (const listener of windowListeners.get("scroll") ?? []) listener(); };
  // `drawn` false: the selection changes and the frame that follows has not come yet.
  const select = (start: [any, number], end: [any, number], text: string, rect = { left: 20, top: 40, right: 120, bottom: 60 },
    drawn = true) => {
    selection = {
      rangeCount: 1,
      isCollapsed: false,
      toString: () => { reads += 1; return text; },
      removeAllRanges: () => { selection = undefined; },
      getRangeAt: () => ({
        startContainer: start[0], startOffset: start[1], endContainer: end[0], endOffset: end[1],
        getBoundingClientRect: () => rect,
      }),
    };
    // The selection change and the frame that follows it (the button follows once per frame).
    document.fire("selectionchange");
    if (drawn) frame();
  };
  const button = () => document.querySelector("[data-okf-comment-create]");
  const box = () => document.querySelector("[data-okf-comment-compose]");
  const click = (target: FakeElement) => document.fire("click", { target });
  const fireTimers = () => { for (const [id, callback] of [...timers]) { timers.delete(id); callback(); } };
  const clear = () => { selection = undefined; document.fire("selectionchange"); frame(); };
  const change = () => document.fire("selectionchange");
  // The selection collapses, and the frame that would answer the change has not come yet.
  const collapseBeforeFrame = () => { selection = undefined; change(); };
  const textReads = () => reads;
  return { fireTimers, timers, delays, document, compose, posted, boxes, select, button, box, click, clear, change, collapseBeforeFrame, textReads, frame, frames, scroll };
}

const textOf = (element: FakeElement) => element.childNodes[0] as FakeText;

/** The source line attributes of a mapped block, as the sanitized page holds them. */
const mapped = (line: number, endLine = line) => ({
  "data-line": String(line), "data-end-line": String(endLine),
  "data-sphinx-source-line": String(line), "data-sphinx-source-end-line": String(endLine),
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S2
test("T43: a selection inside one block shows the Comment button near the range and posts its two ends", () => {
  const { document, select, button, click, box, posted, compose } = setup();
  const text = "Please say hello to the world today";
  const p = document.add("p", mapped(3), document.content, text);
  select([textOf(p), 11], [textOf(p), 16], "hello");
  assert.ok(button(), "the button shows");
  assert.equal(button()!.textContent, "Comment");
  assert.equal(button()!.getAttribute("type"), "button");
  assert.ok(button()!.styles.get("top"), "positioned from the range rectangle");
  click(button()!);
  assert.ok(box(), "the box opens");
  const input = box()!.querySelector("textarea")!;
  (input as any).value = "  Is this right?  ";
  const save = box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!;
  click(save);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, "previewCommentCreate");
  assert.deepEqual(posted[0].fields.selection, {
    kind: "range", start: { line: 3, endLine: 3, text, offset: 11 }, end: { line: 3, endLine: 3, text, offset: 16 },
  });
  assert.equal(posted[0].fields.body, "Is this right?");
  assert.ok(box(), "the box stays until the host answers");
  assert.equal((box()!.querySelector("textarea") as any).value, "  Is this right?  ", "the text is kept");
  compose.result({ kind: "create", ok: true });
  assert.equal(box(), null, "the box closes when the host says ok");
});

/** The node a MyST `% text` line leaves in the page: a DOM comment, which has no tag name. */
class FakeComment extends FakeNode {
  override get nodeType(): number { return 8; }
  get childNodes(): FakeNode[] { return []; }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S2
test("a selection in a paragraph is read although a % comment line stands between two other blocks", () => {
  const { document, select, button, click, box, posted } = setup();
  const first = document.add("p", mapped(1), document.content, "one");
  document.add("p", mapped(3), document.content, "two");
  document.content.appendChild(new FakeComment());
  document.add("p", mapped(7), document.content, "three");
  select([textOf(first), 0], [textOf(first), 3], "one");
  saveComment(button, box, click);
  assert.deepEqual(posted[0].fields.selection, {
    kind: "range", start: { line: 1, endLine: 1, text: "one", offset: 0 }, end: { line: 1, endLine: 1, text: "one", offset: 3 },
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S8
test("a selection in a paragraph opens the box on a page that ends in a % comment line", () => {
  const { document, select, button, click, box, posted } = setup();
  const first = document.add("p", mapped(1), document.content, "one");
  document.content.appendChild(new FakeComment());
  select([textOf(first), 0], [textOf(first), 3], "one");
  saveComment(button, box, click);
  assert.deepEqual(posted[0].fields.selection, {
    kind: "range", start: { line: 1, endLine: 1, text: "one", offset: 0 }, end: { line: 1, endLine: 1, text: "one", offset: 3 },
  });
});

/** Opens the box on the current selection, writes `body` and presses Save. */
const saveComment = (button: () => FakeElement | null, box: () => FakeElement | null,
  click: (target: FakeElement) => unknown, body = "x") => {
  click(button()!);
  (box()!.querySelector("textarea") as any).value = body;
  click(box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!);
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S5
test("the create names the render the box opened on, whatever the page shows at Save", () => {
  let revision = 4;
  const { document, select, button, click, box, posted } = setup({ revision: () => revision });
  const p = document.add("p", mapped(5), document.content, "Target words here.");
  select([textOf(p), 0], [textOf(p), 18], "Target words here.");
  click(button()!);
  revision = 6;
  (box()!.querySelector("textarea") as any).value = "x";
  click(box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!);
  assert.equal(posted[0].fields.revision, 4);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S4
test("T43: the box shows the quote whitespace-collapsed and capped at 500", () => {
  const { document, select, button, click, box } = setup();
  const long = "w ".repeat(400);
  const p = document.add("p", mapped(1, 9), document.content, long);
  select([textOf(p), 0], [textOf(p), long.length], `  ${long.replace(/ /gu, "\n")}  `);
  click(button()!);
  const quote = box()!.querySelector("[data-okf-comment-quote]")!.textContent;
  assert.equal(quote.length, 500);
  assert.doesNotMatch(quote, /\s{2}|\n/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
test("T43: a selection across blocks names the block and the offset of each end", () => {
  const { document, select, button, click, box, posted } = setup();
  const first = document.add("p", mapped(3, 4), document.content, "First block");
  document.add("p", mapped(6), document.content, "Middle");
  const last = document.add("p", mapped(8, 10), document.content, "Last block text");
  select([textOf(first), 6], [textOf(last), 4], "block Middle Last");
  saveComment(button, box, click, "spans");
  assert.deepEqual(posted[0].fields.selection, {
    kind: "range",
    start: { line: 3, endLine: 4, text: "First block", offset: 6 },
    end: { line: 8, endLine: 10, text: "Last block text", offset: 4 },
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S3
test("T43: a triple-click selection that ends at offset 0 of the next block stays in its own block", () => {
  const { document, select, button, click, box, posted } = setup();
  const first = document.add("p", mapped(3), document.content, "A whole paragraph");
  const next = document.add("p", mapped(5), document.content, "Next one");
  select([textOf(first), 0], [textOf(next), 0], "A whole paragraph");
  saveComment(button, box, click);
  assert.deepEqual(posted[0].fields.selection.end, { line: 3, endLine: 3, text: "A whole paragraph", offset: 17 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S6
test("a selection inside one table posts its two ends like any block, and a block without source lines its line range", () => {
  const { document, select, button, click, box, posted, compose } = setup();
  const table = document.add("table", mapped(3, 5), document.content);
  const row = document.add("tr", {}, table);
  const left = document.add("td", {}, row, "alpha");
  const right = document.add("td", {}, row, "beta");
  select([textOf(left), 1], [textOf(right), 2], "lpha be");
  saveComment(button, box, click);
  // The host places inline markers in the cells (SwRS-MDOKFSTUDIO-REVIEW-046#S1), so the ends are posted.
  assert.deepEqual(posted[0].fields.selection, {
    kind: "range",
    start: { line: 3, endLine: 5, text: "alphabeta", offset: 1 },
    end: { line: 3, endLine: 5, text: "alphabeta", offset: 7 },
  });
  compose.result({ kind: "create", ok: true });
  const bare = document.add("p", { "data-line": "8" }, document.content, "unmapped for copy");
  select([textOf(bare), 0], [textOf(bare), 8], "unmapped");
  saveComment(button, box, click);
  assert.deepEqual(posted[1].fields.selection, { kind: "block", line: 8, endLine: 8 });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S2
test("with review comments turned off there is no Comment button and the shortcut does nothing", () => {
  const { document, select, button, box, compose } = setup();
  const root = { attrs: new Map<string, string>(), getAttribute: (name: string) => root.attrs.get(name) ?? null };
  (document as any).documentElement = root;
  const p = document.add("p", mapped(1), document.content, "some selectable text");
  select([textOf(p), 0], [textOf(p), 4], "some");
  assert.ok(button(), "shown while the setting is on");
  root.attrs.set("data-okf-show-comments", "false");
  compose.refresh();
  assert.equal(button(), null, "the button goes with the setting");
  const calls = document.fire("keydown", { target: p, key: "m", altKey: true, ctrlKey: true });
  assert.equal(calls.prevented, 0, "the key is left alone");
  assert.equal(box(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S2
test("T43: no button for a collapsed selection, half in code, properties, editors, chips, included content or unmapped text", () => {
  const { document, select, button, clear } = setup();
  const code = document.add("pre", {});
  const codeText = document.add("code", { "data-line": "1" }, code, "const a = 1");
  const after = document.add("p", { "data-line": "2" }, document.content, "after the code");
  select([textOf(codeText), 6], [textOf(after), 5], "a = 1after");
  assert.equal(button(), null, "one end in code");
  select([textOf(after), 0], [textOf(codeText), 5], "afterconst");
  assert.equal(button(), null, "the other end in code");
  const properties = document.add("section", { "data-okf-properties": "", "data-line": "2" });
  const cell = document.add("td", {}, properties, "value");
  select([textOf(cell), 0], [textOf(cell), 3], "val");
  assert.equal(button(), null, "properties");
  const editor = document.add("div", { "data-line": "3", "data-sphinx-preview-block-editor": "" }, document.content, "being edited");
  select([textOf(editor), 0], [textOf(editor), 3], "bei");
  assert.equal(button(), null, "editor");
  const included = document.add("div", { "data-sphinx-preview-included": "" });
  const includedP = document.add("p", { "data-line": "4" }, included, "from another file");
  select([textOf(includedP), 0], [textOf(includedP), 4], "from");
  assert.equal(button(), null, "included");
  const chip = document.add("span", { class: "okf-comment" }, document.add("p", { "data-line": "5" }), "chip text");
  select([textOf(chip), 0], [textOf(chip), 4], "chip");
  assert.equal(button(), null, "chip");
  const math = document.add("div", { "data-line": "6", class: "math-display" }, document.content, "x = 1");
  select([textOf(math), 0], [textOf(math), 3], "x =");
  assert.equal(button(), null, "math");
  const popover = document.add("div", { "data-okf-comment-popover": "" }, document.body, "a comment body");
  select([textOf(popover), 0], [textOf(popover), 4], "a co");
  assert.equal(button(), null, "thread popover");
  const loose = document.add("div", {}, document.body, "outside any block");
  select([textOf(loose), 0], [textOf(loose), 4], "outs");
  assert.equal(button(), null, "unmapped");
  const p = document.add("p", { "data-line": "9" }, document.content, "plain text");
  select([textOf(p), 0], [textOf(p), 5], "plain");
  assert.ok(button());
  clear();
  assert.equal(button(), null, "collapsed again: hidden");
  select([textOf(p), 0], [textOf(p), 5], "   ");
  assert.equal(button(), null, "whitespace only");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S3
test("T43: the button is hidden while busy (block editor, block selection) and while the mouse drags", () => {
  let busy = false;
  const { document, select, button, compose } = setup({ busy: () => busy });
  const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
  document.fire("mousedown", { target: p, button: 0 });
  select([textOf(p), 0], [textOf(p), 4], "some");
  assert.equal(button(), null, "not while dragging");
  document.fire("mouseup", { target: p });
  assert.ok(button(), "shown at mouseup");
  busy = true;
  compose.refresh();
  assert.equal(button(), null, "hidden while a block editor is open");
  busy = false;
  compose.refresh();
  assert.ok(button());
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S4
test("T43: the button never cancels the selection: mousedown is prevented, other mouse events are left alone", () => {
  const { document, select, button } = setup();
  const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
  select([textOf(p), 0], [textOf(p), 4], "some");
  const onButton = document.fire("mousedown", { target: button(), button: 0 });
  assert.equal(onButton.prevented, 1);
  assert.equal(onButton.stopped, 0);
  const onText = document.fire("mousedown", { target: p, button: 0 });
  assert.equal(onText.prevented, 0, "text selection by mouse keeps its default");
  assert.equal(onText.stopped, 0);
  assert.equal(document.fire("mouseup", { target: p }).prevented, 0);
  assert.equal(document.fire("selectionchange").stopped, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S5
test("T43: Cmd/Ctrl+C and Shift+click are not intercepted", () => {
  const { document, select } = setup();
  const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
  select([textOf(p), 0], [textOf(p), 4], "some");
  for (const event of [{ key: "c", metaKey: true }, { key: "c", ctrlKey: true }, { key: "ArrowDown", shiftKey: true }]) {
    const calls = document.fire("keydown", { target: p, ...event });
    assert.deepEqual([calls.prevented, calls.stopped], [0, 0], JSON.stringify(event));
  }
  const click = document.fire("click", { target: p, shiftKey: true });
  assert.deepEqual([click.prevented, click.stopped], [0, 0]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-038#S1
test("T43: Escape cancels the box, Cmd/Ctrl+Enter saves, an empty body posts nothing", () => {
  const { document, select, button, click, box, posted, compose } = setup();
  const p = document.add("p", { "data-line": "2" }, document.content, "some selectable text");
  select([textOf(p), 5], [textOf(p), 15], "selectable");
  click(button()!);
  const input = box()!.querySelector("textarea")!;
  const save = box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!;
  click(save);
  assert.equal(posted.length, 0, "an empty body is not sent");
  assert.ok(box(), "the box stays so the text can be typed");
  (input as any).value = "   ";
  document.fire("keydown", { target: input, key: "Enter", ctrlKey: true });
  assert.equal(posted.length, 0, "a blank body is not sent");
  const escape = document.fire("keydown", { target: input, key: "Escape" });
  assert.equal(escape.stopped, 1);
  assert.equal(box(), null);
  select([textOf(p), 5], [textOf(p), 15], "selectable");
  click(button()!);
  const second = box()!.querySelector("textarea")!;
  (second as any).value = "Ship it";
  document.fire("keydown", { target: second, key: "Enter", metaKey: true });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].fields.body, "Ship it");
  // CR 265: Escape acts on an open box wherever the focus is, so "left alone" holds once it is closed.
  compose.result({ kind: "create", ok: true });
  assert.equal(box(), null);
  assert.equal(document.fire("keydown", { target: p, key: "Escape" }).stopped, 0, "Escape elsewhere is left alone");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S6
test("T43: the keyboard shortcut opens the box for the current selection", () => {
  const { document, select, box } = setup();
  const p = document.add("p", { "data-line": "2" }, document.content, "some selectable text");
  assert.equal(document.fire("keydown", { target: p, key: "m", altKey: true, ctrlKey: true }).prevented, 0, "nothing selected");
  select([textOf(p), 5], [textOf(p), 15], "selectable");
  const shifted = document.fire("keydown", { target: p, key: "m", altKey: true, ctrlKey: true, shiftKey: true });
  assert.deepEqual([shifted.prevented, box()], [0, null], "the chord with Shift is left alone");
  const calls = document.fire("keydown", { target: p, key: "µ", code: "KeyM", altKey: true, metaKey: true });
  assert.equal(calls.prevented, 1);
  assert.ok(box());
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S5
test("T43: typing in the box is not seen by other key handlers, and the box text is data", () => {
  const { document, select, button, click, box } = setup();
  const p = document.add("p", { "data-line": "2" }, document.content, "<b>x</b> selectable text");
  select([textOf(p), 0], [textOf(p), 8], "<b>x</b> s");
  click(button()!);
  const quote = box()!.querySelector("[data-okf-comment-quote]")!;
  assert.equal(quote.textContent, "<b>x</b> s");
  assert.equal(quote.childNodes.length, 1, "only a text node");
  const input = box()!.querySelector("textarea")!;
  const later: string[] = [];
  document.addEventListener("keydown", () => later.push("seen"));
  const calls = document.fire("keydown", { target: input, key: "a" });
  assert.equal(calls.stopped, 1);
  assert.deepEqual(later, []);
  const outside = document.fire("keydown", { target: p, key: "a" });
  assert.deepEqual([outside.prevented, outside.stopped], [0, 0], "a key outside the box is left alone");
});

function openAndType(text = "My remark") {
  const kit = setup();
  const p = kit.document.add("p", { "data-line": "2" }, kit.document.content, "some selectable text");
  kit.select([textOf(p), 5], [textOf(p), 15], "selectable");
  kit.click(kit.button()!);
  const input = kit.box()!.querySelector("textarea")!;
  (input as any).value = text;
  const save = () => kit.box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!;
  return { ...kit, input, save };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S7
test("T43 r2: a refused save keeps the box and the text, shows the reason as text and allows a retry", () => {
  const { click, save, box, input, posted, compose } = openAndType();
  click(save());
  assert.equal(posted.length, 1);
  assert.equal(save().getAttribute("disabled"), "true", "Save waits for the answer");
  click(save());
  assert.equal(posted.length, 1, "no second send while waiting");
  assert.equal(compose.result({ kind: "create", ok: false, reason: "<b>the comments file is not valid</b>" }), true);
  assert.ok(box());
  assert.equal((input as any).value, "My remark");
  const alert = box()!.querySelector("[data-okf-comment-error]")!;
  assert.equal(alert.getAttribute("role"), "alert");
  assert.equal(alert.textContent, "<b>the comments file is not valid</b>");
  assert.equal(alert.childNodes.length, 1, "the reason is a text node");
  assert.equal(save().hasAttribute("disabled"), false);
  click(save());
  assert.equal(posted.length, 2, "Save works again");
  compose.result({ kind: "create", ok: true });
  assert.equal(box(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S8
test("T43 r2: no answer in time keeps the text, says so, and a late ok still closes the box", () => {
  const { click, save, box, input, fireTimers, compose, posted } = openAndType();
  click(save());
  fireTimers();
  assert.ok(box());
  assert.equal((input as any).value, "My remark");
  assert.match(box()!.querySelector("[data-okf-comment-error]")!.textContent, /No answer/u);
  assert.equal(save().hasAttribute("disabled"), false);
  assert.equal(posted.length, 1);
  compose.result({ kind: "create", ok: true });
  assert.equal(box(), null, "a late success closes the box");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S6
test("T43 r2: results of other kinds, or without a pending save, are ignored", () => {
  const { click, save, box, compose } = openAndType();
  assert.equal(compose.result({ kind: "create", ok: true }), false, "nothing was sent yet");
  assert.ok(box());
  click(save());
  assert.equal(compose.result({ kind: "reply", threadId: "t", ok: true }), false);
  assert.ok(box());
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S4
test("the box is a dialog with the quote and an empty text area; Cancel closes it and sends nothing", (t) => {
  let focused: unknown;
  const prototype = FakeElement.prototype as unknown as { focus?: () => void };
  prototype.focus = function (this: unknown) { focused = this; };
  t.after(() => { delete prototype.focus; });
  const { document, select, button, click, box, posted } = setup();
  const p = document.add("p", mapped(3), document.content, "The second paragraph.");
  select([textOf(p), 4], [textOf(p), 20], "second paragraph");
  click(button()!);
  assert.equal(box()!.getAttribute("role"), "dialog");
  assert.equal(box()!.getAttribute("aria-label"), "New comment");
  assert.equal(box()!.querySelector("[data-okf-comment-quote]")!.textContent, "second paragraph");
  const input = box()!.querySelector("textarea")!;
  assert.deepEqual(["aria-label", "placeholder", "maxlength"].map((name) => input.getAttribute(name)),
    ["Comment", "Write a comment", "10000"]);
  assert.equal((input as any).value, "");
  assert.equal(focused, input, "the text area has the focus");
  assert.deepEqual(box()!.querySelectorAll("button").map((candidate) => candidate.textContent), ["Save", "Cancel"]);
  (input as any).value = "Why?";
  click(box()!.querySelectorAll("button")[1]);
  assert.equal(box(), null);
  assert.deepEqual(posted, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S7
test("an accepted comment clears the selection; a refusal without a reason says it was not saved", () => {
  const refused = openAndType();
  refused.click(refused.save());
  refused.compose.result({ kind: "create", ok: false });
  assert.equal(refused.box()!.querySelector("[data-okf-comment-error]")!.textContent, "The comment was not saved.");
  refused.click(refused.save());
  refused.compose.result({ kind: "create", ok: true });
  assert.equal(refused.box(), null);
  assert.equal(refused.button(), null, "nothing is selected any more");
  const shortcut = refused.document.fire("keydown", { target: refused.document.body, key: "m", altKey: true, ctrlKey: true });
  assert.deepEqual([shortcut.prevented, refused.box()], [0, null]);
});

test("a comment save waits 15 seconds for the host's answer", () => {
  const { click, save, delays, posted } = openAndType();
  click(save());
  assert.equal(posted.length, 1);
  assert.deepEqual(delays, [15000]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S7
test("selection changes between two frames are answered once, at the frame", () => {
  const { document, select, button, change, textReads, frame, frames } = setup();
  const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
  select([textOf(p), 0], [textOf(p), 4], "some");
  const perAnswer = textReads();
  assert.ok(perAnswer > 0);
  for (let index = 0; index < 5; index += 1) change();
  assert.equal(textReads(), perAnswer, "nothing is read before the frame");
  assert.equal(frames.length, 1, "one frame is asked for");
  frame();
  assert.equal(textReads(), 2 * perAnswer, "five changes are read as one");
  assert.ok(button());
  change();
  assert.equal(frames.length, 1, "the next change asks for the next frame");
  frame();
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S8
test("a scroll moves the Comment button with its text and does not read the selection again", () => {
  const { document, select, button, textReads, frames, scroll } = setup();
  const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
  scroll();
  assert.equal(button(), null, "a scroll shows no button of its own");
  const rect = { left: 20, top: 200, right: 120, bottom: 220 };
  select([textOf(p), 0], [textOf(p), 4], "some", rect);
  const before = button()!.styles.get("top");
  const reads = textReads();
  rect.top -= 100;
  rect.bottom -= 100;
  scroll();
  scroll();
  assert.ok(button(), "the button stays");
  assert.notEqual(button()!.styles.get("top"), before, "it moved with the text");
  assert.equal(Number.parseFloat(before!) - Number.parseFloat(button()!.styles.get("top")!), 100);
  assert.equal(textReads(), reads, "the selection is not read");
  assert.equal(frames.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S8
test("a scroll hides the Comment button while the pointer is down or the page is busy, as a selection change does", () => {
  for (const cause of ["busy", "pointer"] as const) {
    let busy = false;
    const { document, select, button, textReads, scroll } = setup({ busy: () => busy });
    const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
    select([textOf(p), 0], [textOf(p), 4], "some");
    const reads = textReads();
    if (cause === "busy") busy = true;
    else document.fire("mousedown", { target: p, button: 0 });
    scroll();
    assert.equal(button(), null, cause);
    scroll();
    assert.equal(button(), null, `${cause}: a further scroll does not bring it back`);
    assert.equal(textReads(), reads, cause);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S3
test("a selection that ends at offset 0 of a block finds the block before it among nested blocks, without a search of the document", () => {
  const { document, select, button, click, box, posted, compose } = setup();
  const lines = mapped;
  const intro = document.add("p", lines(1, 1), document.content, "Intro");
  const section = document.add("div", {}, document.content);
  const list = document.add("ul", lines(3, 6), section);
  const one = document.add("li", lines(3, 4), list, "One");
  document.add("li", lines(5, 6), list, "Two");
  const after = document.add("p", lines(8, 8), document.content, "Next");
  const searches: string[] = [];
  const queryAll = document.querySelectorAll.bind(document);
  document.querySelectorAll = (selector: string) => { searches.push(selector); return queryAll(selector); };
  const save = (): number[] => {
    click(button()!);
    (box()!.querySelector("textarea") as any).value = "x";
    click(box()!.querySelectorAll("button").find((candidate) => candidate.textContent === "Save")!);
    const { selection } = posted.at(-1)!.fields;
    compose.result({ kind: "create", ok: true });
    return selection.kind === "block" ? [selection.line, selection.endLine] : [selection.start.line, selection.end.endLine];
  };
  select([textOf(one), 0], [textOf(after), 0], "One Two");
  assert.deepEqual(save(), [3, 6], "the whole list is the block before the next paragraph");
  select([textOf(intro), 0], [textOf(one), 0], "Intro");
  assert.deepEqual(save(), [1, 1], "the block before the first item is outside its list");
  assert.deepEqual(searches.filter((selector) => selector.includes("data-line")), [], "no search of the document");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S10
test("the shortcut pressed before the frame answers the selection as it is then, collapsed or changed", () => {
  const chord = { key: "m", altKey: true, ctrlKey: true };
  for (const next of ["collapsed", "in code", "elsewhere"] as const) {
    const { document, select, button, box, collapseBeforeFrame, textReads, frame } = setup();
    const p = document.add("p", { "data-line": "1" }, document.content, "some selectable text");
    const pre = document.add("pre", { "data-line": "3" }, document.content, "code");
    const other = document.add("p", { "data-line": "5" }, document.content, "another paragraph");
    select([textOf(p), 0], [textOf(p), 4], "some");
    assert.ok(button(), next);
    if (next === "collapsed") collapseBeforeFrame();
    else if (next === "in code") select([textOf(pre), 0], [textOf(pre), 4], "code", undefined, false);
    else select([textOf(other), 0], [textOf(other), 7], "another", undefined, false);
    const calls = document.fire("keydown", { target: p, ...chord });
    if (next === "elsewhere") {
      assert.equal(calls.prevented, 1, next);
      assert.equal(box()!.querySelector("[data-okf-comment-quote]")!.textContent, "another");
    } else {
      assert.equal(box(), null, `${next}: no box on the earlier selection`);
      assert.equal(calls.prevented, 0, `${next}: the key is left alone`);
      assert.equal(button(), null, `${next}: the button of the earlier selection goes`);
    }
    const reads = textReads();
    frame();
    assert.equal(textReads(), reads, `${next}: the frame does not read the answered change again`);
  }
});

/** A setup whose content is the one the module looks up, with a Shiki code block of lines. */
function codeSetup() {
  const made = setup();
  (made.document as any).getElementById = (id: string) => id === "sphinx-myst-preview-content" ? made.document.content : null;
  const codeBlock = (lines: string[], attrs: Record<string, string> = mapped(3, 3 + lines.length + 1),
    parent: FakeElement = made.document.content) => {
    const pre = made.document.add("pre", {}, parent);
    const code = made.document.add("code", attrs, pre);
    // A highlighted block: one span per line, each with its newline, tokens in spans of their own.
    const spans = lines.map((line) => {
      const span = made.document.add("span", { class: "myst-code-line" }, code);
      made.document.add("span", {}, span, line);
      span.appendChild(made.document.createTextNode("\n"));
      return span;
    });
    return { pre, code, tokens: spans.map((span) => textOf(span.childNodes[0] as FakeElement)) };
  };
  const save = (body = "x") => {
    saveComment(made.button, made.box, made.click, body);
    made.compose.result({ kind: "create", ok: true });
    return made.posted.at(-1)!.fields;
  };
  return { ...made, codeBlock, save };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S6
test("a selection over lines and token spans of a code block posts its exact passage and rank", () => {
  const { document, select, button, box, save, codeBlock } = codeSetup();
  const { pre, tokens } = codeBlock(["const first = 1;", "const second = 2;"]);
  // A filename label sits beside the code: it is no part of its text.
  pre.insertBefore(document.createElement("span"), pre.firstChild).textContent = "file.ts";
  select([tokens[0]!, 6], [tokens[1]!, 12], "first = 1;\nconst second");
  assert.ok(button(), "the button shows over code");
  assert.deepEqual(save().target, {
    kind: "code", block: 1, start: { line: 1, column: 7 }, end: { line: 2, column: 12 }, text: "first = 1;\nconst second",
  });
  select([tokens[0]!, 6], [tokens[0]!, 11], "first");
  const calls = document.fire("keydown", { target: document.body, key: "m", altKey: true, ctrlKey: true });
  assert.equal(calls.prevented, 1, "the shortcut opens the box too");
  assert.equal(box()!.querySelector("[data-okf-comment-quote]")!.textContent, "first");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S6
test("a code passage is named by the lines of its block and by the rank of the block in its block of the page", () => {
  const { document, select, save } = codeSetup();
  const list = document.add("ul", mapped(1, 20));
  const item = document.add("li", mapped(1, 20), list);
  const first = document.add("code", mapped(2, 4), document.add("pre", {}, item), "one\n");
  // A one-line block of an unknown language has no line span.
  const second = document.add("code", mapped(6, 8), document.add("pre", {}, item), "x \u{1F600} y\n");
  select([textOf(second), 2], [textOf(second), 6], "\u{1F600} y");
  const fields = save();
  assert.deepEqual(fields.selection, { kind: "block", line: 6, endLine: 8 });
  assert.deepEqual(fields.target,
    { kind: "code", block: 2, start: { line: 1, column: 3 }, end: { line: 1, column: 5 }, text: "\u{1F600} y" });
  select([textOf(first), 0], [textOf(first), 4], "one\n");
  assert.deepEqual(save().target,
    { kind: "code", block: 1, start: { line: 1, column: 1 }, end: { line: 1, column: 3 }, text: "one" },
    "the line break after the passage is left out");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S6
test("a triple click on the last line of a code block, and a selection ending on its pre, stay in the block", () => {
  const { document, select, save, codeBlock } = codeSetup();
  const { pre, tokens } = codeBlock(["alpha", "omega"]);
  const after = document.add("p", mapped(9), document.content, "after");
  select([tokens[1]!, 0], [textOf(after), 0], "omega\n\n");
  assert.deepEqual(save().target.text, "omega");
  select([tokens[0]!, 2], [pre, 1], "pha\nomega");
  assert.deepEqual(save().target,
    { kind: "code", block: 1, start: { line: 1, column: 3 }, end: { line: 2, column: 5 }, text: "pha\nomega" });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S11
test("no code passage in a diagram, included content, footnotes, an editor or raw HTML code", () => {
  const { document, select, button, save, codeBlock } = codeSetup();
  for (const [name, attrs] of [
    ["figure", { class: "myst-diagram-figure" }], ["included", { "data-sphinx-preview-included": "" }],
    ["section", { "data-footnotes": "" }], ["editor", { "data-sphinx-preview-block-editor": "" }],
  ] as const) {
    const { tokens } = codeBlock(["graph"], mapped(3, 5), document.add("div", attrs));
    select([tokens[0]!, 0], [tokens[0]!, 5], "graph");
    assert.equal(button(), null, name);
  }
  // Raw HTML `<pre><code>` reaches the page without its `pre`: it stays a comment on its block, as before.
  const raw = document.add("p", { ...mapped(12), class: "okf-html-block" });
  const code = document.add("code", {}, raw, "raw code");
  select([textOf(code), 0], [textOf(code), 3], "raw");
  assert.equal(save().target, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-012#S11
test("a code passage longer than 10 000 offers nothing; a shorter one of a longer block does", () => {
  const { document, select, button, box, codeBlock, save } = codeSetup();
  const { tokens } = codeBlock(["a".repeat(10001)]);
  select([tokens[0]!, 0], [tokens[0]!, 10001], "a".repeat(10001));
  assert.equal(button(), null, "no button");
  const calls = document.fire("keydown", { target: document.body, key: "m", altKey: true, ctrlKey: true });
  assert.equal(calls.prevented, 0, "the shortcut does nothing");
  assert.equal(box(), null);
  select([tokens[0]!, 1], [tokens[0]!, 10001], "a".repeat(10000));
  assert.ok(button(), "10 000 characters of a longer block");
  assert.equal(save().target.text.length, 10000);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S17
test("CR 618: undo and redo keys in the new comment box run one native command and stay in the box", () => {
  const { document, input, posted } = openAndType();
  const commands: string[] = [];
  (document as any).execCommand = (command: string) => { commands.push(command); return true; };
  const undo = document.fire("keydown", { target: input, key: "z", ctrlKey: true });
  const redo = document.fire("keydown", { target: input, key: "Z", ctrlKey: true, shiftKey: true });
  assert.deepEqual(commands, ["undo", "redo"]);
  assert.deepEqual([undo.prevented, undo.stopped, redo.prevented, redo.stopped], [1, 1, 1, 1]);
  document.fire("keydown", { target: input, key: "z", ctrlKey: true, isComposing: true });
  assert.equal(commands.length, 2, "no command during a composition");
  assert.equal(posted.length, 0);
});
