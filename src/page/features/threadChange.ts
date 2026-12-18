/**
 * A thread-only change applied in place (CR 602). The host recognised that a comment action changed
 * nothing of the page but its thread markers and the numbers of the lines that follow: instead of a
 * new render, the page renumbers its line attributes and the identifiers made from a line, removes
 * and adds the marker elements, takes the new blank-line list, moves to the new revision and places
 * the threads it was given. Everything is checked before anything is changed: a page that cannot
 * take the update (an open editor, a marker it does not find, a malformed value) refuses and stays
 * as it was, and the host renders the new text as it always did.
 */

import { MARKER_ATTRIBUTES } from "../modules/commentPlan";
import {
  IDENTIFIER_ATTRIBUTES,
  LINE_ATTRIBUTES,
  LINE_BEARING_SELECTOR,
  renumberIdentifierList,
  renumberLine,
} from "../../core/comments/threadChangeLines";
import {
  mapLine,
  NEAR_LENGTH,
  type MarkerAddition,
  type MarkerRemoval,
  type MovedStatusDiagnostic,
  type ThreadChangeUpdate,
} from "../../core/comments/threadChangeUpdate";
import type { PreviewThreadChangeMessage } from "../../core/protocol/hostToPage";
import type { PageRuntime } from "./pageRuntime";
import type { StatusRegionState } from "./statusRegion";

const CONTENT_ID = "sphinx-myst-preview-content";
const RUNS_ATTRIBUTE = "data-okf-blank-runs";
const OWN_CLASSES = ["sphinx-preview-insert-point", "sphinx-preview-blank-lines"];

/** A marker element to remove, with the line break the renderer wrote beside a block marker, and the nodes that stay beside them. */
interface Removal {
  marker: Element;
  lineBreak?: Node;
  left: Node | null;
  right: Node | null;
}

/** A marker to add: the element that holds its place. */
interface Placement {
  addition: MarkerAddition;
  holder: Element;
}

/** Where a marker goes in the DOM: a text node to split or to go beside, or the node it goes before. */
type Spot = { parent: Node; ref: Node | null; lead?: true } | { parent: Node; text: Text; at: number };

const markerSelector = (side: "start" | "end", id: string): string => {
  const attribute = MARKER_ATTRIBUTES.find(([name]) => name === side)![1];
  return `[${attribute}="${id}"]`;
};

/** The page's own children of the content are not the host's: the insertion bars and the blank-line blocks. */
const isOwn = (element: Element): boolean => OWN_CLASSES.some((name) => element.classList?.contains(name));

/** The hidden element of the blank-line list: the last child of the content that is not the page's own. */
function runsElement(main: Element): Element | undefined {
  const children = Array.from(main.children);
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index]!;
    if (isOwn(child)) continue;
    return child.hasAttribute(RUNS_ATTRIBUTE) ? child : undefined;
  }
  return undefined;
}

/** The `ordinal`-th element of the content whose line is `line` once the lines moved. */
function elementAt(main: Element, update: ThreadChangeUpdate, line: number, ordinal: number): Element | undefined {
  let seen = 0;
  for (const element of Array.from(main.querySelectorAll("[data-line]"))) {
    const value = renumberLine(element.getAttribute("data-line") ?? "", update.lineMap, "data-line");
    if (value !== String(line)) continue;
    if (seen === ordinal) return element;
    seen += 1;
  }
  return undefined;
}

/** The node after the block `holder`, past the page's own bars of edit mode (they sit right after their block). */
function afterBlock(holder: Element): Node | null {
  let next = holder.nextSibling;
  while (next && next.nodeType === 1 && isOwn(next as Element)) next = next.nextSibling;
  return next;
}

/** The node after `node` that is not one this update added (the markers go in the order of the page). */
function nextOf(node: Node, added: ReadonlySet<Node>): Node | null {
  let next = node.nextSibling;
  while (next && added.has(next)) next = next.nextSibling;
  return next;
}

/**
 * Where the addition goes in `holder`, found without changing anything; `undefined` when the page does
 * not hold what the host saw: a text that differs around the offset, an element of another name, a
 * line break that is not there.
 */
