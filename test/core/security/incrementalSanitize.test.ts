import * as assert from "node:assert/strict";
import { test } from "node:test";

import { planContentPatchDelta } from "../../../src/core/preview/contentPatchDelta";
import { clearIncrementalRenderCache, type RenderedHtmlChunk } from "../../../src/core/render/incrementalRender";
import { typesetMathInTree } from "../../../src/core/render/mathRenderer";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { blankRunsMarker } from "../../../src/core/render/renderPipeline";
import { rewriteSphinxHtml, type HtmlRewriteContext } from "../../../src/core/security/html-sanitizer";
import {
  clearIncrementalSanitizeCache,
  rewriteSphinxHtmlChunks,
  shiftSanitizedChunkHtml,
} from "../../../src/core/security/incrementalSanitize";
import { createPreviewResourcePolicy, type PolicyFiles } from "../../../src/core/security/resource-policy";

const EMPTY_FILES: PolicyFiles = {
  realpath: async (target) => target,
  stat: async () => ({ kind: "other", size: 0 }),
  readFile: async () => new Uint8Array(),
  caseInsensitivePaths: false,
};

function createContext(): HtmlRewriteContext {
  const policy = createPreviewResourcePolicy(EMPTY_FILES, "/workspace", "/workspace", false);
  return {
    outputRoot: "/workspace",
    policy,
    nonce: "test-nonce",
    sourceMapping: { sourceFile: "/workspace/doc.md", documentId: "doc-1" },
    resolveResource: () => undefined,
    resolveNavigation: (request) => (request.startsWith("#") ? { kind: "anchor", value: request } : { kind: "deferred", value: request }),
  };
}

function largeMarkdown(count: number): string {
  const out: string[] = [];
  for (let i = 1; i <= count; i += 1) {
    out.push(`## Heading ${i}\n\nBody paragraph ${i} with enough words so chunked rendering activates cleanly across multiple sections.\n`);
  }
  return out.join("\n");
}

test("shiftSanitizedChunkHtml shifts line attributes, block IDs, and tab/radio IDs accurately", () => {
  const html = '<p data-line="5" data-sphinx-source-line="5" data-sphinx-source-end-line="6" data-sphinx-preview-block="source-block-10">x</p>';
  const shifted = shiftSanitizedChunkHtml(html, 3, 4);
  assert.equal(
    shifted,
    '<p data-line="8" data-sphinx-source-line="8" data-sphinx-source-end-line="9" data-sphinx-preview-block="source-block-14">x</p>',
  );
  assert.equal(shiftSanitizedChunkHtml(shifted, -3, -4), html);
});

test("rewriteSphinxHtmlChunks matches rewriteSphinxHtml byte-for-byte after middle line insertions", async () => {
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();
  const doc1 = largeMarkdown(180);
  const r1 = await renderMyst(doc1);
  assert.ok(r1.htmlChunks && r1.htmlChunks.length >= 3);
  const blank1 = blankRunsMarker(doc1);
  const c1 = rewriteSphinxHtmlChunks(r1.htmlChunks, blank1, createContext());
  assert.ok(c1?.parts);

  // Edit middle: insert 2 new paragraphs (+4 lines, +2 blocks).
  const lines = doc1.split("\n");
  const mid = Math.floor(lines.length / 2);
  lines.splice(mid, 0, "", "New inserted block A.", "", "New inserted block B.");
  const doc2 = lines.join("\n");
  const r2 = await renderMyst(doc2);
  assert.ok(r2.htmlChunks && r2.htmlChunks.length >= 3);
  const blank2 = blankRunsMarker(doc2);

  const chunked = rewriteSphinxHtmlChunks(r2.htmlChunks, blank2, createContext());
  const full = rewriteSphinxHtml(r2.html + blank2, createContext());
  assert.ok(chunked?.parts && full.parts);
  assert.equal(chunked.parts.content, full.parts.content);
  assert.equal(chunked.parts.openingTag, full.parts.openingTag);
});

