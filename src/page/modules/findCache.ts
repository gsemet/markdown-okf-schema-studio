/**
 * The text of the content while the find bar is open. The page is read at the first search; a later
 * search reads again only the top-level blocks a change of the page touched, which a
 * MutationObserver tells. Text placed directly in the content, outside a block, is read at each
 * search with its neighbours. Source lines are not kept with the text. A change that splits or moves
 * text nodes also leaves the positions of the last matches wrong: `placed` puts them right, without a
 * new search. Nothing here changes the page.
 */

import { MAX_FIND_MATCHES } from "../../core/find/findMatches";
import { collectTextBlocks, findInBlocks, isOwnBlock, placeMatch, type PageMatch, type TextBlock } from "./findIndex";

/** The attributes that change what text the reader sees (see findIndex.ts). */
const TEXT_ATTRIBUTES = [
  "hidden", "class", "aria-hidden", "data-render-state", "data-find-ignore", "data-sphinx-preview-find",
];
/** The attributes that change whether a text has a source block. */
const SOURCE_ATTRIBUTES = [
  "data-sphinx-source-file", "data-sphinx-source-line", "data-sphinx-preview-document",
  "data-sphinx-preview-included", "data-okf-properties",
];

/** The matches of one search, with the text blocks they were found in. */
export interface FoundText {
  readonly blocks: TextBlock[];
  readonly matches: PageMatch[];
}

/** The kept text of one find bar. */
export interface FindText {
  /** The matches of `pattern` in the text under `content`, as the page is now. */
  find(content: Element | null, pattern: RegExp): FoundText;
  /**
   * `found` with its matches where their text is now, when text nodes were added, removed or
   * rewritten since the last read (a comment highlight splits one): ranges over them are to be made
   * again. Undefined when none was. The list stays that of the search, match for match: text that
   * came since is for the next search, and a match whose text is gone keeps its place in the list.
   */
  placed(content: Element | null, found: FoundText): FoundText | undefined;
  /** Whether `block` has a source block, asked from the page once until the page changes. */
  hasSource(block: TextBlock): boolean;
  /** Drops everything and stops watching the page. */
  close(): void;
}

/** The page's answers about source blocks (the `prepare` and `sourceBlockOf` hooks of the bar). */
export interface SourceLookup {
  prepare(): void;
  sourceBlockOf(element: Element): unknown;
}

/** Whether the text nodes of `block` are still in the page, as long as they were. */
const holds = (block: TextBlock): boolean => block.runs.every(({ node, rawOffsets }) =>
  node.isConnected !== false && node.nodeValue?.length === rawOffsets[rawOffsets.length - 1]);

const byElement = (blocks: readonly TextBlock[]): Map<Element, TextBlock[]> => {
  const groups = new Map<Element, TextBlock[]>();
  for (const block of blocks) {
    const group = groups.get(block.element);
    if (group) group.push(block);
    else groups.set(block.element, [block]);
  }
  return groups;
};

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-042
export function createFindText(window: Window & typeof globalThis, sources: SourceLookup): FindText {
  let watched: Element | null = null;
  let observer: MutationObserver | undefined;
  /** The text blocks of each top-level block read since it last changed. */
  const kept = new Map<Node, TextBlock[]>();
  let replaceable = new WeakMap<TextBlock, boolean>();
  let prepared = false;
  /** Text nodes changed since the last read. */
  let moved = false;

  const forgetSources = (): void => {
    replaceable = new WeakMap();
    prepared = false;
  };

  const forgetChanged = (records: readonly MutationRecord[]): void => {
    if (records.length > 0) forgetSources();
    for (const record of records) {
      // An attribute leaves every text node where it was.
      if (record.type !== "attributes") moved = true;
      else if (!TEXT_ATTRIBUTES.includes(record.attributeName!)) continue;
      if (record.target === watched) {
        record.addedNodes.forEach((node) => kept.delete(node));
        record.removedNodes.forEach((node) => kept.delete(node));
        continue;
      }
      let node: Node | null = record.target;
      while (node && node.parentNode !== watched) node = node.parentNode;
      if (node) kept.delete(node);
    }
  };

  const close = (): void => {
    observer?.disconnect();
    observer = undefined;
    watched = null;
    kept.clear();
    forgetSources();
  };

  const watch = (content: Element): void => {
    close();
    watched = content;
    if (!window.MutationObserver) return;
    observer = new window.MutationObserver(forgetChanged);
    observer.observe(content, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: [...TEXT_ATTRIBUTES, ...SOURCE_ATTRIBUTES],
    });
  };

  /** The text blocks under `content`, as the page is now. */
  const read = (content: Element | null): TextBlock[] => {
    if (content !== watched) {
      if (content) watch(content);
      else close();
    } else if (observer) {
      forgetChanged(observer.takeRecords());
    }
    moved = false;
    if (!content) return [];
    // Without an observer no change is known: everything is read again.
    if (!observer) {
      forgetSources();
      return collectTextBlocks(content);
    }
    const blocks: TextBlock[] = [];
    const add = (more: readonly TextBlock[]): void => {
      for (const block of more) blocks.push(block);
    };
    let loose: Node[] = [];
    const addLoose = (): void => {
      if (loose.length > 0) add(collectTextBlocks(content, loose));
      loose = [];
    };
    for (let node = content.firstChild; node; node = node.nextSibling) {
      // Asked at each search: whether a source panel shows depends on the blocks before it.
      if (!isOwnBlock(node)) {
        loose.push(node);
        continue;
      }
      addLoose();
      let own = kept.get(node);
      if (!own) {
        own = collectTextBlocks(content, [node]);
        kept.set(node, own);
      }
      add(own);
    }
    addLoose();
    return blocks;
  };

  return {
    find(content, pattern) {
      const blocks = read(content);
      return { blocks, matches: findInBlocks(blocks, pattern, MAX_FIND_MATCHES) };
    },
    placed(content, found) {
      if (observer) forgetChanged(observer.takeRecords());
      // Without an observer no change is known: the matches are looked at each time.
      if (observer && content === watched && !moved) return undefined;
      const before = byElement(found.blocks);
      const now = byElement(read(content));
      /** Each block whose text nodes changed, and the same text of the same element as it is now. */
      const renewed = new Map<TextBlock, TextBlock>();
      for (const block of found.blocks) {
        if (holds(block)) continue;
        const same = (groups: Map<Element, TextBlock[]>): TextBlock[] =>
          (groups.get(block.element) ?? []).filter((other) => other.text === block.text);
        const twin = same(now)[same(before).indexOf(block)];
        if (twin) renewed.set(block, twin);
      }
      return {
        blocks: found.blocks.map((block) => renewed.get(block) ?? block),
        matches: found.matches.map((match) => {
          const block = renewed.get(match.block);
          return block ? placeMatch(block, match.match) : match;
        }),
      };
    },
    hasSource(block) {
      let known = replaceable.get(block);
      if (known === undefined) {
        if (!prepared) sources.prepare();
        prepared = true;
        known = sources.sourceBlockOf(block.element) !== undefined;
        replaceable.set(block, known);
      }
      return known;
    },
    close,
  };
}