function spotOf(document: Document, holder: Element, addition: MarkerAddition, added: ReadonlySet<Node>): Spot | undefined {
  if (addition.place !== "text") {
    if (addition.place === "before") return holder.parentNode ? { parent: holder.parentNode, ref: holder } : undefined;
    if (addition.place === "last") {
      const runs = afterBlock(holder);
      return runs && runs.nodeType === 1 && (runs as Element).hasAttribute(RUNS_ATTRIBUTE) && runs.parentNode && !added.has(runs)
        ? { parent: runs.parentNode, ref: runs, lead: true }
        : undefined;
    }
    const gap = afterBlock(holder);
    if (!gap || gap.nodeType !== 3 || (gap as Text).data !== "\n" || !gap.parentNode) return undefined;
    return { parent: gap.parentNode, ref: nextOf(gap, added) };
  }
  const { offset, near, lean } = addition;
  const all = holder.textContent ?? "";
  if (all.slice(Math.max(0, offset - NEAR_LENGTH), offset) !== near.before || all.slice(offset, offset + NEAR_LENGTH) !== near.after) {
    return undefined;
  }
  const walker = document.createTreeWalker(holder, 4 /* NodeFilter.SHOW_TEXT */);
  let passed = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    const holds = lean === "prev" ? offset > passed && offset <= passed + length : offset >= passed && offset < passed + length;
    if (holds && length > 0) {
      const parent = node.parentNode;
      return parent && parent.nodeType === 1 && (parent as Element).localName === addition.parent
        ? { parent, text: node, at: offset - passed }
        : undefined;
    }
    passed += length;
  }
  return undefined;
}

/** Whether something the update would renumber is being edited, selected or kept as a pending line. */
function busy(rt: PageRuntime): boolean {
  const { state, document } = rt;
  return Boolean(state.activeBlockEdit || state.activeFrontmatterEdit || state.detachedSave || state.applyingContentPatch
    || state.pendingBlockSelection || state.pendingBlockNavigation || state.pendingMoveSelection
    || state.pendingFrontmatterEdit || state.deferredPropertiesMarkup !== undefined
    || document.querySelector("[data-sphinx-preview-block-selected]"));
}

const isLineBreak = (node: Node | null): node is Text => node !== null && node.nodeType === 3 && (node as Text).data === "\n";

/**
 * The line break of a block marker to remove (the one the renderer wrote right after it, or right before
 * it for the marker that ends the page), `null` when the update names none, `undefined` when the page
 * does not hold it.
 */
function lineBreakOf(marker: Element, entry: MarkerRemoval, runs: Element): Node | null | undefined {
  if (entry.lineBreak === undefined) return null;
  if (marker.localName !== "div") return undefined;
  if (entry.lineBreak === "after") return isLineBreak(marker.nextSibling) ? marker.nextSibling : undefined;
  let next = marker.nextSibling;
  while (next && next.nodeType === 1 && next !== runs && isOwn(next as Element)) next = next.nextSibling;
  return isLineBreak(marker.previousSibling) && (next === runs || next === null) ? marker.previousSibling : undefined;
}

/** The nodes of the removals that stay beside them, found once all the nodes to remove are known. */
function neighbours(removals: Removal[]): void {
  const going = new Set<Node>();
  for (const removal of removals) {
    going.add(removal.marker);
    if (removal.lineBreak) going.add(removal.lineBreak);
  }
  for (const removal of removals) {
    let left = (removal.lineBreak && removal.lineBreak === removal.marker.previousSibling ? removal.lineBreak : removal.marker).previousSibling;
    while (left && going.has(left)) left = left.previousSibling;
    let right = (removal.lineBreak && removal.lineBreak === removal.marker.nextSibling ? removal.lineBreak : removal.marker).nextSibling;
    while (right && going.has(right)) right = right.nextSibling;
    removal.left = left;
    removal.right = right;
  }
}

const STATUSES: readonly string[] = ["pending", "success", "stale", "error", "missing-source", "recovery"];

/**
 * The status region as the page shows it, with the text of the lines whose line number moved
 * replaced (CR 617): what a render of the new text gives. `undefined` when the page holds no such
 * region or no line with the text the host names: the host renders instead.
 */
