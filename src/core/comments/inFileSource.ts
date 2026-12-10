/**
 * What the Markdown parser makes of a source that may hold review threads: which comments it reads
 * as HTML (one written in a code span, a code block or math is only text), and where the top-level
 * blocks of the document start and end.
 */

import { matchFrontmatterBlock } from "../frontmatter/frontmatterParse";
import { RAW_DIRECTIVES, scanSource } from "../mapping/rawCopyScan";
import { rawDetailsBody } from "../render/mystBlockTransforms";
import { loadEngine, MYST_PARSE_OPTIONS, type MystEngine } from "../render/mystEngine";
import { bareUrls, prepareDollarAmounts } from "../render/mystInlineTransforms";
import type { MystNode } from "../render/mystNode";
import { prepareRawSvg } from "../render/svgPictures";
import { findCodeTarget } from "./codeTarget";
import { findThreadComments, readThreads, type DocumentThread, type SeenComment, type SourceComment } from "./inFileThreads";
import { expandAsShown, shownCode } from "./shownCode";

/** One top-level block of a source, as 0-based lines of the whole file (`endLine` included). */
export interface TopBlock {
  line: number;
  endLine: number;
  type: string;
}

export interface ThreadSource {
  seen: SeenComment[];
  threads: DocumentThread[];
}

const PROBE = "okf-thread-probe";
const PROBED = new RegExp(`<!--${PROBE}(\\d+);`, "gu");

/** The source as the parser gets it from the renderer, and the number of front matter lines. */
function parserText(source: string): { text: string; lineOffset: number } {
  const match = matchFrontmatterBlock(source);
  const body = match?.body ? source.slice(match.length) : source;
  const prefix = source.slice(0, source.length - body.length);
  return { text: prepareDollarAmounts(body), lineOffset: prefix.match(/\r\n|\r|\n/gu)?.length ?? 0 };
}

/** The source with a numbered mark inside every candidate comment, to recognize it in the tree. */
function marked(source: string, candidates: readonly SourceComment[]): string {
  let out = "";
  let copied = 0;
  candidates.forEach((candidate, index) => {
    out += source.slice(copied, candidate.start + 4) + `${PROBE}${index};`;
    copied = candidate.start + 4;
  });
  return out + source.slice(copied);
}

/** What one walk of a parsed tree collects. */
interface Walk {
  engine: MystEngine;
  /** Called for the number of every probed comment the tree holds as HTML. */
  found: (index: number, topLevel: boolean) => void;
  /** The content of the code blocks met, in page order; absent when no thread has a code target. */
  codes?: string[];
}

