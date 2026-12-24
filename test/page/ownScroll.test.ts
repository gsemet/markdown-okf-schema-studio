import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { buildTabSet } from "./runtimeTabSetSupport";
import { openBlockEditorWithSource, patchMessage, t21ClickEvent } from "./runtimeTestSupport";

/**
 * A scroll the page makes on purpose right around a height change keeps its position (CR 675, and
 * the focus moves of CR 677): features/scrollCore.ts `ownScroll` and its callers, and the link and
 * line marker reveals, which measure again first. The fake page has three mapped blocks: line 1
 * (top 0), line 50 (top 500) and line 100 (top 1000). It is read at 435, line 50 at the reading line
 * (65 px); the height change then takes 60 px above line 50, so the anchor alone would rest the
 * page at 375.
 */

const IDS = { documentId: "file:///active.md", revision: 7, requestId: 11 };
const READ_AT = 435;
const ANCHOR_AFTER_CHANGE = 375;

type Act = () => void;
type Message = Parameters<RuntimeHarness["dispatchMessage"]>[0];
interface Prepared {
  readonly harness: RuntimeHarness;
  readonly act: Act;
  /** Elements outside the mapped blocks that the height change moves with them. */
  readonly moving?: readonly RuntimeElement[];
}

type Configuration = Parameters<typeof createRuntimeHarness>[0];

function settle(harness: RuntimeHarness): void {
  harness.dispatchWindow("scroll");
  harness.flushFrames();
}

/** The reader reads the page at `top`: the page takes that line as its anchor. */
function readAt(harness: RuntimeHarness, top = READ_AT): void {
  harness.windowState.scrollY = top;
  settle(harness);
}

function settledPage(configuration: Configuration = {}): RuntimeHarness {
  const harness = createRuntimeHarness({ virtualClock: true, ...configuration });
  harness.stickyHeadings.height = 65;
  harness.stickyHeadings.rectProvider = () => ({ top: 0, height: 65, bottom: 65 });
  // The block the reads land in covers the reading line wherever these tests scroll past line 100.
  harness.mappings[2]!.height = 400;
  harness.triggerResizeObserver();
  harness.flushFrames();
  readAt(harness);
  return harness;
}

/** 60 px go from above line 50: the blocks below move up, not yet measured by the page. */
function changeHeight(harness: RuntimeHarness, moving: readonly RuntimeElement[] = []): void {
  harness.mappings.filter((block) => block.top >= 500).forEach((block) => { block.top -= 60; });
  moving.forEach((element) => { element.top -= 60; });
}

/** The scroll reports of the page after the first `from` messages. */
function reports(harness: RuntimeHarness, from: number): Array<Record<string, unknown>> {
  return harness.messages.slice(from)
    .filter((message) => message.type === "previewScroll" || message.type === "previewState")
    .map(({ type, line, anchorLine, scrollTop }) => ({ type, line, anchorLine, scrollTop }));
}

/** Runs the action after the change is settled, or with the settling pass still to come. */
function outcome(prepare: () => Prepared, settled: boolean): { top: number; sent: Array<Record<string, unknown>> } {
  const { harness, act, moving } = prepare();
  changeHeight(harness, moving);
  harness.triggerResizeObserver();
  if (settled) settle(harness);
  const from = harness.messages.length;
  act();
  settle(harness);
  return { top: harness.windowState.scrollY, sent: reports(harness, from) };
}

/**
 * The action with a height change in the same frame rests the page, and reports, as the same action
 * does once the change is settled.
 */
function restsAsWithNoChange(prepare: () => Prepared, expectedTop: number): void {
  const control = outcome(prepare, true);
  assert.equal(control.top, expectedTop, "control: the action takes the page to its target");
  assert.notEqual(expectedTop, ANCHOR_AFTER_CHANGE);
  const same = outcome(prepare, false);
  assert.equal(same.top, control.top, "the page stays where the action put it");
  assert.deepEqual(same.sent, control.sent, "and reports it as it does with no height change");
  assert.equal(same.sent.length, 1, "one report");
}

