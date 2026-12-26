/**
 * Documents larger than the render caches, and the two counted passes over them: the chunks a render
 * renders again and the chunks a sanitize pass sanitizes again.
 */
import * as assert from "node:assert/strict";
import { mock } from "node:test";

import {
  type IncrementalRenderResult,
  type RenderedHtmlChunk,
  renderChunkedDocument,
  splitIntoRenderChunks,
} from "../../../src/core/render/incrementalRender";
import { loadEngine } from "../../../src/core/render/mystEngine";
import { renderSinglePass } from "../../../src/core/render/mystRenderer";
import * as htmlSanitizer from "../../../src/core/security/html-sanitizer";
import { rewriteSphinxHtmlChunks } from "../../../src/core/security/incrementalSanitize";
import { createPreviewResourcePolicy, type PolicyFiles } from "../../../src/core/security/resource-policy";

/** A document of `count` chunks: the blank lines make each section one chunk and cost the renderer nothing. */
export function documentOfChunks(count: number, name = "doc"): string {
  return Array.from({ length: count }, (_, index) =>
    `## ${name} heading ${index}\n\nParagraph ${index} of ${name} with a [link](https://example.org/${index}).\n${"\n".repeat(60)}`).join("");
}

/** A document of `count` different code blocks and a footnote, so that it is rendered whole. */
export function wholeCodeDocument(count: number, name = "value"): string {
  const blocks = Array.from({ length: count }, (_, index) => `\`\`\`python\n${name}_${index} = ${index}\n\`\`\`\n`);
  return [...blocks, "A note.[^one]", "", "[^one]: The note."].join("\n");
}

/** Renders `source` by chunks; `rendered` counts the chunks the cache did not give. */
export async function renderChunks(source: string): Promise<{ chunks: number; rendered: number; result: IncrementalRenderResult }> {
  const engine = await loadEngine();
  const chunks = splitIntoRenderChunks(source, 1);
  assert.ok(chunks !== undefined, "the document is cut into chunks");
  let rendered = 0;
  const result = await renderChunkedDocument(chunks, "", 1, undefined, {
    renderSingleChunk: async (chunkSource, context, startCounts) => {
      rendered += 1;
      return { ...await renderSinglePass(chunkSource, context, engine, startCounts), verifications: [] };
    },
    maxIncludeExpansions: 1_000,
    maxIncludeChars: 10_000_000,
    maxExtensionWarnings: 10,
  });
  assert.ok(result !== undefined);
  return { chunks: chunks.length, rendered, result };
}

const EMPTY_FILES: PolicyFiles = {
  realpath: async (target) => target,
  stat: async () => ({ kind: "other", size: 0 }),
  readFile: async () => new Uint8Array(),
  caseInsensitivePaths: false,
};

export function sanitizeContext(): htmlSanitizer.HtmlRewriteContext {
  return {
    outputRoot: "/workspace",
    policy: createPreviewResourcePolicy(EMPTY_FILES, "/workspace", "/workspace", false),
    nonce: "test-nonce",
    sourceMapping: { sourceFile: "/workspace/doc.md", documentId: "doc-1" },
    resolveResource: () => undefined,
    resolveNavigation: (request) => ({ kind: "deferred", value: request }),
  };
}

/** Sanitizes `chunks` by chunks; `sanitized` counts those the cache did not give. */
export function sanitizeCounted(chunks: readonly RenderedHtmlChunk[]): { sanitized: number; content: string } {
  const spy = mock.method(htmlSanitizer, "sanitizeHtmlFragment");
  try {
    const result = rewriteSphinxHtmlChunks(chunks, "", sanitizeContext());
    assert.ok(result?.parts, "the chunks are sanitized one by one");
    return { sanitized: spy.mock.callCount(), content: result.parts.content };
  } finally {
    spy.mock.restore();
  }
}
