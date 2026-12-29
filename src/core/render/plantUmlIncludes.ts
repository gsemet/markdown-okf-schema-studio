/**
 * Local files of PlantUML diagrams, read by the extension host for the built-in engine: the
 * `!include` family asked for by the webview (`previewPlantUmlInclude`) and the diagram file of
 * `{uml} path.puml`. Both use the rules of `{include}`: a relative path, inside the document's
 * folder or the workspace (only the document's folder and below in Restricted Mode), no symlink
 * escape, at most 5 MiB. URLs and the standard library (`<C4/...>`) are never read.
 *
 * It also checks the includes of a diagram sent to the PlantUML JAR (`findEscapingPlantUmlInclude`),
 * because the JAR's own ALLOWLIST check still reads a path that climbs out of the workspace through
 * parent segments and an absolute path into a sibling folder sharing the folder-name prefix.
 *
 * This module must not import `vscode`.
 */
import * as path from "../path/hostPath";

import { type BoundedTextRead, createPreviewResourcePolicy, type PolicyFiles, readBoundedText } from "../security/resource-policy";
import { describeDiagramFileRefusal, unreadDiagramFileText } from "./diagramRefusal";

export interface PlantUmlIncludeRequest {
  /** The file the directive names, as the engine passes it (variables expanded, selector removed). */
  path: string;
  /**
   * The id (absolute path) this host gave the including file, or null for a diagram of the
   * previewed document itself.
   */
  from: string | null;
}

export interface PlantUmlIncludeScope {
  /** The previewed document. */
  documentPath: string;
  /** The workspace folder of the preview; ignored in Restricted Mode. */
  workspaceRoot?: string;
  trusted: boolean;
  /** Restricted reads: the include policy is narrowed (TRUST-002). */
  restrictedReads?: boolean;
}

export type PlantUmlIncludeAnswer =
  | { ok: true; id: string; text: string; watch: string }
  | { ok: false; reason: string; watch?: string };

/** A URL or a standard-library name (`<C4/C4_Context>`): never read from the disk. */
const NOT_LOCAL = /^\s*(?:<|[a-z][a-z\d+.-]*:)/iu;

// @implements_req SwRS-MDOKFSTUDIO-DIAG-013
/**
 * Reads the file a PlantUML `!include` asks for. A nested include resolves next to the including
 * file (`from`), a top-level one next to the document. `watch` is the path whose change (or
 * creation, for a missing file inside the roots) must draw the diagram again.
 */
