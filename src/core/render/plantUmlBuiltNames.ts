/**
 * The variables a diagram sent to the PlantUML JAR sets by a name it builds, for the second reading of
 * the file-read check (`plantUmlStrictReads.ts`). Such a name is not known, but how it starts often is:
 * then only the texts that hold this start can change. When the start is not known, any word can.
 *
 * This module must not import `vscode`.
 */
import { type PlantUmlCommands } from "./plantUmlCommands";
import { LOAD_JSON_LITERAL } from "./plantUmlLineReads";
import { trimmedLine } from "./plantUmlLines";
import { type PlantUmlWords } from "./plantUmlWords";

const SET_VARIABLE = /%set_variable_value\s*\(/giu;
const VARIABLE_ARGUMENT = /[ \t]*(\$?[A-Za-z_]\w*)[ \t]*,/yu;
const QUOTED_START = /[ \t]*(?:"([^"\\]+)"|'([^'\\]+)')[ \t]*/yu;
/** One more piece of a joined text; other operators can give another start. */
const JOINED_PIECE = /\+[ \t]*(?:"[^"]*"|'[^']*'|([$%]?\w+))[ \t]*/yu;
/** The most characters of a joined text that are examined. */
const MAX_JOINED_TEXT = 512;
/** The most variables whose start is followed at once. */
const MAX_STARTS = 64;
const CALL = /(?<![$%\p{L}\p{N}_\u{10000}-\u{10FFFF}])([$%\p{L}\p{N}_\u{10000}-\u{10FFFF}]+)\s*\(/gu;
/** The word of a command, up to the condition of a `!if (`. */
const COMMAND_WORD = /^[^!]*!\s*\w+/u;
/** The functions of PlantUML that change no variable; any other call may change one. */
const CHANGES_NOTHING = /^%(?!eval$|call_|invoke_|retrieve_)\w+$/iu;
const SCOPE = /^(?:local|global)$/iu;

/** The index after the `)` of the call opened just before `from`; -1 when it does not close in time. */
function afterCall(text: string, from: number, limit: number): number {
  let depth = 1;
  for (let index = from; index < limit; index += 1) {
    const character = text[index] as string;
    if (character === '"' || character === "'") {
      index = text.indexOf(character, index + 1);
      if (index < 0) {
        return -1;
      }
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
  }
  return -1;
}

/** The quoted text a joined text starts with, when it goes on to `end` with nothing but joined pieces. */
function startOfJoined(text: string, from: number, end: "," | undefined): string | undefined {
  QUOTED_START.lastIndex = from;
  const quoted = QUOTED_START.exec(text);
  if (!quoted) {
    return undefined;
  }
  const limit = Math.min(text.length, from + MAX_JOINED_TEXT);
  let at = QUOTED_START.lastIndex;
  while (at < limit) {
    JOINED_PIECE.lastIndex = at;
    const piece = JOINED_PIECE.exec(text);
    if (!piece) {
      break;
    }
    at = JOINED_PIECE.lastIndex;
    if (piece[1] && text[at] === "(") {
      at = afterCall(text, at + 1, limit);
      if (at < 0) {
        return undefined;
      }
      while (text[at] === " " || text[at] === "\t") {
        at += 1;
      }
    }
  }
  return text[at] === end ? quoted[1] ?? quoted[2] : undefined;
}

/** Whether a call of the line, other than the ones that set a variable, may change a variable. */
const callsOther = (line: string): boolean => [...line.matchAll(CALL)].some((call) => !CHANGES_NOTHING.test(call[1] as string));

export class PlantUmlBuiltNames {
  /** How the text of a variable starts, while nothing since its assignment can have changed it, and the blocks open then. */
  private readonly starts = new Map<string, { readonly start: string; readonly depth: number }>();
  /** The line being read runs after the lines above it, once. */
  private inOrder = false;

  constructor(
    private readonly words: PlantUmlWords,
    private readonly commands: PlantUmlCommands,
  ) {}

  /** Nothing is known of the lines run before the next one. */
  forget(): void {
    this.starts.clear();
    this.inOrder = false;
  }

  /** Notes the variables a line sets by `%set_variable_value`. */
  set(line: string): void {
    let first = true;
    for (const call of line.matchAll(SET_VARIABLE)) {
      const from = call.index + call[0].length;
      LOAD_JSON_LITERAL.lastIndex = from;
      const literal = LOAD_JSON_LITERAL.exec(line);
      const name = literal ? literal[1] ?? literal[2] ?? "" : undefined;
      if (name !== undefined && this.words.isWord(name)) {
        this.words.define(name, [null], "deferred");
      } else {
        const written = name?.includes("\\") ? "" : name;
        this.words.reserve(written ?? startOfJoined(line, from, ",") ?? (first && this.inOrder ? this.startOfVariable(line, from) : undefined));
      }
      first = false;
    }
    if (!first) {
      this.starts.clear();
    }
  }

  private startOfVariable(line: string, from: number): string | undefined {
    VARIABLE_ARGUMENT.lastIndex = from;
    const name = VARIABLE_ARGUMENT.exec(line)?.[1];
    return name === undefined || callsOther(line) ? undefined : this.starts.get(name)?.start;
  }

  /**
   * Before a line is read: whether it can rely on the known starts, and which ones it ends; `depth`: the blocks
   * open after it. Only drawn lines and assignments are sure to run in the order they are written.
   */
  reach(line: string, depth: number): void {
    this.inOrder = !line.includes("!") || this.commands.assignment.test(line);
    if (this.inOrder) {
      return;
    }
    const otherwise = this.commands.otherwise.test(line);
    for (const [name, known] of this.starts) {
      if (known.depth > depth || (otherwise && known.depth === depth)) {
        this.starts.delete(name);
      }
    }
  }

  /** Follows what a line that was run does to the known starts; `depth`: the blocks open after it. */
  follow(line: string, depth: number): void {
    const { commands } = this;
    if (!trimmedLine(line)) {
      return;
    }
    const assigned = commands.assignment.exec(line);
    if (callsOther(assigned ? line : line.replace(COMMAND_WORD, "")) || !(assigned || [commands.condition, commands.otherwise, commands.endCondition].some((command) => command.test(line)))) {
      this.starts.clear();
      return;
    }
    if (assigned) {
      const name = assigned[1] as string;
      const start = startOfJoined(line, assigned[0].length, undefined);
      // With a scope or a `?` the variable read later may be another one, or keep its text.
      const plain = trimmedLine(trimmedLine(line).slice(1)).startsWith(name) && !SCOPE.test(name) && assigned[2] === undefined;
      this.starts.delete(name);
      if (start !== undefined && plain && this.starts.size < MAX_STARTS) {
        this.starts.set(name, { start, depth });
      }
    }
  }
}
