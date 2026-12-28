/**
 * Keyed replacement of the preview content (PERF-05 step 2).
 *
 * A content patch carries the whole sanitised content of the new render. Instead of replacing
 * every node, the page keeps each top-level block whose host HTML is unchanged: the node, and what
 * the page did to it (a drawn Mermaid diagram, a decoded image, the link hints), stays in place.
 * The key of a kept node is a hash of the HTML the host sent for it, recorded when it was inserted;
 * the key of an incoming node is the hash of its own HTML, parsed in an inert `<template>`. Both go
 * through {@link morphKey}, which removes what VS Code added to the first page when it loaded it and
 * the source-position attributes of the host ({@link SOURCE_POSITION_ATTRIBUTES}). A line inserted
 * above a block changes only those attributes in it, so the block keeps its key and stays in place;
 * the kept node gets the new attributes written onto it, and the insertion bars of edit mode that
 * follow a kept block stay with it. Where the page changed which elements carry those attributes,
 * the block is rebuilt instead: a line number is never left behind, since an edit writes at it.
 *
 * The identifiers made from a line (`myst-tab-<line>-<n>`, `myst-radio-<line>`) and the attributes that
 * list them (the `aria-owns` of a radio group) stay in the key. A delta that moves a kept block
 * renumbers them in the page and in the key of the block, so that a later patch that carries the block
 * with its former identifiers rebuilds it, and one that carries it at its new lines keeps it.
 */

import { IDENTIFIER_ATTRIBUTES } from "../../core/comments/threadChangeLines";
import type { LineShift } from "../../core/comments/threadChangeUpdate";
import type { ContentPatchDelta } from "../../core/protocol/hostToPage";
import { shiftAttributes, shiftIdentifierList } from "../../core/render/attributeShift";
import type { ContentDelta } from "./contentChange";
import { renumberedPosition, renumberedSource } from "./contentMorphThreadChange";

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * For each incoming key, the index of the current node to keep in its place, or -1 for the
 * incoming node itself. Equal keys pair in document order; a node is kept at most once.
 */
export function planKeyedMorph(
  currentKeys: readonly (string | undefined)[],
  incomingKeys: readonly (string | undefined)[],
): number[] {
  const available = new Map<string, number[]>();
  currentKeys.forEach((key, index) => {
    if (key === undefined) return;
    const list = available.get(key);
    if (list) list.push(index);
    else available.set(key, [index]);
  });
  return incomingKeys.map((key) => {
    if (key === undefined) return -1;
    const list = available.get(key);
    return list !== undefined && list.length > 0 ? list.shift() as number : -1;
  });
}

/**
 * The attributes that say where a block sits in the source. They change for every block below an
 * edit, so they are not part of the key; the page copies them onto the kept node instead.
 */
export const SOURCE_POSITION_ATTRIBUTES = [
  "data-line",
  "data-end-line",
  "data-sphinx-source-line",
  "data-sphinx-source-end-line",
  "data-sphinx-preview-block",
  "data-okf-line",
  "data-okf-end-line",
  "data-okf-marker-line",
  "data-okf-marker-end-line",
  "data-okf-label-line",
  "data-okf-definition-line",
  "data-okf-footnote-line",
  "data-okf-picture-line",
  "data-okf-picture-end-line",
  "data-okf-frontmatter-end-line",
  "data-myst-checkbox-line",
  "data-myst-radio-line",
] as const;

