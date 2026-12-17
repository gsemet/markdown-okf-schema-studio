/**
 * The mapped blocks of the page, and the geometry of the part of them the page measures (the measured
 * zone). The list of the blocks reads only attributes and is rebuilt when the content changes; the
 * geometry is read for the viewport plus a margin and the nearest visible block above and below, so the
 * reads of one measure do not grow with the page's block count. The others are measured when a reader
 * asks for them (`ensure`, the lookups by line). See docs/scroll-anchoring.md, R3.
 */

import { ZONE_MARGIN_VIEWPORTS } from "../buildConstants";
import type { ContentChange } from "../modules/contentChange";
import { measureLineTops } from "../modules/lineTops";
import { watchShownContent, type ShownContentWatch } from "../modules/shownContent";
import { normalizeSourcePath } from "./mappedBlocks";
import { MAPPINGS_SELECTOR, type LayoutEntry, type PageRuntime } from "./pageRuntime";

/** A mapped block of this document, known by its attributes alone. */
export interface MappedBlock {
  element: HTMLElement;
  sourceLine: number;
  endLine: number;
}

/** What the page measures of the mapped blocks and what it answers from their line ranges. */
export interface BlockLayout {
  /** The mapped blocks of this document, in DOM order (none until the first `measure`). */
  list(): readonly MappedBlock[];
  /** Measures the measured zone around a scroll position, and the list again when no observer tells of a change. */
  measure(scrollTop: number): void;
  /**
   * Measures the zone around `scrollTop` again when the viewport there, or the document y asked with
   * it, is not inside the zone held. Returns true when it measured.
   */
  ensure(scrollTop: number, y?: number): boolean;
  /** The measured entries, by top then source line. */
  entries(): readonly LayoutEntry[];
  /** The visible block that holds a line, else the one with the nearest edge (the innermost, then the last). */
  entryForLine(line: number): LayoutEntry | undefined;
  /** The element of `entryForLine`, read without the soft line tops. */
  elementForLine(line: number): HTMLElement | undefined;
  /** The visible block that starts at a line, else the last one that starts before it. */
  pinEntryFor(line: number): LayoutEntry | undefined;
  /** The first visible block (the outermost) whose range holds a line. */
  entryContaining(line: number): LayoutEntry | undefined;
  /** The document y of the visible block that starts at or nearest before a line; undefined before the first. */
  topOfLine(line: number): number | undefined;
  /** True when a measured block, or the content as a whole, moved or changed size since the last measure. */
  moved(): boolean;
  /** Renumbers the lines held by a line map; the caller changed only the line attributes. */
  remapLines(map: (line: number) => number): void;
  /**
   * Called before a patch changes the content: true when the list is known and current, so that
   * `contentChanged` can splice it.
   */
  settle(): boolean;
  /**
   * Called once a patch changed the content: with a delta and a `settle` that said true, the blocks the patch
   * took out leave the list and the blocks it made enter it (no read of the whole content); otherwise the
   * list is read again when it is next asked for.
   */
  contentChanged(change: ContentChange, wasCurrent: boolean): void;
}

/** Where a block is hidden from: an ancestor with no box, or a closed disclosure (whose summary stays shown). */
interface HiddenRoot {
  element: Element;
  summary: Element | undefined;
}

interface Probe {
  top: number;
  height: number;
  visible: boolean;
}

/** The reads of one pass: a block's geometry, and an ancestor's visibility, are read once. */
interface Pass {
  scrollY: number;
  probes: Map<number, Probe>;
  hidden: Map<Element, boolean>;
}

/** The blocks that cross the zone's top edge, kept besides the nearest one above: floats and columns can overlap it. */
const CROSSING_BLOCKS_KEPT = 3;

/** The most blocks of one rank (the same start line) a lookup reads, to pick the first or last of them by top. */
const TIED_BLOCKS_READ = 8;

