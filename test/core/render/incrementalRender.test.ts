import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  clearIncrementalRenderCache,
  contentDigest,
  INCREMENTAL_MIN_CHARS,
  shiftRenderedHtmlLines,
  splitIntoRenderChunks,
} from "../../../src/core/render/incrementalRender";
import { renderMyst } from "../../../src/core/render/mystRenderer";

function makeLargeDocument(sectionCount: number, extraBody = ""): string {
  const sections: string[] = [];
  for (let i = 1; i <= sectionCount; i += 1) {
    sections.push(
      `## Section ${i}\n\n`
      + `Paragraph ${i} with **bold**, *italic*, and \`inline code\` plus enough prose to exceed the incremental chunk threshold cleanly.\n\n`
      + "```ts\n"
      + `const value${i} = ${i};\n`
      + "```\n\n"
      + `- First bullet of section ${i}\n`
      + `- Second bullet of section ${i}\n`,
    );
  }
  return sections.join("\n") + extraBody;
}

test("splitIntoRenderChunks returns undefined for small documents and splits large ones cleanly", () => {
  assert.equal(splitIntoRenderChunks("# Small\n\nJust a short paragraph.\n", 1), undefined);
  const large = makeLargeDocument(80);
  assert.ok(large.length > INCREMENTAL_MIN_CHARS);
  const chunks = splitIntoRenderChunks(large, 1);
  assert.ok(chunks !== undefined && chunks.length >= 2);
  // Rejoining all chunks reproduces the exact document text and line numbers stay contiguous.
  let expectedLine = 1;
  for (const chunk of chunks) {
    assert.equal(chunk.startLine, expectedLine);
    expectedLine += chunk.lineCount;
  }
  assert.equal(chunks.map((c) => c.text).join("\n"), large);
});

test("splitIntoRenderChunks falls back when document-wide constructs or unclosed fences exist", () => {
  const base = makeLargeDocument(80);
  assert.equal(splitIntoRenderChunks(base + "\nSee footnote[^1].\n\n[^1]: note\n", 1), undefined);
  // A reference to a label that no chunk holds, a link definition that is not one whole line, and a
  // label defined twice keep the full render; the other references are read per chunk (see `referenceChunks`).
  assert.equal(splitIntoRenderChunks(base + "\n{ref}`my-target`\n", 1), undefined);
  assert.equal(splitIntoRenderChunks(base + "\n[ref-link]: https://example.com \"a title\n", 1), undefined);
  assert.equal(splitIntoRenderChunks(`${base}\n(my-target)=\n## Target\n\n(my-target)=\n## Target again\n`, 1), undefined);
  assert.equal(splitIntoRenderChunks(base + "\n[TOC]\n", 1), undefined);
  assert.equal(splitIntoRenderChunks(base + "\n```js\nunclosed fence\n", 1), undefined);
  assert.equal(splitIntoRenderChunks(base + "\n<!-- okf:comment-start id=\"c1\" -->\nunclosed\n", 1), undefined);
});

test("shiftRenderedHtmlLines shifts source-line attributes and line-based tab/radio IDs", () => {
  const input = [
    '<p data-line="10" data-end-line="12" data-okf-line="10" data-myst-checkbox-line="11">hi</p>',
    '<button id="myst-tab-20-0" aria-controls="myst-tabpanel-20-0"></button>',
    '<div id="myst-tabpanel-20-0" aria-labelledby="myst-tab-20-0"></div>',
    '<span id="myst-radio-30" aria-labelledby="myst-radio-30-label" data-myst-radio-group="myst-radio-group-30" data-myst-radio-line="30"></span>',
  ].join("\n");
  const shifted = shiftRenderedHtmlLines(input, 5);
  assert.match(shifted, /data-line="15"/u);
  assert.match(shifted, /data-end-line="17"/u);
  assert.match(shifted, /data-okf-line="15"/u);
  assert.match(shifted, /data-myst-checkbox-line="16"/u);
  assert.match(shifted, /id="myst-tab-25-0"/u);
  assert.match(shifted, /aria-controls="myst-tabpanel-25-0"/u);
  assert.match(shifted, /id="myst-radio-35"/u);
  assert.match(shifted, /aria-labelledby="myst-radio-35-label"/u);
  assert.match(shifted, /data-myst-radio-group="myst-radio-group-35"/u);
  assert.match(shifted, /data-myst-radio-line="35"/u);
  // Shifting back by -5 restores the exact original HTML.
  assert.equal(shiftRenderedHtmlLines(shifted, -5), input);
  // Zero delta is an exact no-op.
  assert.equal(shiftRenderedHtmlLines(input, 0), input);
});

test("renderMyst incremental chunked output matches fresh render after inserting lines in the middle", async () => {
  clearIncrementalRenderCache();
  const doc1 = "---\ntitle: Demo\n---\n\n" + makeLargeDocument(80);
  const first = await renderMyst(doc1);
  assert.ok(first.htmlChunks && first.htmlChunks.length >= 2);

  // Insert 3 new lines in the middle, shifting every chunk below by +3 lines.
  const lines = doc1.split("\n");
  const mid = Math.floor(lines.length / 2);
  lines.splice(mid, 0, "", "Inserted middle paragraph.", "");
  const doc2 = lines.join("\n");

  const incremental = await renderMyst(doc2);
  assert.ok(incremental.htmlChunks && incremental.htmlChunks.length >= 2);

  // Clear cache and render doc2 cold; output must match byte-for-byte.
  clearIncrementalRenderCache();
  const cold = await renderMyst(doc2);
  assert.equal(incremental.html, cold.html);
  assert.deepEqual(incremental.diagnostics, cold.diagnostics);
});

test("renderMyst invalidates cached chunk when an included file changes", async () => {
  clearIncrementalRenderCache();
  let includedText = "Initial included text.";
  const context = {
    sourcePath: "/workspace/doc.md",
    resolveInclude: async (request: string) => (
      request === "part.md" ? { path: "/workspace/part.md", source: includedText } : undefined
    ),
  };
  const doc = makeLargeDocument(80, "\n```{include} part.md\n```\n");
  const first = await renderMyst(doc, context);
  assert.match(first.html, /Initial included text\./u);

  includedText = "Updated included text.";
  const second = await renderMyst(doc, context);
  assert.match(second.html, /Updated included text\./u);
  assert.doesNotMatch(second.html, /Initial included text\./u);
});

test("contentDigest produces stable distinct digests", () => {
  assert.equal(contentDigest("hello"), contentDigest("hello"));
  assert.notEqual(contentDigest("hello"), contentDigest("hello!"));
});
