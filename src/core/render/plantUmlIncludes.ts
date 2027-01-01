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

import { createPreviewResourcePolicy, type PolicyFiles, readBoundedText } from "../security/resource-policy";
import { describeDiagramFileRefusal, unreadDiagramFileText } from "./diagramRefusal";
import { PLANTUML_INCLUDE_LINE } from "./plantUmlIncludeLine";
import {
  COMPUTED_NAME, COMPUTED_URL_NAME, createFinder, DRAWN_SPRITE, FILE_URL, IMAGE_URL, imageArguments, isStandardLibrary,
  LOAD_JSON_CALL, LOAD_JSON_LITERAL, SPRITE_LINE, spriteNames, unquoted, WEB_URL, withoutTrailingComment,
} from "./plantUmlLineReads";
import {
  createPlantUmlReadJudge, literalReference, MAX_JAR_INCLUDE_DEPTH, MAX_JAR_INCLUDE_SCANS, MAX_JAR_INCLUDED_FILES,
  MAX_JAR_SCANNED_CHARACTERS, type PlantUmlReadJudge, URL_SCHEME,
} from "./plantUmlReadJudge";
import { findStrictPlantUmlRead } from "./plantUmlStrictReads";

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

const MAX_MACRO_ROUNDS = 8;
const MAX_MACRO_LENGTH = 4096;
const THEME_LINE = /^\s*!theme\s+(\S+)(?:\s+from\s+(.*))?$/isu;
const DEFINE_LINE = /^\s*!(define|definelong)\s+([A-Za-z_]\w*)(?=[\s(]|$)(\()?[ \t]*(.*)$/isu;
const LINE_BREAK = /\r\n|\r|\n/u;
const CONTINUATION = /\\(?:\r\n|\r|\n)/u;
const CONTINUATIONS = new RegExp(CONTINUATION, "gu");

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

const themeFolder = (argument: string): string => unquoted(argument.trim()).replace(/(?<![\\/])[\\/]+$/u, "");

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

/** What the include directives of a diagram and of the files they include read, for the time of a render. */
export interface PlantUmlIncludedTexts {
  /** The text of each file read, by its path. */
  texts: Map<string, string>;
  /** Whether one of the directives read no file: a URL, the standard library, an archive, a missing file. */
  unread: boolean;
}

/** The check of the lines as written: see {@link findEscapingPlantUmlInclude}. */
async function findWrittenRead(
  judge: PlantUmlReadJudge, source: string, included: PlantUmlIncludedTexts | undefined,
): Promise<string | undefined> {
  const { root, outside, computed, unchecked, readOf } = judge;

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
    // The reads of an include or of a theme folder that found a file.
    let followed = 0;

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
            if (follow) {
              followed += 1;
              included?.texts.set(read.path, read.source);
            }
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
          } else {
            const refusal = judge.refusalOf(read.refusal, shown);
            if (refusal) {
              return refusal;
            }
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
        const [, directive, include] = PLANTUML_INCLUDE_LINE.exec(line) ?? [];
        const usual = directive?.toLowerCase() !== "includeurl" && /^\s/u.test(include ?? "");
        if (include?.trim() && (usual || !narrow)) {
          widened ||= !usual;
          const library = includeNames(libraryArgument(include)).every(isStandardLibrary);
          const names = (value: string): string[] => library ? [] : includeNames(value).filter((name) => !isStandardLibrary(name));
          const urls = directive?.toLowerCase() === "import" ? undefined : WEB_URL;
          const before = followed;
          const refusal = await examine(include, names, urls, true, baseDirectory, depth);
          // The narrow walk leaves some includes out on purpose: only the whole one tells.
          if (included && !narrow && (followed === before || urls === undefined)) {
            included.unread = true;
          }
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

// @implements_req SwRS-MDOKFSTUDIO-DIAG-016
// @implements_req SwRS-MDOKFSTUDIO-DIAG-048
/**
 * `included`, when given, is filled with the texts the include directives read: no other file is read
 * for it and no refusal changes.
 *
 * The refusal message when a diagram source for the PlantUML JAR (or a file it includes) reads a
 * file outside `workspaceRoot`, or reads one the check cannot confirm; undefined when every read it finds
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
 * diagram; a lone CR is a line break.
 *
 * A second reading (`plantUmlStrictReads.ts`) then follows the steps of PlantUML it knows, with
 * the words of the preprocessor, and examines more of the commands that read a file; it refuses a
 * read it finds and cannot follow. It only adds refusals. Both are a check of the text, not a
 * sandbox: a name that the diagram builds at run time is not covered, and other forms may exist.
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
  included?: PlantUmlIncludedTexts,
): Promise<string | undefined> {
  const judge = createPlantUmlReadJudge(files, workspaceRoot, restrictedReads);
  return await findWrittenRead(judge, source, included) ?? findStrictPlantUmlRead(judge, source);
}