// The find bar.

function part(harness: RuntimeHarness, name: string): RuntimeElement {
  const found = harness.createdElements.find((element) => element.getAttribute(name) !== null);
  assert.ok(found, "missing find bar part " + name);
  return found;
}

/** Gives the mapped blocks their text, by their place in the page. */
function writeText(harness: RuntimeHarness, texts: Readonly<Record<number, string>>): void {
  const blocks = Object.entries(texts).map(([index, text]) => {
    const block = harness.mappings[Number(index)]!;
    const node = { nodeType: 3, nodeValue: text, parentElement: block };
    Object.assign(block, { nodeType: 1 });
    Object.defineProperty(block, "childNodes", { configurable: true, get: () => [node] });
    return block;
  });
  Object.defineProperty(harness.previewContent, "childNodes", { configurable: true, get: () => blocks });
}

function openFind(harness: RuntimeHarness): void {
  harness.dispatchMessage({ type: "previewFindCommand", ...IDS, command: "open" });
}

function typeQuery(harness: RuntimeHarness, query: string): void {
  const input = part(harness, "data-find-input");
  input.value = query;
  input.dispatch("input", { target: input });
}

function findKey(harness: RuntimeHarness, key: string, target: RuntimeElement, shiftKey = false): void {
  harness.dispatchWindow("keydown", {
    target, key, code: key, shiftKey, altKey: false, ctrlKey: false, metaKey: false,
    preventDefault: () => undefined, stopPropagation: () => undefined,
  });
}

/** The find bar on "zebra", the current match on line 1 of two, the reader back at line 50. */
function onFirstOfTwoMatches(configuration: Configuration = {}): RuntimeHarness {
  const harness = settledPage(configuration);
  writeText(harness, { 0: "A zebra.", 2: "One more zebra." });
  openFind(harness);
  typeQuery(harness, "zebra");
  readAt(harness);
  return harness;
}

