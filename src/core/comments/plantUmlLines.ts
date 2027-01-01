/**
 * The lines of a PlantUML source that state something in the diagram it draws: those of its first
 * `@startuml` block, without comments, preprocessor lines, the bodies the preprocessor writes
 * elsewhere and the calls of procedures. What a variable, a definition or a call makes is not written
 * in the source. The lines of the first page and those after its `newpage` are given apart: only a
 * sequence diagram draws something of a later page on its first one.
 *
 * Pure module with no host API, no DOM and no parser. Each line is read a bounded number of times.
 */

import { PLANTUML_INCLUDE_LINE } from "../render/plantUmlIncludeLine";
import { UNREADABLE } from "./diagramSource";

export interface PlantUmlLine {
  /** The line of the source as the engine counts it: 0-based, the leading blank lines left out. */
  row: number;
  /** The offsets of what the line states, the blanks and comments around it left out. */
  from: number;
  to: number;
  text: string;
}

export interface PlantUmlLines {
  /** The lines of the first page. */
  lines: readonly PlantUmlLine[];
  /** Whether the first page includes another text, which may then name elements too. */
  includes: boolean;
  /** Whether the first page calls a procedure, which may then draw elements and links too. */
  calls: boolean;
  /** The names `!define`, `!definelong`, `!procedure` and `!function` give, up to the end of the first page. */
  macros: ReadonlySet<string>;
  /** The rows that stand between `!if`, `!ifdef` or `!ifndef` and its `!endif`. */
  branched: ReadonlySet<number>;
  /** Whether the first page repeats a part of itself, with `!while` or `!foreach`. */
  loops: boolean;
  /** What stands after the first `newpage`, when there is one. */
  later?: {
    /** None when one of them cannot be read. */
    lines: readonly PlantUmlLine[];
    /** Whether a later page includes another text. */
    includes: boolean;
    /** The names defined in the whole block. */
    macros: ReadonlySet<string>;
  };
}

/* The preprocessor words that open a body which is not drawn where it stands, and their ends. */
const BODIES: Readonly<Record<string, string>> = {
  procedure: "procedure", function: "function", definelong: "definelong", while: "while", foreach: "foreach",
};
const BODY_ENDS: Readonly<Record<string, string>> = {
  endprocedure: "procedure", endfunction: "function", enddefinelong: "definelong", endwhile: "while", endfor: "foreach",
};

