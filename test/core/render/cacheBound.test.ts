/**
 * CR-687: a document larger than a render cache keeps all its entries, so an edit renders, sanitizes
 * and highlights the changed part only. Nothing here reads the clock: the tests count the chunks
 * rendered and sanitized and the grammar runs.
 */
import * as assert from "node:assert/strict";
import { mock, test } from "node:test";

import { clearHighlightCache, getHighlighter } from "../../../src/core/render/highlight";
import { clearIncrementalRenderCache } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { clearIncrementalSanitizeCache } from "../../../src/core/security/incrementalSanitize";
import { documentOfChunks, renderChunks, sanitizeCounted, wholeCodeDocument } from "./cacheBoundSupport";

/** More chunks than the chunk cache and the sanitize cache bound (256). */
const CHUNKS = 270;

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C1: the second render of a document of more than 256 chunks renders no chunk", async () => {
  clearIncrementalRenderCache();
  const source = documentOfChunks(CHUNKS);
  const first = await renderChunks(source);
  assert.equal(first.chunks, CHUNKS);
  assert.equal(first.rendered, CHUNKS);
  const second = await renderChunks(source);
  assert.equal(second.rendered, 0);
  assert.equal(second.result.html, first.result.html);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C2: the second sanitize pass of more than 256 chunks sanitizes no chunk", async () => {
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();
  const { result } = await renderChunks(documentOfChunks(CHUNKS));
  const first = sanitizeCounted(result.htmlChunks);
  assert.equal(first.sanitized, CHUNKS);
  const second = sanitizeCounted(result.htmlChunks);
  assert.equal(second.sanitized, 0);
  assert.equal(second.content, first.content);
});

/** The grammar runs of the first and of the second render of `source`. */
async function grammarRuns(source: string): Promise<[number, number]> {
  clearHighlightCache();
  const spy = mock.method(getHighlighter(), "codeToTokensWithThemes");
  try {
    const first = await renderMyst(source);
    assert.equal((first as { htmlChunks?: unknown }).htmlChunks, undefined, "a footnote keeps the whole render");
    const calls = spy.mock.callCount();
    assert.equal((await renderMyst(source)).html, first.html);
    return [calls, spy.mock.callCount() - calls];
  } finally {
    spy.mock.restore();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("CR-687 C3: the second render of more than 400 code blocks runs no grammar", async () => {
  assert.deepEqual(await grammarRuns(wholeCodeDocument(420)), [420, 0]);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("CR-687 C3: a fence over the cost bound of the cache is tokenized once", async () => {
  // Lines over the coloured length are plain text: large for the cache, cheap for the grammar.
  const lines = Array.from({ length: 800 }, (_, index) => `x${index} = "${"a".repeat(3_000)}"`);
  const source = ["```python", ...lines, "```", "", "A note.[^one]", "", "[^one]: The note."].join("\n");
  assert.ok(source.length * 2 > 4_000_000, "the key and the lines pass the bound");
  assert.deepEqual(await grammarRuns(source), [1, 0]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S19
test("CR-687 C4: a one-word edit in a document of more than 256 chunks renders and sanitizes one chunk", async () => {
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();
  let source = documentOfChunks(CHUNKS);
  sanitizeCounted((await renderChunks(source)).result.htmlChunks);
  for (const index of [0, CHUNKS >> 1, CHUNKS - 1]) {
    const edited = source.replace(`Paragraph ${index} of`, `Rewritten ${index} of`);
    assert.notEqual(edited, source);
    source = edited;
    const render = await renderChunks(source);
    assert.equal(render.rendered, 1, `chunks rendered after the edit of chunk ${index}`);
    assert.equal(sanitizeCounted(render.result.htmlChunks).sanitized, 1, `chunks sanitized after the edit of chunk ${index}`);
  }
});
