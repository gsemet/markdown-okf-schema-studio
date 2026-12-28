import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installFindBar, type FindHooks, type FindReplaceAnswer, type FindSourceBlock } from "../../../src/page/modules/findBar";
import { FakeDocument, FakeElement, FakeText, provideGlobalElement } from "./fakeDom";

/** The fake element with the parts of the DOM the find bar reads and writes. */
class El extends FakeElement {
  value = "";
  hidden: boolean | string = false;
  disabled = false;
  innerHTML = "";
  className = "";
  focused = false;
  get isConnected(): boolean { return true; }
  get parentElement(): El | null { return this.parentNode as El | null; }
  get style() { return { setProperty: (name: string, value: string) => this.styles.set(name, value) }; }
  focus(): void { (this.ownerDocument as Page).activeElement = this; }
  blur(): void { if ((this.ownerDocument as Page).activeElement === this) (this.ownerDocument as Page).activeElement = null; }
  select(): void { /* the field text is selected */ }
  scrollIntoView(): void { (this.ownerDocument as Page).scrolled.push(this); }
  getAttribute(name: string): string | null {
    if (name === "hidden" && this.hidden !== false) return this.hidden === true ? "" : String(this.hidden);
    return super.getAttribute(name);
  }
}
class Text extends FakeText {
  get parentElement(): El | null { return this.parentNode as El | null; }
}
provideGlobalElement(El);

class Page extends FakeDocument {
  activeElement: El | null = null;
  scrolled: El[] = [];
  createElement(tag: string) { const element = new El(tag.toUpperCase()); element.ownerDocument = this; return element; }
  createTextNode(text: string) { return new Text(text); }
  /** An element with children given as text or elements. */
  node(tag: string, children: Array<string | El>, attrs: Record<string, string> = {}, parent: El = this.content as El): El {
    const element = this.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    for (const child of children) element.appendChild(typeof child === "string" ? this.createTextNode(child) : child);
    parent.appendChild(element);
    return element;
  }
}

interface Painted { ranges: unknown[]; current: unknown }

function setup(options: {
  blocked?: string;
  sourceOf?: (element: Element) => FindSourceBlock | undefined;
  rect?: { top: number; bottom: number; height: number; left?: number; right?: number };
  canRestoreFocus?: (target: Element) => boolean;
  /** The host answers only when the test calls `held[i].done(...)`. */
  holdAnswers?: boolean;
} = {}) {
  const page = new Page();
  const keyListeners: Array<(event: any) => void> = [];
  const focusListeners: Array<() => void> = [];
  // Timers run only when the test calls `tick()`.
  const timers = new Map<number, { run: () => void; delay: number }>();
  let nextTimer = 1;
  const delays: number[] = [];
  const tick = (): void => {
    const due = [...timers.entries()];
    timers.clear();
    for (const [, timer] of due) timer.run();
  };
  const window = {
    navigator: { platform: "Linux" },
    innerHeight: 800,
    getComputedStyle: (element: { overflowX?: string; fontSize?: string }) => ({
      overflowX: element.overflowX ?? "visible", fontSize: element.fontSize ?? "16px",
    }),
    setTimeout: (run: () => void, delay: number) => {
      timers.set(nextTimer, { run, delay });
      delays.push(delay);
      return nextTimer++;
    },
    clearTimeout: (id: number) => { timers.delete(id); },
    addEventListener: (type: string, listener: (event: any) => void) => {
      if (type === "keydown") keyListeners.push(listener);
      if (type === "focus") focusListeners.push(listener as () => void);
    },
  };
  const painted: Painted[] = [];
  const asked: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const answers: FindReplaceAnswer[] = [];
  const held: Array<{ payload: Record<string, unknown>; done: (result: FindReplaceAnswer) => void }> = [];
  const revealed: Element[] = [];
  /** The revision of the render the page shows; a test raises it with the new content. */
  const shown = { revision: 1 };
  const hooks: FindHooks = {
    content: () => page.content as unknown as Element,
    prepare: () => undefined,
    sourceBlockOf: options.sourceOf ?? (() => undefined),
    replaceBlockedReason: () => options.blocked,
    reveal: (target) => { revealed.push(target); return false; },
    ask: (type, payload, done) => {
      asked.push({ type, payload });
      if (options.holdAnswers) held.push({ payload, done });
      else done(answers.shift() ?? { ok: true, replaced: 0, skipped: 0 });
    },
    onLayoutChange: () => undefined,
    revision: () => shown.revision,
    ownScroll: (run) => run(),
    paint: (ranges, current) => { painted.push({ ranges: [...ranges], current }); },
    createRange: (match) => ({ match, getBoundingClientRect: () => options.rect ?? { top: 100, bottom: 120, height: 20 } }) as unknown as Range,
    selectedText: () => "",
    ...(options.canRestoreFocus ? { canRestoreFocus: options.canRestoreFocus } : {}),
  } as FindHooks;
  const bar = installFindBar(page as never, window as never, hooks);
  const key = (init: Record<string, unknown>, target: unknown = page.body) => {
    let prevented = 0;
    let stopped = 0;
    const event = { target, preventDefault: () => prevented++, stopPropagation: () => stopped++, ...init };
    for (const listener of keyListeners) listener(event);
    return { prevented, stopped };
  };
  const query = <T extends El>(selector: string): T => {
    const found = page.querySelector(selector) as T | null;
    assert.ok(found, selector);
    return found;
  };
  const type = (field: string, text: string): void => {
    const element = query(field);
    element.value = text;
    for (const listener of element.listeners.get("input") ?? []) listener({ target: element });
  };
  const click = (selector: string): void => {
    for (const listener of query(selector).listeners.get("click") ?? []) listener({ target: query(selector) });
  };
  const focusWindow = (): void => { for (const listener of focusListeners) listener(); };
  return { page, bar, key, focusWindow, query, type, click, painted, asked, answers, held, revealed, hooks, tick, timers, delays, shown };
}

