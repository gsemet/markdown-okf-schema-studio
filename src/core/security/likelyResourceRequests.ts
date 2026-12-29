/**
 * The guess of the resources a page asks for, read off its HTML text before the synchronous sanitizer
 * runs, so that the policy can ask the file system first. A document rendered in chunks is read chunk
 * by chunk, and the answer of a chunk is kept (CR-726). What is kept is the list of requests, never a
 * decision: the policy checks each request again at each render.
 */

import { BoundedCache } from "../render/boundedCache";
import type { RenderedHtmlChunk } from "../render/incrementalRender";
import type { ResourceRequest } from "./resource-policy";

const MAX_CACHED_CHUNKS = 256;
const MAX_CACHED_CHARS = 2_000_000;

const chunkRequests = new BoundedCache<readonly string[]>(
  MAX_CACHED_CHUNKS,
  MAX_CACHED_CHARS,
  (key, requests) => requests.reduce((length, request) => length + request.length, key.length),
);

function decodeHtmlAttribute(value: string): string {
  return value
    .replace(/&#x([\da-f]+);/giu, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/gu, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&quot;/gu, '"').replace(/&apos;/gu, "'").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&");
}

/**
 * The requests read off `html` (`src`, `srcset`, `poster`, `data` and the `href` of a `<link>`), each
 * once; the quotes of the regular expressions are written as hexadecimal escapes.
 */
function scanRequests(html: string): string[] {
  const requests: string[] = [];
  for (const match of html.matchAll(/\b(src|srcset|poster|data)\s*=\s*(?:\x22([^\x22]*)\x22|\x27([^\x27]*)\x27)/giu)) {
    const value = decodeHtmlAttribute(match[2] ?? match[3] ?? "");
    if (match[1].toLowerCase() === "srcset") {
      for (const candidate of value.split(",")) requests.push(candidate.trim().split(/\s+/u)[0]);
    } else {
      requests.push(value);
    }
  }
  for (const match of html.matchAll(/<link\b[^>]*?\bhref\s*=\s*(?:\x22([^\x22]*)\x22|\x27([^\x27]*)\x27)/giu)) {
    requests.push(decodeHtmlAttribute(match[1] ?? match[2] ?? ""));
  }
  return [...new Set(requests)].filter((request) => request !== "" && !request.startsWith("#"));
}

function asImageRequests(requests: Iterable<string>, baseDirectory: string): ResourceRequest[] {
  return Array.from(requests, (request) => ({ request, baseDirectory, options: { image: true } }));
}

/**
 * The resource requests the sanitizer is likely to resolve for `html`. A guess only: a request it
 * misses is found by the sanitizer itself and primed before a second pass.
 */
export function likelyResourceRequests(html: string, baseDirectory: string): ResourceRequest[] {
  return asImageRequests(scanRequests(html), baseDirectory);
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
/**
 * The same guess for a page in chunks: the union of what each chunk asks for. A chunk is read when its
 * key is new in this base directory. One call is one render of the cache: it evicts nothing before the
 * last chunk is read.
 */
export function likelyChunkResourceRequests(
  chunks: readonly RenderedHtmlChunk[],
  baseDirectory: string,
): ResourceRequest[] {
  const endRender = chunkRequests.startRender();
  try {
    const union = new Set<string>();
    for (const chunk of chunks) {
      const key = `${baseDirectory}\0${chunk.key}`;
      let requests = chunkRequests.get(key);
      if (requests === undefined) {
        requests = scanRequests(chunk.html);
        chunkRequests.set(key, requests);
      }
      for (const request of requests) union.add(request);
    }
    return asImageRequests(union, baseDirectory);
  } finally {
    endRender();
  }
}
