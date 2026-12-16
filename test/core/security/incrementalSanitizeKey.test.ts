/**
 * What the incremental sanitizer's cache must not get wrong: its key (what the context may change
 * between two runs), text that looks like a position, nesting depth and HTML that is not balanced inside
 * a chunk. Each test names what it compares: the per-chunk path, warm, against the full path.
 */

import * as assert from "node:assert/strict";
import { before, test } from "node:test";

import {
  CHUNK_POSITIONS,
  chunkSlot,
  documentOf,
  injectIntoChunk,
  moveChunks,
  sections,
} from "../render/incrementalCorpus";
import { clearIncrementalRenderCache, type RenderedHtmlChunk } from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { clearIncrementalSanitizeCache } from "../../../src/core/security/incrementalSanitize";
import { MAX_SANITIZER_DEPTH } from "../../../src/core/security/svgSanitizer";
import { assertSamePage, createPolicy, image, type RunOptions, sanitizeBothWays } from "./incrementalSanitizeSupport";

let baseChunks: readonly RenderedHtmlChunk[] = [];

before(async () => {
  clearIncrementalRenderCache();
  const rendered = await renderMyst(documentOf(sections(120)));
  assert.ok(rendered.htmlChunks && rendered.htmlChunks.length >= 8, "the base document is split into chunks");
  baseChunks = rendered.htmlChunks;
});

function placed(position: (typeof CHUNK_POSITIONS)[number], html: string, chunks = baseChunks): RenderedHtmlChunk[] {
  return injectIntoChunk(chunks, chunkSlot(position, chunks.length), html);
}

