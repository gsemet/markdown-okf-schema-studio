import type { ContentChange, ContentDelta } from "./contentChange";
import type { PageCommentThread } from "./commentThreadData";
import { eligible, spanOf, EDITING, MARKER_ATTRIBUTES, MARKER_ELEMENTS, SKIP, type Consulted, type PlanSession } from "./commentPlan";

/**
 * What the last plan of the review threads looked at, so that the next plan reads only what a change
 * concerns (CR 633). A thread is planned again when its posted data differs, when it was not placed, or
 * when the change touched something it looked at: its block (or the content between its two markers),
 * a block that holds its quote or held it, the lines it is anchored to. Two threads that look at the
 * same part of the page are planned together, since the one that comes first takes its text before the
 * other (commentPlan.ts). The plan of the threads this selects is the one planning every thread gives.
 *
 * Two limits, both reported by the page test: a thread that is not placed is searched for in every
 * block each time, and a change that moves lines plans again every thread anchored below it.
 *
 * `begin` also keeps the list of the eligible blocks (the `[data-line]` elements a thread can be
 * placed on) up to date from the change, so that no plan queries the whole page after the first one.
 * A document that cannot compare positions (a test document) is planned whole each time.
 */

/** The top-level elements a plan looked at, as an inclusive range in document order. */
interface Span {
  from: Element;
  to: Element;
}

interface Entry {
  /** The posted data the plan used. */
  signature: string;
  spans: Span[];
  /** The plan looked at every block. */
  everywhere: boolean;
  /** The plan used the lines of the thread. */
  lines: boolean;
  /** The thread has a place (or the host said it has none). */
  settled: boolean;
  /** The thread has a quote to look for. */
  quote: string;
  /** The top-level elements its markers sit in, for a thread of the document. */
  window?: Span;
}

/**
 * The ids that moved in the list: those left out of the longest run that kept its order. The order of the
 * threads decides which takes a text first, so a thread that moved is planned again with those it touches.
 */
const moved = (before: string[], now: string[]): Set<string> => {
  const at = new Map(before.map((id, index) => [id, index] as const));
  const kept = now.filter((id) => at.has(id));
  const tails: number[] = [];
  const previous: number[] = [];
  kept.forEach((id, index) => {
    const value = at.get(id)!;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (at.get(kept[tails[middle]!]!)! < value) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? tails[low - 1]! : -1;
    tails[low] = index;
  });
  const stay = new Set<string>();
  for (let index = tails.length > 0 ? tails[tails.length - 1]! : -1; index >= 0; index = previous[index]!) stay.add(kept[index]!);
  return new Set(kept.filter((id) => !stay.has(id)));
};

const FOLLOWING = 4;
const STATIC_SKIP = SKIP.split(", ").filter((token) => !EDITING.split(", ").includes(token)).join(", ");

/** What a thread is planned from: everything that the plan or the painting of its elements reads. */
export const signatureOf = (thread: PageCommentThread): string => {
  const first = thread.comments[0];
  return JSON.stringify([thread.id, thread.source, thread.orphaned, thread.anchor, thread.target,
    thread.targetNotFound, thread.reason, thread.resolved, thread.comments.length,
    first?.author, first?.body.slice(0, 120), thread.textRange && [thread.textRange.from, thread.textRange.to]]);
};

const collapse = (text: string): string => text.replace(/\s+/gu, " ");

