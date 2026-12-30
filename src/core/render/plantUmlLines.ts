/**
 * The lines of a diagram, or of a file it includes, as the PlantUML JAR reads them before it runs
 * their commands: which lines belong to a diagram, how they are joined and which are comments. Used
 * by the second reading of the file-read check (`plantUmlStrictReads.ts`). Every step is linear. The
 * steps keep the order and the state of PlantUML's own readers: what one line does to the reading of
 * the next ones depends on it.
 *
 * This module must not import `vscode`.
 */
import { type PlantUmlCharacters } from "./plantUmlLetters";

/** A file read by `!include`, by `!theme` or by `!includesub`. */
export type PlantUmlFileKind = "include" | "theme" | "part";

export interface PlantUmlDiagramBlock {
  /** A diagram whose lines `!includedef` can run. */
  readonly named: boolean;
  /** One of the diagrams that are only styled. */
  readonly styled: boolean;
  readonly lines: readonly string[];
}

const LINE_BREAK = /\r\n|\r|\n/u;
/** White space. */
const JAVA_SPACE = /[\t\n\v\f\r\u001c-\u001f \u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]/u;
const PLAIN_START = /^\s*[@\\]startuml/iu;
const NAMED_START = /[@\\]startdef/iu;
const PLAIN_TEXT_START = /ditaa/iu;
const PIPED_START = /^@start([A-Za-z]*)$/u;
const OUTPUT_FORMAT = "@@@format ";
// No `u` flag with `i`: it would let other letters pass as ASCII.
const APPENDED = /^\W*[@\\](?:append|a)\b/i;
const UNPAUSE = /[@\\]unpause/gi;
const COMMENT = /^[ \t\n\v\f\r\u00a0]*'/u;
const BLOCK_COMMENT = /^[ \t\n\v\f\r\u00a0]*\/'/u;
const COMMAND_SPACES = " \t\n\v\f\r\u00a0";
/** Line breaks for a pattern, not for the reader of lines. */
const OTHER_BREAK = /[\u0085\u2028\u2029]/u;
const HEADER_MARK = "---";
/** The most times a comment is taken out of one line that is read again. */
const MAX_COMMENT_ROUNDS = 8;

/** The text trimmed. */
export function trimmedLine(line: string): string {
  let from = 0;
  let to = line.length;
  while (from < to && line.charCodeAt(from) <= 0x20) {
    from += 1;
  }
  while (to > from && line.charCodeAt(to - 1) <= 0x20) {
    to -= 1;
  }
  return line.slice(from, to);
}

/** The text without the white space at its start. */
export function withoutLeadingSpace(text: string): string {
  let from = 0;
  while (from < text.length && JAVA_SPACE.test(text[from] as string)) {
    from += 1;
  }
  return text.slice(from);
}

/** The lines of a text; the end of the last one makes no line. */
function textLines(text: string): string[] {
  const lines = text.split(LINE_BREAK);
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

const readLines = (text: string): string[] =>
  textLines(text).map((line) => line.replace(/^\uFEFF/u, "").replace(/\u2013/gu, "-"));

/** Whether the line is the directive `word`. */
function isDirective(line: string, word: string): boolean {
  const start = line.length - withoutLeadingSpace(line).length;
  return (line[start] === "@" || line[start] === "\\") && line.startsWith(word, start + 1);
}

const isStart = (line: string): boolean => isDirective(line, "start") && withoutLeadingSpace(line).length > 6;

/** The start of a `@start` line. */
function startPrefix(line: string, blocking: RegExp): string | undefined {
  let inside = false;
  let spaceFrom = -1;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index] as string;
    if (JAVA_SPACE.test(character)) {
      spaceFrom = spaceFrom < 0 ? index : spaceFrom;
      continue;
    }
    if ((character === "@" || character === "\\") && line.startsWith("start", index + 1)) {
      return line.slice(0, spaceFrom < 0 ? index : spaceFrom);
    }
    spaceFrom = -1;
    if (inside) {
      inside = character !== ">";
    } else if (character === "<") {
      inside = true;
    } else if (blocking.test(character)) {
      return undefined;
    }
  }
  return undefined;
}