/** A page whose only "zebra" is on line 100, the find bar open and still empty. */
function emptyFindBar(configuration: Configuration = {}): RuntimeHarness {
  const harness = settledPage(configuration);
  writeText(harness, { 2: "A zebra." });
  openFind(harness);
  return harness;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("typing a query right after a height change shows its match and reports the position", () => {
  restsAsWithNoChange(() => {
    const harness = emptyFindBar();
    return { harness, act: () => typeQuery(harness, "zebra") };
  }, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("opening the find bar with its query right after a height change shows the match", () => {
  restsAsWithNoChange(() => {
    const harness = emptyFindBar();
    typeQuery(harness, "zebra");
    findKey(harness, "Escape", part(harness, "data-find-input"));
    readAt(harness);
    return { harness, act: () => openFind(harness) };
  }, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-042#S2
test("Enter, Shift+Enter, F3 and Shift+F3 right after a height change show the match they pick", () => {
  for (const [key, shift, inBar] of [["Enter", false, true], ["Enter", true, true], ["F3", false, false], ["F3", true, false]] as const) {
    restsAsWithNoChange(() => {
      const harness = onFirstOfTwoMatches();
      const target = inBar ? part(harness, "data-find-input") : harness.body;
      return { harness, act: () => findKey(harness, key, target, shift) };
    }, 920);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("each search option right after a height change shows the match of the new search", () => {
  for (const option of ["data-find-case", "data-find-word", "data-find-regex"]) {
    restsAsWithNoChange(() => {
      const harness = emptyFindBar();
      typeQuery(harness, "zebra");
      readAt(harness);
      return { harness, act: () => part(harness, option).dispatch("click") };
    }, 920);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a search run again for a content update leaves the reading place to the anchor", () => {
  const harness = onFirstOfTwoMatches();
  findKey(harness, "Enter", part(harness, "data-find-input"));
  readAt(harness);
  const from = harness.messages.length;
  changeHeight(harness);
  harness.triggerResizeObserver();
  harness.dispatchMessage(patchMessage());
  settle(harness);
  assert.equal(part(harness, "data-find-count").textContent, "2 of 2", "the content was searched again");
  assert.equal(harness.windowState.scrollY, ANCHOR_AFTER_CHANGE, "the anchor line is back at the reading line");
  assert.deepEqual(reports(harness, from), []);
});

// The other callers.

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("extending the block selection right after a height change keeps its end in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage({ savedState: { editMode: true } });
    const stop = { preventDefault: () => undefined, stopPropagation: () => undefined };
    harness.dispatchDocument("click", { target: harness.mappings[1], shiftKey: true, ...stop });
    readAt(harness);
    return {
      harness,
      act: () => harness.dispatchDocument("keydown",
        { key: "ArrowDown", shiftKey: true, target: harness.mappings[1], ...stop }),
    };
  }, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("selecting a blank-line block with the keyboard right after a height change keeps it in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage({ savedState: { editMode: true }, trackFocus: true });
    const list = new RuntimeElement({ "data-okf-blank-runs": "55-55", hidden: "" }, harness.windowState, 0, 0, "div");
    harness.previewContent.appendChild(list);
    harness.editModeButton.dispatch("click");
    harness.editModeButton.dispatch("click");
    const blank = harness.createdElements.find((element) =>
      element.className.split(" ").includes("sphinx-preview-blank-lines") && !element.removed);
    assert.ok(blank);
    blank.top = 900;
    const down = (): void => harness.dispatchDocument("keydown", {
      key: "ArrowDown", target: harness.document.activeElement ?? harness.mappings[1],
      preventDefault: () => undefined, stopPropagation: () => undefined,
    });
    // The first press selects line 50; the next one goes down to the blank-line block after it.
    down();
    readAt(harness);
    return { harness, moving: [blank], act: down };
  }, 820);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("moving into a table by keyboard right after a height change keeps the cell in view", () => {
  restsAsWithNoChange(() => {
    const harness = createRuntimeHarness({ savedState: { editMode: true }, virtualClock: true });
    const table = new RuntimeElement({
      "data-sphinx-preview-document": "file:///active.md",
      "data-sphinx-source-end-line": "123",
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": "120",
    }, harness.windowState, 1600, 200, "table");
    harness.mappings.push(table);
    const row = new RuntimeElement({}, harness.windowState, 1600, 30, "tr");
    row.rowIndex = 0;
    table.appendChild(row);
    const cell = new RuntimeElement({}, harness.windowState, 1600, 30, "th");
    cell.cellIndex = 0;
    row.appendChild(cell);
    row.cells = [cell];
    table.rows = [row];
    harness.stickyHeadings.height = 65;
    harness.stickyHeadings.rectProvider = () => ({ top: 0, height: 65, bottom: 65 });
    harness.triggerResizeObserver();
    harness.flushFrames();
    const press = (key: string): void => harness.dispatchDocument("keydown", {
      key, target: harness.document.activeElement ?? harness.mappings[0],
      preventDefault: () => undefined, stopPropagation: () => undefined, stopImmediatePropagation: () => undefined,
    });
    for (let step = 0; step < 10 && table.getAttribute("data-sphinx-preview-block-selected") === null; step += 1) {
      press("ArrowDown");
    }
    readAt(harness);
    return { harness, moving: [cell], act: () => press("ArrowRight") };
  }, 1520);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a block editor opened by keyboard from another one right after a height change stays in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage();
    const textarea = openBlockEditorWithSource(harness);
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    readAt(harness);
    return {
      harness,
      act: () => textarea.dispatch("keydown", { key: "ArrowDown", preventDefault: () => undefined }),
    };
  }, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("the issue badge right after a height change keeps its property row in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage({ viewportHeight: 600 });
    harness.frontmatterRow.setAttribute("class", "okf-error okf-known");
    harness.frontmatterRow.top = 920;
    const badge = new RuntimeElement({ "data-okf-badge": "" }, harness.windowState, 0, 20, "button");
    return {
      harness,
      act: () => harness.dispatchDocument("click", { target: badge, preventDefault: () => undefined }),
    };
  }, 900);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("the label rename field that scrolls for its room right after a height change keeps that room", () => {
  // The icon sits in an `.okf-anchor-row` 5 px under the top: the field opens above it, so the
  // page scrolls up by the missing height.
  const rest = (settled: boolean): number => {
    const harness = settledPage({ savedState: { editMode: true } });
    harness.window.scrollBy = (_left: number, top: number): void => { harness.windowState.scrollY += top; };
    // The field opens in view, above the icon: a browser scrolls nothing to focus it.
    const create = harness.document.createElement as (tag: string) => RuntimeElement;
    harness.document.createElement = (tag: string): RuntimeElement =>
      Object.assign(create(tag), { focus: () => undefined, select: () => undefined });
    const icon = new RuntimeElement({ class: "okf-anchor", "data-okf-label": "here", "data-okf-label-line": "100" },
      harness.windowState, 440, 20, "span");
    Object.assign(icon, {
      closest: (selector: string) => (selector === ".okf-anchor" || selector === ".okf-anchor-row" ? icon : null),
    });
    changeHeight(harness);
    icon.top -= 60;
    harness.triggerResizeObserver();
    if (settled) settle(harness);
    harness.dispatchDocument("click", {
      target: icon, preventDefault: () => undefined, stopPropagation: () => undefined,
      stopImmediatePropagation: () => undefined,
    });
    settle(harness);
    return harness.windowState.scrollY;
  };
  const control = rest(true);
  assert.ok(control < ANCHOR_AFTER_CHANGE, "control: the page scrolled up for the field");
  assert.equal(rest(false), control);
});

// The link and the line marker: they read the layout of now.

/**
 * The action with the blocks moved and not measured, against the same once the change is settled.
 * `prepare` returns what the change moves besides the blocks.
 */
function readsTheLayoutOfNow(prepare: (harness: RuntimeHarness) => readonly RuntimeElement[], act: Message): void {
  const rest = (settled: boolean): { top: number; anchorLine: unknown } => {
    const harness = settledPage();
    const moving = prepare(harness);
    changeHeight(harness, moving);
    if (settled) {
      harness.triggerResizeObserver();
      settle(harness);
    }
    harness.dispatchMessage(act);
    harness.flushFrames();
    if (!settled) harness.triggerResizeObserver();
    settle(harness);
    const top = harness.windowState.scrollY;
    const from = harness.messages.length;
    harness.windowState.scrollY = top + 10;
    settle(harness);
    return { top, anchorLine: reports(harness, from)[0]?.anchorLine };
  };
  const control = rest(true);
  assert.notEqual(control.top, ANCHOR_AFTER_CHANGE, "control: the page goes to the target");
  assert.deepEqual(rest(false), control);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-038#S2
test("a link followed right after a height change rests where it does with no change", () => {
  // By its id, as a contents entry is found: the position is the element's, the line is the page's map's.
  readsTheLayoutOfNow((harness) => {
    harness.mappings[2]!.setAttribute("id", "far");
    return [];
  }, { type: "navigateAnchor", ...IDS, value: "#far" });
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-033#S1
test("a line revealed right after a height change rests where it does with no change", () => {
  // A table row: its box is read where it is now, as the block's measured one is not.
  const tableLine = (harness: RuntimeHarness): readonly RuntimeElement[] => {
    const table = harness.mappings[2]!;
    table.setAttribute("data-sphinx-source-end-line", "110");
    const row = new RuntimeElement({ "data-okf-marker-line": "101" }, harness.windowState, 1200, 40, "tr");
    table.appendChild(row);
    harness.triggerResizeObserver();
    harness.flushFrames();
    readAt(harness);
    return [row];
  };
  readsTheLayoutOfNow(tableLine, { type: "previewRevealLine", ...IDS, line: 101 });
  const harness = settledPage();
  const moving = tableLine(harness);
  changeHeight(harness, moving);
  const from = harness.messages.length;
  harness.dispatchMessage({ type: "previewRevealLine", ...IDS, line: 101 });
  harness.flushFrames();
  harness.triggerResizeObserver();
  settle(harness);
  assert.deepEqual(reports(harness, from), [], "a reveal asked by the host stays silent");
});

// What ownScroll keeps and reports.

/** A page whose find bar is on the first of two matches, the height change made and not settled. */
function beforeThePass(configuration: Configuration = {}): { harness: RuntimeHarness; from: number; enter: Act } {
  const harness = onFirstOfTwoMatches(configuration);
  const input = part(harness, "data-find-input");
  changeHeight(harness);
  harness.triggerResizeObserver();
  return { harness, from: harness.messages.length, enter: () => findKey(harness, "Enter", input) };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("the scroll kept is reported once without a scroll event, and becomes the anchor", () => {
  const { harness, from, enter } = beforeThePass();
  enter();
  harness.flushFrames();
  const sent = reports(harness, from);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.type, "previewScroll");
  assert.equal(sent[0]!.scrollTop, 920);
  settle(harness);
  assert.equal(reports(harness, from).length, 1, "its own scroll event reports nothing more");
  // The anchor is the match's: the next height change keeps it where it is on screen.
  const onScreen = harness.mappings[2]!.getBoundingClientRect().top;
  harness.mappings[2]!.top -= 30;
  harness.triggerResizeObserver();
  harness.flushFrames();
  assert.equal(Math.round(harness.mappings[2]!.getBoundingClientRect().top), Math.round(onScreen));
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("the scroll kept is reported as a state when the preview does not lead the editor", () => {
  const { harness, from, enter } = beforeThePass({ scrollEditorWithPreview: false });
  enter();
  settle(harness);
  harness.flushTimers();
  const sent = reports(harness, from);
  assert.equal(harness.windowState.scrollY, 920);
  assert.deepEqual(sent.map((message) => message.type), ["previewState"]);
  assert.equal(sent[0]!.scrollTop, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a second height change before the pass leaves the match where the scroll put it", () => {
  const { harness, enter } = beforeThePass();
  enter();
  const onScreen = harness.mappings[2]!.getBoundingClientRect().top;
  harness.mappings[2]!.top -= 30;
  harness.triggerResizeObserver();
  settle(harness);
  assert.equal(Math.round(harness.mappings[2]!.getBoundingClientRect().top), Math.round(onScreen));
  assert.equal(Math.round(harness.windowState.scrollY), 890);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("with a block editor open, the editor's place follows the page's own scroll", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage();
    writeText(harness, { 2: "A zebra." });
    openBlockEditorWithSource(harness);
    openFind(harness);
    readAt(harness);
    return { harness, act: () => typeQuery(harness, "zebra") };
  }, 920);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("an action that moves nothing keeps nothing: what the layout scrolled is undone", () => {
  const harness = settledPage({ savedState: { editMode: true } });
  const stop = { preventDefault: () => undefined, stopPropagation: () => undefined };
  harness.dispatchDocument("click", { target: harness.mappings[1], shiftKey: true, ...stop });
  readAt(harness);
  // The block the selection extends to is in view already: "nearest" scrolls nothing.
  harness.mappings[2]!.scrollIntoView = () => undefined;
  const onScreen = harness.mappings[1]!.getBoundingClientRect().top;
  const from = harness.messages.length;
  changeHeight(harness);
  harness.windowState.scrollY -= 10;
  harness.triggerResizeObserver();
  harness.dispatchDocument("keydown", { key: "ArrowDown", shiftKey: true, target: harness.mappings[1], ...stop });
  settle(harness);
  assert.equal(harness.mappings[1]!.getBoundingClientRect().top, onScreen);
  assert.deepEqual(reports(harness, from), []);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("the reader's scroll after the page's own one is the one kept and reported", () => {
  const { harness, from, enter } = beforeThePass();
  enter();
  harness.dispatchWindow("wheel");
  harness.windowState.scrollY = 800;
  settle(harness);
  assert.equal(harness.windowState.scrollY, 800);
  assert.equal(reports(harness, from).at(-1)?.scrollTop, 800);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a later scroll in the same frame wins: the text editor's, then a line marker's", () => {
  const rest = (message: Record<string, unknown>, settled: boolean): number => {
    const { harness, enter } = beforeThePass();
    if (settled) settle(harness);
    enter();
    harness.dispatchMessage({ ...IDS, ...message });
    settle(harness);
    return harness.windowState.scrollY;
  };
  for (const message of [{ type: "sourceScroll", line: 50 }, { type: "previewRevealLine", line: 50 }]) {
    const control = rest(message, true);
    assert.notEqual(control, 920, message.type + ": control: the later request moved the page");
    assert.equal(rest(message, false), control, message.type);
    const { harness, from, enter } = beforeThePass();
    enter();
    harness.dispatchMessage({ ...IDS, ...message });
    settle(harness);
    assert.deepEqual(reports(harness, from), [], message.type + ": the request is followed silently");
  }
});

// The focus moves that bring an element into view (CR 677). The fake `focus()` puts the element's
// top at the window's top, as a browser scrolls to an element out of view.

/** Where the element to focus stands before the height change, and once it is in. */
const FOCUS_BEFORE = 980;
const FOCUS_AT = 920;

/** A key, click or drop event on `target`. */
const eventOn = (target: RuntimeElement, extra: Record<string, unknown> = {}): Record<string, unknown> =>
  t21ClickEvent(target, extra);

/** The elements the page makes from now on are passed to `prepare`. */
function onCreate(harness: RuntimeHarness, prepare: (element: RuntimeElement, tag: string) => void): void {
  const document = harness.document as unknown as { createElement: (tag: string) => RuntimeElement };
  const create = document.createElement;
  document.createElement = (tag: string): RuntimeElement => {
    const element = create(tag);
    prepare(element, tag);
    return element;
  };
}

function created(harness: RuntimeHarness, matches: (element: RuntimeElement) => boolean): RuntimeElement {
  const found = harness.createdElements.find(matches);
  assert.ok(found, "the page made no such element");
  return found;
}

const pressDownOnFirstRadio = (harness: RuntimeHarness): void =>
  harness.dispatchDocument("keydown", eventOn(harness.radios[0]!, { key: "ArrowDown" }));

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-006#S2
test("an arrow key in a radio group right after a height change keeps the option it focuses in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage({ radioGroup: ["x", " ", " "] });
    const next = harness.radios[1]!;
    next.top = FOCUS_BEFORE;
    return { harness, moving: [next], act: () => pressDownOnFirstRadio(harness) };
  }, FOCUS_AT);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("a focus move to an element already in view keeps nothing: the anchor is applied again", () => {
  const harness = settledPage({ radioGroup: ["x", " ", " "] });
  let focused = false;
  // The next option is in view: the browser scrolls nothing to focus it.
  harness.radios[1]!.focus = (): void => { focused = true; };
  const onScreen = harness.mappings[1]!.getBoundingClientRect().top;
  const from = harness.messages.length;
  changeHeight(harness);
  harness.windowState.scrollY -= 10;
  harness.triggerResizeObserver();
  pressDownOnFirstRadio(harness);
  settle(harness);
  assert.ok(focused);
  assert.equal(harness.mappings[1]!.getBoundingClientRect().top, onScreen);
  assert.deepEqual(reports(harness, from), []);
});

interface ListField {
  readonly harness: RuntimeHarness;
  /** The value cell: what the open editor keeps still on screen. */
  readonly cell: RuntimeElement;
  readonly open: Act;
  /** The handle, the input and the remove button of the item at `index`. */
  readonly item: (index: number) => [RuntimeElement, RuntimeElement, RuntimeElement];
}

/** A list field in edit mode, not open yet. An item input the page makes stands at `FOCUS_AT`. */
function listField(items: readonly string[]): ListField {
  const harness = settledPage();
  harness.frontmatterRow.setAttribute("data-okf-type", "list");
  harness.frontmatterRow.setAttribute("data-okf-value", JSON.stringify(items));
  const cell = harness.frontmatterValueCell;
  cell.top = 900;
  harness.editModeButton.dispatch("click");
  onCreate(harness, (element, tag) => { if (tag === "input") element.top = FOCUS_AT; });
  readAt(harness);
  return {
    harness,
    cell,
    open: () => harness.dispatchDocument("click", eventOn(cell)),
    item: (index) => {
      const list = created(harness, (element) => element.className === "okf-list-editor-items");
      const [handle, input, remove] = list.childElements[index]!.childElements;
      return [handle!, input!, remove!];
    },
  };
}

function openListField(items: readonly string[]): ListField {
  const field = listField(items);
  field.open();
  readAt(field.harness);
  return field;
}

/** An action of an open list field that focuses `target`, the input of an item it has already. */
function toItem(
  items: readonly string[], index: number, act: (field: ListField) => void,
): () => Prepared {
  return () => {
    const field = openListField(items);
    const target = field.item(index)[1];
    target.top = FOCUS_BEFORE;
    return { harness: field.harness, moving: [field.cell, target], act: () => act(field) };
  };
}

function dragFirstItem(field: ListField): RuntimeElement {
  const [handle] = field.item(0);
  handle.dispatch("dragstart", eventOn(handle));
  return handle;
}

const LIST_FOCUS_MOVES: ReadonlyArray<readonly [string, () => Prepared]> = [
  ["opening the field", () => {
    const field = listField(["one", "two"]);
    return { harness: field.harness, moving: [field.cell], act: field.open };
  }],
  ["moving an item with its handle", toItem(["one", "two"], 0, (field) => {
    const [handle] = field.item(0);
    handle.dispatch("keydown", eventOn(handle, { key: "ArrowDown" }));
  })],
  ["dropping a dragged item", toItem(["one", "two", "three"], 0, (field) => {
    dragFirstItem(field);
    const last = field.item(2)[0].parentElement!;
    last.dispatch("drop", eventOn(last, { clientY: 5000 }));
  })],
  ["ending a drag", toItem(["one", "two"], 0, (field) => {
    const handle = dragFirstItem(field);
    handle.dispatch("dragend", eventOn(handle));
  })],
  ["Backspace on an empty item", toItem(["one", ""], 0, (field) => {
    const input = field.item(1)[1];
    input.selectionStart = 0;
    input.dispatch("keydown", eventOn(input, { key: "Backspace" }));
  })],
  ["removing an item", toItem(["one", "two"], 1, (field) => {
    const remove = field.item(0)[2];
    remove.dispatch("click", eventOn(remove));
  })],
  ["Enter for a new item", () => {
    const field = openListField(["one"]);
    const input = field.item(0)[1];
    return {
      harness: field.harness,
      moving: [field.cell],
      act: () => input.dispatch("keydown", eventOn(input, { key: "Enter" })),
    };
  }],
  ["the Add item button", () => {
    const field = openListField(["one"]);
    const add = created(field.harness, (element) => element.className === "okf-list-editor-add");
    return { harness: field.harness, moving: [field.cell], act: () => add.dispatch("click") };
  }],
];

for (const [action, prepare] of LIST_FOCUS_MOVES) {
  // @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
  test(`${action} in a list field right after a height change keeps the item it focuses in view`, () => {
    restsAsWithNoChange(prepare, FOCUS_AT);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
test("with a list field open, a second height change leaves the focused item where the scroll put it", () => {
  const field = openListField(["one"]);
  const { harness, cell } = field;
  const input = field.item(0)[1];
  changeHeight(harness, [cell]);
  harness.triggerResizeObserver();
  input.dispatch("keydown", eventOn(input, { key: "Enter" }));
  const added = field.item(1)[1];
  const onScreen = added.getBoundingClientRect().top;
  [...harness.mappings.slice(1), cell, added].forEach((element) => { element.top -= 30; });
  harness.triggerResizeObserver();
  settle(harness);
  assert.equal(added.getBoundingClientRect().top, onScreen);
  assert.equal(harness.windowState.scrollY, FOCUS_AT - 30);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-023#S1
test("an arrow key in a tab set right after a height change keeps the tab it focuses in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage();
    const { tabs } = buildTabSet(harness, {
      prefix: "set", top: FOCUS_BEFORE, setLines: [110, 118], itemLines: [[111, 113], [114, 117]], selected: 0,
      nested: true,
    });
    return {
      harness,
      moving: [tabs[1]!],
      act: () => harness.dispatchDocument("keydown", eventOn(tabs[0]!, { key: "ArrowRight" })),
    };
  }, FOCUS_AT);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-GFM-010#S8
test("Shift+Tab from the Copy button right after a height change keeps the code block in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage({ viewportHeight: 600 });
    const pre = new RuntimeElement({}, harness.windowState, FOCUS_BEFORE, 200, "pre");
    // The button is placed beside a block of the document only.
    Object.assign(pre, { isConnected: true });
    harness.previewContent.appendChild(pre);
    harness.dispatchDocument("focusin", { target: pre });
    const button = created(harness, (element) => element.getAttribute("data-sphinx-preview-code-copy") !== null);
    return {
      harness,
      moving: [pre],
      act: () => harness.dispatchDocument("keydown", eventOn(button, { key: "Tab", shiftKey: true })),
    };
  }, FOCUS_AT);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-030#S5
test("Reply with an empty field right after a height change keeps the field in view", () => {
  restsAsWithNoChange(() => {
    const harness = settledPage();
    // The thread controls are built with `append`, which the fake elements lack.
    onCreate(harness, (element) => Object.assign(element, {
      append: (...nodes: RuntimeElement[]) => { nodes.forEach((node) => element.appendChild(node)); },
    }));
    const comment = new RuntimeElement(
      { class: "okf-comment", "data-okf-comment-kind": "thread", "data-line": "100", "data-end-line": "101" },
      harness.windowState, 1000, 40, "div");
    const body = new RuntimeElement({ class: "okf-comment-body" }, harness.windowState, 1000, 40, "div");
    comment.appendChild(body);
    for (const element of [comment, body]) {
      Object.assign(element, { classList: { contains: (name: string) => element.getAttribute("class") === name } });
    }
    const document = harness.document as unknown as { querySelectorAll: (selector: string) => RuntimeElement[] };
    const all = document.querySelectorAll;
    document.querySelectorAll = (selector) =>
      selector === '.okf-comment[data-okf-comment-kind="thread"]' ? [comment] : all(selector);
    harness.dispatchMessage(patchMessage());
    settle(harness);
    readAt(harness);
    const field = created(harness, (element) => element.tagName === "TEXTAREA");
    field.top = FOCUS_BEFORE;
    const reply = created(harness, (element) => element.getAttribute("data-okf-thread-reply") !== null);
    return { harness, moving: [field], act: () => reply.dispatch("click", eventOn(reply)) };
  }, FOCUS_AT);
});