export interface PlanMemory {
  /**
   * Gets ready for a plan of `threads` after `change`. `gone`: the threads an element of which left the
   * page without a change (a block written again behind the plan's back). Returns the IDs of the threads
   * to plan, or undefined to plan every thread (no memory, a change of the whole content, a thread
   * dragged, an editor opened or closed).
   */
  begin(threads: readonly PageCommentThread[], change: ContentChange | undefined, all: boolean,
    gone: ReadonlySet<string>): Set<string> | undefined;
  /** What the plan of the threads of `planned` looked at; the memory forgets the other threads when `all`. */
  end(threads: readonly PageCommentThread[], planned: readonly PageCommentThread[], places: readonly { kind: string }[], all: boolean): void;
  session(visit?: (id: string) => void): PlanSession;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-044
export function createPlanMemory(document: Document, connected: (node: Node) => boolean): PlanMemory {
  const entries = new Map<string, Entry>();
  let index: Element[] | undefined;
  let counted = -1;
  let markerTops: Map<string, Span> | undefined;
  let markerIds = new Set<string>();
  const notes = new Map<string, Consulted[]>();
  let openEditors: Element[] = [];
  /** The ids of the list of the last plan, in order. */
  let order: string[] = [];

  const root = (): Element => document.getElementById?.("sphinx-myst-preview-content") ?? document.body;
  const canCompare = (): boolean => {
    const content = root() as Partial<Element>;
    return typeof content.compareDocumentPosition === "function" && typeof (content as { isConnected?: unknown }).isConnected === "boolean";
  };
  const precedes = (first: Node, second: Node): boolean =>
    first === second || (first.compareDocumentPosition(second) & FOLLOWING) !== 0;
  const topOf = (element: Element): Element => {
    const content = root();
    let top = element;
    while (top.parentNode && top.parentNode !== content) top = top.parentNode as Element;
    return top;
  };

  const staticallyEligible = (element: Element): boolean => {
    if (element.closest("[data-okf-properties]") || element.closest("[data-sphinx-preview-included]")) return false;
    const container = element.parentNode as Element | null;
    return !(container && container.nodeType === 1 && container.closest(STATIC_SKIP));
  };
  const blocksIn = (roots: readonly Element[]): Element[] => {
    const found: Element[] = [];
    for (const top of roots) {
      if (top.matches?.("[data-line]")) found.push(top);
      found.push(...Array.from(top.querySelectorAll?.("[data-line]") ?? []));
    }
    return found.filter(staticallyEligible);
  };
  const insert = (list: Element[], block: Element): void => {
    let low = 0;
    let high = list.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (precedes(list[middle]!, block)) low = middle + 1;
      else high = middle;
    }
    if (list[low] !== block) list.splice(low, 0, block);
  };

  // The eligible blocks in document order, without the ones inside an open editor: read once per plan
  // (`begin` and `end` forget it), with the lines each one covers.
  let planBlocks: readonly Element[] | undefined;
  let planSpans: Array<{ element: Element; span: readonly [number, number] }> | undefined;
  const blocks = (): readonly Element[] => {
    if (planBlocks) return planBlocks;
    if (!canCompare()) return Array.from(document.querySelectorAll("[data-line]")).filter(eligible);
    if (!index) {
      index = Array.from(document.querySelectorAll("[data-line]")).filter(staticallyEligible);
      counted = root().childElementCount;
    }
    const editors = Array.from(document.querySelectorAll(EDITING));
    const list = editors.length === 0 ? index : index.filter((block) => !editors.some((editor) => editor.contains(block)));
    planBlocks = list;
    return list;
  };
  /** The blocks that cover lines, with those lines, read once per plan. */
  const located = (): ReadonlyArray<{ element: Element; span: readonly [number, number] }> => {
    if (planSpans) return planSpans;
    const found: Array<{ element: Element; span: readonly [number, number] }> = [];
    for (const element of blocks()) {
      const span = spanOf(element);
      if (span) found.push({ element, span });
    }
    planSpans = found;
    return found;
  };

  const synced = (change: ContentChange | undefined): boolean => {
    if (!canCompare()) {
      index = undefined;
      return false;
    }
    if (change?.whole) index = undefined;
    else if (index && change) {
      index = index.filter((block) => connected(block));
      for (const block of blocksIn(change.added)) insert(index, block);
      counted = root().childElementCount;
    } else if (index && root().childElementCount !== counted) index = undefined;
    return true;
  };

  const markersIn = (roots: readonly Element[]): Set<string> => {
    const ids = new Set<string>();
    for (const top of roots) {
      const elements = [...(top.matches?.(MARKER_ELEMENTS) ? [top] : []), ...Array.from(top.querySelectorAll?.(MARKER_ELEMENTS) ?? [])];
      for (const element of elements) {
        for (const [, attribute] of MARKER_ATTRIBUTES) {
          const id = element.getAttribute(attribute);
          if (id !== null) ids.add(id);
        }
      }
    }
    return ids;
  };

