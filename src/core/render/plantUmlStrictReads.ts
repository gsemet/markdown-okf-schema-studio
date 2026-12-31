/**
 * The second reading of the file-read check of a diagram sent to the PlantUML JAR. The first reading
 * (`plantUmlIncludes.ts`) takes the lines as written; this one follows the steps of PlantUML it knows
 * (`plantUmlLines.ts`), the words of the diagram (`plantUmlWords.ts`) and examines more of
 * the commands that read a file (`plantUmlNamedReads.ts`). It only adds refusals: a diagram is drawn
 * when both readings accept it. A read that this reading finds and cannot follow is refused.
 *
 * This module must not import `vscode`.
 */
import * as path from "../path/hostPath";
import { PlantUmlBuiltNames } from "./plantUmlBuiltNames";
import { commandsOf, type PlantUmlCommands } from "./plantUmlCommands";
import { PlantUmlConstantFunctions } from "./plantUmlConstantFunctions";
import { drawnPieces } from "./plantUmlDrawnText";
import { decodedFile, noteUnusual, otherCharacters, type PlantUmlCharacters, type UnusualCharacters, WRITTEN_CHARACTERS } from "./plantUmlLetters";
import { COMPUTED_NAME, COMPUTED_URL_NAME, FILE_URL } from "./plantUmlLineReads";
import { continues, diagramBlocks, includedLines, type PlantUmlDiagramBlock, type PlantUmlFileKind, readAgain, trimmedLine } from "./plantUmlLines";
import {
  leavesLibrary, PACKED_SPRITE, type PlantUmlNamedRead, PlantUmlNamedReads, type PlantUmlPlace, type PlantUmlReader,
} from "./plantUmlNamedReads";
import { PlantUmlOpenedFiles } from "./plantUmlOpenedFiles";
import {
  MAX_JAR_INCLUDE_DEPTH, MAX_JAR_INCLUDE_SCANS, MAX_JAR_INCLUDED_FILES, MAX_JAR_SCANNED_CHARACTERS, type PlantUmlReadJudge, URL_SCHEME,
} from "./plantUmlReadJudge";
import { type Certainty, PlantUmlWords, type WordValue } from "./plantUmlWords";

const MAX_NAME_LENGTH = 4096;
/** The most nested blocks, and the most parameters they name together: each line is read with them all. */
const MAX_BLOCKS = 64;
/** The most characters of drawn lines read again, and the most texts and characters of one joined line. */
const MAX_DRAWN_CHARACTERS = 512 * 1024;
const MAX_JOINED_TEXTS = 64;
const MAX_JOINED_LENGTH = 65_536;
/** What a line costs beside its characters, drawn or run again. */
const DRAWN_LINE_COST = 64;
const RUN_LINE_COST = 64;
/** The bounds of the reading of a structured value: its text, its nesting and how often it is tried. */
const MAX_VALUE_LENGTH = 256 * 1024;
const MAX_VALUE_NESTING = 100;
const MAX_VALUE_TRIES = 32;

const QUOTED = /^(?:"([^"]*)"|'([^']*)')$/u;
const NUMBER = /^-?\d+(?:\.\d+)?$/u;
const CALLS_OR_VARIABLES = /%\w+\s*\(|\$/u;
const INLINE_RETURN = /\)\s*!?return(?![A-Za-z0-9_])/iu;
const NOT_ASCII_NEXT = /^[^\0-\u007f]/u;
const NOT_ASCII = /[^\0-\u007f]/u;
const PATH_SEPARATOR = /[\\/]/u;
/** What a drawn line holds when it can read a file. */
const DRAWN_READ = /<img|<style|sprite|skin|data:image/iu;

