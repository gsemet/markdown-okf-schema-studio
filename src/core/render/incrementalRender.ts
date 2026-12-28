/**
 * Incremental section-level rendering cache for large Markdown/MyST documents.
 *
 * Splits large documents (>= 16 KB) at safe top-level block boundaries (outside fences, directives,
 * display math, raw HTML blocks, HTML comments, and in-file review thread spans) when no
 * document-wide cross-section construct (link definitions, footnotes, labels/cross-references, TOC
 * markers, or unclosed fences) prevents independent chunk rendering. Unchanged chunks are served
 * from a cache with line-number attributes shifted when lines above were added or removed: it keeps
 * every chunk of the document rendered last, and a bounded number of others (see `boundedCache.ts`).
 * Any global construct transparently falls back to a full document render.
 */

import { shiftAttributes } from "./attributeShift";
import { BoundedCache } from "./boundedCache";
import type { MystIncludeSource, MystRenderContext, MystRenderResult, RenderDiagnostic } from "./mystTypes";

/** Minimum markdown body size (characters) before chunked incremental rendering activates. */
export const INCREMENTAL_MIN_CHARS = 16_384;
const MIN_HEADING_CHUNK_LINES = 60;
const TARGET_CHUNK_LINES = 180;

/** One top-level chunk of the document body (without frontmatter). */
export interface SourceChunk {
  readonly text: string;
  /** 1-based line number of the first line of `text` in the full document. */
  readonly startLine: number;
  readonly lineCount: number;
  /**
   * The link definitions of other chunks that this chunk uses, one per line, rendered after its text
   * (a definition shows nothing, so the chunk's lines and output do not move). Part of its cache key.
   */
  readonly definitions?: string;
  /** True when its render can show a number or resolve a reference: its cache key then holds the counts before it. */
  readonly numbered?: boolean;
}

/** How many numbered targets of each kind (figures, tables, equations, code) a render adds. */
export type TargetCountDelta = Readonly<Record<string, number>>;

/** Per-chunk metadata emitted alongside the combined HTML so downstream stages can cache per chunk. */
export interface RenderedHtmlChunk {
  /** Stable digest of the chunk's unshifted HTML (unchanged when the chunk moves vertically). */
  readonly key: string;
  /** Rendered HTML of this chunk with line attributes already positioned at `startLine`. */
  readonly html: string;
  /** 1-based starting line of this chunk in the full document. */
  readonly startLine: number;
}

interface IncludeVerification {
  readonly kind: "include" | "diagram";
  readonly request: string;
  readonly sourcePath: string;
  readonly source: string | undefined;
}

interface CachedChunkEntry {
  startLine: number;
  readonly key: string;
  html: string;
  diagnostics: RenderDiagnostic[];
  readonly dependencies: readonly string[];
  readonly plantUmlBases: readonly string[];
  readonly verifications: readonly IncludeVerification[];
  readonly includeExpansions: number;
  readonly includeBytes: number;
  readonly extensionWarnings: number;
  /** The numbered targets this chunk adds, whatever the counts before it. */
  readonly targetCounts: TargetCountDelta;
}

export const MAX_CACHED_CHUNKS = 256;
const MAX_CACHED_CHARS = 8_000_000;

const chunkCache = new BoundedCache<CachedChunkEntry>(
  MAX_CACHED_CHUNKS,
  MAX_CACHED_CHARS,
  (key, entry) => key.length + entry.html.length,
);

/** Clears the incremental render chunk cache (for tests and isolation). */
export function clearIncrementalRenderCache(): void {
  chunkCache.clear();
}