const COUNT = "[data-find-count]";
const text = (harness: ReturnType<typeof setup>, selector: string): string => harness.query(selector).textContent;

/** h1 "Studio notes", p "The Studio preview and the studio" (second one inside strong), a table cell. */
function render(page: Page): void {
  page.node("h1", ["Studio notes"]);
  const strong = page.node("strong", ["studio"], {}, page.createElement("x") as El);
  page.node("p", ["The Studio preview and the ", strong, " plus Pre", page.node("em", ["view"], {}, page.createElement("x") as El)]);
  page.node("td", ["a studio cell"]);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
test("the field takes the focus back when the window focus returns to the page body", () => {
  const harness = setup();
  render(harness.page);
  harness.focusWindow();
  assert.equal(harness.page.activeElement, null, "a closed bar takes nothing");
  harness.key({ code: "KeyF", ctrlKey: true });
  harness.page.activeElement = harness.page.body as never;
  harness.focusWindow();
  assert.equal(harness.page.activeElement, harness.query("[data-find-input]"));
  const other = harness.page.createElement("button");
  harness.page.activeElement = other;
  harness.focusWindow();
  assert.equal(harness.page.activeElement, other, "another control keeps its focus");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
test("Ctrl+F opens the bar with the field focused", () => {
  const harness = setup();
  render(harness.page);
  const result = harness.key({ code: "KeyF", ctrlKey: true });
  assert.deepEqual(result, { prevented: 1, stopped: 1 }, "the key is taken before VS Code's webview find sees it");
  assert.equal(harness.bar.isOpen(), true);
  assert.equal(harness.query("[data-sphinx-preview-find]").hidden, false);
  assert.equal(harness.page.activeElement, harness.query("[data-find-input]"));
  assert.equal(harness.key({ code: "KeyF", metaKey: true }).prevented, 0, "Cmd+F is not the shortcut on Linux and Windows");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
// The page used to leave the key to an editor field (the bar then opened one host round trip later,
// and the keys typed meanwhile went into the field): it now takes the key there too.
test("Ctrl+F inside an editor field opens the bar at once; Escape gives the focus back to the field", () => {
  const harness = setup();
  render(harness.page);
  const inEditor = harness.page.node("textarea", []);
  inEditor.focus();
  assert.deepEqual(harness.key({ code: "KeyF", ctrlKey: true }, inEditor), { prevented: 1, stopped: 1 },
    "the key is taken from the field, before VS Code sees it");
  assert.equal(harness.bar.isOpen(), true);
  const field = harness.query("[data-find-input]");
  assert.equal(harness.page.activeElement, field, "the next keys go to the query");
  assert.equal(harness.key({ code: "F3" }, inEditor).prevented, 0, "F3 in an editor field stays with the field");
  harness.key({ key: "Escape" }, field);
  assert.equal(harness.bar.isOpen(), false);
  assert.equal(harness.page.activeElement, inEditor, "the focus returns to the editor field");
  for (const tag of ["input", "select"]) {
    const other = harness.page.node(tag, []);
    other.focus();
    assert.equal(harness.key({ code: "KeyF", ctrlKey: true }, other).prevented, 1, tag);
    assert.equal(harness.page.activeElement, field, tag);
    harness.key({ key: "Escape" }, field);
  }
  const alt = harness.key({ code: "KeyF", ctrlKey: true, altKey: true }, inEditor);
  const shift = harness.key({ code: "KeyF", ctrlKey: true, shiftKey: true }, inEditor);
  assert.deepEqual([alt.prevented, shift.prevented, harness.bar.isOpen()], [0, 0, false], "Ctrl+Alt+F and Ctrl+Shift+F are not the shortcut");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
test("Escape does not give the focus back to a field the page refuses (an editor whose final save is on its way)", () => {
  let refused = true;
  const harness = setup({ canRestoreFocus: () => !refused });
  render(harness.page);
  const inEditor = harness.page.node("textarea", []);
  inEditor.focus();
  harness.key({ code: "KeyF", ctrlKey: true }, inEditor);
  const field = harness.query("[data-find-input]");
  harness.key({ key: "Escape" }, field);
  assert.equal(harness.bar.isOpen(), false);
  assert.equal(harness.page.activeElement, null, "the closed field let the focus go; the editor field did not get it");
  refused = false;
  inEditor.focus();
  harness.key({ code: "KeyF", ctrlKey: true }, inEditor);
  harness.key({ key: "Escape" }, field);
  assert.equal(harness.page.activeElement, inEditor, "an accepted field gets the focus back");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S1
test("Escape and the Close button give the focus back without scrolling to what takes it", () => {
  for (const how of ["Escape", "Close button"]) {
    const harness = setup();
    render(harness.page);
    const before = harness.page.node("textarea", []);
    before.focus();
    harness.key({ code: "KeyF", ctrlKey: true }, before);
    const given: unknown[] = [];
    const focus = before.focus.bind(before);
    before.focus = (options?: unknown): void => { given.push(options); focus(); };
    if (how === "Escape") harness.key({ key: "Escape" }, harness.query("[data-find-input]"));
    else harness.click("[data-find-close]");
    assert.equal(harness.bar.isOpen(), false, how);
    assert.equal(harness.page.activeElement, before, how);
    assert.deepEqual(given, [{ preventScroll: true }], how);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
test("the query starts with the text selected in the editor field the bar opens from", () => {
  const harness = setup();
  render(harness.page);
  const inEditor = harness.page.node("textarea", []);
  inEditor.value = "The Studio preview";
  Object.assign(inEditor, { selectionStart: 4, selectionEnd: 10 });
  inEditor.focus();
  harness.key({ code: "KeyF", ctrlKey: true }, inEditor);
  assert.equal(harness.query("[data-find-input]").value, "Studio");
  assert.equal(text(harness, COUNT), "1 of 4");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
test("an open request while the reader is in the bar changes nothing; Ctrl+F in the bar selects the query again", () => {
  const harness = setup();
  render(harness.page);
  harness.key({ code: "KeyF", ctrlKey: true });
  const field = harness.query("[data-find-input]");
  let selected = 0;
  field.select = () => { selected += 1; };
  harness.type("[data-find-input]", "studio");
  harness.key({ code: "Enter" , key: "Enter" }, field);
  assert.equal(text(harness, COUNT), "2 of 4");
  const paints = harness.painted.length;

  // The host's find command, posted for the same key: no second bar, no new focus, no new search.
  harness.bar.open();
  assert.equal(harness.page.querySelectorAll("[data-find-input]").length, 1);
  assert.equal(harness.page.activeElement, field);
  assert.equal(selected, 0, "the query is not selected again: the next key does not replace it");
  assert.equal(field.value, "studio");
  assert.equal(text(harness, COUNT), "2 of 4", "the current match is kept");
  assert.equal(harness.painted.length, paints, "nothing searched again");

  // Ctrl+F pressed again in the bar selects the query, as in VS Code.
  assert.deepEqual(harness.key({ code: "KeyF", ctrlKey: true }, field), { prevented: 1, stopped: 1 });
  assert.equal(selected, 1);

  // With the focus elsewhere, an open request takes the reader back to the query.
  const other = harness.page.node("button", []);
  other.focus();
  harness.bar.open();
  assert.equal(harness.page.activeElement, field);
  assert.equal(selected, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S1
test("typing paints every match of the rendered text, across inline markup, and counts them", () => {
  const harness = setup();
  render(harness.page);
  harness.bar.open();
  harness.type("[data-find-input]", "studio");
  assert.equal(text(harness, COUNT), "1 of 4");
  assert.equal(harness.painted.at(-1)!.ranges.length, 4);
  harness.type("[data-find-input]", "preview");
  assert.equal(text(harness, COUNT), "1 of 2", "Pre + <em>view</em> is one match");
  harness.type("[data-find-input]", "nothing here");
  assert.equal(text(harness, COUNT), "No results");
  assert.equal(harness.painted.at(-1)!.ranges.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S1
test("Enter, Shift+Enter and F3 walk the matches and wrap around; Escape closes and clears the paint", () => {
  const harness = setup();
  render(harness.page);
  harness.page.body.appendChild(harness.page.createElement("button"));
  const before = harness.page.createElement("button") as El;
  before.focus();
  harness.bar.open();
  harness.type("[data-find-input]", "studio");
  const field = harness.query("[data-find-input]");
  harness.key({ key: "Enter", target: field }, field);
  assert.equal(text(harness, COUNT), "2 of 4");
  harness.key({ key: "Enter", shiftKey: true }, field);
  harness.key({ key: "Enter", shiftKey: true }, field);
  assert.equal(text(harness, COUNT), "4 of 4");
  harness.key({ key: "Enter" }, field);
  assert.equal(text(harness, COUNT), "1 of 4");
  harness.key({ code: "F3" });
  assert.equal(text(harness, COUNT), "2 of 4");
  harness.key({ code: "F3", shiftKey: true });
  assert.equal(text(harness, COUNT), "1 of 4");

  const escape = harness.key({ key: "Escape" }, field);
  assert.equal(escape.prevented, 1);
  assert.equal(harness.bar.isOpen(), false);
  assert.equal(harness.query("[data-sphinx-preview-find]").hidden, true);
  assert.equal(harness.painted.at(-1)!.ranges.length, 0);
  assert.equal(harness.page.activeElement, before, "the focus returns to where it was");
  assert.equal(harness.key({ code: "F3" }).prevented, 0, "F3 is free again once the bar is closed");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S6
test("match case, whole word and regular expression narrow the matches; a bad expression shows its reason", () => {
  const harness = setup();
  render(harness.page);
  harness.bar.open();
  harness.type("[data-find-input]", "studio");
  harness.click("[data-find-case]");
  assert.equal(text(harness, COUNT), "1 of 2");
  assert.equal(harness.query("[data-find-case]").getAttribute("aria-pressed"), "true");
  harness.click("[data-find-case]");
  harness.type("[data-find-input]", "pre");
  harness.click("[data-find-word]");
  assert.equal(text(harness, COUNT), "No results", "'Pre' / 'preview' are not the word 'pre'");
  harness.click("[data-find-word]");
  harness.click("[data-find-regex]");
  harness.type("[data-find-input]", "stud(io");
  const field = harness.query("[data-find-input]");
  assert.equal(field.getAttribute("aria-invalid"), "true");
  assert.notEqual(text(harness, COUNT), "");
  harness.type("[data-find-input]", "stud(io)");
  assert.equal(field.getAttribute("aria-invalid"), "false");
  assert.equal(text(harness, COUNT), "1 of 4");
  harness.key({ altKey: true, code: "KeyR" }, field);
  assert.equal(harness.query("[data-find-regex]").getAttribute("aria-pressed"), "false", "Alt+R toggles the expression");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("hidden text, controls and formula markup are not searched, a folded section is", () => {
  const harness = setup();
  const page = harness.page;
  page.node("p", ["visible secret"]);
  page.node("p", ["hidden secret"], { hidden: "" });
  page.node("button", ["button secret"]);
  page.node("span", ["mathml secret"], { class: "katex-mathml" });
  const folded = page.node("p", ["folded secret"], { hidden: "until-found" });
  harness.bar.open();
  harness.type("[data-find-input]", "secret");
  assert.equal(text(harness, COUNT), "1 of 2");
  assert.ok(harness.painted.at(-1)!.ranges.length === 2);
  harness.bar.next();
  assert.ok(harness.revealed.includes(folded as unknown as Element), "the section of the match is unfolded before it is shown");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("a match is scrolled to the middle only when it is outside the pane", () => {
  const inView = setup();
  render(inView.page);
  inView.bar.open();
  inView.type("[data-find-input]", "studio");
  assert.equal(inView.page.scrolled.length, 0, "a match already in view does not scroll");

  const below = setup({ rect: { top: 900, bottom: 920, height: 20 } });
  render(below.page);
  below.bar.open();
  below.type("[data-find-input]", "studio");
  assert.ok(below.page.scrolled.length > 0, "a match under the pane is brought to the middle");
});

/** A table that scrolls sideways: a 393 px box (left 0) holding 1257 px, scrolled by `scrollLeft`. */
function wideTable(page: Page, scrollLeft: number) {
  const table = page.node("table", []) as El & Record<string, unknown>;
  Object.assign(table, {
    overflowX: "auto", clientWidth: 393, scrollWidth: 1257, clientLeft: 0, scrollLeft,
    getBoundingClientRect: () => ({ left: 0, right: 393, top: 0, bottom: 300, width: 393, height: 300 }),
  });
  page.node("td", ["a needle cell"], {}, table);
  return table as unknown as El & { scrollLeft: number };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S3
test("a hit left of a sideways-scrolled table box scrolls the box back to it, with a margin", () => {
  const harness = setup({ rect: { top: 100, bottom: 120, height: 20, left: -665, right: -622 } });
  const table = wideTable(harness.page, 864);
  harness.bar.open();
  harness.type("[data-find-input]", "needle");
  assert.equal(table.scrollLeft, 864 - 665 - 16, "the range starts 16 px inside the box");
  assert.equal(harness.page.scrolled.length, 0, "a hit in view vertically is not centred");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S3
test("a hit right of a sideways-scrolled table box scrolls the box forward to it", () => {
  const harness = setup({ rect: { top: 100, bottom: 120, height: 20, left: 500, right: 560 } });
  const table = wideTable(harness.page, 0);
  harness.bar.open();
  harness.type("[data-find-input]", "needle");
  assert.equal(table.scrollLeft, 560 - (393 - 16), "the range ends 16 px inside the box");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S3
test("a hit already inside the table box does not write scrollLeft", () => {
  const harness = setup({ rect: { top: 100, bottom: 120, height: 20, left: 100, right: 160 } });
  const table = wideTable(harness.page, 300);
  let writes = 0;
  Object.defineProperty(table, "scrollLeft", { get: () => 300, set: () => { writes++; } });
  harness.bar.open();
  harness.type("[data-find-input]", "needle");
  assert.equal(writes, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S3
test("a hit under the right margin of a code block scrolls the block until the margin is clear of it", () => {
  // A 400 px code block in 20 px text: the last 20 px inside its border cover the text.
  const harness = setup({ rect: { top: 100, bottom: 120, height: 20, left: 342, right: 382 } });
  const block = harness.page.node("pre", []) as El & Record<string, unknown>;
  Object.assign(block, {
    overflowX: "auto", fontSize: "20px", clientWidth: 400, scrollWidth: 900, clientLeft: 0, scrollLeft: 0,
    getBoundingClientRect: () => ({ left: 0, right: 400, top: 0, bottom: 300, width: 400, height: 300 }),
  });
  harness.page.node("code", ["a needle line"], {}, block);
  harness.bar.open();
  harness.type("[data-find-input]", "needle");
  assert.equal(block.scrollLeft, 382 - (400 - 20), "the range ends one margin inside the box");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S2
test("replace all sends the source block, the occurrence and the expanded replacement of each match", () => {
  const block = (line: number, element: Element) => ({ line, endLine: line, element });
  const tag = (node: Element): string => node.tagName;
  const harness = setup({
    sourceOf: (element) => {
      // The h1 is mapped to line 1 and the paragraph to line 3; the table cell is not replaceable.
      for (let node: Element | null = element; node; node = node.parentElement) {
        if (tag(node) === "H1") return block(1, node);
        if (tag(node) === "P") return block(3, node);
      }
      return undefined;
    },
  });
  render(harness.page);
  harness.page.node("td", ["Studio in a cell"]);
  harness.answers.push({ ok: true, replaced: 2, skipped: 1 });
  harness.bar.open({ replace: true });
  harness.click("[data-find-regex]");
  harness.click("[data-find-case]");
  harness.type("[data-find-input]", "(S)tudio");
  harness.type("[data-find-replace-input]", "$1ite");
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview", "the cell match is counted");
  harness.click("[data-find-replace-all]");
  assert.equal(harness.asked.length, 1);
  assert.equal(harness.asked[0]!.type, "previewFindReplace");
  assert.deepEqual(harness.asked[0]!.payload.items, [
    { line: 1, endLine: 1, find: "Studio", occurrence: 0, occurrences: 1, replacement: "Site" },
    { line: 3, endLine: 3, find: "Studio", occurrence: 0, occurrences: 1, replacement: "Site" },
  ]);
  assert.match(text(harness, "[data-find-note]"), /^Replaced 2 matches; 2 matches cannot be replaced from the preview$/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S5
test("replace replaces the current match only and moves on; a refusal of the host is shown", () => {
  const harness = setup({ sourceOf: (element) => ({ line: 2, endLine: 2, element: element.closest?.("p") ?? element }) });
  harness.page.node("p", ["one studio, two studio, three Studio"]);
  harness.answers.push({ ok: true, replaced: 1, skipped: 0 }, { ok: false, reason: "The preview is out of date." });
  harness.bar.open({ replace: true });
  harness.type("[data-find-input]", "studio");
  harness.type("[data-find-replace-input]", "site");
  harness.bar.next();
  harness.click("[data-find-replace]");
  assert.deepEqual(harness.asked[0]!.payload.items, [
    { line: 2, endLine: 2, find: "studio", occurrence: 1, occurrences: 2, replacement: "site" },
  ]);
  assert.equal(text(harness, "[data-find-note]"), "Replaced 1 match");
  harness.key({ key: "Enter" }, harness.query("[data-find-replace-input]"));
  assert.equal(text(harness, "[data-find-note]"), "The preview is out of date.");
});

/** The paragraphs are mapped to their own source line; the table cells are not replaceable. */
const mapParagraphs = (element: Element): FindSourceBlock | undefined => {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (node.tagName === "P") return { line: 3, endLine: 3, element: node };
  }
  return undefined;
};

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S6
test("with the replace row open, the note counts the matches the host would skip before any click", () => {
  const harness = setup({ sourceOf: mapParagraphs });
  harness.page.node("p", ["Para needle one."]);
  harness.page.node("p", ["link needle"]);
  harness.page.node("td", ["a needle cell"]);
  harness.answers.push({ ok: true, replaced: 1, skipped: 1 });
  harness.bar.open({ replace: true });
  harness.type("[data-find-input]", "need");
  harness.type("[data-find-input]", "needle");
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview", "the page's count first");
  assert.equal(harness.asked.length, 0, "nothing is asked before the debounce");
  assert.equal(harness.timers.size, 1, "each search restarts the debounce");
  assert.equal(harness.delays.at(-1), 150);
  harness.tick();
  assert.equal(harness.asked.length, 1);
  assert.equal(harness.asked[0]!.type, "previewFindReplace");
  assert.equal(harness.asked[0]!.payload.dryRun, true);
  assert.deepEqual((harness.asked[0]!.payload.items as unknown[]).length, 2, "every mapped match is planned");
  assert.equal(text(harness, "[data-find-note]"), "2 matches cannot be replaced from the preview");
  harness.type("[data-find-replace-input]", "PIN");
  assert.equal(text(harness, "[data-find-note]"), "2 matches cannot be replaced from the preview", "typing the replacement keeps it");
  harness.bar.refresh();
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview", "a refresh drops the old answer");
  harness.tick();
  assert.equal(harness.asked.length, 2, "and asks again after the content refresh");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S6
test("no dry run while the replace row is closed; opening it asks, closing it drops the host's count", () => {
  const harness = setup({ sourceOf: mapParagraphs });
  harness.page.node("p", ["Para needle one."]);
  harness.page.node("td", ["a needle cell"]);
  harness.bar.open();
  harness.type("[data-find-input]", "needle");
  harness.tick();
  assert.equal(harness.asked.length, 0, "a reader who only searches causes no host request");
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview");
  harness.answers.push({ ok: true, replaced: 0, skipped: 1 });
  harness.click("[data-find-toggle-replace]");
  harness.tick();
  assert.deepEqual(harness.asked.map((entry) => [entry.type, entry.payload.dryRun]), [["previewFindReplace", true]]);
  assert.equal(text(harness, "[data-find-note]"), "2 matches cannot be replaced from the preview");
  harness.click("[data-find-toggle-replace]");
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview");
  harness.type("[data-find-input]", "Para");
  harness.tick();
  assert.equal(harness.asked.length, 1, "still nothing asked with the row closed");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S7
test("a dry-run answer of an older search is ignored, and a refusal keeps the page's count", () => {
  const harness = setup({ sourceOf: mapParagraphs, holdAnswers: true });
  harness.page.node("p", ["one needle, one pin"]);
  harness.page.node("td", ["a needle pin cell"]);
  harness.bar.open({ replace: true });
  harness.type("[data-find-input]", "needle");
  harness.tick();
  harness.type("[data-find-input]", "pin");
  harness.tick();
  assert.equal(harness.held.length, 2);
  assert.deepEqual((harness.held[1]!.payload.items as Array<{ find: string }>).map((item) => item.find), ["pin"]);
  harness.held[0]!.done({ ok: true, replaced: 0, skipped: 5 });
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview", "the stale answer is ignored");
  harness.held[1]!.done({ ok: false, reason: "The preview is out of date." });
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview", "a refusal keeps the page's count");
  harness.bar.refresh();
  harness.tick();
  harness.held[2]!.done({ ok: true, replaced: 0, skipped: 1 });
  assert.equal(text(harness, "[data-find-note]"), "2 matches cannot be replaced from the preview");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
test("the dry run sends no replacement text, so a replacement too long to apply still gets the announcement", () => {
  const harness = setup({ sourceOf: mapParagraphs });
  harness.page.node("p", ["Para needle one."]);
  harness.page.node("td", ["a needle cell"]);
  harness.bar.open({ replace: true });
  harness.type("[data-find-replace-input]", "x".repeat(2001));
  harness.answers.push({ ok: true, replaced: 0, skipped: 1 });
  harness.type("[data-find-input]", "needle");
  harness.tick();
  assert.equal(harness.asked.length, 1, "the dry run is asked whatever the replacement's length");
  assert.equal(harness.asked[0]!.payload.dryRun, true);
  assert.deepEqual((harness.asked[0]!.payload.items as Array<{ replacement: string }>).map((item) => item.replacement), [""]);
  assert.equal(text(harness, "[data-find-note]"), "2 matches cannot be replaced from the preview");
  harness.click("[data-find-replace-all]");
  assert.equal(harness.asked.length, 1, "the click still refuses the long replacement");
  assert.equal(text(harness, "[data-find-note]"), "The replacement text is too long.");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S5
test("a read-only preview disables replace with the reason and never asks the host", () => {
  const harness = setup({ blocked: "Open a folder to edit.", sourceOf: (element) => ({ line: 1, endLine: 1, element }) });
  render(harness.page);
  harness.bar.open({ replace: true });
  const toggle = harness.query("[data-find-toggle-replace]");
  assert.equal(toggle.getAttribute("aria-disabled"), "true");
  assert.equal(toggle.getAttribute("title"), "Open a folder to edit.");
  assert.equal((harness.page.querySelectorAll("[data-find-row]")[1] as El).hidden, true, "the replace row stays closed");
  harness.click("[data-find-toggle-replace]");
  assert.equal(text(harness, "[data-find-note]"), "Open a folder to edit.");
  harness.type("[data-find-input]", "studio");
  assert.equal(text(harness, COUNT), "1 of 4", "finding still works");
  harness.click("[data-find-replace-all]");
  assert.equal(harness.asked.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S4
test("the matches are searched again when the content changes, keeping the current index", () => {
  const harness = setup();
  render(harness.page);
  harness.bar.open();
  harness.type("[data-find-input]", "studio");
  harness.bar.next();
  harness.bar.next();
  assert.equal(text(harness, COUNT), "3 of 4");
  harness.page.node("p", ["one more studio"]);
  harness.bar.refresh();
  assert.equal(text(harness, COUNT), "3 of 5");
  harness.bar.close();
  harness.bar.refresh();
  assert.equal(harness.query("[data-sphinx-preview-find]").hidden, true, "a closed bar stays closed");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-041#S3
test("the native editing keys of the find and replace fields stop at the bar and keep their default action", () => {
  const harness = setup();
  render(harness.page);
  harness.bar.open();
  const outside = harness.page.node("p", ["text"]);
  const fields = [harness.query("[data-find-input]"), harness.query("[data-find-replace-input]")];
  const native: Array<Record<string, unknown>> = [
    // Undo and redo (z, y) are no longer here: the bar applies them itself (CR 618, see below).
    ...["a", "c", "x", "v", "A"].map((key) => ({ key, ctrlKey: true })),
    { key: "ArrowLeft", ctrlKey: true },
    { key: "ArrowRight", ctrlKey: true, shiftKey: true },
    { key: "ArrowLeft", shiftKey: true },
    { key: "Home" },
    { key: "End", shiftKey: true },
    { key: "Backspace", ctrlKey: true },
    { key: "Delete", ctrlKey: true },
  ];
  for (const field of fields) {
    for (const init of native) {
      assert.deepEqual(harness.key(init, field), { prevented: 0, stopped: 1 }, JSON.stringify(init));
    }
  }
  const field = fields[0];
  assert.deepEqual(harness.key({ key: "a", ctrlKey: true }, outside), { prevented: 0, stopped: 0 }, "outside the bar the key is not taken");
  assert.deepEqual(harness.key({ key: "a", ctrlKey: true, isComposing: true }, field), { prevented: 0, stopped: 0 }, "an input method composition");
  assert.deepEqual(harness.key({ key: "s", ctrlKey: true }, field), { prevented: 0, stopped: 0 }, "Ctrl+S is left to VS Code");
  assert.deepEqual(harness.key({ key: "a", ctrlKey: true, altKey: true }, field), { prevented: 0, stopped: 0 }, "Ctrl+Alt+A is no native key");
  assert.equal(harness.key({ key: "Enter" }, field).prevented, 1, "Enter keeps its action");
  assert.equal(harness.key({ code: "KeyF", ctrlKey: true, key: "f" }, field).prevented, 1, "Ctrl+F keeps its action");
  assert.equal(harness.key({ code: "KeyC", key: "c", altKey: true }, field).prevented, 1, "Alt+C keeps its action");
  assert.equal(harness.key({ key: "Escape" }, field).prevented, 1, "Escape keeps its action");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S8
// CR 618: on macOS the browser does not undo on Cmd+Z by itself and the key reached VS Code's undo of
// the document, so the bar applies undo and redo to the focused field and keeps the key from VS Code.
test("undo and redo keys in the find and replace fields run one native command and stop at the bar", () => {
  const harness = setup();
  render(harness.page);
  harness.bar.open();
  const commands: string[] = [];
  (harness.page as unknown as { execCommand: (command: string) => boolean }).execCommand = (command) => {
    commands.push(command);
    return true;
  };
  const fields = [harness.query("[data-find-input]"), harness.query("[data-find-replace-input]")];
  for (const field of fields) {
    assert.deepEqual(harness.key({ key: "z", ctrlKey: true }, field), { prevented: 1, stopped: 1 });
    assert.deepEqual(harness.key({ key: "Z", ctrlKey: true, shiftKey: true }, field), { prevented: 1, stopped: 1 });
    assert.deepEqual(harness.key({ key: "y", ctrlKey: true }, field), { prevented: 1, stopped: 1 });
  }
  assert.deepEqual(commands, ["undo", "redo", "redo", "undo", "redo", "redo"]);
  assert.deepEqual(harness.key({ key: "z", ctrlKey: true, isComposing: true }, fields[0]), { prevented: 0, stopped: 1 });
  assert.equal(commands.length, 6, "no command during a composition");
});

// Which match is next after Replace (CR 679).

/** The replace row open on the query, in one paragraph of `content`. */
function replacing(content: string, query = "zebra", options: { holdAnswers?: boolean } = {}) {
  const harness = setup({ sourceOf: mapParagraphs, ...options });
  const paragraph = harness.page.node("p", [content]);
  harness.bar.open({ replace: true });
  harness.type("[data-find-input]", query);
  /** The host's content update: the paragraph's new text, searched again. */
  const update = (next: string): void => {
    (paragraph.childNodes[0] as Text).nodeValue = next;
    harness.shown.revision += 1;
    harness.bar.refresh();
  };
  return { ...harness, update };
}

/** Replaces the current match, the host answering `answer`. */
function replaceOne(
  harness: ReturnType<typeof replacing>,
  replacement: string,
  answer: Partial<FindReplaceAnswer> & { unchanged?: boolean } = {},
): void {
  harness.answers.push({ ok: true, replaced: 1, skipped: 0, ...answer });
  harness.type("[data-find-replace-input]", replacement);
  harness.click("[data-find-replace]");
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("replacing the last match makes the first one current", () => {
  for (const [replacement, after, count] of [
    ["lion", "a zebra, a zebra, a lion", "1 of 2"],
    ["big zebra", "a zebra, a zebra, a big zebra", "1 of 3"],
  ] as const) {
    const harness = replacing("a zebra, a zebra, a zebra");
    harness.bar.previous();
    assert.equal(text(harness, COUNT), "3 of 3");
    replaceOne(harness, replacement);
    harness.update(after);
    assert.equal(text(harness, COUNT), count, replacement);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("the only match, replaced by a text that still matches, stays current", () => {
  const harness = replacing("one zebra");
  replaceOne(harness, "big zebra");
  harness.update("one big zebra");
  assert.equal(text(harness, COUNT), "1 of 1");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("replacing a match by the same text moves on to the next one, after the last to the first", () => {
  const harness = replacing("a zebra, a zebra, a zebra");
  replaceOne(harness, "zebra", { unchanged: true });
  assert.equal(text(harness, COUNT), "2 of 3");
  assert.equal(text(harness, "[data-find-note]"), "Replaced 1 match");
  harness.bar.next();
  replaceOne(harness, "zebra", { unchanged: true });
  assert.equal(text(harness, COUNT), "1 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a regular expression replacement that gives the same text (\"$&\") moves on too", () => {
  const harness = replacing("a zebra, a zebra, a zebra");
  harness.click("[data-find-regex]");
  replaceOne(harness, "$&", { unchanged: true });
  assert.equal((harness.asked.at(-1)!.payload.items as Array<{ replacement: string }>)[0]!.replacement, "zebra");
  assert.equal(text(harness, COUNT), "2 of 3");
});

/** Replaces all from the second match of three, the host answering `answer` (or holding it). */
function replaceAllFromSecond(harness: ReturnType<typeof replacing>, replacement: string): void {
  harness.bar.next();
  assert.equal(text(harness, COUNT), "2 of 3");
  harness.answers.push({ ok: true, replaced: 3, skipped: 0, unchanged: true });
  harness.type("[data-find-replace-input]", replacement);
  harness.click("[data-find-replace-all]");
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a Replace all that changes nothing makes the first match current", () => {
  for (const replacement of ["zebra", "$&"]) {
    const harness = replacing("a zebra, a zebra, a zebra");
    if (replacement === "$&") harness.click("[data-find-regex]");
    replaceAllFromSecond(harness, replacement);
    assert.equal(text(harness, COUNT), "1 of 3", replacement);
    const paint = harness.painted.at(-1)!;
    assert.equal(paint.current, paint.ranges[0], "the first match is painted as current");
    assert.equal(text(harness, "[data-find-note]"), "Replaced 3 matches");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a Replace all that changes nothing, answered after the reader moved, keeps their match", () => {
  const harness = replacing("a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  replaceAllFromSecond(harness, "zebra");
  harness.bar.next();
  harness.held.at(-1)!.done({ ok: true, replaced: 3, skipped: 0, unchanged: true });
  assert.equal(text(harness, COUNT), "3 of 3");
  assert.equal(text(harness, "[data-find-note]"), "Replaced 3 matches");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a replacement that changes the source but not the matches moves on by one match, not two", () => {
  // The match spans a wrapped line break: the same words with a space change the source.
  const harness = replacing("one two, one two, one two", "one two");
  replaceOne(harness, "one two");
  assert.equal(text(harness, COUNT), "1 of 3", "the page waits for the content update");
  harness.update("one two, one two, one two");
  assert.equal(text(harness, COUNT), "2 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a content update that changes no block, so that nothing is searched again, still shows the next match", () => {
  const harness = replacing("a.b.c", ".");
  replaceOne(harness, "\\.");
  harness.shown.revision += 1;
  harness.bar.showReplaced();
  assert.equal(text(harness, COUNT), "2 of 2");
  harness.bar.next();
  harness.bar.showReplaced();
  assert.equal(text(harness, COUNT), "1 of 2", "one update only");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a patch of the same revision, that changes no block, does not use the replacement up", () => {
  const harness = replacing("a zebra, a zebra, a zebra");
  harness.bar.previous();
  replaceOne(harness, "lion");
  // contentPatch.ts calls this after every patch: here one that searched nothing and holds the old text.
  harness.bar.showReplaced();
  assert.equal(text(harness, COUNT), "3 of 3");
  harness.update("a zebra, a zebra, a lion");
  harness.bar.showReplaced();
  assert.equal(text(harness, COUNT), "1 of 2");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("the match the reader moves to while a replacement is in flight stays current", () => {
  const harness = replacing("a zebra, a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  replaceOne(harness, "lion");
  harness.bar.next();
  harness.bar.next();
  harness.held.at(-1)!.done({ ok: true, replaced: 1, skipped: 0 });
  harness.update("a lion, a zebra, a zebra, a zebra");
  // The third of four is the second of the three left.
  assert.equal(text(harness, COUNT), "2 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a move between the answer and the new content wins too, before or after the replaced match", () => {
  for (const [moves, count] of [[[-1], "3 of 3"], [[1, -1], "1 of 3"]] as const) {
    const harness = replacing("a zebra, a zebra, a zebra, a zebra");
    replaceOne(harness, "lion");
    for (const step of moves) {
      if (step > 0) harness.bar.next();
      else harness.bar.previous();
    }
    harness.update("a lion, a zebra, a zebra, a zebra");
    assert.equal(text(harness, COUNT), count, String(moves));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a reader who comes back to the replaced match gets the next one", () => {
  const harness = replacing("a zebra, a zebra, a zebra");
  harness.bar.previous();
  replaceOne(harness, "lion");
  harness.bar.previous();
  harness.bar.next();
  harness.update("a zebra, a zebra, a lion");
  assert.equal(text(harness, COUNT), "1 of 2");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a match that still matches keeps its place for the reader who moved", () => {
  const harness = replacing("a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  replaceOne(harness, "big zebra");
  harness.bar.previous();
  harness.held.at(-1)!.done({ ok: true, replaced: 1, skipped: 0 });
  harness.update("a big zebra, a zebra, a zebra");
  assert.equal(text(harness, COUNT), "3 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a Replace by the same text answered after the reader moved does not move on", () => {
  const harness = replacing("a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  replaceOne(harness, "zebra");
  harness.bar.previous();
  harness.held.at(-1)!.done({ ok: true, replaced: 1, skipped: 0, unchanged: true });
  assert.equal(text(harness, COUNT), "3 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a replacement rendered before its answer shows the next match when the answer comes", () => {
  const harness = replacing("a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  harness.bar.previous();
  replaceOne(harness, "lion");
  harness.update("a zebra, a zebra, a lion");
  harness.held.at(-1)!.done({ ok: true, replaced: 1, skipped: 0 });
  assert.equal(text(harness, COUNT), "1 of 2");
});

/**
 * Four matches, the `replaced` one (from 0) being replaced, the answer held: the returned `answer`
 * sends it and checks that it wrote the note.
 */
function heldOverFour(replaced: number, replacement: string) {
  const harness = replacing("a zebra, a zebra, a zebra, a zebra", "zebra", { holdAnswers: true });
  for (let step = 0; step < replaced; step++) harness.bar.next();
  replaceOne(harness, replacement);
  const words = ["zebra", "zebra", "zebra", "zebra"];
  words[replaced] = replacement;
  const rendered = (): void => harness.update(words.map((word) => `a ${word}`).join(", "));
  const press = (shiftKey = false): void => {
    harness.key({ key: "Enter", shiftKey }, harness.query("[data-find-input]"));
  };
  const answer = (): void => {
    harness.held.at(-1)!.done({ ok: true, replaced: 1, skipped: 0 });
    assert.equal(text(harness, "[data-find-note]"), "Replaced 1 match");
  };
  return { ...harness, rendered, press, answer };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
for (const [name, replaced, shown, moved] of [
  ["first", 0, "1 of 3", "2 of 3"],
  ["second", 1, "2 of 3", "3 of 3"],
] as const) {
  test(`${name} match replaced: a move between the new content and the answer keeps the reader's match`, () => {
    const harness = heldOverFour(replaced, "lion");
    harness.rendered();
    assert.equal(text(harness, COUNT), shown);
    harness.press();
    assert.equal(text(harness, COUNT), moved);
    const paints = harness.painted.length;
    harness.answer();
    assert.equal(text(harness, COUNT), moved);
    assert.equal(harness.painted.length, paints, "the answer moves neither the match nor the page");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
for (const [name, replaced, replacement, back, shown, moved] of [
  ["second match, Shift+Enter", 1, "lion", true, "2 of 3", "1 of 3"],
  ["last match, Enter", 3, "lion", false, "3 of 3", "1 of 3"],
  ["first match by a text that still matches, Enter", 0, "big zebra", false, "1 of 4", "2 of 4"],
] as const) {
  test(`${name}: the move made between the new content and the answer is kept`, () => {
    const harness = heldOverFour(replaced, replacement);
    harness.rendered();
    assert.equal(text(harness, COUNT), shown);
    harness.press(back);
    assert.equal(text(harness, COUNT), moved);
    harness.answer();
    assert.equal(text(harness, COUNT), moved);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
test("a move before the new content and another one after it: the last one wins over the late answer", () => {
  const harness = heldOverFour(0, "lion");
  harness.press();
  harness.rendered();
  harness.press();
  assert.equal(text(harness, COUNT), "3 of 3");
  harness.answer();
  assert.equal(text(harness, COUNT), "3 of 3");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S9
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S7
test("an answer later than the dry run of the new content, after a move, still asks the skipped count", () => {
  const harness = heldOverFour(0, "lion");
  harness.rendered();
  // The dry run of the new content falls due while the replacement is still in flight: not asked.
  harness.tick();
  harness.press();
  const paints = harness.painted.length;
  const sent = harness.held.length;
  harness.answer();
  harness.tick();
  assert.equal(harness.held.length, sent + 1, "the dry run is asked once the answer is in");
  assert.equal(harness.held.at(-1)!.payload.dryRun, true);
  harness.held.at(-1)!.done({ ok: true, replaced: 0, skipped: 1 });
  assert.equal(text(harness, "[data-find-note]"), "Replaced 1 match");
  assert.equal(text(harness, COUNT), "2 of 3");
  assert.equal(harness.painted.length, paints, "neither the match nor the page moves");
  harness.type("[data-find-replace-input]", "tiger");
  assert.equal(text(harness, "[data-find-note]"), "1 match cannot be replaced from the preview");
});