const LINK = '<p data-line="@LINE@"><a href="other.md">a note</a> <a href="#top">top</a> <a href="https://example.com/">web</a></p>';
const PICTURE = '<p data-line="@LINE@"><img src="pic.png" alt="a"> <img src="other.png" alt="b"></p>';

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("a link is resolved again when the navigation policy changes between two renders", () => {
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    const chunks = placed(position, LINK);
    assertSamePage(sanitizeBothWays(chunks, "", {}), `${position}: default navigation`);
    const blocking: RunOptions = {
      navigation: (request) => request.endsWith(".md")
        ? { kind: "blocked", reason: "no notes in this preview" }
        : { kind: "anchor", value: request },
    };
    assertSamePage(sanitizeBothWays(chunks, "", blocking), `${position}: notes blocked, same chunks`);
    const reading: RunOptions = { navigation: (request) => ({ kind: "external", value: `https://notes.example/${request}` }) };
    assertSamePage(sanitizeBothWays(chunks, "", reading), `${position}: every link external, same chunks`);
    assertSamePage(sanitizeBothWays(chunks, "", {}), `${position}: default navigation again`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("a resource is resolved again when the policy allows, refuses or no longer knows it between two renders", () => {
  const states: ReadonlyArray<[string, RunOptions]> = [
    ["allowed", { images: new Map([image("pic.png"), image("other.png")]) }],
    ["one refused", { images: new Map([image("pic.png")]) }],
    ["none allowed", { images: new Map() }],
    ["allowed again", { images: new Map([image("pic.png"), image("other.png")]) }],
    ["another address", { images: new Map([["pic.png", { path: "/workspace/moved/pic.png", uri: "webview://moved/pic.png" }], image("other.png")]) }],
    ["allowed once more", { images: new Map([image("pic.png"), image("other.png")]) }],
  ];
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    const chunks = placed(position, PICTURE);
    for (const [name, options] of states) {
      assertSamePage(sanitizeBothWays(chunks, "", options), `${position}: ${name}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("a nonce, a policy object or a restricted-reads policy changes nothing in the page and in the cache hits", () => {
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    const chunks = placed(position, PICTURE);
    const images = new Map([image("pic.png"), image("other.png")]);
    for (const [name, options] of [
      ["first nonce", { images, nonce: "nonce-one" }],
      ["second nonce", { images, nonce: "nonce-two" }],
      ["restricted policy", { images, policy: createPolicy(true) }],
      ["open policy", { images, policy: createPolicy(false) }],
    ] as const) {
      assertSamePage(sanitizeBothWays(chunks, "", options), `${position}: ${name}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S2
test("another document, another source file or another root never reuses a chunk of a document", () => {
  for (const position of CHUNK_POSITIONS) {
    clearIncrementalSanitizeCache();
    const chunks = placed(position, PICTURE);
    const images = new Map([image("pic.png"), image("other.png")]);
    for (const [name, options] of [
      ["first document", { images }],
      ["second document", { images, source: { sourceFile: "/workspace/doc.md", documentId: "doc-2" } }],
      ["second file", { images, source: { sourceFile: "/workspace/other/doc.md", documentId: "doc-2" } }],
      ["second root", { images, outputRoot: "/elsewhere", source: { sourceFile: "/workspace/other/doc.md", documentId: "doc-2" } }],
      ["first document again", { images }],
    ] as const) {
      assertSamePage(sanitizeBothWays(chunks, "", options), `${position}: ${name}`);
    }
  }
});

const POSITION_TEXT = [
  'data-line="5" data-end-line="7" data-sphinx-source-line="9" data-sphinx-source-end-line="11"',
  'myst-tab-20-0 myst-tabpanel-20-0 myst-radio-5 myst-radio-group-5 myst-radio-5-label',
  'studio-math-style-2 data-sphinx-preview-block="source-block-3" data-okf-line="4"',
].join(" ");

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S1
test("text that looks like a line, a tab, a radio, a math style or a block number is not rewritten when a chunk moves", () => {
  const snippets = [
    `<p data-line="@LINE@">${POSITION_TEXT}</p>`,
    `<pre><code data-line="@LINE@">${POSITION_TEXT}</code></pre>`,
    `<p data-line="@LINE@"><span class="math-inline">x^2</span> ${POSITION_TEXT}</p>`,
    `<div data-line="@LINE@" title="${POSITION_TEXT.replaceAll('"', "&quot;")}">${POSITION_TEXT.replaceAll('"', "&quot;")}</div>`,
  ];
  for (const snippet of snippets) {
    for (const position of CHUNK_POSITIONS) {
      clearIncrementalSanitizeCache();
      assertSamePage(sanitizeBothWays(placed(position, snippet), "", {}), `${snippet.slice(0, 30)} (${position}): first run`);
      // An edit above: the lines of the chunk move, a block is added before it.
      const moved = moveChunks(baseChunks, 14);
      const padded = injectIntoChunk(moved, 0, '<p data-line="@LINE@">padding</p>');
      assertSamePage(
        sanitizeBothWays(placed(position, snippet, padded), "", {}),
        `${snippet.slice(0, 30)} (${position}): the chunk moved and a block was added above it`,
      );
    }
  }
});

function nested(levels: number): string {
  return `${"<div>".repeat(levels)}deep${"</div>".repeat(levels)}`;
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S3
test("nesting is cut at the same depth on both paths", () => {
  for (const levels of [10, MAX_SANITIZER_DEPTH - 4, MAX_SANITIZER_DEPTH - 3, MAX_SANITIZER_DEPTH - 2, MAX_SANITIZER_DEPTH - 1, MAX_SANITIZER_DEPTH, MAX_SANITIZER_DEPTH + 1, MAX_SANITIZER_DEPTH + 40]) {
    for (const position of CHUNK_POSITIONS) {
      clearIncrementalSanitizeCache();
      const html = `<div data-line="@LINE@">${nested(levels)}</div>`;
      for (const phase of ["cold", "warm"]) {
        const outcome = sanitizeBothWays(placed(position, html), "", {});
        // Near the limit the whole page counts depth from the document, the chunk from itself: the page decides.
        if (levels > MAX_SANITIZER_DEPTH - 12) {
          assert.equal(outcome.chunked, undefined, `${levels} levels (${position}), ${phase}: the page is sanitized whole`);
        } else {
          assertSamePage(outcome, `${levels} levels (${position}), ${phase}`);
        }
      }
    }
  }
});

/** HTML a chunk may end with or start with that the parser reads differently inside a whole page. */
const UNBALANCED: ReadonlyArray<{ readonly name: string; readonly first: string; readonly second: string }> = [
  { name: "a div opened, closed in the next chunk", first: '<div class="open">', second: '<p data-line="@LINE@">inside</p></div>' },
  { name: "stray closing tags", first: '<p data-line="@LINE@">a</p></div></p></span>', second: '</section></div><p data-line="@LINE@">b</p>' },
  { name: "a table row outside a table", first: '<tr><td>cell</td></tr>', second: '<p data-line="@LINE@">after</p>' },
  { name: "a table cell outside a row", first: '<td>cell</td><th>head</th>', second: '<p data-line="@LINE@">after</p>' },
  { name: "a table opened, closed in the next chunk", first: '<table><tbody><tr><td>cell</td></tr>', second: '</tbody></table><p data-line="@LINE@">after</p>' },
  { name: "a paragraph opened and never closed", first: '<p data-line="@LINE@">open paragraph', second: '<div data-line="@LINE@">block</div>' },
  { name: "a comment opened, closed in the next chunk", first: '<p data-line="@LINE@">a</p><!-- opened', second: '<p data-line="@LINE@">b</p> --><p data-line="@LINE@">c</p>' },
  { name: "a link opened, closed in the next chunk", first: '<p data-line="@LINE@"><a href="#top">open link', second: '<a href="#bottom">other</a></a></p>' },
  { name: "a formatting element left open", first: '<p data-line="@LINE@"><b>bold <i>italic', second: '<p data-line="@LINE@">after</p></i></b>' },
  { name: "a list opened, closed in the next chunk", first: '<ul><li>one', second: '<li>two</li></ul>' },
  { name: "an svg opened, closed in the next chunk", first: '<svg viewBox="0 0 1 1"><g>', second: '</g></svg><p data-line="@LINE@">after</p>' },
  { name: "a select and an option", first: '<select><option>one', second: '<option>two</option></select>' },
  { name: "a form opened in the first chunk", first: '<form>', second: '<p data-line="@LINE@">in a form</p></form>' },
  { name: "a textarea and a title", first: '<textarea>open text', second: '</textarea><p data-line="@LINE@">after</p>' },
  { name: "a raw text element left open", first: '<xmp>open', second: '</xmp><p data-line="@LINE@">after</p>' },
  { name: "plaintext", first: '<plaintext>everything after', second: '<p data-line="@LINE@">after</p>' },
  { name: "a noscript", first: '<noscript><p>open', second: '</p></noscript><p data-line="@LINE@">after</p>' },
  { name: "a template", first: '<template><p>open', second: '</p></template><p data-line="@LINE@">after</p>' },
  { name: "a character reference cut in two", first: '<p data-line="@LINE@">fish &am', second: 'p; chips</p>' },
  { name: "an attribute cut in two", first: '<p data-line="@LINE@" title="cut', second: 'in two">after</p>' },
];

/** Shapes a chunk can hold on its own, because the parser drops the stray piece or the chunk closes it. */
const BALANCED_SHAPES = new Set(["stray closing tags", "a table row outside a table", "a table cell outside a row"]);

// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S3
for (const shape of UNBALANCED) {
  test(`HTML that is not balanced across two chunks is sanitized as the whole page is: ${shape.name}`, () => {
    for (const position of CHUNK_POSITIONS) {
      clearIncrementalSanitizeCache();
      const at = Math.min(chunkSlot(position, baseChunks.length), baseChunks.length - 2);
      const chunks = injectIntoChunk(injectIntoChunk(baseChunks, at, shape.first), at + 1, shape.second);
      const outcome = sanitizeBothWays(chunks, "", {});
      // A chunk that leaves something open is not sanitized alone; the others parse the same either way.
      const stillBalanced = BALANCED_SHAPES.has(shape.name);
      for (const phase of ["cold", "warm"]) {
        const outcome = sanitizeBothWays(chunks, "", {});
        if (stillBalanced) {
          assertSamePage(outcome, `${shape.name} (${position}), ${phase}`);
        } else {
          assert.equal(outcome.chunked, undefined, `${shape.name} (${position}), ${phase}: the page is sanitized whole`);
        }
      }
    }
  });
}
