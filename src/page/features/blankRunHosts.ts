/**
 * Where the blank-line block of a run goes on the page: inside the container that holds the run (a
 * list item, a quote, an alert, an admonition, a context-tag panel, a figure, a card, a grid item, a
 * definition, a footnote), or after the top-level block above it. The rules read only the mapped
 * blocks and the page-only attributes of the render; they never change the page.
 */

import { MAPPINGS_SELECTOR, type MappedBlockTree, type PageRuntime } from "./pageRuntime";

const ALERT_ATTRIBUTE = "data-okf-github-alert";
const DEFINITION_LINE_ATTRIBUTE = "data-okf-definition-line";
const FOOTNOTE_LINE_ATTRIBUTE = "data-okf-footnote-line";
const FOLDED_ATTRIBUTE = "data-okf-folded";
const PROPERTIES_ATTRIBUTE = "data-okf-properties";

/** The lines of a run. */
export interface RunLines {
  line: number;
  endLine: number;
}

/** The container that shows the block of a run, and the line the host reads its indent from. */
export interface Host {
  container: HTMLElement;
  /** A run inside a list item: the item's first line. */
  itemLine?: number;
  /** A run inside a directive, a panel, a definition or a footnote: its container line. */
  containerLine?: number;
  /** The top-level block that holds the run; none for a footnote, which no block holds. */
  holder?: HTMLElement;
}

/** Where the block of a run goes: inside a container, after the block above, or nowhere. */
export type Spot = { host: Host } | { above: HTMLElement | undefined } | undefined;

/** A top-level block as the search of a run reads it. */
interface TopBlock {
  element: HTMLElement;
  line: number;
}

/** A block of the body as a holder of runs. */
interface Holder extends TopBlock {
  /** Its place among the blocks of the body. */
  place: number;
  /** The largest end line of this block and of those before it in the same list of holders. */
  reach: number;
}

/**
 * The top-level blocks of one placement, read once for every run of it. Each list is in the order of the
 * blocks, so by line, and is searched by bisecting.
 */
export interface RunBlocks {
  /** Every block but the properties section, footnote blocks included. */
  mapped: readonly TopBlock[];
  /** The blocks of the body: not the properties section, not a footnote's block. */
  body: readonly TopBlock[];
  /** The quotes and alerts of the body, which also hold a run on their first or last line. */
  quotes: readonly Holder[];
  /** The other blocks of the body. */
  others: readonly Holder[];
  properties: HTMLElement | undefined;
}

type Kind = "list" | "quote" | "quoteDirective" | "alert" | "directive" | "grid" | "definitions";

export const hasClass = (element: Element, name: string): boolean =>
  String(element.className ?? "").split(" ").includes(name);

/** The source line of an element, or of its first mapped descendant; NaN for an element with none. */
export const lineOf = (element: Element): number => {
  const own = element.getAttribute("data-sphinx-source-line");
  const line = Number(own ?? element.querySelectorAll(MAPPINGS_SELECTOR)[0]?.getAttribute("data-sphinx-source-line"));
  return Number.isSafeInteger(line) && line >= 1 ? line : Number.NaN;
};

const isQuoteLike = (kind: Kind | undefined): boolean =>
  kind === "quote" || kind === "alert" || kind === "quoteDirective";

/** What an element of the page is as a container of Markdown blocks; undefined for any other element. */
function kindOf(element: HTMLElement): Kind | undefined {
  switch (element.tagName) {
    case "UL":
    case "OL":
    case "LI":
      return "list";
    case "BLOCKQUOTE":
      return element.parentElement?.tagName === "FIGURE" ? "quoteDirective" : "quote";
    case "DL":
      return "definitions";
    case "FIGURE":
      return "directive";
    case "ASIDE":
    case "DETAILS":
      if (element.getAttribute(ALERT_ATTRIBUTE) !== null) return "alert";
      return hasClass(element, "admonition") ? "directive" : undefined;
    case "DIV":
      if (hasClass(element, "myst-grid")) return "grid";
      return hasClass(element, "myst-card") || hasClass(element, "myst-grid-item") ? "directive" : undefined;
    default:
      return undefined;
  }
}

/** The footnote `li` that holds `element`, if any. */
function footnoteOf(element: Element | undefined): HTMLElement | undefined {
  for (let parent = element?.parentElement as HTMLElement | null | undefined; parent; parent = parent.parentElement) {
    if (parent.tagName === "LI" && parent.getAttribute(FOOTNOTE_LINE_ATTRIBUTE) !== null) return parent;
  }
  return undefined;
}

