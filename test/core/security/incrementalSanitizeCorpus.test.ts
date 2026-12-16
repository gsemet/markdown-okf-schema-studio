/**
 * The incremental sanitizer against the full one over Markdown documents: ordinary and hostile
 * blocks placed in the first, a middle and the last chunk of a long document, mid-document edits with
 * a warm cache, and real Markdown files of the repository. The cases that hand hostile HTML straight
 * to the sanitizer, the fallbacks and the cache key are in `incrementalSanitizeAttacks.test.ts`.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  CHUNK_POSITIONS,
  chunkIndexOf,
  documentOf,
  EDITS,
  insertInMiddle,
  readRepositoryFile,
  REAL_SPLITTABLE_FILES,
  sections,
  type ChunkPosition,
} from "../render/incrementalCorpus";
import { clearIncrementalRenderCache, type RenderedHtmlChunk } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { blankRunsMarker } from "../../../src/core/render/renderPipeline";
import { clearIncrementalSanitizeCache } from "../../../src/core/security/incrementalSanitize";
import { ALLOWED_IMAGES, HOSTILE_CASES, ORDINARY_CASES, type MarkdownCase } from "./incrementalSanitizeCases";
import { assertSamePage, image, sanitizeBothWays, sanitizedSections, type Outcome } from "./incrementalSanitizeSupport";

const SECTION_COUNT = 120;
const IMAGES = new Map(ALLOWED_IMAGES.map(image));

async function render(text: string, minimumChunks = 8): Promise<{ chunks: readonly RenderedHtmlChunk[]; blank: string }> {
  const rendered = await renderMyst(text);
  assert.ok(rendered.htmlChunks, "the document is split into chunks (the incremental path has something to compare)");
  assert.ok(rendered.htmlChunks.length >= minimumChunks, "the document has enough chunks");
  return { chunks: rendered.htmlChunks, blank: blankRunsMarker(text) };
}

/** The numbers of the sections a rendered chunk holds. */
function sectionsOfChunk(chunk: RenderedHtmlChunk): number[] {
  return [...chunk.html.matchAll(/<h2[^>]*>Heading (\d+)<\/h2>/gu)].map((match) => Number(match[1]));
}

/** Where the chunk of the block is, as the position the block was placed at says. */
function assertPlace(chunks: readonly RenderedHtmlChunk[], index: number, position: ChunkPosition, label: string): void {
  if (position === "first") assert.equal(index, 0, `${label}: the block is in the first chunk`);
  else if (position === "last") assert.equal(index, chunks.length - 1, `${label}: the block is in the last chunk`);
  else assert.ok(index > 0 && index < chunks.length - 1, `${label}: the block is in a middle chunk (${index} of ${chunks.length})`);
}

interface Expectation {
  readonly incremental: boolean;
  readonly cached: boolean;
}

/**
 * The sections the incremental run must sanitize again: those of a chunk that is new since the last
 * run and those of the chunk of the block when it is never cached.
 */
function expectedSanitized(
  chunks: readonly RenderedHtmlChunk[],
  previousKeys: ReadonlySet<string>,
  blockChunk: number,
  expectation: Expectation,
): number[] {
  const numbers: number[] = [];
  chunks.forEach((chunk, index) => {
    const fresh = !previousKeys.has(chunk.key);
    if (fresh || (index === blockChunk && !expectation.cached)) numbers.push(...sectionsOfChunk(chunk));
  });
  return numbers.sort((a, b) => a - b);
}

function checkOutcome(outcome: Outcome, expectation: Expectation, label: string): void {
  if (expectation.incremental) {
    assertSamePage(outcome, label);
  } else {
    assert.equal(outcome.chunked, undefined, `${label}: the page is sanitized whole`);
  }
}