/** The start of the line up to the mark at `end`: what is no word, and whole tags. */
function markPrefix(line: string, end: number): string {
  let from = end;
  let tagEnd = -1;
  while (from > 0) {
    const character = line[from - 1] as string;
    if (/\W/.test(character)) {
      from -= 1;
      tagEnd = character === ">" ? from : tagEnd;
      continue;
    }
    if (tagEnd < 0) {
      break;
    }
    let open = tagEnd - 1;
    while (open >= 0 && line[open] !== "<" && line[open] !== ">") {
      open -= 1;
    }
    if (open < 0 || line[open] === ">") {
      break;
    }
    from = open;
    tagEnd = -1;
  }
  return line.slice(from, end);
}

/** Takes the start of the `@start` line off the lines. */
class PrefixReader {
  private header: string | undefined;
  private readonly blocking: RegExp;

  public constructor(characters: PlantUmlCharacters) {
    this.blocking = new RegExp(`[${characters.letters}${characters.digits}_~]`, "u");
  }

  /** The line without it; undefined when the line cannot be followed. */
  public read(line: string, paused: boolean): string | undefined {
    this.header = startPrefix(line, this.blocking) ?? this.header;
    if (paused) {
      const marks = [...line.matchAll(UNPAUSE)];
      if (marks.length > 1) {
        return undefined;
      }
      this.header = marks[0] ? markPrefix(line, marks[0].index) : this.header;
    }
    if (this.header === undefined) {
      return line;
    }
    if (this.header.startsWith(line)) {
      return "";
    }
    return line.startsWith(this.header) ? line.slice(this.header.length) : line;
  }
}

