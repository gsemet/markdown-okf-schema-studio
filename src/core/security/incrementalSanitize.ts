/**
 * Incremental per-chunk HTML sanitization built on `sanitizeHtmlFragment`.
 *
 * Large chunked documents reuse cached sanitized chunk HTML across edits, skipping `parse5` parsing,
 * tree walking, source-mapping injection, and serialization for every unchanged chunk. Only chunks
 * that changed are sanitized; unchanged chunks that moved vertically or after block-count changes
 * have their line attributes and `data-sphinx-preview-block` numbers shifted in place. The cache keeps
 * every chunk of the page sanitized last, and a bounded number of others (see `boundedCache.ts`).
 */

import type { DefaultTreeAdapterTypes } from "parse5";

import { shiftAttributes } from "../render/attributeShift";
import { BoundedCache } from "../render/boundedCache";
import { joinChunkedContent } from "../render/chunkedContent";
import type { RenderedHtmlChunk } from "../render/incrementalRender";
import { countPageParse } from "../preview/pageParseCounter";
import { createNonce } from "./csp";
import {
  type HtmlRewriteContext,
  type HtmlRewriteResult,
  type ResolvedResource,
  sanitizeHtmlFragment,
} from "./html-sanitizer";
import type { SecurityDiagnostic } from "./resource-policy";

/** Chunk-level metadata exposed to the content-patch planner for surgical DOM updates. */
export interface SanitizedChunkSummary {
  /** Stable key of the chunk's unshifted sanitized HTML: its rendered HTML and the files it shows. */
  readonly key: string;
  /** Number of top-level element children this chunk contributes inside `<main>`. */
  readonly topElementCount: number;
  /** Number of source-mapped blocks (`data-sphinx-preview-block`) in this chunk. */
  readonly blockCount: number;
  /** 1-based starting line of this chunk in the full document. */
  readonly startLine: number;
  /** Starting 0-based block offset of this chunk in the full document. */
  readonly blockOffset: number;
  /** Sanitized HTML of this chunk (already shifted to document lines and block numbers). */
  readonly html: string;
  /**
   * Whether `html` holds `nonce=` or `<script`, which a content patch refuses (WORK-016, S2). The
   * sanitizer reads each chunk once and the cache keeps the answer, so a keystroke reads only the
   * chunk it sanitizes. A summary made elsewhere may leave it out: the planner then reads the chunk.
   */
  readonly carriesNonceOrScript?: boolean;
}

export interface ChunkedRewriteResult extends HtmlRewriteResult {
  /** Combined KaTeX style map when `typesetFragment` produced math styles. */
  readonly mathStyles?: ReadonlyMap<string, string>;
  /** Per-chunk summaries for surgical delta patching. */
  readonly sanitizedChunks: readonly SanitizedChunkSummary[];
  /**
   * The content in pieces: the sanitized chunks (joined by a newline in the page) and the sanitized
   * blank runs that follow them. `parts.content` is the same text, built only when the context does
   * not skip the combined html (a record that keeps parts never builds it).
   */
  readonly contentPieces: { readonly chunks: readonly string[]; readonly tail: string };
}

/** What a content patch refuses in the content (the same test as `contentPatch.ts`). */
const NONCE_OR_SCRIPT = /nonce\s*=|<script/iu;

interface ResourceCheck {
  readonly request: string;
  readonly path: string;
  readonly uri: string;
}

interface NavigationCheck {
  readonly request: string;
  /** The answer of `resolveNavigation`, as JSON, so a later render can tell whether it changed. */
  readonly answer: string;
}

interface CachedSanitizedChunk {
  startLine: number;
  blockOffset: number;
  sanitizedHtml: string;
  readonly blockCount: number;
  readonly topElementCount: number;
  readonly hasAlignedFloat: boolean;
  readonly carriesNonceOrScript: boolean;
  readonly hasMath: boolean;
  readonly resources: readonly ResourceCheck[];
  readonly navigations: readonly NavigationCheck[];
  readonly mathStyles: ReadonlyArray<readonly [string, string]>;
}

const MAX_CACHED_CHUNKS = 256;
const MAX_CACHED_CHARS = 12_000_000;
const MAX_CACHED_TAG_ANSWER_CHARS = 100_000;

const sanitizeCache = new BoundedCache<CachedSanitizedChunk>(
  MAX_CACHED_CHUNKS,
  MAX_CACHED_CHARS,
  (key, entry) => key.length + entry.sanitizedHtml.length,
);

/** Whether a chunk holds a document-level tag, by chunk key: an unchanged chunk is not read again. */
const documentTagCache = new BoundedCache<boolean>(MAX_CACHED_CHUNKS, MAX_CACHED_TAG_ANSWER_CHARS);

/** Clears the per-chunk sanitization caches (for tests and isolation). */
export function clearIncrementalSanitizeCache(): void {
  sanitizeCache.clear();
  documentTagCache.clear();
}