test("rewriteSphinxHtmlChunks preserves math typesetting and remaps style classes across chunks", () => {
  clearIncrementalSanitizeCache();
  const chunks: RenderedHtmlChunk[] = [
    { key: "k1", startLine: 1, html: '<p data-line="1"><span class="math math-inline">\\frac{1}{2}</span></p>' },
    { key: "k2", startLine: 10, html: '<p data-line="10"><span class="math math-inline">\\sqrt{x^2 + 1}</span></p>' },
  ];
  const result = rewriteSphinxHtmlChunks(
    chunks,
    "",
    createContext(),
    (fragment) => typesetMathInTree(fragment)?.styles,
  );
  assert.ok(result?.parts);
  assert.ok(result.mathStyles !== undefined);
  assert.match(result.parts.content, /data-studio-math-rendered/u);
});

test("rewriteSphinxHtmlChunks returns undefined for document-level tags or table inline styles", () => {
  clearIncrementalSanitizeCache();
  const withStyle: RenderedHtmlChunk[] = [
    { key: "s1", startLine: 1, html: "<style>body{color:red}</style><p>hi</p>" },
  ];
  assert.equal(rewriteSphinxHtmlChunks(withStyle, "", createContext()), undefined);

  const withTableStyle: RenderedHtmlChunk[] = [
    { key: "t1", startLine: 1, html: '<table><tr><td data-myst-table-style="width: 50%">a</td></tr></table>' },
  ];
  assert.equal(rewriteSphinxHtmlChunks(withTableStyle, "", createContext()), undefined);
});

test("planContentPatchDelta computes compact middle-chunk delta and respects safety guards", () => {
  const prev = {
    propertiesTableHtml: "",
    blankRunsHtml: '<div hidden data-okf-blank-runs="1-1"></div>',
    hasAlignedFloat: false,
    sanitizedChunks: [
      { key: "c0", topElementCount: 4, blockCount: 4, startLine: 1, blockOffset: 0, html: "<p>0</p>" },
      { key: "c1-old", topElementCount: 3, blockCount: 3, startLine: 20, blockOffset: 4, html: "<p>old</p>" },
      { key: "c2", topElementCount: 5, blockCount: 5, startLine: 40, blockOffset: 7, html: "<p>2</p>" },
    ],
  };
  const next = {
    propertiesTableHtml: "",
    blankRunsHtml: '<div hidden data-okf-blank-runs="1-1 22-22"></div>',
    hasAlignedFloat: true,
    sanitizedChunks: [
      { key: "c0", topElementCount: 4, blockCount: 4, startLine: 1, blockOffset: 0, html: "<p>0</p>" },
      { key: "c1-new", topElementCount: 4, blockCount: 5, startLine: 20, blockOffset: 4, html: "<p>new</p>" },
      { key: "c2", topElementCount: 5, blockCount: 5, startLine: 43, blockOffset: 9, html: "<p>2</p>" },
    ],
  };
  const delta = planContentPatchDelta(prev, next);
  assert.deepEqual(delta, {
    previousElements: 12,
    prefixElements: 4,
    suffixElements: 5,
    replaceHtml: "<p>new</p>",
    suffixLineDelta: 3,
    suffixBlockDelta: 2,
    blankRuns: "1-1 22-22",
    hasAlignedFloat: true,
  });

  // Outdated webview record or changed properties table falls back to full contentHtml.
  assert.equal(planContentPatchDelta({ ...prev, outdated: { asked: false } }, next), undefined);
  assert.equal(planContentPatchDelta({ ...prev, propertiesTableHtml: "<section></section>" }, next), undefined);
  // Script tag in replacement chunk is rejected.
  assert.equal(
    planContentPatchDelta(prev, {
      ...next,
      sanitizedChunks: [
        next.sanitizedChunks[0]!,
        { ...next.sanitizedChunks[1]!, html: "<script>alert(1)</script>" },
        next.sanitizedChunks[2]!,
      ],
    }),
    undefined,
  );
});
