/**
 * CR-687: what the three render caches keep besides the document rendered last still fits their
 * bounds, a render that fails, falls back or overlaps another leaves them evicting, and a warm cache
 * gives the same page as an empty one. Nothing here reads the clock.
 */
import * as assert from "node:assert/strict";
import { mock, test } from "node:test";

import { BoundedCache } from "../../../src/core/render/boundedCache";
import {
  clearHighlightCache,
  getHighlighter,
  highlightCodeBlocks,
  startHighlightRender,
} from "../../../src/core/render/highlight";
import {
  clearIncrementalRenderCache,
  renderChunkedDocument,
} from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import type { MystRenderContext } from "../../../src/core/render/mystTypes";
import { blankRunsMarker } from "../../../src/core/render/renderPipeline";
import { clearIncrementalSanitizeCache, rewriteSphinxHtmlChunks } from "../../../src/core/security/incrementalSanitize";
import { documentOfChunks, sanitizeContext, wholeCodeDocument } from "./cacheBoundSupport";

interface Kept {
  readonly size: number;
  readonly totalCost: number;
}

/** The cache that `render` tells of a render. */
async function cacheOf(render: () => unknown): Promise<Kept> {
  const spy = mock.method(BoundedCache.prototype, "startRender");
  try {
    await render();
    return spy.mock.calls[0]!.this as unknown as Kept;
  } finally {
    spy.mock.restore();
  }
}

interface FakeOptions {
  /** The characters of the HTML of each chunk. */
  readonly size?: number;
  readonly context?: MystRenderContext;
  /** Runs before each chunk that is rendered. */
  readonly before?: (rendered: number) => unknown;
  /** The includes each chunk counts, against a budget of 5. */
  readonly includes?: number;
}

/**
 * Renders the chunks `name` 0 to `count` - 1 with a renderer that parses nothing: the number of
 * chunks it was asked for, or -1 when the chunked render falls back.
 */
async function renderFake(name: string, count: number, options: FakeOptions = {}): Promise<number> {
  const chunks = Array.from({ length: count }, (_, index) => ({ text: `${name} ${index}`, startLine: index + 1, lineCount: 1 }));
  let rendered = 0;
  const result = await renderChunkedDocument(chunks, "", 1, options.context, {
    renderSingleChunk: async () => {
      await options.before?.(rendered);
      rendered += 1;
      return {
        html: "x".repeat(options.size ?? 10),
        targetCounts: {},
        diagnostics: [],
        dependencies: [],
        plantUmlBases: [],
        includeExpansions: options.includes ?? 0,
        includeBytes: 0,
        verifications: [],
      };
    },
    maxIncludeExpansions: 5,
    maxIncludeChars: 1_000,
    maxExtensionWarnings: 10,
  });
  return result === undefined ? -1 : rendered;
}

/** Sanitizes the chunks `name` 0 to `count` - 1, each one `html`; false when the chunked pass falls back. */
function sanitizeFake(name: string, count: number, html = "<p>text</p>"): boolean {
  const chunks = Array.from({ length: count }, (_, index) => ({ key: `${name} ${index}`, html, startLine: index + 1 }));
  return rewriteSphinxHtmlChunks(chunks, "", sanitizeContext()) !== undefined;
}

/** One render of the highlight cache over one block per text of `blocks`. */
function highlightRender(blocks: readonly string[]): void {
  const end = startHighlightRender();
  try {
    highlightCodeBlocks(blocks.map((code) => `<pre><code class="language-python">${code}</code></pre>`).join(""));
  } finally {
    end();
  }
}

const numbered = (count: number, name: string): string[] => Array.from({ length: count }, (_, index) => `${name}_${index} = 1\n`);

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C5: a render keeps everything it used, then the other entries are cut to the bounds", () => {
  const cache = new BoundedCache<string>(2, 10);
  const costs = cache as unknown as Kept;
  cache.set("old1", "");
  cache.set("old2", "");
  const end = cache.startRender();
  cache.set("a".repeat(20), "");
  cache.set("b", "");
  cache.set("c", "");
  cache.set("d", "");
  assert.equal(cache.size, 6, "nothing is evicted or refused while the render runs");
  end();
  assert.equal(cache.size, 6, "the other entries fit the bounds");
  const next = cache.startRender();
  cache.set("e", "");
  next();
  // Of the others (old1, old2, a x 20, b, c, d): the entry over the cost bound goes first, then the oldest.
  assert.equal(cache.size, 3);
  assert.equal(costs.totalCost, 3);
  assert.equal(cache.get("d"), "");
  assert.equal(cache.get("c"), "");
  assert.equal(cache.get("b"), undefined);
});

