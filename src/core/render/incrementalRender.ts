/**
 * Incremental section-level rendering cache for large Markdown/MyST documents.
 *
 * Splits large documents (>= 16 KB) at safe top-level block boundaries (outside fences, directives,
 * display math, raw HTML blocks, HTML comments, and in-file review thread spans) when no
 * document-wide cross-section construct (link definitions, footnotes, labels/cross-references, TOC
 * markers, or unclosed fences) prevents independent chunk rendering. Unchanged chunks are served
 * from a bounded LRU cache with line-number attributes shifted when lines above were added or
 * removed. Any global construct transparently falls back to a full document render.
 */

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
}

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
}

const MAX_CACHED_CHUNKS = 256;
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
const FOOTNOTE_SYNTAX = /\[\^[^\]\s]+\]/u;
const MYST_TARGET_LABEL = /^ {0,3}\([A-Za-z0-9_.:-]+\)=[ \t]*$/u;
const MYST_CROSS_REF = /\{(?:ref|numref|eq)\}`/u;
const DIRECTIVE_NAME_OR_LABEL = /^[ \t]*:(?:name|label):/u;
const TOC_MARKER = /^[ \t]*(?:\[TOC\]|<!--\s*toc\s*-->)[ \t]*$/iu;
const FENCE_LINE = /^( {0,3})(`{3,}|~{3,}|:{3,})(.*)$/u;
const MATH_FENCE = /^[ \t]*\$\$[ \t]*$/u;
const ATX_HEADING = /^#{1,6}[ \t]+\S/u;
const SAFE_BLOCK_START = /^(?:[A-Za-z#`~:]|!\[)/u;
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
 * Splits `markdown` (body after frontmatter) into safe independent top-level chunks, or returns
 * `undefined` when the document is small or uses document-wide constructs that cannot be chunked.
 */
export function splitIntoRenderChunks(markdown: string, baseLine: number): SourceChunk[] | undefined {
  if (markdown.length < INCREMENTAL_MIN_CHARS) return undefined;
  // Quick whole-text checks before line scan.
  if (FOOTNOTE_SYNTAX.test(markdown) || MYST_CROSS_REF.test(markdown)) return undefined;

  const lines = markdown.split(/\r\n|\r|\n/u);
  if (lines.length < MIN_HEADING_CHUNK_LINES * 2) return undefined;

  const fenceStack: Array<{ char: string; length: number }> = [];
  let inMathBlock = false;
  let inHtmlComment = false;
  let threadDepth = 0;
  let openHtmlDepth = 0;

  const cutIndices: number[] = [0];
  let chunkStart = 0;
  let prevBlank = true;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const trimmed = line.trim();
    const isBlank = trimmed === "";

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
    ) {
      const linesInChunk = index - chunkStart;
      const isHeadingCut = linesInChunk >= MIN_HEADING_CHUNK_LINES && ATX_HEADING.test(line);
      const isSizeCut = linesInChunk >= TARGET_CHUNK_LINES && SAFE_BLOCK_START.test(line);
      if (isHeadingCut || isSizeCut) {
        cutIndices.push(index);
        chunkStart = index;
      }
    }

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

    // Document-wide cross-section constructs outside code/math fences -> bail out to full render.
    if (
      LINK_REF_DEF.test(line)
      || MYST_TARGET_LABEL.test(line)
      || DIRECTIVE_NAME_OR_LABEL.test(line)
      || TOC_MARKER.test(line)
    ) {
      return undefined;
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
      HTML_OPEN_OR_CLOSE.lastIndex = 0;
      let tagMatch: RegExpExecArray | null;
      while ((tagMatch = HTML_OPEN_OR_CLOSE.exec(withoutComments)) !== null) {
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

  const chunks: SourceChunk[] = [];
  for (let index = 0; index < cutIndices.length; index += 1) {
    const start = cutIndices[index]!;
    const end = index + 1 < cutIndices.length ? cutIndices[index + 1]! : lines.length;
    chunks.push({
      text: lines.slice(start, end).join("\n"),
      startLine: baseLine + start,
      lineCount: end - start,
    });
  }
  return chunks;
}

const LINE_ATTR_PATTERN =
  /\b(data-(?:line|end-line|okf-line|okf-end-line|okf-marker-line|okf-marker-end-line|okf-label-line|okf-definition-line|okf-footnote-line|okf-picture-line|okf-picture-end-line|myst-checkbox-line|myst-radio-line))="(\d+)"/gu;
const TAB_ID_PATTERN = /\b(myst-tab(?:panel)?-)(\d+)(-\d+)\b/gu;
const RADIO_ID_PATTERN = /\b(myst-radio-(?:group-)?)(\d+)(-label)?\b/gu;

/** Shifts all rendered source-line attributes and line-based tab/radio IDs in `html` by `delta`. */
export function shiftRenderedHtmlLines(html: string, delta: number): string {
  if (delta === 0 || html === "") return html;
  let shifted = html.replace(LINE_ATTR_PATTERN, (_match, attr: string, value: string) => `${attr}="${Number(value) + delta}"`);
  if (shifted.includes("myst-tab")) {
    shifted = shifted.replace(TAB_ID_PATTERN, (_match, prefix: string, line: string, suffix: string) =>
      `${prefix}${Number(line) + delta}${suffix}`);
  }
  if (shifted.includes("myst-radio-")) {
    shifted = shifted.replace(RADIO_ID_PATTERN, (_match, prefix: string, line: string, suffix: string | undefined) =>
      `${prefix}${Number(line) + delta}${suffix ?? ""}`);
  }
  return shifted;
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
  ) => Promise<{
    html: string;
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

/**
 * Renders a chunked document using the bounded per-chunk cache. Each chunk is rendered as
 * `frontmatterPrefix + chunk.text` (starting at `baseStartLine = frontmatterLines + 1`) so every
 * renderer pass sees consistent frontmatter and line arrays, and cached results are shifted vertically
 * by `chunk.startLine - baseStartLine`. Returns `undefined` when global budgets require falling back
 * to a full single-pass render.
 */
export async function renderChunkedDocument(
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

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index]!;
    const cacheKey = `${sourcePathKey}\0${frontmatterHash}\0${extensionsKey}\0${contentDigest(chunk.text)}`;
    let entry = chunkCache.get(cacheKey);
    if (entry !== undefined) {
      const fresh = await verificationsStillMatch(entry.verifications, context);
      if (!fresh) entry = undefined;
    }

    if (entry === undefined) {
      const rendered = await callbacks.renderSingleChunk(
        frontmatterPrefix + chunk.text,
        context,
      );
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
