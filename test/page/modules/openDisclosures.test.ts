/**
 * The open dropdowns of the page, kept by their place and read again only when a `details` changed (CR 633).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { trackOpenDisclosures } from "../../../src/page/modules/openDisclosures";

interface FakeDetails { nodeType: 1; nodeName: string; open: boolean; matches(selector: string): boolean; querySelector(selector: string): unknown }

const details = (open: boolean): FakeDetails => ({
  nodeType: 1, nodeName: "DETAILS", open, matches: (selector) => selector === "details", querySelector: () => null,
});
const paragraph = (): FakeDetails => ({
  nodeType: 1, nodeName: "P", open: false, matches: () => false, querySelector: () => null,
});

/** A page of `list`, whose queries are counted, and an observer the test feeds with records. */
function page(list: FakeDetails[]) {
  let queries = 0;
  let queued: unknown[] = [];
  let deliver: ((records: unknown[]) => void) | undefined;
  const document = {
    body: {},
    querySelectorAll: (selector: string) => {
      assert.equal(selector, "details");
      queries += 1;
      return list.slice();
    },
  } as unknown as Document;
  class FakeObserver {
    constructor(callback: (records: unknown[]) => void) { deliver = callback; }
    observe(): void { /* the records come from the test */ }
    takeRecords(): unknown[] { const taken = queued; queued = []; return taken; }
  }
  const tracked = trackOpenDisclosures(document, FakeObserver as unknown as typeof MutationObserver);
  return {
    tracked,
    queries: () => queries,
    /** A mutation the page made: queued until the page reads or the observer delivers it. */
    mutate: (record: unknown) => { queued.push(record); },
    deliverNow: () => { const records = queued; queued = []; deliver?.(records); },
  };
}

const added = (...nodes: FakeDetails[]) => ({ type: "childList", addedNodes: nodes, removedNodes: [] });
const removed = (...nodes: FakeDetails[]) => ({ type: "childList", addedNodes: [], removedNodes: nodes });
const toggled = (node: FakeDetails) => ({ type: "attributes", target: node });

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("the open dropdowns are read once, and again only after a dropdown was added, removed, opened or closed", () => {
  const list = [details(true), details(false), details(true)];
  const { tracked, queries, mutate } = page(list);
  assert.deepEqual(tracked.indices(), [0, 2]);
  assert.equal(queries(), 1);
  // Blocks without a dropdown came and went: nothing is read again.
  mutate(added(paragraph()));
  mutate(removed(paragraph()));
  mutate(toggled(paragraph()));
  assert.equal(tracked.changed(), false);
  assert.deepEqual(tracked.indices(), [0, 2]);
  assert.equal(queries(), 1, "no dropdown changed: the document is not read again");
  // The reader opens the second one.
  list[1]!.open = true;
  mutate(toggled(list[1]!));
  assert.equal(tracked.changed(), true);
  assert.deepEqual(tracked.indices(), [0, 1, 2]);
  assert.equal(queries(), 2);
  // A dropdown comes before the others, then one goes.
  const fresh = details(false);
  list.unshift(fresh);
  mutate(added(fresh));
  assert.deepEqual(tracked.indices(), [1, 2, 3]);
  list.splice(0, 1);
  mutate(removed(fresh));
  assert.deepEqual(tracked.indices(), [0, 1, 2]);
  assert.equal(queries(), 4);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("a dropdown inside a block that came or went counts, and records the observer already delivered count too", () => {
  const list = [details(true)];
  const { tracked, queries, mutate, deliverNow } = page(list);
  assert.deepEqual(tracked.indices(), [0]);
  const wrapper = { ...paragraph(), querySelector: (selector: string) => selector === "details" ? list[0] : null };
  mutate(added(wrapper as unknown as FakeDetails));
  deliverNow();
  assert.equal(tracked.changed(), true, "the records of an earlier microtask are not lost");
  assert.deepEqual(tracked.indices(), [0]);
  assert.equal(queries(), 2);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("without a mutation observer the document is read every time, and a change is always reported", () => {
  let queries = 0;
  const document = { body: {}, querySelectorAll: () => { queries += 1; return [details(true)]; } } as unknown as Document;
  const tracked = trackOpenDisclosures(document, undefined);
  assert.deepEqual(tracked.indices(), [0]);
  assert.deepEqual(tracked.indices(), [0]);
  assert.equal(queries, 2);
  assert.equal(tracked.changed(), true);
});