/** Fast 64-bit content digest (two independent mixes + length) for cache keys. */
export function contentDigest(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${text.length}:${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

// Patterns for document-wide constructs that can cross chunk boundaries.
const LINK_REF_DEF = /^ {0,3}\[[^\]\n]+\]:[ \t]*\S/u;
/** A link definition as one whole line: `[label]: destination "title"`; anything else keeps the full render. */
const LINK_REF_DEF_LINE = /^ {0,3}\[([^\]\n^][^\]\n]*)\]:[ \t]*(?:<[^<>\n]*>|[^\s<]\S*)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?[ \t]*$/u;
// The footnote and bracket expressions stop before the closing `]`: see `closedByBracket`.
const FOOTNOTE_SYNTAX = /\[\^[^\]\s]+/gu;
const MYST_TARGET_LABEL = /^ {0,3}\(([A-Za-z0-9_.:-]+)\)=[ \t]*$/u;
const ROLE_OPEN = /\{(?:ref|numref|eq)\}/gu;
const ROLE = /\{(?:ref|numref|eq)\}`([^`\n]*)`/gu;
const ROLE_TITLED_LABEL = /<([^<>]+)>[ \t]*$/u;
// The capture holds the spaces at the end of the line, which `normalizeLabel` trims: an expression that
// left them out would read a long run of spaces again from each of them.
const DIRECTIVE_NAME_OR_LABEL = /^[ \t]*:(?:name|label):[ \t]*(\S.*)$/u;
const DOLLAR_LABEL = /\$\$[ \t]*\(([^()\s]+)\)[ \t]*$/u;
const LINK_URL = /\]\(<?([^()\s<>]*)/gu;
// A bracket text may span lines (never a blank one): `[multi\nline]` names `[multi line]: url`.
const BRACKET_TEXT = /\[([^\]\n]+(?:\n[^\]\n]+)*)/gu;
/** A definition inside a quote: the scanner does not read it, so the full render keeps it. */
const QUOTED_LINK_REF_DEF = /^[ \t]*>[> \t]*\[[^\]\n]+\]:[ \t]*\S/u;
const TOC_MARKER = /^[ \t]*(?:\[TOC\]|<!--\s*toc\s*-->)[ \t]*$/iu;
const FENCE_LINE = /^( {0,3})(`{3,}|~{3,}|:{3,})(.*)$/u;
const MATH_FENCE = /^[ \t]*\$\$[ \t]*$/u;
const ATX_HEADING = /^#{1,6}[ \t]+\S/u;
const SAFE_BLOCK_START = /^(?:[A-Za-z#`~:]|!\[)/u;
/**
 * A chunk must not end with a list or an indented block: the parser ends such a block after the blank
 * line that follows it when more text comes, and at its last line at the end of a text, so the end
 * line of its element would differ from the one of the whole page.
 */
const ENDS_IN_OPEN_BLOCK = /^(?:\s+\S|[-*+]\s|\d+[.)]\s)/u;
const SETEXT_OR_OPTION = /^(?:=+|-+|:[\w-]+:|>|\|)/u;
const THREAD_START = /<!--\s*okf:comment-start\b/giu;
const THREAD_END = /<!--\s*okf:comment-end\b/giu;
const HTML_OPEN_OR_CLOSE = /<(\/?)([a-z][a-z0-9_-]*)(?=[\s/>])[^>]*?(\/?)>/giu;
const VOID_HTML_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

function countMatches(pattern: RegExp, line: string): number {
  pattern.lastIndex = 0;
  let count = 0;
  while (pattern.exec(line) !== null) count += 1;
  return count;
}

/**
 * The matches of `pattern` that a `]` follows, as if `pattern` ended with `\]`. An attempt that no `]`
 * follows is not made again from a later `[` of the text it read: that one would stop at the same place.
 * With the `\]` in the expression, each `[` of a long line read the rest of the line.
 */
function* closedByBracket(pattern: RegExp, text: string): Generator<RegExpExecArray> {
  pattern.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = pattern.exec(text)) !== null) {
    if (text[pattern.lastIndex] !== "]") continue;
    pattern.lastIndex += 1;
    yield found;
  }
}

/** True when `markdown` holds a footnote reference or definition, `[^name]`. */
export function hasFootnoteSyntax(markdown: string): boolean {
  return !closedByBracket(FOOTNOTE_SYNTAX, markdown).next().done;
}