function movedStatus(document: Document, moved: readonly MovedStatusDiagnostic[]): StatusRegionState | undefined {
  const region = document.querySelector("[data-sphinx-preview-status]");
  const status = region?.getAttribute("data-sphinx-preview-status") ?? "";
  if (!region || !STATUSES.includes(status)) return undefined;
  const items = Array.from(region.querySelectorAll("[data-sphinx-preview-diagnostics] > li"));
  const replacement = new Map(moved.map((entry) => [entry.from, entry.text]));
  const found = new Set<string>();
  const diagnostics = items.map((item) => {
    const text = item.textContent ?? "";
    const code = item.getAttribute("data-sphinx-preview-diagnostic-code");
    const moved = replacement.get(text);
    if (moved !== undefined) found.add(text);
    return {
      severity: item.getAttribute("data-sphinx-preview-diagnostic-severity") ?? "error",
      text: moved ?? text,
      ...(code !== null ? { code } : {}),
    };
  });
  if (found.size !== replacement.size) return undefined;
  const detail = region.querySelector("[data-sphinx-preview-status-message]")?.textContent;
  return {
    status: status as StatusRegionState["status"],
    label: region.querySelector("strong")?.textContent ?? "",
    ...(detail ? { message: detail } : {}),
    diagnostics,
  };
}

/** What the update needs of the page, found without changing it; `undefined` when the page cannot take it. */
function plan(
  rt: PageRuntime,
  update: ThreadChangeUpdate,
  moved?: readonly MovedStatusDiagnostic[],
): { main: HTMLElement; removals: Removal[]; placements: Placement[]; runs: Element; status?: StatusRegionState } | undefined {
  const { document } = rt;
  const status = moved ? movedStatus(document, moved) : undefined;
  if (moved && !status) return undefined;
  const main = document.getElementById?.(CONTENT_ID);
  if (!main || busy(rt)) return undefined;
  const runs = runsElement(main);
  if (!runs) return undefined;
  const removals: Removal[] = [];
  const taken = new Set<Node>();
  for (const entry of update.remove) {
    const found = main.querySelectorAll(markerSelector(entry.side, entry.id));
    if (found.length !== 1) return undefined;
    const marker = found[0]!;
    const lineBreak = lineBreakOf(marker, entry, runs);
    if (lineBreak === undefined || taken.has(marker) || (lineBreak && taken.has(lineBreak))) return undefined;
    taken.add(marker);
    if (lineBreak) taken.add(lineBreak);
    removals.push({ marker, ...(lineBreak ? { lineBreak } : {}), left: null, right: null });
  }
  neighbours(removals);
  const placements: Placement[] = [];
  for (const addition of update.add) {
    // A marker of the same thread is there only to go: the move of an edge removes it and adds it elsewhere.
    const present = main.querySelector(markerSelector(addition.side, addition.id));
    if (present && !taken.has(present)) return undefined;
    const holder = elementAt(main, update, addition.line, addition.ordinal);
    if (!holder || !spotOf(document, holder, addition, new Set())) return undefined;
    placements.push({ addition, holder });
  }
  return { main, removals, placements, runs, ...(status ? { status } : {}) };
}

/** Renumbers every line attribute and every identifier made from a line, in place. */
function renumber(main: Element, update: ThreadChangeUpdate): void {
  const first = update.lineMap[0]?.from;
  if (first === undefined) return;
  for (const element of Array.from(main.querySelectorAll(LINE_BEARING_SELECTOR))) {
    for (const name of LINE_ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value === null) continue;
      const moved = renumberLine(value, update.lineMap, name);
      if (moved !== undefined && moved !== value) element.setAttribute(name, moved);
    }
    for (const name of IDENTIFIER_ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value === null) continue;
      const moved = renumberIdentifierList(value, update.lineMap);
      if (moved !== value) element.setAttribute(name, moved);
    }
  }
}

/** Adds a marker element where the plan found its place, with the line break the renderer writes after a block marker. */
function addMarker(rt: PageRuntime, placement: Placement, added: Set<Node>): Element {
  const { document } = rt;
  const { addition, holder } = placement;
  const spot = spotOf(document, holder, addition, added)!;
  const marker = document.createElement(addition.tag);
  marker.setAttribute("hidden", "");
  marker.setAttribute(MARKER_ATTRIBUTES.find(([side]) => side === addition.side)![1], addition.id);
  let ref: Node | null;
  if ("text" in spot) {
    const { text, at } = spot;
    if (at === 0) ref = text;
    else if (at === text.data.length) ref = nextOf(text, added);
    else ref = text.splitText(at);
  } else {
    ref = spot.ref;
  }
  if ("lead" in spot) {
    const lead = document.createTextNode("\n");
    spot.parent.insertBefore(lead, ref);
    added.add(lead);
  }
  spot.parent.insertBefore(marker, ref);
  added.add(marker);
  if (addition.gap) {
    const gap = document.createTextNode("\n");
    spot.parent.insertBefore(gap, ref);
    added.add(gap);
  }
  return marker;
}

