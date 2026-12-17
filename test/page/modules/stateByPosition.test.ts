/**
 * What the page keeps by position when a patch of a delta adds or takes out blocks (CR 633): the open
 * comment chips (by the line of their block and their rank in it) and the tab shown by each tab set (by
 * the position of the set and its sync group). A patch that told what it changed gives the page a
 * feature gives it when it looks at the whole document.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installChipToggle } from "../../../src/page/modules/chipToggle";
import type { ContentChange, ContentDelta } from "../../../src/page/modules/contentChange";
import { installTabs } from "../../../src/page/modules/tabs";
import { FakeDocument, FakeElement, provideGlobalElement, type FakeNode } from "./fakeDom";

provideGlobalElement(FakeElement);

const delta = (added: Element[], removed: Element[] = [], lineDelta = 0): ContentDelta => ({
  whole: false, added, removed, moved: [], suffix: [], range: added, neighbours: added, lineDelta,
});

class Doc extends FakeDocument {
  getElementById(id: string): FakeElement | null {
    return this.descendants().find((element) => element.getAttribute("id") === id) ?? null;
  }
  add2(...args: Parameters<FakeDocument["add"]>): FakeElement { return this.add(...args); }
}

const tabsOf = (document: Doc, set: FakeElement): FakeElement[] => set.querySelectorAll(".myst-tab");

/** A tab set of the renderer's markup: `titles` tabs, the first shown, each tab with a sync key. */
function tabSet(document: Doc, prefix: string, titles: string[], parent: FakeElement = document.content): FakeElement {
  const set = document.add("div", { class: "myst-tab-set", "data-myst-tab-group": "tab" }, parent);
  const list = document.add("div", { class: "myst-tab-list" }, set);
  titles.forEach((title, index) => {
    document.add("button", {
      class: "myst-tab", id: `${prefix}-tab-${index}`, "aria-controls": `${prefix}-panel-${index}`,
      "aria-selected": index === 0 ? "true" : "false", tabindex: index === 0 ? "0" : "-1", "data-myst-tab-sync": title,
    }, list, title);
  });
  titles.forEach((title, index) => {
    const panel = document.add("div", { class: "myst-tab-panel", id: `${prefix}-panel-${index}` }, set, title) as FakeElement & { hidden: boolean };
    panel.hidden = index !== 0;
  });
  return set;
}

const shownTabs = (document: Doc): string[] => document.querySelectorAll(".myst-tab-set")
  .map((set) => tabsOf(document, set).map((tab) => tab.getAttribute("aria-selected") === "true" ? tab.textContent : "-").join(""));

