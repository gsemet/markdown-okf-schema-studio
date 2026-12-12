import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";

/**
 * The measured zone of the page (features/blockLayout.ts): the geometry the page reads at a measure,
 * a lookup or a settling pass is the viewport plus a margin and the nearest blocks, not every mapped
 * block. The fake page is built with the shipped margin (one viewport) and many blocks; each answer is
 * compared with the same page measured whole (the margin the tests written before the zone use).
 * Block `i` starts at source line `1 + 3 i`, ends two lines later, sits `100 i` px down and is 80 px tall.
 */

const IDS = { documentId: "file:///active.md", revision: 7, requestId: 11 };
const VIEWPORT = 600;
const BLOCK_STEP = 100;
const LINE_STEP = 3;

const lineOf = (index: number): number => 1 + LINE_STEP * index;

interface PageOptions {
  zoned?: boolean;
  /** Blocks with index in [first, last] are the content of a closed disclosure. */
  closed?: readonly [number, number];
  /** Blocks with index in [first, last] are the blocks of a folded section: each carries `hidden="until-found"`. */
  folded?: readonly [number, number];
}

interface LongPage {
  harness: RuntimeHarness;
  blocks: RuntimeElement[];
}

function longPage(count: number, { zoned = true, closed, folded }: PageOptions = {}): LongPage {
  const harness = createRuntimeHarness({
    emptyBody: true,
    viewportHeight: VIEWPORT,
    mutationObserver: true,
    virtualClock: true,
    ...(zoned ? { zoneMarginViewports: 1 } : {}),
  });
  const blocks: RuntimeElement[] = [];
  let disclosure: RuntimeElement | undefined;
  for (let index = 0; index < count; index += 1) {
    const hidden = closed !== undefined && index >= closed[0] && index <= closed[1];
    const fold = folded !== undefined && index >= folded[0] && index <= folded[1];
    const block = new RuntimeElement({
      ...(fold ? { hidden: "until-found" } : {}),
      "data-sphinx-preview-document": "file:///active.md",
      "data-sphinx-source-end-line": String(lineOf(index) + 2),
      "data-sphinx-source-file": "/workspace/active.md",
      "data-sphinx-source-line": String(lineOf(index)),
    }, harness.windowState, BLOCK_STEP * index, hidden || fold ? 0 : 80, "p").trackClientRects();
    if (hidden) {
      block.noBox = true;
      if (!disclosure) {
        // The disclosure is not a mapped block: it holds the closed run, at the place of its first block.
        disclosure = new RuntimeElement({}, harness.windowState, BLOCK_STEP * index, 30, "details").trackClientRects();
        disclosure.parentElement = harness.previewContent;
      }
      disclosure.appendChild(block);
    }
    blocks.push(block);
    harness.mappings.push(block);
  }
  harness.documentElement.scrollHeight = BLOCK_STEP * count;
  harness.queueMutations([{ type: "childList", addedNodes: [{ nodeType: 1, matches: () => true }], removedNodes: [] }]);
  harness.deliverMutations();
  harness.triggerResizeObserver();
  harness.flushFrames();
  return { harness, blocks };
}

/** All the geometry reads of the blocks: bounding rectangles, computed styles and client rectangles. */
function readsOf(blocks: readonly RuntimeElement[]): number {
  return blocks.reduce((sum, block) => sum + block.rectReadCount + block.computedStyleReadCount + block.clientRectsReadCount, 0);
}

function scrollTo(harness: RuntimeHarness, scrollY: number): void {
  harness.windowState.scrollY = scrollY;
  harness.dispatchWindow("scroll");
  harness.flushFrames();
}

function reported(harness: RuntimeHarness): { line: unknown; anchorLine: unknown; scrollTop: unknown } | undefined {
  const message = harness.messages.filter((candidate) => candidate.type === "previewScroll").at(-1);
  return message === undefined ? undefined : { line: message.line, anchorLine: message.anchorLine, scrollTop: message.scrollTop };
}