test("CR-687 C5: an entry over the cost bound that is not used goes first, and the older small ones stay", () => {
  const cache = new BoundedCache<string>(10, 10);
  cache.set("small", "");
  const end = cache.startRender();
  cache.set("z".repeat(20), "");
  end();
  const next = cache.startRender();
  cache.set("new", "");
  next();
  assert.equal(cache.size, 2);
  assert.equal(cache.get("small"), "");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C5: beyond the last document, the chunk cache keeps 256 chunks at most", async () => {
  clearIncrementalRenderCache();
  const cache = await cacheOf(() => renderFake("A", 270));
  assert.equal(cache.size, 270);
  const nothing = { resolveInclude: async () => undefined, listDocuments: async () => [] };
  // A toctree chunk under a document listing is not cached: this render reads and writes nothing.
  await renderFake("{toctree}", 1, { context: nothing });
  assert.equal(cache.size, 270);
  await renderFake("B", 1);
  assert.equal(cache.size, 257);
  const again = await renderFake("A", 270);
  assert.ok(again > 0 && again < 270, `${again} chunks of the first document were evicted`);
});

test("CR-687 C5: beyond the last document, the chunk cache keeps 8,000,000 characters at most", async () => {
  clearIncrementalRenderCache();
  const cache = await cacheOf(() => renderFake("A", 10, { size: 1_000_000 }));
  assert.ok(cache.totalCost > 10_000_000);
  await renderFake("B", 1);
  assert.ok(cache.totalCost <= 8_000_000 + 1_000, `${cache.totalCost} characters`);
  const again = await renderFake("A", 10, { size: 1_000_000 });
  assert.ok(again > 0 && again < 10, `${again} chunks of the first document were evicted`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C5: beyond the last page, the sanitize cache keeps 256 chunks at most", async () => {
  clearIncrementalSanitizeCache();
  const cache = await cacheOf(() => sanitizeFake("A", 270));
  assert.equal(cache.size, 270);
  // A blocked image keeps its chunk out of the cache: this pass reads and writes nothing.
  assert.ok(sanitizeFake("blocked", 1, '<p><img src="blocked.png"></p>'));
  assert.equal(cache.size, 270);
  sanitizeFake("B", 1);
  assert.equal(cache.size, 257);
});

test("CR-687 C5: beyond the last page, the sanitize cache keeps 12,000,000 characters at most", async () => {
  clearIncrementalSanitizeCache();
  const html = `<p>${"x".repeat(1_500_000)}</p>`;
  const cache = await cacheOf(() => sanitizeFake("A", 10, html));
  assert.equal(cache.size, 10);
  assert.ok(cache.totalCost > 15_000_000);
  sanitizeFake("B", 1);
  assert.ok(cache.totalCost <= 12_000_000 + 1_000, `${cache.totalCost} characters`);
  assert.ok(cache.size > 1 && cache.size < 11, "part of the first page was evicted");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("CR-687 C5: beyond the last render, the highlight cache keeps 400 blocks at most", async () => {
  clearHighlightCache();
  const cache = await cacheOf(() => highlightRender(numbered(420, "first")));
  assert.equal(cache.size, 420);
  // Inline code holds no code block: this render reads and writes nothing.
  const end = startHighlightRender();
  highlightCodeBlocks("<p><code>inline</code></p>");
  end();
  assert.equal(cache.size, 420);
  highlightRender(numbered(1, "second"));
  assert.equal(cache.size, 401);
  const spy = mock.method(getHighlighter(), "codeToTokensWithThemes");
  try {
    highlightRender(numbered(420, "first"));
    const runs = spy.mock.callCount();
    assert.ok(runs > 0 && runs < 420, `${runs} blocks of the first render were evicted`);
  } finally {
    spy.mock.restore();
  }
});

test("CR-687 C5: beyond the last render, the highlight cache keeps 4,000,000 characters at most", async () => {
  clearHighlightCache();
  // Lines over the coloured length: large for the cache, no work for the grammar.
  const blocks = ["a", "b", "c"].map((letter) => `${letter.repeat(1_200_000)}\n`);
  const cache = await cacheOf(() => highlightRender(blocks));
  assert.equal(cache.size, 3);
  highlightRender(["small = 1\n"]);
  assert.ok(cache.totalCost <= 4_000_000 + 1_000, `${cache.totalCost} characters`);
  assert.equal(cache.size, 2, "two of the three large blocks were evicted");
});

/** The chunk cache evicts after renders: a large document, then another, leaves 256 of the first. */
async function chunkCacheEvicts(): Promise<void> {
  const cache = await cacheOf(() => renderFake("after", 270));
  await renderFake("last", 1);
  assert.equal(cache.size, 257);
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C6: a chunk render that throws or falls back leaves the cache evicting", async () => {
  clearIncrementalRenderCache();
  await assert.rejects(renderFake("throws", 20, {
    before: (rendered) => {
      if (rendered === 10) throw new Error("boom");
    },
  }), /boom/u);
  await chunkCacheEvicts();
  clearIncrementalRenderCache();
  assert.equal(await renderFake("over budget", 20, { includes: 1 }), -1);
  await chunkCacheEvicts();
});

test("CR-687 C6: a sanitize pass that throws or falls back leaves the cache evicting", async () => {
  clearIncrementalSanitizeCache();
  const chunks = [{ key: "link", html: '<p><a href="page.md">page</a></p>', startLine: 1 }];
  assert.throws(() => rewriteSphinxHtmlChunks(chunks, "", {
    ...sanitizeContext(),
    resolveNavigation: () => {
      throw new Error("boom");
    },
  }), /boom/u);
  assert.equal(sanitizeFake("left open", 1, "<div><p>text</p>"), false);
  const cache = await cacheOf(() => sanitizeFake("after", 270));
  sanitizeFake("last", 1);
  assert.equal(cache.size, 257);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C6: overlapping renders evict when the last one ends, and keep what each used", async () => {
  clearIncrementalRenderCache();
  const cache = await cacheOf(() => renderFake("earlier", 270));
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const slow = renderFake("slow", 10, { before: (rendered) => (rendered === 5 ? held : undefined) });
  assert.equal(await renderFake("quick", 10), 10);
  assert.equal(cache.size, 270 + 5 + 10, "nothing is evicted while the slow render runs");
  release();
  assert.equal(await slow, 10);
  assert.equal(cache.size, 256 + 20);
  assert.equal(await renderFake("quick", 10), 0);
  assert.equal(await renderFake("slow", 10), 0);
});

/** A context whose includes wait for `held`, or throw. */
function includeContext(held: Promise<void> | Error): MystRenderContext {
  return {
    sourcePath: "/w/doc.md",
    resolveInclude: async () => {
      if (held instanceof Error) throw held;
      await held;
      return { path: "/w/part.md", source: "Included.\n" };
    },
  };
}

const INCLUDE = "```{include} part.md\n```\n\n";

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("CR-687 C6: a whole render counts for the highlight cache from its start, and ends when it throws", async () => {
  clearHighlightCache();
  const source = INCLUDE + wholeCodeDocument(420, "waiting");
  const cache = await cacheOf(() => renderMyst(source, includeContext(Promise.resolve())));
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const spy = mock.method(getHighlighter(), "codeToTokensWithThemes");
  try {
    // The second render of the document waits on its include while another one ends.
    const waiting = renderMyst(source, includeContext(held));
    await renderMyst(wholeCodeDocument(3, "other"));
    release();
    await waiting;
    assert.equal(spy.mock.callCount(), 3, "only the blocks of the other document ran a grammar");
  } finally {
    spy.mock.restore();
  }
  await assert.rejects(renderMyst(source, includeContext(new Error("boom"))), /boom/u);
  await renderMyst(wholeCodeDocument(1, "last"));
  assert.equal(cache.size, 401);
});

/** A document of more than 256 chunks, each with a code block. */
function codeChunks(): string {
  return documentOfChunks(270, "html").replace(/^(Paragraph (\d+) .*)$/gmu, "$1\n\n```python\nvalue_$2 = $2\n```");
}

async function page(source: string): Promise<{ html: string; openingTag: string; content: string }> {
  const rendered = await renderMyst(source);
  assert.ok(rendered.htmlChunks !== undefined && rendered.htmlChunks.length > 256);
  const sanitized = rewriteSphinxHtmlChunks(rendered.htmlChunks, blankRunsMarker(source), sanitizeContext());
  assert.ok(sanitized?.parts);
  return { html: rendered.html, openingTag: sanitized.parts.openingTag, content: sanitized.parts.content };
}

function clearCaches(): void {
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();
  clearHighlightCache();
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C7: after an edit and after its undo, warm caches give the page of empty caches", async () => {
  const base = codeChunks();
  const edited = base
    .replace("Paragraph 3 of", "A line added above.\n\nAnother block.\n\nParagraph 3 of")
    .replace("value_135 = 135", "value_135 = 136");
  clearCaches();
  await page(base);
  const warmEdited = await page(edited);
  const warmUndone = await page(base);
  clearCaches();
  assert.deepEqual(warmEdited, await page(edited));
  clearCaches();
  assert.deepEqual(warmUndone, await page(base));
});
