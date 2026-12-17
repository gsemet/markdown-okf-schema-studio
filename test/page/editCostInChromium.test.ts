/**
 * What an edit costs the page, in Chromium on the real preview (CR 633): the same edit made in a
 * document of 250 blocks and in one of 1,000 blocks, with edit mode on and 100 comment threads, touches
 * the same number of elements. The count covers the patch, the thread list the host posts after it and
 * `previewIncomingChanges` with the same ranges as before. Four counters: the elements added, removed or
 * changed, the elements whose geometry is read, the elements the queries return, and the nodes the page
 * walks under the content (the walk of the planning of the threads is part of it; the threads planned
 * again are counted in `test/page/modules/commentThreadsUpdate.test.ts`).
 *
 * Two limits are known and not counted: an edit in a block that has an incoming-change mark may cost a query
 * of the whole document (the host posts other ranges), and an added line costs a read of what lies below it.
 *
 * A one-word edit, in a block that holds a thread and has no incoming-change mark, keeps the height of the
 * page: each counter is equal within 10 %. An added line moves every block below it: the elements added,
 * removed or changed (without the line and block attributes of the kept blocks, their bars and their
 * handles) are equal within 10 %, and the other counters are reported. The document holds blank-line blocks
 * below the edit: they keep their element and take their new line number.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { SOURCE_POSITION_ATTRIBUTES } from "../../src/page/modules/contentMorph";
import { planContentPatchDelta } from "../../src/core/preview/contentPatchDelta";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, drawn, launch, openPage, recordOfPage, TIMEOUT_MS } from "./chromiumPage";
import { identityOf, send } from "./threadChangeHelpers";

/**
 * The attributes an added line rewrites on the kept blocks below it, on their bars and on their handles: the
 * source positions of the blocks (`SOURCE_POSITION_ATTRIBUTES`), the line of a bar, of a list item handle and
 * of a table handle. Any other attribute counts.
 */
const LINE_ATTRIBUTES: readonly string[] = [
  ...SOURCE_POSITION_ATTRIBUTES, "data-sphinx-insert-after-line", "data-okf-list-item-line", "data-okf-row-table", "data-okf-col-table",
];

/** Threads of the document: one in every second paragraph of the first two hundred. */
const THREADS = 100;
/** The paragraph the edits change: it holds a thread (an even rank) and no incoming-change mark. */
const EDITED = 50;
/** The paragraph whose lines the incoming changes mark: far from the edit. */
const MARKED = 11;
/** The margin of the measured zone the page ships with, in viewports. */
const SHIPPED_ZONE = 1;
/** Paragraphs between two headings. */
const PER_SECTION = 10;

const around = (id: string, text: string): string => `${markerText(id, "start")}${text}${markerText(id, "end")}`;
const threadBlock = (id: string): string =>
  serializeThreadBlock(id, false, [{ id: `${id}_c`, author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: `the ${id} thread` }], "\n");

/** A paragraph: with a thread around a passage when its rank is even and below two hundred. */
function paragraph(rank: number, word: string, extra = ""): string {
  const threaded = rank % 2 === 0 && rank < THREADS * 2;
  const passage = threaded ? around(`t_${rank}`, `a passage ${rank}`) : `a passage ${rank}`;
  const text = `Paragraph ${rank} holds ${passage} and a ${word} word.${extra}`;
  return threaded ? `${text}\n\n${threadBlock(`t_${rank}`)}` : text;
}

/**
 * The fourth paragraph of each section is followed by a second blank line, which edit mode shows as a
 * blank-line block, but near the edited paragraph: the chunk an edit changes holds the blocks around it,
 * and a blank line among the changed blocks is the known limit of the blank lines (the page places them
 * again with a read of the content).
 */
const BLANK_EVERY = PER_SECTION;
const hasBlankRun = (rank: number): boolean =>
  rank % PER_SECTION === 3 && Math.abs(Math.floor(rank / PER_SECTION) - Math.floor(EDITED / PER_SECTION)) > 1;

/** A document of `count` blocks (paragraphs and headings), cut into chunks. `edit` changes the paragraph EDITED. */
function documentOf(count: number, edit: "none" | "word" | "line"): string {
  const parts: string[] = [];
  for (let rank = 0; rank < count; rank += 1) {
    if (rank % PER_SECTION === 0) parts.push(`## Section ${rank / PER_SECTION}`);
    const word = rank === EDITED && edit === "word" ? "changed" : "plain";
    const blank = hasBlankRun(rank) ? "\n" : "";
    parts.push(paragraph(rank, word, rank === EDITED && edit === "line" ? "\n\nAn added line, in a block of its own." : "") + blank);
  }
  return `${parts.join("\n\n")}\n`;
}

