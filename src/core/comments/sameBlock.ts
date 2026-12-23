/**
 * Whether the words of a passage found again are in the block they were selected in, edited around
 * them, and not in a block that gained them: the passage was then removed. A block is a paragraph (of
 * a list item or a quote too), a table row, a code block, or else one line. Any doubt answers no.
 *
 * What shows that a block was edited is the other words it keeps. Markup is no such word (a list
 * number, a fence language, an address, a tag, a directive name), nor outside code is a word of one
 * or two characters or a common English or French one: a sentence written in place of a removed one
 * shares those anyway. The sentence that holds the passage, its cell of a row or its lines of code
 * must keep them too when it changed: the rest of the block says nothing of a sentence written in
 * place of another. Comment markers and thread blocks are not part of the blocks.
 *
 * Pure module: no DOM and no host API.
 */

import { type RawScan, scanSource, tableCells } from "../mapping/rawCopyScan";
import { stripThreadMarkers, threadHeader } from "./inFileFormat";

/** A passage in the lines of a text: from its first column to just after its last one (0-based). */
export interface PassageAt {
  first: number;
  startColumn: number;
  last: number;
  endColumn: number;
}

interface Block {
  first: number;
  last: number;
  /** What the block is and what contains it. */
  kind: string;
  code: boolean;
}

/** A text to read blocks in: its thread blocks are blank lines. */
interface Read {
  lines: string[];
  scan: RawScan;
  /** The lines with their HTML comments as spaces: columns are those of `lines`. */
  bare: string[];
  /** The lines with all that is not a word of their block as spaces too. */
  shown: string[];
}

