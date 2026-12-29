/**
 * Reads one edge of a selection of the rendered page into a {@link RawCopyEdge}: the mapped
 * elements around it, the rendered text of the innermost one and the edge's place in that text.
 * The tree is read through an adapter, so the page's live DOM and the unit tests' parsed HTML share
 * these rules. Pure module: no DOM and no host API.
 */

import type { ChromeProbe } from "../export/chromeMarks";
import type { RawCopyEdge } from "./rawCopy";
import type { RawCopyFrame } from "./rawCopyEdges";
import { isAtomicBlock, isAtomicInline, isContainerTitle, RAW_COPY_PLACEHOLDER } from "./rawCopyKinds";

/** How to read a tree of nodes (`N`): a DOM `Node`, a parse5 node. */
export interface RawCopyTreeAdapter<N> {
  isText(node: N): boolean;
  /** The text of a text node. */
  data(node: N): string;
  /** The lower-case tag name of an element. */
  tagName(node: N): string;
  hasClass(node: N, name: string): boolean;
  attributeNames(node: N): readonly string[];
  attribute(node: N, name: string): string | null;
  parent(node: N): N | undefined;
  children(node: N): readonly N[];
}

/** A boundary point of a selection: a text offset, or the index of a child in an element. */
export interface RawCopyPoint<N> {
  node: N;
  offset: number;
}

type Side = "start" | "end";

/** A subtree as one text, with where each of its texts and whole constructs stands in it. */
interface Reading<N> {
  text: string;
  places: { node: N; start: number; length: number }[];
  /** The offset in `text` of the point that was asked for, when the subtree holds it. */
  offset?: number;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-059
/**
 * Reads a tree for one selection: the content container and what counts as chrome inside it. Nothing
 * is read up front: each question walks from the point, or from an end of the content, to its answer,
 * so the cost does not grow with the page around the selection.
 */
export class RawCopyTree<N> {
  constructor(
    private readonly tree: RawCopyTreeAdapter<N>,
    private readonly content: N,
    private readonly chrome: (probe: ChromeProbe) => boolean,
  ) {}

  private probe(node: N): ChromeProbe {
    const { tree } = this;
    return {
      tagName: tree.tagName(node),
      hasClass: (name) => tree.hasClass(node, name),
      attributeNames: () => tree.attributeNames(node),
    };
  }

  /** Chrome of the page, and the link of a footnote back to its reference, which the source does not write. */
  private isChrome(node: N): boolean {
    return !this.tree.isText(node) && (this.chrome(this.probe(node))
      || (this.tree.tagName(node) === "a" && this.tree.attribute(node, "data-footnote-backref") !== null));
  }

  /** The outermost chrome element holding `node` (or `node` itself), if any. */
  private chromeAncestor(node: N): N | undefined {
    let found: N | undefined;
    for (let current: N | undefined = node; current !== undefined && current !== this.content; current = this.tree.parent(current)) {
      if (this.isChrome(current)) found = current;
    }
    return found;
  }

  /** A place an edge can stand on: a text, or an inline construct copied whole. */
  private isPlace(node: N): boolean {
    return this.tree.isText(node) ? /\S/u.test(this.tree.data(node)) : isAtomicInline(this.probe(node));
  }

  /** The first (start side) or last (end side) place of a subtree in document order; chrome holds none. */
  private placeIn(node: N, side: Side): N | undefined {
    if (node !== this.content && this.isChrome(node)) return undefined;
    if (side === "start" && this.isPlace(node)) return node;
    const found = this.firstPlace(this.tree.children(node), side);
    if (found !== undefined) return found;
    return side === "end" && this.isPlace(node) ? node : undefined;
  }