/** The line without its block comment. */
function withoutInnerComment(line: string): string {
  const trimmed = trimmedLine(line.replace(/\t/gu, " "));
  const special = (text: string): string =>
    text.includes("/'''") && text.includes("'''/") ? text.replace(/\/'''[-\w]*'''\//gu, "") : text;
  if (trimmed.startsWith("/'")) {
    const end = line.indexOf("'/");
    if (end >= 0) {
      return special(line.slice(end + 2));
    }
  }
  if (trimmed.endsWith("'/")) {
    const open = line.lastIndexOf("/'");
    if (open >= 0) {
      return special(line.slice(0, open));
    }
  }
  return special(line);
}

/**
 * The line, then the texts it becomes each time its comments are taken out again: the body of a
 * procedure and a part are read again when they run. Undefined when there are too many to check.
 */
export function readAgain(line: string): string[] | undefined {
  const texts = [line];
  for (;;) {
    const last = texts[texts.length - 1] as string;
    const next = withoutInnerComment(last);
    if (next === last) {
      return texts;
    }
    if (texts.length >= MAX_COMMENT_ROUNDS) {
      return undefined;
    }
    texts.push(next);
  }
}

/** Whether the line goes on with the next one. */
export const continues = (line: string): boolean => line.endsWith("\\") && !line.endsWith("\\\\");

/** The lines, continued ones joined, read one at a time: a pause changes how the next one is read. */
class LineReader {
  public paused = false;
  /** A line that cannot be followed was read. */
  public unreadable = false;
  private index = 0;
  private joins = true;

  /** `keepsText`: the lines of a text drawing are not joined. */
  public constructor(
    private readonly lines: readonly string[],
    private readonly prefixes: PrefixReader | undefined,
    private readonly keepsText: boolean,
  ) {}

  public next(): string | undefined {
    const first = this.source();
    if (first === undefined) {
      return undefined;
    }
    if (this.keepsText && isStart(first) && PLAIN_TEXT_START.test(first)) {
      this.joins = false;
    } else if (isDirective(first, "end")) {
      this.joins = true;
    }
    const parts = [first];
    while (this.joins && continues(parts[parts.length - 1] as string)) {
      const next = this.code();
      if (next === undefined) {
        break;
      }
      parts[parts.length - 1] = (parts[parts.length - 1] as string).slice(0, -1);
      // The end is read on the joined text.
      if (parts.length > 1 && next.length < 2) {
        parts.push(`${parts.pop() as string}${next}`);
      } else {
        parts.push(next);
      }
    }
    return parts.join("");
  }

  private source(): string | undefined {
    const line = this.lines[this.index];
    this.index += 1;
    if (line === undefined || !this.prefixes) {
      return line;
    }
    const read = this.prefixes.read(line, this.paused);
    this.unreadable ||= read === undefined;
    return read ?? "";
  }

  /** The next line that is no comment. */
  private code(): string | undefined {
    let inComment = false;
    for (let line = this.source(); line !== undefined; line = this.source()) {
      const trimmed = trimmedLine(line.replace(/\t/gu, " "));
      if (inComment) {
        inComment = !trimmed.endsWith("'/");
      } else if (trimmed.startsWith("/'") && !trimmed.includes("'/")) {
        inComment = true;
      } else if (!trimmed.startsWith("'") && !(trimmed.startsWith("/'") && trimmed.endsWith("'/"))) {
        return withoutInnerComment(line);
      }
    }
    return undefined;
  }
}

/** Whether the line is a block comment from its start to its end. */
function isWholeComment(line: string): boolean {
  if (!BLOCK_COMMENT.test(line) || OTHER_BREAK.test(line)) {
    return false;
  }
  let to = line.length;
  while (to > 0 && COMMAND_SPACES.includes(line[to - 1] as string)) {
    to -= 1;
  }
  return line.endsWith("'/", to);
}

/** The lines that are no comment. */
function codeLines(lines: readonly string[]): string[] {
  const output: string[] = [];
  let inComment = false;
  for (const line of lines) {
    if (inComment) {
      inComment = !trimmedLine(line).endsWith("'/");
    } else if (BLOCK_COMMENT.test(line) && !line.includes("'/")) {
      inComment = true;
    } else if (!COMMENT.test(line) && !isWholeComment(line)) {
      output.push(withoutInnerComment(line));
    }
  }
  return output;
}

/** The lines, and the lines without the header they start with. */
function headerReadings(lines: readonly string[], unclosed: "kept" | "dropped"): Array<readonly string[]> {
  if (lines[0] !== HEADER_MARK) {
    return [lines];
  }
  const end = lines.indexOf(HEADER_MARK, 1);
  if (end < 0) {
    return unclosed === "kept" ? [lines] : [lines, []];
  }
  return [lines, lines.slice(end + 1)];
}

/** The texts the piped source is cut into, one for each run of the diagram reader. */
function pipedTexts(source: string): string[][] {
  const lines = textLines(source);
  const texts: string[][] = [];
  let index = 0;
  while (index < lines.length) {
    let text: string[] = [];
    let expected: string | undefined;
    let complete = false;
    while (index < lines.length && !complete) {
      const line = lines[index] as string;
      index += 1;
      if (line.startsWith(OUTPUT_FORMAT) || (text.length === 0 && !trimmedLine(line))) {
        continue;
      }
      if (expected === undefined && line.startsWith("@start")) {
        text = [];
        expected = `@end${PIPED_START.exec(line)?.[1] ?? ""}`;
      } else if (expected !== undefined && line.startsWith(expected)) {
        complete = true;
      }
      text.push(line);
    }
    if (text.length > 0) {
      texts.push(expected === undefined ? ["@startuml", ...text, "@enduml"] : [...text, ...complete ? [] : [expected]]);
    }
  }
  return texts;
}

/** The diagrams of a text, a diagram with no end included; undefined when a line cannot be followed. */
function builtBlocks(text: string, characters: PlantUmlCharacters, keepsText: boolean): string[][] | undefined {
  const reader = new LineReader(readLines(text), new PrefixReader(characters), keepsText);
  const blocks: string[][] = [];
  let current: string[] | undefined;
  let paused = false;
  for (let line = reader.next(); line !== undefined; line = reader.next()) {
    if (isStart(line)) {
      current = [];
      blocks.push(current);
      paused = false;
    }
    if (isDirective(line, "pause") || withoutLeadingSpace(line).trimEnd() === "!exit") {
      paused = true;
      reader.paused = true;
    }
    if (!paused) {
      current?.push(line);
    } else {
      const appended = APPENDED.exec(line);
      if (appended) {
        current?.push(trimmedLine(line.slice(appended[0].length)));
      }
    }
    if (isDirective(line, "unpause")) {
      paused = false;
      reader.paused = false;
    }
    if (isDirective(line, "end") && current) {
      if (paused) {
        current.push(line);
      }
      current = undefined;
      reader.paused = false;
    }
  }
  return reader.unreadable ? undefined : blocks;
}

/**
 * The diagrams of a source, each with the lines that are run, in every way they can be read; undefined
 * when a line cannot be followed.
 */
export function diagramBlocks(source: string, characters: PlantUmlCharacters): PlantUmlDiagramBlock[] | undefined {
  const found = new Map<string, PlantUmlDiagramBlock>();
  for (const text of new Set([source, ...pipedTexts(source).map((lines) => lines.join("\n"))])) {
    for (const keepsText of PLAIN_TEXT_START.test(text) ? [true, false] : [false]) {
      const blocks = builtBlocks(text, characters, keepsText);
      if (!blocks) {
        return undefined;
      }
      for (const [start = "", ...lines] of blocks) {
        for (const reading of headerReadings(lines, "kept")) {
          const block = { named: NAMED_START.test(start), styled: !PLAIN_START.test(start), lines: codeLines(reading) };
          found.set(`${String(block.named)}\n${String(block.styled)}\n${block.lines.join("\n")}`, block);
        }
      }
    }
  }
  return [...found.values()];
}

/**
 * The lines an included file runs, in every way they can be read. `selected`: the include names a part
 * of it, so which lines run is not known; `uncertain` then says that no definition of the file is sure
 * to be made.
 */
export function includedLines(
  text: string,
  kind: PlantUmlFileKind,
  selected: boolean,
  characters: PlantUmlCharacters,
): { readings: string[][]; uncertain: boolean } {
  const raw = readLines(text);
  const joined = (prefixes: PrefixReader | undefined, keepsText: boolean): string[] => {
    const reader = new LineReader(raw, prefixes, keepsText);
    const lines: string[] = [];
    for (let line = reader.next(); line !== undefined; line = reader.next()) {
      lines.push(line);
    }
    return lines;
  };
  const read = (lines: readonly string[]): string[][] => headerReadings(lines, "dropped").map(codeLines);
  const made: string[][] = [];
  let uncertain = selected;
  if (kind === "theme") {
    made.push(...read(raw));
  } else {
    for (const keepsText of PLAIN_TEXT_START.test(text) ? [true, false] : [false]) {
      if (kind === "part") {
        made.push(codeLines(joined(new PrefixReader(characters), keepsText)));
        uncertain = true;
        continue;
      }
      const prefixes = new PrefixReader(characters);
      const diagram = joined(undefined, keepsText).map((line) => prefixes.read(line, false) ?? "");
      const start = diagram.findIndex(isStart);
      if (start < 0) {
        made.push(...read(raw));
      } else if (selected) {
        made.push(codeLines(diagram));
      } else {
        const end = diagram.findIndex((line, index) => index > start && isDirective(line, "end"));
        made.push(...read(diagram.slice(start + 1, end < 0 ? undefined : end)));
      }
    }
  }
  const readings = [...new Map(made.map((lines) => [lines.join("\n"), lines])).values()];
  return { readings, uncertain: uncertain || readings.length > 1 };
}
