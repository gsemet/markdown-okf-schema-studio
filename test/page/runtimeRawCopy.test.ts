import * as assert from "node:assert/strict";
import { test } from "node:test";

import { HARNESS_PAGE } from "../shared/previewIdentity";
import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { patchMessage } from "./runtimeTestSupport";

/**
 * The raw copy of a native selection (features/rawCopy.ts): which copy events the page takes. The
 * fake page holds no real Selection, so the page here shows an empty content container and a
 * selection from its start to its end (the whole document): a taken copy then puts the source text
 * on the clipboard. What a real Selection selects is proved in the browser (test/visual).
 */

const SOURCE = "# Title\n\nSome **text**.\n";

/** Gives the content container the few DOM members the copy handler reads. */
function readableContent(harness: RuntimeHarness): RuntimeElement {
  const content = harness.previewContent;
  Object.assign(content, { nodeType: 1, classList: { contains: () => false }, getAttributeNames: () => [] });
  (content as unknown as { contains(node: unknown): boolean }).contains = (node) => node === content;
  return content;
}

const createElement = (harness: RuntimeHarness, tagName: string): RuntimeElement =>
  (harness.document.createElement as (tag: string) => RuntimeElement)(tagName);

/** What the fake selection shows, which a taken copy without Markdown holds as its plain text. */
const SHOWN = "shown text";

/** Selects the whole content, then copies: what was put on the clipboard, and whether the browser's copy was cancelled. */
function copy(harness: RuntimeHarness, selectionExtra: Record<string, unknown> = {}): { data: Record<string, string>; prevented: boolean } {
  const content = readableContent(harness);
  const range = {
    startContainer: content, startOffset: 0, endContainer: content, endOffset: 0,
    intersectsNode: () => true,
    cloneContents: () => createElement(harness, "div"),
  };
  harness.window.getSelection = () => ({
    rangeCount: 1, isCollapsed: false, anchorNode: content, focusNode: content, getRangeAt: () => range,
    toString: () => SHOWN, ...selectionExtra,
  });
  const data: Record<string, string> = {};
  let prevented = false;
  harness.dispatchDocument("copy", {
    clipboardData: { setData: (type: string, value: string) => { data[type] = value; } },
    preventDefault: () => { prevented = true; },
  });
  return { data, prevented };
}

const sourceText = (text: string, extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ type: "previewSourceText", ...HARNESS_PAGE, text, ...extra });

// @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
test("a copy with the source text of the shown render puts the Markdown on the clipboard and cancels the browser's copy", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText(SOURCE));
  const taken = copy(harness);
  assert.equal(taken.prevented, true);
  assert.equal(taken.data["text/plain"], SOURCE);
  assert.equal(typeof taken.data["text/html"], "string");
});

interface FakeNode {
  nodeType: number;
  data?: string;
  tagName?: string;
  childNodes: FakeNode[];
  parentNode: FakeNode | null;
  parentElement: FakeNode | null;
  [key: string]: unknown;
}

/** A text node and an element of the few members the raw copy reads (a selection that is not the whole document). */
const fakeText = (data: string): FakeNode => ({ nodeType: 3, data, childNodes: [], parentNode: null, parentElement: null });
function fakeElement(tagName: string, attributes: Record<string, string>, children: FakeNode[]): FakeNode {
  const element: FakeNode = {
    nodeType: 1, tagName: tagName.toUpperCase(), childNodes: children, parentNode: null, parentElement: null,
    classList: { contains: () => false },
    getAttributeNames: () => Object.keys(attributes),
    getAttribute: (name: string) => attributes[name] ?? null,
    closest: () => null,
  };
  for (const child of children) Object.assign(child, { parentNode: element, parentElement: element });
  return element;
}

/**
 * Copies from the `r` of `world` to the end of the line; with `inside` from its `o` to its `l`, with
 * `reversed` from the end of the line back to the `r`.
 */
