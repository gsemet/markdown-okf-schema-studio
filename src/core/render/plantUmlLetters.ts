/**
 * The characters that make the names of a diagram for the PlantUML JAR, and how the JAR may decode a
 * text, for the second reading of the file-read check (`plantUmlStrictReads.ts`). The Java that runs
 * the JAR decides both, so a text with other characters than ASCII is read in every way it can be.
 *
 * This module must not import `vscode`.
 */

/** The letters of a Java that knows this Unicode version, as the inside of a character class. */
const EVERY_LETTER = "\\p{L}";
/** The letters every Java knows. */
const COMMON_LETTERS = "A-Za-z\\u00aa\\u00b5\\u00ba\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u0241\\u0386\\u0388-\\u038a\\u038c"
  + "\\u038e-\\u03a1\\u03a3-\\u03ce\\u0400-\\u0481\\u048a-\\u04ce\\u05d0-\\u05ea\\u0621-\\u063a\\u0641-\\u064a"
  + "\\u3041-\\u3096\\u30a1-\\u30fa\\u4e00-\\u9fa5\\uac00-\\ud7a3";
const RECENT = new RegExp(`(?![${COMMON_LETTERS}0-9])[\\p{L}\\p{Nd}]`, "u");
const OLD_SPACE = /\u180e/gu;
const NOT_ASCII = /[^\0-\u007f]/gu;

/** The other character sets a text is read with. */
const OTHER_SETS = ["windows-1252", "windows-1251", "shift_jis", "gbk", "big5", "euc-kr"];

const bytesOf = (character: string): number => {
  const code = character.codePointAt(0) as number;
  return code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** One way to read the characters of a diagram and of its files. */
export interface PlantUmlCharacters {
  readonly letters: string;
  /** Whether other digits than the ASCII ones end the start of a line. */
  readonly digits: string;
  decode(text: string): string;
}

/** A byte order mark before a plain `!if`: with another character set the line is a text, not a condition. */
const MARKED_CONDITION = /^\uFEFF[ \t]*!(?:if|ifdef|ifndef)[ \t][\w \t$%()"=]*(?=\r?\n)/iu;

/**
 * The text of a file as the JAR may read it. The JAR stops at the `!else` or `!endif` of a condition
 * hidden by the mark: the line is read as a text and as the condition, so the blocks still match.
 */
export function decodedFile(text: string, characters: PlantUmlCharacters): string {
  const decoded = characters.decode(text);
  const hidden = decoded.startsWith("\uFEFF") ? undefined : MARKED_CONDITION.exec(text)?.[0];
  return hidden === undefined ? decoded : `${characters.decode(hidden)}\n${characters.decode(text.slice(1))}`;
}

/** The text as it is sent and stored. */
export const WRITTEN_CHARACTERS: PlantUmlCharacters = { letters: EVERY_LETTER, digits: "\\p{Nd}", decode: (text) => text };

/** The characters of a text that ask for the other ways to read it. */
export interface UnusualCharacters {
  other: boolean;
  recent: boolean;
  space: boolean;
}

export function noteUnusual(text: string, seen: UnusualCharacters): void {
  if (text.search(NOT_ASCII) >= 0) {
    seen.other = true;
    seen.recent ||= RECENT.test(text);
    seen.space ||= text.search(OLD_SPACE) >= 0;
  }
}

/** The other ways the JAR may read a text with these characters. */
export function otherCharacters(seen: UnusualCharacters): PlantUmlCharacters[] {
  const others: PlantUmlCharacters[] = [];
  if (seen.other) {
    others.push({ ...WRITTEN_CHARACTERS, decode: (text) => text.replace(NOT_ASCII, (one) => "\uFFFD".repeat(bytesOf(one))) });
    for (const set of OTHER_SETS) {
      others.push({ ...WRITTEN_CHARACTERS, decode: (text) => new TextDecoder(set).decode(new TextEncoder().encode(text)) });
    }
  }
  if (seen.recent) {
    others.push({ letters: COMMON_LETTERS, digits: "0-9", decode: (text) => text });
  }
  if (seen.space) {
    others.push({ ...WRITTEN_CHARACTERS, decode: (text) => text.replace(OLD_SPACE, " ") });
  }
  return others;
}