/** The start of a text around the page: such a line reads a file only through a tag or a line break. */
const PAGE_TEXT = /^[ \t]*(title|caption|header|footer)[ \t]/iu;
const TAG_OR_BREAK = /[<{&%\\\p{Co}]|(?!\t)\p{Cc}/u;

type Place = PlantUmlPlace;

interface Frame {
  readonly kind: "if" | "while" | "foreach" | "procedure" | "definelong";
  readonly params: readonly string[];
  /** The word of a `!ifndef`: its definition inside is made when it was not before. */
  guard?: string;
}

/** What a line does to the blocks and words; the words change once its own reads are examined. */
interface Effect {
  readonly params: readonly string[];
  readonly deferred: boolean;
  /** The line draws nothing. */
  readonly command: boolean;
  /** The line opens, turns or closes a block. */
  readonly block: boolean;
  apply(here: Place): void;
}

const EFFECT: Effect = { params: [], deferred: false, command: true, block: false, apply: () => undefined };
const NO_EFFECT: Effect = { ...EFFECT, command: false };
const BLOCK_EFFECT: Effect = { ...EFFECT, block: true };

/** A value written over several lines: PlantUML adds the next line until it can read it. */
class OpenValue {
  private readonly pieces: string[] = [];
  private length = 0;
  private depth = 0;
  private inText = false;
  private tries = 0;

  /** Whether the value may still go on after this line. */
  public isOpenAfter(line: string): boolean {
    this.pieces.push(line);
    this.length += line.length;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index] as string;
      if (this.inText) {
        index += character === "\\" ? 1 : 0;
        this.inText = character !== '"';
      } else if (character === '"') {
        this.inText = true;
      } else if (character === "{" || character === "[") {
        this.depth += 1;
        this.tries = this.depth > MAX_VALUE_NESTING ? MAX_VALUE_TRIES : this.tries;
      } else if (character === "}" || character === "]") {
        this.depth -= 1;
      }
    }
    if (this.depth > 0 || this.tries >= MAX_VALUE_TRIES || this.length > MAX_VALUE_LENGTH) {
      return true;
    }
    this.tries += 1;
    try {
      JSON.parse(this.pieces.join(""));
      return false;
    } catch {
      return true;
    }
  }
}

/** What one text of the diagram has open: a value, and a part with its lines. */
interface OpenText {
  value?: OpenValue;
  /** The line may be a piece of the value, not a command. */
  inValue?: boolean;
  part?: { readonly name: string; readonly lines: string[] };
}

interface QueuedLine {
  readonly line: string;
  readonly place: Place;
  /** Its number among the lines run. */
  readonly step: number;
  readonly command: boolean;
}

interface DiagramReading {
  readonly judge: PlantUmlReadJudge;
  readonly opened: PlantUmlOpenedFiles;
  readonly characters: PlantUmlCharacters;
  readonly commands: PlantUmlCommands;
  readonly unusual: UnusualCharacters;
  readonly namesDiagrams: boolean;
  /** What was read so far, for all the diagrams of the source. */
  readonly spent: { readonly files: Set<string>; scans: number; characters: number; drawn: number };
}

/** The reading of one diagram. */
class StrictReading implements PlantUmlReader {
  /** The blocks of the diagram cannot be followed: no definition is sure to be made. */
  public broken = false;
  public readonly namesDiagrams: boolean;
  private readonly words: PlantUmlWords;
  private readonly built: PlantUmlBuiltNames;
  private readonly constants: PlantUmlConstantFunctions;
  private readonly named: PlantUmlNamedReads;
  private readonly judge: PlantUmlReadJudge;
  private readonly commands: PlantUmlCommands;
  private readonly frames: Frame[] = [];
  private readonly queue: QueuedLine[] = [];
  private readonly parts = new Map<string, string[][]>();
  private readonly active = new Set<string>();
  /** The files followed in this diagram, and the version of the words at the start of each reading. */
  private readonly followed = new Set<string>();
  private readonly readAt = new Map<string, number>();
  private open: OpenText = {};
  private step = 0;
  /** A diagram inside a text was started. */
  private inner = false;
  /** The drawn texts that go on with the next drawn line. */
  private carried: string[] = [];

  public constructor(private readonly context: DiagramReading) {
    this.judge = context.judge;
    this.commands = context.commands;
    this.namesDiagrams = context.namesDiagrams;
    this.words = new PlantUmlWords(context.characters);
    this.built = new PlantUmlBuiltNames(this.words, this.commands);
    this.constants = new PlantUmlConstantFunctions(this.words);
    this.named = new PlantUmlNamedReads(this.judge, this.commands, this.words, this.built, this.constants, this);
  }

