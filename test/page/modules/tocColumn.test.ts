import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installTocColumn, LIST_ITEM_TEXT_LIMIT } from "../../../src/page/modules/tocColumn";
import { renderMappedPage, type MappedElement } from "../../session/mappedHtmlDom";

type Handler = (event: any) => void;

class FakeElement {
  attrs = new Map<string, string>();
  listeners = new Map<string, Handler[]>();
  styles = new Map<string, string>();
  children: FakeElement[] = [];
  parent: FakeElement | undefined;
  get parentElement(): FakeElement | null { return this.parent ?? null; }
  ownText: string | null = null;
  rect = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  constructor(public tagName: string, public classes: string[] = []) {}
  get textContent(): string {
    return this.ownText ?? this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) { this.ownText = value; this.children = []; }
  get style() {
    return { setProperty: (name: string, value: string) => this.styles.set(name, value) };
  }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  getAttribute(name: string) { return this.attrs.get(name) ?? null; }
  removeAttribute(name: string) { this.attrs.delete(name); }
  hasAttribute(name: string) { return this.attrs.has(name); }
  addEventListener(type: string, handler: Handler) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), handler]);
  }
  appendChild<T extends FakeElement>(child: T): T { child.parent = this; this.children.push(child); return child; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = undefined; }
  getBoundingClientRect() { return this.rect; }
  matches(token: string): boolean {
    const dot = token.indexOf(".");
    if (dot > 0) return this.matches(token.slice(0, dot)) && this.matches(token.slice(dot));
    if (token.startsWith(".")) return this.classes.includes(token.slice(1));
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
  all(selector: string): FakeElement[] {
    const tokens = selector.split(",").map((token) => token.trim());
    return this.children.flatMap((child) => [
      ...(tokens.some((token) => child.matches(token)) ? [child] : []),
      ...child.all(selector),
    ]);
  }
  cloneNode(deep: boolean): FakeElement {
    const copy = new FakeElement(this.tagName, [...this.classes]);
    copy.ownText = this.ownText;
    if (deep) for (const child of this.children) copy.appendChild(child.cloneNode(true));
    return copy;
  }
  querySelectorAll(selector: string) { return this.all(selector); }
  querySelector(selector: string) { return this.all(selector)[0] ?? null; }
  focused = 0;
  focus() { this.focused += 1; }
  fire(type: string, extra: Record<string, unknown> = {}) {
    const calls = { prevented: 0 };
    for (const handler of this.listeners.get(type) ?? []) handler({ preventDefault: () => calls.prevented++, ...extra });
    return calls;
  }
}

function heading(tag: string, text: string, ...extra: FakeElement[]): FakeElement {
  const element = new FakeElement(tag);
  element.ownText = null;
  const label = new FakeElement("span");
  label.ownText = text;
  element.appendChild(label);
  for (const child of extra) element.appendChild(child);
  return element;
}