/** The lines of the paragraph MARKED, one range: the block of the incoming change. */
function markedRange(text: string): { start: number; end: number } {
  const line = text.split("\n").findIndex((candidate) => candidate.startsWith(`Paragraph ${MARKED} `)) + 1;
  return { start: line, end: line };
}

interface Counts {
  /** Elements added, removed or changed (a line or block attribute of a kept element does not count when `lines` is false). */
  readonly changed: number;
  readonly geometry: number;
  readonly queried: number;
  readonly walked: number;
  /** The most frequent kinds of change, for the report. */
  readonly kinds?: string;
  /** The most frequent readers, for the report. */
  readonly sources?: string;
}

const NAMES = ["changed", "geometry", "queried", "walked"] as const;

/** Runs before the page loads: counts what the page does to its content, from `start()` to `stop()`. */
function installCounters(lineAttributes: readonly string[]): void {
  const changed = new Set<Element>();
  const geometry = new Set<Element>();
  const queried = new Set<Element>();
  const walked = new Set<Node>();
  const state = { on: false, lines: true, queries: 0, visits: 0 };
  const kinds = new Map<string, number>();
  const kind = (key: string): void => { kinds.set(key, (kinds.get(key) ?? 0) + 1); };
  const sources = new Map<string, Set<Node>>();
  /** The page functions that made a read, for the report: the frames above this file's own. */
  const where = (label: string, node: Node): void => {
    const frames = (new Error().stack ?? "").split("\n").slice(3, 7).map((line) => /at (?:async )?([\w.$<>]+)/u.exec(line)?.[1] ?? "?");
    const key = `${label}:${frames.join("<")}`;
    const set = sources.get(key) ?? new Set<Node>();
    set.add(node);
    sources.set(key, set);
  };
  const inContent = (node: Node): boolean => {
    const content = document.getElementById("sphinx-myst-preview-content");
    return content !== null && content.contains(node);
  };
  const LINE = { test: (name: string): boolean => lineAttributes.includes(name) };
  const observer = new MutationObserver((records) => {
    if (!state.on) return;
    const note = (node: Node): void => {
      if (node.nodeType !== 1) return;
      changed.add(node as Element);
      for (const inner of (node as Element).querySelectorAll("*")) changed.add(inner);
    };
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of record.addedNodes) { note(node); kind(`+${node.nodeName}`); }
        for (const node of record.removedNodes) { note(node); kind(`-${node.nodeName}`); }
      } else if (record.type === "attributes") {
        if (!state.lines && LINE.test(record.attributeName ?? "")) continue;
        if (record.target.nodeType === 1) changed.add(record.target as Element);
        kind(`@${record.attributeName}`);
      } else if (record.target.parentElement) changed.add(record.target.parentElement);
    }
  });
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const read = (element: Element | null): void => { if (state.on && element) { geometry.add(element); where("g", element); } };
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect { read(this); return rect.call(this); };
  const rects = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function (this: Element): DOMRectList { read(this); return rects.call(this); };
  const rangeRect = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = function (this: Range): DOMRect {
    read(this.startContainer.nodeType === 1 ? this.startContainer as Element : this.startContainer.parentElement);
    return rangeRect.call(this);
  };
  const rangeRects = Range.prototype.getClientRects;
  Range.prototype.getClientRects = function (this: Range): DOMRectList {
    read(this.startContainer.nodeType === 1 ? this.startContainer as Element : this.startContainer.parentElement);
    return rangeRects.call(this);
  };
  for (const name of ["scrollWidth", "scrollHeight", "clientWidth", "clientHeight", "offsetWidth", "offsetHeight", "offsetLeft", "offsetTop"] as const) {
    for (const prototype of [Element.prototype, HTMLElement.prototype]) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
      if (!descriptor?.get) continue;
      const get = descriptor.get;
      Object.defineProperty(prototype, name, { ...descriptor, get(this: Element) { read(this); return get.call(this); } });
    }
  }
  const countQuery = <T extends { prototype: object }>(owner: T, name: string, size: (result: unknown) => Element[]): void => {
    const original = (owner.prototype as Record<string, (...args: unknown[]) => unknown>)[name]!;
    (owner.prototype as Record<string, unknown>)[name] = function (this: object, ...args: unknown[]): unknown {
      const result = original.apply(this, args);
      if (state.on) for (const element of size(result)) { queried.add(element); where(`q ${name} ${String(args[0]).slice(0, 40)}`, element); }
      return result;
    };
  };
  const list = (result: unknown): Element[] => Array.from(result as ArrayLike<Element>);
  const one = (result: unknown): Element[] => result ? [result as Element] : [];
  for (const owner of [Document, Element, DocumentFragment]) {
    countQuery(owner, "querySelectorAll", list);
    countQuery(owner, "querySelector", one);
  }
  countQuery(Document, "getElementsByTagName", list);
  countQuery(Element, "getElementsByTagName", list);
  countQuery(Document, "getElementsByClassName", list);
  countQuery(Element, "getElementsByClassName", list);
  countQuery(Document, "getElementById", one);
  // The walks: the nodes of the content a page script reaches by a traversal getter or a tree walker.
  const visit = (node: Node): void => { if (state.on && inContent(node)) { walked.add(node); where("w", node); } };
  for (const [prototype, name] of [
    [Node.prototype, "childNodes"], [Node.prototype, "firstChild"], [Node.prototype, "nextSibling"], [Node.prototype, "lastChild"],
    [Node.prototype, "previousSibling"], [Element.prototype, "children"], [Element.prototype, "firstElementChild"],
    [Element.prototype, "nextElementSibling"], [Element.prototype, "previousElementSibling"], [Element.prototype, "lastElementChild"],
  ] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    if (!descriptor?.get) continue;
    const get = descriptor.get;
    Object.defineProperty(prototype, name, { ...descriptor, get(this: Node) { visit(this); return get.call(this); } });
  }
  const nextNode = TreeWalker.prototype.nextNode;
  TreeWalker.prototype.nextNode = function (this: TreeWalker): Node | null { const node = nextNode.call(this); if (node) visit(node); return node; };
  Object.assign(window, {
    __counting: {
      start: (lines: boolean): void => {
        observer.takeRecords();
        for (const set of [changed, geometry, queried, walked]) set.clear();
        kinds.clear();
        sources.clear();
        state.lines = lines; state.on = true;
      },
      stop: (): Record<string, number> => {
        for (const record of observer.takeRecords()) {
          if (record.type === "childList") {
            for (const node of [...record.addedNodes, ...record.removedNodes]) if (node.nodeType === 1) { changed.add(node as Element); for (const inner of (node as Element).querySelectorAll("*")) changed.add(inner); }
          } else if (record.type === "attributes") {
            if (!(state.lines === false && LINE.test(record.attributeName ?? "")) && record.target.nodeType === 1) changed.add(record.target as Element);
          }
        }
        state.on = false;
        return {
          sources: JSON.stringify([...sources].map(([key, set]) => [key, set.size] as const).sort((one, two) => two[1] - one[1]).slice(0, 14)) as unknown as number,
          kinds: JSON.stringify([...kinds].sort((one, two) => two[1] - one[1]).slice(0, 12)) as unknown as number,
          changed: changed.size, geometry: geometry.size, queried: queried.size, walked: walked.size,
        };
      },
    },
  });
}