/** The texts written between brackets in `text`, in order. */
export function* bracketTexts(text: string): Generator<string> {
  for (const bracket of closedByBracket(BRACKET_TEXT, text)) yield bracket[1]!;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * Splits `markdown` (body after frontmatter) into safe independent top-level chunks, or returns
 * `undefined` when the document is small or uses document-wide constructs that cannot be chunked.
 */
export function splitIntoRenderChunks(markdown: string, baseLine: number): SourceChunk[] | undefined {
  if (markdown.length < INCREMENTAL_MIN_CHARS) return undefined;
  // Quick whole-text checks before line scan.
  if (hasFootnoteSyntax(markdown)) return undefined;

  const lines = markdown.split(/\r\n|\r|\n/u);
  if (lines.length < MIN_HEADING_CHUNK_LINES * 2) return undefined;

  const fenceStack: Array<{ char: string; length: number }> = [];
  let inMathBlock = false;
  let inHtmlComment = false;
  let threadDepth = 0;
  let openHtmlDepth = 0;

  // What the lines hold that a chunk needs from the others (see `chunkContexts`).
  const scan: ReferenceScan = { definitions: [], labels: [], references: [], urls: [] };
  const cutIndices: number[] = [0];
  let chunkStart = 0;
  let prevBlank = true;
  let lastContent = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const trimmed = line.trim();
    const isBlank = trimmed === "";
    const contentBefore = lastContent;
    if (!isBlank) lastContent = line;

    // Candidate split point BEFORE processing `line`: only when all nesting depths are 0 and the
    // previous line was blank, at a clean column-0 block start (not a continuation or setext line).
    if (
      index > chunkStart
      && prevBlank
      && !isBlank
      && fenceStack.length === 0
      && !inMathBlock
      && !inHtmlComment
      && threadDepth === 0
      && openHtmlDepth === 0
      && !SETEXT_OR_OPTION.test(line)
      && !ENDS_IN_OPEN_BLOCK.test(contentBefore)
      // The label of a target stays with the block it names.
      && !MYST_TARGET_LABEL.test(contentBefore)
    ) {
      const linesInChunk = index - chunkStart;
      const isHeadingCut = linesInChunk >= MIN_HEADING_CHUNK_LINES && ATX_HEADING.test(line);
      const isSizeCut = linesInChunk >= TARGET_CHUNK_LINES && SAFE_BLOCK_START.test(line);
      if (isHeadingCut || isSizeCut) {
        cutIndices.push(index);
        chunkStart = index;
      }
    }

    // Labels and references: read in every line, code included (a label in code only costs a full render).
    if (!isBlank && !readLabelsAndReferences(line, index, scan)) return undefined;

    // Track fences (```, ~~~, :::).
    const topFence = fenceStack[fenceStack.length - 1];
    const inCodeFence = topFence !== undefined && topFence.char !== ":";
    const fence = FENCE_LINE.exec(line);
    if (fence) {
      const char = fence[2]![0]!;
      const length = fence[2]!.length;
      const info = fence[3]!.trim();
      if (inCodeFence) {
        if (topFence.char === char && length >= topFence.length && info === "") {
          fenceStack.pop();
        }
      } else if (char === ":") {
        if (topFence && topFence.char === ":" && length >= topFence.length && info === "") {
          fenceStack.pop();
        } else if (info.startsWith("{") || !topFence) {
          fenceStack.push({ char, length });
        }
      } else if (info !== "" || !topFence || topFence.char !== char) {
        fenceStack.push({ char, length });
      }
      prevBlank = false;
      continue;
    }

    if (inCodeFence) {
      prevBlank = false;
      continue;
    }

    if (MATH_FENCE.test(line)) {
      inMathBlock = !inMathBlock;
      prevBlank = false;
      continue;
    }
    if (inMathBlock) {
      prevBlank = false;
      continue;
    }

    // Document-wide cross-section constructs outside code/math fences: a table of contents keeps the
    // full render; a link definition is read whole, alone between blank lines, or keeps it too.
    if (TOC_MARKER.test(line)) return undefined;
    if (QUOTED_LINK_REF_DEF.test(line)) return undefined;
    if (LINK_REF_DEF.test(line)) {
      const match = LINK_REF_DEF_LINE.exec(line);
      const nextLine = lines[index + 1];
      if (match === null || !prevBlank || (nextLine !== undefined && nextLine.trim() !== "")) return undefined;
      scan.definitions.push({ index, key: normalizeLabel(match[1]!), line: line.trim() });
    }
    if (line.includes("](")) {
      LINK_URL.lastIndex = 0;
      let url: RegExpExecArray | null;
      while ((url = LINK_URL.exec(line)) !== null) scan.urls.push({ index, key: normalizeLabel(url[1]!) });
    }

    // Track in-file review comment thread markers.
    if (line.includes("okf:comment-")) {
      threadDepth += countMatches(THREAD_START, line);
      threadDepth -= countMatches(THREAD_END, line);
      if (threadDepth < 0) return undefined;
    }

    // Track multi-line HTML comments.
    if (inHtmlComment) {
      if (line.includes("-->")) inHtmlComment = false;
    } else if (line.includes("<!--")) {
      const lastOpen = line.lastIndexOf("<!--");
      const lastClose = line.lastIndexOf("-->");
      if (lastClose < lastOpen) inHtmlComment = true;
    }

    // Track multi-line raw HTML / context tags.
    if (!inHtmlComment && line.includes("<")) {
      // Strip inline HTML comments before counting tags.
      const withoutComments = line.includes("<!--") ? line.replace(/<!--[\s\S]*?-->/gu, "") : line;
      // A tag ends with `>`: after the last one, each `<word` would read to the end of the line for nothing.
      const upToLastClose = withoutComments.slice(0, withoutComments.lastIndexOf(">") + 1);
      HTML_OPEN_OR_CLOSE.lastIndex = 0;
      let tagMatch: RegExpExecArray | null;
      while ((tagMatch = HTML_OPEN_OR_CLOSE.exec(upToLastClose)) !== null) {
        const closing = tagMatch[1] === "/";
        const tagName = tagMatch[2]!.toLowerCase();
        const selfClosing = tagMatch[3] === "/" || VOID_HTML_TAGS.has(tagName);
        if (selfClosing) continue;
        if (closing) openHtmlDepth = Math.max(0, openHtmlDepth - 1);
        else openHtmlDepth += 1;
      }
    }

    prevBlank = isBlank;
  }

  // Unclosed construct at EOF: let the full renderer handle unclosed-fence / raw-HTML recovery.
  if (fenceStack.length > 0 || inMathBlock || inHtmlComment || threadDepth !== 0 || openHtmlDepth > 0) {
    return undefined;
  }

  if (cutIndices.length < 2) return undefined;

  const texts: string[] = [];
  for (let index = 0; index < cutIndices.length; index += 1) {
    const end = index + 1 < cutIndices.length ? cutIndices[index + 1]! : lines.length;
    texts.push(lines.slice(cutIndices[index]!, end).join("\n"));
  }
  const contexts = chunkContexts(scan, cutIndices, texts);
  if (contexts === undefined) return undefined;
  return texts.map((text, index) => {
    const start = cutIndices[index]!;
    const end = index + 1 < cutIndices.length ? cutIndices[index + 1]! : lines.length;
    const context = contexts[index]!;
    return {
      text,
      startLine: baseLine + start,
      lineCount: end - start,
      ...(context.definitions === "" ? {} : { definitions: context.definitions }),
      ...(context.numbered ? { numbered: true } : {}),
    };
  });
}

