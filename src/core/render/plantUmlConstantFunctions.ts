/**
 * The functions of a diagram sent to the PlantUML JAR that always return the same written text, for the
 * second reading of the file-read check (`plantUmlStrictReads.ts`). A path that calls one of them is
 * examined with that text in place of the call. Any other call keeps the path unknown, and so does any doubt
 * about the text it returns.
 *
 * This module must not import `vscode`.
 */
import { type PlantUmlWords } from "./plantUmlWords";

const TEXT = '"([\\w./-]+)"';
/** A function without parameters: its first line, or the whole of it with its text. */
const FUNCTION_LINE = new RegExp(`^[ \\t]*!function[ \\t]+([A-Za-z_]\\w*)\\(\\)[ \\t]*(?:!?return[ \\t]+${TEXT})?[ \\t]*$`, "u");
const RETURN_LINE = new RegExp(`^[ \\t]*!return[ \\t]+${TEXT}[ \\t]*$`, "u");
const END_LINE = /^[ \t]*!endfunction[ \t]*$/u;
/** A path of plain names, some of them called without an argument. */
const PATH = /^[\w./()-]+$/u;
const PATH_CALL = /(?<!\w)([A-Za-z_]\w*)\(\)/gu;
const MAX_PATH_LENGTH = 4096;

export class PlantUmlConstantFunctions {
  /** Whether each function has one definition only. */
  private readonly single = new Map<string, boolean>();
  private readonly texts = new Map<string, string>();
  /** The function whose lines are being read, with its text once it is known. */
  private opened: { readonly name: string; readonly text?: string } | undefined;
  /** The line being read runs once, here, with the definitions made so far. */
  private now = false;
  private lost = false;

  constructor(private readonly words: PlantUmlWords) {}

  /** Notes a definition of a function or procedure of any form. */
  declare(name: string): void {
    this.words.functions.add(name);
    const before = this.single.get(name);
    if (before !== false) {
      this.single.set(name, before === undefined);
      // A file that calls the function is read again.
      this.words.version += 1;
    }
  }

  /** Lines that are not read here may define any function. */
  giveUp(): void {
    this.words.version += this.lost ? 0 : 1;
    this.lost = true;
  }

  /** Follows a line before its reads are examined. `sure`: it is run or kept as written; `deferred`: it runs later or again; `depth`: the blocks open after it. */
  follow(line: string, sure: boolean, deferred: boolean, depth: number): void {
    const { opened } = this;
    this.now = sure && !deferred;
    this.opened = undefined;
    if (!sure || !line.includes("!")) {
      return;
    }
    const defined = FUNCTION_LINE.exec(line);
    if (defined) {
      const name = defined[1] as string;
      if (defined[2] === undefined) {
        this.opened = depth === 1 ? { name } : undefined;
      } else if (depth === 0) {
        this.texts.set(name, defined[2]);
      }
    } else if (opened && opened.text === undefined) {
      const text = RETURN_LINE.exec(line)?.[1];
      this.opened = text === undefined ? undefined : { name: opened.name, text };
    } else if (opened?.text !== undefined && depth === 0 && END_LINE.test(line)) {
      this.texts.set(opened.name, opened.text);
    }
  }

  /** The path with the text of each function it calls; undefined when the path calls none or is not known. */
  textOf(path: string, params: ReadonlySet<string>): string | undefined {
    const { words } = this;
    if (!this.now || this.lost || path.length > MAX_PATH_LENGTH || !path.includes("()") || !PATH.test(path) || words.mayBeBuilt(path)) {
      return undefined;
    }
    let known = true;
    const text = path.replace(PATH_CALL, (_call, name: string) => {
      const returned = this.single.get(name) === true && !params.has(name) && !words.isDefined(name) ? this.texts.get(name) : undefined;
      known &&= returned !== undefined && !words.holds(returned, params);
      return returned ?? "";
    });
    const written = path.replace(PATH_CALL, "()");
    return known && !/[()]/u.test(text) && !words.holds(written, params) ? text : undefined;
  }
}
