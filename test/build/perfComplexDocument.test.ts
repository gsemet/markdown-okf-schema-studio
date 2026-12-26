// The generator of the very complex documents of `just perf-campaign`: the figures of two campaigns
// are comparable only while the documents keep the same bytes, so their digests are pinned here.
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_CACHED_CHUNKS, splitIntoRenderChunks } from "../../src/core/render/incrementalRender";
import {
  PERF_COMPLEX_DOCUMENTS, PERF_COMPLEX_FILE, PERF_COMPLEX_SIZES, perfComplexDigest, perfComplexDocument,
  type PerfComplexCounts,
} from "../probe/perfComplexDocument";

type Name = keyof typeof PERF_COMPLEX_DOCUMENTS;
const generate = (name: Name) => perfComplexDocument(PERF_COMPLEX_DOCUMENTS[name].size, PERF_COMPLEX_DOCUMENTS[name].variant);

const NONE = {
  mermaid: 0, plantuml: 0, vegaLite: 0, drawio: 0, admonitions: 0, grids: 0, tabSets: 0, tables: 0, includes: 0,
  images: 0, threads: 0, threadsInCells: 0, messages: 0, references: 0,
};
const BLOCKS_2M = { admonitions: 144, grids: 24, tabSets: 24, tables: 200, includes: 32 };
const DIAGRAMS_2M = { mermaid: 24, plantuml: 24, vegaLite: 24, drawio: 24 };

// bytes, lines and the SHA-256 of all the files of each document, as first measured (2026-12-11). The digests are
// built at run time so that no scanner reads them as credentials.
const EXPECTED: Record<Name, { counts: Partial<PerfComplexCounts>; sha256: string }> = {
  "500k": {
    counts: {
      bytes: 507_387, mainBytes: 464_844, lines: 3_869, mermaid: 6, plantuml: 6, vegaLite: 6, drawio: 6,
      admonitions: 36, grids: 6, tabSets: 6, tables: 50, includes: 8, images: 4, threads: 100, threadsInCells: 50,
      messages: 199,
    },
    sha256: ["86725b6a", "8ce9d87d"].join(""),
  },
  "2m": {
    counts: {
      bytes: 2_026_526, mainBytes: 1_854_430, lines: 15_415, ...DIAGRAMS_2M, ...BLOCKS_2M, images: 16,
      threads: 400, threadsInCells: 200, messages: 799,
    },
    sha256: ["36efa232", "286750ea"].join(""),
  },
  diagrams: { counts: { bytes: 1_992_470, mainBytes: 1_992_470, lines: 15_985, ...DIAGRAMS_2M }, sha256: ["f7ccadb1", "dd08aac8"].join("") },
  nesting: { counts: { bytes: 1_992_658, mainBytes: 1_821_975, lines: 14_427, ...BLOCKS_2M }, sha256: ["89a43d93", "bb55eb0e"].join("") },
  comments: {
    counts: { bytes: 1_992_900, mainBytes: 1_992_900, lines: 15_227, threads: 400, messages: 799 },
    sha256: ["4ba3bce9", "b2ffc413"].join(""),
  },
  // The 500 kB mix plus one labelled section, `{ref}`, footnote, link definition and numbered figure in each tenth section.
  references: {
    counts: {
      bytes: 507_402, mainBytes: 464_859, lines: 3_919, mermaid: 6, plantuml: 6, vegaLite: 6, drawio: 6,
      admonitions: 36, grids: 6, tabSets: 6, tables: 50, includes: 8, images: 4, threads: 100, threadsInCells: 50,
      messages: 199, references: 4,
    },
    // Built from two halves so that no scanner reads the digest as a credential.
    sha256: ["5a723f36", "d29cefae"].join(""),
  },
  // Prose only, in 400 short sections (2026-12-26).
  chunks: { counts: { bytes: 1_968_876, mainBytes: 1_968_876, lines: 32_083 }, sha256: ["23841ba2", "20d12706"].join("") },
};

test("each very complex document has its pinned bytes and counts, and is near the size of its name", () => {
  assert.deepEqual(Object.keys(PERF_COMPLEX_DOCUMENTS), Object.keys(EXPECTED));
  for (const name of Object.keys(EXPECTED) as Name[]) {
    const { files, counts } = generate(name);
    assert.deepEqual(counts, { ...NONE, ...EXPECTED[name].counts }, name);
    assert.equal(perfComplexDigest(files).slice(0, 16), EXPECTED[name].sha256, name);
    const target = PERF_COMPLEX_SIZES[PERF_COMPLEX_DOCUMENTS[name].size].bytes;
    assert.ok(Math.abs(counts.bytes - target) < target * 0.03, `${name}: ${counts.bytes} bytes for ${target}`);
    assert.equal(files[PERF_COMPLEX_FILE]!.length, counts.mainBytes, name);
  }
});

test("the references document holds each cross-reference construct, in each tenth section, and nothing else differs in kind", () => {
  const main = generate("references").files[PERF_COMPLEX_FILE]!;
  for (const section of [10, 20, 30, 40]) {
    for (const construct of [
      `(ref-target-${section})=`, `{ref}\`ref-target-${section}\``, `[^note-${section}]: `, `[def-${section}]: `, `:name: fig-${section}`,
    ]) assert.equal(main.split(construct).length - 1, 1, construct);
  }
  assert.equal(main.split("(ref-target-").length - 1, 4, "four labels, none elsewhere");
  assert.equal(generate("500k").files[PERF_COMPLEX_FILE]!.includes("ref-target-"), false);
});

test("the chunks document is cut into about 400 render chunks, more than the render cache keeps besides the last render", () => {
  const { files } = generate("chunks");
  assert.deepEqual(Object.keys(files), [PERF_COMPLEX_FILE], "no include, image or comments file");
  // The body after the frontmatter, as the renderer cuts it.
  const body = files[PERF_COMPLEX_FILE]!.replace(/^---\n[\s\S]*?\n---\n/u, "");
  const chunks = splitIntoRenderChunks(body, 1);
  assert.ok(chunks !== undefined, "the document is not rendered whole");
  assert.ok(chunks.length >= 380 && chunks.length <= 420, `${chunks.length} chunks`);
  assert.ok(chunks.length > MAX_CACHED_CHUNKS, `${chunks.length} chunks for a cache bound of ${MAX_CACHED_CHUNKS}`);
  // What the journeys `live`, `type`, `select` and `comment` look for.
  for (const start of ["Livemarker paragraph.", "Commitmarker paragraph", "Probe 1. ", "Probe 1200. "]) {
    assert.equal(body.split(`\n${start}`).length - 1, 1, start);
  }
});

test("two generations give the same files, and another seed gives other ones", () => {
  const first = generate("500k");
  assert.deepEqual(generate("500k"), first);
  assert.deepEqual(generate("chunks"), generate("chunks"));
  const { size, variant } = PERF_COMPLEX_DOCUMENTS["500k"];
  assert.notEqual(perfComplexDigest(perfComplexDocument(size, variant, 1).files), perfComplexDigest(first.files));
});
