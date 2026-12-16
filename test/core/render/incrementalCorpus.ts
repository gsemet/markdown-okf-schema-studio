/**
 * Shared corpus of the incremental render and sanitization tests: long documents built from
 * numbered sections (long enough to be split into chunks), a block placed in the first, a middle or
 * the last chunk, and the edits a writer makes in the middle of a document.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { contentDigest, type RenderedHtmlChunk, shiftRenderedHtmlLines } from "../../../src/core/render/incrementalRender";

/** Where a block sits in a long document: in its first chunk, in a middle one, or in its last. */
export type ChunkPosition = "first" | "middle" | "last";

export const CHUNK_POSITIONS: readonly ChunkPosition[] = ["first", "middle", "last"];

const SECTION_COUNT = 120;

/** One section: a heading, a paragraph with a link and a code block (about eight lines). */
export function section(index: number): string {
  return [
    `## Heading ${index}`,
    "",
    `Body paragraph ${index} with a [link ${index}](#heading-${index}) and enough words so chunked rendering activates cleanly.`,
    "",
    "```ts",
    `const value${index} = ${index};`,
    "```",
    "",
  ].join("\n");
}

/** The sections `from` to `from + count - 1`. */
export function sections(count: number, from = 1): string[] {
  return Array.from({ length: count }, (_, offset) => section(from + offset));
}

/** The text of a document made of `parts`, one blank line between two of them. */
export function documentOf(parts: readonly string[]): string {
  return parts.join("\n");
}

/** The index in a document of {@link SECTION_COUNT} sections after which a block sits at `position`. */
function slotOf(position: ChunkPosition, count: number): number {
  if (position === "first") return 2;
  if (position === "middle") return Math.floor(count / 2);
  return count;
}

/**
 * A long document with `block` (Markdown) placed after the paragraph `MARK <name>`, in the first, a
 * middle or the last chunk. The mark makes the chunk of the block findable in the rendered chunks.
 */
export function embed(block: string, position: ChunkPosition, name: string, count = SECTION_COUNT): string {
  const all = sections(count);
  all.splice(slotOf(position, count), 0, `MARK ${name}\n\n${block}\n`);
  return documentOf(all);
}

/** The index of the rendered chunk that holds `needle`, or -1. */
export function chunkIndexOf(chunks: readonly RenderedHtmlChunk[], needle: string): number {
  return chunks.findIndex((chunk) => chunk.html.includes(needle));
}

/**
 * A rendered chunk list with `snippet` (rendered HTML) added to the end of chunk `index`. As in the
 * renderer, the key of a chunk stands for its text before any line shift: it does not change when the
 * chunk moves, and changes when the snippet does.
 */
export function injectIntoChunk(
  chunks: readonly RenderedHtmlChunk[],
  index: number,
  snippet: string,
): RenderedHtmlChunk[] {
  return chunks.map((chunk, at) => {
    if (at !== index) return chunk;
    const html = `${chunk.html}\n${snippet.replaceAll("@LINE@", String(chunk.startLine + 1))}`;
    return { key: contentDigest(chunk.key + snippet), html, startLine: chunk.startLine };
  });
}

/** The chunks as the renderer gives them after an edit above them added `delta` lines: same keys, moved lines. */
export function moveChunks(chunks: readonly RenderedHtmlChunk[], delta: number): RenderedHtmlChunk[] {
  return chunks.map((chunk) => ({
    key: chunk.key,
    html: shiftRenderedHtmlLines(chunk.html, delta),
    startLine: chunk.startLine + delta,
  }));
}

/** The chunk index that stands for `position` in a list of `length` chunks. */
export function chunkSlot(position: ChunkPosition, length: number): number {
  if (position === "first") return 0;
  if (position === "middle") return Math.floor(length / 2);
  return length - 1;
}

/** The edits of a writer in the middle of a long document, on its sections. */
export const EDITS: ReadonlyArray<{ readonly name: string; readonly apply: (parts: string[]) => string[] }> = [
  {
    name: "insert lines in a middle section",
    apply: (parts) => parts.map((part, at) => at === 60 ? `${part}\nA new paragraph.\n\nAnother new paragraph.\n` : part),
  },
  { name: "delete a middle section", apply: (parts) => parts.filter((_part, at) => at !== 60) },
  {
    name: "replace the text of a middle section",
    apply: (parts) => parts.map((part, at) => at === 60 ? part.replace("Body paragraph", "Rewritten paragraph") : part),
  },
  { name: "insert lines at the top", apply: (parts) => ["Intro one.\n\nIntro two.\n\nIntro three.\n", ...parts] },
  { name: "append a section at the end", apply: (parts) => [...parts, section(999)] },
];

const repositoryRoot = path.resolve(__dirname, "../../../..");

/** Real Markdown files of the repository that are long enough to be split into chunks (checked by running the renderer over every Markdown file of the repository: the others have a body under 16384 characters, or use footnotes, references or labels). */
export const REAL_SPLITTABLE_FILES: readonly string[] = [
  "docs/performance/2026-12-11-performance-analysis.md",
  "requirements/tiers/swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-022.md",
  // Frozen render input: a copy of the previous text of SwRS-MDOKFSTUDIO-TABLE-022 (long enough to be split), not a live requirement.
  "test/fixtures/incremental-render/long-requirement.md",
];

/** The text of a repository file, read at the head under test. */
export function readRepositoryFile(relativePath: string): string {
  return fs.readFileSync(path.join(repositoryRoot, relativePath), "utf8");
}

/** Lines inserted in the middle of a text (after its blank line nearest to the middle). */
export function insertInMiddle(text: string, insertion: string): string {
  const lines = text.split("\n");
  let at = Math.floor(lines.length / 2);
  while (at < lines.length && lines[at]!.trim() !== "") at += 1;
  lines.splice(at, 0, "", insertion, "");
  return lines.join("\n");
}