const DIRECTIVE = /^![ \t]*(?:(?:unquoted|final)[ \t]+)*([a-z]*)[ \t]*(\$?[\p{L}\p{N}_]*)/iu;
/* A procedure call alone on its line: no space before its arguments, or a `$` or `%` that says it. */
const CALL = /^[\p{L}_][\p{L}\p{N}_]*\(.*\)$|^[$%][\p{L}_][\p{L}\p{N}_]*(?:[ \t]*\(.*)?$/u;
const BARE_WORD = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const WORDS = /[$\p{L}\p{N}_]+/gu;
const VARIABLE = /\$[\p{L}_]|%[\p{L}_][\p{L}\p{N}_]*\(/u;

/** Whether `text` holds a variable, a call or a name a definition replaces. */
export function isComputed(text: string, macros: ReadonlySet<string>): boolean {
  if (VARIABLE.test(text)) return true;
  if (macros.size === 0) return false;
  for (const [word] of text.matchAll(WORDS)) if (macros.has(word)) return true;
  return false;
}

/** The brackets a `!$variable =` line opens and leaves open: its value goes on. */
function opened(text: string, depth: number): number {
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const one = text[index]!;
    if (quoted) {
      if (one === "\\") index += 1;
      else if (one === "\"") quoted = false;
    } else if (one === "\"") quoted = true;
    else if (one === "{" || one === "[") depth += 1;
    else if (one === "}" || one === "]") depth -= 1;
  }
  return depth;
}

const BLANKS = /\s*/y;

/**
 * The lines of `source` without their comments; an empty one is left out. Nothing above the first
 * line that begins with `@start` is read: the engine looks for that line before it reads comments,
 * definitions or includes, and applies none of what stands above it.
 */
function uncommented(source: string): PlantUmlLine[] {
  const rows = source.split("\n");
  const begin = Math.max(0, rows.findIndex((raw) => raw.trimStart().startsWith("@start")));
  const lines: PlantUmlLine[] = [];
  let block = false;
  let offset = 0;
  let lead: number | undefined;
  for (const [index, raw] of rows.entries()) {
    const at = offset;
    offset += raw.length + 1;
    if (lead === undefined && raw.trim() !== "") lead = index;
    if (index < begin) continue;
    let start = raw.length - raw.trimStart().length;
    let comment = false;
    while (block || raw.startsWith("/'", start)) {
      const close = raw.indexOf("'/", block ? start : start + 2);
      block = close < 0;
      if (block) {
        comment = true;
        break;
      }
      BLANKS.lastIndex = close + 2;
      start = close + 2 + BLANKS.exec(raw)![0].length;
    }
    if (comment || raw.startsWith("'", start)) continue;
    let end = raw.trimEnd().length;
    if (raw.slice(0, end).endsWith("'/")) {
      const open = raw.lastIndexOf("/'", end - 2);
      if (open >= start) end = raw.slice(0, open).trimEnd().length;
    }
    if (end <= start) continue;
    lines.push({ row: index - lead!, from: at + start, to: at + end, text: raw.slice(start, end) });
  }
  return lines;
}

/**
 * The lines of `source` (its lines separated by LF) that state something. Throws
 * {@link UNREADABLE} for a source that is no `@startuml` diagram or continues a line.
 */
export function plantUmlLines(source: string): PlantUmlLines {
  const all = uncommented(source);
  const first = all.findIndex(({ text }) => text.startsWith("@start"));
  if (first >= 0 && !/^@startuml(?![\p{L}\p{N}_])/iu.test(all[first]!.text)) throw UNREADABLE;
  const macros = new Set<string>();
  const lines: PlantUmlLine[] = [];
  const branched = new Set<number>();
  let includes = false;
  let calls = false;
  let loops = false;
  let depth = 0;
  // Set at the first `newpage`: what the first page holds, and the lines that follow it.
  let firstPage: Pick<PlantUmlLines, "includes" | "calls" | "macros" | "loops"> | undefined;
  let later: PlantUmlLine[] = [];
  let laterUnreadable = false;
  let laterIncludes = false;
  const bodies: string[] = [];
  let value = 0;
  for (const [index, line] of all.entries()) {
    const { text } = line;
    const inside = index > first;
    if (inside && first >= 0 && text.startsWith("@end")) break;
    if (value > 0) {
      value = opened(text, value);
      continue;
    }
    if (text.startsWith("!")) {
      const include = PLANTUML_INCLUDE_LINE.test(text);
      includes ||= include;
      laterIncludes ||= include && firstPage !== undefined;
      const [, word = "", name = ""] = DIRECTIVE.exec(text) ?? [];
      const directive = word.toLowerCase();
      if (include) continue;
      const end = directive === "end" ? BODIES[name.toLowerCase()] : BODY_ENDS[directive];
      if (directive === "if" || directive === "ifdef" || directive === "ifndef") {
        depth += 1;
      } else if (directive === "endif" || (directive === "end" && name.toLowerCase() === "if")) {
        depth = Math.max(0, depth - 1);
      } else if (end !== undefined) {
        if (bodies[bodies.length - 1] === end) bodies.pop();
      } else if (directive === "define" || directive === "definelong" || directive === "procedure" || directive === "function") {
        if (name !== "") macros.add(name);
        const oneLine = directive === "define" || (directive === "function" && /!return(?![\p{L}])/u.test(text));
        if (!oneLine) bodies.push(directive);
      } else if (BODIES[directive] !== undefined) {
        loops ||= directive === "while" || directive === "foreach";
        bodies.push(directive);
      } else if (/^![ \t]*(?:(?:global|local)[ \t]+)?\$[\p{L}\p{N}_]+[ \t]*\??=/u.test(text)) {
        value = Math.max(0, opened(text, 0));
      }
      continue;
    }
    if (bodies.length > 0 || (first >= 0 && !inside) || text.startsWith("@start")) continue;
    if (text === "@enduml") break;
    const word = /^[$%]?[\p{L}\p{N}_]*/u.exec(text)![0];
    const named = macros.has(word) && (text.length === word.length || text.slice(word.length).trimStart().startsWith("("));
    if (named || CALL.test(text) || (includes && BARE_WORD.test(text) && !PLAIN_WORDS.test(text))) {
      calls = true;
      continue;
    }
    if (text.endsWith("\\") && !text.endsWith("\\\\")) {
      if (firstPage === undefined) throw UNREADABLE;
      laterUnreadable = true;
    }
    if (/^newpage(?![\p{L}\p{N}_])/iu.test(text)) {
      firstPage ??= { includes, calls, macros: new Set(macros), loops };
      continue;
    }
    if (depth > 0) branched.add(line.row);
    (firstPage === undefined ? lines : later).push(line);
  }
  if (firstPage === undefined) return { lines, includes, calls, macros, branched, loops };
  return {
    lines, ...firstPage, branched,
    later: { lines: laterUnreadable ? [] : later, includes: laterIncludes, macros },
  };
}

/* The words that state something alone on their line: none of them calls a procedure. */
const PLAIN_WORDS =
  /^(?:else|end|endlegend|endnote|endrnote|endhnote|endbox|endheader|endfooter|endtitle|endref|endcaption|legend|header|footer|title|caption|note|rnote|hnote|loop|alt|opt|par|break|critical|group|box|newpage|autonumber|footbox|allowmixing|allow_mixing|across|return|delay|space|split|fork)$/iu;
