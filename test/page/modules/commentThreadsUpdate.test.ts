/**
 * What the page changes when the host posts the review threads again: only the elements of the
 * threads whose place or shown state differs, with the same page as a fresh one that receives the
 * same list, and a new measure of the page only when a block can have moved.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { registerHostHandlers } from "../../../src/page/features/hostHandlers";
import { installCommentThreads } from "../../../src/page/modules/commentThreads";
import type { ContentDelta } from "../../../src/page/modules/contentChange";
import { FakeDocument, FakeElement, FakeText, provideGlobalElement, type FakeNode } from "./fakeDom";

type Thread = Record<string, unknown> & { id: string };

/** The content element is found by its id, and the root carries the hidden comments attribute. */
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

/** Mapped blocks of every kind the page places a thread on. */
function page(): {
  document: PageDocument;
  comments: ReturnType<typeof installCommentThreads>;
  /** The threads a plan visited, in order: told by the `planned` hook. */
  visits: string[];
} {
  const document = new PageDocument();
  const first = document.add("p", { "data-line": "1" }, document.content, "alpha beta gamma delta ");
  document.add("em", {}, first, "alpha beta");
  first.appendChild(document.createTextNode(" gamma again, alpha"));
  const quote = document.add("div", { "data-line": "3", "data-end-line": "8" });
  document.add("p", { "data-line": "4" }, quote, "nested paragraph with a few words and words");
  quote.appendChild(document.createTextNode("between the paragraphs "));
  document.add("p", { "data-line": "6" }, quote, "second nested line of text here");
  const list = document.add("ul", { "data-line": "10", "data-end-line": "11" });
  document.add("li", { "data-line": "10" }, list, "list item one");
  document.add("li", { "data-line": "11" }, list, "list item two");
  const pre = document.add("pre", { "data-line": "14" });
  document.add("code", {}, pre, "alpha code");
  document.add("table", { "data-line": "16", "data-end-line": "18" });
  document.add("p", { "data-line": "20" }, document.content, "a sentence that moved somewhere unique in the text");
  const wrapper = document.add("div", { "data-line": "22", "data-end-line": "23" }, document.content, "wrapper words ");
  const inner = document.add("pre", { "data-line": "23" }, wrapper);
  document.add("code", {}, inner, "inner code");
  document.add("footer", {}, document.body, "after the content");
  provideGlobalElement(FakeElement);
  const visits: string[] = [];
  const window = {
    innerWidth: 800, innerHeight: 600, setTimeout: () => 1, clearTimeout: () => undefined,
  };
  const comments = installCommentThreads(document as never, window as never,
    { reply: () => undefined, resolve: () => undefined, remove: () => undefined, planned: (id) => { visits.push(id); } });
  return { document, comments, visits };
}

const thread = (id: string, line: number, quote: string, overrides: Record<string, unknown> = {}): Thread => ({
  id,
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-11-27T10:00:00Z",
  comments: [{ id: `${id}-1`, author: "Ada", createdAt: "2026-11-27T10:00:00Z", body: `Comment of ${id}` }],
  ...overrides,
});

/** Threads of every placement: highlights, badges inside and below blocks, orphans. */
const POOL: Thread[] = [
  thread("a", 1, "alpha"),
  thread("b", 1, "alpha"),
  thread("c", 1, "beta gamma"),
  thread("d", 1, "gamma delta"),
  thread("e", 1, "alpha beta gamma delta"),
  thread("f", 1, "gamma"),
  thread("g", 4, "words"),
  thread("h", 3, "words"),
  thread("i", 3, "between the paragraphs"),
  thread("j", 6, "second nested"),
  thread("k", 3, "second nested line"),
  thread("l", 10, "list item"),
  thread("m", 11, "item two"),
  thread("n", 10, "not in the list"),
  thread("o", 1, "not in the paragraph"),
  thread("p", 1, ""),
  thread("q", 14, "alpha code"),
  thread("r", 14, "other"),
  thread("s", 16, "cell"),
  thread("t", 16, "row", { resolved: true }),
  thread("u", 99, "moved somewhere unique"),
  thread("v", 99, "words"),
  thread("w", 99, "never written anywhere", { orphaned: false }),
  thread("x", 1, "alpha", { orphaned: true }),
  thread("y", 22, "wrapper words"),
  thread("z", 22, "absent from the wrapper"),
  thread("A", 23, "inner code"),
  thread("B", 1, "again, alpha", { orphaned: false }),
  thread("C", 99, "a sentence that moved"),
  thread("D", 1, "nowhere in the first block"),
];