function setup(options: { toc?: boolean; saved?: { viewToc?: boolean }; frames?: boolean; listItemsInToc?: boolean } = {}) {
  const content = new FakeElement("div");
  content.attrs.set("id", "sphinx-myst-preview-content");
  const body = new FakeElement("body");
  const root = new FakeElement("html");
  const button = new FakeElement("button");
  button.attrs.set("aria-pressed", "false");
  const toolbar = new FakeElement("div");
  toolbar.rect = { top: 12, left: 0, right: 0, bottom: 84, width: 0, height: 72 };
  const posted: any[] = [];
  let state: Record<string, unknown> | undefined = options.saved;
  const frames: Array<() => void> = [];
  const document = {
    body,
    documentElement: root,
    createElement: (tag: string) => new FakeElement(tag),
    getElementById: (id: string) => (id === "sphinx-myst-preview-content" ? content : null),
    querySelector: (selector: string) => (
      selector === "[data-sphinx-preview-toc-toggle]" ? button
        : selector === "[data-sphinx-preview-toolbar]" ? toolbar
          : null
    ),
  };
  const windowListeners = new Map<string, Handler[]>();
  const timers = new Map<number, { at: number; run: () => void }>();
  let clock = 0;
  let timerId = 0;
  const window = {
    scrollY: 0,
    setTimeout: (run: () => void, delay: number) => { timerId += 1; timers.set(timerId, { at: clock + delay, run }); return timerId; },
    clearTimeout: (id: number) => { timers.delete(id); },
    addEventListener: (type: string, handler: Handler) => {
      windowListeners.set(type, [...(windowListeners.get(type) ?? []), handler]);
    },
    requestAnimationFrame: (callback: () => void) => { frames.push(callback); return frames.length; },
  };
  const scrolled: FakeElement[] = [];
  let changes = 0;
  const toc = installTocColumn(
    document as never,
    window as never,
    {
      postMessage: (message: unknown) => posted.push(message),
      getState: () => state,
      setState: (next: unknown) => { state = next as Record<string, unknown>; },
    },
    {
      documentId: "doc", revision: 1, requestId: 2, initialViewPreferences: { toc: options.toc },
      ...(options.listItemsInToc === undefined ? {} : { listItemsInToc: options.listItemsInToc }),
    },
    (target) => scrolled.push(target as never),
    () => { changes += 1; },
    () => 40,
  );
  const advance = (ms: number) => {
    clock += ms;
    for (const [id, timer] of [...timers]) {
      if (timer.at <= clock) { timers.delete(id); timer.run(); }
    }
  };
  const rail = () => body.children.find((child) => child.attrs.has("data-sphinx-preview-toc-rail"))!;
  const ticks = () => rail().all("button");
  const flush = () => { while (frames.length) frames.shift()!(); };
  const nav = () => body.children.find((child) => child.attrs.has("data-sphinx-preview-toc"))!;
  const entries = () => nav().all("button").filter((entry) => !entry.attrs.has("data-sphinx-preview-toc-twisty"));
  const twisties = () => nav().all("button").filter((entry) => entry.attrs.has("data-sphinx-preview-toc-twisty"));
  const key = (name: string, extra: Record<string, unknown> = {}) => {
    const calls = { prevented: 0 };
    for (const handler of windowListeners.get("keydown") ?? []) handler({ key: name, preventDefault: () => calls.prevented++, ...extra });
    return calls;
  };
  return { key, advance, rail, ticks, toc, window, twisties, content, body, root, button, posted, scrolled, flush, nav, entries, getState: () => state, changes: () => changes, frames };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-047#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S7
test("the TOC is off by default and the page is marked closed", () => {
  const { root, button, nav } = setup();
  assert.equal(root.getAttribute("data-sphinx-preview-toc"), "closed");
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.equal(nav().getAttribute("aria-label"), "Table of contents");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-047#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S1
test("the workspace preference opens the TOC and the saved webview state wins", () => {
  assert.equal(setup({ toc: true }).root.getAttribute("data-sphinx-preview-toc"), "open");
  assert.equal(setup({ toc: true, saved: { viewToc: false } }).root.getAttribute("data-sphinx-preview-toc"), "closed");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S1
test("the entries list h1 to h4 with their level and without the permalink glyph", () => {
  const { content, toc, flush, entries } = setup({ toc: true });
  const permalink = new FakeElement("a", ["headerlink"]);
  permalink.ownText = "¶";
  content.appendChild(heading("h1", "Title", permalink));
  content.appendChild(heading("h2", "Part"));
  content.appendChild(heading("h4", "Deep"));
  content.appendChild(heading("h5", "Too deep"));
  content.appendChild(heading("h3", "Section"));
  toc.refresh();
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Title", "Part", "Deep", "Section"]);
  assert.deepEqual(
    entries().map((entry) => entry.parent!.getAttribute("data-level")),
    ["1", "2", "4", "3"],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S2
test("headings in properties, admonitions, block editors and the sticky band are left out", () => {
  const { content, toc, flush, entries } = setup({ toc: true });
  const properties = new FakeElement("div");
  properties.attrs.set("data-okf-properties", "");
  properties.appendChild(heading("h2", "In properties"));
  const note = new FakeElement("div", ["admonition"]);
  note.appendChild(heading("h2", "In note"));
  const editor = new FakeElement("div");
  editor.attrs.set("data-sphinx-preview-block-editor", "");
  editor.appendChild(heading("h2", "In editor"));
  content.appendChild(properties);
  content.appendChild(note);
  content.appendChild(editor);
  content.appendChild(heading("h2", "Kept"));
  toc.refresh();
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Kept"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S3
test("an empty document shows No headings", () => {
  const { toc, flush, nav, entries } = setup({ toc: true });
  toc.refresh();
  flush();
  assert.equal(entries().length, 0);
  assert.match(nav().textContent, /No headings/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S1
test("the TOC is rebuilt after the content is replaced, once per frame", () => {
  const { content, toc, flush, entries, frames } = setup({ toc: true });
  content.appendChild(heading("h1", "Old"));
  toc.refresh();
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Old"]);
  content.children = [heading("h1", "New one"), heading("h2", "New two")];
  toc.refresh();
  toc.refresh();
  toc.refresh();
  assert.equal(frames.length, 1);
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["New one", "New two"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S6
test("clicking an entry scrolls to its heading and does not navigate", () => {
  const { content, toc, flush, entries, scrolled } = setup({ toc: true });
  const first = content.appendChild(heading("h1", "One"));
  const second = content.appendChild(heading("h2", "Two"));
  toc.refresh();
  flush();
  const calls = entries()[1].fire("click");
  assert.deepEqual(scrolled, [second]);
  assert.equal(calls.prevented, 1);
  entries()[0].fire("click");
  assert.equal(scrolled[1], first);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S5
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S10
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-047#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-047#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-047#S4
test("the toggle opens the TOC, posts the preference, remembers it and builds the entries", () => {
  const { content, button, root, posted, flush, entries, getState, changes } = setup();
  content.appendChild(heading("h1", "Title"));
  button.fire("click");
  flush();
  assert.equal(root.getAttribute("data-sphinx-preview-toc"), "open");
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Title"]);
  assert.deepEqual(posted, [{
    type: "previewViewPreferenceChanged",
    documentId: "doc",
    revision: 1,
    requestId: 2,
    preference: "toc",
    value: true,
  }]);
  assert.equal((getState() as { viewToc?: boolean }).viewToc, true);
  assert.equal(changes(), 1);
  button.fire("click");
  assert.equal(root.getAttribute("data-sphinx-preview-toc"), "closed");
  assert.equal(posted[1].value, false);
  assert.equal(changes(), 2, "the change callback runs once for each press");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S1
test("the column starts 8 px below the toolbar", () => {
  const { nav } = setup({ toc: true });
  assert.equal(nav().styles.get("--sphinx-preview-toc-top"), "92px");
});

function outline(content: FakeElement) {
  const tops: Array<[string, string, number]> = [
    ["h1", "Intro", 0], ["h2", "Setup", 300], ["h3", "Install", 500], ["h2", "Usage", 900], ["h1", "End", 1400],
  ];
  return tops.map(([tag, text, top]) => {
    const element = content.appendChild(heading(tag, text));
    element.rect = { ...element.rect, top, height: 30 };
    return element;
  });
}
const hiddenOf = (entry: FakeElement) => entry.parent!.hasAttribute("hidden");

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S6
test("only parent entries get a twisty with aria-expanded", () => {
  const { content, toc, flush, twisties } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  assert.equal(twisties().length, 2);
  assert.deepEqual(twisties().map((twisty) => twisty.getAttribute("aria-expanded")), ["true", "true"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S6
test("the twisty name says Fold when open and Unfold when folded", () => {
  const { content, toc, flush, twisties } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  const first = twisties()[0];
  const open = first.getAttribute("aria-label")!;
  assert.match(open, /^Fold /u);
  first.fire("click");
  assert.equal(twisties()[0].getAttribute("aria-label"), open.replace(/^Fold /u, "Unfold "));
  twisties()[0].fire("click");
  assert.equal(twisties()[0].getAttribute("aria-label"), open);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S7
test("collapsing a parent hides its descendants, and a rebuild keeps it collapsed", () => {
  const { content, toc, flush, twisties, entries, getState } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  twisties()[0].fire("click");
  assert.equal(twisties()[0].getAttribute("aria-expanded"), "false");
  assert.deepEqual(entries().map(hiddenOf), [false, true, true, true, false]);
  assert.equal((getState() as { tocCollapsed?: string[] }).tocCollapsed?.length, 1);
  content.children = [];
  outline(content);
  toc.refresh();
  flush();
  assert.deepEqual(entries().map(hiddenOf), [false, true, true, true, false]);
  assert.equal(twisties()[0].getAttribute("aria-expanded"), "false");
  twisties()[0].fire("click");
  assert.deepEqual(entries().map(hiddenOf), [false, false, false, false, false]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S5
test("collapsing a middle parent hides only its own subtree", () => {
  const { content, toc, flush, twisties, entries } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  twisties()[1].fire("click");
  assert.deepEqual(entries().map(hiddenOf), [false, false, true, false, false]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S8
test("folding one of two headings with the same level and text folds that one only", () => {
  const { content, toc, flush, twisties, entries } = setup({ toc: true });
  const headings: Array<[string, string]> = [["h1", "Top"], ["h2", "Same"], ["h3", "Under the first"], ["h2", "Same"], ["h3", "Under the second"]];
  const fill = () => headings.forEach(([tag, text]) => content.appendChild(heading(tag, text)));
  fill();
  toc.refresh();
  flush();
  twisties()[1].fire("click");
  content.children = [];
  fill();
  toc.refresh();
  flush();
  assert.deepEqual(entries().map(hiddenOf), [false, false, true, false, false]);
  assert.deepEqual(twisties().map((twisty) => twisty.getAttribute("aria-expanded")), ["true", "false", "true"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S5
test("the current entry follows the reading line and is marked aria-current", () => {
  const { content, toc, window, flush, entries } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  const current = () => entries().map((entry) => entry.getAttribute("aria-current"));
  assert.deepEqual(current(), ["location", null, null, null, null]);
  window.scrollY = 700; // reading line at 740: after Install (500), before Usage (900)
  toc.track();
  assert.deepEqual(current(), [null, null, "location", null, null]);
  assert.equal(entries()[2].parent!.hasAttribute("data-sphinx-preview-toc-current"), true);
  assert.equal(entries()[0].parent!.hasAttribute("data-sphinx-preview-toc-current"), false);
  window.scrollY = 1500;
  toc.track();
  assert.deepEqual(current(), [null, null, null, null, "location"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S5
test("a collapsed parent carries the highlight of a hidden current section", () => {
  const { content, toc, window, flush, entries, twisties } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  window.scrollY = 700;
  toc.track();
  twisties()[0].fire("click");
  assert.deepEqual(entries().map((entry) => entry.getAttribute("aria-current")), ["location", null, null, null, null]);
  twisties()[0].fire("click");
  assert.equal(entries()[2].getAttribute("aria-current"), "location");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S4
test("the scroll tracking reads no layout: tops are cached until remeasure", () => {
  const { content, toc, window, flush, entries } = setup({ toc: true });
  const headings = outline(content);
  toc.refresh();
  flush();
  let reads = 0;
  for (const element of headings) {
    const original = element.getBoundingClientRect.bind(element);
    element.getBoundingClientRect = () => { reads += 1; return original(); };
  }
  window.scrollY = 700;
  toc.track();
  toc.track();
  assert.equal(reads, 0);
  // Zoom or width mode moved Usage up to 600; rects are viewport-relative at scrollY 700.
  const moved = [0, 300, 500, 600, 1400];
  headings.forEach((element, index) => { element.rect = { ...element.rect, top: moved[index] - 700 }; });
  toc.track();
  assert.equal(entries()[2].getAttribute("aria-current"), "location");
  toc.remeasure();
  assert.equal(reads, headings.length);
  assert.equal(entries()[3].getAttribute("aria-current"), "location");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S5
test("the TOC scrolls itself, not the page, to keep the current entry visible", () => {
  const { content, toc, window, flush, nav, entries } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  nav().rect = { top: 0, left: 0, right: 240, bottom: 200, width: 240, height: 200 };
  (nav() as any).scrollTop = 0;
  entries()[4].parent!.rect = { top: 260, left: 0, right: 240, bottom: 290, width: 240, height: 30 };
  window.scrollY = 1500;
  toc.track();
  assert.equal((nav() as any).scrollTop, 90);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S7
test("a click right after a content patch scrolls to the live heading", () => {
  const { content, toc, flush, entries, scrolled } = setup({ toc: true });
  outline(content);
  toc.refresh();
  flush();
  const old = content.children.slice();
  content.children = [];
  const fresh = outline(content);
  toc.refresh(); // the rebuild waits for the next frame
  entries()[1].fire("click");
  assert.equal(scrolled[0], fresh[1]);
  assert.notEqual(scrolled[0], old[1]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S3
test("a repeated heading text is told apart by its occurrence", () => {
  const { content, toc, flush, entries, scrolled } = setup({ toc: true });
  const first = content.appendChild(heading("h2", "Notes"));
  const second = content.appendChild(heading("h2", "Notes"));
  toc.refresh();
  flush();
  content.children = [];
  const freshFirst = content.appendChild(heading("h2", "Notes"));
  const freshSecond = content.appendChild(heading("h2", "Notes"));
  entries()[1].fire("click");
  assert.equal(scrolled[0], freshSecond);
  assert.notEqual(scrolled[0], second);
  assert.notEqual(freshFirst, first);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-050#S2
test("a heading revealed at the reading line becomes current despite a fractional top", () => {
  const { content, toc, window, flush, entries } = setup({ toc: true });
  const headings = outline(content);
  toc.refresh();
  flush();
  headings.forEach((element, index) => {
    element.rect = { ...element.rect, top: [0, 300.4, 500.3, 900.4, 1400][index] };
  });
  toc.remeasure();
  window.scrollY = 860; // reading line at 900; Usage sits at 900.4
  toc.track();
  assert.equal(entries()[3].getAttribute("aria-current"), "location");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-049#S2
test("a comment chip and its hidden body stay out of the entry label, a TODO word chip stays in", () => {
  const { content, toc, flush, entries } = setup({ toc: true });
  const comment = new FakeElement("span", ["okf-comment"]);
  const chip = new FakeElement("span", ["okf-chip", "okf-chip--todo"]);
  chip.ownText = "TODO";
  const body = new FakeElement("span", ["okf-comment-body"]);
  body.ownText = "TODO fix later";
  comment.appendChild(chip);
  comment.appendChild(body);
  const word = new FakeElement("span", ["okf-chip", "okf-chip--todo"]);
  word.ownText = "TODO";
  content.appendChild(heading("h2", "Plan ", comment));
  content.appendChild(heading("h2", "Ship ", word));
  toc.refresh?.();
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Plan", "Ship TODO"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S4
test("with the TOC on, the rail has one tick per heading and marks the section at the reading line", () => {
  const { content, toc, flush, rail, ticks, root } = setup({ toc: true });
  for (const [tag, text] of [["h1", "Title"], ["h2", "Part"], ["h4", "Deep"], ["h5", "Too deep"]]) {
    content.appendChild(heading(tag, text));
  }
  content.children.forEach((child, index) => { child.rect = { ...child.rect, top: index * 100 }; });
  toc.refresh();
  flush();
  assert.equal(root.getAttribute("data-sphinx-preview-toc"), "open");
  assert.equal(rail().getAttribute("tabindex"), "0");
  assert.deepEqual(ticks().map((tick) => tick.getAttribute("aria-label")), ["Title", "Part", "Deep"]);
  assert.equal(ticks().filter((tick) => tick.hasAttribute("data-sphinx-preview-toc-tick-current")).length, 1);
  assert.ok(ticks()[0].hasAttribute("data-sphinx-preview-toc-tick-current"));
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S4
test("hover or focus on the rail opens the overlay, which closes 300 ms after the pointer left", () => {
  const { content, toc, flush, rail, nav, advance } = setup({ toc: true });
  content.appendChild(heading("h1", "Title"));
  toc.refresh();
  flush();
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  rail().fire("mouseenter");
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  rail().fire("mouseleave");
  advance(299);
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  // Moving onto the overlay itself keeps it open.
  nav().fire("mouseenter");
  advance(500);
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  nav().fire("mouseleave");
  advance(300);
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  rail().fire("focusin");
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  rail().fire("focusout");
  advance(300);
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S4
test("Escape closes the overlay at once and puts the focus back on the rail", () => {
  const { content, toc, flush, rail, nav, key } = setup({ toc: true });
  content.appendChild(heading("h1", "Title"));
  toc.refresh();
  flush();
  rail().fire("focusin");
  const calls = key("Escape");
  assert.equal(calls.prevented, 1);
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  assert.equal(rail().focused, 1);
  // Another key leaves it alone.
  rail().fire("focusin");
  key("a");
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  // Opened by the pointer alone, Escape still closes it and the focus stays where it was.
  rail().fire("focusout");
  rail().fire("mouseenter");
  key("Escape");
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  assert.equal(rail().focused, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S9
test("Escape typed elsewhere than on the overlay is left to the handler that owns it", () => {
  const { content, toc, flush, rail, nav, key, body } = setup({ toc: true });
  const field = new FakeElement("textarea");
  content.appendChild(field);
  content.appendChild(heading("h1", "Title"));
  toc.refresh();
  flush();
  rail().fire("mouseenter");
  // The focus is in the text: the key belongs to whoever handles it there, not to the overlay.
  let calls = key("Escape", { target: field });
  assert.equal(calls.prevented, 0);
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  // Already consumed by another handler.
  calls = key("Escape", { target: body, defaultPrevented: true });
  assert.equal(calls.prevented, 0);
  assert.equal(nav().getAttribute("data-sphinx-preview-toc-overlay"), "open");
  // From the overlay itself, and with no focus anywhere (the body), it closes.
  calls = key("Escape", { target: nav().all("button")[0] });
  assert.equal(calls.prevented, 1);
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  rail().fire("mouseenter");
  key("Escape", { target: body });
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
});

test("a click on a tick goes to that heading", () => {
  const { content, toc, flush, ticks, scrolled } = setup({ toc: true });
  const first = heading("h1", "Title");
  const second = heading("h2", "Part");
  content.appendChild(first);
  content.appendChild(second);
  toc.refresh();
  flush();
  const calls = ticks()[1].fire("click");
  assert.equal(calls.prevented, 1);
  assert.deepEqual(scrolled, [second]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-048#S4
test("closing the TOC closes the overlay and an entry click in the overlay closes it", () => {
  const { content, toc, flush, rail, nav, entries, button } = setup({ toc: true });
  content.appendChild(heading("h1", "Title"));
  toc.refresh();
  flush();
  rail().fire("mouseenter");
  entries()[0].fire("click");
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
  rail().fire("mouseenter");
  button.fire("click");
  assert.equal(nav().hasAttribute("data-sphinx-preview-toc-overlay"), false);
});

/** A list item whose first paragraph reads `header`, then a second paragraph. */
function listItem(header: string, attributes: Record<string, string> = {}): FakeElement {
  const item = new FakeElement("li");
  for (const [name, value] of Object.entries(attributes)) item.attrs.set(name, value);
  const first = new FakeElement("p");
  first.ownText = header;
  const body = new FakeElement("p");
  body.ownText = "The system shall brake within 200 ms.";
  item.appendChild(first);
  item.appendChild(body);
  return item;
}

const LONG_LINE = "A requirement whose first line is much longer than the table of contents can show on one line of text";

/** A chapter of list items under two headings, with a nested list and items without wording. */
function listChapter(content: FakeElement): void {
  const before = new FakeElement("ul");
  before.appendChild(listItem("Before any heading"));
  content.appendChild(before);
  content.appendChild(heading("h1", "Braking"));
  const list = new FakeElement("ul");
  const first = list.appendChild(listItem("[SRS_0001] Brake on demand"));
  const nested = new FakeElement("ul");
  nested.appendChild(listItem("a nested item"));
  first.appendChild(nested);
  list.appendChild(listItem("-"));
  list.appendChild(listItem(LONG_LINE));
  content.appendChild(list);
  content.appendChild(heading("h2", "Release"));
  const second = new FakeElement("ol");
  second.appendChild(listItem("Release   on demand"));
  content.appendChild(second);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S2
test("with listItemsInToc on, top-level list items are listed one level below their heading, without a tick", () => {
  const { content, toc, flush, entries, ticks, scrolled } = setup({ toc: true, listItemsInToc: true });
  listChapter(content);
  toc.refresh();
  flush();
  const cut = Array.from(LONG_LINE).slice(0, LIST_ITEM_TEXT_LIMIT - 1).join("").trimEnd() + "\u2026";
  assert.deepEqual(entries().map((entry) => entry.textContent), [
    "Before any heading",
    "Braking",
    "[SRS_0001] Brake on demand",
    cut,
    "Release",
    "Release on demand",
  ], "a nested item and an item without a letter or digit are left out; a long first line is cut");
  assert.equal(Array.from(cut).length, LIST_ITEM_TEXT_LIMIT);
  assert.deepEqual(entries().map((entry) => entry.parent!.getAttribute("data-level")), ["1", "1", "2", "2", "2", "3"]);
  assert.deepEqual(ticks().map((tick) => tick.getAttribute("aria-label")), ["Braking", "Release"]);
  assert.equal(entries()[2].parent!.all("button").length, 1, "the row of an item holds its entry button only, no twisty");
  entries()[2].fire("click");
  assert.equal(scrolled.at(-1)?.tagName, "li", "a click goes to the item");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S3
test("a list item is a leaf: a deeper heading after it belongs to the heading before the item", () => {
  const { content, toc, flush, entries, twisties } = setup({ toc: true, listItemsInToc: true });
  const before = new FakeElement("ul");
  before.appendChild(listItem("Before any heading"));
  content.appendChild(before);
  content.appendChild(heading("h2", "Overview"));
  content.appendChild(heading("h1", "Top"));
  const list = new FakeElement("ul");
  list.appendChild(listItem("First"));
  list.appendChild(listItem("Second"));
  content.appendChild(list);
  content.appendChild(heading("h3", "Deep"));
  toc.refresh();
  flush();
  const hasTwisty = (entry: FakeElement) => entry.parent!.all("button").some((button) => button.attrs.has("data-sphinx-preview-toc-twisty"));
  assert.deepEqual(entries().map((entry) => [entry.textContent, hasTwisty(entry)]), [
    ["Before any heading", false],
    ["Overview", false],
    ["Top", true],
    ["First", false],
    ["Second", false],
    ["Deep", false],
  ], "no item gets a twisty; Top folds its items and Deep");
  assert.equal(twisties().length, 1);
  twisties()[0]!.fire("click");
  assert.deepEqual(entries().map(hiddenOf), [false, false, false, true, true, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S2
test("the generated [TOC] list, footnotes, table cells and hidden panels are not listed", () => {
  const { content, toc, flush, entries } = setup({ toc: true, listItemsInToc: true });
  content.appendChild(heading("h1", "Top"));
  const wrap = (tag: string, attributes: Record<string, string>, classes: string[] = []): FakeElement => {
    const container = new FakeElement(tag, classes);
    for (const [name, value] of Object.entries(attributes)) container.attrs.set(name, value);
    const list = new FakeElement("ul");
    list.appendChild(listItem("Inside " + tag));
    container.appendChild(list);
    return content.appendChild(container);
  };
  wrap("nav", {}, ["okf-toc"]);
  wrap("section", {}, ["footnotes"]);
  wrap("table", {});
  wrap("div", { hidden: "" });
  const kept = new FakeElement("ul");
  kept.appendChild(listItem("A document item"));
  content.appendChild(kept);
  toc.refresh();
  flush();
  assert.deepEqual(entries().map((entry) => entry.textContent), ["Top", "A document item"]);
});

/** The fake copy of an element of a rendered page: its tag, classes, attributes, text and children. */
function fakeOf(element: MappedElement): FakeElement {
  const copy = new FakeElement(element.tagName.toLowerCase(), (element.getAttribute("class") ?? "").split(/\s+/u).filter(Boolean));
  for (const name of ["hidden", "id"]) {
    const value = element.getAttribute(name);
    if (value !== null) copy.attrs.set(name, value);
  }
  for (const child of element.children) copy.appendChild(fakeOf(child));
  // The text of the element itself, children included: the fake reads no text node.
  copy.ownText = element.textContent;
  return copy;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S2
test("on a rendered page, the items of the [TOC] list, of the footnotes and of a table cell are not listed", async () => {
  const source = [
    "# Top", "", "[TOC]", "", "## Second", "",
    "- A document item[^1]", "- Another item", "",
    "| A | B |", "| --- | --- |", "| <ul><li>cell item</li></ul> | x |", "",
    "[^1]: A footnote.", "",
  ].join("\n");
  const page = await renderMappedPage(source, "/w/spec.md", "file:///w/spec.md");
  const main = page.document.querySelector("main")!;
  assert.ok(main.querySelector("nav.okf-toc") && main.querySelector("section.footnotes") && main.querySelector("table"),
    "the renderer emits the markup the exclusions name");
  const { content, toc, flush, entries } = setup({ toc: true, listItemsInToc: true });
  for (const child of main.children) content.appendChild(fakeOf(child));
  toc.refresh();
  flush();
  // The footnote reference of the first item is part of its first line, as on the page. The
  // hidden "Footnotes" heading of the footnotes section is a heading (SwRS-MDOKFSTUDIO-PREVIEW-049),
  // not a list item, so it is left out of this check.
  const listed = entries().map((entry) => entry.textContent).filter((text) => text !== "Footnotes");
  assert.deepEqual(listed, ["Top", "Second", "A document item1", "Another item"],
    "the headings and the items of the document's own list only");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S5
test("with listItemsInToc off or absent, the default, the TOC lists the headings only", () => {
  for (const options of [{ toc: true, listItemsInToc: false }, { toc: true }]) {
    const { content, toc, flush, entries } = setup(options);
    listChapter(content);
    toc.refresh();
    flush();
    assert.deepEqual(entries().map((entry) => entry.textContent), ["Braking", "Release"]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S4
test("at a list item, the TOC marks the item and the rail marks the tick of its section", () => {
  const { content, toc, window, flush, entries, ticks } = setup({ toc: true, listItemsInToc: true });
  content.appendChild(heading("h1", "Braking"));
  const list = new FakeElement("ul");
  list.appendChild(listItem("Brake on demand"));
  content.appendChild(list);
  content.appendChild(heading("h2", "Release"));
  const tops = new Map<string, number>([["Braking", 100], ["Brake on demand", 300], ["Release", 900]]);
  for (const element of content.all("h1, h2, li")) {
    const label = element.tagName === "li" ? element.children[0]!.textContent : element.textContent;
    element.rect = { ...element.rect, top: tops.get(label) ?? 5000 };
  }
  toc.refresh();
  flush();
  window.scrollY = 300; // reading line at 340: after the item (300), before Release (900)
  toc.track();
  assert.deepEqual(entries().map((entry) => entry.getAttribute("aria-current")), [null, "location", null]);
  assert.deepEqual(ticks().map((tick) => tick.hasAttribute("data-sphinx-preview-toc-tick-current")), [true, false]);
});
