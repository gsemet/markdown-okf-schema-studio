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
 */

// @implements_req SwRS-MDOKFSTUDIO-LIFE-069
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
  /** Replaces the container's content with `html`, keeping unchanged blocks. */
  replace(container: Element, html: string): { kept: number; inserted: number };
}

interface Recorded {
  key: string;
  /** The source-position attributes the node carries now, as the host wrote them. */
  position: string;
}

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

// @implements_req SwRS-MDOKFSTUDIO-LIFE-069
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

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-223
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

export function installContentMorph(
  document: Document,
  planKeyedMorph: (current: readonly (string | undefined)[], incoming: readonly (string | undefined)[]) => number[],
  morphKey: (html: string) => string = (html) => html,
): ContentMorph {
  const sources = new WeakMap<Node, Recorded>();
  const describe = (html: string): Recorded => ({ key: hashKey(morphKey(html)), position: positionSignature(html) });
  const record = (container: Element): void => {
    Array.from(container.children ?? []).forEach((child) => {
      if (typeof child.outerHTML === "string") sources.set(child, describe(child.outerHTML));
    });
  };
  return {
    record,
    // @implements_req SwRS-MDOKFSTUDIO-LIFE-069
    invalidate(node) {
      // Only the top-level blocks are recorded: the first ancestor with a record is the block.
      for (let current: Node | null = node; current; current = current.parentNode) {
        if (sources.delete(current)) return;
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
          return;
        }
        kept += 1;
        if (moved) recorded.position = entry.position;
        nodes.push(old);
        // The insertion bars of edit mode follow the kept block they were made for.
        const after = current[keep + 1];
        if (isInsertPoint(after) && sources.get(after) === undefined) nodes.push(after);
      });
      showChildren(container, nodes);
      return { kept, inserted: fresh };
    },
  };
}
