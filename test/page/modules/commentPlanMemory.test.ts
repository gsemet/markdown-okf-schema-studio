/**
 * Which threads a new plan takes with the threads that changed (CR-663): those whose spans of
 * top-level blocks overlap theirs. The spans are searched, not compared pair by pair, with the same
 * answers, and the comparisons of positions grow with the number of threads, not with its square.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createPlanMemory, type PlanMemory } from "../../../src/page/modules/commentPlanMemory";
import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import type { PageCommentThread } from "../../../src/page/modules/commentThreadData";
import { FakeDocument, FakeElement, FakeNode, provideGlobalElement } from "./fakeDom";

class PageDocument extends FakeDocument {
  constructor() {
    super();
    this.content.setAttribute("id", "sphinx-myst-preview-content");
  }
  get documentElement(): FakeElement { return this; }
  getElementById(id: string): FakeElement | null {
    return this.querySelectorAll("[id]").find((element) => element.getAttribute("id") === id) ?? null;
  }
}
provideGlobalElement(FakeElement);

const threadOn = (id: string, line: number, replies = 1): PageCommentThread => ({
  id,
  anchor: { line, endLine: line, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-12-22T10:00:00Z",
  comments: Array.from({ length: replies }, (_, at) => ({ id: `${id}-${at}`, author: "Ada", createdAt: "2026-12-22T10:00:00Z", body: id })),
}) as unknown as PageCommentThread;

/** Counts the position comparisons `run` makes. */
function comparisons(run: () => void): number {
  const compare = FakeNode.prototype.compareDocumentPosition;
  let calls = 0;
  FakeNode.prototype.compareDocumentPosition = function (this: FakeNode, other: FakeNode): number {
    calls += 1;
    return compare.call(this, other);
  };
  try {
    run();
  } finally {
    FakeNode.prototype.compareDocumentPosition = compare;
  }
  return calls;
}

/**
 * The comparisons of the Save of a comment in the middle of a page of `count` blocks, a thread on
 * each: the new thread adds a line, so every thread below it is posted with its new lines.
 */
function saveInTheMiddle(count: number): number {
  const document = new PageDocument();
  for (let at = 0; at < count; at += 1) document.add("p", { "data-line": String(2 * at + 1) }, document.content, `words ${at}`);
  const visits: string[] = [];
  const window = { innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined };
  const comments = installCommentThreads(document as never, window as never,
    { reply: () => undefined, resolve: () => undefined, remove: () => undefined, planned: (id) => { visits.push(id); } });
  const threads = Array.from({ length: count }, (_, at) => threadOn(`t${at}`, 2 * at + 1));
  comments.setThreads(threads);
  const middle = count >> 1;
  document.content.childNodes.slice(middle + 1).forEach((block) => {
    const element = block as FakeElement;
    element.setAttribute("data-line", String(Number(element.getAttribute("data-line")) + 2));
  });
  const next = threads.map((thread, at) => at > middle ? threadOn(thread.id, 2 * at + 3) : thread);
  visits.length = 0;
  const calls = comparisons(() => {
    comments.setThreads([...next, threadOn("new", 2 * middle + 1)]);
  });
  // The threads below the change, the new one and the one of its block: those above are not planned.
  assert.equal(visits.length, count - middle + 1);
  return calls;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a Save in the middle of the page compares positions in proportion to the number of threads", () => {
  const few = saveInTheMiddle(100);
  const many = saveInTheMiddle(400);
  assert.ok(few > 0, "the plan compares positions");
  // Four times the threads: about four times the comparisons and a few more per search, not sixteen times.
  assert.ok(many < 6 * few, `100 threads: ${few} comparisons, 400 threads: ${many}`);
});

/** The positions as a browser gives them: removed nodes get an arbitrary order, the same each time. */
function withBrowserOrder(run: () => void): void {
  const compare = FakeNode.prototype.compareDocumentPosition;
  const ranks = new Map<FakeNode, number>();
  let seed = 7;
  const rank = (node: FakeNode): number => {
    if (!ranks.has(node)) ranks.set(node, seed = (seed * 48271) % 2147483647);
    return ranks.get(node)!;
  };
  FakeNode.prototype.compareDocumentPosition = function (this: FakeNode, other: FakeNode): number {
    const found = compare.call(this, other);
    return found === 1 ? 1 | 32 | (rank(this) < rank(other) ? 4 : 2) : found;
  };
  try {
    run();
  } finally {
    FakeNode.prototype.compareDocumentPosition = compare;
  }
}