// Document-level tags that require full-document `parse5.parse` (head/body/main/style/script/link/meta/title).
const DOCUMENT_LEVEL_TAG = /<(?:!doctype|html|head|body|main|style|script|link|meta|title)\b/iu;

// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
/** The tag check of one chunk; the answer depends on the chunk's HTML alone, which its key names. */
function holdsDocumentLevelTag(chunk: RenderedHtmlChunk): boolean {
  let answer = documentTagCache.get(chunk.key);
  if (answer === undefined) {
    answer = DOCUMENT_LEVEL_TAG.test(chunk.html);
    documentTagCache.set(chunk.key, answer);
  }
  return answer;
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
/** Shifts line attributes, line-based tab/radio IDs, and `source-block-N` IDs in the start tags of sanitized chunk HTML. */
export function shiftSanitizedChunkHtml(html: string, lineDelta: number, blockOffset: number): string {
  return shiftAttributes(html, { lines: lineDelta, blocks: blockOffset });
}

function remapMathStyles(
  html: string,
  chunkStyles: ReadonlyArray<readonly [string, string]>,
  docStyles: Map<string, string>,
): string {
  if (chunkStyles.length === 0) return html;
  const remap = new Map<string, string>();
  let needsRewrite = false;
  for (const [style, localClass] of chunkStyles) {
    let globalClass = docStyles.get(style);
    if (!globalClass) {
      globalClass = `studio-math-style-${docStyles.size}`;
      docStyles.set(style, globalClass);
    }
    remap.set(localClass, globalClass);
    if (localClass !== globalClass) needsRewrite = true;
  }
  if (!needsRewrite) return html;
  return shiftAttributes(html, { mathClasses: remap });
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * Sanitizes a chunked body using the per-chunk cache, returning `undefined` when any chunk
 * contains document-level HTML or table styles that require a full-document `rewriteSphinxHtml` pass.
 * One call is one render of the cache: it evicts nothing before the last chunk is read.
 */
export function rewriteSphinxHtmlChunks(
  ...args: Parameters<typeof sanitizeEachChunk>
): ChunkedRewriteResult | undefined {
  const endRender = sanitizeCache.startRender();
  const endTagRender = documentTagCache.startRender();
  try {
    return sanitizeEachChunk(...args);
  } finally {
    endTagRender();
    endRender();
  }
}

function sanitizeEachChunk(
  chunks: readonly RenderedHtmlChunk[],
  blankRunsHtml: string,
  context: HtmlRewriteContext,
  typesetFragment?: (fragment: DefaultTreeAdapterTypes.DocumentFragment) => ReadonlyMap<string, string> | undefined,
): ChunkedRewriteResult | undefined {
  if (chunks.length === 0) return undefined;
  for (let index = 0; index < chunks.length; index += 1) {
    if (holdsDocumentLevelTag(chunks[index]!)) return undefined;
  }
  if (blankRunsHtml && DOCUMENT_LEVEL_TAG.test(blankRunsHtml)) return undefined;

  let parsedEveryChunk = true;

  const sourceFile = context.sourceMapping?.sourceFile ?? "";
  const documentId = context.sourceMapping?.documentId ?? "";
  const keyPrefix = `${context.outputRoot}\0${sourceFile}\0${documentId}\0${typesetFragment ? "m" : "n"}\0`;

  const diagnostics: SecurityDiagnostic[] = [];
  const docMathStyles = new Map<string, string>();
  const sanitizedParts: string[] = [];
  const sanitizedChunks: SanitizedChunkSummary[] = [];
  let blockOffset = 0;
  let anyAlignedFloat = false;
  let anyMath = false;

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index]!;
    const cacheKey = keyPrefix + chunk.key;
    let entry = sanitizeCache.get(cacheKey);
    if (entry !== undefined) {
      const recorded = context.policy.diagnostics.length;
      for (const check of entry.resources) {
        const current = context.resolveResource(check.request, context.outputRoot);
        if (!current || current.path !== check.path || current.uri !== check.uri) {
          entry = undefined;
          break;
        }
      }
      for (const check of entry?.navigations ?? []) {
        if (JSON.stringify(context.resolveNavigation(check.request, context.outputRoot)) !== check.answer) {
          entry = undefined;
          break;
        }
      }
      // The chunk is sanitized again and records its refusals then: those of the check would count twice.
      if (entry === undefined) context.policy.diagnostics.length = recorded;
    }

    const parsedThisChunk = entry === undefined;
    if (entry === undefined) {
      const resolvedResources: ResourceCheck[] = [];
      const resolvedNavigations: NavigationCheck[] = [];
      let hadBlockedOrUnprimed = false;
      let hadStylesheet = false;
      let chunkHasMath = false;
      let chunkMathStyles: ReadonlyArray<readonly [string, string]> = [];
      const fragmentContext: HtmlRewriteContext = {
        ...context,
        resolveResource: (request, baseDirectory): ResolvedResource | undefined => {
          const resolved = context.resolveResource(request, baseDirectory);
          if (resolved) {
            resolvedResources.push({ request, path: resolved.path, uri: resolved.uri });
          } else {
            hadBlockedOrUnprimed = true;
          }
          return resolved;
        },
        resolveNavigation: (request, baseDirectory) => {
          const answer = context.resolveNavigation(request, baseDirectory);
          resolvedNavigations.push({ request, answer: JSON.stringify(answer) });
          return answer;
        },
        ...(context.processStylesheet ? {
          processStylesheet: (stylesheetPath: string) => {
            hadStylesheet = true;
            context.processStylesheet?.(stylesheetPath);
          },
        } : {}),
        ...(typesetFragment ? {
          transformTree: (fragment, hints) => {
            if (hints?.hasMath !== false) {
              const styles = typesetFragment(fragment as unknown as DefaultTreeAdapterTypes.DocumentFragment);
              if (styles !== undefined) {
                chunkHasMath = true;
                chunkMathStyles = Array.from(styles.entries());
              }
            }
          },
        } : { transformTree: undefined }),
      };

      const sanitized = sanitizeHtmlFragment(chunk.html, fragmentContext);
      // A chunk that leaves something open, or nests near the depth limit, parses differently in the whole page.
      if (!sanitized.selfContained) return undefined;
      // Table inline styles inject a global stylesheet into `<head>` with sequential class numbers.
      if (sanitized.tableStyles.size > 0) return undefined;
      diagnostics.push(...sanitized.diagnostics);

      entry = {
        startLine: chunk.startLine,
        blockOffset,
        sanitizedHtml: shiftSanitizedChunkHtml(sanitized.html, 0, blockOffset),
        blockCount: sanitized.blockCount,
        topElementCount: sanitized.topElementCount,
        hasAlignedFloat: sanitized.hasAlignedFloat,
        carriesNonceOrScript: NONCE_OR_SCRIPT.test(sanitized.html),
        hasMath: chunkHasMath,
        resources: resolvedResources,
        navigations: resolvedNavigations,
        mathStyles: chunkMathStyles,
      };
      if (!hadBlockedOrUnprimed && !hadStylesheet && sanitized.diagnostics.length === 0) {
        sanitizeCache.set(cacheKey, entry);
      }
    } else if (chunk.startLine !== entry.startLine || blockOffset !== entry.blockOffset) {
      entry.sanitizedHtml = shiftSanitizedChunkHtml(
        entry.sanitizedHtml,
        chunk.startLine - entry.startLine,
        blockOffset - entry.blockOffset,
      );
      entry.startLine = chunk.startLine;
      entry.blockOffset = blockOffset;
    }

    if (!parsedThisChunk) parsedEveryChunk = false;
    let html = entry.sanitizedHtml;
    if (entry.hasMath) {
      anyMath = true;
      if (entry.mathStyles.length > 0) {
        html = remapMathStyles(html, entry.mathStyles, docMathStyles);
      }
    }
    sanitizedParts.push(html);
    sanitizedChunks.push({
      // A patch keeps a block of the page by this key, so a file added or removed changes it.
      key: [chunk.key, ...entry.resources.map((check) => `${check.request}\0${check.uri}`)].join("\0"),
      topElementCount: entry.topElementCount,
      blockCount: entry.blockCount,
      startLine: chunk.startLine,
      blockOffset,
      html,
      carriesNonceOrScript: entry.carriesNonceOrScript,
    });
    blockOffset += entry.blockCount;
    if (entry.hasAlignedFloat) anyAlignedFloat = true;
  }

  let blankRunsSanitized = "";
  if (blankRunsHtml) {
    const blankFragment = sanitizeHtmlFragment(blankRunsHtml, { ...context, transformTree: undefined });
    if (!blankFragment.selfContained) return undefined;
    diagnostics.push(...blankFragment.diagnostics);
    blankRunsSanitized = blankFragment.html;
  }

  // One parse of the page's content when every chunk was parsed: a chunk taken from the cache was not.
  if (parsedEveryChunk) countPageParse();
  const content = context.skipCombinedHtml ? "" : joinChunkedContent(sanitizedParts, blankRunsSanitized);
  const token = createNonce().replace(/[^A-Za-z0-9]/gu, "");
  const marker = `<!--${token}-->`;
  const openingTag = anyAlignedFloat
    ? '<main id="sphinx-myst-preview-content" tabindex="-1" aria-label="Markdown OKF-Schema Studio preview content" data-okf-aligned-float="">'
    : '<main id="sphinx-myst-preview-content" tabindex="-1" aria-label="Markdown OKF-Schema Studio preview content">';
  const shell = `<html><head></head><body>${openingTag}${marker}</main></body></html>`;
  const at = shell.indexOf(marker);

  return {
    html: context.skipCombinedHtml ? "" : `${shell.slice(0, at)}${content}${shell.slice(at + marker.length)}`,
    diagnostics,
    parts: { shell, content, token: marker, openingTag },
    ...(anyMath ? { mathStyles: docMathStyles } : {}),
    sanitizedChunks,
    contentPieces: { chunks: sanitizedParts, tail: blankRunsSanitized },
  };
}
