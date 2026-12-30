/**
 * The file names one line of a diagram sent to the PlantUML JAR holds: image tags, `sprite` files,
 * `%load_json` paths and the names that are URLs or the standard library. Used by both readings of
 * the file-read check (`plantUmlIncludes.ts` and `plantUmlStrictReads.ts`).
 *
 * This module must not import `vscode`.
 */

export const LOAD_JSON_CALL = /%load_json\s*\(/giu;
export const LOAD_JSON_LITERAL = /\s*(?:"([^"]*)"|'([^']*)')\s*[,)]/yu;
/** `sprite $name FILE` on a trimmed line; FILE holds no `<`, `>`, `#` or double quote. */
export const SPRITE_LINE = /^sprite\s+\$?[-\p{L}\p{N}_]+\s+([^\s<>#"“”][^<>#"“”]*)$/iu;
const IMAGE_START = /<img[\s:]/giu;
/** The start of a tag, a `src=` that is no part of a path or a URL, and the end of a tag. */
const IMAGE_TOKEN = /<img[\s:]|(?<![?&/\\=;._%#-])src\s*=|>/giu;
/** A `src` value as PlantUML reads it: one optional quote, then up to a space, a `"` or a `>`. */
const IMAGE_SOURCE_VALUE = /\s*["'‘’“”«»]?([^ \t\n\v\f\r\u00a0">]*)/yu;
const IMAGE_ATTRIBUTE =
  /(?:src\s*=\s*(?:"[^\s">]*"|'[^\s'>]*'|[^\s"'>]+)|vspace\s*=\s*["']?\d+["']?|valign\s*=\s*["']?(?:top|middle|bottom)["']?)(?:\s+|$)/yiu;
/** The most `<img` starts read up to one end of tag: a real tag holds one. */
const MAX_IMAGE_STARTS_PER_TAG = 16;
export const FILE_URL = /^file:/iu;
// The only names PlantUML itself does not open as a file (the case matters); `!import` and `sprite`
// have none. Any other `scheme:` name is a relative path for it, and `..` segments climb out.
export const WEB_URL = /^https?:\/\//u;
export const IMAGE_URL = /^(?:https?:|data:image\/(?:png;base64,|png;spm |svg\+xml;base64,))/u;
/** A variable or a function in a name. In a `scheme:` name, `%20` is a character of the URL. */
export const COMPUTED_NAME = /[%$]/u;
export const COMPUTED_URL_NAME = /\$|%(?![\da-f]{2}(?!\w*\())/iu;
/** `~` and the character it hides from the marks of the text; a `~` before an image tag hides no part of a path. */
const TILDE_PAIR = /~(?!<img[\s:])([^])/giu;
const HIDDEN_AFTER_TILDE = "_-\"#][*./<";

export const unquoted = (value: string): string => (value.length >= 2 && /^["'].*["']$/u.test(value) ? value.slice(1, -1) : value);

/**
 * A search for the next match of the global `pattern` in `line` at or after an index, that remembers
 * its last answer: asking again from a later index, with no match in between, costs nothing. A scan
 * of a line with many starts and no end stays linear.
 */
export function createFinder(line: string, pattern: RegExp): (from: number) => number {
  let searchedFrom = -1;
  let found = -1;
  return (from) => {
    if (searchedFrom >= 0 && searchedFrom <= from && (found < 0 || found >= from)) {
      return found;
    }
    pattern.lastIndex = from;
    const match = pattern.exec(line);
    searchedFrom = from;
    found = match ? match.index : -1;
    return found;
  };
}

/**
 * The contents of the `<img:content>` and `<img content{options}>` tags of a line, in a single pass
 * (a regular expression with a lazy value and an optional tail is quadratic on a line of `<img:` with
 * no `>`): after `<img` and a colon or a space, the content runs to the first `>`, `{` or `}`; `{`
 * must close with `}` and only blanks may follow before the `>`; a tag that does not close gives none.
 * A `<img` inside a tag is read too: PlantUML starts there when the first one is not a tag for it
 * (`~<img x <img a.png>`). Undefined when too many start before one end to check them all.
 */
function imageContents(line: string): Array<{ content: string; colon: boolean }> | undefined {
  const contents: Array<{ content: string; colon: boolean }> = [];
  const nextStop = createFinder(line, /[>{}]/gu);
  const nextClose = createFinder(line, /\}/gu);
  const afterBlanks = new Map<number, number>();
  let lastStop = -1;
  let startsOfTag = 0;
  for (const start of line.matchAll(IMAGE_START)) {
    const contentFrom = start.index + start[0].length;
    const stop = nextStop(contentFrom);
    if (stop < 0) {
      break;
    }
    if (line[stop] === "}") {
      continue;
    }
    if (line[stop] === "{") {
      const close = nextClose(stop + 1);
      if (close < 0) {
        continue;
      }
      let after = afterBlanks.get(close);
      if (after === undefined) {
        after = close + 1;
        while (after < line.length && /\s/u.test(line[after] as string)) {
          after += 1;
        }
        afterBlanks.set(close, after);
      }
      if (line[after] !== ">") {
        continue;
      }
    }
    // The contents up to one end are suffixes of each other: their number is bounded to stay linear.
    startsOfTag = stop === lastStop ? startsOfTag + 1 : 1;
    lastStop = stop;
    if (startsOfTag > MAX_IMAGE_STARTS_PER_TAG) {
      return undefined;
    }
    contents.push({ content: line.slice(contentFrom, stop).trim(), colon: start[0].endsWith(":") });
  }
  return contents;
}

/** The values of the `src=` attributes written between the start of an image tag and its `>`. */
function imageSources(line: string): string[] {
  const sources: string[] = [];
  let closed = 0;
  let inTag = false;
  let readUpTo = 0;
  for (const token of line.matchAll(IMAGE_TOKEN)) {
    if (token[0] === ">") {
      closed = inTag ? sources.length : closed;
      inTag = false;
    } else if (token[0].startsWith("<")) {
      inTag = true;
    } else if (inTag && token.index >= readUpTo) {
      IMAGE_SOURCE_VALUE.lastIndex = token.index + token[0].length;
      sources.push(IMAGE_SOURCE_VALUE.exec(line)?.[1] ?? "");
      readUpTo = IMAGE_SOURCE_VALUE.lastIndex;
    }
  }
  return sources.slice(0, closed);
}

/** Whether a tag content is a list of `src`, `vspace` and `valign` attributes and nothing else. */
function isAttributeList(content: string): boolean {
  let from = 0;
  while (from < content.length) {
    IMAGE_ATTRIBUTE.lastIndex = from;
    if (!IMAGE_ATTRIBUTE.test(content)) {
      return false;
    }
    from = IMAGE_ATTRIBUTE.lastIndex;
  }
  return from > 0;
}

/**
 * The line as written and, when it holds a `~`, with the characters `~` hides (`a~/b` is one folder
 * name for PlantUML, not two) and with these characters shown again without the `~`, as in a heading.
 * A hidden character keeps its `~` and becomes a private-use one, which `asWritten` turns back.
 */
function tildeReadings(line: string): string[] {
  if (!line.includes("~")) {
    return [line];
  }
  const replaced = (replacement: (character: string) => string): string =>
    line.replace(TILDE_PAIR, (pair, character: string) =>
      HIDDEN_AFTER_TILDE.includes(character) ? replacement(character) : pair);
  return [line, replaced((character) => `~${String.fromCharCode(0xE000 + character.charCodeAt(0))}`), replaced((character) => character)];
}

const imageContentName = (content: string): string[] => {
  const value = content.trim().replace(/^src=/iu, "");
  return [value.length >= 2 && /^["'“”«»].*["'“”«»]$/u.test(value) ? value.slice(1, -1) : value];
};

const sourceName = (value: string): string[] => [value.replace(/["'‘’“”«»]$/u, "")];

/**
 * The image files a line names, each as the text that holds the name and the way to read it. PlantUML
 * reads a tag in two ways: the whole content as the file name (a leading `src=` and surrounding quotes
 * removed), and the value of the `src` attribute. Both are checked, and after `<img:` the content as it
 * stands too; a content that is only attributes, more than one `src=value`, names no file as a whole.
 * Undefined when the line holds too many tag starts to check.
 */
export function imageArguments(line: string): Array<[Set<string>, (value: string) => string[]]> | undefined {
  const paths = new Set<string>();
  const wholeContents = new Set<string>();
  const sources = new Set<string>();
  for (const reading of tildeReadings(line)) {
    const contents = imageContents(reading);
    if (!contents) {
      return undefined;
    }
    for (const { content, colon } of contents) {
      if (colon) {
        paths.add(unquoted(content));
      }
      const named = content.replace(/^[\s:]+/u, "");
      if (/^src=\S*$/iu.test(named) || !isAttributeList(named)) {
        wholeContents.add(named);
      }
    }
    imageSources(reading).forEach((value) => sources.add(value));
  }
  return [[paths, (value) => [value]], [wholeContents, imageContentName], [sources, sourceName]];
}

/** A `sprite` file: `jar:` names a sprite of the JAR; `archive~entry` reads the archive. */
export const spriteNames = (file: string): string[] => {
  if (file.startsWith("jar:")) {
    return [];
  }
  const entry = file.lastIndexOf("~");
  return [entry < 0 ? file : file.slice(0, entry)];
};

/** `<C4/C4_Context>`: a name of the standard library, not a file. */
export const isStandardLibrary = (name: string): boolean => name.startsWith("<") && name.endsWith(">");

/**
 * A sprite drawn in the diagram (`{`, `[16x16/16] {`, or one word of data, alone or after `z` or
 * `color` dimensions): it names no file. No `u` flag: with `i` it would let other letters pass as ASCII.
 */
export const DRAWN_SPRITE = /^(?:(?:\[\d+x\d+\/(?:\d+z?|color)\]\s*)?\{|(?:\[\d+x\d+\/(?:\d+z|color)\]\s+)?[-\w]+)[ \t]*$/i;

/**
 * A line without the block comment that ends it, paired as PlantUML pairs it: from the LAST `/'` of a
 * line that ends with `'/`. A comment followed by more text stays part of the line.
 */
export const withoutTrailingComment = (line: string): string => {
  const open = line.lastIndexOf("/'");
  return open >= 0 && /'\/[ \t]*$/u.test(line) ? line.slice(0, open) : line;
};
