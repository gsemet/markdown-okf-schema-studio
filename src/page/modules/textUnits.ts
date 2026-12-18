import { MARK, MARKER_ELEMENTS, skippedBetweenMarkers } from "./commentPlan";
import { isSvgPicture } from "./imagePictures";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
/**
 * The text of one block as a row of units, the coordinate a dragged passage of a text comment uses
 * (CR 629). A UTF-16 code unit of text is one unit and a picture is one unit, whatever highlights
 * and marker elements stand in the block: the plan (`commentPlan.ts`) counts the same way, over the
 * same elements, so that a passage means the same to the page and to the plan.
 */

/** The elements that are blocks of text of their own: the text of one is not the text of another. */
const BLOCKS = new Set(["P", "LI", "UL", "OL", "DL", "DD", "DT", "BLOCKQUOTE", "TABLE", "TR", "TD", "TH", "PRE", "DIV",
  "H1", "H2", "H3", "H4", "H5", "H6", "DETAILS", "SUMMARY", "FIGURE", "ASIDE", "SECTION", "ARTICLE", "HR"]);

/** The innermost block of text that holds `node`: a mapped block, or a table cell. */
export function textBlockOf(node: Node | null): Element | null {
  for (let element = node && node.nodeType === 1 ? (node as Element) : node?.parentElement ?? null; element;
    element = element.parentElement) {
    const tag = element.tagName.toUpperCase();
    // A table cell is a block of its own though it carries no line: its row does.
    if (tag === "TD" || tag === "TH" || (element.hasAttribute("data-line") && BLOCKS.has(tag))) return element;
  }
  return null;
}

export type Unit =
  | { kind: "text"; node: Text; at: number; own: boolean }
  | { kind: "image"; element: Element; at: number; own: boolean };

const lengthOf = (unit: Unit): number => (unit.kind === "text" ? unit.node.length : 1);

export interface TextUnits {
  units: Unit[];
  /** Every unit of the block, the text of a nested block included. */
  length: number;
  /** The units that are the block's own text: [from, to). */
  own: { from: number; to: number };
  /** The text row: a picture is U+FFFC. */
  text: string;
}

/** The units of `block`, in document order. */
export function textUnits(block: Element): TextUnits {
  const units: Unit[] = [];
  let at = 0;
  let text = "";
  const walk = (parent: Node, own: boolean): void => {
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) {
        const node = child as Text;
        units.push({ kind: "text", node, at, own });
        at += node.length;
        text += node.data;
        continue;
      }
      if (child.nodeType !== 1) continue;
      const element = child as Element;
      if (element.matches(MARKER_ELEMENTS)) continue;
      if (element.tagName.toUpperCase() === "IMG") {
        units.push({ kind: "image", element, at, own });
        at += 1;
        text += "￼";
      } else if (isSvgPicture(element)) {
        continue;
      } else if (element.hasAttribute(MARK) && element.tagName.toUpperCase() === "MARK") {
        walk(element, own);
      } else if (!skippedBetweenMarkers(element)) {
        walk(element, own && !(element.hasAttribute("data-line") && BLOCKS.has(element.tagName.toUpperCase())));
      }
    }
  };
  walk(block, true);
  const mine = units.filter((unit) => unit.own);
  const last = mine[mine.length - 1];
  return { units, length: at, own: { from: mine[0]?.at ?? 0, to: last ? last.at + lengthOf(last) : 0 }, text };
}

/** Where the character or picture at `unit` index `at` is: a point just before it. */
export function pointBefore(found: TextUnits, at: number): { node: Node; offset: number } | undefined {
  const unit = found.units.find((one) => at >= one.at && at < one.at + lengthOf(one));
  if (!unit) return undefined;
  if (unit.kind === "text") return { node: unit.node, offset: at - unit.at };
  const parent = unit.element.parentNode;
  return parent ? { node: parent, offset: Array.prototype.indexOf.call(parent.childNodes, unit.element) } : undefined;
}

/** A point just after the character or picture at index `at`. */
export function pointAfter(found: TextUnits, at: number): { node: Node; offset: number } | undefined {
  const unit = found.units.find((one) => at >= one.at && at < one.at + lengthOf(one));
  if (!unit) return undefined;
  if (unit.kind === "text") return { node: unit.node, offset: at - unit.at + 1 };
  const parent = unit.element.parentNode;
  return parent ? { node: parent, offset: Array.prototype.indexOf.call(parent.childNodes, unit.element) + 1 } : undefined;
}

/** The offset in the row of a point inside `block`: what stands before the point counts. */
export function unitIndexAt(document: Document, block: Element, found: TextUnits, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(block, 0);
  range.setEnd(node, offset);
  let index = 0;
  for (const unit of found.units) {
    if (unit.kind === "text" && unit.node === node) return unit.at + offset;
    const end = unit.kind === "text" ? [unit.node, unit.node.length] as const
      : [unit.element.parentNode!, Array.prototype.indexOf.call(unit.element.parentNode!.childNodes, unit.element) + 1] as const;
    if (range.comparePoint(end[0], end[1]) > 0) break;
    index = unit.at + lengthOf(unit);
  }
  return index;
}

const INVISIBLE = /[\s​-‍⁠﻿￯￼]/u;
/** Whether the character at `at` of the row is a sign the page shows: not a space, a break, a zero-width character or a picture. */
export const visibleAt = (found: TextUnits, at: number): boolean => {
  const code = found.text.codePointAt(at);
  return code !== undefined && !INVISIBLE.test(String.fromCodePoint(code));
};
