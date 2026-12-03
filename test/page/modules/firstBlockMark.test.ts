import * as assert from "node:assert/strict";
import { test } from "node:test";

import { FIRST_BLOCK_ATTRIBUTE, markFirstBlock } from "../../../src/page/modules/firstBlockMark";

class Child {
  readonly attributes = new Map<string, string>();
  nextElementSibling: Child | null = null;
  constructor(readonly name: string, marker?: "start" | "end") {
    if (marker) this.attributes.set(`data-okf-comment-${marker}`, "t_1");
  }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  removeAttribute(name: string): void { this.attributes.delete(name); }
}

function content(children: Child[]): Element {
  children.forEach((child, index) => { child.nextElementSibling = children[index + 1] ?? null; });
  return { children, firstElementChild: children[0] ?? null } as unknown as Element;
}

const marked = (children: Child[]): string[] => children
  .filter((child) => child.attributes.has(FIRST_BLOCK_ATTRIBUTE))
  .map((child) => child.name);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("only a first block behind markers is marked, and the mark leaves when the block is no longer there", () => {
  const title = new Child("title");
  const text = new Child("text");
  const start = new Child("start", "start");
  const end = new Child("end", "end");

  const behind = [start, new Child("second start", "start"), title, end, text];
  markFirstBlock(content(behind));
  assert.deepEqual(marked(behind), ["title"]);

  // A block written above the thread: the title is further down and takes no first-element gap.
  const intro = new Child("intro");
  const lower = [intro, start, title, end, text];
  markFirstBlock(content(lower));
  assert.deepEqual(marked(lower), []);

  // The markers gone: the title is the first child, which the style rule already knows.
  markFirstBlock(content([start, title, end]));
  const plain = [title, text];
  markFirstBlock(content(plain));
  assert.deepEqual(marked(plain), []);

  const onlyMarkers = [start, end];
  markFirstBlock(content(onlyMarkers));
  assert.deepEqual(marked(onlyMarkers), []);
});