export interface BlockLayoutOptions {
  /** Runs after each change of what the content shows. */
  onContentChange: () => void;
}

/** The block layout of a page. */
export function createBlockLayout(
  rt: Pick<PageRuntime, "document" | "window" | "context">,
  options: BlockLayoutOptions,
): BlockLayout {
  const { document, window, context } = rt;
  let blocks: MappedBlock[] = [];
  let indexByElement = new Map<Element, number>();
  let builtFor: { documentId: string; file: string } | undefined;
  let listDirty = true;
  // The list is read once the page measured: before that no block is known, as before.
  let started = false;
  let entries: LayoutEntry[] = [];
  let byElement = new Map<Element, LayoutEntry>();
  let zone: { from: number; to: number } | undefined;
  let contentHeight: number | undefined;

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
  // The mapped blocks change with the content: the observer says when (a block added, removed, or a
  // mapping attribute rewritten), not each layout change.
  const watch: ShownContentWatch | undefined = watchShownContent(document, options.onContentChange, {
    selector: MAPPINGS_SELECTOR,
    changed: () => { listDirty = true; },
  });

  function isVisible(element: Element, rectangle: DOMRect): boolean {
    const style = window.getComputedStyle?.(element);
    if (style && (style.display === "none" || style.visibility === "hidden")) return false;
    const clientRects = element.getClientRects?.();
    if (clientRects && clientRects.length === 0) return false;
    return rectangle.height > 0;
  }

  // The block an element makes, known by its attributes alone; undefined for an element of another document or file.
  function blockOf(element: HTMLElement, documentId: string, file: string, normalized: Map<string, string>): MappedBlock | undefined {
    const sourceFile = element.getAttribute("data-sphinx-source-file");
    const sourceLine = element.getAttribute("data-sphinx-source-line");
    const elementDocument = element.getAttribute("data-sphinx-preview-document");
    const parsedSourceLine = sourceLine ? Number(sourceLine) : Number.NaN;
    if (!sourceFile || !sourceLine || !elementDocument || elementDocument !== documentId
      || !/^[1-9]\d*$/.test(sourceLine) || !Number.isSafeInteger(parsedSourceLine)) return undefined;
    let path = normalized.get(sourceFile);
    if (path === undefined) normalized.set(sourceFile, path = normalizeSourcePath(sourceFile));
    if (path !== file) return undefined;
    const parsedEndLine = Number(element.getAttribute("data-sphinx-source-end-line"));
    const endLine = Number.isSafeInteger(parsedEndLine) && parsedEndLine > parsedSourceLine
      ? parsedEndLine
      : parsedSourceLine;
    return { element, sourceLine: parsedSourceLine, endLine };
  }

  function rebuild(): void {
    const documentId = context.documentId;
    const file = normalizeSourcePath(context.activeSourceFile);
    const normalized = new Map<string, string>();
    blocks = [];
    indexByElement = new Map();
    for (const element of Array.from(document.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR))) {
      const block = blockOf(element, documentId, file, normalized);
      if (!block) continue;
      indexByElement.set(element, blocks.length);
      blocks.push(block);
    }
    builtFor = { documentId, file: context.activeSourceFile };
    listDirty = false;
  }

  // The mapped elements of a block the patch made, took out or moved: the block itself and what it holds.
  function mappedIn(root: Element): HTMLElement[] {
    return [
      ...(root.matches?.(MAPPINGS_SELECTOR) ? [root as HTMLElement] : []),
      ...Array.from(root.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR)),
    ];
  }

  // The index of the first block of the list that is not before `reference` in the document (`inside`: one
  // inside `reference` counts), found by bisection: the blocks are in DOM order.
  function firstFrom(reference: Element, inside: boolean): number {
    let low = 0;
    let high = blocks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      const element = blocks[middle]!.element;
      const position = reference.compareDocumentPosition(element);
      const notBefore = element === reference || (position & 4) !== 0 || (inside && (position & 16) !== 0);
      if (notBefore) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-015
  // The patch of a delta changed the blocks it made, took out and moved, and the lines of the blocks below
  // them: the list follows that, without reading the content. A block of the list that sits in a block that
  // was taken out leaves it; a block that sits in a block that was made enters it at its place.
  function splice(change: ContentChange): void {
    if (change.whole) return;
    const documentId = context.documentId;
    const file = normalizeSourcePath(context.activeSourceFile);
    const normalized = new Map<string, string>();
    const gone = new Set<Element>(change.removed.flatMap(mappedIn));
    if (gone.size > 0) blocks = blocks.filter((block) => !gone.has(block.element));
    const known = new Map(blocks.map((block) => [block.element, block] as const));
    for (const root of change.moved) {
      for (const element of mappedIn(root)) {
        const block = known.get(element);
        const fresh = block && blockOf(element, documentId, file, normalized);
        if (block && fresh) {
          block.sourceLine = fresh.sourceLine;
          block.endLine = fresh.endLine;
        }
      }
    }
    for (const root of change.added) {
      const made = mappedIn(root)
        .map((element) => blockOf(element, documentId, file, normalized))
        .filter((block): block is MappedBlock => block !== undefined);
      if (made.length > 0) blocks.splice(firstFrom(root, false), 0, ...made);
    }
    if (change.lineDelta !== 0 && change.suffix.length > 0) {
      for (let index = firstFrom(change.suffix[0]!, true); index < blocks.length; index += 1) {
        blocks[index]!.sourceLine += change.lineDelta;
        blocks[index]!.endLine += change.lineDelta;
      }
    }
    indexByElement = new Map(blocks.map((block, index) => [block.element, index] as const));
  }

  function settle(): boolean {
    if (!started || !watch) return false;
    watch.deliver();
    return !listDirty && builtFor?.documentId === context.documentId && builtFor.file === context.activeSourceFile;
  }

  function contentChanged(change: ContentChange, wasCurrent: boolean): void {
    if (!started) return;
    // The records of the patch itself: they say the list is stale, which the splice answers.
    watch?.deliver();
    if (change.whole || !wasCurrent) {
      listDirty = true;
      return;
    }
    splice(change);
    listDirty = false;
  }

  function list(): readonly MappedBlock[] {
    if (!started) return blocks;
    watch?.deliver();
    if (listDirty || builtFor?.documentId !== context.documentId || builtFor.file !== context.activeSourceFile) {
      rebuild();
    }
    return blocks;
  }

  function newPass(): Pass {
    return { scrollY: window.scrollY, probes: new Map(), hidden: new Map() };
  }

  // A block that is, or sits in, an element with the `hidden` attribute (a folded section hides each of its
  // blocks that way) has no shown box: known from the attributes, without a geometry read.
  function hiddenByAttribute(element: Element): boolean {
    for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
      if (node.getAttribute("hidden") !== null) return true;
    }
    return false;
  }

  function probe(pass: Pass, index: number): Probe {
    let found = pass.probes.get(index);
    if (!found) {
      const element = blocks[index]!.element;
      if (hiddenByAttribute(element)) {
        found = { top: 0, height: 0, visible: false };
        pass.probes.set(index, found);
        return found;
      }
      const rectangle = element.getBoundingClientRect();
      found = { top: rectangle.top + pass.scrollY, height: rectangle.height, visible: isVisible(element, rectangle) };
      pass.probes.set(index, found);
    }
    return found;
  }

  function entryFrom(index: number, found: Probe, withLineTops = true): LayoutEntry {
    const { element, sourceLine, endLine } = blocks[index]!;
    const lineTops = withLineTops ? measureLineTops(document, window, element, sourceLine, endLine) : undefined;
    return {
      element,
      sourceLine,
      endLine,
      ...(lineTops ? { lineTops } : {}),
      top: found.top,
      height: found.height,
      domOrder: index,
    };
  }

  // An element with no box of its own (display none, or no client rectangle), or a closed disclosure's
  // content: every mapped block inside it is hidden, so a hidden run is skipped by its root, not by block.
  function hiddenSelf(pass: Pass, node: Element, child: Element | undefined): boolean {
    if (child !== undefined && node.tagName === "DETAILS" && !(node as HTMLDetailsElement).open
      && child.tagName !== "SUMMARY") return true;
    let hidden = pass.hidden.get(node);
    if (hidden === undefined) {
      const style = window.getComputedStyle?.(node);
      const clientRects = node.getClientRects?.();
      hidden = style?.display === "none" || (style?.display !== "contents" && clientRects?.length === 0);
      pass.hidden.set(node, hidden);
    }
    return hidden;
  }

  function hiddenRoot(pass: Pass, element: Element): HiddenRoot | undefined {
    let root: HiddenRoot | undefined;
    let child: Element | undefined;
    for (let node: Element | null = element; node && node !== document.documentElement && node !== document.body;
      node = node.parentElement) {
      if (hiddenSelf(pass, node, child)) {
        root = {
          element: node,
          summary: node.tagName === "DETAILS" && !(node as HTMLDetailsElement).open
            ? Array.from(node.children ?? []).find((candidate) => candidate.tagName === "SUMMARY")
            : undefined,
        };
      }
      child = node;
    }
    return root;
  }

  function inHiddenPart(root: HiddenRoot, element: Element): boolean {
    return element !== root.element && root.element.contains?.(element) === true
      && root.summary?.contains?.(element) !== true;
  }

  // The first index past the blocks hidden by the same root as block `index`, in a direction, found by
  // doubling steps then bisecting (the blocks inside an element are contiguous in DOM order), so a
  // long hidden run costs a few comparisons and no read.
  function pastHidden(pass: Pass, index: number, direction: 1 | -1): number {
    if (hiddenByAttribute(blocks[index]!.element)) return index + direction;
    const root = hiddenRoot(pass, blocks[index]!.element);
    if (!root) return index + direction;
    const inside = (candidate: number): boolean => inHiddenPart(root, blocks[candidate]!.element);
    let known = index;
    let bound: number;
    for (let step = 1; ; step *= 2) {
      const candidate = known + direction * step;
      if (candidate < 0 || candidate >= blocks.length) {
        bound = direction > 0 ? blocks.length : -1;
        break;
      }
      if (!inside(candidate)) {
        bound = candidate;
        break;
      }
      known = candidate;
    }
    while (Math.abs(bound - known) > 1) {
      const middle = (bound + known) >> 1;
      if (inside(middle)) known = middle;
      else bound = middle;
    }
    return bound;
  }

  function nextVisible(pass: Pass, from: number): number {
    let index = from;
    while (index < blocks.length) {
      if (probe(pass, index).visible) return index;
      index = pastHidden(pass, index, 1);
    }
    return blocks.length;
  }

  function previousVisible(pass: Pass, from: number): number {
    let index = from;
    while (index >= 0) {
      if (probe(pass, index).visible) return index;
      index = pastHidden(pass, index, -1);
    }
    return -1;
  }

  // The indexes to measure for a zone: the blocks whose top is inside it, the nearest visible block
  // below it, the nearest above (and the few more that cross its top edge), and the mapped ancestors of
  // the first block of the zone and of the one above it (they cross its top edge, and their bottoms
  // are points of the map). The first block of the zone is found by a bisection over the DOM order.
  function zoneIndexes(pass: Pass, from: number, to: number): number[] {
    const count = blocks.length;
    let low = 0;
    let high = count;
    while (low < high) {
      const middle = (low + high) >> 1;
      const at = nextVisible(pass, middle);
      if (at >= count || probe(pass, at).top >= from) high = middle;
      else low = at + 1;
    }
    const start = nextVisible(pass, low);
    const picked = new Set<number>();
    for (let index = start; index < count;) {
      const visible = nextVisible(pass, index);
      if (visible >= count) break;
      picked.add(visible);
      if (probe(pass, visible).top > to) break;
      index = visible + 1;
    }
    const above = previousVisible(pass, start - 1);
    const ancestorsOf = (index: number): void => {
      for (let node = blocks[index]?.element.parentElement; node; node = node.parentElement) {
        const ancestor = indexByElement.get(node);
        if (ancestor !== undefined && probe(pass, ancestor).visible) picked.add(ancestor);
      }
    };
    let crossing = 0;
    for (let index = above; index >= 0 && crossing <= CROSSING_BLOCKS_KEPT; index = previousVisible(pass, index - 1)) {
      if (crossing > 0 && probe(pass, index).top + probe(pass, index).height <= from) break;
      picked.add(index);
      crossing += 1;
    }
    if (above >= 0) ancestorsOf(above);
    if (start < count) ancestorsOf(start);
    return [...picked];
  }

  function readContentHeight(): number {
    const content = document.getElementById?.("sphinx-myst-preview-content");
    return content?.getBoundingClientRect?.().height ?? document.documentElement.scrollHeight;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
  // Measures the zone around a scroll position: the viewport plus a margin on each side, and the
  // nearest visible blocks beyond. The geometry reads keep to the bound on geometry reads: the zone's
  // blocks and a few reads (a bisection) to find where it starts.
  function measureZone(scrollTop: number): void {
    const pass = newPass();
    const margin = ZONE_MARGIN_VIEWPORTS * window.innerHeight;
    const from = scrollTop - margin;
    const to = scrollTop + window.innerHeight + margin;
    list();
    entries = zoneIndexes(pass, from, to)
      .map((index) => entryFrom(index, probe(pass, index)))
      .sort((left, right) => left.top - right.top || left.sourceLine - right.sourceLine || left.domOrder - right.domOrder);
    byElement = new Map(entries.map((entry) => [entry.element, entry]));
    zone = { from, to };
    contentHeight = readContentHeight();
  }

  function measure(scrollTop: number): void {
    started = true;
    // Without an observer (a page that has none) nothing says the content changed: read the list again.
    if (!watch) listDirty = true;
    measureZone(scrollTop);
  }

  function ensure(scrollTop: number, y?: number): boolean {
    if (!started || !zone) return false;
    const low = y === undefined ? scrollTop : Math.min(scrollTop, y);
    const high = Math.max(scrollTop + window.innerHeight, y ?? Number.NEGATIVE_INFINITY);
    if (low >= zone.from && high <= zone.to) return false;
    measureZone(scrollTop);
    return true;
  }

  // The visible block a lookup picks. `accept` keeps the candidates and `rank` orders them (negative:
  // the first is better). The candidates of the best rank are compared by their top, as the sorted
  // layout was: the first in top order (`last` false) or the last (`last` true). A block of the zone
  // is known visible; the others are read one at a time, and a hidden one is left out with the blocks
  // its root hides, the next rank being tried then. At most TIED_BLOCKS_READ of one rank are read.
  function best(
    accept: (block: MappedBlock) => boolean,
    rank: (left: number, right: number) => number,
    last: boolean,
    full: boolean,
  ): LayoutEntry | undefined {
    const all = list();
    const candidates: number[] = [];
    for (let index = 0; index < all.length; index += 1) if (accept(all[index]!)) candidates.push(index);
    if (candidates.length === 0) return undefined;
    const pass = newPass();
    const excluded: HiddenRoot[] = [];
    const shown = (index: number): LayoutEntry | undefined => {
      const cached = byElement.get(all[index]!.element);
      if (cached) return cached;
      const found = probe(pass, index);
      return found.visible ? entryFrom(index, found, full) : undefined;
    };
    const pick = (group: number[]): LayoutEntry | undefined => {
      let chosen: LayoutEntry | undefined;
      for (const index of last ? group.slice(-TIED_BLOCKS_READ) : group.slice(0, TIED_BLOCKS_READ)) {
        const element = all[index]!.element;
        if (excluded.some((hidden) => inHiddenPart(hidden, element))) continue;
        const entry = shown(index);
        if (!entry) {
          const root = hiddenByAttribute(element) ? undefined : hiddenRoot(pass, element);
          if (root) excluded.push(root);
        } else if (!chosen || (last ? entry.top >= chosen.top : entry.top < chosen.top)) {
          chosen = entry;
        }
      }
      return chosen;
    };
    const leader = candidates.reduce((current, candidate) => rank(candidate, current) < 0 ? candidate : current);
    const found = pick(candidates.filter((candidate) => rank(candidate, leader) === 0));
    if (found) return found;
    // The best rank is hidden: the following ranks, in order.
    const rest = candidates.filter((candidate) => rank(candidate, leader) !== 0).sort(rank);
    for (let from = 0; from < rest.length;) {
      let to = from + 1;
      while (to < rest.length && rank(rest[to]!, rest[from]!) === 0) to += 1;
      const entry = pick(rest.slice(from, to));
      if (entry) return entry;
      from = to;
    }
    return undefined;
  }

  // A line inside the block's range is at distance 0; before it or after it, the lines between.
  function distanceTo(block: MappedBlock, line: number): number {
    return line < block.sourceLine ? block.sourceLine - line : Math.max(0, line - block.endLine);
  }

  function entryForLine(line: number, full = true): LayoutEntry | undefined {
    const all = list();
    return best(
      () => true,
      (left, right) => distanceTo(all[left]!, line) - distanceTo(all[right]!, line)
        || all[right]!.sourceLine - all[left]!.sourceLine,
      false,
      full,
    );
  }

  function pinEntryFor(line: number): LayoutEntry | undefined {
    const all = list();
    return best((block) => block.sourceLine === line, () => 0, false, true)
      ?? best((block) => block.sourceLine < line, (left, right) => all[right]!.sourceLine - all[left]!.sourceLine, true, true);
  }

  function entryContaining(line: number): LayoutEntry | undefined {
    return best((block) => block.sourceLine <= line && line <= block.endLine, () => 0, false, true);
  }

  function topOfLine(line: number): number | undefined {
    const all = list();
    return best((block) => block.sourceLine <= line, (left, right) => all[right]!.sourceLine - all[left]!.sourceLine, true, false)?.top;
  }

  function moved(): boolean {
    const changed = entries.some((entry) => {
      const rectangle = entry.element.getBoundingClientRect();
      return Math.abs(rectangle.top + window.scrollY - entry.top) > 0.5
        || Math.abs(rectangle.height - entry.height) > 0.5;
    });
    // A block outside the zone that changed height moves the content's end: one read sees it.
    return changed || (contentHeight !== undefined && Math.abs(readContentHeight() - contentHeight) > 0.5);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  // The caller changed only the line attributes: the mutations that wrote them do not make the list stale.
  function remapLines(map: (line: number) => number): void {
    if (started) {
      const wasDirty = listDirty;
      watch?.deliver();
      listDirty = wasDirty;
    }
    for (const block of blocks) {
      block.sourceLine = map(block.sourceLine);
      block.endLine = map(block.endLine);
    }
    entries = entries.map((entry) => ({ ...entry, sourceLine: map(entry.sourceLine), endLine: map(entry.endLine) }));
    byElement = new Map(entries.map((entry) => [entry.element, entry]));
  }

  return {
    list,
    measure,
    ensure,
    entries: () => entries,
    entryForLine,
    elementForLine: (line) => entryForLine(line, false)?.element,
    pinEntryFor,
    entryContaining,
    topOfLine,
    moved,
    remapLines,
    settle,
    contentChanged,
  };
}