const POSITION_ATTRIBUTE_PATTERN = new RegExp(` (?:${SOURCE_POSITION_ATTRIBUTES.join("|")})="[^"]*"`, "gu");
// A start tag of serialised HTML: a `>` inside a quoted value does not end it. Text and code are
// not tags (their `<` is escaped), so what they say about an attribute stays part of the key.
const TAG_PATTERN = /<[a-zA-Z](?:[^>"']|"[^"]*"|'[^']*')*>/gu;
const INSERT_POINT_CLASS = "sphinx-preview-insert-point";

/** The source-position attributes of each element that has any, one line per element, in order. */
export function positionSignature(html: string): string {
  const found: string[] = [];
  for (const tag of html.match(TAG_PATTERN) ?? []) {
    const own = tag.match(POSITION_ATTRIBUTE_PATTERN);
    if (own) found.push(own.sort().join(""));
  }
  return found.join("\n");
}

/**
 * A short key for a string: two 32-bit hashes and the length (a collision needs all three equal).
 * The page keeps this instead of the whole HTML of every block.
 */
export function hashKey(text: string): string {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  first = Math.imul(first ^ (first >>> 16), 2246822507) ^ Math.imul(second ^ (second >>> 13), 3266489909);
  second = Math.imul(second ^ (second >>> 16), 2246822507) ^ Math.imul(first ^ (first >>> 13), 3266489909);
  return `${text.length}:${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`;
}

/**
 * The key of a block: the tags of its HTML without the source-position attributes and without the link titles
 * that VS Code's webview loader adds. When
 * VS Code loads a page, every link without a title gets its `href` as title (`toContentHtml` in the
 * webview's `pre/index.html`); a content patch does not go through that loader. Without this, every
 * block of the first page that holds a link (a diagram caption, a reference) misses its key once
 * and is rebuilt, its drawn Mermaid diagram included. Serialised HTML writes each attribute as
 * `name="value"`, so a string pass over it is exact; a title the host wrote itself and that differs
 * from the link target stays in the key.
 */
export function morphKey(source: string): string {
  const html = source.indexOf(" data-") < 0
    ? source
    : source.replace(TAG_PATTERN, (tag) => tag.replace(POSITION_ATTRIBUTE_PATTERN, ""));
  if (html.indexOf(" title=\"") < 0) return html;
  return html.replace(/<a(\s[^>]*)?>/gu, (tag: string, attributes: string | undefined) => {
    if (!attributes) return tag;
    const href = / href="([^"]*)"/u.exec(attributes);
    const title = / title="([^"]*)"/u.exec(attributes);
    if (!href || !title || href[1] !== title[1]) return tag;
    return "<a" + attributes.replace(title[0], "") + ">";
  });
}

export interface ContentMorph {
  /** Records the host HTML of the container's blocks as they are now (call before changing them). */
  record(container: Element): void;
  /**
   * Forgets the recorded key of the top-level block that contains `node`: the page wrote into it,
   * so its HTML is no longer the host's and the next `replace` rebuilds it, whatever HTML it carries.
   */
  invalidate(node: Node): void;
  /**
   * The page replaced a top-level element of the host without a render (the properties table): `next`
   * takes the place of `previous`, so the next delta still counts the host's elements. Either is
   * absent when the element came (first in the content) or went.
   */
  swapped(container: Element, previous: Element | undefined, next: Element | undefined): void;
  /**
   * The page changed its blocks in place for a thread-only change (CR-632): the line attributes and the
   * identifiers made from a line were renumbered by `lineMap`, the elements of `added` (top-level marker
   * elements) came, the ones that left are gone, and the blocks of `touched` got or lost a marker inside.
   * The records follow: the positions and the keys of every block as they are now, the host's top-level
   * elements as the host counts them. A touched block has no key until the host sends it again.
   */
  followThreadChange(
    container: Element,
    change: { lineMap: readonly LineShift[]; added: readonly Element[]; touched: readonly Element[] },
  ): void;
  /** Replaces the container's content with `html`, keeping unchanged blocks. */
  replace(container: Element, html: string): { kept: number; inserted: number };
  /**
   * Applies a surgical chunk delta: splices only the changed middle elements while keeping prefix
   * and suffix elements untouched in place. Returns `{ ok: false }` if the live DOM does not match
   * the delta's expectations so the caller can fall back cleanly.
   */
  applyDelta(
    container: Element,
    delta: ContentPatchDelta,
  ): { ok: true; freshElements: Element[]; kept: number; inserted: number; change: ContentDelta } | { ok: false };
}