export async function resolvePlantUmlInclude(
  files: PolicyFiles,
  request: PlantUmlIncludeRequest,
  scope: PlantUmlIncludeScope,
): Promise<PlantUmlIncludeAnswer> {
  const name = request.path.trim();
  if (!name) {
    return { ok: false, reason: "The include names no file." };
  }
  // A Windows drive path (C:\...) is absolute, not a URL: the policy refuses it below.
  if (!path.isAbsolute(name) && NOT_LOCAL.test(name)) {
    return {
      ok: false,
      reason: `${name} is not a local file: the built-in PlantUML engine reads no URL and no standard library.`,
    };
  }
  if (request.from !== null && !path.isAbsolute(request.from)) {
    return { ok: false, reason: unreadDiagramFileText("PlantUML", name) };
  }
  const documentDirectory = path.dirname(path.resolve(scope.documentPath));
  // Restricted Mode: the document's folder and below only, whatever the workspace is.
  const policy = createPreviewResourcePolicy(
    files,
    documentDirectory,
    scope.trusted ? scope.workspaceRoot : undefined,
    scope.restrictedReads === true || !scope.trusted,
  );
  const baseDirectory = request.from === null ? documentDirectory : path.dirname(request.from);
  const read = await readBoundedText(policy, name, baseDirectory);
  if (!read.ok) {
    return {
      ok: false,
      reason: describeDiagramFileRefusal("PlantUML", name, read.refusal),
      ...(read.candidate ? { watch: read.candidate } : {}),
    };
  }
  return { ok: true, id: read.path, text: read.source, watch: read.path };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-012
/** The files the built-in engine was given (or asked for in vain), to draw again when they change. */
export class PlantUmlIncludeWatch {
  private readonly paths = new Set<string>();

  public constructor(private readonly limit = 1024) {}

  public remember(filePath: string): void {
    this.paths.delete(filePath);
    this.paths.add(filePath);
    while (this.paths.size > this.limit) {
      this.paths.delete(this.paths.values().next().value as string);
    }
  }

  public has(filePath: string): boolean {
    return this.paths.has(filePath);
  }

  /** The remembered paths, oldest first. */
  public [Symbol.iterator](): IterableIterator<string> {
    return this.paths.values();
  }

  public clear(): void {
    this.paths.clear();
  }

  public get size(): number {
    return this.paths.size;
  }
}

const MAX_JAR_INCLUDE_DEPTH = 8;
const MAX_JAR_INCLUDED_FILES = 64;
const MAX_JAR_INCLUDE_SCANS = 256;
/** The characters of included files scanned in one walk of the include tree (a file scanned again counts again). */
const MAX_JAR_SCANNED_CHARACTERS = 8 * 1024 * 1024;
const MAX_CACHED_TEXT_LENGTH = 64 * 1024;
const MAX_MACRO_ROUNDS = 8;
const MAX_MACRO_LENGTH = 4096;
// As PlantUML reads it, no space is needed after the word (`!include../x.puml`), and a longer word
// (`!includedef`, `!includefoo`) is another directive.
const JAR_INCLUDE_LINE = /^\s*!(include(?:url|_many|_once|sub)?|import)\b(.*)$/isu;
/** `sprite $name FILE` on a trimmed line; FILE holds no `<`, `>`, `#` or double quote. */
const SPRITE_LINE = /^sprite\s+\$?[-\p{L}\p{N}_]+\s+([^\s<>#"“”][^<>#"“”]*)$/iu;
const THEME_LINE = /^\s*!theme\s+(\S+)(?:\s+from\s+(.*))?$/isu;
const DEFINE_LINE = /^\s*!(define|definelong)\s+([A-Za-z_]\w*)(?=[\s(]|$)(\()?[ \t]*(.*)$/isu;
const LOAD_JSON_CALL = /%load_json\s*\(/giu;
const LOAD_JSON_LITERAL = /\s*(?:"([^"]*)"|'([^']*)')\s*[,)]/yu;
const IMAGE_START = /<img[\s:]/giu;
/** The start of a tag, a `src=` that is no part of a path or a URL, and the end of a tag. */
const IMAGE_TOKEN = /<img[\s:]|(?<![?&/\\=;._%#-])src\s*=|>/giu;
/** A `src` value as PlantUML reads it: one optional quote, then up to a space, a `"` or a `>`. */
const IMAGE_SOURCE_VALUE = /\s*["'‘’“”«»]?([^ \t\n\v\f\r\u00a0">]*)/yu;
const IMAGE_ATTRIBUTE =
  /(?:src\s*=\s*(?:"[^\s">]*"|'[^\s'>]*'|[^\s"'>]+)|vspace\s*=\s*["']?\d+["']?|valign\s*=\s*["']?(?:top|middle|bottom)["']?)(?:\s+|$)/yiu;
/** The most `<img` starts read up to one end of tag: a real tag holds one. */
const MAX_IMAGE_STARTS_PER_TAG = 16;
/** A `scheme:` start (a drive letter is one character). */
const URL_SCHEME = /^[a-z][a-z\d+.-]+:/iu;
const FILE_URL = /^file:/iu;
// The only names PlantUML itself does not open as a file (the case matters); `!import` and `sprite`
// have none. Any other `scheme:` name is a relative path for it, and `..` segments climb out.
const WEB_URL = /^https?:\/\//u;
const IMAGE_URL = /^(?:https?:|data:image\/(?:png;base64,|png;spm |svg\+xml;base64,))/u;
/** A variable or a function in a name. In a `scheme:` name, `%20` is a character of the URL. */
const COMPUTED_NAME = /[%$]/u;
const COMPUTED_URL_NAME = /\$|%(?![\da-f]{2}(?!\w*\())/iu;
/** `~` and the character it hides from the marks of the text; a `~` before an image tag hides no part of a path. */
const TILDE_PAIR = /~(?!<img[\s:])([^])/giu;
const HIDDEN_AFTER_TILDE = "_-\"#][*./<";
const LINE_BREAK = /\r\n|\r|\n/u;
const CONTINUATION = /\\(?:\r\n|\r|\n)/u;
const CONTINUATIONS = new RegExp(CONTINUATION, "gu");

const unquoted = (value: string): string => (value.length >= 2 && /^["'].*["']$/u.test(value) ? value.slice(1, -1) : value);

/**
 * The file names an include argument can mean: quotes removed, then the name cut at the first `!` or
 * `#` (the `!SUB` / `#id` selector, as the built-in engine reads it) and, as PlantUML reads it, cut
 * at the last `!` only (a `#` then stays in a folder name).
 */
function includeNames(argument: string): string[] {
  const value = unquoted(argument.trim());
  const selector = value.search(/[!#]/u);
  const lastBang = value.lastIndexOf("!");
  const first = selector > 0 ? value.slice(0, selector) : value;
  const second = lastBang > 0 ? value.slice(0, lastBang) : value;
  return first === second ? [first] : [first, second];
}

/**
 * A file name as a policy reference: the policy reads a `#` or a `?` as the start of a fragment or a
 * query and drops the rest, while PlantUML keeps both in the name (`dummy#1/../x` climbs out).
 */
const literalReference = (name: string): string => name.replace(/#/gu, "%23").replace(/\?/gu, "%3F");

/**
 * A search for the next match of the global `pattern` in `line` at or after an index, that remembers
 * its last answer: asking again from a later index, with no match in between, costs nothing. A scan
 * of a line with many starts and no end stays linear.
 */
function createFinder(line: string, pattern: RegExp): (from: number) => number {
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

const asWritten = (name: string): string =>
  name.replace(/(?<=~)[\uE000-\uE07F]/gu, (character) => String.fromCharCode(character.charCodeAt(0) - 0xE000));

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
function imageArguments(line: string): Array<[Set<string>, (value: string) => string[]]> | undefined {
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
const spriteNames = (file: string): string[] => {
  if (file.startsWith("jar:")) {
    return [];
  }
  const entry = file.lastIndexOf("~");
  return [entry < 0 ? file : file.slice(0, entry)];
};

/** `<C4/C4_Context>`: a name of the standard library, not a file. */
const isStandardLibrary = (name: string): boolean => name.startsWith("<") && name.endsWith(">");

/**
 * A sprite drawn in the diagram (`{`, `[16x16/16] {`, or one word of data, alone or after `z` or
 * `color` dimensions): it names no file. No `u` flag: with `i` it would let other letters pass as ASCII.
 */
const DRAWN_SPRITE = /^(?:(?:\[\d+x\d+\/(?:\d+z?|color)\]\s*)?\{|(?:\[\d+x\d+\/(?:\d+z|color)\]\s+)?[-\w]+)[ \t]*$/i;

const themeFolder = (argument: string): string => unquoted(argument.trim()).replace(/[\\/]+$/u, "");

/**
 * A line without the block comment that ends it, paired as PlantUML pairs it: from the LAST `/'` of a
 * line that ends with `'/`. A comment followed by more text stays part of the line.
 */
const withoutTrailingComment = (line: string): string => {
  const open = line.lastIndexOf("/'");
  return open >= 0 && /'\/[ \t]*$/u.test(line) ? line.slice(0, open) : line;
};

/** The part of an include or theme argument that says whether it names the standard library. */
const libraryArgument = (argument: string): string =>
  argument.trimStart().startsWith("<") ? withoutTrailingComment(argument) : argument;

/** The text with every block comment (`/'` ... `'/`) replaced by `replacement`; an unclosed one stays. */
function withoutBlockComments(text: string, replacement: string): string {
  let output = "";
  let from = 0;
  for (;;) {
    const open = text.indexOf("/'", from);
    const close = open < 0 ? -1 : text.indexOf("'/", open + 2);
    if (close < 0) {
      return output + text.slice(from);
    }
    output += text.slice(from, open) + replacement;
    from = close + 2;
  }
}

/** The text with every character of a block comment but the line breaks replaced by a space. */
function maskBlockComments(text: string): string {
  let output = "";
  let from = 0;
  for (;;) {
    const open = text.indexOf("/'", from);
    const close = open < 0 ? -1 : text.indexOf("'/", open + 2);
    if (close < 0) {
      return output + text.slice(from);
    }
    output += text.slice(from, open) + text.slice(open, close + 2).replace(/[^\r\n]/gu, " ");
    from = close + 2;
  }
}

/** What a word defined by `!define` stands for: its text, or null when the check cannot follow it. */
type Definition = string | null;

// @implements_req SwRS-MDOKFSTUDIO-DIAG-016
// @implements_req SwRS-MDOKFSTUDIO-DIAG-048
/**
 * The refusal message when a diagram source for the PlantUML JAR (or a file it includes) reads a
 * file outside `workspaceRoot`, or reads one the check cannot confirm; undefined when every read
 * stays inside. Containment is decided on path segments after the real path (never a string
 * prefix). `<standard library>` names and the URLs PlantUML loads as such (`http://`, `https://`;
 * for an image `http:`, `https:` and a `data:image` PNG or SVG; none for `!import` and `sprite`) are
 * left to the JAR, any other `scheme:` name is checked as the path PlantUML opens, and a `file:` URL
 * is refused. A missing file is left to the JAR to report.
 *
 * The reads it checks: `!include`, `!includeurl`, `!include_many`, `!include_once`, `!includesub`
 * and `!import`, with or without a space before the name (the file followed into its own includes),
 * `!theme NAME from DIR` (the file `DIR/puml-theme-NAME.puml`, followed too), `%load_json("path")`,
 * the image tags `<img:path>`, `<img path>` and `<img src=path>` with `vspace`, `valign` or `{scale=N}`
 * and `sprite $name path`, cut at the last `~` for an archive (the file only; a `jar:` sprite and a
 * sprite written in the diagram name no file).
 * An image path is checked with the characters `~` hides too. An include (but `!import`) or a theme
 * folder that starts with `~/` is refused: PlantUML opens it from the home folder. One that starts
 * with `::` is also checked without it from the root, the folder the JAR is started in.
 * An include name is checked cut at the first `!` or `#` and cut at the last `!` only. The text is
 * checked as written, then with the block comments removed (each replaced by nothing, then by a
 * space) and the lines ending with a backslash joined, so a refusal in any form refuses the
 * diagram; a lone CR is a line break. Deeper preprocessor forms, such as procedures, variables and
 * indirect calls, are not covered.
 *
 * Words defined by `!define NAME value` are replaced in the argument, the definitions carrying
 * across the whole include tree in reading order. Refused as computed: an argument that uses a
 * word defined by a `!define` with parameters or by `!definelong`, a word defined more than once,
 * a macro that does not settle, and the `%function()` and `$variable` forms.
 *
 * Refused as not checkable: an include read at a depth of 8 or more, a new file once 64 are read,
 * an included file over 5 MiB or unreadable, and more than 16 `<img` starts before one end of tag.
 *
 * `restrictedReads` (a file outside a workspace folder, or Restricted Mode) applies the include
 * rules of the built-in engine: the document's folder and below, no dot-folder, nothing from a
 * broad folder (the home folder, a file-system root).
 */
export async function findEscapingPlantUmlInclude(
  files: PolicyFiles,
  source: string,
  workspaceRoot: string,
  restrictedReads = false,
): Promise<string | undefined> {
  const root = path.resolve(workspaceRoot);
  const policy = createPreviewResourcePolicy(files, root, undefined, restrictedReads);
  const outside = (name: string): string =>
    `PlantUML include "${asWritten(name)}" is outside the workspace folder and was not read.`;
  const computed = (name: string): string =>
    `PlantUML include "${asWritten(name)}" is computed and cannot be checked; `
    + "write the path out so it can be confirmed to stay inside the workspace.";
  const unchecked = (name: string): string =>
    `PlantUML include "${asWritten(name)}" could not be checked (too many, too deep or too large); the diagram was not drawn.`;

  // What a request resolved to (and the text of a small file), kept for the passes and for a file
  // scanned again: the answer of one call does not change during it.
  const reads = new Map<string, BoundedTextRead>();
  const readOf = async (request: string, base: string, text: boolean): Promise<BoundedTextRead> => {
    const key = `${text ? "text" : "path"}\0${base}\0${request}`;
    const known = reads.get(key);
    if (known) {
      return known;
    }
    // A file that is only checked (`%load_json`, `<img:>`) is not read.
    const read: BoundedTextRead = text
      ? await readBoundedText(policy, request, base)
      : await policy.resolveResourceDetailed(request, base).then((found): BoundedTextRead =>
        "path" in found ? { ok: true, path: found.path, source: "" } : { ok: false, refusal: found.refusal });
    if (!read.ok || read.source.length <= MAX_CACHED_TEXT_LENGTH) {
      reads.set(key, read);
    }
    return read;
  };

  // One walk of the include tree, reading each text as written (`replacement` undefined) or with its
  // block comments replaced and its continuation lines joined. `widened`: it met an include that may
  // read no file in PlantUML (`!includeurl`, no space, a `scheme:`, `::` or unclosed `<` name). The
  // definitions of such a file can move another path inside, so a `narrow` walk leaves these out.
  const scan = async (replacement: string | undefined, narrow: boolean): Promise<{
    refusal?: string; joins: boolean; comments: boolean; widened: boolean;
  }> => {
    // The files read (at most 64), the version of the definitions each was last scanned at, the files
    // being scanned, and the number of scans (a file is scanned again when a definition changed).
    const visited = new Set<string>();
    const scannedAt = new Map<string, number>();
    const active = new Set<string>();
    let scans = 0;
    let scannedCharacters = 0;
    let version = 0;
    const definitions = new Map<string, Definition>();
    let joins = false;
    let comments = false;
    let widened = false;

    const expand = (value: string): string | undefined => {
      let current = value;
      for (let round = 0; round < MAX_MACRO_ROUNDS; round += 1) {
        let changed = false;
        let followed = true;
        const next = current.replace(/[A-Za-z_]\w*/gu, (word) => {
          const definition = definitions.get(word);
          if (definition === undefined) {
            return word;
          }
          if (definition === null) {
            followed = false;
            return word;
          }
          changed = true;
          return definition;
        });
        if (!followed || (changed && next.length > MAX_MACRO_LENGTH)) {
          return undefined;
        }
        if (!changed) {
          return next;
        }
        current = next;
      }
      return undefined;
    };

    const define = (line: string): void => {
      const match = DEFINE_LINE.exec(line);
      if (!match) {
        return;
      }
      const name = match[2] as string;
      const simple = (match[1] as string).toLowerCase() === "define" && match[3] === undefined;
      definitions.set(name, simple && !definitions.has(name) ? (match[4] as string).trim() : null);
      version += 1;
    };

    // `argument` as written; `names` are its candidate file names; `urls`: the names PlantUML does not
    // open as files here; `follow`: read the file's own includes.
    const examine = async (
      argument: string,
      names: (expanded: string) => string[],
      urls: RegExp | undefined,
      follow: boolean,
      baseDirectory: string,
      depth: number,
    ): Promise<string | undefined> => {
      const expanded = expand(argument);
      if (expanded === undefined) {
        return computed(unquoted(argument.trim()));
      }
      // The files this directive already scanned: its candidate names and bases may name one twice,
      // and the definitions it made itself are no reason to scan it again.
      const scannedHere = new Set<string>();
      // `!import` (it has no `urls`) and the reads that are not followed know no `~/` and no `::`.
      const lookedUp = follow && urls !== undefined;
      const candidates = names(expanded).flatMap((name) => lookedUp && name.startsWith("::")
        ? [{ name, shown: name, launched: false }, { name: name.slice(2).replace(/^\//u, ""), shown: name, launched: true }]
        : [{ name, shown: name, launched: false }]);
      for (const { name, shown, launched } of candidates) {
        if (!name) {
          continue;
        }
        if (lookedUp && !launched && name.startsWith("~/")) {
          return outside(shown);
        }
        // A `file:` URL reads a file: write the path instead. A URL is passed through to the JAR.
        if (FILE_URL.test(name)) {
          return computed(shown);
        }
        if (!launched && urls?.test(name)) {
          continue;
        }
        if ((URL_SCHEME.test(name) ? COMPUTED_URL_NAME : COMPUTED_NAME).test(name)) {
          return computed(shown);
        }
        if (follow && (launched || name.startsWith("<") || URL_SCHEME.test(name))) {
          widened = true;
          if (narrow) {
            continue;
          }
        }
        // An absolute path is judged by its segments below the root, then read like a relative one.
        let requests: Array<{ request: string; base: string }>;
        if (path.isAbsolute(name)) {
          const relative = path.relative(root, path.resolve(name));
          if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
            return outside(shown);
          }
          requests = [{ request: literalReference(relative.split(path.sep).join("/")), base: root }];
        } else {
          // PlantUML looks a relative path up from the working directory (the root) and from the
          // including file; both must stay inside.
          // The policy refuses a `scheme:` start, which is a folder name for PlantUML: `./` hides it.
          const request = `${URL_SCHEME.test(name) ? "./" : ""}${literalReference(name)}`;
          requests = [{ request, base: root }, ...(launched ? [] : [{ request, base: baseDirectory }])];
        }
        for (const { request, base } of requests) {
          const read = await readOf(request, base, follow);
          if (read.ok) {
            // A file read before is read again only when a definition changed since: the words of
            // its includes may mean something else now.
            if (follow && !active.has(read.path) && !scannedHere.has(read.path) && scannedAt.get(read.path) !== version) {
              scannedHere.add(read.path);
              const distinct = visited.has(read.path) ? 0 : 1;
              if (
                depth >= MAX_JAR_INCLUDE_DEPTH || visited.size + distinct > MAX_JAR_INCLUDED_FILES
                || scans >= MAX_JAR_INCLUDE_SCANS || scannedCharacters + read.source.length > MAX_JAR_SCANNED_CHARACTERS
              ) {
                return unchecked(shown);
              }
              visited.add(read.path);
              active.add(read.path);
              scans += 1;
              scannedCharacters += read.source.length;
              // The version at the START of the scan: a word the file uses before it defines it (or
              // that a later line of it defines) means something else on the next include.
              const startVersion = version;
              const inner = await check(read.source, path.dirname(read.path), depth + 1);
              active.delete(read.path);
              if (inner) {
                return inner;
              }
              scannedAt.set(read.path, startVersion);
            }
          } else if (read.refusal === "restricted-root" || read.refusal === "hidden-path") {
            return describeDiagramFileRefusal("PlantUML", asWritten(shown), read.refusal);
          } else if (read.refusal === "too-large" || read.refusal === "unreadable") {
            return unchecked(shown);
          } else if (read.refusal !== "missing-resource") {
            // resource-outside-root, symlink-escape, invalid-resource-path, blocked-resource-scheme
            return outside(shown);
          }
          // A missing file is left to the JAR to report.
        }
      }
      return undefined;
    };

    const check = async (rawText: string, baseDirectory: string, depth: number): Promise<string | undefined> => {
      joins = joins || CONTINUATION.test(rawText);
      comments = comments || rawText.includes("/'");
      const text = replacement === undefined
        ? rawText
        : withoutBlockComments(rawText, replacement).replace(CONTINUATIONS, "");
      const lines = text.split(LINE_BREAK);
      // As written, a definition inside a block comment is no definition (the include lines are
      // still checked: a commented-out escape is refused).
      const definedLines = replacement === undefined && rawText.includes("/'")
        ? maskBlockComments(rawText).split(LINE_BREAK)
        : lines;
      for (const [index, line] of lines.entries()) {
        const commentFree = definedLines[index] ?? line;
        define(commentFree);
        const [, directive, include] = JAR_INCLUDE_LINE.exec(line) ?? [];
        const usual = directive?.toLowerCase() !== "includeurl" && /^\s/u.test(include ?? "");
        if (include?.trim() && (usual || !narrow)) {
          widened ||= !usual;
          const library = includeNames(libraryArgument(include)).every(isStandardLibrary);
          const names = (value: string): string[] => library ? [] : includeNames(value).filter((name) => !isStandardLibrary(name));
          const urls = directive?.toLowerCase() === "import" ? undefined : WEB_URL;
          const refusal = await examine(include, names, urls, true, baseDirectory, depth);
          if (refusal) {
            return refusal;
          }
        }
        const theme = THEME_LINE.exec(line);
        if (theme?.[2]?.trim()) {
          const library = isStandardLibrary(themeFolder(libraryArgument(theme[2])));
          const refusal = await examine(
            `${themeFolder(theme[2])}/puml-theme-${unquoted(theme[1] as string)}.puml`,
            (name) => library || isStandardLibrary(name.slice(0, name.lastIndexOf("/puml-theme-"))) ? [] : [name],
            WEB_URL, true, baseDirectory, depth,
          );
          if (refusal) {
            return refusal;
          }
        }
        const nextParenthesis = createFinder(line, /\)/gu);
        for (const call of line.matchAll(LOAD_JSON_CALL)) {
          const argumentFrom = call.index + call[0].length;
          LOAD_JSON_LITERAL.lastIndex = argumentFrom;
          const literal = LOAD_JSON_LITERAL.exec(line);
          const closing = nextParenthesis(argumentFrom);
          const rest = line.slice(argumentFrom, closing < 0 ? undefined : closing).trim();
          // A quoted path is checked; anything else (a variable, a function, a concatenation) is computed.
          const refusal = literal
            ? await examine(
              literal[1] ?? literal[2] ?? "", (name) => isStandardLibrary(name) ? [] : [name],
              WEB_URL, false, baseDirectory, depth,
            )
            : rest ? computed(`%load_json(${rest})`) : undefined;
          if (refusal) {
            return refusal;
          }
        }
        const images = imageArguments(line);
        if (!images) {
          return unchecked("<img");
        }
        const sprite = SPRITE_LINE.exec(line.trim())?.[1];
        // A word that a `!define` changes is no data any more.
        const data = SPRITE_LINE.exec(withoutTrailingComment(line).trimStart())?.[1] ?? "";
        const drawn = DRAWN_SPRITE.test(data) && expand(data) === data;
        const spriteRefusal = sprite && !drawn && await examine(sprite, spriteNames, undefined, false, baseDirectory, depth);
        if (spriteRefusal) {
          return spriteRefusal;
        }
        for (const [values, names] of images) {
          for (const value of values) {
            const refusal = await examine(value, names, IMAGE_URL, false, baseDirectory, depth);
            if (refusal) {
              return refusal;
            }
          }
        }
      }
      return undefined;
    };

    const refusal = await check(source, root, 0);
    return { refusal, joins, comments, widened };
  };

  const walk = async (replacement: string | undefined): ReturnType<typeof scan> => {
    const wide = await scan(replacement, false);
    if (wide.refusal || !wide.widened) {
      return wide;
    }
    const narrow = await scan(replacement, true);
    return { ...narrow, joins: wide.joins || narrow.joins, comments: wide.comments || narrow.comments };
  };

  const written = await walk(undefined);
  if (written.refusal || (!written.joins && !written.comments)) {
    return written.refusal;
  }
  const removed = await walk("");
  if (removed.refusal || !removed.comments) {
    return removed.refusal;
  }
  return (await walk(" ")).refusal;
}
