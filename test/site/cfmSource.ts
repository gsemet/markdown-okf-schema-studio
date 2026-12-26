/**
 * The source of a version of the Collaborative Flavored Markdown (CFM) specification, `docs/cfm/<version>/index.md`,
 * and what the build and the tests read from it: its numbered examples and the headings around them.
 * Pure module: no `node:test`, so the site build and the tests share it.
 *
 * An example is written as a heading `#### Example <n>`, a fenced `markdown` block (four or more backticks) that
 * holds a whole document, and the sentence that describes its result, a paragraph that starts with `Result: `.
 * @implements_req SwRS-MDOKFSTUDIO-DELIV-038
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { EXTENSION_ROOT } from "../reportPaths";

/** The folder of the specification: one folder per version, the highest is the latest. */
export const CFM_ROOT = path.join(EXTENSION_ROOT, "docs", "cfm");

/** One numbered example of the specification. */
export interface CfmExample {
  number: number;
  /** The document the example holds, as written in its fence. */
  markdown: string;
  /** The sentence that describes the result, without its `Result: ` lead. */
  sentence: string;
  /** The `## ` heading the example stands under, or "" before the first one. */
  module: string;
  /** The `### ` heading the example stands under, or "". */
  section: string;
}

/** A piece of the source: Markdown prose, or one example (the heading, the fence and the sentence). */
export type CfmSegment = { kind: "prose"; markdown: string } | { kind: "example"; example: CfmExample; markdown: string };

export interface CfmSource {
  segments: CfmSegment[];
  examples: CfmExample[];
  /** The rows of the table under the heading "Where CFM <version> differs from GFM", one string per row. */
  differenceRows: string[];
}

const EXAMPLE_HEADING = /^#### Example (\d+)\s*$/u;
const OPEN_FENCE = /^(`{4,})markdown\s*$/u;
const DIFFERENCES_HEADING = /^Where CFM \d+\.\d+ differs from GFM$/u;

/** The folders of `docs/cfm/` that are versions, lowest first (`0.1`, `0.2`, `0.10`: compared by number). */
export function cfmVersions(root = CFM_ROOT): string[] {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d+\.\d+$/u.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => {
      const [aMajor = 0, aMinor = 0] = a.split(".").map(Number);
      const [bMajor = 0, bMinor = 0] = b.split(".").map(Number);
      return aMajor - bMajor || aMinor - bMinor;
    });
}

/** The latest version: the highest folder of `docs/cfm/`. */
export function latestCfmVersion(root = CFM_ROOT): string {
  const versions = cfmVersions(root);
  const latest = versions[versions.length - 1];
  if (!latest) throw new Error(`no version of the specification under ${root}`);
  return latest;
}

/** Reads the source text of a version, byte for byte as committed. */
export function readCfmSource(version: string, root = CFM_ROOT): string {
  return fs.readFileSync(path.join(root, version, "index.md"), "utf8");
}

/** Splits the source into prose and examples; a malformed example is an error naming its line. */
export function parseCfmSource(text: string): CfmSource {
  const lines = text.split("\n");
  const segments: CfmSegment[] = [];
  const examples: CfmExample[] = [];
  const differenceRows: string[] = [];
  let prose: string[] = [];
  let module = "";
  let section = "";
  let inFence: string | undefined;
  const flush = (): void => {
    if (prose.length > 0) segments.push({ kind: "prose", markdown: prose.join("\n") });
    prose = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const fence = /^(`{3,})/u.exec(line);
    if (inFence) {
      if (fence && fence[1]!.length >= inFence.length && line.trim() === fence[1]) inFence = undefined;
      prose.push(line);
      continue;
    }
    const heading = EXAMPLE_HEADING.exec(line);
    if (!heading) {
      if (fence) inFence = fence[1];
      const h2 = /^## (.+?)\s*$/u.exec(line);
      const h3 = /^### (.+?)\s*$/u.exec(line);
      if (h2) { module = h2[1]!; section = ""; }
      if (h3) section = h3[1]!;
      if (DIFFERENCES_HEADING.test(section) && /^\|/u.test(line)) differenceRows.push(line);
      prose.push(line);
      continue;
    }
    const number = Number(heading[1]);
    let next = index + 1;
    while (lines[next] === "") next += 1;
    const open = OPEN_FENCE.exec(lines[next] ?? "");
    if (!open) throw new Error(`Example ${number} (line ${index + 1}): the heading is not followed by a fenced \`markdown\` block of four or more backticks`);
    const close = lines.indexOf(open[1]!, next + 1);
    if (close < 0) throw new Error(`Example ${number} (line ${next + 1}): the fence is never closed`);
    const markdown = lines.slice(next + 1, close).join("\n");
    let sentenceAt = close + 1;
    while (lines[sentenceAt] === "") sentenceAt += 1;
    const sentenceLines: string[] = [];
    while (sentenceAt < lines.length && lines[sentenceAt] !== "") sentenceLines.push(lines[sentenceAt++]!);
    const sentence = /^Result: ([\s\S]+)$/u.exec(sentenceLines.join(" "))?.[1];
    if (!sentence) throw new Error(`Example ${number} (line ${index + 1}): no sentence "Result: ..." after the fence`);
    if (examples.some((example) => example.number === number)) throw new Error(`Example ${number} (line ${index + 1}): the number is used twice`);
    const example: CfmExample = { number, markdown, sentence, module, section };
    examples.push(example);
    flush();
    segments.push({ kind: "example", example, markdown: lines.slice(index, sentenceAt).join("\n") });
    index = sentenceAt - 1;
  }
  flush();
  examples.forEach((example, position) => {
    if (example.number !== position + 1) throw new Error(`Example ${example.number}: the examples are numbered 1, 2, 3 ... in order, this is the ${position + 1}th`);
  });
  return { segments, examples, differenceRows: differenceRows.slice(2) };
}

/** The text of `markdown` with a final newline, as an example is rendered. */
export function exampleDocument(example: CfmExample): string {
  return example.markdown.endsWith("\n") ? example.markdown : `${example.markdown}\n`;
}

/** The anchor of an example in the HTML page. */
export function exampleId(number: number): string {
  return `example-${number}`;
}

/** What the stated results (`test/core/render/cfm-spec-examples/<version>.json`) say the page must show for an example. */
export interface CfmDisplayExpectation {
  kind: string;
  /**
   * The threads of the example: identifier, text of the first message, the frames of an image target, the tag of the
   * element that carries the highlight itself, and `element` for a thread on an element of a diagram.
   */
  threads: Array<{ id: string; first?: string; frames?: number; on?: string; element?: boolean }>;
  /** The codes of the warnings the example is about; any other warning on the page is a failure. */
  diagnostics: string[];
}

/** The display expectations of every example of a version, by example number. */
export function readDisplayExpectations(version: string): Map<number, CfmDisplayExpectation> {
  const file = path.join(EXTENSION_ROOT, "test", "core", "render", "cfm-spec-examples", `${version}.json`);
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as { examples: Record<string, { kind: string; threads?: Array<{ id: string; first?: string; on?: string; image?: { frames?: number }; diagram?: object }>; diagnostics?: string[] }> };
  return new Map(Object.entries(parsed.examples).map(([number, want]) => [Number(number), {
    kind: want.kind,
    threads: (want.threads ?? []).map((thread) => ({ id: thread.id, first: thread.first, frames: thread.image?.frames, on: thread.on, element: thread.diagram !== undefined })),
    diagnostics: want.diagnostics ?? [],
  }]));
}