interface Recorded {
  key: string;
  /** The source-position attributes the node carries now, as the host wrote them. */
  position: string;
  /**
   * The text `key` is the hash of, kept only for a block that holds tab or radio identifiers (made
   * from a line): when the page moves the block, the text is renumbered and hashed again. It is never
   * read back from the page, which adds elements to the block and draws in it.
   */
  source?: string;
}

/** True when the text may hold an identifier made from a line (`myst-tab-<line>-<n>`, `myst-radio-<line>`). */
const mayHoldLineIdentifier = (text: string): boolean => text.includes("myst-tab") || text.includes("myst-radio-");

const recordedOf = (keyText: string, position: string): Recorded =>
  mayHoldLineIdentifier(keyText)
    ? { key: hashKey(keyText), position, source: keyText }
    : { key: hashKey(keyText), position };

/** The elements of a block that carry a source-position attribute, in document order. */
function positionedElements(element: Element, found: Element[] = []): Element[] {
  if (SOURCE_POSITION_ATTRIBUTES.some((name) => element.getAttribute(name) !== null)) found.push(element);
  for (const child of Array.from(element.children ?? [])) positionedElements(child, found);
  return found;
}

const namesOf = (element: Element): string =>
  SOURCE_POSITION_ATTRIBUTES.filter((name) => element.getAttribute(name) !== null).join(" ");

const signatureOf = (elements: readonly Element[]): string => elements.map((element) =>
  SOURCE_POSITION_ATTRIBUTES.flatMap((name) => {
    const value = element.getAttribute(name);
    return value === null ? [] : [` ${name}="${value}"`];
  }).sort().join("")).join("\n");

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * Writes the source positions of `fresh` onto `kept` (their keys are equal: the host sent the same
 * elements). `sent` is what the host last wrote into `kept`. The page may add elements anywhere in a
 * block, so the elements are paired among those that carry a position, never by child index; when
 * those no longer say what the host wrote, nothing is written and the caller rebuilds the block.
 */