function walk(node: MystNode, context: Walk, depth: number, top: boolean): void {
  const { engine, found, codes } = context;
  const parse = (text: string): MystNode => engine.mystParse(text, MYST_PARSE_OPTIONS);
  if (node.type === "html") {
    const value = (node.value ?? "").trim();
    for (const match of value.matchAll(PROBED)) {
      const alone = match.index === 0 && value.indexOf("-->") === value.length - 3;
      found(Number(match[1]), top && alone);
    }
    const details = codes && depth < 8 ? rawDetailsBody(value) : undefined;
    if (details) walk(parse(details), { engine, codes, found: () => undefined }, depth + 1, false);
    return;
  }
  const code = codes ? shownCode(node) : undefined;
  // A comment written inside a code block was probed too: the content is the file's own.
  if (code !== undefined) codes!.push(code.replace(PROBED, "<!--"));
  const raw = node.type === "mystDirective" && !node.children?.length
    && !RAW_DIRECTIVES.has(node.name ?? "") && node.value?.includes(PROBE);
  // A directive the parser keeps as text may hold Markdown; one the renderer does not expand shows no code block.
  if (raw && depth < 8) walk(parse(node.value!), { engine, found }, depth + 1, false);
  // The page moves footnotes to its end and offers no comment on their code.
  const inner = node.type === "footnoteDefinition" ? { engine, found } : context;
  for (const child of node.children ?? []) walk(child, inner, depth, top && node.type === "block");
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-225
/** The marker and thread block comments of `source` that are HTML, and the threads they make. */
export async function readThreadSource(source: string): Promise<ThreadSource> {
  const known = recentReads.get(source);
  if (known) {
    // The most recent first: the placement planner's last read is the text the next render reads.
    recentReads.delete(source);
    recentReads.set(source, known);
    return structuredClone(known);
  }
  const read = await parseThreadSource(source);
  recentReads.set(source, structuredClone(read));
  if (recentReads.size > RECENT_READS) recentReads.delete(recentReads.keys().next().value!);
  return read;
}

/** How many texts the thread read keeps the result of. */
const RECENT_READS = 4;

/**
 * The results of the last thread reads, by exact text. A comment write reads the text it plans (the
 * thread count, the placement check of the text it writes), then the render of that text reads it
 * again: each of those parses the whole document.
 */
const recentReads = new Map<string, ThreadSource>();

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-238
/** Finds the passage of each anchored thread with a code target among the code blocks between its markers. */
function findTargets(threads: DocumentThread[], codes: string[], codesBefore: ReadonlyMap<number, number>): void {
  for (const thread of threads) {
    if (!thread.target || thread.reason) continue;
    thread.codes = codes.slice(codesBefore.get(thread.starts[0]!.start), codesBefore.get(thread.ends[0]!.start));
    const code = thread.codes[thread.target.block - 1];
    const found = code === undefined ? undefined : findCodeTarget(code, thread.target);
    if (found) thread.found = found;
  }
}

async function parseThreadSource(source: string): Promise<ThreadSource> {
  const candidates = findThreadComments(source);
  if (candidates.length === 0) return { seen: [], threads: [] };
  const engine = await loadEngine();
  const { text } = parserText(marked(source, candidates));
  // The code blocks are only counted when a thread block names one.
  const codes: string[] | undefined = candidates.some((candidate) => candidate.body.includes("<target")) ? [] : undefined;
  const svg = codes ? prepareRawSvg(text) : undefined;
  const root = engine.mystParse(svg?.text ?? text, MYST_PARSE_OPTIONS);
  if (svg) expandAsShown(root, engine, svg);
  const hits = new Map<number, boolean>();
  const codesBefore = new Map<number, number>();
  const found = (index: number, topLevel: boolean): void => {
    if (index >= candidates.length) return;
    hits.set(index, topLevel);
    codesBefore.set(candidates[index]!.start, codes?.length ?? 0);
  };
  for (const child of root.children ?? []) walk(child, { engine, found, codes }, 0, true);
  const seen = [...hits]
    .sort((left, right) => left[0] - right[0])
    .map(([index, topLevel]) => ({ ...candidates[index]!, topLevel }));
  const threads = readThreads(source, seen);
  if (codes) findTargets(threads, codes, codesBefore);
  return { seen, threads };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-226
/** The bare addresses of the text of `source`, as the page shows them. */
export async function shownUrls(source: string): Promise<Set<string>> {
  const engine = await loadEngine();
  const found = new Set<string>();
  const visit = (node: MystNode, depth: number): void => {
    if (node.type === "text") for (const url of bareUrls(node.value ?? "")) found.add(url.text);
    const raw = node.type === "mystDirective" && !node.children?.length && !RAW_DIRECTIVES.has(node.name ?? "");
    if (raw && node.value && depth < 8) visit(engine.mystParse(node.value, MYST_PARSE_OPTIONS), depth + 1);
    for (const child of node.children ?? []) visit(child, depth);
  };
  visit(engine.mystParse(parserText(source).text, MYST_PARSE_OPTIONS), 0);
  return found;
}

/** The root's children, with the children of the `+++` wrapper in its place. */
function flatChildren(node: MystNode): MystNode[] {
  return (node.children ?? []).flatMap((child) => child.type === "block" ? flatChildren(child) : [child]);
}

/** The top-level blocks of `source`, in order. */
export async function topLevelBlocks(source: string): Promise<TopBlock[]> {
  const { mystParse } = await loadEngine();
  const { text, lineOffset } = parserText(source);
  const lines = source.split(/\r\n|\r|\n/u);
  const blocks: TopBlock[] = [];
  const add = (line: number, endLine: number, type: string): void => {
    let end = Math.min(endLine, lines.length - 1);
    while (end > line && lines[end]!.trim() === "") end -= 1;
    blocks.push({ line, endLine: end, type });
  };
  let labelLine: number | undefined;
  for (const node of flatChildren(mystParse(text, MYST_PARSE_OPTIONS))) {
    const start = node.position?.start?.line;
    const end = node.position?.end?.line;
    // The parser moves footnote definitions to the end of the tree and loses their position.
    if (node.type === "footnoteDefinition" || start === undefined || end === undefined) continue;
    if (node.type === "mystTarget") {
      labelLine ??= start - 1 + lineOffset;
      continue;
    }
    const type = node.type === "mystDirective" ? `directive:${node.name ?? ""}` : node.type;
    add(labelLine ?? start - 1 + lineOffset, end - 1 + lineOffset, type);
    labelLine = undefined;
  }
  for (const node of scanSource(source).nodes) {
    if (node.kind !== "footnote" || node.parent || node.firstLine < lineOffset) continue;
    const covered = blocks.some((block) => block.line <= node.firstLine && block.endLine >= node.firstLine);
    if (!covered) add(node.firstLine, node.lastLine, "footnoteDefinition");
  }
  return blocks.sort((left, right) => left.line - right.line);
}
