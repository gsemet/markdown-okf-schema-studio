import * as assert from "node:assert/strict";
import { test } from "node:test";

import { highlightCodeBlocks } from "../../../src/core/render/highlight";
import { installCodeCopy } from "../../../src/page/modules/codeCopy";
import { provideGlobalElement } from "./fakeDom";

type Handler = (event: any) => void;

class FakeElement {
  attrs = new Map<string, string>();
  listeners = new Map<string, Handler[]>();
  styles = new Map<string, string>();
  children: FakeElement[] = [];
  parent: FakeElement | undefined;
  hidden = false;
  innerHTML = "";
  private ownText: string | null = null;
  get textContent(): string | null {
    return this.ownText ?? this.children.map((child) => child.textContent ?? "").join("");
  }
  set textContent(value: string | null) { this.ownText = value; }
  get classList() { return { contains: (name: string) => this.classes.includes(name) }; }
  rect = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  isConnected = true;
  constructor(public tagName: string, public classes: string[] = []) {}
  get style() {
    return { setProperty: (name: string, value: string) => this.styles.set(name, value) };
  }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  removeAttribute(name: string) { this.attrs.delete(name); }
  hasAttribute(name: string) { return this.attrs.has(name); }
  focused = 0;
  focus() { this.focused++; }
  querySelectorAll(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    for (const child of this.children) {
      if (child.matches(selector)) found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
  addEventListener(type: string, handler: Handler) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), handler]);
  }
  append<T extends FakeElement>(child: T): T { child.parent = this; this.children.push(child); return child; }
  appendChild<T extends FakeElement>(child: T): T { return this.append(child); }
  contains(other: FakeElement | null | undefined): boolean {
    for (let node = other; node; node = node.parent) if (node === this) return true;
    return false;
  }
  matches(token: string): boolean {
    if (token.startsWith(".")) return this.classes.includes(token.slice(1));
    if (token.startsWith("#")) return this.attrs.get("id") === token.slice(1);
    if (token.startsWith("[")) return this.attrs.has(token.slice(1, -1));
    return this.tagName.toLowerCase() === token;
  }
  closest(selector: string): FakeElement | null {
    const tokens = selector.split(",").map((token) => token.trim());
    for (let node: FakeElement | undefined = this; node; node = node.parent) {
      if (tokens.some((token) => node!.matches(token))) return node;
    }
    return null;
  }
  querySelector(selector: string): any {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  rectReads = 0;
  getBoundingClientRect() { this.rectReads += 1; return this.rect; }
  fire(type: string, event: Record<string, any> = {}) {
    const calls = { prevented: 0, stopped: 0 };
    const full = { target: this, preventDefault: () => calls.prevented++, stopPropagation: () => calls.stopped++, ...event };
    for (const handler of this.listeners.get(type) ?? []) handler(full);
    return calls;
  }
}

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&#39;": "'" };

// Parses the markup of `highlightCodeBlocks` (pre, code, span, text) into fake elements.
function parseBlock(html: string): FakeElement {
  const root = new FakeElement("root");
  let node = root;
  for (const match of html.matchAll(/<\/(\w+)>|<(\w+)([^>]*)>|([^<]+)/gu)) {
    if (match[1]) {
      node = node.parent ?? root;
    } else if (match[2]) {
      const classes = /class="([^"]*)"/u.exec(match[3])?.[1]?.split(" ") ?? [];
      const element = node.append(new FakeElement(match[2], classes));
      for (const attribute of match[3].matchAll(/([\w-]+)="([^"]*)"/gu)) element.setAttribute(attribute[1], attribute[2]);
      node = element;
    } else {
      const text = node.append(new FakeElement("#text"));
      text.textContent = match[4].replace(/&(?:lt|gt|amp|quot|#x27|#39);/gu, (entity) => ENTITIES[entity]);
    }
  }
  return root.children[0];
}

