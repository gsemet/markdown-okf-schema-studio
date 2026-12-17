/**
 * Surgical chunk-delta planner for large chunked documents.
 *
 * Compares the sanitized chunk summaries of the previous and next renders of a document and emits a
 * compact {@link ContentPatchDelta} describing only the changed middle chunk range, so the host
 * sends kilobytes instead of megabytes over IPC and the page splices only the changed elements
 * without parsing or hashing unchanged blocks.
 */

import type { ContentPatchDelta } from "../protocol/hostToPage";
import { MAX_PATCH_CONTENT_LENGTH } from "./contentPatch";
import type { SanitizedChunkSummary } from "../security/incrementalSanitize";
import { type PartedPage, shellsDiffer } from "./pageParts";

export interface ChunkedWebviewSummary extends PartedPage {
  readonly sanitizedChunks?: readonly SanitizedChunkSummary[];
  readonly propertiesTableHtml?: string;
  readonly blankRunsHtml?: string;
  readonly hasAlignedFloat?: boolean;
  readonly outdated?: { asked: boolean };
}

const BLANK_RUNS_VALUE = /data-okf-blank-runs="([^"]*)"/u;
const NONCE_OR_SCRIPT = /nonce\s*=|<script/iu;

/** The answer for a chunk of a summary that does not carry it, kept per chunk summary. */
const readChunks = new WeakMap<SanitizedChunkSummary, boolean>();

/** Whether the chunk holds a nonce or a script: the sanitizer's answer, else read once and remembered. */
function chunkCarriesNonceOrScript(chunk: SanitizedChunkSummary): boolean {
  if (chunk.carriesNonceOrScript !== undefined) return chunk.carriesNonceOrScript;
  let carries = readChunks.get(chunk);
  if (carries === undefined) {
    carries = NONCE_OR_SCRIPT.test(chunk.html);
    readChunks.set(chunk, carries);
  }
  return carries;
}

/**
 * Whether the page keeps the chunk of `previous` as it is for `next`: the keys of the two are the same, or
 * (a chunk a comment changed in the page, whose key is not the one of a render) the chunks hold the same
 * elements and the same text. Chunks whose keys differ are compared by their text only where the scan of
 * the prefix and of the suffix stops, so an edit reads the chunk it changed and the chunk of a comment.
 */
function keepsChunk(previous: SanitizedChunkSummary, next: SanitizedChunkSummary): boolean {
  return previous.key === next.key || (previous.topElementCount === next.topElementCount && previous.html === next.html);
}

/**
 * Whether the whole content of `next` can go in a patch: no chunk, table or blank run holds a nonce
 * or a script (the patch of a page that holds one is refused, S2), and the content is not longer
 * than a page text may be. The chunks the page keeps are checked too (the answer is remembered per
 * chunk, so an edit reads only the chunk it changed).
 */
function contentIsPatchable(next: ChunkedWebviewSummary, chunks: readonly SanitizedChunkSummary[]): boolean {
  const table = next.parts?.table ?? next.propertiesTableHtml ?? "";
  const tail = next.parts?.tail ?? next.blankRunsHtml ?? "";
  if (NONCE_OR_SCRIPT.test(table) || NONCE_OR_SCRIPT.test(tail)) return false;
  let length = table.length + tail.length + chunks.length - 1;
  for (const chunk of chunks) {
    length += chunk.html.length;
    if (length > MAX_PATCH_CONTENT_LENGTH || chunkCarriesNonceOrScript(chunk)) return false;
  }
  return length <= MAX_PATCH_CONTENT_LENGTH;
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
  // The delta keeps the loaded page's shell: it is sent only when the new shell is the same one.
  if (shellsDiffer(previous, next)) return undefined;

  const hasPropertiesElement = (previous.propertiesTableHtml ?? "") !== "";
  const leadingFixed = hasPropertiesElement ? 1 : 0;

  let prefixChunks = 0;
  const maxPrefix = Math.min(prevChunks.length, nextChunks.length);
  while (
    prefixChunks < maxPrefix
    && keepsChunk(prevChunks[prefixChunks]!, nextChunks[prefixChunks]!)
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
    if (!keepsChunk(prevChunk, nextChunk)) break;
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
  if (!contentIsPatchable(next, nextChunks)) return undefined;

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