  /** The top-level elements the markers of every thread sit in (first start, first end), read once per plan. */
  const markerSpans = (): Map<string, Span> => {
    if (markerTops) return markerTops;
    const starts = new Map<string, Element>();
    const ends = new Map<string, Element>();
    for (const element of Array.from(document.querySelectorAll(MARKER_ELEMENTS))) {
      if (element.closest("[data-okf-sbs-card]")) continue;
      for (const [end, attribute] of MARKER_ATTRIBUTES) {
        const id = element.getAttribute(attribute);
        if (id !== null && !(end === "start" ? starts : ends).has(id)) (end === "start" ? starts : ends).set(id, topOf(element));
      }
    }
    markerTops = new Map();
    for (const [id, from] of starts) {
      const to = ends.get(id);
      if (to && precedes(from, to)) markerTops.set(id, { from, to });
    }
    return markerTops;
  };

  // Where a thread that is new, or whose data changed, is going to look: the block of its line, the
  // content between its markers. Not known when no block covers its line: it then looks everywhere.
  const expected = (thread: PageCommentThread): { spans: Span[]; everywhere: boolean } => {
    const spans: Span[] = [];
    const marked = thread.source === "document" ? markerSpans().get(thread.id) : undefined;
    if (marked) spans.push(marked);
    if (thread.orphaned === true || (marked && thread.target)) return { spans, everywhere: false };
    let best: Element | undefined;
    let least = Infinity;
    // A thread with its markers is placed between them; it looks at the block of its line only when
    // that fails. The blocks are not read from the page for it: the index, when there is one, serves.
    for (const { element, span } of marked && !index ? [] : located()) {
      if (thread.anchor.line < span[0] || thread.anchor.line > span[1] || span[1] - span[0] > least) continue;
      best = element;
      least = span[1] - span[0];
    }
    if (!best) return { spans, everywhere: marked === undefined };
    const top = topOf(best);
    spans.push({ from: top, to: top });
    return { spans, everywhere: false };
  };

  const overlap = (a: Span, b: Span): boolean => precedes(a.from, b.to) && precedes(b.from, a.to);
  /** A span with a place in the document: the order of a removed node is arbitrary. */
  const placed = (span: Span): boolean => connected(span.from) && connected(span.to) && precedes(span.from, span.to);