async function checkBlock(markdownCase: MarkdownCase, position: ChunkPosition): Promise<void> {
  const label = `${markdownCase.name} (${position})`;
  const mark = `MARK ${markdownCase.name}`;
  const base = sections(SECTION_COUNT);
  const slot = position === "first" ? 2 : position === "middle" ? 75 : SECTION_COUNT;
  base.splice(slot, 0, `${mark}\n\n${markdownCase.block}\n`);
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();

  const first = await render(documentOf(base));
  const blockChunk = chunkIndexOf(first.chunks, mark);
  assertPlace(first.chunks, blockChunk, position, label);
  const cold = sanitizeBothWays(first.chunks, first.blank, { images: IMAGES });
  checkOutcome(cold, markdownCase, `${label}, cold`);

  // The same chunks again: a chunk that may be cached is not sanitized a second time.
  const keys = new Set(first.chunks.map((chunk) => chunk.key));
  const again = sanitizeBothWays(first.chunks, first.blank, { images: IMAGES });
  checkOutcome(again, markdownCase, `${label}, warm`);
  if (markdownCase.incremental) {
    assert.deepEqual(
      sanitizedSections(again),
      expectedSanitized(first.chunks, keys, blockChunk, markdownCase),
      `${label}: only the chunks that cannot be cached are sanitized again`,
    );
  }

  // Edits in the middle of the document, the caches staying warm from one edit to the next.
  // The sanitizer keeps every chunk it saw (the cache is far from full), so a chunk is new when no earlier run had it.
  const seenKeys = new Set(keys);
  for (const edit of EDITS) {
    const edited = edit.apply(base);
    const next = await render(documentOf(edited));
    const nextBlock = chunkIndexOf(next.chunks, mark);
    const outcome = sanitizeBothWays(next.chunks, next.blank, { images: IMAGES });
    checkOutcome(outcome, markdownCase, `${label}, after "${edit.name}"`);
    if (markdownCase.incremental) {
      assert.deepEqual(
        sanitizedSections(outcome),
        expectedSanitized(next.chunks, seenKeys, nextBlock, markdownCase),
        `${label}, after "${edit.name}": only the new chunks and the ones that cannot be cached are sanitized`,
      );
    }
    for (const chunk of next.chunks) seenKeys.add(chunk.key);
  }

  // An edit that removes the block, then one that puts it back (the page of the first, then of the last chunk).
  const removed = await render(documentOf(base.filter((part) => !part.startsWith(mark))));
  checkOutcome(sanitizeBothWays(removed.chunks, removed.blank, { images: IMAGES }), { incremental: true, cached: true }, `${label}, block removed`);
  const restored = await render(documentOf(base));
  checkOutcome(sanitizeBothWays(restored.chunks, restored.blank, { images: IMAGES }), markdownCase, `${label}, block restored`);
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S1
for (const markdownCase of [...ORDINARY_CASES, ...HOSTILE_CASES]) {
  test(`incremental sanitization equals full sanitization: ${markdownCase.name}`, { timeout: 120_000 }, async () => {
    for (const position of CHUNK_POSITIONS) {
      await checkBlock(markdownCase, position);
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S1
for (const file of REAL_SPLITTABLE_FILES) {
  test(`incremental sanitization equals full sanitization on a real file: ${file}`, { timeout: 120_000 }, async () => {
    clearIncrementalRenderCache();
    clearIncrementalSanitizeCache();
    const text = readRepositoryFile(file);
    const first = await render(text, 2);
    checkOutcome(sanitizeBothWays(first.chunks, first.blank), { incremental: true, cached: true }, `${file}, cold`);
    for (const [name, edited] of [
      ["inserted in the middle", insertInMiddle(text, "An inserted paragraph.\n\nAnd another one.")],
      ["appended", `${text}\nA last paragraph.\n`],
      ["prepended", `Lines above.\n\nAnd more lines above.\n\n${text}`],
      ["back to the original", text],
    ] as const) {
      const next = await render(edited, 2);
      checkOutcome(sanitizeBothWays(next.chunks, next.blank, { images: IMAGES }), { incremental: true, cached: true }, `${file}, ${name}`);
    }
    // Each hostile and ordinary block of the corpus placed in the middle of the real file.
    for (const markdownCase of [...ORDINARY_CASES, ...HOSTILE_CASES]) {
      const next = await render(insertInMiddle(text, `MARK real ${markdownCase.name}\n\n${markdownCase.block}\n`), 2);
      checkOutcome(sanitizeBothWays(next.chunks, next.blank, { images: IMAGES }), markdownCase, `${file} with ${markdownCase.name}`);
    }
  });
}