function copyPositions(kept: Element, fresh: Element, sent: string): boolean {
  const targets = positionedElements(kept);
  const origins = positionedElements(fresh);
  if (signatureOf(targets) !== sent || targets.length !== origins.length
    || targets.some((target, index) => namesOf(target) !== namesOf(origins[index] as Element))) return false;
  targets.forEach((target, index) => {
    for (const name of SOURCE_POSITION_ATTRIBUTES) {
      const value = (origins[index] as Element).getAttribute(name);
      if (value !== null && target.getAttribute(name) !== value) target.setAttribute(name, value);
    }
  });
  return true;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-043
/**
 * Makes `nodes` the children of the container. Only a node that goes, comes or changes place is
 * touched: one that stays where it is keeps its computed styles, its focus and its scroll.
 */
function showChildren(container: Element, nodes: readonly Node[]): void {
  const wanted = new Set(nodes);
  for (const child of Array.from(container.childNodes)) {
    if (!wanted.has(child)) container.removeChild(child);
  }
  nodes.forEach((node, index) => {
    const there = container.childNodes[index];
    if (there !== node) container.insertBefore(node, there ?? null);
  });
}

const isInsertPoint = (node: Node | undefined): node is Element =>
  node !== undefined && node.nodeType === 1
  && String((node as Element).className ?? "").split(" ").includes(INSERT_POINT_CLASS);

const LINE_SHIFT_ATTRIBUTES = SOURCE_POSITION_ATTRIBUTES.filter(
  (name) => name !== "data-sphinx-preview-block" && name !== "data-okf-frontmatter-end-line",
);
const BLOCK_ID_VALUE = /^source-block-(\d+)$/u;
const SHIFT_POSITION_ATTR_IN_SIG =
  / (data-(?:line|end-line|sphinx-source-line|sphinx-source-end-line|okf-line|okf-end-line|okf-marker-line|okf-marker-end-line|okf-label-line|okf-definition-line|okf-footnote-line|okf-picture-line|okf-picture-end-line|myst-checkbox-line|myst-radio-line))="(\d+)"/gu;
const SHIFT_BLOCK_ATTR_IN_SIG = / data-sphinx-preview-block="source-block-(\d+)"/gu;

function shiftRecordedPosition(position: string, lineDelta: number, blockDelta: number): string {
  if (position === "" || (lineDelta === 0 && blockDelta === 0)) return position;
  let shifted = position;
  if (lineDelta !== 0) {
    shifted = shifted.replace(SHIFT_POSITION_ATTR_IN_SIG, (_m, attr: string, val: string) =>
      ` ${attr}="${Number(val) + lineDelta}"`);
  }
  if (blockDelta !== 0) {
    shifted = shifted.replace(SHIFT_BLOCK_ATTR_IN_SIG, (_m, val: string) =>
      ` data-sphinx-preview-block="source-block-${Number(val) + blockDelta}"`);
  }
  return shifted;
}

// @implements_req SwRS-MDOKFSTUDIO-MDEXT-005
/**
 * The key of a block the page renumbered by `lineDelta`: the key the host's HTML for the block has at
 * its new lines. It is made from the text the old key was made from, its identifiers renumbered as the
 * page just did, so that a later patch which carries the block at its new lines keeps the node, and
 * one which carries it with its former identifiers rebuilds it.
 */
function shiftRecordedKey(recorded: Recorded, lineDelta: number): void {
  if (lineDelta === 0 || recorded.source === undefined) return;
  const source = shiftAttributes(recorded.source, { lines: lineDelta });
  if (source === recorded.source) return;
  recorded.source = source;
  recorded.key = hashKey(source);
}

// @implements_req SwRS-MDOKFSTUDIO-MDEXT-005
function shiftSubtreePositions(root: Element, lineDelta: number, blockDelta: number): void {
  const stack: Element[] = [root];
  while (stack.length > 0) {
    const el = stack.pop()!;
    if (lineDelta !== 0) {
      for (let i = 0; i < LINE_SHIFT_ATTRIBUTES.length; i += 1) {
        const name = LINE_SHIFT_ATTRIBUTES[i]!;
        const raw = el.getAttribute(name);
        if (raw !== null && /^\d+$/u.test(raw)) {
          el.setAttribute(name, String(Number(raw) + lineDelta));
        }
      }
      // The identifiers made from a line, and the attributes that list them (the `aria-owns` of a radio
      // group): the same attributes `shiftAttributes` renumbers in the text a key is made from.
      for (const attr of IDENTIFIER_ATTRIBUTES) {
        const raw = el.getAttribute(attr);
        if (raw === null) continue;
        const next = shiftIdentifierList(raw, lineDelta);
        if (next !== raw) el.setAttribute(attr, next);
      }
    }
    if (blockDelta !== 0) {
      const block = el.getAttribute("data-sphinx-preview-block");
      if (block !== null) {
        const match = BLOCK_ID_VALUE.exec(block);
        if (match) el.setAttribute("data-sphinx-preview-block", `source-block-${Number(match[1]) + blockDelta}`);
      }
    }
    const children = el.children;
    if (children) {
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i]!);
      }
    }
  }
}