  public async diagram(block: PlantUmlDiagramBlock, uncertain: boolean): Promise<string | undefined> {
    const place: Place = { base: this.judge.root, params: new Set(), styled: block.styled, depth: 0, uncertain, later: false };
    const refusal = await this.lines(block.lines, place);
    if (refusal) {
      return refusal;
    }
    this.broken ||= this.frames.length > 0 || this.open.part !== undefined;
    this.carried = [];
    let last = -1;
    for (const { line, place: queued, step, command } of this.queue) {
      if (this.carried.length > 0 && step !== last + 1) {
        return this.judge.unchecked(shortened(line));
      }
      last = step;
      const here = { ...queued, later: true, queued: true };
      if (!command && this.isQuiet(line, here)) {
        continue;
      }
      const late = await this.named.line(line, here) ?? (command ? undefined : await this.drawn(line, here));
      if (late) {
        return late;
      }
    }
    return this.carried.length > 0 ? this.judge.unchecked(shortened(this.carried[0] as string)) : undefined;
  }

  private async lines(lines: readonly string[], place: Place): Promise<string | undefined> {
    for (const line of lines) {
      const effect = this.effectOf(line);
      this.followOpenText(line, effect);
      const params = new Set([...place.params, ...this.frames.flatMap((frame) => frame.params), ...effect.params]);
      if (this.frames.length > MAX_BLOCKS || params.size > MAX_BLOCKS || (effect.block && this.carried.length > 0)) {
        return this.judge.unchecked(shortened(line));
      }
      const here: Place = { ...place, params };
      const deferred = effect.deferred || this.frames.some((frame) => frame.kind !== "if");
      const texts = deferred || place.again ? readAgain(line) : [line];
      if (!texts) {
        return this.judge.unchecked(shortened(line));
      }
      this.step += 1;
      const followed = texts.length === 1 && !place.partial && !this.broken && !this.open.inValue && !this.open.value;
      if (followed) {
        this.built.reach(line, this.frames.length);
      } else {
        this.built.forget();
      }
      this.constants.follow(line, followed && !place.uncertain && !place.later, deferred, this.frames.length);
      for (const [index, text] of texts.entries()) {
        const does = index === 0 ? effect : this.effectAgain(text);
        if (deferred && !place.later) {
          this.queue.push({ line: text, place: here, step: this.step, command: does.command });
        }
        if (does === NO_EFFECT && this.isQuiet(text, here)) {
          continue;
        }
        const refusal = await this.lineText(text, does, here);
        if (refusal) {
          return refusal;
        }
      }
      if (followed) {
        this.built.follow(line, this.frames.length);
      }
    }
    return undefined;
  }

  /** Whether a drawn line has nothing to examine: most lines, passed over at once to stay fast. */
  private isQuiet(line: string, here: Place): boolean {
    return this.carried.length === 0 && !continues(line) && !line.includes("{{") && !this.named.mayRead(line)
      && !this.words.holds(line, here.params);
  }

  /** Reads one text of a line, then applies what it defines. */
  private async lineText(line: string, effect: Effect, here: Place): Promise<string | undefined> {
    const refusal = await this.named.line(line, here) ?? (effect.command ? undefined : await this.drawn(line, here));
    if (!refusal) {
      effect.apply(here);
    }
    return refusal;
  }

  /** The effect of a line whose comments are taken out again: its block is known already. */
  private effectAgain(line: string): Effect {
    const frames = [...this.frames];
    const effect = this.effectOf(line);
    this.broken ||= effect.block;
    this.frames.splice(0, this.frames.length, ...frames);
    return effect;
  }

