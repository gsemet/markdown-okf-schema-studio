/**
 * The files the commands of one line of a diagram sent to the PlantUML JAR name, for the second
 * reading of the file-read check (`plantUmlStrictReads.ts`), which decides what each name opens.
 *
 * This module must not import `vscode`.
 */
import { type PlantUmlBuiltNames } from "./plantUmlBuiltNames";
import { COMMAND_SPACE, type PlantUmlCommands } from "./plantUmlCommands";
import { type PlantUmlConstantFunctions } from "./plantUmlConstantFunctions";
import {
  createFinder, DRAWN_SPRITE, imageArguments, IMAGE_URL, LOAD_JSON_CALL, LOAD_JSON_LITERAL, SPRITE_LINE, spriteNames, WEB_URL,
  withoutTrailingComment,
} from "./plantUmlLineReads";
import { type PlantUmlFileKind, trimmedLine, withoutLeadingSpace } from "./plantUmlLines";
import { type PlantUmlReadJudge } from "./plantUmlReadJudge";
import { type PlantUmlWords } from "./plantUmlWords";

/** One optional quote on each side of the name, none inside. */
const STYLE_IMPORT = new RegExp(`^<style${COMMAND_SPACE}*\\w+${COMMAND_SPACE}*=${COMMAND_SPACE}*(?!${COMMAND_SPACE})(.*)>$`, "isu");
const STYLE_QUOTE = "'\u2018\u2019\"\u201c\u201d\ue121";
const STYLE_NAME = new RegExp(`^[${STYLE_QUOTE}]?([^${STYLE_QUOTE}]*)[${STYLE_QUOTE}]?$`, "u");
const INDIRECT_CALL = /%(call_user_func|invoke_\w+|retrieve_procedure)\s*\(/giu;
const READING_FUNCTION = /^%(?:load_json|eval|call_user_func|invoke_\w+|retrieve_procedure|set_variable_value)$/iu;
const EVALUATION = /%(eval)\s*\(/giu;
export const PACKED_SPRITE = "data:image/png;spm ";
const PACKED_SPRITES = /data:image\/png;spm /giu;
const BASE64_IMAGE = /^data:image\/[\w+.-]+;base64,/u;
/** What PlantUML takes off the start of some lines. */
const CONTROL_START = /^[\0-\u0020]+/u;
/** What a line holds when one of its commands or functions can read a file. */
const MAY_READ = /[!%<\ue000-\ue0ff]|sprite|skin|data:image/iu;
const LEAVES_LIBRARY = /\\|(?<![^\\/ ])\.\.(?![^\\/>"{}\s])/gu;
const END_OF_PACKED_NAME = /[>"{}]/gu;

const THEME_FROM = / from /iu;
/**
 * PlantUML looks for ` from ` in the lower case of the text and cuts the text as written there. The
 * lower case of these letters can be longer, by one or two characters, or shorter; which ones depends
 * on the language of the Java that runs, and a letter can also come from another character set.
 */
const LONGER_BY_TWO = /[\u00cc\u00cd\u0128]/gu;
const LONGER_BY_ONE = /[\u00dd\u0130]|[IJ\u012e](?=[^\0-\u007f])/gu;
const SHORTER = /\u0307/gu;
/** The most places the cut can move over; a name with more of these letters is not checked. */
const MAX_THEME_CUTS = 8;

/** Where PlantUML can cut the text of a `!theme` written with ` from ` at `at`; undefined when there are too many places. */
function themeCuts(text: string, at: number): number[] | undefined {
  const name = text.slice(0, at);
  const count = (letters: RegExp): number => name.match(letters)?.length ?? 0;
  const first = at - count(SHORTER);
  const last = at + 2 * count(LONGER_BY_TWO) + count(LONGER_BY_ONE);
  if (last - first > MAX_THEME_CUTS) {
    return undefined;
  }
  const others = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  return [at, ...others.filter((cut) => cut !== at && cut + " from ".length <= text.length)];
}

/** Where a line stands. */
export interface PlantUmlPlace {
  /** The folder of the file that reads. */
  readonly base: string;
  readonly params: ReadonlySet<string>;
  /** One of the diagrams that are only styled. */
  readonly styled: boolean;
  readonly depth: number;
  /** Definitions made here are not sure to be made. */
  readonly uncertain: boolean;
  /** A second look, after the whole diagram. */
  readonly later: boolean;
  /** The words of the line are replaced already. */
  readonly final?: boolean;
  /** The comments of the lines are taken out again when they run. */
  readonly again?: boolean;
  /** Which lines run is not known. */
  readonly partial?: boolean;
  /** The line was read once already. */
  readonly queued?: boolean;
}

export interface PlantUmlNamedRead {
  readonly kind: PlantUmlFileKind | "import" | "other";
  /** The names PlantUML does not open as files here. */
  readonly urls?: RegExp;
  /** A word of the name was replaced. */
  readonly replaced: boolean;
  /** Which lines of the file run is not known. */
  readonly selected?: boolean;
  readonly uncertain?: boolean;
}

type Read = PlantUmlNamedRead;
type Place = PlantUmlPlace;

/** What the reading of the whole diagram answers. */
export interface PlantUmlReader {
  /** Refuses a name that leaves the workspace or cannot be checked, and reads the file it follows. */
  read(name: string, read: PlantUmlNamedRead, place: PlantUmlPlace): Promise<string | undefined>;
  /** Runs a part of the diagram again. */
  replay(name: string, place: PlantUmlPlace): Promise<string | undefined>;
  /** Whether another diagram of the source can be run by its name. */
  readonly namesDiagrams: boolean;
}

const isLibraryName = (name: string): boolean => name.startsWith("<") && name.endsWith(">");

export const leavesLibrary = (name: string): boolean => {
  LEAVES_LIBRARY.lastIndex = 0;
  return LEAVES_LIBRARY.test(name);
};

export class PlantUmlNamedReads {
  public constructor(
    private readonly judge: PlantUmlReadJudge,
    private readonly commands: PlantUmlCommands,
    private readonly words: PlantUmlWords,
    private readonly built: PlantUmlBuiltNames,
    private readonly constants: PlantUmlConstantFunctions,
    private readonly reader: PlantUmlReader,
  ) {}

  /** Whether a command or a function of the line can read a file. */
  public mayRead(line: string): boolean {
    return MAY_READ.test(line);
  }

  /** Examines every read of a line. */
  public async line(line: string, place: Place): Promise<string | undefined> {
    if (!this.mayRead(line)) {
      return undefined;
    }
    return await this.fileCommand(line.replace(CONTROL_START, ""), place)
      ?? await this.styleRead(line, place)
      ?? await this.functionReads(line, place)
      ?? await this.drawnReads(line, place);
  }

  /** Examines the reads a line makes once the preprocessor has run. */
  public async drawnLine(line: string, place: Place): Promise<string | undefined> {
    const final = { ...place, final: true };
    return await this.styleRead(line, final) ?? await this.drawnReads(line, final);
  }

  /** The texts `text` can be; a refusal when they are not known. */
  private replaced(text: string, place: Place): { texts: string[]; refusal?: undefined } | { texts?: undefined; refusal: string } {
    const texts = place.final ? [text] : this.words.replace(text, place.params, place.later);
    if (texts === "computed") {
      return { refusal: this.judge.computed(text) };
    }
    return texts === "unchecked" ? { refusal: this.judge.unchecked(text) } : { texts };
  }

  /** `!include`, `!includesub`, `!includedef`, `!import` and `!theme`. */
  private async fileCommand(line: string, place: Place): Promise<string | undefined> {
    const theme = this.commands.theme.exec(line);
    if (theme) {
      this.constants.giveUp();
      return this.theme(withoutLeadingSpace(line.slice(theme[0].length)), place);
    }
    if (this.reader.namesDiagrams && this.commands.includeDefinition.test(line)) {
      return this.judge.computed(trimmedLine(line));
    }
    const include = this.commands.include.exec(line);
    const part = this.commands.includePart.exec(line);
    const match = include ?? part ?? this.commands.importFile.exec(line);
    if (!match) {
      return undefined;
    }
    const what = trimmedLine(withoutLeadingSpace(line.slice(match[0].length)));
    const called = include && !place.later ? this.constants.textOf(what, place.params) : undefined;
    const { texts, refusal } = called === undefined ? this.replaced(what, place) : { texts: [called] };
    if (!texts) {
      return refusal;
    }
    if (!include && !part) {
      this.constants.giveUp();
    }
    for (const text of texts) {
      const replaced = text !== what;
      let read: Promise<string | undefined>;
      if (include) {
        const selector = text.lastIndexOf("!");
        read = this.library(selector > 0 ? text.slice(0, selector) : text, {
          kind: "include", urls: WEB_URL, replaced, selected: selector > 0, uncertain: include[1]?.toLowerCase() === "url",
        }, place);
      } else if (part) {
        const selector = text.indexOf("!");
        read = selector < 0
          ? this.reader.replay(text, place)
          : this.library(text.slice(0, selector), { kind: "part", urls: WEB_URL, replaced }, place);
      } else {
        read = this.reader.read(text, { kind: "import", replaced }, place);
      }
      const found = await read;
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  /** A name that may be of the standard library. */
  private async library(name: string, read: Read, place: Place): Promise<string | undefined> {
    if (isLibraryName(name) || WEB_URL.test(name)) {
      this.constants.giveUp();
    }
    if (isLibraryName(name)) {
      return leavesLibrary(name.slice(1, -1)) ? this.judge.outside(name) : undefined;
    }
    return this.reader.read(name, read, place);
  }

  /** `!theme NAME [from FOLDER]`: the file `puml-theme-NAME.puml`, next to the diagram without a folder. */
  private async theme(rest: string, place: Place): Promise<string | undefined> {
    const from = THEME_FROM.exec(rest);
    if (!from) {
      return this.themeNamed(trimmedLine(rest), undefined, place);
    }
    const cuts = themeCuts(rest, from.index);
    if (!cuts) {
      return this.judge.unchecked(rest);
    }
    for (const cut of cuts) {
      const found = await this.themeNamed(trimmedLine(rest.slice(0, cut)), trimmedLine(rest.slice(cut + from[0].length)), place);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  private async themeNamed(name: string, folder: string | undefined, place: Place): Promise<string | undefined> {
    if (!name) {
      return undefined;
    }
    const names = this.replaced(name, place);
    const folders = folder === undefined ? undefined : this.replaced(folder, place);
    if (!names.texts || (folders && !folders.texts)) {
      return names.refusal ?? folders?.refusal;
    }
    for (const one of names.texts) {
      for (const where of folders?.texts ?? [undefined]) {
        const replaced = one !== name || where !== folder;
        const file = `puml-theme-${one}.puml`;
        const found = where === undefined
          ? await this.reader.read(file, { kind: "theme", replaced, uncertain: true }, place)
          : await this.themeFrom(where, file, replaced, place);
        if (found) {
          return found;
        }
      }
    }
    return undefined;
  }

  private async themeFrom(folder: string, file: string, replaced: boolean, place: Place): Promise<string | undefined> {
    if (isLibraryName(folder)) {
      return leavesLibrary(folder.slice(1, -1)) ? this.judge.outside(folder) : undefined;
    }
    return WEB_URL.test(folder) ? undefined : this.reader.read(`${folder}/${file}`, { kind: "theme", replaced }, place);
  }

  /** The style reads of a line. */
  private async styleRead(line: string, place: Place): Promise<string | undefined> {
    const trimmed = trimmedLine(line);
    const style = STYLE_IMPORT.exec(trimmed);
    let value: string | undefined;
    let suffix = "";
    if (style) {
      value = STYLE_NAME.exec(style[1] as string)?.[1];
    } else if (place.styled && trimmed.startsWith("skin ")) {
      value = trimmedLine(trimmed.slice(5));
      suffix = ".skin";
    }
    if (!value) {
      return undefined;
    }
    const { texts, refusal } = this.replaced(value, place);
    if (!texts) {
      return refusal;
    }
    for (const text of texts) {
      const found = await this.reader.read(`${text}${suffix}`, { kind: "other", urls: suffix ? undefined : WEB_URL, replaced: text !== value }, place);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  /** The reads of the functions of a line. */
  private async functionReads(line: string, place: Place): Promise<string | undefined> {
    const nextParenthesis = createFinder(line, /\)/gu);
    // The text of the argument is cut out only for a message: many calls may share one end.
    const argument = (call: RegExpMatchArray): { literal?: string; rest: () => string } => {
      const from = (call.index as number) + call[0].length;
      LOAD_JSON_LITERAL.lastIndex = from;
      const literal = LOAD_JSON_LITERAL.exec(line);
      return {
        literal: literal ? literal[1] ?? literal[2] ?? "" : undefined,
        rest: () => {
          const closing = nextParenthesis(from);
          return line.slice(from, closing < 0 ? from + 80 : closing).trim();
        },
      };
    };
    for (const call of line.matchAll(LOAD_JSON_CALL)) {
      const { literal, rest } = argument(call);
      let refusal: string | undefined;
      if (literal === undefined) {
        const written = rest();
        refusal = written ? this.judge.computed(`%load_json(${written})`) : undefined;
      } else if (literal.startsWith("<") || literal.startsWith(">")) {
        refusal = leavesLibrary(literal.slice(1, -1)) ? this.judge.outside(literal) : undefined;
      } else {
        refusal = await this.reader.read(literal, { kind: "other", urls: WEB_URL, replaced: false }, place);
      }
      if (refusal) {
        return refusal;
      }
    }
    for (const call of line.matchAll(INDIRECT_CALL)) {
      const { literal, rest } = argument(call);
      const reads = literal === undefined ? (call[1] as string).toLowerCase() === "call_user_func" : READING_FUNCTION.test(literal);
      if (reads) {
        return this.judge.computed(`%${call[1] as string}(${literal ?? rest()})`);
      }
    }
    for (const call of line.matchAll(EVALUATION)) {
      const { literal, rest } = argument(call);
      if (literal === undefined || literal.includes("%")) {
        return this.judge.computed(`%${call[1] as string}(${literal ?? rest()})`);
      }
    }
    if (!place.queued) {
      this.built.set(line);
    }
    return undefined;
  }

  /** The reads of the images and sprites of a line. */
  private async drawnReads(line: string, place: Place): Promise<string | undefined> {
    const nextLeaving = createFinder(line, LEAVES_LIBRARY);
    const nextEnd = createFinder(line, END_OF_PACKED_NAME);
    for (const start of line.matchAll(PACKED_SPRITES)) {
      const from = start.index + start[0].length;
      const leaving = nextLeaving(from);
      const end = nextEnd(from);
      if (leaving >= 0 && (end < 0 || leaving < end)) {
        return this.judge.outside(line.slice(start.index, end < 0 ? start.index + 80 : end));
      }
    }
    const images = imageArguments(line);
    if (!images) {
      return this.judge.unchecked("<img");
    }
    const sprite = SPRITE_LINE.exec(trimmedLine(line))?.[1];
    if (sprite) {
      const refusal = await this.sprite(line, sprite, place);
      if (refusal) {
        return refusal;
      }
    }
    for (const [values, names] of images) {
      for (const value of values) {
        const refusal = BASE64_IMAGE.test(value) ? undefined : await this.image(value, names, place);
        if (refusal) {
          return refusal;
        }
      }
    }
    return undefined;
  }

  private async sprite(line: string, file: string, place: Place): Promise<string | undefined> {
    const data = SPRITE_LINE.exec(trimmedLine(withoutTrailingComment(line)))?.[1] ?? "";
    const unchanged = place.final ? [data] : this.words.replace(data, place.params, place.later);
    if (DRAWN_SPRITE.test(data) && Array.isArray(unchanged) && unchanged.every((text) => text === data)) {
      return undefined;
    }
    const { texts, refusal } = this.replaced(file, place);
    if (!texts) {
      return refusal;
    }
    for (const text of texts) {
      for (const name of spriteNames(text)) {
        const found = await this.reader.read(name, { kind: "other", replaced: text !== file }, place);
        if (found) {
          return found;
        }
      }
    }
    return undefined;
  }

  private async image(value: string, names: (value: string) => string[], place: Place): Promise<string | undefined> {
    const { texts, refusal } = this.replaced(value, place);
    if (!texts) {
      return refusal;
    }
    for (const text of texts) {
      for (const name of names(text)) {
        const found = await this.reader.read(name, { kind: "other", urls: IMAGE_URL, replaced: text !== value }, place);
        if (found) {
          return found;
        }
      }
    }
    return undefined;
  }
}