  /** The place met first among sibling subtrees, read forwards (start side) or backwards (end side). */
  private firstPlace(nodes: readonly N[], side: Side): N | undefined {
    for (let at = 0; at < nodes.length; at += 1) {
      const found = this.placeIn(nodes[side === "start" ? at : nodes.length - 1 - at]!, side);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** The first place at or after an element point (start side), or the last one before it (end side). */
  private placeFrom({ node, offset }: RawCopyPoint<N>, side: Side): N | undefined {
    const children = this.tree.children(node);
    let found = this.firstPlace(side === "start" ? children.slice(offset) : children.slice(0, offset), side);
    for (let current = node; found === undefined; ) {
      // Going back, an element comes before what it holds: it is met once its children are passed.
      if (side === "end" && this.isPlace(current)) return current;
      const parent = current === this.content ? undefined : this.tree.parent(current);
      if (parent === undefined) return undefined;
      const siblings = this.tree.children(parent);
      const index = siblings.indexOf(current);
      found = this.firstPlace(side === "start" ? siblings.slice(index + 1) : siblings.slice(0, index), side);
      current = parent;
    }
    return found;
  }

  /** The mapped elements around a node, outermost first. */
  private frameElements(node: N): N[] {
    const chain: N[] = [];
    for (let current: N | undefined = node; current !== undefined && current !== this.content; current = this.tree.parent(current)) {
      if (!this.tree.isText(current) && this.tree.attribute(current, "data-sphinx-source-line") !== null) chain.unshift(current);
    }
    return chain;
  }

  private frameOf(element: N): RawCopyFrame {
    const number = (name: string): number => Number(this.tree.attribute(element, name));
    const line = number("data-sphinx-source-line");
    const written = this.tree.attribute(element, "data-sphinx-source-end-line");
    const frontmatter = this.tree.attribute(element, "data-okf-frontmatter-end-line");
    const endLine = frontmatter !== null ? Number(frontmatter) : written === null ? line : number("data-sphinx-source-end-line");
    return { line, endLine, atomic: isAtomicBlock(this.probe(element)) };
  }

  /** The text point an element point stands for: the first text at or after it (start), the last before it (end). */
  private toText(point: RawCopyPoint<N>, side: Side): RawCopyPoint<N> | undefined {
    if (this.tree.isText(point.node)) return point;
    const text = this.contains(this.content, point.node) ? this.placeFrom(point, side) : undefined;
    if (text === undefined) return undefined;
    if (side === "start") return { node: text, offset: 0 };
    return { node: text, offset: this.tree.isText(text) ? this.tree.data(text).length : this.tree.children(text).length };
  }

  /** The point moved out of chrome: before the chrome element (start) or after it (end). */
  private outOfChrome(point: RawCopyPoint<N>, side: Side): RawCopyPoint<N> {
    const chrome = this.chromeAncestor(point.node);
    const parent = chrome === undefined ? undefined : this.tree.parent(chrome);
    if (chrome === undefined || parent === undefined) return point;
    const index = this.tree.children(parent).indexOf(chrome);
    return { node: parent, offset: side === "start" ? index : index + 1 };
  }

  /** True when a mapped element is the node or lies in it. */
  private holdsMapped(node: N): boolean {
    if (this.tree.isText(node)) return false;
    return this.tree.attribute(node, "data-sphinx-source-line") !== null
      || this.tree.children(node).some((child) => this.holdsMapped(child));
  }

  /** True when a mapped element lies wholly before (start side) or after (end side) a point. */
  private mappedBeyond(point: RawCopyPoint<N>, side: Side): boolean {
    const { node, offset } = point;
    if (!this.contains(this.content, node)) return false;
    const holds = (nodes: readonly N[]): boolean => nodes.some((one) => this.holdsMapped(one));
    if (!this.tree.isText(node)) {
      const children = this.tree.children(node);
      // Past the last child, the whole element lies before the point.
      if (offset >= children.length) {
        if (side === "start" && this.holdsMapped(node)) return true;
      } else if (holds(side === "start" ? children.slice(0, offset) : children.slice(offset))) return true;
    }
    for (let current = node; current !== this.content; ) {
      const parent = this.tree.parent(current)!;
      const siblings = this.tree.children(parent);
      const index = siblings.indexOf(current);
      if (holds(side === "start" ? siblings.slice(0, index) : siblings.slice(index + 1))) return true;
      current = parent;
    }
    return false;
  }

  /** The rendered text of a frame (chrome and titles left out, an atomic inline construct as one placeholder) and a point's offset in it. */
  private textOf(frame: N, point: RawCopyPoint<N>, side: Side): { text: string; offset: number } {
    let text = "";
    let offset = 0;
    const visit = (node: N): void => {
      if (this.tree.isText(node)) {
        if (node === point.node) offset = text.length + point.offset;
        text += this.tree.data(node);
        return;
      }
      if (this.isChrome(node) || (node !== frame && isContainerTitle(this.probe(node)))) return;
      if (node !== frame && isAtomicInline(this.probe(node))) {
        const inside = node === point.node || this.contains(node, point.node);
        offset = inside && side === "start" ? text.length : offset;
        text += RAW_COPY_PLACEHOLDER;
        offset = inside && side === "end" ? text.length : offset;
        return;
      }
      const children = this.tree.children(node);
      children.forEach((child, index) => {
        if (node === point.node && index === point.offset) offset = text.length;
        visit(child);
      });
      if (node === point.node && point.offset >= children.length) offset = text.length;
    };
    visit(frame);
    return { text, offset };
  }

  private contains(ancestor: N, node: N): boolean {
    for (let current: N | undefined = node; current !== undefined; current = this.tree.parent(current)) {
      if (current === ancestor) return true;
    }
    return false;
  }

  /** The texts of a subtree in order, a construct copied whole as one placeholder, chrome left out. */
  private read(root: N, point?: RawCopyPoint<N>, side: Side = "start"): Reading<N> {
    const read: Reading<N> = { text: "", places: [] };
    const add = (node: N, text: string): void => {
      read.places.push({ node, start: read.text.length, length: text.length });
      read.text += text;
    };
    const mark = (): void => { read.offset = read.text.length; };
    const visit = (node: N): void => {
      if (this.tree.isText(node)) {
        if (node === point?.node) read.offset = read.text.length + point.offset;
        add(node, this.tree.data(node));
        return;
      }
      const chrome = node !== root && this.isChrome(node);
      const whole = node !== root && (isAtomicInline(this.probe(node)) || isAtomicBlock(this.probe(node)));
      if (chrome || whole) {
        const holds = point !== undefined && this.contains(node, point.node);
        if (holds && side === "start") mark();
        if (!chrome) add(node, RAW_COPY_PLACEHOLDER);
        if (holds && side === "end") mark();
        return;
      }
      const children = this.tree.children(node);
      children.forEach((child, index) => {
        if (node === point?.node && index === point.offset) mark();
        visit(child);
      });
      if (node === point?.node && point.offset >= children.length) mark();
    };
    visit(root);
    return read;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-055
  /**
   * The point of the block `to` where `point` stands in `from`, a copy of it whose words may be wrapped
   * in other elements (the current side of a side-by-side card). `undefined` when the two do not read the same.
   */
  counterpart(point: RawCopyPoint<N>, side: Side, from: N, to: N): RawCopyPoint<N> | undefined {
    const whole = (): RawCopyPoint<N> => ({ node: to, offset: side === "start" ? 0 : this.tree.children(to).length });
    // A block copied whole is taken whole, whatever its copy shows of it (a diagram drawn later).
    if (isAtomicBlock(this.probe(to))) return whole();
    const source = this.read(from, point, side);
    const target = this.read(to);
    const { offset } = source;
    if (offset === undefined || source.text !== target.text) return undefined;
    // The start edge stands before the character after it, the end edge after the character before it.
    const place = side === "start"
      ? target.places.find((one) => one.start + one.length > offset) ?? target.places[target.places.length - 1]
      : target.places.find((one) => one.start + one.length >= offset && one.length > 0);
    if (place === undefined) return whole();
    if (this.tree.isText(place.node)) return { node: place.node, offset: offset - place.start };
    const parent = this.tree.parent(place.node)!;
    const index = this.tree.children(parent).indexOf(place.node);
    return { node: parent, offset: offset > place.start ? index + 1 : index };
  }

  /** The edge of a selection at a point; `side` says whether it opens or closes the selection. */
  edge(rawPoint: RawCopyPoint<N>, side: Side): RawCopyEdge {
    const original = this.outOfChrome(rawPoint, side);
    let point: RawCopyPoint<N> | undefined = original;
    let elements = this.frameElements(point.node);
    if (elements.length === 0 && !this.mappedBeyond(original, side)) {
      return { frames: [], clamp: side, text: "", offset: 0 };
    }
    point = this.toText(original, side);
    elements = point === undefined ? [] : this.frameElements(point.node);
    // No text on the edge's side of the point: the selection is empty there (start after the end).
    if (point === undefined) return { frames: [], clamp: side === "start" ? "end" : "start", text: "", offset: 0 };
    if (elements.length === 0) return { frames: [], text: "", offset: 0 };
    const frames = elements.map((element) => this.frameOf(element));
    const innermost = elements[elements.length - 1]!;
    // A real Select all ends in the first and last text nodes, not in the container: it is the document's own side.
    const extreme = this.atExtreme(point, side) ? { extreme: true } : {};
    if (frames.some((frame) => frame.atomic)) return { frames, ...extreme, text: "", offset: 0 };
    const title = this.titleOf(point.node, innermost);
    if (title !== undefined) {
      return { frames, opening: true, ...extreme, ...this.titleEdge(title, point, side), text: "", offset: 0 };
    }
    return { frames, ...extreme, ...this.textOf(innermost, point, side) };
  }

  /** The nodes from the content down to a node of it. */
  private pathOf(node: N): N[] {
    const path = [node];
    for (let current = node; current !== this.content; ) {
      current = this.tree.parent(current)!;
      path.unshift(current);
    }
    return path;
  }

  /** True when `first` comes before `second` in document order (both in the content; an element precedes what it holds). */
  private precedes(first: N, second: N): boolean {
    const mine = this.pathOf(first);
    const theirs = this.pathOf(second);
    let depth = 1;
    while (depth < mine.length && mine[depth] === theirs[depth]) depth += 1;
    if (depth === mine.length) return first !== second;
    if (depth === theirs.length) return false;
    const siblings = this.tree.children(mine[depth - 1]!);
    return siblings.indexOf(mine[depth]!) < siblings.indexOf(theirs[depth]!);
  }

  /** True when nothing but chrome and whitespace lies before (start side) or after (end side) a text point. */
  private atExtreme(point: RawCopyPoint<N>, side: Side): boolean {
    const edgeText = this.placeIn(this.content, side);
    if (edgeText === undefined) return false;
    const { node, offset } = point;
    if (node === edgeText && this.tree.isText(node)) {
      const data = this.tree.data(node);
      return (side === "start" ? data.slice(0, offset) : data.slice(offset)).trim() === "";
    }
    if (!this.contains(this.content, node)) return false;
    return side === "start"
      ? this.precedes(node, edgeText)
      : this.precedes(edgeText, node) && !this.contains(edgeText, node);
  }

  /** The title element that holds a node inside a frame, if any. */
  private titleOf(node: N, frame: N): N | undefined {
    for (let current: N | undefined = node; current !== undefined && current !== frame; current = this.tree.parent(current)) {
      if (!this.tree.isText(current) && isContainerTitle(this.probe(current))) return current;
    }
    return undefined;
  }

  /** The rendered text of a title and the point's offset in it, for a comment that selects a word of the title. */
  private titleEdge(title: N, point: RawCopyPoint<N>, side: Side): { title?: { text: string; offset: number } } {
    const { text, offset } = this.textOf(title, point, side);
    return text.trim() === "" ? {} : { title: { text, offset } };
  }
}
