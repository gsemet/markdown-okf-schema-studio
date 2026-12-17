/**
 * The marker elements of a thread-only change in the host's record of the page (CR-632): the places
 * the page finds in its DOM for an update (`spotOf` in the page's `threadChange.ts`), found in the
 * pieces of the page's HTML text (the properties table and the chunks, which the page joins by a
 * newline). The record after a comment edits those pieces the way the page edits its DOM, so the next
 * edit plans its delta from a record that is the page. Strict, as the scan that made the update is:
 * markup this reader does not take, a place it does not find or finds otherwise than the page does
 * makes the answer `undefined`, which the caller takes as "the record cannot follow". Pure module: no
 * host API, no DOM.
 */

import { NEAR_LENGTH, type MarkerAddition, type MarkerRemoval } from "./threadChangeUpdate";
import { decode, LINE_VALUE, RAW_TEXT, tokenize, type Token } from "./threadHtmlScan";

/** One edit of a piece: the characters from `start` to `end` become `text`. */
export interface PieceEdit {
  piece: number;
  start: number;
  end: number;
  text: string;
  /** Whether it adds (+1), removes (-1) or does not change a top-level block marker of the content. */
  topElements: number;
}

const ENTITY = /&(?:#x[0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/gu;

/** The marker element as a render of the page writes it, once sanitized. */
function markerElement(tag: "span" | "div", side: "start" | "end", id: string): string {
  return `<${tag} hidden="" data-okf-comment-${side}="${id}"></${tag}>`;
}

/** The place in the raw text `raw` of the character `chars` of its decoded text. */
function rawIndexOf(raw: string, chars: number): number | undefined {
  if (chars === 0) return 0;
  let decoded = 0;
  let from = 0;
  ENTITY.lastIndex = 0;
  for (let found = ENTITY.exec(raw); found; found = ENTITY.exec(raw)) {
    const plain = found.index - from;
    if (decoded + plain >= chars) break;
    decoded += plain;
    const length = decode(found[0]).length;
    if (chars < decoded + length) return undefined;
    decoded += length;
    from = found.index + found[0].length;
    if (decoded === chars) return from;
  }
  return from + (chars - decoded);
}

interface Holder {
  piece: number;
  tokens: Token[];
  open: number;
  close: number;
  depth: number;
}

/** The elements of the pieces that hold the lines in `wanted`: the `ordinal`-th with the line, by `line:ordinal`. */
function holdersOf(pieces: readonly string[], wanted: ReadonlySet<string>): Map<string, Holder> | undefined {
  const lines = new Set<string>();
  for (const key of wanted) lines.add(key.slice(0, key.indexOf(":")));
  const found = new Map<string, Holder>();
  const counts = new Map<string, number>();
  for (let piece = 0; piece < pieces.length; piece += 1) {
    const html = pieces[piece]!;
    let holds = false;
    for (const line of lines) {
      if (html.includes(`data-line="${line}"`)) {
        holds = true;
        break;
      }
    }
    if (!holds) continue;
    const tokens = tokenize(html);
    if (!tokens) return undefined;
    const stack: Array<string | undefined> = [];
    tokens.forEach((token, index) => {
      if (token.type === "close") {
        const key = stack.pop();
        if (key !== undefined) found.get(key)!.close = index;
        return;
      }
      if (token.type !== "open" && token.type !== "void") return;
      let key: string | undefined;
      if (token.line !== undefined && LINE_VALUE.test(token.line)) {
        const ordinal = counts.get(token.line) ?? 0;
        counts.set(token.line, ordinal + 1);
        const candidate = `${token.line}:${ordinal}`;
        if (wanted.has(candidate)) {
          key = candidate;
          found.set(candidate, { piece, tokens, open: index, close: token.type === "void" ? index : -1, depth: stack.length });
        }
      }
      if (token.type === "open") stack.push(key);
    });
  }
  return found;
}

/** The raw text of a token of `tokens`, which is a text one, in `html`. */
const rawOf = (html: string, token: Token): string => html.slice(token.start, token.end);

/** The edit of the piece for one addition, or `undefined` when the record does not hold what the host saw. */
function additionEdit(
  pieces: readonly string[],
  holder: Holder,
  addition: MarkerAddition,
  lastPiece: number,
): PieceEdit | undefined {
  const { tokens, piece, open, close, depth } = holder;
  const html = pieces[piece]!;
  if (close < 0) return undefined;
  const marker = markerElement(addition.tag, addition.side, addition.id);
  const block = addition.tag === "div";
  const top = block && depth === 0 ? 1 : 0;
  if (addition.place === "before") {
    return { piece, start: tokens[open]!.start, end: tokens[open]!.start, text: marker + (addition.gap ? "\n" : ""), topElements: top };
  }
  if (addition.place === "last") {
    if (addition.gap || depth !== 0 || piece !== lastPiece || close !== tokens.length - 1) return undefined;
    return { piece, start: html.length, end: html.length, text: `\n${marker}`, topElements: top };
  }
  if (addition.place === "after") {
    const closing = tokens[close]!;
    const next = tokens[close + 1];
    if (next === undefined) {
      // The line break the renderer writes after the block is the one that joins the chunks.
      if (addition.gap || piece === lastPiece || closing.end !== html.length) return undefined;
      return { piece, start: html.length, end: html.length, text: `\n${marker}`, topElements: top };
    }
    if (next.type !== "text" || rawOf(html, next) !== "\n") return undefined;
    if (close + 2 >= tokens.length && depth === 0) return undefined;
    return { piece, start: next.end, end: next.end, text: marker + (addition.gap ? "\n" : ""), topElements: top };
  }
  if (addition.place !== "text") return undefined;
  // In the text of the element: the page walks its text nodes, hidden text included.
  const names: string[] = [tokens[open]!.name!];
  const texts: Array<{ token: Token; parent: string; from: number; length: number }> = [];
  let all = "";
  for (let index = open + 1; index < close; index += 1) {
    const token = tokens[index]!;
    if (token.type === "open") {
      if (RAW_TEXT.has(token.name!)) return undefined;
      names.push(token.name!);
    } else if (token.type === "close") {
      names.pop();
    } else if (token.type === "text") {
      const decoded = decode(rawOf(html, token));
      texts.push({ token, parent: names[names.length - 1]!, from: all.length, length: decoded.length });
      all += decoded;
    }
  }
  const { offset, near, lean } = addition;
  if (all.slice(Math.max(0, offset - NEAR_LENGTH), offset) !== near.before || all.slice(offset, offset + NEAR_LENGTH) !== near.after) {
    return undefined;
  }
  for (const text of texts) {
    const holds = lean === "prev"
      ? offset > text.from && offset <= text.from + text.length
      : offset >= text.from && offset < text.from + text.length;
    if (!holds || text.length === 0) continue;
    if (text.parent !== addition.parent) return undefined;
    const inside = rawIndexOf(rawOf(html, text.token), offset - text.from);
    if (inside === undefined) return undefined;
    const at = text.token.start + inside;
    return { piece, start: at, end: at, text: marker + (addition.gap ? "\n" : ""), topElements: 0 };
  }
  return undefined;
}

/** The depth of the place `index` of `html` (the number of elements open there), or `undefined` for markup not read. */
function depthAt(html: string, index: number): number | undefined {
  const tokens = tokenize(html);
  if (!tokens) return undefined;
  let depth = 0;
  for (const token of tokens) {
    if (token.start >= index) break;
    if (token.type === "open") depth += 1;
    else if (token.type === "close") depth -= 1;
  }
  return depth;
}

const isLineBreakAt = (html: string, index: number): boolean =>
  html[index] === "\n" && (index + 1 === html.length || html[index + 1] === "<");

/** The edit of the piece that holds the marker for one removal, or `undefined`. */
function removalEdit(pieces: readonly string[], entry: MarkerRemoval, lastPiece: number): PieceEdit | undefined {
  let found: { piece: number; start: number; tag: "span" | "div" } | undefined;
  for (const tag of ["span", "div"] as const) {
    const marker = markerElement(tag, entry.side, entry.id);
    for (let piece = 0; piece < pieces.length; piece += 1) {
      const html = pieces[piece]!;
      const start = html.indexOf(marker);
      if (start < 0) continue;
      if (found || html.indexOf(marker, start + 1) >= 0) return undefined;
      found = { piece, start, tag };
    }
  }
  if (!found) return undefined;
  const { piece, start, tag } = found;
  const html = pieces[piece]!;
  const end = start + markerElement(tag, entry.side, entry.id).length;
  const depth = tag === "div" ? depthAt(html, start) : undefined;
  if (tag === "div" && depth === undefined) return undefined;
  const top = tag === "div" && depth === 0 ? -1 : 0;
  if (entry.lineBreak === undefined) return { piece, start, end, text: "", topElements: top };
  if (tag !== "div") return undefined;
  if (entry.lineBreak === "after") {
    if (end < html.length) {
      return isLineBreakAt(html, end) ? { piece, start, end: end + 1, text: "", topElements: top } : undefined;
    }
    // The line break after the marker is the one that joins the chunks: the one before it goes instead.
    return piece < lastPiece && start > 0 && html[start - 1] === "\n"
      ? { piece, start: start - 1, end, text: "", topElements: top }
      : undefined;
  }
  return piece === lastPiece && end === html.length && start > 0 && html[start - 1] === "\n"
    ? { piece, start: start - 1, end, text: "", topElements: top }
    : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * The edits of the pieces that remove and add the markers of an update, as the page does it to its
 * DOM; `undefined` when the pieces do not hold what the host saw. `pieces` are the properties table
 * and the chunks (`lastPiece`: the index of the last one, the chunk the page's `last` place follows).
 */
export function markerEdits(
  pieces: readonly string[],
  remove: readonly MarkerRemoval[],
  add: readonly MarkerAddition[],
  lastPiece: number,
): PieceEdit[] | undefined {
  const edits: PieceEdit[] = [];
  for (const entry of remove) {
    const edit = removalEdit(pieces, entry, lastPiece);
    if (!edit) return undefined;
    edits.push(edit);
  }
  if (add.length > 0) {
    const wanted = new Set(add.map((one) => `${one.line}:${one.ordinal}`));
    const holders = holdersOf(pieces, wanted);
    if (!holders) return undefined;
    for (const addition of add) {
      const holder = holders.get(`${addition.line}:${addition.ordinal}`);
      const edit = holder ? additionEdit(pieces, holder, addition, lastPiece) : undefined;
      if (!edit) return undefined;
      edits.push(edit);
    }
  }
  return edits;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/** `html` with the edits made to it (ascending, not overlapping), or `undefined` when two overlap. */
export function applyPieceEdits(html: string, edits: readonly PieceEdit[]): string | undefined {
  const ordered = [...edits].sort((left, right) =>
    left.start - right.start || (left.end === left.start ? 0 : 1) - (right.end === right.start ? 0 : 1));
  let out = "";
  let cursor = 0;
  for (const edit of ordered) {
    if (edit.start < cursor) return undefined;
    out += html.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return out + html.slice(cursor);
}