const blank = (text: string): string => " ".repeat(text.length);
/** What a line of prose writes without showing it as words. */
const NOT_TEXT = /\]\([^()]*\)|\]\[[^\]]*\]|\[\^[^\]]*\]|\[![\w-]+\]|<[^<>]*>|\{[\w:.+-]+\}|\{[#.][^{}]*\}|&#?\w+;|(?:https?:\/\/|www\.)[^\s)\]>]+/gu;

function read(lines: readonly string[]): Read {
  let inThread = false;
  const kept = lines.map((line) => {
    inThread ||= threadHeader(line.trim()) !== undefined;
    if (!inThread) return line;
    inThread = line.trim() !== "-->";
    return "";
  });
  const scan = scanSource(kept.join("\n"));
  const bare = kept.map((line) => line.replace(/<!--.*?-->/gu, blank));
  const shown = bare.map((line, index) => {
    const info = scan.lines[index];
    if (!info) return line;
    const node = info.chain.at(-1)?.node;
    if (node?.kind === "icode") return line;
    // Of a code block, the content only.
    if (node?.kind === "code") return index < node.firstLine + node.openLines || index === node.closeLine ? blank(line) : line;
    return blank(line.slice(0, info.textFrom)) + line.slice(info.textFrom).replace(NOT_TEXT, blank);
  });
  return { lines: kept, scan, bare, shown };
}

function blockOf({ scan }: Read, line: number): Block {
  const info = scan.lines[line]!;
  const kind = `${info.kind} ${info.chain.map(({ node }) => node.kind).join(" ")}`;
  const container = info.chain.at(-1)?.node;
  if (container && (container.kind === "code" || container.kind === "icode")) {
    const inside = info.chain.map(({ node }) => node.kind).join(" ");
    return { first: container.firstLine, last: container.closeLine ?? container.lastLine, kind: inside, code: true };
  }
  let first = line;
  let last = line;
  if (info.kind === "para") {
    const joins = (other: number): boolean => scan.lines[other]?.para === info.para && scan.lines[other]?.kind === "para";
    while (joins(first - 1)) first -= 1;
    while (joins(last + 1)) last += 1;
  }
  return { first, last, kind, code: false };
}

/** The nearest line that is not blank from `from`, going `step`: what stands next to a block. */
function neighbour({ lines }: Read, from: number, step: 1 | -1): string | undefined {
  for (let index = from + step; index >= 0 && index < lines.length; index += step) {
    if (lines[index]!.trim() !== "") return stripThreadMarkers(lines[index]!);
  }
  return undefined;
}

const times = ({ lines }: Read, line: string): number => lines.filter((one) => stripThreadMarkers(one) === line).length;

/**
 * True when the lines `to` of `current` stand where the lines `from` of `old` stood: between the same
 * lines, or with lines inserted on one side, the old neighbour of that side still being there. A
 * block that gained the words of a removed one has a neighbour of its own, or took the place of one.
 */
function samePlace(old: Read, current: Read, from: { first: number; last: number }, to: { first: number; last: number }): boolean {
  let same = 0;
  for (const step of [-1, 1] as const) {
    const was = neighbour(old, step < 0 ? from.first : from.last, step);
    const now = neighbour(current, step < 0 ? to.first : to.last, step);
    if (was === now) same += 1;
    else if (now === undefined || times(old, now) > 0 || (was !== undefined && times(current, was) < times(old, was))) return false;
  }
  return same > 0;
}

/** Beyond this many pairs of words to compare, the answer is a doubt. */
const MOST_PAIRS = 4_000_000;

/** The length of the longest sequence of words found in both lists, in order. */
function shared(one: readonly string[], other: readonly string[]): number | undefined {
  let start = 0;
  while (start < one.length && start < other.length && one[start] === other[start]) start += 1;
  let end = 0;
  while (end < one.length - start && end < other.length - start && one[one.length - 1 - end] === other[other.length - 1 - end]) end += 1;
  const left = one.slice(start, one.length - end);
  const right = other.slice(start, other.length - end);
  if (left.length * right.length > MOST_PAIRS) return undefined;
  const row = new Array<number>(right.length + 1).fill(0);
  for (const word of left) {
    let diagonal = 0;
    for (let index = 1; index <= right.length; index += 1) {
      const above = row[index]!;
      row[index] = word === right[index - 1] ? diagonal + 1 : Math.max(above, row[index - 1]!);
      diagonal = above;
    }
  }
  return start + end + row[right.length]!;
}

const WORDS = "[\\p{L}\\p{N}_]+";

/** The words of `text`, as `pattern` reads them. */
const words = (text: string, pattern: RegExp): string[] => text.match(pattern) ?? [];

/** Words that any sentence holds, the start of a contraction among them. */
const COMMON = new Set((
  "about above after again all also and any are because been before being below between both but can could did does done down "
  + "during each few for from had has have her here hers him his how into its just may might more most must not now off once "
  + "only other our out over own same shall she should some such than that the their them then there these they this those "
  + "through too under until very was were what when where which while who whom why will with would yet you your "
  + "aussi aux avec bien car ces cet cette comme dans des dont elle elles est eux fait ils les leur leurs lui mais mes mon "
  + "nos nous par pas plus pour que qui sans ses son sont sous sur tes ton tous tout toute très une vos vous été être "
  + "don doesn didn isn aren wasn weren won wouldn couldn shouldn hasn haven hadn"
).split(" "));

/** Whether a word kept around a passage shows that its block is still there. */
const telling = (word: string, code: boolean): boolean =>
  /[\p{L}\p{N}]/u.test(word) && (code || (word.length > 2 && !COMMON.has(word.toLowerCase())));

/** A passage and what stands around it in its blocks. */
interface Parts {
  before: string[];
  passage: string[];
  after: string[];
  /** The source of the passage. */
  source: string;
  /** All the text of the blocks, spaces joined. */
  text: string;
  code: boolean;
}

/** The text of the lines between two places, as a passage names them. */
function textAt(lines: readonly string[], first: number, startColumn: number, last: number, endColumn: number): string {
  if (first === last) return lines[first]!.slice(startColumn, endColumn);
  return [lines[first]!.slice(startColumn), ...lines.slice(first + 1, last), lines[last]!.slice(0, endColumn)].join("\n");
}

/** Whole lines, as a span of the text. */
const whole = ({ first, last }: { first: number; last: number }): PassageAt => ({ first, startColumn: 0, last, endColumn: Infinity });

/** The passage `at` and what stands around it in `around`. */
function split({ bare, shown }: Read, around: PassageAt, at: PassageAt, pattern: RegExp, code: boolean): Parts {
  const source = textAt(bare, at.first, at.startColumn, at.last, at.endColumn);
  const before = textAt(shown, around.first, around.startColumn, at.first, at.startColumn);
  const after = textAt(shown, at.last, at.endColumn, around.last, around.endColumn);
  const text = textAt(shown, around.first, around.startColumn, around.last, around.endColumn).replace(/\s+/gu, " ").trim();
  return { before: words(before, pattern), passage: words(source, pattern), after: words(after, pattern), source, text, code };
}

/** Where a sentence ends. */
const SENTENCE_END = /[.!?…]+["'’”)\]*_]*(?=\s)|[。！？]/gu;

/** The sentences of a paragraph, or the cell of a table row, that hold the passage `at`. */
function sentence({ scan, shown }: Read, block: { first: number; last: number }, at: PassageAt): PassageAt {
  const lines = shown.slice(block.first, block.last + 1);
  const starts = [0];
  for (const line of lines) starts.push(starts.at(-1)! + line.length + 1);
  const text = lines.join("\n");
  const from = starts[at.first - block.first]! + at.startColumn;
  const to = starts[at.last - block.first]! + at.endColumn;
  const cell = scan.lines[at.first]!.kind === "table";
  let start = 0;
  let end = text.length;
  for (const found of text.matchAll(cell ? /(?<!\\)\|/gu : SENTENCE_END)) {
    const after = found.index + found[0].length;
    if (after <= from) start = after;
    const stop = cell ? found.index : after;
    if (stop >= to) {
      end = stop;
      break;
    }
  }
  const place = (offset: number): [number, number] => {
    let line = 0;
    while (line + 1 < lines.length && starts[line + 1]! <= offset) line += 1;
    return [block.first + line, offset - starts[line]!];
  };
  const [first, startColumn] = place(start);
  const [last, endColumn] = place(end);
  return { first, startColumn, last, endColumn };
}

/** A picture alone: its address names it, with or without words around it. */
const PICTURE = /^(?:!\[[^\]]*\](?:\([^()]*\)|\[[^\]]*\])|<img\b[^<>]*>)$/iu;

/**
 * The words of the blocks: no reading of the change that writes the passage anew keeps as many words
 * as one that leaves it, and the blocks keep other words on their side of the passage: one at least,
 * half of those they had and half of those they have now. A block whose whole text is still there,
 * with two other words or more, only gained text.
 */
function edited(old: Parts, now: Parts): boolean {
  const all = [...now.before, ...now.passage, ...now.after];
  const keptBefore = shared(old.before, now.before);
  const keptAfter = shared(old.after, now.after);
  const best = shared([...old.before, ...old.passage, ...old.after], all);
  const rewritten = shared([...old.before, ...old.after], all);
  if (keptBefore === undefined || keptAfter === undefined || best === undefined || rewritten === undefined) return false;
  const left = keptBefore + old.passage.length + keptAfter;
  if (left !== best || left <= rewritten) return false;
  if (PICTURE.test(old.source)) return true;
  const counted = (list: readonly string[]): string[] => list.filter((word) => telling(word, old.code));
  const had = counted([...old.before, ...old.after]).length;
  if (had > 1 && ` ${now.text} `.includes(` ${old.text} `)) return true;
  const kept = (shared(counted(old.before), counted(now.before)) ?? 0) + (shared(counted(old.after), counted(now.after)) ?? 0);
  return kept > 0 && kept * 2 >= had && kept * 2 >= counted([...now.before, ...now.after]).length;
}

/**
 * True unless an end of the passage left its cell of a table row: the row has as many cells, the end
 * is in the same one, and the first cell, which names the row, is written as before.
 */
function sameCells(old: Read, current: Read, from: PassageAt, to: PassageAt): boolean {
  const cells = ({ bare, scan }: Read, line: number) => tableCells(bare[line]!, scan.lines[line]!.textFrom);
  const ends = [
    [from.first, from.startColumn, to.first, to.startColumn],
    [from.last, from.endColumn - 1, to.last, to.endColumn - 1],
  ] as const;
  return ends.every(([line, column, newLine, newColumn]) => {
    if (old.scan.lines[line]!.kind !== "table") return true;
    const was = cells(old, line);
    const now = cells(current, newLine);
    const at = was.findIndex(([, end]) => column <= end);
    const name = (read: Read, row: number, list: typeof was): string =>
      words(read.bare[row]!.slice(...list[0]!), new RegExp(WORDS, "gu")).join(" ");
    return was.length === now.length && at === now.findIndex(([, end]) => newColumn <= end)
      && (at === 0 || name(old, line, was) === name(current, newLine, now));
  });
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * True when the passage `to` of `current` is the passage `from` of `old` with only its own block
 * edited: the same kind of block in the same place, which keeps other words. In a table row it keeps
 * its cell. A sentence or a cell that changed keeps other words of its own; in a code block so do the
 * passage's lines when they changed, which also keep their place among the lines.
 */
export function sameBlockEdited(old: readonly string[], current: readonly string[], from: PassageAt, to: PassageAt): boolean {
  const one = read(old);
  const other = read(current);
  const [top, bottom] = [blockOf(one, from.first), blockOf(one, from.last)];
  const [newTop, newBottom] = [blockOf(other, to.first), blockOf(other, to.last)];
  if (top.kind !== newTop.kind || bottom.kind !== newBottom.kind) return false;
  const blocks = { first: top.first, last: bottom.last };
  const newBlocks = { first: newTop.first, last: newBottom.last };
  if (!samePlace(one, other, blocks, newBlocks) || !sameCells(one, other, from, to)) return false;
  const code = top.code || bottom.code;
  // A passage with no letter nor digit is one word of the blocks.
  const written = textAt(one.bare, from.first, from.startColumn, from.last, from.endColumn).trim();
  const symbol = written === "" || new RegExp(WORDS, "u").test(written) ? "" : `|${written.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}`;
  const pattern = new RegExp(`${WORDS}${symbol}`, "gu");
  const keeps = (was: PassageAt, now: PassageAt): boolean =>
    edited(split(one, was, from, pattern, code), split(other, now, to, pattern, code));
  const unit = code ? whole(from) : sentence(one, blocks, from);
  const newUnit = code ? whole(to) : sentence(other, newBlocks, to);
  // Its own text, spaces and line wraps aside.
  const solid = ({ bare }: Read, at: PassageAt): string =>
    textAt(bare, at.first, at.startColumn, at.last, at.endColumn).replace(/\s+/gu, "");
  if (solid(one, unit) !== solid(other, newUnit)) {
    if (code && !samePlace(one, other, from, to)) return false;
    if (!keeps(unit, newUnit)) return false;
  }
  return keeps(whole(blocks), whole(newBlocks));
}