interface ReferenceScan {
  readonly definitions: Array<{ index: number; key: string; line: string }>;
  readonly labels: Array<{ index: number; key: string }>;
  readonly references: Array<{ index: number; key: string }>;
  readonly urls: Array<{ index: number; key: string }>;
}

/** The identifier of a label, as the renderer reads it (case, spaces and quotes do not count). */
function normalizeLabel(label: string): string {
  return label.replace(/[\t\n\r ]+/gu, " ").replace(/['\u2018\u2019"\u201c\u201d]+/gu, "").trim().toLowerCase();
}

/**
 * Notes the labels (`(label)=`, `:name:`, `:label:`, a labelled equation) and the roles (`{ref}`,
 * `{numref}`, `{eq}`) of a line. False when a role is not read whole, which keeps the full render.
 */
function readLabelsAndReferences(line: string, index: number, scan: ReferenceScan): boolean {
  const open = line.includes("{") ? countMatches(ROLE_OPEN, line) : 0;
  if (open > 0) {
    let read = 0;
    ROLE.lastIndex = 0;
    let role: RegExpExecArray | null;
    while ((role = ROLE.exec(line)) !== null) {
      read += 1;
      const content = role[1]!;
      scan.references.push({ index, key: normalizeLabel(ROLE_TITLED_LABEL.exec(content)?.[1] ?? content) });
    }
    if (read !== open) return false;
  }
  const key = lineLabelKey(line);
  if (key !== undefined) scan.labels.push({ index, key });
  return true;
}

/** The identifier of the label a line defines: `(label)=`, `:name:`, `:label:` or a labelled equation. */
export function lineLabelKey(line: string): string | undefined {
  const label = (line.includes(")=") ? MYST_TARGET_LABEL.exec(line)?.[1] : undefined)
    ?? (line.includes(":") ? DIRECTIVE_NAME_OR_LABEL.exec(line)?.[1] : undefined)
    ?? (line.includes("$$") ? DOLLAR_LABEL.exec(line)?.[1] : undefined);
  return label === undefined ? undefined : normalizeLabel(label);
}

/**
 * What each chunk takes from the rest of the document, read once per render: the link definitions
 * of the other chunks that it uses, and whether it holds a label or a reference (its render then
 * shows numbers). `undefined` when a chunk would need more than that: a label defined twice, a
 * reference or a link to a label of another chunk, or a reference to no label of its own chunk. Those
 * keep the full render.
 */
function chunkContexts(
  scan: ReferenceScan,
  cutIndices: readonly number[],
  texts: readonly string[],
): Array<{ definitions: string; numbered: boolean }> | undefined {
  const chunkOf = (line: number): number => {
    let low = 0;
    let high = cutIndices.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (cutIndices[middle]! <= line) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  const labelChunks = new Map<string, number>();
  const numbered = new Set<number>();
  for (const label of scan.labels) {
    if (labelChunks.has(label.key)) return undefined;
    labelChunks.set(label.key, chunkOf(label.index));
    numbered.add(chunkOf(label.index));
  }
  for (const reference of scan.references) {
    const chunk = chunkOf(reference.index);
    if (labelChunks.get(reference.key) !== chunk) return undefined;
    numbered.add(chunk);
  }
  for (const url of scan.urls) {
    const target = labelChunks.get(url.key);
    if (target !== undefined && target !== chunkOf(url.index)) return undefined;
  }
  const definitions = new Map<string, { chunk: number; line: string }>();
  for (const definition of scan.definitions) {
    if (definitions.has(definition.key)) return undefined;
    definitions.set(definition.key, { chunk: chunkOf(definition.index), line: definition.line });
  }
  return texts.map((text, chunk) => {
    const used: string[] = [];
    if (definitions.size > 0) {
      const seen = new Set<string>();
      for (const bracket of bracketTexts(text)) {
        const key = normalizeLabel(bracket);
        const definition = definitions.get(key);
        if (definition !== undefined && definition.chunk !== chunk && !seen.has(key)) {
          seen.add(key);
          used.push(definition.line);
        }
      }
    }
    return { definitions: used.length === 0 ? "" : `\n\n${used.sort().join("\n")}\n`, numbered: numbered.has(chunk) || text.includes("{include}") };
  });
}

/**
 * Shifts the source-line attributes and the line-based tab and radio identifiers of the start tags of
 * `html` by `delta` (see `attributeShift.ts`: a text that looks like one is content and stays).
 */
export function shiftRenderedHtmlLines(html: string, delta: number): string {
  return shiftAttributes(html, { lines: delta });
}

function shiftDiagnostics(diagnostics: readonly RenderDiagnostic[], delta: number): RenderDiagnostic[] {
  if (delta === 0) return diagnostics.map((diagnostic) => ({ ...diagnostic }));
  return diagnostics.map((diagnostic) => ({
    ...diagnostic,
    ...(diagnostic.line === undefined ? {} : { line: diagnostic.line + delta }),
  }));
}

async function verificationsStillMatch(
  verifications: readonly IncludeVerification[],
  context: MystRenderContext | undefined,
): Promise<boolean> {
  if (verifications.length === 0) return true;
  if (!context) return false;
  for (const check of verifications) {
    if (check.kind === "include") {
      const current = await context.resolveInclude(check.request, check.sourcePath);
      if (current?.source !== check.source) return false;
    } else if (context.readDiagramFile) {
      const current = await context.readDiagramFile(check.request, check.sourcePath);
      const source = current.ok ? current.source : undefined;
      if (source !== check.source) return false;
    } else {
      return false;
    }
  }
  return true;
}

export interface ChunkRenderCallbacks {
  readonly renderSingleChunk: (
    chunkSource: string,
    context: MystRenderContext | undefined,
    startCounts: TargetCountDelta,
  ) => Promise<{
    html: string;
    targetCounts: TargetCountDelta;
    diagnostics: RenderDiagnostic[];
    dependencies: string[];
    plantUmlBases: string[];
    includeExpansions: number;
    includeBytes: number;
    verifications: IncludeVerification[];
  }>;
  readonly maxIncludeExpansions: number;
  readonly maxIncludeChars: number;
  readonly maxExtensionWarnings: number;
}

export interface IncrementalRenderResult extends MystRenderResult {
  readonly htmlChunks: readonly RenderedHtmlChunk[];
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * Renders a chunked document using the per-chunk cache. Each chunk is rendered as
 * `frontmatterPrefix + chunk.text` (starting at `baseStartLine = frontmatterLines + 1`) so every
 * renderer pass sees consistent frontmatter and line arrays, and cached results are shifted vertically
 * by `chunk.startLine - baseStartLine`. Returns `undefined` when global budgets require falling back
 * to a full single-pass render. The whole call is one render of the cache: it evicts nothing before
 * the last chunk is read.
 */
export async function renderChunkedDocument(
  ...args: Parameters<typeof renderEachChunk>
): Promise<IncrementalRenderResult | undefined> {
  const endRender = chunkCache.startRender();
  try {
    return await renderEachChunk(...args);
  } finally {
    endRender();
  }
}

async function renderEachChunk(
  chunks: readonly SourceChunk[],
  frontmatterPrefix: string,
  baseStartLine: number,
  context: MystRenderContext | undefined,
  callbacks: ChunkRenderCallbacks,
): Promise<IncrementalRenderResult | undefined> {
  const frontmatterHash = frontmatterPrefix ? contentDigest(frontmatterPrefix) : "";
  const extensionsKey = context?.enabledMystExtensions
    ? [...context.enabledMystExtensions].sort().join(",")
    : "";
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
  // Quoted, so that two different lists never give the same key.
  const hiddenKey = context?.hiddenComments?.length ? JSON.stringify(context.hiddenComments) : "";
  const sourcePathKey = context?.sourcePath ?? "";
  // Only cache chunks that don't use custom `listDocuments` globs (rare toctree globs).
  const canCacheBase = !context?.listDocuments;

  const htmlParts: string[] = [];
  const htmlChunks: RenderedHtmlChunk[] = [];
  const diagnostics: RenderDiagnostic[] = [];
  const extensionByMessage = new Map<string, RenderDiagnostic>();
  const dependencies = new Set<string>();
  const plantUmlBases = new Set<string>();
  let totalIncludeExpansions = 0;
  let totalIncludeBytes = 0;
  // The numbered targets (figures, tables, equations) of the chunks before the current one.
  let countsBefore: Record<string, number> = {};

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index]!;
    // What the chunk takes from the others is part of its key, and only for the chunks that use it.
    const definitionsKey = chunk.definitions === undefined ? "" : contentDigest(chunk.definitions);
    const countsKey = chunk.numbered === true ? contentDigest(JSON.stringify(countsBefore)) : "";
    const cacheKey = `${sourcePathKey}\0${frontmatterHash}\0${extensionsKey}\0${hiddenKey}\0${contentDigest(chunk.text)}\0${definitionsKey}\0${countsKey}`;
    let entry = chunkCache.get(cacheKey);
    if (entry !== undefined) {
      const fresh = await verificationsStillMatch(entry.verifications, context);
      if (!fresh) entry = undefined;
    }

    if (entry === undefined) {
      const source = frontmatterPrefix + chunk.text + (chunk.definitions ?? "");
      const rendered = await callbacks.renderSingleChunk(source, context, countsBefore);
      const extensionWarnings = rendered.diagnostics.filter((d) => d.code === "myst-extension").length;
      const initialDelta = chunk.startLine - baseStartLine;
      entry = {
        startLine: chunk.startLine,
        key: contentDigest(rendered.html),
        html: shiftRenderedHtmlLines(rendered.html, initialDelta),
        diagnostics: shiftDiagnostics(rendered.diagnostics, initialDelta),
        dependencies: rendered.dependencies,
        plantUmlBases: rendered.plantUmlBases,
        verifications: rendered.verifications,
        includeExpansions: rendered.includeExpansions,
        includeBytes: rendered.includeBytes,
        extensionWarnings,
        targetCounts: rendered.targetCounts,
      };
      // Only cache chunks when safe (no glob toctree listings that could depend on directory listings).
      if (canCacheBase || !chunk.text.includes("{toctree}")) {
        chunkCache.set(cacheKey, entry);
      }
    } else if (chunk.startLine !== entry.startLine) {
      const delta = chunk.startLine - entry.startLine;
      entry.html = shiftRenderedHtmlLines(entry.html, delta);
      entry.diagnostics = shiftDiagnostics(entry.diagnostics, delta);
      entry.startLine = chunk.startLine;
    }

    const nextCounts = { ...countsBefore };
    for (const [kind, added] of Object.entries(entry.targetCounts)) nextCounts[kind] = (nextCounts[kind] ?? 0) + added;
    countsBefore = nextCounts;

    totalIncludeExpansions += entry.includeExpansions;
    totalIncludeBytes += entry.includeBytes;
    if (
      totalIncludeExpansions > callbacks.maxIncludeExpansions
      || totalIncludeBytes > callbacks.maxIncludeChars
    ) {
      return undefined;
    }

    htmlParts.push(entry.html);
    htmlChunks.push({ key: entry.key, html: entry.html, startLine: chunk.startLine });
    for (const diagnostic of entry.diagnostics) {
      if (diagnostic.code === "myst-extension") {
        const existing = extensionByMessage.get(diagnostic.message);
        if (!existing || (diagnostic.line ?? Infinity) < (existing.line ?? Infinity)) {
          extensionByMessage.set(diagnostic.message, diagnostic);
        }
      } else {
        diagnostics.push(diagnostic);
      }
    }
    for (const dep of entry.dependencies) dependencies.add(dep);
    for (const base of entry.plantUmlBases) plantUmlBases.add(base);
  }

  if (extensionByMessage.size > 0) {
    const extDiagnostics = [...extensionByMessage.values()]
      .sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || a.message.localeCompare(b.message))
      .slice(0, callbacks.maxExtensionWarnings);
    diagnostics.unshift(...extDiagnostics);
  }

  return {
    html: htmlParts.join("\n"),
    htmlChunks,
    diagnostics,
    dependencies: [...dependencies],
    plantUmlBases: [...plantUmlBases],
  };
}

/** Wraps `context` to record every include and diagram-file read for chunk cache verification. */
export function trackChunkContext(
  context: MystRenderContext | undefined,
): { context: MystRenderContext | undefined; verifications: IncludeVerification[] } {
  const verifications: IncludeVerification[] = [];
  if (!context) return { context, verifications };
  const tracked: MystRenderContext = {
    ...context,
    resolveInclude: async (request, sourcePath): Promise<MystIncludeSource | undefined> => {
      const result = await context.resolveInclude(request, sourcePath);
      verifications.push({ kind: "include", request, sourcePath, source: result?.source });
      return result;
    },
    ...(context.readDiagramFile ? {
      readDiagramFile: async (request, sourcePath) => {
        const result = await context.readDiagramFile!(request, sourcePath);
        verifications.push({ kind: "diagram", request, sourcePath, source: result.ok ? result.source : undefined });
        return result;
      },
    } : {}),
  };
  return { context: tracked, verifications };
}