const footnoteLine = (item: Element): number => Number(item.getAttribute(FOOTNOTE_LINE_ATTRIBUTE));

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/** Reads what the search of a run needs from the top-level blocks, given in line order. */
export function prepareRunBlocks(rt: PageRuntime, blocks: readonly HTMLElement[]): RunBlocks {
  const mapped: TopBlock[] = [];
  const body: TopBlock[] = [];
  const quotes: Holder[] = [];
  const others: Holder[] = [];
  let properties: HTMLElement | undefined;
  for (const element of blocks) {
    if (element.getAttribute(PROPERTIES_ATTRIBUTE) !== null) {
      properties ??= element;
      continue;
    }
    const { line, endLine } = rt.blocks.blockRange(element);
    mapped.push({ element, line });
    if (footnoteOf(element)) continue;
    const holders = isQuoteLike(kindOf(element)) ? quotes : others;
    const reach = holders[holders.length - 1]?.reach ?? 0;
    holders.push({ element, line, place: body.length, reach: endLine > reach ? endLine : reach });
    body.push({ element, line });
  }
  return { mapped, body, quotes, others, properties };
}

/** The index of the first item `past` accepts, else the length; it accepts every item after that one too. */
function firstIndex<T>(items: readonly T[], past: (item: T) => boolean): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (past(items[middle]!)) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** The last of `blocks` that starts before a run. */
const lastBefore = (blocks: readonly TopBlock[], run: RunLines): HTMLElement | undefined =>
  blocks[firstIndex(blocks, (block) => block.line >= run.line) - 1]?.element;

/** The first of `blocks` that starts after a run. */
const firstAfter = (blocks: readonly TopBlock[], run: RunLines): HTMLElement | undefined =>
  blocks[firstIndex(blocks, (block) => block.line > run.endLine)]?.element;

/** The block of the body right before a run (the last one of the largest line before it), else the properties section. */
export const aboveOf = (run: RunLines, blocks: RunBlocks): HTMLElement | undefined =>
  lastBefore(blocks.body, run) ?? blocks.properties;

/** The block of the body right after a run (the first one of the smallest line after it). */
export const belowOf = (run: RunLines, blocks: RunBlocks): HTMLElement | undefined => firstAfter(blocks.body, run);

/** The mapped block, footnote blocks included, nearest to a run in `direction`, by line. */
export const nearestMapped = (run: RunLines, blocks: RunBlocks, direction: -1 | 1): HTMLElement | undefined =>
  direction < 0 ? lastBefore(blocks.mapped, run) : firstAfter(blocks.mapped, run);