/** The reads one more measure costs when the reader sits in the middle of a page of `count` blocks. */
function measureReads(count: number): number {
  const { harness, blocks } = longPage(count);
  scrollTo(harness, Math.floor(count / 2) * BLOCK_STEP);
  const before = readsOf(blocks);
  harness.dispatchWindow("resize");
  harness.flushFrames();
  return readsOf(blocks) - before;
}

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a measure reads the blocks near the viewport, and as many on a page ten times longer", () => {
  const short = measureReads(100);
  const long = measureReads(1_000);
  assert.ok(short > 0, "the blocks of the zone are read");
  // The zone holds 1800 px of 100 px blocks; ten times the blocks cost a few more reads, for the search of the zone's start.
  assert.ok(long < 250, `a thousand blocks cost ${long} reads`);
  assert.ok(long - short <= 40, `${short} reads for 100 blocks, ${long} for 1000`);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the blocks far from the viewport are not read by the boot, a scroll or a resize", () => {
  const { harness, blocks } = longPage(500);
  scrollTo(harness, 20 * BLOCK_STEP);
  harness.dispatchWindow("resize");
  harness.flushFrames();
  const far = blocks.slice(100, 400);
  assert.ok(readsOf(far) < 60, `${readsOf(far)} reads for ${far.length} blocks: the probes of a search only`);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the settling pass reads the measured blocks only", () => {
  const { harness, blocks } = longPage(400);
  scrollTo(harness, 200 * BLOCK_STEP);
  const before = readsOf(blocks);
  harness.triggerResizeObserver();
  harness.flushFrames();
  const pass = readsOf(blocks) - before;
  assert.ok(pass > 0 && pass < 250, `the pass read ${pass}`);
  // The block far below changed height: only the content's height says so, and the pass takes it as a change.
  const rested = harness.windowState.scrollY;
  harness.previewContent.height += 60;
  blocks[350]!.height += 60;
  const settled = harness.messages.length;
  harness.triggerResizeObserver();
  harness.flushFrames();
  assert.equal(harness.windowState.scrollY, rested, "the anchor is applied again where it was");
  assert.equal(harness.messages.slice(settled).some((message) => message.type === "previewScroll"), false, "nothing is reported");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a layout change does not read the list of the blocks again, a content change does", () => {
  const { harness } = longPage(200);
  const queries = (): number => harness.counters.mappedBlockQueries;
  scrollTo(harness, 50 * BLOCK_STEP);
  const before = queries();
  harness.queueMutations([{ type: "attributes", attributeName: "style" }]);
  harness.deliverMutations();
  harness.triggerResizeObserver();
  harness.flushFrames();
  harness.dispatchWindow("resize");
  harness.flushFrames();
  assert.equal(queries(), before, "a layout change and a resize reuse the list");
  harness.queueMutations([{ type: "childList", addedNodes: [{ nodeType: 1, matches: () => true }], removedNodes: [] }]);
  harness.deliverMutations();
  harness.dispatchWindow("resize");
  harness.flushFrames();
  assert.equal(queries(), before + 1, "an added mapped block makes the list read again, once");
  harness.queueMutations([{ type: "attributes", attributeName: "data-sphinx-source-line" }]);
  harness.deliverMutations();
  harness.dispatchWindow("resize");
  harness.flushFrames();
  assert.equal(queries(), before + 2, "a rewritten mapping attribute, too");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the line at the reading line is the same as on a page measured whole, at any scroll", () => {
  for (const scrollY of [0, 4_321, 25_000, 49_700, 70_000]) {
    const zoned = longPage(800);
    const whole = longPage(800, { zoned: false });
    scrollTo(zoned.harness, scrollY);
    scrollTo(whole.harness, scrollY);
    assert.deepEqual(reported(zoned.harness), reported(whole.harness), `scrollY ${scrollY}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a source scroll to a far line, and a far pin, land where the page measured whole puts them", () => {
  for (const index of [3, 150, 399, 640, 799]) {
    const zoned = longPage(800);
    const whole = longPage(800, { zoned: false });
    for (const { harness } of [zoned, whole]) {
      harness.dispatchMessage({ type: "sourceScroll", ...IDS, line: lineOf(index) + 1 });
      harness.flushFrames();
    }
    assert.equal(zoned.harness.windowState.scrollY, whole.harness.windowState.scrollY, `line of block ${index}`);
    assert.deepEqual(reported(zoned.harness), reported(whole.harness));
  }
  const zoned = longPage(800);
  const whole = longPage(800, { zoned: false });
  for (const { harness } of [zoned, whole]) {
    harness.dispatchMessage({ type: "previewRevealLine", ...IDS, line: lineOf(500) });
    harness.flushFrames();
  }
  assert.equal(zoned.harness.windowState.scrollY, whole.harness.windowState.scrollY, "the line marker reveals a far line");
  assert.ok(zoned.harness.windowState.scrollY > 40_000);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a far fragment, with or without its line, scrolls where the page measured whole does", () => {
  for (const sourceLine of [lineOf(250) + 1, lineOf(700), undefined]) {
    const zoned = longPage(800);
    const whole = longPage(800, { zoned: false });
    for (const { harness } of [zoned, whole]) {
      harness.dispatchMessage({
        type: "navigateAnchor", ...IDS, value: "#unmapped-heading", ...(sourceLine === undefined ? {} : { sourceLine }),
      });
      harness.flushFrames();
    }
    assert.equal(zoned.harness.windowState.scrollY, whole.harness.windowState.scrollY, `line ${sourceLine}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a pending anchor far from the viewport is kept through a height change near it", () => {
  const zoned = longPage(600);
  const whole = longPage(600, { zoned: false });
  for (const { harness, blocks } of [zoned, whole]) {
    harness.dispatchMessage({ type: "sourceScroll", ...IDS, line: lineOf(400) });
    harness.flushFrames();
    // A late image above the reading line: the blocks below it move down by 60 px.
    for (const block of blocks.slice(380)) block.top += 60;
    harness.previewContent.height += 60;
    harness.triggerResizeObserver();
    harness.flushFrames();
  }
  assert.equal(zoned.harness.windowState.scrollY, whole.harness.windowState.scrollY);
  assert.equal(zoned.blocks[400]!.getBoundingClientRect().top, whole.blocks[400]!.getBoundingClientRect().top,
    "the anchor line is back at the reading line");
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the blocks of a closed disclosure are skipped as one run, and a line in it takes the block before", () => {
  const closed = [200, 399] as const;
  const zoned = longPage(600, { closed });
  const shown = longPage(600, { zoned: false, closed });
  const hidden = zoned.blocks.slice(closed[0], closed[1] + 1);
  scrollTo(zoned.harness, 150 * BLOCK_STEP);
  zoned.harness.dispatchMessage({ type: "sourceScroll", ...IDS, line: lineOf(300) });
  zoned.harness.flushFrames();
  shown.harness.dispatchMessage({ type: "sourceScroll", ...IDS, line: lineOf(300) });
  shown.harness.flushFrames();
  assert.equal(zoned.harness.windowState.scrollY, shown.harness.windowState.scrollY);
  assert.equal(zoned.blocks[199]!.getBoundingClientRect().top, shown.blocks[199]!.getBoundingClientRect().top,
    "the line lands on the block before the closed run");
  assert.ok(readsOf(hidden) < 40, `${readsOf(hidden)} reads for ${hidden.length} blocks of a closed run`);
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S4
// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("a height change below the zone is settled as on a page measured whole, with and without the reader's wheel", () => {
  for (const wheel of [true, false]) {
    const outcome = [longPage(400), longPage(400, { zoned: false })].map(({ harness, blocks }) => {
      scrollTo(harness, 20_000);
      const sent = harness.messages.length;
      if (wheel) {
        harness.dispatchWindow("wheel");
        harness.advanceTimers(100);
      }
      for (const block of blocks.slice(350)) block.top += 60;
      harness.previewContent.height += 60;
      harness.windowState.scrollY += 100;
      harness.triggerResizeObserver();
      harness.dispatchWindow("scroll");
      harness.flushFrames();
      return { scrollY: harness.windowState.scrollY, sent: harness.messages.slice(sent).map((message) => message.type) };
    });
    assert.deepEqual(outcome[0], outcome[1], wheel ? "with a wheel" : "without");
    if (wheel) assert.equal(outcome[0]!.scrollY, 20_100, "the reader's position is kept");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-LIFE-119#S9
test("the blocks of a folded section, each hidden on its own, cost no read and a line in them takes the block before", () => {
  const folded = [200, 399] as const;
  const zoned = longPage(600, { folded });
  const shown = longPage(600, { zoned: false, folded });
  scrollTo(zoned.harness, 150 * BLOCK_STEP);
  scrollTo(shown.harness, 150 * BLOCK_STEP);
  for (const { harness } of [zoned, shown]) {
    harness.dispatchMessage({ type: "sourceScroll", ...IDS, line: lineOf(300) });
    harness.flushFrames();
  }
  assert.equal(zoned.harness.windowState.scrollY, shown.harness.windowState.scrollY);
  assert.equal(zoned.blocks[199]!.getBoundingClientRect().top, shown.blocks[199]!.getBoundingClientRect().top);
  assert.equal(readsOf(zoned.blocks.slice(200, 400)), 0, "no block of the folded run is read");
  // The reader scrolls into and past the folded run: the line read is the one of the page measured whole.
  for (const scrollY of [19_900, 20_800, 40_500]) {
    scrollTo(zoned.harness, scrollY);
    scrollTo(shown.harness, scrollY);
    assert.deepEqual(reported(zoned.harness), reported(shown.harness), `scrollY ${scrollY}`);
  }
});
