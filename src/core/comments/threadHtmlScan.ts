/**
 * Names places of a rendered page in the terms the page can find in its own DOM (CR 602): for a point
 * of the page's HTML text, the element with a source line that holds it, and where in it (inside its
 * text, or beside it). A small reader of tags and text, deliberately strict: markup it cannot read
 * with certainty (an unbalanced tag, a lone `<`, a self-closing tag of an element that is not void)
 * makes the whole scan answer `undefined`, which a caller takes as "not thread-only". Pure module: no
 * host API, no DOM.
 */

import { NEAR_LENGTH } from "./threadChangeUpdate";

/** Where a marker goes: the facts of {@link MarkerAddition} that name its place. */
export type Placement =
  | { place: "before" | "after" | "last"; line: number; ordinal: number }
  | {
    place: "text";
    line: number;
    ordinal: number;
    offset: number;
    lean: "prev" | "next";
    parent: string;
    near: { before: string; after: string };
  };

/** A point of the HTML text: its index, and whether a block element goes there (else an inline one). */
export interface ScanPoint {
  at: number;
  block: boolean;
  /** A block point at the very end of the page, whose line break the renderer wrote before it. */
  last?: boolean;
}

export const VOID = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);
export const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);
const FOREIGN = new Set(["svg", "math"]);
const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/uy;
const LINE_ATTRIBUTE = /\sdata-line\s*=\s*(?:"([^"]*)"|'([^']*)')/u;
export const LINE_VALUE = /^[1-9]\d{0,8}$/u;
const ENTITY = /&(?:#x([0-9a-fA-F]{1,6})|#(\d{1,7})|([A-Za-z][A-Za-z0-9]{1,31}));/gu;
const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export interface Token {
  type: "text" | "open" | "close" | "void" | "other";
  start: number;
  end: number;
  name?: string;
  /** The value of `data-line` of an opening tag. */
  line?: string;
  frame?: Frame;
}

/** One element of the page, from its opening tag. */
interface Frame {
  name: string;
  line: string | undefined;
  ordinal: number;
  charsAtOpen: number;
  /** The points inside the text of this element still waiting for the end of the text after them. */
  pending: Array<{ index: number; chars: number }>;
}

/** The text a run of HTML text shows: the entities decoded (an unknown name counts as one character). */
export function decode(text: string): string {
  return text.replace(ENTITY, (_, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
    if (name !== undefined) return NAMED[name.toLowerCase()] ?? "�";
    const code = hex !== undefined ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "�";
  });
}

/** The tokens of `html`, or `undefined` for markup this reader does not take. */
export function tokenize(html: string): Token[] | undefined {
  const tokens: Token[] = [];
  const foreign: string[] = [];
  let lower: string | undefined;
  let index = 0;
  while (index < html.length) {
    if (html[index] !== "<") {
      const next = html.indexOf("<", index);
      const end = next < 0 ? html.length : next;
      tokens.push({ type: "text", start: index, end });
      index = end;
      continue;
    }
    TAG.lastIndex = index;
    const found = TAG.exec(html);
    if (!found) return undefined;
    const end = index + found[0].length;
    if (found[2] === undefined) {
      tokens.push({ type: "other", start: index, end });
      index = end;
      continue;
    }
    const name = found[2].toLowerCase();
    const attributes = found[3] ?? "";
    if (found[1]) {
      if (FOREIGN.has(name)) foreign.pop();
      tokens.push({ type: "close", start: index, end, name });
      index = end;
      continue;
    }
    const lineMatch = LINE_ATTRIBUTE.exec(attributes);
    const line = lineMatch ? lineMatch[1] ?? lineMatch[2] : undefined;
    const selfClosing = attributes.trimEnd().endsWith("/");
    const inForeign = foreign.length > 0;
    if (VOID.has(name) || (selfClosing && (inForeign || FOREIGN.has(name)))) {
      tokens.push({ type: "void", start: index, end, name, ...(line !== undefined ? { line } : {}) });
    } else if (selfClosing) {
      return undefined;
    } else {
      tokens.push({ type: "open", start: index, end, name, ...(line !== undefined ? { line } : {}) });
      if (FOREIGN.has(name)) foreign.push(name);
      if (RAW_TEXT.has(name)) {
        lower ??= html.toLowerCase();
        const close = lower.indexOf(`</${name}`, end);
        if (close < 0) return undefined;
        if (close > end) tokens.push({ type: "text", start: end, end: close });
        index = close;
        continue;
      }
    }
    index = end;
  }
  return tokens;
}

/**
 * The place of each of `points` (ascending) in `html`, in the terms of the page; `undefined` when the
 * markup is not read or a point has no such place. A point between two tags is named beside the
 * element with a line that starts or ends there when `block`; every other point must touch text.
 */
export function placePoints(html: string, points: readonly ScanPoint[]): Placement[] | undefined {
  const tokens = tokenize(html);
  if (!tokens) return undefined;
  const counts = new Map<string, number>();
  const stack: Frame[] = [];
  const placed: Placement[] = new Array<Placement>(points.length);
  let text = "";
  let next = 0;
  const holder = (): Frame | undefined => {
    for (let index = stack.length - 1; index >= 0; index -= 1) if (stack[index]!.line !== undefined) return stack[index];
    return undefined;
  };
  const lineOf = (value: string | undefined): string | undefined => value !== undefined && LINE_VALUE.test(value) ? value : undefined;
  const at = (point: ScanPoint, index: number): Placement | undefined => {
    const before = tokens[index - 1];
    const after = tokens[index];
    const before2 = tokens[index - 2];
    if (point.last) {
      const frame = !after && (before?.type === "close" || before?.type === "void") ? before.frame : undefined;
      return frame?.line !== undefined && lineOf(frame.line) && stack.length === 0
        ? { place: "last", line: Number(frame.line), ordinal: frame.ordinal }
        : undefined;
    }
    if (point.block) {
      const next = lineOf(after?.line);
      if ((after?.type === "open" || after?.type === "void") && next !== undefined) {
        return { place: "before", line: Number(next), ordinal: counts.get(next) ?? 0 };
      }
      const frame = before2?.type === "close" || before2?.type === "void" ? before2.frame : undefined;
      if (before?.type === "text" && html.slice(before.start, before.end) === "\n" && frame?.line !== undefined && lineOf(frame.line)) {
        return { place: "after", line: Number(frame.line), ordinal: frame.ordinal };
      }
    }
    const home = holder();
    const parent = stack[stack.length - 1];
    if (!home || !parent || !lineOf(home.line)) return undefined;
    const lean = before?.type === "text" ? "prev" : after?.type === "text" ? "next" : undefined;
    if (!lean) return undefined;
    return {
      place: "text", line: Number(home.line), ordinal: home.ordinal, offset: text.length - home.charsAtOpen, lean,
      parent: parent.name, near: { before: "", after: "" },
    };
  };
  const settle = (frame: Frame, length: number): void => {
    for (const { index, chars } of frame.pending) {
      const place = placed[index] as Extract<Placement, { place: "text" }>;
      place.near = {
        before: text.slice(Math.max(frame.charsAtOpen, chars - NEAR_LENGTH), chars),
        after: text.slice(chars, Math.min(chars + NEAR_LENGTH, length)),
      };
    }
    frame.pending = [];
  };
  for (let index = 0; index <= tokens.length; index += 1) {
    const token = tokens[index];
    const start = token ? token.start : html.length;
    for (; next < points.length && points[next]!.at === start; next += 1) {
      const place = at(points[next]!, index);
      if (!place) return undefined;
      placed[next] = place;
      if (place.place === "text") holder()!.pending.push({ index: next, chars: text.length });
    }
    if (!token) break;
    if (token.type === "text") {
      const raw = html.slice(token.start, token.end);
      for (; next < points.length && points[next]!.at < token.end; next += 1) {
        const cut = points[next]!.at - token.start;
        const home = holder();
        const parent = stack[stack.length - 1];
        if (cut <= 0 || !home || !parent || !lineOf(home.line)) return undefined;
        const head = decode(raw.slice(0, cut));
        if (head + decode(raw.slice(cut)) !== decode(raw)) return undefined;
        placed[next] = {
          place: "text", line: Number(home.line), ordinal: home.ordinal, offset: text.length + head.length - home.charsAtOpen,
          lean: "next", parent: parent.name, near: { before: "", after: "" },
        };
        home.pending.push({ index: next, chars: text.length + head.length });
      }
      text += decode(raw);
      continue;
    }
    if (next < points.length && points[next]!.at < token.end) return undefined;
    if (token.type === "other") continue;
    if (token.type === "close") {
      const frame = stack.pop();
      if (!frame || frame.name !== token.name) return undefined;
      settle(frame, text.length);
      token.frame = frame;
      continue;
    }
    const line = lineOf(token.line);
    const ordinal = line !== undefined ? counts.get(line) ?? 0 : 0;
    if (line !== undefined) counts.set(line, ordinal + 1);
    const frame: Frame = { name: token.name!, line, ordinal, charsAtOpen: text.length, pending: [] };
    token.frame = frame;
    if (token.type === "open") stack.push(frame);
  }
  return next === points.length && stack.length === 0 ? placed : undefined;
}