const pick = (...ids: string[]): Thread[] => ids.map((id) => POOL.find((candidate) => candidate.id === id)!);

/** The page as data: tags, attributes and every text node. */
const dump = (node: FakeNode): unknown => node instanceof FakeText ? node.nodeValue : [
  (node as FakeElement).tagName,
  [...(node as FakeElement).attrs].sort(([a], [b]) => a.localeCompare(b)),
  (node as FakeElement).childNodes.map(dump),
];

const hide = (document: PageDocument, hidden: boolean): void => {
  if (hidden) document.setAttribute("data-sphinx-preview-comments", "off");
  else document.removeAttribute("data-sphinx-preview-comments");
};

/** The same objects, not equal copies. */
const assertSame = (actual: readonly unknown[], expected: readonly unknown[], what: string): void => {
  assert.equal(actual.length, expected.length, what);
  expected.forEach((object, index) => assert.ok(actual[index] === object, `${what} (number ${index + 1})`));
};

/** A fresh page that receives only this list. */
function fromNothing(threads: Thread[], hidden = false): unknown {
  const fresh = page();
  hide(fresh.document, hidden);
  fresh.comments.setThreads(threads);
  return dump(fresh.document);
}

const holders = (document: PageDocument): FakeElement[] => document.querySelectorAll(
  "[data-okf-comment-thread], [data-okf-comment-badge], [data-okf-comment-orphan]");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S1
