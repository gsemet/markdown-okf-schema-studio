/**
 * Incremental per-chunk HTML sanitization built on `sanitizeHtmlFragment`.
 *
 * Large chunked documents reuse cached sanitized chunk HTML across edits, skipping `parse5` parsing,
 * tree walking, source-mapping injection, and serialization for every unchanged chunk. Only chunks
 * that changed are sanitized; unchanged chunks that moved vertically or after block-count changes
 * have their line attributes and `data-sphinx-preview-block` numbers shifted in place.
 */

import type { DefaultTreeAdapterTypes } from "parse5";

import { BoundedCache } from "../render/boundedCache";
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
  /** Stable key of the chunk's unshifted sanitized HTML (changes iff this chunk's content changed). */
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
}

export interface ChunkedRewriteResult extends HtmlRewriteResult {
  /** Combined KaTeX style map when `typesetFragment` produced math styles. */
  readonly mathStyles?: ReadonlyMap<string, string>;
  /** Per-chunk summaries for surgical delta patching. */
  readonly sanitizedChunks: readonly SanitizedChunkSummary[];
}

interface ResourceCheck {
  readonly request: string;
  readonly path: string;
  readonly uri: string;
}

interface CachedSanitizedChunk {
  startLine: number;
  blockOffset: number;
  sanitizedHtml: string;
  readonly blockCount: number;
  readonly topElementCount: number;
  readonly hasAlignedFloat: boolean;
  readonly hasMath: boolean;
  readonly resources: readonly ResourceCheck[];
  readonly mathStyles: ReadonlyArray<readonly [string, string]>;
}

const MAX_CACHED_CHUNKS = 256;
const MAX_CACHED_CHARS = 12_000_000;

const sanitizeCache = new BoundedCache<CachedSanitizedChunk>(
  MAX_CACHED_CHUNKS,
  MAX_CACHED_CHARS,
  (key, entry) => key.length + entry.sanitizedHtml.length,
);

/** Clears the per-chunk sanitization cache (for tests and isolation). */
export function clearIncrementalSanitizeCache(): void {
  sanitizeCache.clear();
}

// Document-level tags that require full-document `parse5.parse` (head/body/main/style/script/link/meta/title).
const DOCUMENT_LEVEL_TAG = /<(?:!doctype|html|head|body|main|style|script|link|meta|title)\b/iu;

const SANITIZED_LINE_ATTR =
  /\b(data-(?:line|end-line|sphinx-source-line|sphinx-source-end-line|okf-line|okf-end-line|okf-marker-line|okf-marker-end-line|okf-label-line|okf-definition-line|okf-footnote-line|okf-picture-line|okf-picture-end-line|myst-checkbox-line|myst-radio-line))="(\d+)"/gu;
const SANITIZED_TAB_ID = /\b(myst-tab(?:panel)?-)(\d+)(-\d+)\b/gu;
const SANITIZED_RADIO_ID = /\b(myst-radio-(?:group-)?)(\d+)(-label)?\b/gu;
const SANITIZED_BLOCK_ID = /\bdata-sphinx-preview-block="source-block-(\d+)"/gu;
const MATH_STYLE_CLASS = /\bstudio-math-style-(\d+)\b/gu;

/** Shifts line attributes, line-based tab/radio IDs, and `source-block-N` IDs in sanitized chunk HTML. */
export function shiftSanitizedChunkHtml(html: string, lineDelta: number, blockOffset: number): string {
  if (html === "" || (lineDelta === 0 && blockOffset === 0)) return html;
  let shifted = html;
  if (lineDelta !== 0) {
    shifted = shifted.replace(SANITIZED_LINE_ATTR, (_match, attr: string, value: string) =>
      `${attr}="${Number(value) + lineDelta}"`);
    if (shifted.includes("myst-tab")) {
      shifted = shifted.replace(SANITIZED_TAB_ID, (_match, prefix: string, line: string, suffix: string) =>
        `${prefix}${Number(line) + lineDelta}${suffix}`);
    }
    if (shifted.includes("myst-radio-")) {
      shifted = shifted.replace(SANITIZED_RADIO_ID, (_match, prefix: string, line: string, suffix: string | undefined) =>
        `${prefix}${Number(line) + lineDelta}${suffix ?? ""}`);
    }
  }
  if (blockOffset !== 0) {
    shifted = shifted.replace(SANITIZED_BLOCK_ID, (_match, block: string) =>
      `data-sphinx-preview-block="source-block-${Number(block) + blockOffset}"`);
  }
  return shifted;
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
  return html.replace(MATH_STYLE_CLASS, (whole) => remap.get(whole) ?? whole);
}

/**
 * Sanitizes a chunked body using the per-chunk cache, returning `undefined` when any chunk
 * contains document-level HTML or table styles that require a full-document `rewriteSphinxHtml` pass.
 */
export function rewriteSphinxHtmlChunks(
  chunks: readonly RenderedHtmlChunk[],
  blankRunsHtml: string,
  context: HtmlRewriteContext,
  typesetFragment?: (fragment: DefaultTreeAdapterTypes.DocumentFragment) => ReadonlyMap<string, string> | undefined,
): ChunkedRewriteResult | undefined {
  if (chunks.length === 0) return undefined;
  for (let index = 0; index < chunks.length; index += 1) {
    if (DOCUMENT_LEVEL_TAG.test(chunks[index]!.html)) return undefined;
  }
  if (blankRunsHtml && DOCUMENT_LEVEL_TAG.test(blankRunsHtml)) return undefined;

  countPageParse();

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
      for (const check of entry.resources) {
        const current = context.resolveResource(check.request, context.outputRoot);
        if (!current || current.path !== check.path || current.uri !== check.uri) {
          entry = undefined;
          break;
        }
      }
    }

    if (entry === undefined) {
      const resolvedResources: ResourceCheck[] = [];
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
        hasMath: chunkHasMath,
        resources: resolvedResources,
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

    let html = entry.sanitizedHtml;
    if (entry.hasMath) {
      anyMath = true;
      if (entry.mathStyles.length > 0) {
        html = remapMathStyles(html, entry.mathStyles, docMathStyles);
      }
    }
    sanitizedParts.push(html);
    sanitizedChunks.push({
      key: chunk.key,
      topElementCount: entry.topElementCount,
      blockCount: entry.blockCount,
      startLine: chunk.startLine,
      blockOffset,
      html,
    });
    blockOffset += entry.blockCount;
    if (entry.hasAlignedFloat) anyAlignedFloat = true;
  }

  let blankRunsSanitized = "";
  if (blankRunsHtml) {
    const blankFragment = sanitizeHtmlFragment(blankRunsHtml, { ...context, transformTree: undefined });
    diagnostics.push(...blankFragment.diagnostics);
    blankRunsSanitized = blankFragment.html;
  }

  const content = sanitizedParts.join("\n") + blankRunsSanitized;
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
  };
}
