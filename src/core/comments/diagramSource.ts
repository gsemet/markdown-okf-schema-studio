/**
 * What the listers of the elements of a Mermaid diagram share: the shape of what they give, the
 * source with what Mermaid removes before its grammar blanked, the reading of it at a position and
 * the positions of what was found. One lister per diagram type reads the grammar; a source a lister
 * cannot read gives no element at all, never a guess.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import type { CodePosition } from "./codeTarget";
import { shownLabel, type LabelPlace } from "./diagramLabel";

export type ElementKind = "box" | "arrow" | "subgraph";

export interface DiagramElement {
  element: ElementKind;
  /** The id the source writes: every box has one, a subgraph and an arrow only when it is written. */
  id?: string;
  /** The ids an arrow goes from and to, in the order the source writes them. */
  from?: string;
  to?: string;
  /** The name the drawing is asked for: Mermaid's `data-id`; of a PlantUML element, one of the listing alone. */
  name: string;
  /** The source text of the element, without what the other fields say. */
  text: string;
  /** Of its first and last character: 1-based lines and code point columns. */
  start: CodePosition;
  end: CodePosition;
  /** The code points of the source before its first character. */
  offset: number;
  /** The source a comment on it quotes, where the other fields do not say it. */
  quote?: string;
  /** Its label, where the preview can edit it: none for a subgraph or an arrow without a label. */
  label?: ElementLabel;
}

/** Where the label of an element stands, and the text a reader edits there. */
export interface ElementLabel extends LabelPlace {
  shown: string;
}

/** The elements of one diagram. */
export interface DiagramListing {
  elements: readonly DiagramElement[];
  /** The same elements as the lister gives them: boxes, arrows and subgraphs, each in Mermaid's order. */
  drawn: readonly DiagramElement[];
  /** The code points of the source before `position`; past the end for a position outside it. */
  offsetOf(position: CodePosition): number;
  /** Whether `text`, the stored text of an arrow, is a label: a bare link names no arrow. */
  labelled(text: string): boolean;
}

/** A part of the source: offsets, `to` excluded. */
export type Span = readonly [from: number, to: number];

/** An element before its positions are counted. */
export type Found = Omit<DiagramElement, "text" | "start" | "end" | "offset" | "quote" | "label"> & {
  span: Span;
  quoted?: Span;
  label?: LabelPlace;
};

/** Where the last search of a pattern found it, and from where it was searched. */
export interface Kept {
  from: number;
  at: number;
}

/** Reads a source at a position: every character a lister looks at goes through here. */
export class SourceReader {
  constructor(readonly text: string) {}

  /** What the sticky `pattern` matches at `at`. */
  match(pattern: RegExp, at: number): string | undefined {
    pattern.lastIndex = at;
    return pattern.exec(this.text)?.[0];
  }

  /** The first match of the global `pattern` at or after `at`. */
  search(pattern: RegExp, at: number): { index: number; found: string } | undefined {
    pattern.lastIndex = at;
    const match = pattern.exec(this.text);
    return match ? { index: match.index, found: match[0] } : undefined;
  }

  /** The offset after what the sticky `pattern` matches at `at`, or `at`. */
  after(pattern: RegExp, at: number): number {
    return at + (this.match(pattern, at)?.length ?? 0);
  }

  /** Where the first match of `pattern` at or after `at` stands, kept for the positions before it. */
  next(kept: Kept, pattern: RegExp, at: number): number {
    if (at < kept.from || at > kept.at) {
      kept.from = at;
      kept.at = this.search(pattern, at)?.index ?? this.text.length;
    }
    return kept.at;
  }

  private line: Kept = { from: 1, at: 0 };

  /** Where the line of `at` ends. */
  lineEnd(at: number): number {
    return this.next(this.line, /\n/g, at);
  }

  /**
   * Where a `direction` statement (the global `pattern`) written on the line of `at` ends, else
   * `undefined`: Mermaid takes that line whole, through the line its value stands on, which may be a
   * later one.
   */
  directionEnd(kept: Kept, pattern: RegExp, at: number): number | undefined {
    const index = this.next(kept, pattern, at);
    if (index >= this.lineEnd(at)) return undefined;
    pattern.lastIndex = index;
    pattern.exec(this.text);
    return this.lineEnd(pattern.lastIndex);
  }
}

/**
 * The most arrows of a diagram whose elements are listed. Mermaid draws up to 5,000 (its
 * `maxEdges`), but the elements of that many are too slow to find in the drawing: the page freezes.
 */
