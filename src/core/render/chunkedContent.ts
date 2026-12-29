/**
 * The text of a page rendered in chunks, put together only where the whole text is needed: the render
 * output of a chunked document carries its chunks and its blank runs, not a second copy of them
 * (CR-726). A module of its own, so that the renderer does not load the sanitizer.
 */

import type { RenderedHtmlChunk } from "./incrementalRender";

let joinedRenders = 0;

/** The content of a chunked page: its chunks joined by a newline, then the blank runs. */
export function joinChunkedContent(chunks: readonly string[], tail: string): string {
  return chunks.join("\n") + tail;
}

/** What the source render gives of a page: the whole `html`, or its chunks and blank runs. */
export interface RenderedContent {
  readonly html?: string;
  readonly htmlChunks?: readonly RenderedHtmlChunk[];
  readonly blankRunsHtml?: string;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-015
/**
 * The whole HTML of a render: its `html`, or its chunks joined, with the blank runs. A join is
 * counted (see {@link joinedRenderCount}): a keystroke in a chunked document makes none.
 */
export function wholeRenderedHtml(content: RenderedContent): string {
  if (content.html !== undefined) return content.html;
  joinedRenders += 1;
  return joinChunkedContent((content.htmlChunks ?? []).map((chunk) => chunk.html), content.blankRunsHtml ?? "");
}

/** How many times the whole HTML of a chunked render was put together so far (a probe for tests). */
export function joinedRenderCount(): number {
  return joinedRenders;
}