export function installContentMorph(
  document: Document,
  planKeyedMorph: (current: readonly (string | undefined)[], incoming: readonly (string | undefined)[]) => number[],
  morphKeyFn: (html: string) => string = (html) => html,
): ContentMorph {
  const sources = new WeakMap<Node, Recorded>();
  const invalidated = new WeakSet<Node>();
  let hostElements: Element[] = [];
  let hostContainer: Element | undefined;

  // Combined single-pass key + position extraction when using the standard `morphKey`.
  const useCombinedDescribe = morphKeyFn === morphKey;
  const describe = (html: string): Recorded => {
    if (!useCombinedDescribe) {
      return recordedOf(morphKeyFn(html), positionSignature(html));
    }
    if (html.indexOf(" data-") < 0) {
      return recordedOf(morphKey(html), "");
    }
    const found: string[] = [];
    let stripped = html.replace(TAG_PATTERN, (tag) => {
      const own = tag.match(POSITION_ATTRIBUTE_PATTERN);
      if (!own) return tag;
      found.push(own.sort().join(""));
      return tag.replace(POSITION_ATTRIBUTE_PATTERN, "");
    });
    if (stripped.indexOf(' title="') >= 0) {
      stripped = stripped.replace(/<a(\s[^>]*)?>/gu, (tag: string, attributes: string | undefined) => {
        if (!attributes) return tag;
        const href = / href="([^"]*)"/u.exec(attributes);
        const title = / title="([^"]*)"/u.exec(attributes);
        if (!href || !title || href[1] !== title[1]) return tag;
        return "<a" + attributes.replace(title[0], "") + ">";
      });
    }
    return recordedOf(stripped, found.join("\n"));
  };

  const record = (container: Element): void => {
    const kids = Array.from(container.children ?? []);
    hostContainer = container;
    hostElements = kids;
    kids.forEach((child) => {
      if (typeof child.outerHTML === "string") sources.set(child, describe(child.outerHTML));
    });
  };
  return {
    record,
    // @implements_req SwRS-MDOKFSTUDIO-WORK-015
    followThreadChange(container, { lineMap, added, touched }) {
      if (hostContainer !== container) return;
      const known = new Set<Node>(hostElements);
      const marked = new Set<Node>(added);
      // The host's elements are the ones it sent and the markers it would send: not the page's own bars.
      const next = Array.from(container.children ?? []).filter((child) => known.has(child) || marked.has(child));
      for (const element of next) {
        if (marked.has(element)) {
          if (typeof element.outerHTML === "string") sources.set(element, describe(element.outerHTML));
          continue;
        }
        const recorded = sources.get(element);
        if (!recorded) continue;
        recorded.position = renumberedPosition(recorded.position, lineMap);
        if (recorded.source !== undefined) {
          const source = renumberedSource(recorded.source, lineMap);
          if (source === undefined) {
            sources.delete(element);
            continue;
          }
          if (source !== recorded.source) {
            recorded.source = source;
            recorded.key = hashKey(source);
          }
        }
        if (element.getAttribute("data-okf-blank-runs") !== null && typeof element.outerHTML === "string") {
          sources.set(element, describe(element.outerHTML));
        }
      }
      // A block the page wrote a marker into (or took one out of) is no longer the host's html of it.
      for (const block of touched) if (!marked.has(block)) sources.delete(block);
      hostElements = next;
    },
    // @implements_req SwRS-MDOKFSTUDIO-WORK-015
    swapped(container, previous, next) {
      const at = previous ? hostElements.indexOf(previous) : 0;
      if (hostContainer !== container || at < 0) return;
      hostElements = [...hostElements.slice(0, at), ...(next ? [next] : []), ...hostElements.slice(at + (previous ? 1 : 0))];
    },
    // @implements_req SwRS-MDOKFSTUDIO-WORK-015
    invalidate(node) {
      // Only the top-level blocks are recorded: the first ancestor with a record is the block.
      for (let current: Node | null = node; current; current = current.parentNode) {
        if (sources.delete(current)) {
          invalidated.add(current);
          return;
        }
      }
    },
    replace(container, html) {
      const template = typeof document.createElement === "function" ? document.createElement("template") : undefined;
      if (!template || !("content" in template) || typeof container.replaceChildren !== "function") {
        container.innerHTML = html;
        record(container);
        return { kept: 0, inserted: container.children?.length ?? 0 };
      }
      template.innerHTML = html;
      const incoming = Array.from(template.content.childNodes);
      const current = Array.from(container.childNodes);
      const described = incoming.map((node) => node.nodeType === 1 ? describe((node as Element).outerHTML) : undefined);
      const plan = planKeyedMorph(current.map((node) => sources.get(node)?.key), described.map((entry) => entry?.key));
      let kept = 0;
      let fresh = 0;
      const nodes: Node[] = [];
      const nextHostElements: Element[] = [];
      incoming.forEach((node, index) => {
        const keep = plan[index] ?? -1;
        const entry = described[index];
        const old = keep < 0 ? undefined : current[keep] as Node;
        const recorded = old ? sources.get(old) : undefined;
        // Only a moved block (a line was inserted above it) needs its attributes written again.
        const moved = entry && recorded && recorded.position !== entry.position;
        if (!old || (moved && !copyPositions(old as Element, node as Element, recorded.position))) {
          if (entry) sources.set(node, entry);
          fresh += 1;
          nodes.push(node);
          if (node.nodeType === 1) nextHostElements.push(node as Element);
          return;
        }
        kept += 1;
        if (moved) recorded.position = entry.position;
        nodes.push(old);
        if (old.nodeType === 1) nextHostElements.push(old as Element);
        // The insertion bars of edit mode follow the kept block they were made for.
        const after = current[keep + 1];
        if (isInsertPoint(after) && sources.get(after) === undefined) nodes.push(after);
      });
      showChildren(container, nodes);
      hostContainer = container;
      hostElements = nextHostElements;
      return { kept, inserted: fresh };
    },
    applyDelta(container, delta) {
      const template = typeof document.createElement === "function" ? document.createElement("template") : undefined;
      if (!template || !("content" in template) || typeof container.insertBefore !== "function") {
        return { ok: false };
      }
      if (hostContainer !== container || hostElements.length === 0) return { ok: false };
      const last = hostElements[hostElements.length - 1]!;
      const hasBlankRuns = last.getAttribute("data-okf-blank-runs") !== null;
      const contentCount = hasBlankRuns ? hostElements.length - 1 : hostElements.length;
      if (contentCount !== delta.previousElements) return { ok: false };
      if (delta.blankRuns !== undefined && !hasBlankRuns) return { ok: false };

      const prefixEnd = delta.prefixElements;
      const suffixStart = contentCount - delta.suffixElements;
      if (prefixEnd < 0 || suffixStart < prefixEnd || suffixStart > contentCount) return { ok: false };

      // Verify every kept prefix/suffix element is still a direct child of `container` and not invalidated.
      for (let i = 0; i < prefixEnd; i += 1) {
        const el = hostElements[i]!;
        if (el.parentNode !== container || invalidated.has(el)) return { ok: false };
      }
      for (let i = suffixStart; i < contentCount; i += 1) {
        const el = hostElements[i]!;
        if (el.parentNode !== container || invalidated.has(el)) return { ok: false };
      }
      if (hasBlankRuns && last.parentNode !== container) return { ok: false };
      // Verify the first removed element (when any) is still a direct child so range removal is exact.
      if (prefixEnd < suffixStart && hostElements[prefixEnd]!.parentNode !== container) return { ok: false };

      const endAnchor: Node | null = suffixStart < contentCount
        ? hostElements[suffixStart]!
        : (hasBlankRuns ? last : null);

      // Parse the incoming chunk(s) and pair their elements with the old middle ones by key, as `replace`
      // does: an unchanged block keeps its node and what the page did to it, only the others are inserted.
      template.innerHTML = delta.replaceHtml;
      const incoming = Array.from(template.content.children ?? []);
      const described = incoming.map((child) => typeof child.outerHTML === "string" ? describe(child.outerHTML) : undefined);
      const oldMiddle = hostElements.slice(prefixEnd, suffixStart);
      const plan = planKeyedMorph(
        oldMiddle.map((element) => sources.get(element)?.key),
        described.map((entry) => entry?.key),
      );
      const freshElements: Element[] = [];
      const movedElements: Element[] = [];
      const removedElements: Element[] = [];
      const middle: Element[] = [];
      const ordered: Node[] = [];
      const wanted = new Set<Node>();
      const oldMiddleSet = new Set<Node>(oldMiddle);
      incoming.forEach((child, index) => {
        const keep = plan[index] ?? -1;
        const entry = described[index];
        const old = keep < 0 ? undefined : oldMiddle[keep];
        const recorded = old ? sources.get(old) : undefined;
        const moved = entry && recorded && recorded.position !== entry.position;
        if (!old || !recorded || (moved && !copyPositions(old, child, recorded.position))) {
          if (entry) sources.set(child, entry);
          freshElements.push(child);
          middle.push(child);
          ordered.push(child);
          wanted.add(child);
          return;
        }
        if (moved) {
          recorded.position = entry.position;
          movedElements.push(old);
        }
        middle.push(old);
        ordered.push(old);
        wanted.add(old);
        // The insertion bars of edit mode follow the kept block they were made for.
        const after = old.nextSibling;
        if (isInsertPoint(after ?? undefined) && sources.get(after as Node) === undefined && !oldMiddleSet.has(after as Node)) {
          wanted.add(after as Node);
          ordered.push(after as Node);
        }
      });

      // Remove the old middle range (and any synthetic siblings in it) except what is kept.
      if (prefixEnd < suffixStart) {
        let cursor: Node | null = hostElements[prefixEnd]!;
        while (cursor && cursor !== endAnchor) {
          const nextSibling: Node | null = cursor.nextSibling;
          if (!wanted.has(cursor)) {
            container.removeChild(cursor);
            if (oldMiddleSet.has(cursor)) removedElements.push(cursor as Element);
          }
          cursor = nextSibling;
        }
      }
      // Put the middle in order, from the end: a node already in place is not touched.
      let next: Node | null = endAnchor;
      for (let i = ordered.length - 1; i >= 0; i -= 1) {
        const node = ordered[i]!;
        if (node.parentNode !== container || node.nextSibling !== next) container.insertBefore(node, next);
        next = node;
      }

      // Shift source positions on kept suffix elements only when lines or block indices moved.
      const suffixShifted = delta.suffixLineDelta !== 0 || delta.suffixBlockDelta !== 0;
      if (suffixShifted) {
        for (let i = suffixStart; i < contentCount; i += 1) {
          const el = hostElements[i]!;
          shiftSubtreePositions(el, delta.suffixLineDelta, delta.suffixBlockDelta);
          const recorded = sources.get(el);
          if (recorded) {
            recorded.position = shiftRecordedPosition(recorded.position, delta.suffixLineDelta, delta.suffixBlockDelta);
            shiftRecordedKey(recorded, delta.suffixLineDelta);
          }
        }
      }

      if (delta.blankRuns !== undefined && hasBlankRuns) {
        last.setAttribute("data-okf-blank-runs", delta.blankRuns);
        const recorded = sources.get(last);
        if (recorded && typeof last.outerHTML === "string") {
          sources.set(last, describe(last.outerHTML));
        }
      }

      const before = prefixEnd > 0 ? hostElements[prefixEnd - 1] : undefined;
      const after = suffixStart < contentCount ? hostElements[suffixStart] : undefined;
      const suffix = suffixShifted ? hostElements.slice(suffixStart, contentCount) : [];
      hostElements.splice(prefixEnd, suffixStart - prefixEnd, ...middle);
      return {
        ok: true,
        freshElements,
        kept: prefixEnd + (contentCount - suffixStart) + (middle.length - freshElements.length),
        inserted: freshElements.length,
        change: {
          whole: false,
          added: freshElements,
          removed: removedElements,
          moved: movedElements,
          suffix,
          range: middle,
          neighbours: [...(before ? [before] : []), ...middle, ...(after ? [after] : [])],
          lineDelta: delta.suffixLineDelta,
          ...(before ? { before } : {}),
          ...(after ? { after } : {}),
        },
      };
    },
  };
}