interface Span { from: FakeElement; to: FakeElement }

/** Gives the memory what a plan of every thread looked at. */
function planned(memory: PlanMemory, threads: PageCommentThread[], spans: ReadonlyMap<string, readonly Span[]>): void {
  const session = memory.session();
  for (const thread of threads) {
    for (const window of spans.get(thread.id)!) session.note(thread, { window: window as never });
  }
  memory.end(threads, threads, threads.map(() => ({ kind: "quote" })), true);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("the threads planned are those the pair by pair comparison of the spans gives, removed blocks included", () => {
  let seed = 663;
  const random = (below: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  let grew = 0;
  let detached = 0;
  withBrowserOrder(() => {
    for (let run = 0; run < 600; run += 1) {
      const document = new PageDocument();
      const blocks = Array.from({ length: 16 }, (_, at) => document.add("p", { "data-line": String(at + 1) }, document.content, "w"));
      const memory = createPlanMemory(document as never, (node) => (node as unknown as FakeNode).isConnected);
      memory.begin([], undefined, true, new Set());
      // Each thread looked at one or two ranges of blocks, mostly short ones.
      const spans = new Map<string, Span[]>();
      const threads = Array.from({ length: 2 + random(10) }, (_, at) => {
        const line = 1 + random(blocks.length);
        spans.set(`t${at}`, Array.from({ length: 1 + random(2) }, () => {
          const from = random(blocks.length);
          return { from: blocks[from]!, to: blocks[Math.min(blocks.length - 1, from + random(random(8) === 0 ? 10 : 2))]! };
        }));
        return threadOn(`t${at}`, line);
      });
      planned(memory, threads, spans);

      const removed = new Set(Array.from({ length: random(3) }, () => blocks[random(blocks.length)]!));
      for (const block of removed) block.remove();
      const changed = new Set(threads.filter(() => random(4) === 0).map((thread) => thread.id));
      const next = threads.filter(() => random(5) !== 0)
        .map((thread) => changed.has(thread.id) ? threadOn(thread.id, thread.anchor.line, 2) : thread);

      // The plan memory's rule, written pair by pair. A changed thread also looks at the block of its line.
      const precedes = (a: FakeElement, b: FakeElement): boolean => a === b || (a.compareDocumentPosition(b) & 4) !== 0;
      const overlap = (a: Span, b: Span): boolean => precedes(a.from, b.to) && precedes(b.from, a.to);
      const expected = new Set<string>();
      const looked: Span[] = [];
      let everywhere = false;
      for (const thread of threads) {
        if (next.some((one) => one.id === thread.id)) continue;
        expected.add(thread.id);
        looked.push(...spans.get(thread.id)!);
      }
      for (const thread of next) {
        if (!changed.has(thread.id)) continue;
        expected.add(thread.id);
        const block = blocks[thread.anchor.line - 1]!;
        looked.push(...spans.get(thread.id)!);
        if (removed.has(block)) everywhere = true;
        else looked.push({ from: block, to: block });
      }
      const seeds = expected.size;
      for (const thread of next) {
        if (!expected.has(thread.id) && (everywhere || spans.get(thread.id)!.some((span) => looked.some((other) => overlap(span, other))))) {
          expected.add(thread.id);
        }
      }
      grew += expected.size > seeds ? 1 : 0;
      detached += removed.size > 0 && !everywhere && expected.size > seeds ? 1 : 0;

      const ids = memory.begin(next, undefined, false, new Set());
      assert.deepEqual([...ids!].sort(), [...expected].sort(), `run ${run}`);
    }
  });
  assert.ok(grew > 50, `${grew} runs took threads with the changed ones`);
  assert.ok(detached > 10, `${detached} of them with a removed block`);
});