/** The child of `main` that holds `node` (the node itself when it is one). */
function blockOf(main: Element, node: Node): Element | undefined {
  let current: Node | null = node;
  while (current && current.parentNode !== main) current = current.parentNode;
  return current && current.nodeType === 1 ? current as Element : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * Moves the page from the render it shows to `message.newRevision`, or refuses and changes nothing.
 * Answers the host either way.
 */
export function applyThreadChange(rt: PageRuntime, message: PreviewThreadChangeMessage): void {
  const { document, context, host, state } = rt;
  const { update, newRevision } = message;
  const answer = { documentId: context.documentId, requestId: context.requestId, newRevision };
  // A move of the edges of a thread: the highlight of the thread wraps the text a marker goes into, so it is taken off first.
  const moving = !busy(rt) && update.remove.length > 0 && update.add.length > 0 ? [...new Set(update.add.map((one) => one.id))] : [];
  if (moving.length > 0) rt.parts.commentThreads.withdraw(moving);
  const planned = plan(rt, update, message.movedDiagnostics);
  if (!planned) {
    if (moving.length > 0) rt.parts.commentThreads.restore();
    host.postMessage({ type: "previewThreadChangeRefused", revision: context.revision, ...answer });
    return;
  }
  const { main, removals, placements, runs, status } = planned;
  // The blocks that get or lose a marker, found before the markers go.
  const touched = new Set<Element>();
  for (const { marker } of removals) {
    const block = blockOf(main, marker);
    if (block) touched.add(block);
  }
  renumber(main, update);
  const parents = new Set(removals.map(({ marker }) => marker.parentElement).filter((parent): parent is HTMLElement => parent !== null));
  for (const { marker, lineBreak } of removals) {
    marker.remove();
    lineBreak?.parentNode?.removeChild(lineBreak);
  }
  // A render holds one text node where a marker stood between two: join those two, and only those.
  for (const { left, right } of removals) {
    if (left && right && left.nodeType === 3 && right.nodeType === 3 && left.nextSibling === right) {
      (left as Text).appendData((right as Text).data);
      right.parentNode?.removeChild(right);
    }
  }
  // Two markers with one text node between them (the move of both edges of a thread): the join above sees
  // the first pair only, and a render holds the three texts as one.
  for (const parent of parents) if (parent.isConnected) parent.normalize();
  const added = new Set<Node>();
  const markers = placements.map((placement) => addMarker(rt, placement, added));
  for (const marker of markers) {
    const block = blockOf(main, marker);
    if (block) touched.add(block);
  }
  runs.setAttribute(RUNS_ATTRIBUTE, update.blankRuns);
  // The page's record of the host's blocks follows what was just written, so that the next content
  // patch is planned from the page as it is, not as it was loaded (CR-632).
  rt.parts.contentMorph.followThreadChange(main, {
    lineMap: update.lineMap,
    added: markers.filter((marker) => marker.parentNode === main),
    touched: Array.from(touched),
  });
  if (status) rt.parts.statusRegion.applyStatusRegion(status);
  context.revision = newRevision;
  document.documentElement.setAttribute("data-sphinx-preview-document-version", String(newRevision));
  // What the page holds as a line follows the renumbering, without measuring the layout again.
  rt.scroll.remapLines((line) => mapLine(update.lineMap, line));
  if (state.editMode) {
    // The bars are made again the way the zone makes them, so a patched page equals a full load.
    rt.handleZone.build(true);
    rt.blankLines.refresh();
  }
  // Measured again only when a block can have moved (commentPlacements.ts).
  if (rt.parts.commentThreads.setThreads(message.threads)) rt.scroll.measure();
  host.postMessage({ type: "previewThreadChangeApplied", revision: newRevision, ...answer });
}