interface Edited {
  readonly before: string;
  readonly delta: NonNullable<ReturnType<typeof planContentPatchDelta>>;
  readonly pagePath: string;
}

/** The pages of a document before and after an edit, and the delta between them. */
async function pagesOf(count: number, edit: "word" | "line"): Promise<Edited> {
  const before = documentOf(count, "none");
  const pagePath = await buildPage(before, undefined, undefined, {}, SHIPPED_ZONE);
  const nextPath = await buildPage(documentOf(count, edit), undefined, pagePath, {}, SHIPPED_ZONE);
  const delta = planContentPatchDelta(recordOfPage(pagePath), recordOfPage(nextPath));
  assert.ok(delta, `the edit of the ${count} blocks gives a delta`);
  return { before, delta, pagePath };
}

const textOfThreads = (count: number, edit: "none" | "word" | "line"): Promise<unknown[]> => postedDocumentThreads(documentOf(count, edit));

/** Counts the cost of the edit on a page of `count` blocks. */
async function costOf(t: TestContext, count: number, edit: "word" | "line", lines: boolean): Promise<Counts | undefined> {
  const browser = await launch(t);
  if (!browser) return undefined;
  try {
    const { before, delta, pagePath } = await pagesOf(count, edit);
    const page = await openPage(browser, pagePath, async (tab) => { await tab.addInitScript(installCounters, LINE_ATTRIBUTES); });
    const identity = await identityOf(page);
    const ranges = [markedRange(before)];
    const incoming = (): Promise<void> => send(page, { type: "previewIncomingChanges", ...identity, enabled: true, ranges });
    await send(page, { type: "previewComments", ...identity, threads: await textOfThreads(count, "none") });
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await incoming();
    for (let frame = 0; frame < 6; frame += 1) await drawn(page);
    assert.ok(await page.evaluate(() => document.querySelectorAll("#sphinx-myst-preview-content mark[data-okf-comment-thread]").length) >= THREADS,
      "the page shows the 100 threads");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    // The blank-line blocks, marked by a property (not an attribute: nothing here is counted as a change).
    const blanks = await page.evaluate(() => {
      const found = Array.from(document.querySelectorAll(".sphinx-preview-blank-lines"));
      found.forEach((block) => { (block as unknown as { __kept: boolean }).__kept = true; });
      return found.length;
    });
    assert.ok(blanks >= Math.floor(count / BLANK_EVERY) / 2, `the page shows the blank-line blocks (${blanks})`);
    await page.evaluate((withLines) => (window as unknown as { __counting: { start(lines: boolean): void } }).__counting.start(withLines), lines);
    await send(page, {
      type: "previewContentPatch", ...identity, next: { revision: identity.revision + 1, requestId: identity.requestId + 1 },
      status: "success", label: "ok", diagnostics: [], contentHtml: "", delta,
    });
    await drawn(page);
    const next = { ...identity, revision: identity.revision + 1, requestId: identity.requestId + 1 };
    await send(page, { type: "previewComments", ...next, threads: await textOfThreads(count, edit) });
    await send(page, { type: "previewIncomingChanges", ...next, enabled: true, ranges });
    for (let frame = 0; frame < 6; frame += 1) await drawn(page);
    const counts = await page.evaluate(() => (window as unknown as { __counting: { stop(): Record<string, number> } }).__counting.stop());
    const shown = await page.evaluate(() => document.getElementById("sphinx-myst-preview-content")!.textContent ?? "");
    assert.ok(shown.includes(edit === "word" ? `Paragraph ${EDITED} holds a passage ${EDITED} and a changed word.` : "An added line, in a block of its own."),
      "the page shows the edit");
    assert.equal(await page.evaluate(() => Array.from(document.querySelectorAll(".sphinx-preview-blank-lines"))
      .filter((block) => (block as unknown as { __kept?: boolean }).__kept === true).length), blanks,
    "every blank-line block keeps its element, whatever the lines above it");
    if (edit === "word") assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height, "the edit keeps the height of the page");
    await page.close();
    return counts as unknown as Counts;
  } finally {
    await browser.close();
  }
}

const within = (small: number, large: number): boolean => Math.abs(large - small) <= 0.1 * Math.max(small, large);

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S17
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("a one-word edit touches the same elements in a document of 250 blocks and in one of 1,000", { timeout: 360_000 }, async (t) => {
  const small = await costOf(t, 250, "word", true);
  const large = await costOf(t, 1_000, "word", true);
  if (!small || !large) return;
  t.diagnostic(`250 blocks ${JSON.stringify(small)}; 1,000 blocks ${JSON.stringify(large)}`);
  for (const name of NAMES) assert.ok(within(small[name], large[name]), `${name}: ${small[name]} for 250 blocks and ${large[name]} for 1,000`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S17
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-044#S6
test("an added line adds, removes and changes the same elements in a document of 250 blocks and in one of 1,000", { timeout: 360_000 }, async (t) => {
  const small = await costOf(t, 250, "line", false);
  const large = await costOf(t, 1_000, "line", false);
  if (!small || !large) return;
  t.diagnostic(`250 blocks ${JSON.stringify(small)}; 1,000 blocks ${JSON.stringify(large)} (only the first counter is limited)`);
  assert.ok(within(small.changed, large.changed), `changed: ${small.changed} for 250 blocks and ${large.changed} for 1,000`);
});
