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

// A summary of a page by its parts (the form of a record of a render): the shell is the key.
function partedSummary(key: string, chunks: ReadonlyArray<{ key: string; html: string }>): Parameters<typeof planContentPatchDelta>[0] {
  return {
    parts: { before: `<body ${key}><main>`, table: "", body: chunks.map((chunk) => chunk.html), tail: "", after: "</main></body>", key },
    propertiesTableHtml: "",
    blankRunsHtml: "",
    sanitizedChunks: chunks.map((chunk, index) => ({
      key: chunk.key, topElementCount: 1, blockCount: 1, startLine: 1 + index * 10, blockOffset: index, html: chunk.html,
    })),
  };
}

const THREE = [
  { key: "a", html: "<p>a</p>" },
  { key: "b", html: "<p>b</p>" },
  { key: "c", html: "<p>c</p>" },
];
const THREE_EDITED = [THREE[0]!, { key: "b2", html: "<p>b2</p>" }, THREE[2]!];

// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S1
test("CR632: pages whose shells differ get no delta, and pages of the same shell get one", () => {
  assert.ok(planContentPatchDelta(partedSummary("shell-1", THREE), partedSummary("shell-1", THREE_EDITED)));
  assert.equal(planContentPatchDelta(partedSummary("shell-1", THREE), partedSummary("shell-2", THREE_EDITED)), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("CR632: a page without a description, with equal shells, gets a delta; with different shells it does not", () => {
  const withText = (shell: string, summary: Parameters<typeof planContentPatchDelta>[0]): Parameters<typeof planContentPatchDelta>[0] => ({
    sanitizedChunks: summary.sanitizedChunks,
    propertiesTableHtml: "",
    blankRunsHtml: "",
    html: `<html><body><main id="sphinx-myst-preview-content">${THREE.map((chunk) => chunk.html).join("\n")}</main>${shell}</body></html>`,
  });
  const previous = withText("<footer>x</footer>", partedSummary("k", THREE));
  assert.equal(previous.parts, undefined, "no parts and no description: the shells are parsed");
  assert.ok(planContentPatchDelta(previous, withText("<footer>x</footer>", partedSummary("k", THREE_EDITED))));
  assert.equal(planContentPatchDelta(previous, withText("<footer>y</footer>", partedSummary("k", THREE_EDITED))), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S2
test("CR632: a nonce or a script in a chunk the edit keeps refuses the delta, and the chunk's answer is read once", () => {
  for (const hostile of ['<p nonce="abc">a</p>', "<script>1</script>", "<p>\n<SCRIPT >1</SCRIPT></p>"]) {
    const kept = [{ key: "a", html: hostile }, ...THREE.slice(1)];
    const keptEdited = [kept[0]!, THREE_EDITED[1]!, THREE[2]!];
    assert.equal(planContentPatchDelta(partedSummary("s", kept), partedSummary("s", keptEdited)), undefined, hostile);
  }
  // The sanitizer's own answer of a chunk is used as it is.
  const flagged = partedSummary("s", THREE_EDITED);
  const marked = { ...flagged, sanitizedChunks: flagged.sanitizedChunks!.map((chunk, index) => index === 0 ? { ...chunk, carriesNonceOrScript: true } : chunk) };
  assert.equal(planContentPatchDelta(partedSummary("s", THREE), marked), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S2
test("CR632: a content longer than a page text may be gets no delta; one of exactly that length gets one", () => {
  const limit = 20 * 1024 * 1024;
  const fill = (length: number): string => `<p>${"x".repeat(length - 7)}</p>`;
  // Three chunks and their two joining newlines make the content.
  const sized = (total: number): Parameters<typeof planContentPatchDelta>[0] =>
    partedSummary("s", [THREE[0]!, { key: `big-${total}`, html: fill(total - 2 - THREE[0]!.html.length - THREE[2]!.html.length) }, THREE[2]!]);
  assert.ok(planContentPatchDelta(partedSummary("s", THREE), sized(limit)), "exactly the limit");
  assert.equal(planContentPatchDelta(partedSummary("s", THREE), sized(limit + 1)), undefined, "one more");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S16
test("CR632: a chunk a comment changed in the page, whose key is not a render's, is kept when its text is the one of the render", () => {
  const commented = (chunks: typeof THREE): ReturnType<typeof partedSummary> => partedSummary("s", chunks);
  // The page holds the chunk with its comment under a key of its own; a render of the same text has another key.
  const record = commented([{ key: "page-a", html: "<p>a</p>" }, { key: "b", html: "<p>b</p>" }, { key: "c", html: "<p>c</p>" }]);
  const render = commented([{ key: "a", html: "<p>a</p>" }, { key: "b2", html: "<p>b2</p>" }, { key: "c", html: "<p>c</p>" }]);
  const delta = planContentPatchDelta(record, render);
  assert.ok(delta, "a delta");
  assert.equal(delta.replaceHtml, "<p>b2</p>", "the chunk of the comment is not posted again");
  const last = planContentPatchDelta(
    commented([{ key: "a", html: "<p>a</p>" }, { key: "b", html: "<p>b</p>" }, { key: "page-c", html: "<p>c</p>" }]),
    commented([{ key: "a2", html: "<p>a2</p>" }, { key: "b", html: "<p>b</p>" }, { key: "c", html: "<p>c</p>" }]),
  );
  assert.equal(last?.replaceHtml, "<p>a2</p>", "the same at the end of the page");
  // A chunk of another key and another text is a changed chunk.
  const changed = planContentPatchDelta(record, commented([{ key: "a", html: "<p>a!</p>" }, { key: "b2", html: "<p>b2</p>" }, { key: "c", html: "<p>c</p>" }]));
  assert.equal(changed?.replaceHtml, "<p>a!</p>\n<p>b2</p>");
});