function escapeCode(code: string): string {
  return code.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function rect(top: number, left: number, width: number, height: number) {
  return { top, left, right: left + width, bottom: top + height, width, height };
}

// The host's answer: undefined holds it (the test answers through `held`).
let reply: { ok: boolean; reason?: string } | undefined = { ok: true };
const held: Array<(result: { ok?: boolean; reason?: string }) => void> = [];

function harness(options: { band?: ReturnType<typeof rect> } = {}) {
  const root = new FakeElement("html");
  const body = root.append(new FakeElement("body"));
  const content = body.append(new FakeElement("main"));
  content.setAttribute("id", "sphinx-myst-preview-content");
  const band = body.append(new FakeElement("div"));
  band.setAttribute("data-sphinx-preview-sticky-headings", "");
  if (options.band) band.rect = options.band; else band.hidden = true;
  const makePre = (text: string, top: number, host: FakeElement = content) => {
    const pre = host.append(new FakeElement("pre"));
    pre.rect = rect(top, 20, 500, 120);
    const label = pre.append(new FakeElement("span", ["myst-code-filename"]));
    label.textContent = "example.py";
    const code = pre.append(new FakeElement("code"));
    code.textContent = text;
    return { pre, code, label };
  };
  const documentListeners = new Map<string, Handler[]>();
  const windowListeners = new Map<string, Handler[]>();
  const timers: Array<{ id: number; callback: () => void; delay: number }> = [];
  let nextTimer = 1;
  const frames: Array<() => void> = [];
  const posted: string[] = [];
  const gestures: boolean[] = [];
  const document = {
    body,
    createElement: (tag: string) => new FakeElement(tag),
    getElementById: (id: string) => id === "sphinx-myst-preview-content" ? content : null,
    querySelector: (selector: string) => body.querySelector(selector),
    elementFromPoint: () => hovered,
    get activeElement() { return active; },
    addEventListener: (type: string, handler: Handler) => documentListeners.set(type, [...(documentListeners.get(type) ?? []), handler]),
  };
  let hovered: FakeElement | null = null;
  let active: FakeElement | null = null;
  const window = {
    innerWidth: 900,
    innerHeight: 800,
    setTimeout: (callback: () => void, delay: number) => { const id = nextTimer++; timers.push({ id, callback, delay }); return id; },
    clearTimeout: (id: number) => { const index = timers.findIndex((timer) => timer.id === id); if (index >= 0) timers.splice(index, 1); },
    addEventListener: (type: string, handler: Handler) => windowListeners.set(type, [...(windowListeners.get(type) ?? []), handler]),
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
  };
  provideGlobalElement(FakeElement);
  const runtime: { hide(): void; refresh(): void } = installCodeCopy(document as never, window as never, (text: string, done, userGesture: boolean) => { posted.push(text); gestures.push(userGesture); held.push(done); if (reply) done(reply); });
  return {
    button(): any { return body.querySelector("[data-sphinx-preview-code-copy]") as any; },
    body, content, band, makePre, posted, gestures, timers, runtime, window,
    // A pointer event and the frame that follows it (the button answers the pointer once per frame).
    over(target: FakeElement, related: FakeElement | null = null) {
      this.overEvent(target, related);
      this.flushFrames();
    },
    overEvent(target: FakeElement, related: FakeElement | null = null) {
      hovered = target;
      for (const handler of documentListeners.get("mouseover") ?? []) handler({ target, relatedTarget: related });
    },
    out(target: FakeElement, related: FakeElement | null) {
      this.outEvent(target, related);
      this.flushFrames();
    },
    outEvent(target: FakeElement, related: FakeElement | null) {
      for (const handler of documentListeners.get("mouseout") ?? []) handler({ target, relatedTarget: related });
    },
    onDocumentClick(handler: Handler) { documentListeners.set("click", [...(documentListeners.get("click") ?? []), handler]); },
    clickWithBubbling(target: FakeElement) {
      const calls = target.fire("click");
      if (calls.stopped === 0) for (const handler of documentListeners.get("click") ?? []) handler({ target });
    },
    fireDocument(type: string, event: Record<string, any>) {
      const calls = { prevented: 0 };
      const full = { preventDefault: () => calls.prevented++, ...event };
      for (const handler of documentListeners.get(type) ?? []) handler(full);
      return calls;
    },
    click(target: FakeElement) { for (const handler of documentListeners.get("click") ?? []) handler({ target }); },
    move(target: FakeElement) { this.moveEvent(target); this.flushFrames(); },
    moveEvent(target: FakeElement) { hovered = target; for (const handler of documentListeners.get("mousemove") ?? []) handler({ target, clientX: 0, clientY: 0 }); },
    // A scroll event and the frame that follows it (what the browser does between two events).
    scroll() { this.scrollEvent(); this.flushFrames(); },
    scrollEvent() { for (const handler of windowListeners.get("scroll") ?? []) handler({}); },
    flushFrames() { for (const callback of frames.splice(0)) callback(); },
    pendingFrames() { return frames.length; },
    pointFrom(target: FakeElement | null) { hovered = target; },
    setActive(target: FakeElement | null) { active = target; },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S6
test("hovering a code block shows the copy button inside its top right corner", () => {
  const t = harness();
  const { pre, code } = t.makePre("print('hi')\n", 100);
  assert.equal(t.button(), null, "no element is added before the first hover");
  t.over(code);
  assert.equal(t.button().getAttribute("type"), "button");
  assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  assert.equal(t.button().hidden, false);
  assert.equal(t.button().styles.get("top"), "106px");
  assert.equal(t.button().styles.get("left"), `${520 - 6 - 26}px`);
  t.out(pre, t.body);
  assert.equal(t.button().hidden, true);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S6
test("the button stays while the pointer moves from the block to the button", () => {
  const t = harness();
  const { pre, code } = t.makePre("a\n", 100);
  t.over(code);
  t.out(pre, t.button());
  assert.equal(t.button().hidden, false);
  t.over(t.button(), code);
  assert.equal(t.button().hidden, false);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S1
test("a click posts the raw code only, without filename or line numbers, and shows a check mark", () => {
  const t = harness();
  const { code } = t.makePre("line one\nline two\n", 100);
  t.over(code);
  const before = t.button().innerHTML;
  const calls = t.button().fire("click");
  assert.deepEqual(t.posted, ["line one\nline two\n"]);
  assert.equal(calls.stopped, 1);
  assert.equal(t.button().getAttribute("aria-label"), "Copied");
  assert.notEqual(t.button().innerHTML, before);
  assert.equal(t.timers.length, 1);
  assert.equal(t.timers[0].delay, 1500);
  t.timers[0].callback();
  assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  assert.equal(t.button().innerHTML, before);
});

test("an unhighlighted block without a code element copies the pre text", () => {
  const t = harness();
  const pre = t.content.append(new FakeElement("pre"));
  pre.rect = rect(100, 20, 500, 120);
  pre.textContent = "plain text";
  t.over(pre);
  t.button().fire("click");
  assert.deepEqual(t.posted, ["plain text"]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S6
test("mousedown on the button is prevented so an open editor keeps focus", () => {
  const t = harness();
  const { code } = t.makePre("a", 100);
  t.over(code);
  assert.equal(t.button().fire("mousedown").prevented, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S9
test("blocks being edited, in a block editor, or holding a diagram are skipped", () => {
  const t = harness();
  const editing = t.makePre("a", 100);
  editing.pre.setAttribute("data-sphinx-preview-editing", "true");
  t.over(editing.code);
  assert.equal(t.button(), null);
  const figure = t.content.append(new FakeElement("figure", ["myst-mermaid-figure"]));
  const diagram = t.makePre("graph TD", 300, figure);
  t.over(diagram.code);
  assert.equal(t.button(), null);
  const editor = t.content.append(new FakeElement("div"));
  editor.setAttribute("data-sphinx-preview-block-editor", "");
  const inEditor = t.makePre("a", 500, editor);
  t.over(inEditor.code);
  assert.equal(t.button(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S9
test("the source panel of a diagram of a registered kind gets no copy button, as that of the older kinds", () => {
  const t = harness();
  const figure = t.content.append(new FakeElement("figure", ["myst-diagram-figure", "myst-excalidraw-figure"]));
  const source = t.makePre('{"type":"excalidraw"}', 300, figure);
  t.over(source.code);
  assert.equal(t.button(), null);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S4
test("a block under the sticky band or visible for less than 30 px hides the button", () => {
  const t = harness({ band: rect(0, 0, 900, 90) });
  const { pre, code } = t.makePre("a", 100);
  t.over(code);
  assert.equal(t.button().hidden, false);
  pre.rect = rect(-40, 20, 500, 120); // 80 px tall, bottom at 80, under the band
  t.scroll();
  assert.equal(t.button().hidden, true);
  pre.rect = rect(50, 20, 500, 120); // top under the band: the button sticks below it
  t.scroll();
  assert.equal(t.button().hidden, false);
  assert.equal(t.button().styles.get("top"), "96px");
  pre.rect = rect(-70, 20, 500, 120); // 20 px visible below the band
  t.scroll();
  assert.equal(t.button().hidden, true);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S6
test("after scrolling stops outside the block the button is hidden, over the block it stays", () => {
  const t = harness();
  const { code } = t.makePre("a", 100);
  t.over(code);
  t.scroll();
  t.timers.at(-1)!.callback();
  assert.equal(t.button().hidden, false);
  t.pointFrom(null);
  t.scroll();
  const settle = t.timers.at(-1)!;
  settle.callback();
  assert.equal(t.button().hidden, true);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S6
test("hide() hides the button, resets the check mark and ignores a detached block", () => {
  const none = harness();
  none.runtime.hide();
  assert.equal(none.button(), null, "nothing to hide, nothing added");
  const t = harness();
  const { pre, code } = t.makePre("a", 100);
  t.over(code);
  t.button().fire("click");
  t.runtime.hide();
  assert.equal(t.button().hidden, true);
  assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  assert.equal(t.timers.length, 0);
  t.over(code);
  pre.isConnected = false;
  t.scroll();
  assert.equal(t.button().hidden, true);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S6
test("a click inside the block hides the button until the pointer moves again", () => {
  const t = harness();
  const { pre, code } = t.makePre("a", 100);
  t.over(code);
  t.click(code);
  assert.equal(t.button().hidden, true);
  pre.setAttribute("data-sphinx-preview-editing", "true");
  t.move(code);
  assert.equal(t.button().hidden, true, "not shown over a block that is being edited");
  pre.removeAttribute("data-sphinx-preview-editing");
  t.move(code);
  assert.equal(t.button().hidden, false);
  t.click(t.button());
  assert.equal(t.button().hidden, false, "a click on the button itself keeps it");
});

const SHAPES: Array<{ name: string; language?: string; attributes?: string; filename?: string; code: string }> = [
  { name: "plain", code: "no language\n\nsecond <b> & line\n" },
  { name: "highlighted", language: "typescript", code: "const a = 1;\n\n  if (a < 2) {\n    run();\n  }\n" },
  { name: "line numbers", language: "python", attributes: ' data-myst-line-numbers="true"', code: "a = 1\n\nb = 2\n" },
  { name: "line numbers from 7", language: "python", attributes: ' data-myst-line-numbers="true" data-myst-line-start="7"', code: "a\nb\n" },
  { name: "emphasized lines", language: "typescript", attributes: ' data-myst-emphasize-lines="2"', code: "one();\ntwo();\nthree();\n" },
  // @tests_req SwRS-MDOKFSTUDIO-GFM-011#S2
  { name: "diff", language: "diff", code: "-a\n+b\n c\n\n+d\n" },
  { name: "diff with line numbers", language: "diff", attributes: ' data-myst-line-numbers="true"', code: "-a\n+b\n c\n" },
  { name: "filename label", filename: "src/example.ts", code: "plain in a labelled block\nsecond\n" },
  { name: "filename label, highlighted, numbered", language: "typescript", filename: "a.ts", attributes: ' data-myst-line-numbers="true"', code: "let x;\n\nlet y;\n" },
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-015#S1
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-015#S3
  { name: "automatically numbered block with an empty line", language: "python", code: "a = 1\n\nb = '<x>'\n" },
  { name: "automatically numbered block of an unknown language", language: "wobblescript", code: "one\n\ntwo & three\n" },
  { name: "multi-line token", language: "typescript", attributes: ' data-myst-line-numbers="true"', code: "/* one\n   two */\nconst s = `a\nb`;\n" },
];

for (const shape of SHAPES) {
  test(`the copied text of a ${shape.name} block is the original code`, () => {
    const classAttribute = shape.language ? ` class="language-${shape.language}"` : "";
    const filename = shape.filename ? ` data-myst-filename="${shape.filename}"` : "";
    const html = highlightCodeBlocks(
      `<pre><code${classAttribute}${filename}${shape.attributes ?? ""}>${escapeCode(shape.code)}</code></pre>`,
    );
    const t = harness();
    const pre = parseBlock(html);
    pre.rect = rect(100, 20, 500, 120);
    t.content.append(pre);
    t.over(pre.querySelector("code"));
    t.button().fire("click");
    assert.deepEqual(t.posted, [shape.code]);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S7
test("in edit mode the button click copies and neither opens nor commits an editor", () => {
  const t = harness();
  const { pre, code } = t.makePre("copy me\n", 100);
  pre.setAttribute("data-sphinx-source-line", "3");
  const opened: unknown[] = [];
  t.onDocumentClick((event) => opened.push(event)); // stands for the block editor opener
  t.over(code);
  t.clickWithBubbling(t.button());
  assert.deepEqual(t.posted, ["copy me\n"]);
  assert.equal(opened.length, 0, "the click never reaches the document handlers");
  t.clickWithBubbling(code);
  assert.equal(opened.length, 1, "a click on the block itself still reaches them");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S8
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S9
test("keyboard: a code block is a tab stop, focusing it shows the button, Tab and Shift+Tab move between them", () => {
  const t = harness();
  const { pre } = t.makePre("print('hi')\n", 100);
  const other = t.makePre("x\n", 300);
  other.pre.setAttribute("data-sphinx-preview-editing", "true");
  t.runtime.refresh();
  assert.equal(pre.getAttribute("tabindex"), "0", "a copyable block is focusable");
  assert.equal(other.pre.getAttribute("tabindex"), null, "a block being edited is not");
  assert.equal(t.button(), null, "tab stops add no element before the first reveal");
  t.fireDocument("focusin", { target: pre });
  assert.equal(t.button().hidden, false, "focus reveals the button");
  assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  const forward = t.fireDocument("keydown", { key: "Tab", target: pre });
  assert.equal(forward.prevented, 1);
  assert.equal(t.button().focused, 1, "Tab moves focus to the button");
  t.fireDocument("focusin", { target: t.button() });
  t.fireDocument("focusout", { target: pre, relatedTarget: t.button() });
  assert.equal(t.button().hidden, false, "the button stays while it holds focus");
  const back = t.fireDocument("keydown", { key: "Tab", shiftKey: true, target: t.button() });
  assert.equal(back.prevented, 1);
  assert.equal(pre.focused, 1, "Shift+Tab returns to the block");
  t.fireDocument("focusout", { target: pre, relatedTarget: null });
  assert.equal(t.button().hidden, true, "focus leaving hides the button");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S8
test("keyboard: activating the focused button copies the code", () => {
  const t = harness();
  const { pre } = t.makePre("print('hi')\n", 100);
  t.fireDocument("focusin", { target: pre });
  // Enter and Space on a button fire its click event.
  t.button().fire("click");
  assert.deepEqual(t.posted, ["print('hi')\n"]);
  assert.equal(t.button().getAttribute("aria-label"), "Copied");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S8
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S9
test("keyboard: scrolling stops with the pointer elsewhere, the focused block keeps its button", () => {
  const t = harness();
  const { pre } = t.makePre("a\n", 100);
  t.fireDocument("focusin", { target: pre });
  t.setActive(pre);
  t.pointFrom(null);
  t.scroll();
  for (const timer of [...t.timers]) timer.callback();
  assert.equal(t.button().hidden, false);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S4
test("the button says Copied only after the host answers ok, and shows the refusal otherwise", () => {
  const saved = reply;
  try {
    reply = undefined; // hold the answer
    const t = harness();
    const { code } = t.makePre("x\n", 100);
    t.over(code);
    t.button().fire("click");
    assert.equal(t.button().getAttribute("aria-label"), "Copy code", "nothing is claimed before the answer");

    held.at(-1)!({ ok: false, reason: "Too large to copy." });
    assert.equal(t.button().getAttribute("aria-label"), "Too large to copy.");
    assert.equal(t.button().getAttribute("title"), "Too large to copy.");
    assert.equal(t.button().innerHTML.includes("M4 4l8 8"), true, "the refusal mark shows");
    assert.equal(t.timers.at(-1)!.delay, 3000, "the refusal stays 3 s");
    t.timers.at(-1)!.callback();
    assert.equal(t.button().getAttribute("aria-label"), "Copy code");
    assert.equal(t.button().getAttribute("title"), null);

    t.button().fire("click");
    held.at(-1)!({ ok: true });
    assert.equal(t.button().getAttribute("aria-label"), "Copied");

    // An answer that comes after a newer click is ignored.
    t.button().fire("click");
    t.button().fire("click");
    held.at(-2)!({ ok: false, reason: "old" });
    assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  } finally {
    reply = saved;
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-018#S4
test("a click the user made carries the gesture flag, a dispatched click does not", () => {
  const t = harness();
  const { code } = t.makePre("a\n", 100);
  t.over(code);
  t.button().fire("click", { isTrusted: true });
  t.button().fire("click", { isTrusted: false });
  assert.deepEqual(t.gestures, [true, false]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S5
test("P-08: scroll events within one frame place the button once, for the position of that frame", () => {
  const t = harness();
  const { pre, code } = t.makePre("a\n", 100);
  t.over(code);
  const reads = pre.rectReads;
  pre.rect = rect(300, 20, 500, 120);
  t.scrollEvent();
  t.scrollEvent();
  t.scrollEvent();
  assert.equal(pre.rectReads, reads, "no layout read in the scroll events themselves");
  assert.equal(t.pendingFrames(), 1, "one frame is asked for, however many events come");
  t.flushFrames();
  assert.equal(pre.rectReads, reads + 1, "one placement for the frame");
  assert.equal(t.button().styles.get("top"), "306px");
  t.scrollEvent();
  assert.equal(t.pendingFrames(), 1, "the next scroll asks for a new frame");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-011#S5
test("a second click within 1.5 s restarts the Copied confirmation from its own answer", () => {
  const saved = reply;
  try {
    reply = undefined; // hold the answers
    const t = harness();
    const { code } = t.makePre("x\n", 100);
    t.over(code);
    t.button().fire("click");
    held.at(-1)!({ ok: true });
    assert.equal(t.button().getAttribute("aria-label"), "Copied");
    assert.equal(t.timers.length, 1);

    t.button().fire("click");
    assert.equal(t.timers.length, 0, "the second click stops the first confirmation");
    assert.equal(t.button().getAttribute("aria-label"), "Copy code", "nothing is claimed before the second answer");
    held.at(-1)!({ ok: true });
    assert.equal(t.button().getAttribute("aria-label"), "Copied");
    assert.deepEqual(t.timers.map((timer) => timer.delay), [1500], "1.5 s from the second confirmation");
    t.timers[0].callback();
    assert.equal(t.button().getAttribute("aria-label"), "Copy code");
  } finally {
    reply = saved;
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S10
test("pointer events between two frames place the button once, on the latest block", () => {
  const t = harness();
  const first = t.makePre("one\n", 100);
  const second = t.makePre("two\n", 300);
  t.overEvent(first.code);
  t.moveEvent(first.code);
  t.outEvent(first.pre, second.code);
  t.overEvent(second.code);
  t.moveEvent(second.code);
  assert.equal(t.button(), null, "nothing happens before the frame");
  assert.equal(t.pendingFrames(), 1, "one frame for all of them");
  t.flushFrames();
  assert.equal(t.button().styles.get("top"), "306px");
  assert.equal(first.pre.rectReads, 0, "the block crossed on the way is not measured");
  assert.equal(second.pre.rectReads, 1, "the button is placed once");

  t.moveEvent(second.code);
  t.flushFrames();
  assert.equal(second.pre.rectReads, 1, "a move within the shown block measures nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S10
test("a pointer that leaves the block hides the button at the next frame, one that leaves the window at once", () => {
  const t = harness();
  const first = t.makePre("one\n", 100);
  const second = t.makePre("two\n", 300);
  t.over(first.code);
  t.outEvent(first.pre, t.body);
  assert.equal(t.button().hidden, false, "until the frame");
  t.flushFrames();
  assert.equal(t.button().hidden, true);

  t.over(first.code);
  t.overEvent(second.code);
  t.outEvent(second.pre, null);
  assert.equal(t.button().hidden, true, "no frame is awaited");
  t.flushFrames();
  assert.equal(t.button().hidden, true, "the waiting move is dropped");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S10
test("a key, a click or a focus change right after a pointer move is answered for the block under the pointer", () => {
  const keyboard = harness();
  const keyed = keyboard.makePre("one\n", 100);
  keyboard.overEvent(keyed.code);
  const calls = keyboard.fireDocument("keydown", { key: "Tab", target: keyed.pre });
  assert.equal(calls.prevented, 1, "Tab goes on to the button of that block");
  assert.equal(keyboard.button().focused, 1);

  const clicking = harness();
  const clicked = clicking.makePre("one\n", 100);
  clicking.overEvent(clicked.code);
  clicking.click(clicked.code);
  assert.equal(clicking.button().hidden, true, "the click inside the block hides the button");
  clicking.flushFrames();
  assert.equal(clicking.button().hidden, true, "and the older move does not bring it back");

  const hidden = harness();
  const patched = hidden.makePre("one\n", 100);
  hidden.overEvent(patched.code);
  hidden.runtime.hide();
  hidden.flushFrames();
  assert.equal(hidden.button(), null, "a content patch drops the waiting move");
});
