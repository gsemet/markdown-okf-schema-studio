/**
 * The browser side of the find bar: DOM ranges over the matches and their paint with the CSS
 * Custom Highlight API (`::highlight(studio-find)`), which colours text without changing the DOM,
 * so a content update or an editor never meets a wrapper element.
 */

import type { PageMatch } from "./findIndex";

/** The names of the two highlights: every match, and the current one on top. */
const FIND_HIGHLIGHT = "studio-find";
const FIND_HIGHLIGHT_CURRENT = "studio-find-current";

/** A DOM range over one match. In a text cut since the search it stops at the end of what is left. */
export function matchRange(document: Document, match: PageMatch): Range {
  const range = document.createRange();
  range.setStart(match.startNode, Math.min(match.startOffset, match.startNode.length));
  range.setEnd(match.endNode, Math.min(match.endOffset, match.endNode.length));
  return range;
}

interface HighlightRegistry {
  set(name: string, highlight: unknown): void;
  delete(name: string): void;
}

/** The list each registry paints: the same list is not painted again. */
const painted = new WeakMap<HighlightRegistry, readonly Range[]>();

/** Paints `ranges`, and `current` over them; an empty list clears the paint. Does nothing without the API. */
export function paintMatches(window: Window & typeof globalThis, ranges: readonly Range[], current: Range | undefined): void {
  const registry = (window as unknown as { CSS?: { highlights?: HighlightRegistry } }).CSS?.highlights;
  const Highlight = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (!registry || !Highlight) return;
  if (ranges.length === 0) {
    painted.delete(registry);
    registry.delete(FIND_HIGHLIGHT);
    registry.delete(FIND_HIGHLIGHT_CURRENT);
    return;
  }
  if (painted.get(registry) !== ranges) {
    painted.set(registry, ranges);
    registry.set(FIND_HIGHLIGHT, new Highlight(...ranges));
  }
  if (current) registry.set(FIND_HIGHLIGHT_CURRENT, new Highlight(current));
  else registry.delete(FIND_HIGHLIGHT_CURRENT);
}
