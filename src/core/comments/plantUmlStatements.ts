/**
 * The statements of PlantUML that every diagram type takes and that write no element: titles,
 * legends, styles, layout commands and notes. Each reader goes past them with these.
 *
 * Pure module with no host API, no DOM and no parser. Each line is read a bounded number of times.
 */

import { UNREADABLE } from "./diagramSource";
import type { PlantUmlLine } from "./plantUmlLines";

/** Reads one line from left to right; its positions are those of the source. */
export class Cursor {
  at = 0;

  constructor(readonly line: PlantUmlLine) {}

  get done(): boolean {
    return this.at >= this.line.text.length;
  }

  /** The offset of the next character in the source. */
  get offset(): number {
    return this.line.from + this.at;
  }

  /** What the sticky `pattern` matches here, gone past; else `undefined`, staying. */
  take(pattern: RegExp): string | undefined {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.line.text)?.[0];
    if (found !== undefined) this.at += found.length;
    return found;
  }

  /** Whether the sticky `pattern` matches here; stays. */
  sees(pattern: RegExp): boolean {
    pattern.lastIndex = this.at;
    return pattern.test(this.line.text);
  }

  blanks(): void {
    this.take(BLANKS);
  }
}

const BLANKS = /[ \t\u00a0]*/y;

const SINGLE = new RegExp(
  "^(?:(?:title|header|footer|caption|mainframe|skinparam|skin|left to right direction|top to bottom direction|"
    + "(?:left|right|center)[ \\t]+(?:header|footer))(?=[ \\t]|$)"
    + "|(?:hide|show|remove|restore)[ \\t]+(?:(?![ \\t\\-.<])|(?=<<(?![-.=~])[^<>]*>>))|scale[ \\t]+(?=max|\\d)|set[ \\t]+(?:separator|namespaceSeparator)(?=[ \\t])"
    + "|url[ \\t]+(?:of|for)(?=[ \\t])|(?:page|rotate|zoom)[ \\t]+(?=\\d)|allow_?mixing$|<style>.*</style>$|sprite[ \\t])",
  "iu",
);
const BLOCKS: ReadonlyArray<readonly [open: RegExp, close: RegExp]> = [
  [/^legend(?:[ \t]+(?:left|right|center|top|bottom))*$/iu, /^end[ \t]?legend$/iu],
  [/^(?:(?:left|right|center)[ \t]+)?title$/iu, /^end[ \t]?title$/iu],
  [/^(?:(?:left|right|center)[ \t]+)?header$/iu, /^end[ \t]?header$/iu],
  [/^(?:(?:left|right|center)[ \t]+)?footer$/iu, /^end[ \t]?footer$/iu],
  [/^caption$/iu, /^end[ \t]?caption$/iu],
  [/^<style>$/iu, /^<\/style>$/iu],
  [/^sprite[ \t]+\S+[ \t]+<svg(?![\s\S]*<\/svg>)/iu, /<\/svg>$/iu],
];
const BRACED = /^(?:skinparam|sprite)(?=[ \t]).*\{$/iu;

/** The index of the first line from `from` that `pattern` matches. */
export function closing(lines: readonly PlantUmlLine[], from: number, pattern: RegExp): number {
  for (let index = from; index < lines.length; index += 1) {
    if (pattern.test(lines[index]!.text)) return index;
  }
  throw UNREADABLE;
}

/** The index of the last line of the statement at `index` that writes no element, else `undefined`. */
export function skipped(lines: readonly PlantUmlLine[], index: number): number | undefined {
  const { text } = lines[index]!;
  const block = BLOCKS.find(([open]) => open.test(text));
  if (block) return closing(lines, index + 1, block[1]);
  if (BRACED.test(text)) {
    let depth = 0;
    for (let at = index; at < lines.length; at += 1) {
      for (const one of lines[at]!.text) depth += one === "{" ? 1 : one === "}" ? -1 : 0;
      if (depth <= 0) return at;
    }
    throw UNREADABLE;
  }
  return SINGLE.test(text) ? index : undefined;
}

export interface Note {
  /** The index of its last line. */
  end: number;
  /** The name it gives the note, which a link may then join. */
  alias?: string;
  /** The names it is placed over or beside. */
  over: readonly Listed[];
}

/** A name of a list such as `A, "B C"`. */
export interface Listed {
  /** Without quotes. */
  text: string;
  /** Where `text` starts in its line. */
  at: number;
  quoted: boolean;
}

const LISTED = /"[^"]*"|[^,"]+/gu;

/** The names of `list`, which stands at `from` in its line. */
export function listedNames(list: string, from: number): Listed[] {
  return Array.from(list.matchAll(LISTED), (match) => {
    const quoted = match[0].startsWith('"');
    const text = quoted ? match[0].slice(1, -1) : match[0].trim();
    const lead = quoted ? 1 : match[0].length - match[0].trimStart().length;
    return { text, at: from + match.index + lead, quoted };
  }).filter((one) => one.text !== "");
}

const NOTE = /^(?:[&/][ \t]*)?(?:floating[ \t]+)?[rh]?note(?![\p{L}\p{N}_])/iu;
const NOTE_END = /^end[ \t]?[rh]?note$/iu;
const ALIASED = /^[ \t]*(?:"[^"]*"[ \t]+)?as[ \t]+([\p{L}\p{N}_.]+)/iu;
const PLACED = /^[ \t]*(?:(?:left|right|top|bottom)[ \t]+of|over)[ \t]+((?:"[^"]*"|[\p{L}\p{N}_.@]+)(?:[ \t]*,[ \t]*(?:"[^"]*"|[\p{L}\p{N}_.@]+))*)/iu;
const COLOURS = /#[^\s:]+(?::[^\s:;]+;?)*/gu;
const TEXT_AHEAD = /(?<!:):(?!:)/u;

/** The note the line at `index` starts, else `undefined`. */
export function note(lines: readonly PlantUmlLine[], index: number): Note | undefined {
  const { text } = lines[index]!;
  const head = NOTE.exec(text)?.[0];
  if (head === undefined) return undefined;
  const rest = text.slice(head.length);
  const alias = ALIASED.exec(rest)?.[1];
  const placed = PLACED.exec(rest);
  const over = placed ? listedNames(placed[1]!, head.length + placed[0].length - placed[1]!.length) : [];
  // `note "text" as N` holds its text; `note as N` and a note without a colon end with `end note`.
  const single = alias === undefined ? TEXT_AHEAD.test(rest.replace(COLOURS, "")) : /^[ \t]*"/u.test(rest);
  return { end: single ? index : closing(lines, index + 1, NOTE_END), ...(alias === undefined ? {} : { alias }), over };
}
