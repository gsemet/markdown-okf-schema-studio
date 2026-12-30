/**
 * The preprocessor commands of a diagram sent to the PlantUML JAR, matched as PlantUML matches them:
 * which characters make a name, and where a keyword ends. Used by the second reading of the file-read
 * check (`plantUmlStrictReads.ts`).
 *
 * This module must not import `vscode`.
 */
import { type PlantUmlCharacters } from "./plantUmlLetters";

export const COMMAND_SPACE = "[ \\t\\n\\v\\f\\r\\u00a0]";
const ASTRAL = "\\u{10000}-\\u{10FFFF}";
const KEYWORD_END = "(?![A-Za-z0-9_])";

/** Every character a word can hold, as the inside of a character class. */
export const wordCharacters = (characters: PlantUmlCharacters): string => `${characters.letters}_0-9${ASTRAL}`;

/** The ASCII letters of the text in both cases. The `i` flag would let other letters pass as ASCII. */
const anyCase = (text: string): string =>
  text.replace(/\\.|[a-z]/gu, (piece) => piece.length > 1 ? piece : `[${piece}${piece.toUpperCase()}]`);

/** The patterns of the commands; the first group of a definition is its name. */
export interface PlantUmlCommands {
  readonly legacyFunction: RegExp;
  readonly longDefine: RegExp;
  readonly define: RegExp;
  readonly assignment: RegExp;
  readonly callable: RegExp;
  readonly endBlock: RegExp;
  readonly condition: RegExp;
  readonly guard: RegExp;
  readonly otherwise: RegExp;
  readonly endCondition: RegExp;
  readonly whileLoop: RegExp;
  readonly endWhile: RegExp;
  readonly foreach: RegExp;
  readonly endForeach: RegExp;
  readonly undefine: RegExp;
  readonly startPart: RegExp;
  readonly endPart: RegExp;
  readonly include: RegExp;
  readonly includePart: RegExp;
  readonly includeDefinition: RegExp;
  readonly importFile: RegExp;
  readonly theme: RegExp;
  /** The other commands that draw nothing. */
  readonly silent: RegExp;
  readonly parameter: RegExp;
  readonly oneName: RegExp;
}

export function commandsOf(characters: PlantUmlCharacters): PlantUmlCommands {
  const plain = `[${characters.letters}_${ASTRAL}][${wordCharacters(characters)}]*`;
  const name = `\\$?${plain}`;
  const S = COMMAND_SPACE;
  const command = (pattern: string): RegExp => new RegExp(`^${S}*!${pattern}`, "u");
  const keyword = (...words: string[]): RegExp => command(`(?:${words.map(anyCase).join("|")})${KEYWORD_END}`);
  const word = anyCase;
  return {
    legacyFunction: command(`${word("define")}${S}+(${plain})\\(`),
    longDefine: command(`${word("definelong")}${S}+(${plain})`),
    define: command(`${word("define")}${S}+(${plain})`),
    assignment: command(`${S}*(?:(?:${word("local")}|${word("global")})(?:${S}+|(?=\\$)))?(${name})${S}*(\\?)?=`),
    callable: command(`(?:(?:${word("unquoted")}|${word("final")})[ \\t\\n\\v\\f\\r])*(${word("function")}|${word("procedure")})${S}+(${name})`),
    endBlock: command(`${word("end")}${S}*(${word("function")}|${word("definelong")}|${word("procedure")})${KEYWORD_END}`),
    condition: keyword("ifdef", "ifndef", "if"),
    guard: command(`${word("ifndef")}${S}+(${name})${S}*$`),
    otherwise: keyword("elseif", "else"),
    endCondition: keyword("endif"),
    whileLoop: keyword("while"),
    endWhile: keyword("endwhile"),
    foreach: command(`${word("foreach")}${KEYWORD_END}(?:${S}*(${name}))?`),
    endForeach: keyword("endfor"),
    undefine: command(`${word("undef")}${KEYWORD_END}${S}*(${name})`),
    startPart: command(`${word("startsub")}${KEYWORD_END}${S}*([A-Za-z0-9_]*)`),
    endPart: keyword("endsub"),
    include: command(`${word("include")}(${word("url")}|${word("_many")}|${word("_once")})?${KEYWORD_END}`),
    includePart: keyword("includesub"),
    includeDefinition: keyword("includedef"),
    importFile: keyword("import"),
    theme: keyword("theme"),
    silent: keyword("return", "log", "dump_memory", "option", "assert"),
    parameter: new RegExp(`^${S}*(${name})`, "u"),
    oneName: new RegExp(`^${name}$`, "u"),
  };
}
