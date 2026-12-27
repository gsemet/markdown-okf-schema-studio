import { BADGE, MARK, ORPHAN, planThreads, type MarkPiece, type TextRun, type ThreadPlace } from "./commentPlan";
import { createPlanMemory } from "./commentPlanMemory";
import type { PageCommentThread } from "./commentThreadData";
import type { ContentChange } from "./contentChange";
import type { ImageFrame } from "../../core/comments/imageTarget";
import { createImageOverlay } from "./imageOverlay";
import { createDiagramOverlay, type DiagramThread } from "./diagramOverlay";

/** On a block that holds a badge. */
export const BADGED = "data-okf-comment-badged";
/** On a badge that is in the flow, below its block. */
export const BADGE_AFTER = "data-okf-comment-badge-after";
const RESOLVED = "data-okf-comment-resolved";

interface OrphanEntry {
  element: Element;
  quote: Element;
  meta: Element;
}

const byThread = (elements: Element[], attribute: string): Map<string | null, Element> =>
  new Map(elements.map((element) => [element.getAttribute(attribute), element]));

// The element an earlier update made for the thread, given to one thread only.
const take = <T>(from: Map<string | null, T>, id: string): T | undefined => {
  const found = from.get(id);
  from.delete(id);
  return found;
};

// Writes only what differs: an element whose thread did not change is not touched.
const paintResolved = (element: Element, resolved: boolean): void => {
  const shown = element.getAttribute(RESOLVED) !== null;
  if (resolved && !shown) element.setAttribute(RESOLVED, "true");
  else if (!resolved && shown) element.removeAttribute(RESOLVED);
};
const paintAttribute = (element: Element, name: string, value: string): void => {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
};
const paintText = (element: Element, value: string): void => {
  if (element.textContent !== value) element.textContent = value;
};

// A badge inside a block is out of the flow, but it is its last child: it can move a block only
// through the style rules that treat a last child differently, among the other elements there.
const holdsElement = (block: Node): boolean => Array.from(block.childNodes)
  .some((child) => child.nodeType === 1 && !(child as Element).hasAttribute(BADGE));

const sitsAt = (mark: Element, place: MarkPiece): boolean =>
  place.run.offsets.get(mark) === place.offset && (mark.textContent ?? "").length === place.length
  && mark.firstChild?.nodeType === 3 && !mark.firstChild.nextSibling;

/**
 * The highlights, badges and orphan entries of the review threads in the page. `update` changes
 * what differs between what is there and where the threads belong (commentPlan.ts): the elements of
 * the other threads stay the same elements. `update([])` removes everything and merges the text of
 * each highlight back into the text nodes beside it, so placing from nothing is an update of a page
 * that holds none of it.
 */
