/**
 * Surgical chunk-delta planner for large chunked documents.
 *
 * Compares the sanitized chunk summaries of the previous and next renders of a document and emits a
 * compact {@link ContentPatchDelta} describing only the changed middle chunk range, so the host
 * sends kilobytes instead of megabytes over IPC and the page splices only the changed elements
 * without parsing or hashing unchanged blocks.
 */

import { type ContentPatchDelta, MAX_PAGE_TEXT_LENGTH } from "../protocol/hostToPage";
import type { SanitizedChunkSummary } from "../security/incrementalSanitize";

export interface ChunkedWebviewSummary {
  readonly sanitizedChunks?: readonly SanitizedChunkSummary[];
  readonly propertiesTableHtml?: string;
  readonly blankRunsHtml?: string;
  readonly hasAlignedFloat?: boolean;
  readonly outdated?: { asked: boolean };
}

const BLANK_RUNS_VALUE = /data-okf-blank-runs="([^"]*)"/u;

function isPatchableFragment(html: string): boolean {
  return html.length <= MAX_PAGE_TEXT_LENGTH
    && !/nonce\s*=/iu.test(html)
    && !/<script/iu.test(html);
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * Computes a surgical block-range delta between `previous` and `next`, or `undefined` when a full
 * `contentHtml` patch should be used instead.
 */
export function planContentPatchDelta(
  previous: ChunkedWebviewSummary,
  next: ChunkedWebviewSummary,
): ContentPatchDelta | undefined {
  if (previous.outdated) return undefined;
  const prevChunks = previous.sanitizedChunks;
  const nextChunks = next.sanitizedChunks;
  if (!prevChunks || !nextChunks || prevChunks.length < 2 || nextChunks.length < 2) return undefined;
  if ((previous.propertiesTableHtml ?? "") !== (next.propertiesTableHtml ?? "")) return undefined;

  const hasPropertiesElement = (previous.propertiesTableHtml ?? "") !== "";
  const leadingFixed = hasPropertiesElement ? 1 : 0;

  let prefixChunks = 0;
  const maxPrefix = Math.min(prevChunks.length, nextChunks.length);
  while (
    prefixChunks < maxPrefix
    && prevChunks[prefixChunks]!.key === nextChunks[prefixChunks]!.key
    && prevChunks[prefixChunks]!.startLine === nextChunks[prefixChunks]!.startLine
    && prevChunks[prefixChunks]!.blockOffset === nextChunks[prefixChunks]!.blockOffset
  ) {
    prefixChunks += 1;
  }

  let suffixChunks = 0;
  const maxSuffix = Math.min(prevChunks.length - prefixChunks, nextChunks.length - prefixChunks);
  let suffixLineDelta = 0;
  let suffixBlockDelta = 0;
  while (suffixChunks < maxSuffix) {
    const prevChunk = prevChunks[prevChunks.length - 1 - suffixChunks]!;
    const nextChunk = nextChunks[nextChunks.length - 1 - suffixChunks]!;
    if (prevChunk.key !== nextChunk.key) break;
    const lineDelta = nextChunk.startLine - prevChunk.startLine;
    const blockDelta = nextChunk.blockOffset - prevChunk.blockOffset;
    if (suffixChunks === 0) {
      suffixLineDelta = lineDelta;
      suffixBlockDelta = blockDelta;
    } else if (lineDelta !== suffixLineDelta || blockDelta !== suffixBlockDelta) {
      break;
    }
    suffixChunks += 1;
  }

  // Only emit a delta when at least one chunk is kept untouched; otherwise full contentHtml is simpler.
  if (prefixChunks === 0 && suffixChunks === 0) return undefined;

  let previousElements = leadingFixed;
  for (let index = 0; index < prevChunks.length; index += 1) {
    previousElements += prevChunks[index]!.topElementCount;
  }

  let prefixElements = leadingFixed;
  for (let index = 0; index < prefixChunks; index += 1) {
    prefixElements += prevChunks[index]!.topElementCount;
  }

  let suffixElements = 0;
  for (let index = prevChunks.length - suffixChunks; index < prevChunks.length; index += 1) {
    suffixElements += prevChunks[index]!.topElementCount;
  }

  const replaceParts: string[] = [];
  for (let index = prefixChunks; index < nextChunks.length - suffixChunks; index += 1) {
    replaceParts.push(nextChunks[index]!.html);
  }
  const replaceHtml = replaceParts.join("\n");
  if (!isPatchableFragment(replaceHtml)) return undefined;

  let blankRuns: string | undefined;
  if ((previous.blankRunsHtml ?? "") !== (next.blankRunsHtml ?? "")) {
    const match = BLANK_RUNS_VALUE.exec(next.blankRunsHtml ?? "");
    if (!match) return undefined;
    blankRuns = match[1];
  }

  return {
    previousElements,
    prefixElements,
    suffixElements,
    replaceHtml,
    suffixLineDelta,
    suffixBlockDelta,
    ...(blankRuns !== undefined ? { blankRuns } : {}),
    ...(next.hasAlignedFloat !== undefined ? { hasAlignedFloat: next.hasAlignedFloat } : {}),
  };
}