  /** Follows the part and the value the line stands in. */
  private followOpenText(line: string, effect: Effect): void {
    this.open.inValue = this.open.value !== undefined;
    if (this.open.value) {
      this.broken ||= effect.block;
      this.open.value = this.open.value.isOpenAfter(line) ? this.open.value : undefined;
    } else {
      const assigned = this.commands.assignment.exec(line);
      const expression = assigned && !this.commands.define.test(line) ? line.slice(assigned[0].length).trimStart() : "";
      if (/^[{[]/u.test(expression)) {
        const value = new OpenValue();
        this.open.value = value.isOpenAfter(expression) ? value : undefined;
      }
    }
    const start = this.commands.startPart.exec(line);
    if (start) {
      this.broken ||= this.open.part !== undefined;
      this.open.part = { name: start[1] as string, lines: [] };
    } else if (this.commands.endPart.test(line)) {
      const part = this.open.part;
      // The reading of the text cannot be followed after such a part.
      this.broken ||= !part || part.lines.length === 0;
      if (part) {
        const versions = this.parts.get(part.name) ?? [];
        versions.push(part.lines);
        this.parts.set(part.name, versions);
      }
      this.open.part = undefined;
    } else {
      this.open.part?.lines.push(line);
    }
  }

  private certainty(place: Place, word?: string): Certainty {
    if (place.later || this.frames.some((frame) => frame.kind !== "if")) {
      return "deferred";
    }
    const conditional = this.frames.some((frame) =>
      word === undefined || frame.guard !== word || this.words.isDefined(word) || this.words.functions.has(word));
    return conditional || place.uncertain || this.broken || this.open.inValue ? "maybe" : "certain";
  }

  /** The values a text can be stored as; null when one of them is not known. */
  private valuesOf(text: string, place: Place): WordValue[] {
    const texts = text.length > MAX_NAME_LENGTH ? "computed" : this.words.replace(text, place.params, place.later);
    return typeof texts === "string" ? [null] : texts.map((made) => CALLS_OR_VARIABLES.test(made) ? null : made);
  }

  private end(kind: Frame["kind"]): Effect {
    if (this.frames[this.frames.length - 1]?.kind === kind) {
      this.frames.pop();
    } else {
      this.broken = true;
    }
    return BLOCK_EFFECT;
  }

  private start(frame: Frame, line: string, match: RegExpExecArray): Effect {
    this.frames.push(frame);
    // Whether a keyword or a name ends before such a letter is up to the Java that runs the JAR.
    this.broken ||= NOT_ASCII_NEXT.test(line.slice(match[0].length));
    return BLOCK_EFFECT;
  }

  /** The effect of a line on the blocks and words. A block is opened or closed at once. */
  private effectOf(line: string): Effect {
    if (!line.includes("!")) {
      return NO_EFFECT;
    }
    let match = this.commands.legacyFunction.exec(line);
    if (match) {
      const name = match[1] as string;
      const close = line.indexOf(")", match[0].length);
      const params = this.parameters(line.slice(match[0].length, close < 0 ? undefined : close));
      this.constants.declare(name);
      return { ...EFFECT, params, deferred: true, apply: () => this.words.define(name, [null], "deferred") };
    }
    match = this.commands.longDefine.exec(line);
    if (match) {
      const name = match[1] as string;
      const open = line.indexOf("(", match[0].length);
      const close = line.lastIndexOf(")");
      const params = open < 0 || close < open ? [] : this.parameters(line.slice(open + 1, close));
      this.start({ kind: "definelong", params }, line, match);
      this.broken ||= NOT_ASCII.test(name);
      this.constants.declare(name);
      return { ...BLOCK_EFFECT, params, deferred: true, apply: () => this.words.define(name, [null], "deferred") };
    }
    match = this.commands.define.exec(line);
    if (match) {
      const name = match[1] as string;
      const rest = line.slice(match[0].length);
      const sure = !NOT_ASCII.test(name) && !NOT_ASCII_NEXT.test(rest);
      return {
        ...EFFECT,
        apply: (here) => {
          const certainty = this.certainty(here, name);
          const text = trimmedLine(rest);
          this.words.define(name, this.valuesOf(text, here), certainty === "certain" && !sure ? "maybe" : certainty);
          if (certainty === "deferred") {
            this.words.defineAgain(name, text, here.params, () => this.valuesOf(text, { ...here, later: true }));
          }
        },
      };
    }
    match = this.commands.assignment.exec(line);
    if (match) {
      const name = match[1] as string;
      const expression = trimmedLine(line.slice(match[0].length));
      const conditional = match[2] !== undefined;
      return { ...EFFECT, apply: (here) => this.assign(name, expression, conditional, here) };
    }
    return this.blockEffect(line);
  }

  private blockEffect(line: string): Effect {
    const { commands } = this;
    let match = commands.callable.exec(line);
    if (match) {
      this.constants.declare(match[2] as string);
      const open = line.indexOf("(", match[0].length);
      const inline = (match[1] as string).toLowerCase() === "function" ? INLINE_RETURN.exec(line) : null;
      const close = inline ? inline.index : line.lastIndexOf(")");
      const list = open < 0 || close < open ? "" : line.slice(open + 1, close);
      const params = this.parameters(list);
      if (inline) {
        this.broken ||= /["'(]/u.test(list);
        return { ...EFFECT, params, deferred: true };
      }
      return this.start({ kind: "procedure", params }, line, match);
    }
    if ((match = commands.endBlock.exec(line))) {
      return this.end((match[1] as string).toLowerCase() === "definelong" ? "definelong" : "procedure");
    }
    if ((match = commands.condition.exec(line))) {
      return this.start({ kind: "if", params: [], guard: commands.guard.exec(line)?.[1] }, line, match);
    }
    if (commands.otherwise.test(line)) {
      const top = this.frames[this.frames.length - 1];
      if (top) {
        top.guard = undefined;
      }
      return BLOCK_EFFECT;
    }
    if (commands.endCondition.test(line)) {
      return this.end("if");
    }
    if ((match = commands.whileLoop.exec(line))) {
      return this.start({ kind: "while", params: [] }, line, match);
    }
    if (commands.endWhile.test(line)) {
      return this.end("while");
    }
    if ((match = commands.foreach.exec(line))) {
      const name = match[1];
      if (name) {
        this.words.define(name, [null], "deferred");
      }
      return this.start({ kind: "foreach", params: [] }, line, match);
    }
    if (commands.endForeach.test(line)) {
      return this.end("foreach");
    }
    if ((match = commands.undefine.exec(line))) {
      const name = match[1] as string;
      return { ...EFFECT, apply: (here) => this.words.undefine(name, this.certainty(here)) };
    }
    const silent = [
      commands.include, commands.includePart, commands.includeDefinition, commands.importFile, commands.theme, commands.startPart,
      commands.endPart, commands.silent,
    ];
    return silent.some((command) => command.test(line)) ? EFFECT : NO_EFFECT;
  }

  private parameters(list: string): string[] {
    return list.split(",").flatMap((piece) => this.commands.parameter.exec(piece)?.[1] ?? []);
  }

  private assign(name: string, expression: string, conditional: boolean, place: Place): void {
    const quoted = QUOTED.exec(expression);
    let values: WordValue[] = [null];
    if (quoted) {
      values = [quoted[1] ?? quoted[2] ?? ""];
    } else if (NUMBER.test(expression)) {
      values = [expression];
    } else if (this.commands.oneName.test(expression)) {
      const texts = this.words.replace(expression, place.params, place.later);
      values = typeof texts === "string" ? [null] : texts;
    }
    let certainty = this.certainty(place, name);
    if (conditional && certainty === "certain" && this.words.isDefined(name)) {
      certainty = "maybe";
    }
    this.words.define(name, values, certainty);
    if (certainty === "deferred" && !quoted && this.commands.oneName.test(expression)) {
      this.words.defineAgain(name, expression, place.params, () => this.valuesOf(expression, { ...place, later: true }));
    }
  }

  /** Examines what a line draws: its words replaced, cut into the lines PlantUML draws and joined to the line before. */
  private async drawn(line: string, place: Place): Promise<string | undefined> {
    this.inner ||= line.includes("{{");
    const { texts, complete, everyValue } = this.words.drawn(line, place.params, place.later);
    if (!complete && [line, ...texts].some((text) => PATH_SEPARATOR.test(text)) && !(everyValue && this.isPlainPageText(line, texts, place))) {
      return this.judge.unchecked(shortened(line));
    }
    for (const text of texts) {
      const refusal = await this.drawnText(text, line, place);
      if (refusal) {
        return refusal;
      }
    }
    return this.join(line, texts, place);
  }

  /** Whether a line is a text around the page that no value of its words can turn into a read. */
  private isPlainPageText(line: string, texts: readonly string[], place: Place): boolean {
    const start = PAGE_TEXT.exec(line)?.[1];
    return start !== undefined && this.carried.length === 0 && !this.words.holds(start, place.params)
      && ![line, ...texts].some((text) => TAG_OR_BREAK.test(text));
  }

  private async drawnText(text: string, line: string, place: Place): Promise<string | undefined> {
    const pieces = drawnPieces(text);
    this.inner ||= text.includes("{{");
    const here = { ...place, styled: place.styled || this.inner };
    for (const piece of new Set([text, ...pieces])) {
      if ((piece === line && here.styled === place.styled) || !DRAWN_READ.test(piece)) {
        continue;
      }
      this.context.spent.drawn += piece.length + DRAWN_LINE_COST;
      if (this.context.spent.drawn > MAX_DRAWN_CHARACTERS) {
        return this.judge.unchecked(shortened(line));
      }
      const refusal = await this.named.drawnLine(piece, here);
      if (refusal) {
        return refusal;
      }
    }
    return undefined;
  }

  /** Some diagrams join their lines once more when they are drawn. */
  private async join(line: string, texts: readonly string[], place: Place): Promise<string | undefined> {
    if (place.styled && !this.inner) {
      return undefined;
    }
    if (this.carried.length === 0) {
      this.carried = texts.filter(continues);
      return undefined;
    }
    // What a call draws is joined too, and is not known here.
    const calls = this.words.replace(line, place.params, place.later) === "computed" && line.includes("(");
    const joined = this.carried.flatMap((start) => texts.map((text) => start.slice(0, -1) + text));
    if (calls || joined.length > MAX_JOINED_TEXTS || joined.some((text) => text.length > MAX_JOINED_LENGTH)) {
      return this.judge.unchecked(shortened(line));
    }
    this.carried = [...joined, ...texts].filter(continues);
    for (const text of joined) {
      const refusal = continues(text) ? undefined : await this.drawnText(text, line, place);
      if (refusal) {
        return refusal;
      }
    }
    return undefined;
  }

  public async replay(name: string, place: Place): Promise<string | undefined> {
    const versions = this.parts.get(name) ?? [];
    // The lines the part has at this moment are the ones run.
    for (const lines of [...versions]) {
      if (!this.spend(place, lines.reduce((sum, line) => sum + line.length + RUN_LINE_COST, 0))) {
        return this.judge.unchecked(name);
      }
      const refusal = await this.nested(lines, { ...place, depth: place.depth + 1, uncertain: place.uncertain || versions.length > 1, again: true, partial: true });
      if (refusal) {
        return refusal;
      }
    }
    return undefined;
  }

  /** Runs the lines of a file or of a part: what they leave open is closed. */
  private async nested(lines: readonly string[], place: Place): Promise<string | undefined> {
    const outer = this.open;
    const depth = this.frames.length;
    this.open = {};
    this.built.forget();
    const refusal = await this.lines(lines, { ...place, queued: false });
    this.built.forget();
    this.broken ||= this.open.part !== undefined || this.frames.length !== depth;
    this.frames.length = Math.min(depth, this.frames.length);
    this.open = outer;
    return refusal;
  }

  /** Counts one more text to run; false when there are too many. */
  private spend(place: Place, size: number): boolean {
    const { spent } = this.context;
    if (place.depth >= MAX_JAR_INCLUDE_DEPTH || spent.scans >= MAX_JAR_INCLUDE_SCANS || spent.characters + size > MAX_JAR_SCANNED_CHARACTERS) {
      return false;
    }
    spent.scans += 1;
    spent.characters += size;
    return true;
  }

  public async read(name: string, read: PlantUmlNamedRead, place: Place): Promise<string | undefined> {
    const kind = read.kind === "include" || read.kind === "theme" || read.kind === "part" ? read.kind : undefined;
    if (!name) {
      return undefined;
    }
    if (name.startsWith(PACKED_SPRITE) && leavesLibrary(name.slice(PACKED_SPRITE.length))) {
      return this.judge.outside(name);
    }
    if ((name === "~" || name.startsWith("~/")) && (kind !== undefined || (read.replaced && read.kind !== "import"))) {
      return this.judge.outside(name);
    }
    if (FILE_URL.test(name)) {
      return this.judge.computed(name);
    }
    if (read.urls?.test(name)) {
      return undefined;
    }
    if ((URL_SCHEME.test(name) ? COMPUTED_URL_NAME : COMPUTED_NAME).test(name)) {
      return this.judge.computed(name);
    }
    // Too long to be examined as a file.
    if (name.length > MAX_NAME_LENGTH) {
      return name.includes("..") || path.isAbsolute(name) ? this.judge.unchecked(name) : undefined;
    }
    const fromLaunch = kind !== undefined && name.startsWith("::");
    const candidates = [
      { name, launched: false },
      ...(fromLaunch ? [{ name: name.slice(2).replace(/^\//u, ""), launched: true }] : []),
    ];
    // The files found, each with its text.
    const found = new Map<string, { source: string; sure: boolean }>();
    for (const candidate of candidates) {
      if (!candidate.name) {
        continue;
      }
      // An absolute path is written with the separators of the platform.
      const written = path.isAbsolute(candidate.name) ? candidate.name.split(path.sep).join("/") : candidate.name;
      if (written.includes("\\")) {
        return this.judge.outside(name);
      }
      for (const base of new Set(candidate.launched ? [this.judge.root] : [this.judge.root, place.base])) {
        const file = await this.context.opened.fileOf(base, written, name, kind !== undefined);
        if (file.refusal) {
          return file.refusal;
        }
        if (file.path !== undefined) {
          const sure = candidate.launched || (!fromLaunch && base === place.base);
          found.set(file.path, { source: file.source, sure: sure || found.get(file.path)?.sure === true });
        }
      }
    }
    if (!kind) {
      return undefined;
    }
    for (const [file, { source, sure }] of [...found].sort((first, second) => Number(first[1].sure) - Number(second[1].sure))) {
      const refusal = await this.follow(file, source, kind, read, { ...place, uncertain: place.uncertain || read.uncertain === true || !sure }, name);
      if (refusal) {
        return refusal;
      }
    }
    return undefined;
  }

  private async follow(
    file: string,
    source: string,
    kind: PlantUmlFileKind,
    read: PlantUmlNamedRead,
    place: Place,
    shown: string,
  ): Promise<string | undefined> {
    const selected = read.selected === true;
    const key = `${kind}\0${String(place.later)}\0${String(selected)}\0${[...place.params].join(",")}\0${file}`;
    const version = this.words.version;
    if (this.active.has(file) || this.readAt.get(key) === version) {
      return undefined;
    }
    const { spent, characters, unusual } = this.context;
    if ((!spent.files.has(file) && spent.files.size >= MAX_JAR_INCLUDED_FILES) || !this.spend(place, source.length)) {
      return this.judge.unchecked(shown);
    }
    noteUnusual(source, unusual);
    const texts = [...new Set([source, decodedFile(source, characters)])].map((text) => includedLines(text, kind, selected, characters));
    const readings = texts.flatMap((text) => text.readings);
    spent.characters += readings.reduce((sum, lines) => sum + lines.length * RUN_LINE_COST, 0);
    const uncertain = place.uncertain || readings.length > 1 || texts.some((text) => text.uncertain) || this.followed.has(file);
    spent.files.add(file);
    this.followed.add(file);
    this.active.add(file);
    let refusal: string | undefined;
    for (const lines of readings) {
      refusal ??= await this.nested(lines, {
        ...place,
        base: kind === "theme" ? place.base : path.dirname(file),
        depth: place.depth + 1,
        uncertain,
        again: kind === "part",
        partial: place.partial === true || kind === "part" || selected,
      });
    }
    this.active.delete(file);
    this.readAt.set(key, version);
    return refusal;
  }
}

const shortened = (line: string): string => trimmedLine(line).slice(0, 80);

/** The refusal of a source whose characters are read in one way. */
async function readingOf(
  judge: PlantUmlReadJudge,
  opened: PlantUmlOpenedFiles,
  source: string,
  characters: PlantUmlCharacters,
  unusual: UnusualCharacters,
): Promise<string | undefined> {
  const blocks = diagramBlocks(characters.decode(source), characters);
  if (!blocks) {
    return judge.unchecked("@unpause");
  }
  const context: DiagramReading = {
    judge, opened, characters, unusual,
    commands: commandsOf(characters),
    namesDiagrams: blocks.some((block) => block.named),
    spent: { files: new Set(), scans: 0, characters: 0, drawn: 0 },
  };
  for (const block of blocks) {
    const reading = new StrictReading(context);
    const refusal = await reading.diagram(block, false)
      ?? (reading.broken ? await new StrictReading(context).diagram(block, true) : undefined);
    if (refusal) {
      return refusal;
    }
  }
  return undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-016
// @implements_req SwRS-MDOKFSTUDIO-DIAG-048
/**
 * The refusal message of the second reading of a diagram source for the PlantUML JAR; undefined when
 * it finds no read outside the workspace folder and none it cannot follow.
 */
export async function findStrictPlantUmlRead(judge: PlantUmlReadJudge, source: string): Promise<string | undefined> {
  const opened = new PlantUmlOpenedFiles(judge);
  const unusual: UnusualCharacters = { other: false, recent: false, space: false };
  noteUnusual(source, unusual);
  const refusal = await readingOf(judge, opened, source, WRITTEN_CHARACTERS, unusual);
  if (refusal) {
    return refusal;
  }
  for (const characters of otherCharacters(unusual)) {
    const other = await readingOf(judge, opened, source, characters, unusual);
    if (other) {
      return other;
    }
  }
  return undefined;
}