function copyPartOfParagraph(balanceEdges: boolean | string | undefined, part?: "inside" | "reversed"): string | undefined {
  const inside = part === "inside";
  const harness = createRuntimeHarness({ emptyBody: true, ...(balanceEdges === undefined ? {} : { "rawCopy.balanceEdges": balanceEdges as boolean }) });
  harness.dispatchMessage(sourceText("Hello **world** again\n"));
  const content = readableContent(harness);
  const world = fakeText("world");
  const again = fakeText(" again");
  const paragraph = fakeElement("p", { "data-sphinx-source-line": "1", "data-sphinx-source-end-line": "1" }, [
    fakeText("Hello "), fakeElement("strong", {}, [world]), again,
  ]);
  Object.assign(paragraph, { parentNode: content, parentElement: content });
  Object.defineProperty(content, "childNodes", { value: [paragraph], configurable: true });
  (content as unknown as { contains(node: FakeNode | RuntimeElement): boolean }).contains = (node) => {
    for (let current: FakeNode | RuntimeElement | null = node; current; current = (current as FakeNode).parentNode) if (current === content) return true;
    return false;
  };
  const forward = {
    startContainer: world, startOffset: inside ? 1 : 2,
    endContainer: inside ? world : again, endOffset: inside ? 4 : again.data!.length,
  };
  const range = {
    ...(part === "reversed" ? { startContainer: again, startOffset: again.data!.length, endContainer: world, endOffset: 2 } : forward),
    intersectsNode: () => true,
    cloneContents: () => createElement(harness, "div"),
  };
  harness.window.getSelection = () => ({
    rangeCount: 1, isCollapsed: false, anchorNode: world, focusNode: again, getRangeAt: () => range, toString: () => SHOWN,
  });
  const data: Record<string, string> = {};
  harness.dispatchDocument("copy", {
    clipboardData: { setData: (type: string, value: string) => { data[type] = value; } },
    preventDefault: () => undefined,
  });
  return data["text/plain"];
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S3
test("the rawCopy.balanceEdges boot setting makes a copy that starts inside a bold word balanced; off, absent or false it is the exact cut", () => {
  assert.equal(copyPartOfParagraph(true), "**rld** again", "on: the bold's opening delimiters are added");
  assert.equal(copyPartOfParagraph(false), "rld** again", "off");
  assert.equal(copyPartOfParagraph(undefined), "rld** again", "absent: off by default");
  assert.equal(copyPartOfParagraph("yes"), "rld** again", "not a boolean: off");
  assert.equal(copyPartOfParagraph(true, "inside"), "orl", "on, inside one construct: nothing is added");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-069#S3
test("a copy whose start edge lies after its end edge holds the shown text, not Markdown", () => {
  assert.equal(copyPartOfParagraph(false, "reversed"), SHOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-058#S1
test("with the rawCopy.balanceEdges boot setting on or off, a copy of the whole document is still the whole source", () => {
  for (const enabled of [true, false]) {
    const harness = createRuntimeHarness({ emptyBody: true, "rawCopy.balanceEdges": enabled });
    harness.dispatchMessage(sourceText(SOURCE));
    const taken = copy(harness);
    assert.equal(taken.prevented, true);
    assert.equal(taken.data["text/plain"], SOURCE);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
test("a copy before the page received the source text holds the shown text, not Markdown", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  const taken = copy(harness);
  assert.equal(taken.prevented, true);
  assert.equal(taken.data["text/plain"], SHOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-054#S2
test("the source text of another render is not kept", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText(SOURCE, { requestId: 12 }));
  assert.equal(copy(harness).data["text/plain"], SHOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-054#S2
test("a content patch drops the source text until the host sends the next one", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText(SOURCE));
  assert.equal(copy(harness).prevented, true);
  harness.dispatchMessage(patchMessage());
  assert.equal(copy(harness).data["text/plain"], SHOWN, "the text belongs to the render the patch replaced");
  harness.dispatchMessage(sourceText("# Next\n", { revision: 8, requestId: 12 }));
  assert.equal(copy(harness).data["text/plain"], "# Next\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S2
test("a collapsed selection, a selection outside the content and a selection in a text control stay native", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText(SOURCE));
  assert.equal(copy(harness, { isCollapsed: true }).prevented, false, "nothing selected");
  assert.equal(copy(harness, { rangeCount: 0 }).prevented, false, "no range");
  const field = createElement(harness, "textarea");
  Object.assign(field, { nodeType: 1, closest: () => field });
  Object.defineProperty(harness.document, "activeElement", { value: field, configurable: true });
  assert.equal(copy(harness).prevented, false, "the focus is in a text control");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
test("with a block selection in edit mode the browser's copy holds the shown text; in reading mode a leftover block selection does not block the raw copy", () => {
  const harness = createRuntimeHarness({ savedState: { editMode: true } });
  harness.dispatchMessage(sourceText(SOURCE));
  harness.dispatchDocument("click", {
    target: harness.mappings[0], shiftKey: true, preventDefault: () => undefined, stopPropagation: () => undefined,
  });
  assert.equal(harness.mappings[0]!.getAttribute("data-sphinx-preview-block-selected") !== null, true, "a block is selected");
  assert.equal(copy(harness).data["text/plain"], SHOWN, "edit mode with a block selection");
  harness.editModeButton.dispatch("click");
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "off");
  assert.equal(copy(harness).data["text/plain"], SOURCE, "reading mode, whatever selection is left over");
});

/** Gives a fake element the `closest` of the attribute selectors the copy handler asks for (one name, with or without a value). */
function withClosest(element: FakeNode): void {
  element.closest = (selector: string) => {
    const [, name, value] = /^\[([\w-]+)(?:="([^"]*)")?\]$/u.exec(selector) ?? [];
    for (let current: FakeNode | null = element; current && name; current = current.parentNode) {
      const found = (current.getAttribute as ((name: string) => string | null) | undefined)?.(name);
      if (found != null && (value === undefined || found === value)) return current;
    }
    return null;
  };
  element.hasAttribute = (name: string) => (element.getAttribute as (name: string) => string | null)(name) != null;
  element.firstElementChild = element.childNodes.find((child) => child.nodeType === 1) ?? null;
  for (const child of element.childNodes) if (child.nodeType === 1) withClosest(child);
}

/** The markup the fake selection holds. */
const CLONED = "<b>cloned</b>";

/**
 * The fake element keeps no markup of what is appended to it: the holder the page fills takes the cloned
 * contents' own, so a test sees whether the page put any HTML on the clipboard.
 */
function keepClonedMarkup(harness: RuntimeHarness): void {
  const create = harness.document.createElement as (tag: string) => RuntimeElement;
  harness.document.createElement = (tag: string): RuntimeElement => {
    const element = create(tag);
    element.appendChild = (child) => {
      element.innerHTML = child.innerHTML;
      return child;
    };
    return element;
  };
}

/** Copies the whole of `selected`, a text under the fake content `blocks`: what was put on the clipboard, and whether the page took the copy. */
function copyText(blocks: FakeNode[], selected: FakeNode, intersects = true): { data: Record<string, string>; prevented: boolean } {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText("Hello\n"));
  const content = readableContent(harness);
  for (const block of blocks) {
    withClosest(block);
    Object.assign(block, { parentNode: content, parentElement: content });
  }
  blocks.forEach((block, index) => Object.assign(block, { nextElementSibling: blocks[index + 1] ?? null }));
  Object.defineProperty(content, "childNodes", { value: blocks, configurable: true });
  (content as unknown as { contains(node: FakeNode | RuntimeElement): boolean }).contains = (node) => {
    for (let current: FakeNode | RuntimeElement | null = node; current; current = (current as FakeNode).parentNode) if (current === content) return true;
    return false;
  };
  const range = {
    startContainer: selected, startOffset: 0, endContainer: selected, endOffset: selected.data!.length,
    commonAncestorContainer: selected,
    intersectsNode: () => intersects,
    cloneContents: () => Object.assign(createElement(harness, "div"), { innerHTML: CLONED }),
  };
  keepClonedMarkup(harness);
  harness.window.getSelection = () => ({
    rangeCount: 1, isCollapsed: false, anchorNode: selected, focusNode: selected, getRangeAt: () => range, toString: () => SHOWN,
  });
  const data: Record<string, string> = {};
  let prevented = false;
  harness.dispatchDocument("copy", {
    clipboardData: { setData: (type: string, value: string) => { data[type] = value; } },
    preventDefault: () => { prevented = true; },
  });
  return { data, prevented };
}

const MAPPED = { "data-sphinx-source-line": "1", "data-sphinx-source-end-line": "1" };

/** A side-by-side card with one side, and the hidden page block it stands for. */
function card(sideName: "base" | "current"): { blocks: FakeNode[]; text: FakeNode } {
  const text = fakeText("Hello");
  const side = fakeElement("div", { "data-okf-sbs-side": sideName }, [fakeElement("p", MAPPED, [text])]);
  const original = fakeElement("p", { ...MAPPED, "data-okf-sbs-replaced": "" }, [fakeText("Hello")]);
  return { blocks: [fakeElement("div", { "data-okf-sbs-card": "" }, [side]), original], text };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-055#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S3
test("a selection outside the content stays the browser's copy; one only in interface chrome or in an old-side card holds the shown text", () => {
  const outside = fakeText("Hello");
  assert.deepEqual(copyText([fakeElement("p", MAPPED, [outside])], outside, false), { prevented: false, data: {} },
    "the selection does not reach the content");

  const label = fakeText("Copy");
  const chrome = fakeElement("p", MAPPED, [fakeText("Hello"), fakeElement("button", {}, [label])]);
  assert.deepEqual(copyText([chrome], label), { prevented: true, data: { "text/plain": SHOWN } }, "only the label of a button");

  const current = card("current");
  assert.deepEqual(copyText(current.blocks, current.text), { prevented: true, data: { "text/plain": "Hello\n", "text/html": CLONED } },
    "the current side of a card is the page block: its Markdown, here the whole document");
  const base = card("base");
  assert.deepEqual(copyText(base.blocks, base.text), { prevented: true, data: { "text/plain": SHOWN } }, "an edge in the old side");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-060#S2
test("a copy event without clipboard data is left to the browser", () => {
  const harness = createRuntimeHarness({ emptyBody: true });
  harness.dispatchMessage(sourceText(SOURCE));
  readableContent(harness);
  assert.equal(copy(harness).prevented, true, "the same selection is taken with clipboard data");
  let prevented = false;
  assert.doesNotThrow(() => harness.dispatchDocument("copy", { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, false);
});