/** The first block of the body that holds a run, as `holds` says; the ranges of blocks may overlap. */
export function holderOf(run: RunLines, { quotes, others }: RunBlocks): HTMLElement | undefined {
  // In each list, the first block that reaches far enough: none before it does. When it starts too low
  // for the run, so do all those after it.
  const quote = quotes[firstIndex(quotes, (block) => block.reach >= run.endLine)];
  const other = others[firstIndex(others, (block) => block.reach > run.endLine)];
  const quoteHolds = quote !== undefined && quote.line <= run.line;
  const otherHolds = other !== undefined && other.line < run.line;
  if (quoteHolds && (!otherHolds || quote.place < other.place)) return quote.element;
  return otherHolds ? other.element : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/** The footnote that holds a run no top-level block holds (a body paragraph, or the gap between two). */
function footnoteHost(run: RunLines, blocks: RunBlocks): Host | undefined {
  const inAbove = footnoteOf(nearestMapped(run, blocks, -1));
  const inBelow = footnoteOf(nearestMapped(run, blocks, 1));
  const host = (container: HTMLElement): Host => ({ container, containerLine: footnoteLine(container) });
  if (inBelow && footnoteLine(inBelow) < run.line) return host(inBelow);
  if (inAbove && inBelow && inAbove !== inBelow && footnoteLine(inBelow) > run.endLine) return host(inAbove);
  return undefined;
}

/** Whether `element` holds a run; a quote or an alert also holds one on its first or last line. */
function holds(rt: PageRuntime, element: HTMLElement, run: RunLines): boolean {
  const range = rt.blocks.blockRange(element);
  return isQuoteLike(kindOf(element))
    ? range.line <= run.line && run.endLine <= range.endLine
    : range.line < run.line && run.endLine < range.endLine;
}

/** The holders of a run, from the top-level block down; undefined when one of them is not a container. */
function chainOf(rt: PageRuntime, top: HTMLElement, run: RunLines, tree: MappedBlockTree): HTMLElement[] | undefined {
  const chain: HTMLElement[] = [top];
  const walk = (parent: HTMLElement): void => {
    for (const child of tree.mappedChildren(parent)) {
      if (!holds(rt, child, run)) continue;
      chain.push(child);
      walk(child);
    }
  };
  walk(top);
  const closed = (holder: HTMLElement): boolean => holder.tagName === "DETAILS" && holder.getAttribute("open") === null;
  const pure = chain.every((holder) =>
    !rt.blocks.isIncludedBlock(holder) && kindOf(holder) !== undefined && !closed(holder));
  return pure ? chain : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
// @implements_req SwRS-MDOKFSTUDIO-EDIT-051
/** The host of a run held by the top-level block `top`, or undefined when the run shows nothing. */
function heldHost(
  rt: PageRuntime,
  top: HTMLElement,
  run: RunLines,
  blocks: RunBlocks,
  tree: MappedBlockTree,
): Host | undefined {
  if (top.getAttribute(FOLDED_ATTRIBUTE) !== null || rt.blocks.isIncludedBlock(top)) return undefined;
  // A footnote written inside a container has its paragraphs at the end of the page: nothing there.
  if (footnoteOf(nearestMapped(run, blocks, -1)) && footnoteOf(nearestMapped(run, blocks, 1))) return undefined;
  const chain = chainOf(rt, top, run, tree);
  if (!chain) return undefined;
  const deepest = chain[chain.length - 1];
  const kind = kindOf(deepest);
  const own = (): number => rt.blocks.blockRange(deepest).line;
  if (kind === "grid") return undefined;
  if (kind === "list") {
    const item = deepest.tagName === "LI" ? deepest
      : tree.mappedChildren(deepest).filter((child) =>
        child.tagName === "LI" && rt.blocks.blockRange(child).line < run.line).pop();
    return item && lineOf(item) < run.line ? { container: item, itemLine: lineOf(item), holder: top } : undefined;
  }
  if (kind === "definitions") {
    const entry = (Array.from(deepest.children ?? []) as HTMLElement[]).filter((child) =>
      child.tagName === "DD" && Number(child.getAttribute(DEFINITION_LINE_ATTRIBUTE)) < run.line).pop();
    const line = Number(entry?.getAttribute(DEFINITION_LINE_ATTRIBUTE));
    return entry && Number.isSafeInteger(line) ? { container: entry, containerLine: line, holder: top } : undefined;
  }
  if (kind === "quote" || kind === "alert") return { container: deepest, holder: top };
  return own() < run.line ? { container: deepest, containerLine: own(), holder: top } : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/**
 * Where the block of `run` goes. `tree` is the read of the mapped blocks of the page for this placement,
 * and `blocks` its top-level blocks, prepared. A run held by a container shows inside it; any other run
 * shows after the block above it, unless that block or the one below is folded.
 */
export function locateRun(rt: PageRuntime, run: RunLines, blocks: RunBlocks, tree: MappedBlockTree): Spot {
  const top = holderOf(run, blocks);
  if (top) {
    const host = heldHost(rt, top, run, blocks, tree);
    return host ? { host } : undefined;
  }
  const footnote = footnoteHost(run, blocks);
  if (footnote) return { host: footnote };
  const above = aboveOf(run, blocks);
  const below = belowOf(run, blocks);
  return [above, below].some((block) => block?.getAttribute(FOLDED_ATTRIBUTE) != null) ? undefined : { above };
}

/**
 * Puts `block` inside the host container: right after its last child that starts before the run, else
 * right before its first child that starts after it, else last. A card's paragraphs sit in an unmapped
 * body, so there the mapped children are used. `skip` names the children that are not the page's (the
 * blank-line blocks, the editor frame, the insertion bars).
 */
export function placeInHost(
  block: HTMLElement,
  host: Host,
  run: RunLines,
  tree: MappedBlockTree,
  skip: (child: HTMLElement) => boolean,
): void {
  const { container } = host;
  const children = (hasClass(container, "myst-card")
    ? tree.mappedChildren(container)
    : (Array.from(container.children) as HTMLElement[]).filter((child) => !skip(child)));
  const anchor = children.filter((child) => lineOf(child) < run.line).pop();
  if (anchor) {
    if (anchor.nextElementSibling !== block) anchor.insertAdjacentElement("afterend", block);
    return;
  }
  const after = children.find((child) => lineOf(child) > run.endLine);
  if (after) after.insertAdjacentElement("beforebegin", block);
  else container.appendChild(block);
}