  /**
   * Whether a span overlaps one of `others`. The placed ones are sorted and merged once, then searched:
   * a plan asks for every thread it has not selected yet. The others are compared one by one.
   */
  const overlapping = (others: readonly Span[]): ((span: Span) => boolean) => {
    const loose: Span[] = [];
    const sorted: Span[] = [];
    for (const other of others) (placed(other) ? sorted : loose).push(other);
    sorted.sort((a, b) => a.from === b.from ? 0 : precedes(a.from, b.from) ? -1 : 1);
    const merged: Span[] = [];
    for (const { from, to } of sorted) {
      const last = merged[merged.length - 1];
      if (!last || !precedes(from, last.to)) merged.push({ from, to });
      else if (!precedes(to, last.to)) last.to = to;
    }
    return (span) => {
      if (!placed(span)) return others.some((other) => overlap(span, other));
      // The first merged span that does not end before this one starts.
      let low = 0;
      let high = merged.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (precedes(span.from, merged[middle]!.to)) high = middle;
        else low = middle + 1;
      }
      return (low < merged.length && precedes(merged[low]!.from, span.to)) || loose.some((other) => overlap(span, other));
    };
  };

  // What a change did, read once per plan.
  interface Seen {
    text: string;
    ids: Set<string>;
    lines: Array<[number, number]>;
    firstLine: number;
    delta: ContentDelta;
  }
  const seeing = (delta: ContentDelta): Seen => {
    const roots = [...delta.added, ...delta.removed];
    const lines: Array<[number, number]> = [];
    for (const top of [...roots, ...delta.moved]) {
      for (const element of [top, ...Array.from(top.querySelectorAll?.("[data-line]") ?? [])]) {
        const start = Number(element.getAttribute?.("data-line"));
        if (!Number.isFinite(start)) continue;
        const end = Number(element.getAttribute("data-end-line"));
        lines.push([start, Number.isFinite(end) && end >= start ? end : start]);
      }
    }
    return {
      text: roots.map((top) => collapse(top.textContent ?? "")).join("\u0000"),
      ids: markersIn(roots),
      lines,
      firstLine: lines.reduce((least, [start]) => Math.min(least, start), Infinity),
      delta,
    };
  };

  const hitBy = (entry: Entry, thread: PageCommentThread, seen: Seen): boolean => {
    if (entry.everywhere) return true;
    if (entry.spans.some((span) => !connected(span.from) || !connected(span.to))) return true;
    const { delta } = seen;
    if (seen.ids.has(thread.id)) return true;
    const { before, after } = delta;
    // The change lies between the two ends of the range: a kept block before it and one after it are inside.
    // A change that has no kept block on either side is the whole content, inside every range.
    if (!before && !after) return true;
    if (before && after && entry.spans.some((span) => precedes(span.from, before) && precedes(after, span.to))) return true;
    if (entry.quote !== "" && (seen.text.includes(entry.quote) || seen.text.includes(collapse(entry.quote)))) return true;
    if (entry.lines) {
      const { line, endLine } = thread.anchor;
      if (delta.lineDelta !== 0 && (seen.firstLine === Infinity || endLine >= seen.firstLine)) return true;
      if (seen.lines.some(([start, end]) => line <= end && start <= endLine)) return true;
    }
    return false;
  };

  return {
    begin(threads, change, all, gone) {
      markerTops = undefined;
      planBlocks = undefined;
      planSpans = undefined;
      markerIds = new Set();
      notes.clear();
      const comparable = synced(change);
      // A block under an open editor takes no thread: an editor that opens or closes changes the plan.
      const editors = comparable ? Array.from(document.querySelectorAll(EDITING)) : [];
      const edited = editors.length !== openEditors.length || editors.some((editor, at) => editor !== openEditors[at]);
      openEditors = editors;
      if (!comparable || all || change?.whole || entries.size === 0 || edited) return undefined;
      const seen = change ? seeing(change) : undefined;
      markerIds = seen?.ids ?? new Set();
      const current = new Map(threads.map((thread) => [thread.id, thread]));
      const seeds = moved(order, threads.map((thread) => thread.id));
      const spans: Span[] = [];
      let everywhere = false;
      threads.forEach((thread) => {
        const entry = entries.get(thread.id);
        if (!entry || !entry.settled || gone.has(thread.id) || entry.signature !== signatureOf(thread)
          || (seen && hitBy(entry, thread, seen))) {
          seeds.add(thread.id);
        }
      });
      for (const [id, entry] of entries) {
        if (current.has(id)) continue;
        entries.delete(id);
        spans.push(...entry.spans);
        everywhere ||= entry.everywhere;
        seeds.add(id);
      }
      // A thread that looked at what a planned thread looks at, or will look at, is planned with it.
      for (const thread of threads) {
        if (!seeds.has(thread.id)) continue;
        const entry = entries.get(thread.id);
        if (entry) {
          spans.push(...entry.spans);
          everywhere ||= entry.everywhere;
        }
        const next = expected(thread);
        spans.push(...next.spans);
        everywhere ||= next.everywhere;
      }
      const overlaps = overlapping(everywhere ? [] : spans);
      for (const thread of threads) {
        const entry = entries.get(thread.id);
        if (entry && !seeds.has(thread.id) && (everywhere || entry.everywhere || entry.spans.some(overlaps))) seeds.add(thread.id);
      }
      return seeds;
    },
    end(threads, planned, places, all) {
      planBlocks = undefined;
      planSpans = undefined;
      if (all) entries.clear();
      order = threads.map((thread) => thread.id);
      planned.forEach((thread, index) => {
        const consulted = notes.get(thread.id) ?? [];
        const spans: Span[] = [];
        let everywhere = false;
        let lines = false;
        let window: Span | undefined;
        for (const note of consulted) {
          if ("everywhere" in note) everywhere = true;
          else if ("window" in note) {
            spans.push(note.window);
            window = note.window;
          }
          else {
            lines = true;
            if (note.block) {
              const top = topOf(note.block);
              spans.push({ from: top, to: top });
            }
          }
        }
        const kind = places[index]?.kind;
        entries.set(thread.id, {
          signature: signatureOf(thread),
          spans,
          everywhere,
          lines,
          settled: kind !== "orphan" || thread.orphaned === true,
          quote: thread.source === "document" ? "" : thread.anchor.quote,
          ...(window ? { window } : {}),
        });
      });
    },
    session(visit) {
      return {
        blocks,
        window(thread) {
          const kept = entries.get(thread.id)?.window;
          if (kept && !markerIds.has(thread.id) && connected(kept.from) && connected(kept.to)) return kept;
          return canCompare() ? markerSpans().get(thread.id) : undefined;
        },
        note(thread, consulted) {
          notes.set(thread.id, [...(notes.get(thread.id) ?? []), consulted]);
        },
        ...(visit ? { visit } : {}),
      };
    },
  };
}