export const MAX_ARROWS = 500;

/** Thrown where a source cannot be read. */
export const UNREADABLE = new Error("unreadable diagram");

/** The source with its front matter, directives and comment lines blanked, every offset kept. */
export function masked(source: string): string {
  // One space per UTF-16 unit, so that a pair keeps both its offsets.
  const blank = (part: string): string => part.replace(/[^\n]/g, " ");
  let text = source;
  const lead = /^\s*/u.exec(text)![0];
  const fence = /---[^\S\n]*\n/y;
  fence.lastIndex = lead.length;
  if (fence.test(text)) {
    // The closing line has the indent of the opening one: spaces and tabs, so no escape is needed.
    // The byte order mark of a file is white space to `\s`, and no part of that indent.
    const indent = lead.slice(lead.lastIndexOf("\n") + 1).replace("\uFEFF", "");
    const closing = new RegExp(`\\n${indent}---[^\\S\\n]*(?=\\n|$)`, "gu");
    closing.lastIndex = fence.lastIndex - 1;
    if (closing.test(text)) text = blank(text.slice(0, closing.lastIndex)) + text.slice(closing.lastIndex);
  }
  const parts: string[] = [];
  let at = 0;
  for (let open = text.indexOf("%%{"); open >= 0; open = text.indexOf("%%{", at)) {
    const close = text.indexOf("}%%", open + 3);
    if (close < 0) break;
    parts.push(text.slice(at, open), blank(text.slice(open, close + 3)));
    at = close + 3;
  }
  parts.push(text.slice(at));
  return parts.join("").replace(/^[^\S\n]*%%(?!\{)[^\n]+/gmu, blank);
}

/**
 * {@link masked}, each `#word;` entity made a run of ordinary characters: Mermaid writes one in its
 * place before its grammar reads, so its `#` and `;` end nothing. The flowchart grammar is read as is.
 */
export const maskedEntities = (source: string): string =>
  masked(source).replace(/#\w+;/g, (entity) => "\u00B6".repeat(entity.length));

/** The positions of a source, counted once for all the offsets asked. */
function positions(source: string) {
  const lines = [0];
  const points = new Int32Array(source.length + 1);
  for (let index = 0, count = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    // The second half of a pair adds no character.
    if (!(code >= 0xdc00 && code <= 0xdfff && index > 0 && source.codePointAt(index - 1)! > 0xffff)) count += 1;
    points[index + 1] = count;
    if (code === 10) lines.push(index + 1);
  }
  const lineOf = (offset: number): number => {
    let low = 0;
    let high = lines.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (lines[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  return {
    points,
    at: (offset: number): CodePosition => {
      const line = lineOf(offset);
      return { line: line + 1, column: points[offset]! - points[lines[line]!]! + 1 };
    },
    offsetOf: ({ line, column }: CodePosition): number => {
      const start = lines[line - 1];
      return start === undefined ? points[source.length]! + column : points[start]! + column - 1;
    },
  };
}

/**
 * The elements `list` finds in `source`, in the order the source writes them, with their texts and
 * positions: `undefined` when it cannot read it, or when it finds more than {@link MAX_ARROWS}.
 */
export function listing(
  source: string,
  list: () => Found[],
  labelled: (text: string) => boolean,
): DiagramListing | undefined {
  let found: Found[];
  try {
    found = list();
  } catch (error) {
    if (error === UNREADABLE) return undefined;
    throw error;
  }
  if (found.filter(({ element }) => element === "arrow").length > MAX_ARROWS) return undefined;
  const { points, at, offsetOf } = positions(source);
  const drawn = found.map(({ span: [from, to], quoted, label, ...element }): DiagramElement => {
    const last = to - (to - from > 1 && source.codePointAt(to - 2)! > 0xffff ? 2 : 1);
    const quote = quoted === undefined ? {} : { quote: source.slice(...quoted) };
    // A label on several lines would not fit the one-line field: it is edited in the source.
    const written = label === undefined || source.slice(...label.span).includes("\n")
      ? {}
      : { label: { ...label, shown: shownLabel(source, label, element.id ?? element.name) } };
    return { ...element, ...quote, ...written, text: source.slice(from, to), start: at(from), end: at(last), offset: points[from]! };
  });
  const elements = [...drawn].sort((left, right) => left.offset - right.offset);
  return { elements, drawn, offsetOf, labelled };
}

/** The labels of the arrows of the diagrams other than flowcharts start with their colon. */
export const colonLabel = (text: string): boolean => text.startsWith(":");