/** Two identical pages go through the same patch, one told as a delta and one as a whole: same tabs shown. */
function tabsAfterPatch(patch: (document: Doc) => ContentChange | undefined): { told: string[]; whole: string[] } {
  const run = (tell: boolean): string[] => {
    const document = new Doc();
    document.add("p", { "data-line": "1" }, document.content, "intro");
    tabSet(document, "a", ["X", "Y", "Z"]);
    tabSet(document, "b", ["X", "Y", "Z"]);
    const tabs = installTabs(document as never);
    // The reader chooses Y in the second set: the first follows by its sync key.
    tabsOf(document, document.querySelectorAll(".myst-tab-set")[1]!)[1]!.fire("click");
    const change = patch(document);
    tabs.apply(tell ? change : undefined);
    return shownTabs(document);
  };
  return { told: run(true), whole: run(false) };
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-023#S9
test("a patch that adds a paragraph above the tab sets leaves the tab each set shows", () => {
  const result = tabsAfterPatch((document) => {
    const added = document.add("p", { "data-line": "30" }, document.content, "a new paragraph");
    document.content.insertBefore(added, document.content.childNodes[0] as FakeNode);
    return delta([added as never]);
  });
  assert.deepEqual(result.told, ["-Y-", "-Y-"]);
  assert.deepEqual(result.told, result.whole);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-023#S9
test("a patch that adds a tab set above the others moves the choice by position, as the whole page does", () => {
  const result = tabsAfterPatch((document) => {
    const added = tabSet(document, "n", ["X", "Y", "Z"]);
    document.content.insertBefore(added, document.content.childNodes[1] as FakeNode);
    return delta([added as never]);
  });
  assert.deepEqual(result.told, result.whole);
  assert.equal(result.told.length, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-023#S9
test("a patch that takes a tab set out keeps the choice of the sets that stay", () => {
  const result = tabsAfterPatch((document) => {
    const removed = document.querySelectorAll(".myst-tab-set")[0]!;
    document.content.removeChild(removed);
    return delta([], [removed as never]);
  });
  assert.deepEqual(result.told, result.whole);
  assert.equal(result.told.length, 1);
});

/** A page of block elements with `children`, the minimum the chips read. */
class Block {
  attrs = new Map<string, string>();
  children: Block[] = [];
  parentElement: Block | null = null;
  hidden = false;
  constructor(public tagName: string, public classes: string[] = []) {}
  get classList() { return { contains: (name: string) => this.classes.includes(name) }; }
  setAttribute(name: string, value: string): void { this.attrs.set(name, value); }
  getAttribute(name: string): string | null { return this.attrs.get(name) ?? null; }
  append<T extends Block>(child: T): T { child.parentElement = this; this.children.push(child); return child; }
  matches(selector: string): boolean { return selector.startsWith(".") && this.classes.includes(selector.slice(1)); }
  querySelector(selector: string): Block | null { return this.all(selector)[0] ?? null; }
  all(selector: string): Block[] {
    return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.all(selector)]);
  }
  closest(selector: string): Block | null {
    for (let node: Block | null = this; node; node = node.parentElement) {
      if (selector.startsWith("[") && node.attrs.has(selector.slice(1, -1))) return node;
      if (selector.startsWith(".") && node.classes.includes(selector.slice(1))) return node;
    }
    return null;
  }
}

function commentIn(parent: Block): { block: Block; chip: Block; body: Block } {
  const block = parent.append(new Block("div", ["okf-comment"]));
  block.setAttribute("data-okf-comment-kind", "comment");
  const chip = block.append(new Block("span", ["okf-chip"]));
  const body = block.append(new Block("div", ["okf-comment-body"]));
  body.hidden = true;
  return { block, chip, body };
}

const paragraph = (content: Block, line: string): Block => {
  const block = content.append(new Block("p"));
  block.setAttribute("data-line", line);
  return block;
};

/** The state saved after a patch, told or not: both pages open the chip at line 9 first. */
function chipsAfterPatch(patch: (content: Block) => ContentChange): { told: string[]; whole: string[] } {
  const run = (tell: boolean): string[] => {
    const root = new Block("html");
    const content = root.append(new Block("main"));
    const handlers = new Map<string, Array<(event: unknown) => void>>();
    const document = {
      documentElement: root,
      addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, [...(handlers.get(type) ?? []), handler]),
      querySelectorAll: (selector: string) => root.all(selector),
    };
    let saved: unknown;
    const toggle = installChipToggle(document as never, { getState: () => saved, setState: (next: unknown) => { saved = next; } } as never, {}, () => undefined);
    const first = commentIn(paragraph(content, "3"));
    const second = commentIn(paragraph(content, "9"));
    const third = commentIn(paragraph(content, "9"));
    for (const handler of handlers.get("click") ?? []) handler({ target: second.chip });
    for (const handler of handlers.get("click") ?? []) handler({ target: third.chip });
    for (const handler of handlers.get("click") ?? []) handler({ target: third.chip });
    toggle.apply();
    const change = patch(content);
    toggle.apply(tell ? change : undefined);
    return [...toggle.expanded(), ...[first, second, third].map((one) => String(one.body.hidden))];
  };
  return { told: run(true), whole: run(false) };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-026#S5
test("a patch that adds a paragraph with no comment leaves the open chips", () => {
  const result = chipsAfterPatch((content) => delta([paragraph(content, "20") as never]));
  assert.deepEqual(result.told, ["9:0", "true", "false", "true"]);
  assert.deepEqual(result.told, result.whole);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-026#S5
test("a patch that adds a comment, or moves the lines, keys the chips as the whole page does", () => {
  const added = chipsAfterPatch((content) => {
    const block = paragraph(content, "5");
    commentIn(block);
    return delta([block as never]);
  });
  assert.deepEqual(added.told, added.whole);
  const shifted = chipsAfterPatch((content) => {
    for (const child of content.children) child.setAttribute("data-line", String(Number(child.getAttribute("data-line")) + 1));
    return delta([paragraph(content, "2") as never], [], 1);
  });
  assert.deepEqual(shifted.told, shifted.whole);
});