export function createCommentPlacements(
  document: Document,
  window: Window & typeof globalThis,
  paintMark: (mark: Element) => void,
  framesDrawn?: () => void,
  /** Told each thread the plan visits (a test counts them); the page gives none. */
  onPlanned?: (threadId: string) => void,
): {
  /**
   * Places the threads, the thread `first` taking its text before the others. True when a block of the content can have moved, comments shown or hidden:
   * a highlight was added or removed (its line can wrap anew, and it counts for `:last-child`
   * rules), a badge below a block was added, moved or removed, or a block that holds another
   * element got its first badge inside or lost its last one. Resolved states, labels and the orphan
   * box move no block of the content.
   *
   * Only the threads the last plan did not settle are planned again (commentPlanMemory.ts): the ones
   * whose data differs, that were not placed, or that look at something `change` touched; every thread
   * when `first` is named or the change is the whole content.
   */
  update(threads: readonly PageCommentThread[], first?: string, change?: ContentChange): boolean;
  /** Drops tracked elements detached by a content patch while preserving marks on kept blocks. */
  pruneDisconnected(): void;
  marks(): readonly Element[];
  /** The elements that open a thread: highlights, badges, orphan entries. */
  holders(): Element[];
  /** Whether the drawing of a diagram gives no element for the thread that names one. */
  lost(id: string): boolean;
  /** The thread highlighted on that element of a diagram, when one is. */
  threadOn: ReturnType<typeof createDiagramOverlay>["threadOn"];
} {
  // What the updates added, so removing it never searches the page (and works after a patch).
  let marks: Element[] = [];
  let images: Element[] = []; // images and code blocks (`pre`) carry the highlight as attributes
  let badges: Element[] = [];
  let badgedBlocks = new Set<Element>();
  let orphans: { box: Element; title: Element; entries: OrphanEntry[] } | undefined;
  const frames = createImageOverlay(document, window, paintMark, framesDrawn);
  const elements = createDiagramOverlay(document, window, paintMark, framesDrawn);

  // Puts back the text a mark wrapped and merges it with its neighbouring text nodes. Returns the
  // text node that now holds it.
  const unwrap = (mark: Element): Node | undefined => {
    const parent = mark.parentNode;
    if (!parent) return undefined;
    let merged = document.createTextNode(mark.textContent ?? "");
    parent.replaceChild(merged, mark);
    const before = merged.previousSibling;
    if (before && before.nodeType === 3) {
      before.nodeValue = (before.nodeValue ?? "") + (merged.nodeValue ?? "");
      parent.removeChild(merged);
      merged = before as Text;
    }
    const after = merged.nextSibling;
    if (after && after.nodeType === 3) {
      merged.nodeValue = (merged.nodeValue ?? "") + (after.nodeValue ?? "");
      parent.removeChild(after);
    }
    return merged;
  };

  // Wraps the planned part of a run, which no highlight takes yet, in a new highlight.
  const wrap = (place: MarkPiece, id: string): Element => {
    let node = place.run.head;
    let start = 0;
    while (start + (node.textContent ?? "").length <= place.offset) {
      start += (node.textContent ?? "").length;
      node = node.nextSibling!;
    }
    const value = node.nodeValue ?? "";
    const index = place.offset - start;
    const parent = node.parentNode!;
    const mark = document.createElement("mark");
    mark.setAttribute(MARK, id);
    mark.textContent = value.slice(index, index + place.length);
    if (index === 0) {
      // No empty text node before the mark: removing it then restores the original structure.
      parent.replaceChild(mark, node);
    } else {
      node.nodeValue = value.slice(0, index);
      parent.insertBefore(mark, node.nextSibling);
    }
    const rest = value.slice(index + place.length);
    if (rest !== "") parent.insertBefore(document.createTextNode(rest), mark.nextSibling);
    return mark;
  };

  const updateMarks = (threads: readonly PageCommentThread[], places: ThreadPlace[]): boolean => {
    // A thread can hold several highlights: its text spans several elements.
    const before = new Map<string | null, Element[]>();
    for (const mark of marks) {
      const id = mark.getAttribute(MARK);
      before.set(id, [...(before.get(id) ?? []), mark]);
    }
    const heads = new Map<Node, TextRun>();
    const wanted = places.flatMap((place, index) => {
      if (place.kind !== "mark") return [];
      const thread = threads[index]!;
      return place.pieces.map((piece) => {
        heads.set(piece.run.head, piece.run);
        const old = before.get(thread.id) ?? [];
        const at = old.findIndex((mark) => sitsAt(mark, piece));
        return { piece, thread, mark: at < 0 ? undefined : old.splice(at, 1)[0] };
      });
    });
    const kept = new Set(wanted.map((entry) => entry.mark));
    let changed = false;
    for (const mark of marks) {
      if (kept.has(mark)) continue;
      changed = true;
      const text = unwrap(mark);
      const run = heads.get(mark);
      if (run && text) run.head = text;
    }
    // From the end of each run: a new highlight leaves the text before it in the node it was in.
    for (const entry of [...wanted].sort((a, b) => b.piece.offset - a.piece.offset)) {
      if (entry.mark) continue;
      changed = true;
      entry.mark = wrap(entry.piece, entry.thread.id);
    }
    marks = wanted.map(({ mark, thread }) => {
      paintResolved(mark!, thread.resolved);
      paintMark(mark!);
      return mark!;
    });
    return changed;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-047
  // An image or a code block is never wrapped: the attributes of a highlight go on it, and the
  // stylesheet draws its frame as an outline, which moves nothing. A code block is a tab stop of its
  // own (it can be copied), which a thread leaving does not take away.
  const updateImages = (threads: readonly PageCommentThread[], places: ThreadPlace[]): void => {
    const wanted = new Map<Element, PageCommentThread>();
    places.forEach((place, index) => {
      if (place.kind !== "mark") return;
      for (const element of [...(place.images ?? []), ...(place.codes ?? [])]) wanted.set(element, threads[index]!);
    });
    for (const image of images) {
      if (wanted.has(image)) continue;
      const code = image.tagName.toUpperCase() === "PRE";
      for (const name of [MARK, RESOLVED, "tabindex", "role", "aria-haspopup"]) {
        if (!(code && name === "tabindex")) image.removeAttribute(name);
      }
    }
    images = [...wanted.keys()];
    for (const [image, thread] of wanted) {
      paintAttribute(image, MARK, thread.id);
      paintResolved(image, thread.resolved);
      paintMark(image);
    }
  };

  // A badge has no text, so a block keeps its text content (headings, edit offsets); the stylesheet
  // draws it.
  const newBadge = (id: string, after: boolean): Element => {
    const button = document.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute(BADGE, id);
    button.setAttribute("aria-haspopup", "dialog");
    if (after) button.setAttribute(BADGE_AFTER, "true");
    return button;
  };

  const updateBadges = (threads: readonly PageCommentThread[], places: ThreadPlace[]): boolean => {
    const before = byThread(badges, BADGE);
    const below = new Map<Element, Element[]>();
    const inside = new Map<Element, Element[]>();
    const next: Element[] = [];
    places.forEach((planned, index) => {
      // A highlight of code blocks alone has its badge below the first of them.
      const place = planned.kind === "mark" && planned.badge ? { block: planned.badge, after: true }
        : planned.kind === "badge" ? planned : undefined;
      if (!place) return;
      const thread = threads[index]!;
      const old = take(before, thread.id);
      const button = old && (old.getAttribute(BADGE_AFTER) !== null) === place.after ? old : newBadge(thread.id, place.after);
      paintResolved(button, thread.resolved);
      const count = thread.comments.length;
      paintAttribute(button, "aria-label", `Comment thread, ${count} comment${count === 1 ? "" : "s"}`);
      const side = place.after ? below : inside;
      side.set(place.block, [...(side.get(place.block) ?? []), button]);
      next.push(button);
    });
    let moved = false;
    const kept = new Set(next);
    const badgedNow = new Set<Node>(badges.flatMap((button) =>
      button.getAttribute(BADGE_AFTER) === null && button.parentNode ? [button.parentNode] : []));
    for (const old of badges) {
      if (kept.has(old)) continue;
      if (old.getAttribute(BADGE_AFTER) !== null) moved = true;
      old.remove();
    }
    badges = next;
    // Below a block: right after it, the last thread first.
    for (const [block, buttons] of below) {
      const parent = block.parentNode;
      if (!parent) continue;
      let previous: Node = block;
      for (const button of [...buttons].reverse()) {
        if (button.parentNode !== parent || previous.nextSibling !== button) {
          parent.insertBefore(button, previous.nextSibling);
          moved = true;
        }
        previous = button;
      }
    }
    // Inside a block: its last children, in the order of the threads.
    for (const [block, buttons] of inside) {
      paintAttribute(block, BADGED, "true");
      let following: Node | null = null;
      for (const button of [...buttons].reverse()) {
        if (button.parentNode !== block || button.nextSibling !== following) block.insertBefore(button, following);
        following = button;
      }
    }
    for (const block of badgedBlocks) if (!inside.has(block)) block.removeAttribute(BADGED);
    badgedBlocks = new Set(inside.keys());
    // A block got its first badge inside, or lost its last one.
    for (const block of new Set<Node>([...badgedNow, ...inside.keys()])) {
      if (badgedNow.has(block) !== inside.has(block as Element) && holdsElement(block)) moved = true;
    }
    return moved;
  };

  const newEntry = (id: string): OrphanEntry => {
    const element = document.createElement("button");
    element.setAttribute("type", "button");
    element.setAttribute(ORPHAN, id);
    element.setAttribute("aria-haspopup", "dialog");
    const quote = document.createElement("span");
    quote.setAttribute("data-okf-orphan-quote", "true");
    const meta = document.createElement("span");
    meta.setAttribute("data-okf-orphan-meta", "true");
    element.appendChild(quote);
    element.appendChild(meta);
    return { element, quote, meta };
  };

  const newBox = (): { box: Element; title: Element; entries: OrphanEntry[] } => {
    const box = document.createElement("div");
    box.setAttribute("data-okf-orphans", "true");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Orphaned comments");
    const title = document.createElement("div");
    title.setAttribute("data-okf-orphans-title", "true");
    title.textContent = "Orphaned comments";
    box.appendChild(title);
    return { box, title, entries: [] };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-011
  // The "Orphaned comments" box: after the content element, outside the HTML a patch replaces. The
  // stylesheet puts it in the empty space under the end of the document, so no block of the content
  // moves; the page scrolls further only when the box is taller than that space.
  const updateOrphans = (listed: PageCommentThread[]): void => {
    if (listed.length === 0) {
      orphans?.box.remove();
      orphans = undefined;
      return;
    }
    orphans ??= newBox();
    const { box, title } = orphans;
    const before = new Map<string | null, OrphanEntry>(
      orphans.entries.map((entry) => [entry.element.getAttribute(ORPHAN), entry]));
    const entries = listed.map((thread) => {
      const entry = take(before, thread.id) ?? newEntry(thread.id);
      paintResolved(entry.element, thread.resolved);
      // A thread of the document has no quote: its entry says why it is orphaned.
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-047
      paintText(entry.quote, thread.reason ?? (thread.anchor.quote !== "" ? thread.anchor.quote : "(no quoted text)"));
      const first = thread.comments[0];
      const count = thread.comments.length;
      paintText(entry.meta, `${first ? first.author + ": " + first.body.slice(0, 120) : ""}`
        + ` (${count} comment${count === 1 ? "" : "s"}${thread.resolved ? ", resolved" : ""})`);
      return entry;
    });
    const kept = new Set(entries);
    for (const old of orphans.entries) if (!kept.has(old)) old.element.remove();
    orphans.entries = entries;
    let previous: Node = title;
    for (const { element } of entries) {
      if (element.parentNode !== box || previous.nextSibling !== element) box.insertBefore(element, previous.nextSibling);
      previous = element;
    }
    const main = document.getElementById?.("sphinx-myst-preview-content");
    const parent = (main?.parentNode ?? document.body) as Node;
    if (box.parentNode !== parent || (main ? main.nextSibling !== box : box.nextSibling !== null)) {
      parent.insertBefore(box, main ? main.nextSibling : null);
    }
  };

  const framed = new Map<string, { id: string; resolved: boolean; comments: number; pictures: Element[]; frames: readonly ImageFrame[] }>();
  const orphanIds = new Set<string>();
  const pointed = new Map<string, DiagramThread>();

  // Changes the page to the places of `planned` (all the threads, or the ones planned again), then
  // draws the frames and the orphan box of every thread.
  const show = (threads: readonly PageCommentThread[], planned: readonly PageCommentThread[], places: ThreadPlace[]): boolean => {
    const marked = updateMarks(planned, places);
    updateImages(planned, places);
    planned.forEach((thread, index) => {
      const place = places[index]!;
      if (place.kind === "frames") {
        framed.set(thread.id, { id: thread.id, resolved: thread.resolved, comments: thread.comments.length,
          pictures: place.pictures, frames: place.frames });
      } else if (place.kind === "element") {
        pointed.set(thread.id, { id: thread.id, resolved: thread.resolved, comments: thread.comments.length,
          diagram: place.diagram, element: place.element, name: place.name });
      } else if (place.kind === "orphan") orphanIds.add(thread.id);
    });
    frames.update(threads.flatMap((thread) => framed.get(thread.id) ?? []));
    elements.update(threads.flatMap((thread) => pointed.get(thread.id) ?? []));
    const badged = updateBadges(planned, places);
    updateOrphans(threads.filter((thread) => orphanIds.has(thread.id)));
    return marked || badged;
  };

  const connected = (node: Node): boolean => {
    if (typeof (node as { isConnected?: unknown }).isConnected === "boolean") {
      return (node as { isConnected: boolean }).isConnected;
    }
    const content = document.getElementById?.("sphinx-myst-preview-content");
    for (let current: Node | null = node; current; current = current.parentNode) {
      if (current === content || current === document.body || current === document.documentElement) return true;
    }
    return false;
  };

  const memory = createPlanMemory(document, connected);

  return {
    pruneDisconnected() {
      marks = marks.filter(connected);
      images = images.filter(connected);
      badges = badges.filter(connected);
      badgedBlocks = new Set([...badgedBlocks].filter(connected));
    },
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-044
    update(threads, first, change) {
      const gone = new Set<string>();
      for (const holder of [...marks, ...images, ...badges]) {
        const id = holder.getAttribute(holder.hasAttribute(BADGE) ? BADGE : MARK);
        if (id !== null && !connected(holder)) gone.add(id);
      }
      for (const { id, diagram } of pointed.values()) if (!connected(diagram)) gone.add(id);
      const ids = memory.begin(threads, change, first !== undefined, gone);
      const session = memory.session(onPlanned);
      if (!ids) {
        const places = planThreads(document, threads, new Set<Node>(marks), first, session);
        memory.end(threads, threads, places, true);
        framed.clear();
        pointed.clear();
        orphanIds.clear();
        return show(threads, threads, places);
      }
      const planned = threads.filter((thread) => ids.has(thread.id));
      const places = planThreads(document, planned, new Set<Node>(marks), undefined, session);
      memory.end(threads, planned, places, false);
      // The threads the plan left as they were keep their elements: only the planned ones are changed.
      const current = new Set(threads.map((thread) => thread.id));
      const mine = (element: Element, attribute: string): boolean => {
        const id = element.getAttribute(attribute);
        return id === null || ids.has(id) || !current.has(id);
      };
      const fixed = { marks: marks.filter((mark) => !mine(mark, MARK)), images: images.filter((image) => !mine(image, MARK)),
        badges: badges.filter((badge) => !mine(badge, BADGE)) };
      const keptBlocks = new Set(fixed.badges.flatMap((badge) => (badge.getAttribute(BADGE_AFTER) === null && badge.parentNode
        ? [badge.parentNode as Element] : [])));
      marks = marks.filter((mark) => mine(mark, MARK));
      images = images.filter((image) => mine(image, MARK));
      badges = badges.filter((badge) => mine(badge, BADGE));
      badgedBlocks = new Set([...badgedBlocks].filter((block) => !keptBlocks.has(block)));
      for (const id of [...framed.keys()]) if (ids.has(id) || !current.has(id)) framed.delete(id);
      for (const id of [...pointed.keys()]) if (ids.has(id) || !current.has(id)) pointed.delete(id);
      for (const id of [...orphanIds]) if (ids.has(id) || !current.has(id)) orphanIds.delete(id);
      const moved = show(threads, planned, places);
      marks = [...fixed.marks, ...marks];
      images = [...fixed.images, ...images];
      badges = [...fixed.badges, ...badges];
      badgedBlocks = new Set([...keptBlocks, ...badgedBlocks]);
      return moved;
    },
    marks: () => [...marks, ...images, ...frames.boxes(), ...elements.boxes()],
    holders: () => [...marks, ...images, ...frames.boxes(), ...elements.boxes(), ...badges, ...elements.badges(),
      ...(orphans?.entries.map((entry) => entry.element) ?? [])],
    lost: elements.lost,
    threadOn: elements.threadOn,
  };
}