test("adding one comment keeps the elements of the other threads and reads the mapped blocks once", () => {
  const { document, comments } = page();
  const shown = pick("a", "c", "g", "j", "l", "n", "q", "x");
  comments.setThreads(shown);
  const before = holders(document);
  assert.equal(before.length, shown.length);
  const places = before.map((element) => element.parentNode);
  const written: string[] = [];
  for (const element of before) {
    const set = element.setAttribute.bind(element);
    element.setAttribute = (name, value) => { written.push(name); set(name, value); };
    element.removeAttribute = (name) => { written.push(name); element.attrs.delete(name); };
  }
  const untouched = document.querySelectorAll("[data-line]").filter((block) => block.getAttribute("data-line") !== "20")
    .map((block) => ({ block, nodes: [...block.childNodes] }));
  let reads = 0;
  const query = document.querySelectorAll.bind(document);
  document.querySelectorAll = (selector) => {
    if (selector === "[data-line]") reads += 1;
    return query(selector);
  };

  comments.setThreads([...shown, thread("new", 20, "somewhere unique")]);

  document.querySelectorAll = query;
  assert.equal(reads, 1, "one update reads the [data-line] blocks once");
  const after = holders(document);
  assert.equal(after.length, shown.length + 1);
  before.forEach((element, index) => {
    assert.ok(after.includes(element), `the element of thread ${index} is the same element`);
    assert.ok(element.parentNode === places[index], `the element of thread ${index} stays in its place`);
  });
  assert.deepEqual(written, [], "no attribute of an unchanged thread is written");
  for (const { block, nodes } of untouched) {
    assertSame(block.childNodes, nodes, "the other blocks keep their nodes");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S1
test("a reply, a resolve and a delete keep the elements of the threads that did not change", () => {
  const { document, comments } = page();
  const [a, g, x, n] = pick("a", "g", "x", "n") as [Thread, Thread, Thread, Thread];
  comments.setThreads([a, g, x, n]);
  const [markA, markG, badgeN, entryX] = holders(document);
  const replied = { ...a, comments: [...(a.comments as unknown[]), { id: "r", author: "Bo", createdAt: "", body: "Yes" }] };
  comments.setThreads([replied, { ...g, resolved: true }, x, n]);
  assertSame(holders(document), [markA, markG, badgeN, entryX], "after a reply and a resolve");
  assert.equal(markG!.getAttribute("data-okf-comment-resolved"), "true");
  comments.setThreads([x, n]);
  assertSame(holders(document), [badgeN, entryX], "after two threads are deleted");
});

const SEQUENCES: Array<{ name: string; lists: Thread[][] }> = [
  { name: "two threads in one block, the first deleted", lists: [pick("a", "b"), pick("b"), pick("a", "b")] },
  { name: "overlapping quotes", lists: [pick("c", "d", "e"), pick("d", "e"), pick("e"), pick("e", "c", "d", "f")] },
  { name: "nested blocks", lists: [pick("g", "h", "i", "j", "k"), pick("h", "i", "k"), pick("k", "j", "h", "g")] },
  {
    name: "a badge becomes a highlight and a highlight a badge",
    lists: [[{ ...pick("a")[0]!, anchor: { line: 1, quote: "absent" } }], pick("a"), [{ ...pick("a")[0]!, orphaned: true }]],
  },
  { name: "several badges below one block", lists: [pick("q", "r"), pick("q", "r", "s", "t"), pick("r", "t"), pick("t", "r")] },
  { name: "badges below a nested block and inside the block around it", lists: [pick("z"), pick("z", "A"), pick("A", "z", "y"), pick("A"), pick("z")] },
  { name: "the last badge of a block removed", lists: [pick("n", "o"), pick("o"), []] },
  { name: "several badges inside one block change order", lists: [pick("o", "p"), pick("p", "o"), pick("D", "p", "o"), pick("o", "D")] },
  { name: "orphan box order and removal", lists: [pick("x", "w", "v"), pick("w", "v"), pick("v", "x", "w"), pick("a"), pick("x")] },
  { name: "an orphan placed after a delete", lists: [[...pick("u"), thread("copy", 20, "moved somewhere unique")], pick("u"), pick("C", "u")] },
  { name: "an orphan resolved", lists: [pick("x"), [{ ...pick("x")[0]!, resolved: true }], pick("x")] },
  { name: "one id twice", lists: [[...pick("a"), ...pick("a"), ...pick("n", "n", "x", "x")], pick("a", "n", "x"), [...pick("x", "x")]] },
  { name: "text before and after a highlight", lists: [pick("f"), pick("a", "f"), pick("f", "B"), pick("B", "c", "a"), []] },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S2
for (const { name, lists } of SEQUENCES) {
  test(`updated in place, the page is the page of a fresh render: ${name}`, () => {
    for (const hidden of [false, true]) {
      const { document, comments } = page();
      hide(document, hidden);
      lists.forEach((list, step) => {
        comments.setThreads(list);
        assert.deepEqual(dump(document), fromNothing(list, hidden), `list ${step + 1}, comments ${hidden ? "hidden" : "shown"}`);
      });
      comments.apply();
      assert.deepEqual(dump(document), fromNothing(lists.at(-1)!, hidden), "placed again after a content change");
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S2
test("updated in place, the page is the page of a fresh render: seeded random lists", () => {
  let seed = 517;
  const random = (below: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  for (let run = 0; run < 250; run += 1) {
    const { document, comments } = page();
    let list: Thread[] = [];
    let hidden = false;
    for (let step = 0; step < 14; step += 1) {
      const at = random(list.length || 1);
      const change = list.length < 4 ? 0 : random(8);
      const candidate = POOL[random(POOL.length)]!;
      if (change <= 1) {
        // Created: at the end, as the host appends it, or anywhere, as a file edited by hand.
        if (!list.some((one) => one.id === candidate.id)) list.splice(change === 0 ? list.length : at, 0, candidate);
      } else if (change === 2) list.splice(at, 1);
      else if (change === 3) list = list.map((one, index) => index === at ? { ...one, resolved: !one.resolved } : one);
      else if (change === 4) {
        list = list.map((one, index) => index === at
          ? { ...one, comments: [...(one.comments as unknown[]), { id: `${step}`, author: "Bo", body: "Reply" }] } : one);
      } else if (change === 5) {
        // Re-anchored by the host: another line and quote, or another verdict.
        list = list.map((one, index) => index === at ? { ...candidate, id: one.id } : one);
      } else if (change === 6) list = [...list.slice(at), ...list.slice(0, at)];
      else {
        hidden = !hidden;
        hide(document, hidden);
        comments.visibilityChanged();
      }
      comments.setThreads(list);
      assert.deepEqual(dump(document), fromNothing(list, hidden),
        `run ${run}, step ${step}: ${JSON.stringify(list.map((one) => [one.id, one.anchor]))}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S2
test("an update keeps two text nodes side by side apart, as placing from nothing does", () => {
  const { document, comments } = page();
  const block = document.add("p", { "data-line": "30" }, document.content, "split in ");
  const second = block.appendChild(document.createTextNode("two text nodes"));
  const inSecond = thread("second", 30, "nodes");
  comments.setThreads([inSecond]);
  comments.setThreads([inSecond, thread("across", 30, "in two"), thread("first", 30, "split")]);
  assert.deepEqual(holders(document).map((element) => [element.tagName, element.textContent]),
    [["mark", "split"], ["mark", "nodes"], ["button", ""]], "a quote is found inside one text node only");
  comments.setThreads([]);
  assert.deepEqual(block.childNodes.map((node) => (node as FakeText).nodeValue), ["split in ", "two text nodes"]);
  assert.ok(block.childNodes[1] === second);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S2
test("an update repairs what changed in the page since the last one", () => {
  const list = pick("a", "g", "n", "q", "y", "z", "x");
  const { document, comments } = page();
  const fresh = page();
  comments.setThreads(list);
  // A block editor opens on one block, and the content of another is written again.
  const change = (target: PageDocument): void => {
    const blocks = target.querySelectorAll("[data-line]");
    blocks.find((block) => block.getAttribute("data-line") === "4")!.setAttribute("data-sphinx-preview-editing", "true");
    blocks.find((block) => block.getAttribute("data-line") === "1")!.textContent = "alpha rewritten";
  };
  change(document);
  change(fresh.document);
  document.querySelector("[data-okf-comment-badge]")!.remove();
  document.querySelector("[data-okf-orphans]")!.remove();
  comments.setThreads(list);
  fresh.comments.setThreads(list);
  assert.deepEqual(dump(document), dump(fresh.document));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S3
test("an open popover keeps its draft and its Delete question when the threads are posted again", () => {
  for (const id of ["a", "n", "x"]) {
    const { document, comments } = page();
    comments.setThreads(pick("a", "n", "x"));
    assert.equal(comments.openThread(id), true);
    (document.querySelector("[data-okf-comment-reply-input]") as unknown as { value: string }).value = "half a reply";
    document.querySelector("[data-okf-comment-delete]")!.fire("click");
    assert.ok(document.querySelector("[data-okf-comment-confirm]"), "the question is asked");
    comments.setThreads([...pick("a", "n", "x"), ...pick("g")]);
    const popovers = document.querySelectorAll("[data-okf-comment-popover]");
    assert.equal(popovers.length, 1);
    assert.equal(popovers[0]!.getAttribute("data-okf-comment-popover"), id);
    assert.equal((document.querySelector("[data-okf-comment-reply-input]") as unknown as { value: string }).value, "half a reply");
    assert.ok(document.querySelector("[data-okf-comment-confirm]"), "the question stays");
    comments.setThreads(pick("g"));
    // The thread is gone: its typed reply stays, its messages and the Delete question do not (REVIEW-085).
    assert.equal((document.querySelector("[data-okf-comment-reply-input]") as unknown as { value: string }).value, "half a reply");
    assert.equal(document.querySelector("[data-okf-comment-error]")!.textContent, "This thread was removed. Your reply was not sent.");
    assert.equal(document.querySelector("[data-okf-comment-confirm]"), null);
  }
});

/** The page with the real handler of the host's threads; counts the measures one list causes. */
function measuredPage() {
  const opened = page();
  let receive: ((message: { threads: unknown }) => void) | undefined;
  let measures = 0;
  registerHostHandlers({
    hostMessages: { on: (type: string, handler: typeof receive) => { if (type === "previewComments") receive = handler; } },
    parts: { commentThreads: opened.comments },
    scroll: { measure: () => { measures += 1; } },
  } as never);
  const measured = (threads: Thread[]): number => {
    measures = 0;
    receive!({ threads });
    return measures;
  };
  return { ...opened, measured };
}

const replied = (one: Thread): Thread => ({
  ...one, comments: [...(one.comments as unknown[]), { id: "r", author: "Bo", createdAt: "", body: "Reply" }],
});

// Line 1 holds an element beside its text, lines 10 and 11 hold text only.
const inLine1 = thread("o", 1, "not in the paragraph");
const alsoInLine1 = thread("D", 1, "nowhere in the first block");
const inText = thread("n", 10, "not in the list");
const alsoInText = thread("n2", 10, "not in the item either");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S4
for (const hidden of [false, true]) {
  const shown = hidden ? "hidden" : "shown";
  test(`the host's threads measure the page again when a highlight changes, comments ${shown}`, () => {
    const { document, measured } = measuredPage();
    hide(document, hidden);
    assert.equal(measured(pick("a")), 1, "a highlight added");
    assert.equal(measured(pick("a", "g")), 1, "one highlight more");
    assert.equal(measured([...pick("a"), { ...pick("g")[0]!, anchor: { line: 6, quote: "second nested" } }]), 1,
      "a highlight moved to other words");
    assert.equal(measured(pick("a")), 1, "a highlight removed");
  });

  test(`the host's threads measure the page again when a badge can move a block, comments ${shown}`, () => {
    const { document, measured } = measuredPage();
    hide(document, hidden);
    assert.equal(measured([inLine1]), 1, "the first badge inside a block that holds an element");
    assert.equal(measured([]), 1, "the last badge inside that block removed");
    measured(pick("a"));
    assert.equal(measured([...pick("a"), inLine1]), 1);
    assert.equal(measured(pick("a")), 1, "the last badge inside that block removed");
    assert.equal(measured([...pick("a"), inLine1]), 1);
    assert.equal(measured([...pick("a"), inText]), 1, "a badge goes from a block with an element to a text block");
    assert.equal(measured(pick("a", "q")), 1, "a badge below a block added");
    assert.equal(measured(pick("a", "q", "r")), 1, "a second badge below the block");
    assert.equal(measured(pick("a", "r", "q")), 1, "the two badges change places");
    assert.equal(measured([...pick("a"), { ...pick("r")[0]!, anchor: { line: 16, quote: "other" } }, ...pick("q")]), 1,
      "a badge below a block moved to another block");
    assert.equal(measured(pick("a", "q")), 1, "a badge below a block removed");
    assert.equal(measured(pick("a")), 1, "the last badge below the block removed");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S5
for (const hidden of [false, true]) {
  test(`the host's threads do not measure the page when no block can have moved, comments ${hidden ? "hidden" : "shown"}`, () => {
    const { document, measured } = measuredPage();
    hide(document, hidden);
    const [a, o, q] = [...pick("a"), inLine1, ...pick("q")] as [Thread, Thread, Thread];
    measured([a, o, q]);
    assert.equal(measured([a, o, q]), 0, "the same list again");
    assert.equal(measured([replied(a), replied(o), replied(q)]), 0, "replies");
    assert.equal(measured([{ ...a, resolved: true }, { ...o, resolved: true }, { ...q, resolved: true }]), 0, "resolved");
    assert.equal(measured([a, o, q]), 0, "reopened");
    assert.equal(measured([a, o, alsoInLine1, q]), 0, "a second badge inside a block");
    assert.equal(measured([a, alsoInLine1, o, q]), 0, "the badges inside the block change places");
    assert.equal(measured([a, o, q]), 0, "one of the two badges removed");
    assert.equal(measured([a, o, q, inText]), 0, "a badge inside a block that holds text only");
    assert.equal(measured([a, o, q, inText, alsoInText]), 0);
    assert.equal(measured([a, o, q]), 0, "the badges of the text block removed");
    assert.equal(measured([a, o, q, ...pick("x", "w")]), 0, "orphan entries added");
    assert.equal(measured([a, o, q, ...pick("w", "x")]), 0, "orphan entries change places");
    assert.equal(measured([a, o, q]), 0, "the orphan box removed");
  });
}

/** The top-level blocks of the content, in order. */
const tops = (document: PageDocument): FakeElement[] =>
  document.content.childNodes.filter((node): node is FakeElement => node instanceof FakeElement);

/**
 * A patch of a delta, as the page makes it: the block at `line` is replaced by a block made again with
 * `text`, and what the patch did is told as the page tells it. `lineDelta` is the lines the blocks below moved.
 */
function patchBlock(document: PageDocument, line: number, text: string, lineDelta = 0): ContentDelta {
  const old = tops(document).find((block) => block.getAttribute("data-line") === String(line))!;
  const fresh = document.createElement("p");
  fresh.setAttribute("data-line", String(line));
  fresh.appendChild(new FakeText(text));
  document.content.replaceChild(fresh, old);
  const all = tops(document);
  const at = all.indexOf(fresh);
  return {
    whole: false, added: [fresh as never], removed: [old as never], moved: [], suffix: [], range: [fresh as never],
    neighbours: all.slice(Math.max(at - 1, 0), at + 2) as never[], ...(all[at - 1] ? { before: all[at - 1] as never } : {}),
    ...(all[at + 1] ? { after: all[at + 1] as never } : {}), lineDelta,
  };
}

// Lines 1, 4, 6, 10, 14, 16 and 22: a block each, but 4 and 6 sit inside the block of line 3.
const PLACED = pick("a", "g", "j", "l", "q", "t", "y");

/** The threads the page plans again, in both passes: `apply(change)` of the patch, then `setThreads` of the host. */
function planned(list: Thread[], change: (document: PageDocument) => ContentDelta, again = list): { first: string[]; second: string[] } {
  const { document, comments, visits } = page();
  comments.setThreads(list);
  visits.length = 0;
  comments.apply(change(document));
  const first = visits.splice(0);
  comments.setThreads(again);
  return { first, second: visits.splice(0) };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a patch far from every thread plans no thread again, in both passes", () => {
  const result = planned(PLACED, (document) => patchBlock(document, 20, "another sentence"));
  assert.deepEqual(result, { first: [], second: [] });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a patch in the block of a thread plans that thread and those that share the block, only", () => {
  const list = pick("a", "b", "g", "l");
  assert.deepEqual(planned(list, (document) => patchBlock(document, 1, "alpha and nothing else")),
    { first: ["a", "b"], second: [] });
  assert.deepEqual(planned(list, (document) => patchBlock(document, 10, "a list rewritten")),
    { first: ["l"], second: [] });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a patch that writes the quote of a thread plans that thread", () => {
  const list = pick("a", "g", "l");
  const result = planned(list, (document) => patchBlock(document, 20, "words, and more words"));
  assert.deepEqual(result, { first: ["g"], second: [] }, "the thread whose quote the new text holds");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a patch that moves the lines plans the threads from the first changed line, only", () => {
  const result = planned(PLACED, (document) => patchBlock(document, 20, "a sentence and a new line below", 1));
  assert.deepEqual(result, { first: ["y"], second: [] }, "q and t sit above line 20, y at line 22 below it");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread posted new, changed or deleted plans itself and the threads that touch it", () => {
  const { document, comments, visits } = page();
  const list = pick("a", "b", "g", "l", "q");
  comments.setThreads(list);
  visits.length = 0;
  comments.setThreads([...list, thread("new", 14, "alpha code")]);
  assert.deepEqual(visits.splice(0), ["q", "new"], "the thread of the same block is placed with it");
  const answered = list.map((one) => one.id === "g" ? replied(one) : one);
  comments.setThreads(answered.concat(thread("new", 14, "alpha code")));
  assert.deepEqual(visits.splice(0), ["g"], "a reply plans the thread that got it");
  comments.setThreads(answered);
  assert.deepEqual(visits.splice(0), ["q"], "a deleted thread plans those of its block");
  assert.equal(document.querySelectorAll("[data-okf-comment-thread]").length > 0, true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread that looked at the whole content is planned again by every patch, with the threads it may share a text with", () => {
  const list = pick("a", "u");
  const result = planned(list, (document) => patchBlock(document, 20, "another sentence"));
  assert.deepEqual(result.first, ["a", "u"], "a thread with no block of its own looks at every block: a known limit");
  assert.deepEqual(planned(pick("u"), (document) => patchBlock(document, 20, "another sentence")).first, ["u"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("the same patch, with the threads posted before it, gives the page a fresh render gives", () => {
  const list = pick("a", "b", "g", "l", "q", "t", "u", "y");
  const { document, comments } = page();
  comments.setThreads(list);
  const delta = patchBlock(document, 20, "words, and more words");
  comments.apply(delta);
  comments.setThreads(list);
  const fresh = page();
  patchBlock(fresh.document, 20, "words, and more words");
  fresh.comments.setThreads(list);
  assert.deepEqual(dump(document), dump(fresh.document));
});

/**
 * The threads planned by the second pass, when the host posts `after` once `before` is placed; then those
 * a patch far from every thread plans (the first pass of the next edit): the list posted is then settled.
 */
function posted(before: Thread[], after: Thread[]): { second: string[]; later: string[] } {
  const { document, comments, visits } = page();
  comments.setThreads(before);
  visits.length = 0;
  comments.setThreads(after);
  const second = visits.splice(0);
  comments.apply(patchBlock(document, 20, "another sentence"));
  return { second, later: visits.splice(0) };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread whose posted anchor differs is planned again, with the threads that share its block, only", () => {
  const list = pick("a", "b", "g", "l");
  const moved = list.map((one) => one.id === "a" ? { ...one, anchor: { ...(one.anchor as object), quote: "beta gamma" } } : one);
  assert.deepEqual(posted(list, moved), { second: ["a", "b"], later: [] });
  const elsewhere = list.map((one) => one.id === "g" ? { ...one, anchor: { line: 10, endLine: 10, quote: "item two", prefix: "", suffix: "" } } : one);
  assert.deepEqual(posted(list, elsewhere), { second: ["g", "l"], later: [] }, "the thread and the one of the block it reaches");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread whose posted target differs is planned again, and the same target is not", () => {
  const list = pick("a", "q", "l");
  const target = { kind: "code", block: 1, from: 0, to: 5 };
  const aimed = list.map((one) => one.id === "q" ? { ...one, target } : one);
  assert.deepEqual(posted(list, aimed), { second: ["q"], later: [] });
  const other = aimed.map((one) => one.id === "q" ? { ...one, target: { ...target, to: 6 } } : one);
  const { comments, visits } = page();
  comments.setThreads(aimed);
  visits.length = 0;
  comments.setThreads(aimed.map((one) => ({ ...one })));
  assert.deepEqual(visits.splice(0), [], "equal data in other objects");
  comments.setThreads(other);
  assert.deepEqual(visits.splice(0), ["q"], "the range of the target changed");
  comments.setThreads(other.map((one) => one.id === "q" ? { ...one, targetNotFound: true } : one));
  assert.deepEqual(visits.splice(0), ["q"], "the passage is no longer in its code block");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread whose orphaned state differs is planned again, with the threads that share its block", () => {
  const list = pick("a", "b", "g");
  const orphaned = list.map((one) => one.id === "a" ? { ...one, orphaned: true } : one);
  assert.deepEqual(posted(list, orphaned), { second: ["a", "b"], later: [] });
  assert.deepEqual(posted(orphaned, list), { second: ["a", "b"], later: [] }, "and back");
});

/** The page with a thread of the document: its markers sit in the blocks of lines 1 and 20. */
function documentPage(): ReturnType<typeof page> {
  const opened = page();
  const tops = opened.document.content.childNodes.filter((node): node is FakeElement => node instanceof FakeElement);
  const first = tops.find((block) => block.getAttribute("data-line") === "1")!;
  const last = tops.find((block) => block.getAttribute("data-line") === "20")!;
  first.appendChild(opened.document.createElement("span")).setAttribute("data-okf-comment-start", "doc");
  last.appendChild(opened.document.createElement("span")).setAttribute("data-okf-comment-end", "doc");
  return opened;
}
const written = thread("doc", 1, "", { source: "document", anchor: { line: 1, endLine: 20, quote: "", prefix: "", suffix: "" } });

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread of the document is planned again when a block between its markers changes, and only then", () => {
  const patch = (list: Thread[], line: number): { first: string[]; second: string[] } => {
    const { document, comments, visits } = documentPage();
    comments.setThreads(list);
    visits.length = 0;
    comments.apply(patchBlock(document, line, "another sentence"));
    const first = visits.splice(0);
    comments.setThreads(list);
    return { first, second: visits.splice(0) };
  };
  assert.deepEqual(patch([written], 10), { first: ["doc"], second: [] }, "a block between the markers");
  assert.deepEqual(patch([written], 14), { first: ["doc"], second: [] }, "another block between the markers");
  assert.deepEqual(patch([written], 22), { first: [], second: [] }, "a block below the end marker");
  const list = [...pick("q", "y"), written];
  assert.deepEqual(patch(list, 10), { first: ["q", "doc"], second: [] }, "a thread inside the markers shares their text");
  assert.deepEqual(patch(list, 22), { first: ["y"], second: [] }, "a block below the end marker: its own thread only");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread of the document posted again with another reply is planned again in the second pass", () => {
  const { comments, visits } = documentPage();
  comments.setThreads([...pick("g"), written]);
  visits.length = 0;
  comments.setThreads([...pick("g"), replied(written)]);
  assert.deepEqual(visits.splice(0), ["g", "doc"], "and the thread whose text lies between its markers");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a thread added, removed or planned again plans the threads that share its text, in the second pass", () => {
  const list = pick("a", "b", "g");
  assert.deepEqual(posted(list, [...list, ...pick("e")]), { second: ["a", "b", "e"], later: [] }, "added: the two threads of the block");
  assert.deepEqual(posted([...list, ...pick("e")], list), { second: ["a", "b"], later: [] }, "removed: those it shared with");
  assert.deepEqual(posted(list, list.map((one) => one.id === "a" ? replied(one) : one)), { second: ["a", "b"], later: [] },
    "planned again by a reply: the sharer follows");
  assert.deepEqual(posted(list, [list[1]!, list[0]!, list[2]!]), { second: ["b", "a"], later: [] },
    "two threads of a block change places: the first takes the text first");
  assert.deepEqual(posted(list, pick("g")), { second: [], later: [] }, "both removed: no thread is left to share with");
});

/** The whole-document queries one update makes when the data of `changed` of the shown threads changed. */
function queriesWhenChanging(changed: number): number {
  const { document, comments } = page();
  const shown = pick("a", "c", "g", "j", "l", "n", "q", "x");
  comments.setThreads(shown);
  const next = shown.map((shownThread, at) => at < changed
    ? { ...shownThread, comments: [{ id: `${shownThread.id}-2`, author: "Bo", createdAt: "2026-11-27T11:00:00Z", body: "changed" }] }
    : shownThread);
  let queries = 0;
  const query = document.querySelectorAll.bind(document);
  document.querySelectorAll = (selector) => {
    // The fake document finds an id by a query on "[id]"; a real one does not search the tree for it.
    if (selector !== "[id]") queries += 1;
    return query(selector);
  };
  comments.setThreads(next);
  document.querySelectorAll = query;
  return queries;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S1
test("an update reads the blocks of the page once per plan, whatever the number of threads it plans again", () => {
  const two = queriesWhenChanging(2);
  const four = queriesWhenChanging(4);
  assert.ok(two > 0, "the plan reads the page");
  assert.equal(four, two, "twice the threads planned again, the same whole-document queries");
});
