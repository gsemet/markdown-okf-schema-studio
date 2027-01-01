/**
 * What the Markdown parser makes of a source that may hold review threads: which comments it reads
 * as HTML (one written in a code span, a code block or math is only text), and where the top-level
 * blocks of the document start and end.
 */

import { matchFrontmatterBlock } from "../frontmatter/frontmatterParse";
import { RAW_DIRECTIVES, scanSource } from "../mapping/rawCopyScan";
import { detailsCloses, rawDetailsBody } from "../render/mystBlockTransforms";
import { loadEngine, MYST_PARSE_OPTIONS, type MystEngine } from "../render/mystEngine";
import { bareAddresses } from "../render/bareAddresses";
import { prepareDollarAmounts } from "../render/mystInlineTransforms";
import type { MystNode } from "../render/mystNode";
import { prepareRawSvg } from "../render/svgPictures";
import { diagramKindOfDirective, diagramKindOfFence } from "../render/diagramKinds";
import { splitDiagramDirective } from "../render/diagramDirective";
import { diagramFileRequest } from "../render/diagramSites";
import { findCodeTarget, lfText } from "./codeTarget";
import { findDiagramTarget } from "./diagramTarget";
import { listsElements, readDiagram } from "./readDiagram";
import type { DiagramListing } from "./diagramSource";
import { findThreadComments, readThreads, type DocumentThread, type SeenComment, type SourceComment } from "./inFileThreads";
import { commentsByStart, holds, ownLine, resolveStart, textRegionAt, type ScannedSource } from "./inFileStart";
import { outermostComments } from "./overlappingComments";
import { expandAsShown, shownCode } from "./shownCode";
import { canonicalAddress, lonePicture, nodePictures, type ShownPicture, type Written } from "./shownPictures";

/** One top-level block of a source, as 0-based lines of the whole file (`endLine` included). */
export type { WrittenDiagram };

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

/**
 * A diagram of the document: its kind and the source it writes, lines separated by LF. A diagram
 * read from a file writes none: it has the path of the file, as written (`file`).
 */
interface WrittenDiagram {
  kind: string;
  source: string;
  file?: string;
  /** The 0-based lines, in the file, of the top-level block that holds it and of where its node starts. */
  block: number;
  line: number;
}

/** What one walk of a parsed tree collects. */
interface Walk {
  engine: MystEngine;
  /** Called for the number of every probed comment the tree holds as HTML. */
  /** `ahead` counts the pictures the node of the comment shows before it: a block of HTML holds both. */
  found: (index: number, topLevel: boolean, ahead?: () => number) => void;
  /** The content of the code blocks met, in page order; absent when no thread has a code target. */
  codes?: string[];
  /** The diagrams met that are written in the file, in page order; kept as `codes` is. */
  diagrams?: WrittenDiagram[];
  /** The counted pictures met, in tree order; absent when no thread has a target. */
  pictures?: ShownPicture[];
  /** The 0-based line, in the file, of the block walked; `lineOffset` is the front matter's. */
  line: number;
  lineOffset: number;
  /** Inside a footnote, whose nodes give their own line; inside re-parsed text, which keeps the line. */
  footnote?: boolean;
  fixed?: boolean;
  /** Inside an image or a figure directive. */
  directive?: boolean;
  /** Only the pictures are counted: the comments of the tree are not looked for. */
  picturesOnly?: boolean;
  /**
   * For each code block, lone picture or diagram that stands among comments: the numbers of those right
   * before and after it, and whether no other block holds it.
   */
  around: Array<{ before: ReadonlySet<number>; after: ReadonlySet<number>; top: boolean; picture?: Written; diagram?: true }>;
}

/** The directives that show their content as a code block. */
const CODE_DIRECTIVES = new Set(["code", "code-block", "sourcecode", "code-cell"]);

/** The numbers of the probed comments a node is made of, when it holds HTML comments and nothing else. */
function commentsOnly(node: MystNode): number[] | undefined {
  const value = node.type === "html" ? (node.value ?? "").trim() : "";
  if (!/^(?:<!--(?:(?!-->)[\s\S])*-->\s*)+$/u.test(value)) return undefined;
  return [...value.matchAll(PROBED)].map((match) => Number(match[1]));
}

/** The offsets at which the HTML comments of a text made of comments only open. */
function commentOpenings(value: string): Set<number> {
  return new Set([...value.matchAll(/<!--(?:(?!-->)[\s\S])*-->/gu)].map((match) => match.index));
}

const isCodeBlock = (node: MystNode): boolean => shownCode(node) !== undefined
  || (node.type === "mystDirective" && CODE_DIRECTIVES.has(node.name ?? "") && holdsCode(node));

const holdsCode = (node: MystNode): boolean =>
  (node.children ?? []).some((child) => shownCode(child) !== undefined || holdsCode(child));

/** A paragraph with the comment lines at its two ends apart: a tight list joins them to its text. */
function commentsApart(node: MystNode): MystNode[] {
  if (node.type !== "paragraph") return [node];
  const children = node.children ?? [];
  let from = 0;
  let to = children.length;
  while (from < to && commentsOnly(children[from]!)) from += 1;
  while (to > from && commentsOnly(children[to - 1]!)) to -= 1;
  const text = from < to ? [{ ...node, children: children.slice(from, to) }] : [];
  return [...children.slice(0, from), ...text, ...children.slice(to)];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-087
/**
 * The diagram `node`, a child of `parent`, draws: a fence, a directive with a source, or what names a
 * diagram file (a directive with a path, a drawn image link), whether or not the file can be read.
 */
function diagramOf(node: MystNode, parent: MystNode): Pick<WrittenDiagram, "kind" | "source" | "file"> | undefined {
  const file = diagramFileRequest(node, parent);
  if (file) return { kind: file.kind.id, source: "", file: file.request };
  if (node.type === "code") {
    const kind = diagramKindOfFence(node.lang);
    return kind && { kind: kind.id, source: lfText(node.value ?? "") };
  }
  const kind = node.type === "mystDirective" ? diagramKindOfDirective(node.name) : undefined;
  const source = kind && splitDiagramDirective(node).source;
  return kind && source ? { kind: kind.id, source } : undefined;
}

const shownChildren = (node: MystNode): MystNode[] =>
  (node.children ?? []).filter((child) => child.type !== "break" && (child.type !== "text" || child.value?.trim()));

/** The diagrams `node` holds, a file's among them: the pictures of a figure or an image directive. */
const diagramsOf = (node: MystNode, parent: MystNode): number =>
  diagramOf(node, parent) ? 1 : (node.children ?? []).reduce((sum, child) => sum + diagramsOf(child, node), 0);

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
/** Whether `node` shows one diagram and nothing else. */
function isLoneDiagram(node: MystNode, parent: MystNode): boolean {
  if (diagramOf(node, parent)) return true;
  if (node.type === "paragraph") {
    const children = shownChildren(node);
    return children.length === 1 && diagramOf(children[0]!, node)?.file !== undefined;
  }
  return node.type === "mystDirective" && (node.name === "image" || node.name === "figure") && diagramsOf(node, parent) === 1;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
/** Notes, for each code block, lone picture and diagram among the children of `parent`, the comments that surround it and nothing else. */
function noteWrapped(parent: MystNode, around: Walk["around"], top: boolean): void {
  const nodes = (parent.children ?? []).flatMap(commentsApart);
  const comments = nodes.map(commentsOnly);
  const closes = detailsCloses(nodes);
  // Where the last `<details>` opened so far ends: what stands before is held by it.
  let detailsEnd = -1;
  nodes.forEach((node, at) => {
    detailsEnd = Math.max(detailsEnd, closes.get(at) ?? -1);
    if (comments[at]) return;
    const before = new Set<number>();
    const after = new Set<number>();
    for (let left = at - 1; left >= 0 && comments[left]; left -= 1) comments[left]!.forEach((index) => before.add(index));
    for (let right = at + 1; right < nodes.length && comments[right]; right += 1) {
      comments[right]!.forEach((index) => after.add(index));
    }
    // The kind is only looked at between comments: telling a drawn picture from its code costs.
    if (before.size === 0 || after.size === 0) return;
    if (isCodeBlock(node)) {
      around.push({ before, after, top: top && at > detailsEnd });
      return;
    }
    const picture = lonePicture(node);
    if (picture) around.push({ before, after, top: false, picture });
    else if (isLoneDiagram(node, parent)) around.push({ before, after, top: false, diagram: true });
  });
}

/** Notes the pictures `node` writes itself. */
function notePictures(node: MystNode, { pictures, line, directive }: Walk): void {
  if (!pictures) return;
  for (const picture of nodePictures(node)) pictures.push({ ...picture, line, ...(directive ? { directive: true } : {}) });
}

function walk(node: MystNode, parent: MystNode, outer: Walk, depth: number, top: boolean): void {
  const start = node.position?.start?.line;
  const context = !outer.fixed && (top || outer.footnote) && start !== undefined
    ? { ...outer, line: start - 1 + outer.lineOffset } : outer;
  const { engine, found, codes, diagrams, around, pictures, line, lineOffset } = context;
  const parse = (text: string): MystNode => engine.mystParse(text, MYST_PARSE_OPTIONS);
  if (node.type === "html") {
    const value = (node.value ?? "").trim();
    // A thread block reads as top level when the node holds HTML comments only (a block can share its
    // line with a marker that follows it) and the probe opens one of them, not text inside one.
    if (!context.picturesOnly) {
      const opened = commentsOnly(node) ? commentOpenings(value) : new Set<number>();
      for (const match of value.matchAll(PROBED)) {
        const alone = opened.has(match.index);
        found(Number(match[1]), top && alone, () => {
          const ahead: ShownPicture[] = [];
          const before = { ...node, value: value.slice(0, match.index) };
          walk(before, parent, { ...context, codes: undefined, diagrams: undefined, found: () => undefined, pictures: ahead, fixed: true, picturesOnly: true }, depth, false);
          return ahead.length;
        });
      }
    }
    const details = (codes || pictures) && depth < 8 ? rawDetailsBody(value) : undefined;
    // The body of a `<details>` is read as Markdown, its `<img>` tags with it.
    if (details) walk(parse(details), node, { ...context, around: [], found: () => undefined, fixed: true }, depth + 1, false);
    else notePictures(node, context);
    return;
  }
  notePictures(node, context);
  const code = codes ? shownCode(node) : undefined;
  // A comment written inside a code block was probed too: the content is the file's own.
  if (code !== undefined) codes!.push(code.replace(PROBED, "<!--"));
  const diagram = diagrams ? diagramOf(node, parent) : undefined;
  if (diagram) {
    // Re-parsed text gives its own line numbers: the block's line stands for them.
    const at = !context.fixed && start !== undefined ? start - 1 + context.lineOffset : line;
    diagrams!.push({ ...diagram, source: diagram.source.replace(PROBED, "<!--"), block: line, line: Math.max(line, at) });
  }
  const raw = node.type === "mystDirective" && !node.children?.length
    && !RAW_DIRECTIVES.has(node.name ?? "") && node.value?.includes(PROBE);
  // A directive the parser keeps as text may hold Markdown; one the renderer does not expand shows no code block.
  if (raw && depth < 8) walk(parse(node.value!), node, { engine, found, around, line, lineOffset, fixed: true }, depth + 1, false);
  // The title of a card or a tab is the argument of its directive, not a child: a marker in it is read there.
  const titled = node.type === "mystDirective" && node.args?.includes(PROBE) && !node.children?.some((child) => child.type === "admonitionTitle");
  if (titled && depth < 8) walk(parse(node.args!), node, { engine, found, around: [], line, lineOffset, fixed: true }, depth + 1, false);
  const directive = node.type === "mystDirective" && (node.name === "image" || node.name === "figure");
  // The page moves footnotes to its end and offers no comment on their code.
  const inner: Walk = node.type === "footnoteDefinition"
    ? { engine, found, around: [], pictures, line, lineOffset, footnote: true }
    : directive ? { ...context, directive } : context;
  // The `+++` wrapper of a section holds no code in the sense of a note, a list or a quote.
  noteWrapped(node, inner.around, top && node.type === "block");
  for (const child of node.children ?? []) walk(child, node, inner, depth, top && node.type === "block");
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/**
 * A copy of `value`, made of plain objects, arrays and primitives only, that shares no object with it.
 * An object met twice is one object in the copy. Strings are shared: the bodies of comments that hold
 * one another do not fit in memory when each is copied.
 */
function copyData<Value>(value: Value, copies = new Map<object, unknown>()): Value {
  if (typeof value !== "object" || value === null) return value;
  const known = copies.get(value);
  if (known) return known as Value;
  const copy = (Array.isArray(value) ? new Array(value.length) : {}) as Record<string, unknown>;
  copies.set(value, copy);
  for (const [key, held] of Object.entries(value)) copy[key] = copyData(held, copies);
  return copy as Value;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-045
/** The marker and thread block comments of `source` that are HTML, and the threads they make. */
export async function readThreadSource(source: string): Promise<ThreadSource> {
  const known = recentReads.get(source);
  if (known) {
    // The most recent first: the placement planner's last read is the text the next render reads.
    recentReads.delete(source);
    recentReads.set(source, known);
    return copyData(known);
  }
  const read = await parseThreadSource(source);
  recentReads.set(source, copyData(read));
  if (recentReads.size > RECENT_READS) recentReads.delete(recentReads.keys().next().value!);
  return read;
}

/**
 * The thread read of `source` when telling it needs no parse: one kept, or a text that holds no
 * thread comment; else undefined.
 */
export function knownThreadRead(source: string): ThreadSource | undefined {
  const known = recentReads.get(source);
  if (known) return copyData(known);
  return findThreadComments(source).length === 0 ? { seen: [], threads: [] } : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** Keeps the thread read of `source` another thread made (the render worker), as `readThreadSource()` keeps its own. */
export function keepThreadRead(source: string, read: ThreadSource): void {
  recentReads.delete(source);
  recentReads.set(source, copyData(read));
  if (recentReads.size > RECENT_READS) recentReads.delete(recentReads.keys().next().value!);
}

/** How many texts the thread read keeps the result of. */
const RECENT_READS = 4;

/**
 * The results of the last thread reads, by exact text. A comment write reads the text it plans (the
 * thread count, the placement check of the text it writes), then the render of that text reads it
 * again: each of those parses the whole document.
 */
const recentReads = new Map<string, ThreadSource>();

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-058
/** Finds the passage of each anchored thread with a code target among the code blocks between its markers. */
function findTargets(threads: DocumentThread[], codes: string[], codesBefore: ReadonlyMap<number, number>): void {
  for (const thread of threads) {
    if (thread.target?.kind !== "code" || thread.reason) continue;
    thread.codes = codes.slice(codesBefore.get(thread.starts[0]!.start), codesBefore.get(thread.ends[0]!.start));
    const code = thread.codes[thread.target.block - 1];
    const found = code === undefined ? undefined : findCodeTarget(code, thread.target);
    if (found) thread.found = found;
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * Finds the element of each anchored thread with a diagram target in the diagram of its rank between
 * the markers, when the elements of that diagram are listed. The elements of one diagram are listed once.
 */
function findElements(
  threads: DocumentThread[],
  diagrams: readonly WrittenDiagram[],
  diagramsBefore: ReadonlyMap<number, number>,
): void {
  const charts = new Map<number, DiagramListing | undefined>();
  for (const thread of threads) {
    const target = thread.target;
    if (target?.kind !== "diagram" || thread.reason) continue;
    const index = diagramsBefore.get(thread.starts[0]!.start)! + target.diagram - 1;
    const diagram = index < diagramsBefore.get(thread.ends[0]!.start)! ? diagrams[index] : undefined;
    if (!diagram) continue;
    // The elements of a diagram file are found in a render, which reads the file.
    if (diagram.file !== undefined) {
      if (listsElements(diagram.kind)) Object.assign(thread, { fileDiagram: true, diagramFile: diagram.file });
      continue;
    }
    if (!charts.has(index)) charts.set(index, readDiagram(diagram.source, diagram.kind));
    const chart = charts.get(index);
    const element = chart && findDiagramTarget(chart, target);
    if (element) Object.assign(thread, { element, diagramLine: diagrams[index]!.line });
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-068
/**
 * Says of each anchored thread with a picture target whether the picture of its rank between the
 * markers has its address. No other picture of the document is looked at.
 */
function findPictures(threads: DocumentThread[], pictures: ShownPicture[], before: ReadonlyMap<number, number>): void {
  for (const thread of threads) {
    const target = thread.target;
    if (target?.kind !== "image" || thread.reason) continue;
    const from = before.get(thread.starts[0]!.start)!;
    thread.pictures = pictures.slice(from, before.get(thread.ends[0]!.start));
    const picture = thread.pictures[target.image - 1];
    thread.picturesBefore = from;
    thread.pictureFound = picture !== undefined && (target.picture === "svg"
      ? picture.svg === true
      : !picture.svg && canonicalAddress(picture.url!) === canonicalAddress(target.src!));
  }
}

/** The place of each candidate comment, by its offset. */
const numbered = (candidates: readonly SourceComment[]): Map<number, number> =>
  new Map(candidates.map((candidate, index) => [candidate.start, index]));

/** What the markers of an anchored thread surround with nothing else, among the blocks noted. */
function wrappedBy(
  thread: DocumentThread,
  numbers: ReadonlyMap<number, number>,
  blocks: Walk["around"],
): Walk["around"][number] | undefined {
  const start = numbers.get(thread.starts[0]!.start)!;
  const end = numbers.get(thread.ends[0]!.start)!;
  return blocks.find((block) => block.before.has(start) && block.after.has(end));
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-074
/** Says of each anchored thread without a target which one picture its markers wrap, and nothing else. */
function findLonePictures(threads: DocumentThread[], candidates: readonly SourceComment[], around: Walk["around"]): void {
  const numbers = numbered(candidates);
  const pictures = around.filter((block) => block.picture);
  for (const thread of threads) {
    if (thread.reason || thread.target) continue;
    const picture = wrappedBy(thread, numbers, pictures)?.picture;
    if (picture) thread.lonePicture = picture;
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-092
/** Says of each anchored thread without a target whether its markers wrap one diagram, and nothing else. */
function findLoneDiagrams(threads: DocumentThread[], candidates: readonly SourceComment[], around: Walk["around"]): void {
  const numbers = numbered(candidates);
  const diagrams = around.filter((block) => block.diagram);
  for (const thread of threads) {
    if (!thread.reason && !thread.target && wrappedBy(thread, numbers, diagrams)) thread.loneDiagram = true;
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
/** Says of each anchored thread whether its code target can be set, and on what its markers stand. */
function findRetargetable(
  source: string,
  threads: DocumentThread[],
  candidates: readonly SourceComment[],
  around: Walk["around"],
): void {
  const numbers = numbered(candidates);
  const codes = around.filter((block) => !block.picture && !block.diagram);
  // Made when the first thread needs it, then used for all: a scan reads the whole document.
  let scanned: ScannedSource | undefined;
  for (const thread of threads) {
    // The passage of a picture target or of a diagram target is never set again.
    if (thread.reason || thread.target?.kind === "image" || thread.target?.kind === "diagram") continue;
    const start = thread.starts[0]!;
    const end = thread.ends[0]!;
    const own = ownLine(source, start) && ownLine(source, end);
    const wraps = own ? wrappedBy(thread, numbers, codes) : undefined;
    if (wraps) thread.retarget = wraps.top ? "codeBlock" : "innerCodeBlock";
    else if (!thread.target && !thread.lonePicture
      && textBetween(source, thread, scanned ??= { scan: scanSource(source), comments: commentsByStart(candidates) })) thread.retarget = "text";
    else if (own) thread.retarget = "content";
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-083
/**
 * The key of the text block that holds the visible text between the markers of a thread, if one block holds it all.
 * `scanned` is that of `source`, given by a caller that asks for many threads.
 */
export function textBetween(
  source: string,
  thread: Pick<DocumentThread, "starts" | "ends">,
  scanned?: ScannedSource,
): string | undefined {
  const scan = scanned?.scan ?? scanSource(source);
  const first = resolveStart(source, thread, scan, scanned?.comments);
  if (first === undefined) return undefined;
  let last = thread.ends[0]!.start - 1;
  while (last > first && holds(source, last)) last -= 1;
  const one = textRegionAt(scan, first);
  const other = textRegionAt(scan, last);
  return one && other && one.key === other.key ? one.key : undefined;
}

async function parseThreadSource(source: string): Promise<ThreadSource> {
  const candidates = findThreadComments(source);
  if (candidates.length === 0) return { seen: [], threads: [] };
  const engine = await loadEngine();
  const { text, lineOffset } = parserText(marked(source, candidates));
  // The code blocks, diagrams and pictures are only counted when a thread block names one.
  // The body of an outer comment holds those of the inner ones.
  const codes: string[] | undefined = outermostComments(candidates).some((candidate) => candidate.body.includes("<target")) ? [] : undefined;
  const diagrams: WrittenDiagram[] | undefined = codes ? [] : undefined;
  // A raw `<svg>` block is a picture the markers of a thread without a target may wrap.
  const svg = codes || /<svg/iu.test(text) ? prepareRawSvg(text) : undefined;
  const root = engine.mystParse(svg?.text ?? text, MYST_PARSE_OPTIONS);
  if (svg) expandAsShown(root, engine, svg);
  const pictures: ShownPicture[] | undefined = codes ? [] : undefined;
  const hits = new Map<number, boolean>();
  const codesBefore = new Map<number, number>();
  const picturesBefore = new Map<number, number>();
  const diagramsBefore = new Map<number, number>();
  const found = (index: number, topLevel: boolean, ahead?: () => number): void => {
    if (index >= candidates.length) return;
    hits.set(index, topLevel);
    codesBefore.set(candidates[index]!.start, codes?.length ?? 0);
    diagramsBefore.set(candidates[index]!.start, diagrams?.length ?? 0);
    picturesBefore.set(candidates[index]!.start, (pictures?.length ?? 0) + (pictures && ahead ? ahead() : 0));
  };
  const around: Walk["around"] = [];
  noteWrapped(root, around, true);
  for (const child of root.children ?? []) walk(child, root, { engine, found, codes, diagrams, around, pictures, line: 0, lineOffset }, 0, true);
  const seen = [...hits]
    .sort((left, right) => left[0] - right[0])
    .map(([index, topLevel]) => ({ ...candidates[index]!, topLevel }));
  const threads = readThreads(source, seen);
  if (codes) findTargets(threads, codes, codesBefore);
  if (diagrams) findElements(threads, diagrams, diagramsBefore);
  if (pictures) findPictures(threads, pictures, picturesBefore);
  findRetargetable(source, threads, candidates, around);
  findLonePictures(threads, candidates, around);
  findLoneDiagrams(threads, candidates, around);
  return { seen, threads };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-066
/** The counted pictures of `source`, in the order of the parsed tree (footnotes last). */
export async function readShownPictures(source: string): Promise<ShownPicture[]> {
  const engine = await loadEngine();
  const { text, lineOffset } = parserText(source);
  const svg = prepareRawSvg(text);
  const root = engine.mystParse(svg.text, MYST_PARSE_OPTIONS);
  expandAsShown(root, engine, svg);
  const pictures: ShownPicture[] = [];
  const context: Walk = { engine, found: () => undefined, around: [], pictures, line: 0, lineOffset };
  for (const child of root.children ?? []) walk(child, root, context, 0, true);
  return pictures;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * The diagrams of `source`, in page order, with the lines of their block and node. `asShown` adds
 * those of the cards, grids and tab sets, which the parser keeps as text: their line is the block's.
 */
export async function readWrittenDiagrams(source: string, asShown = false): Promise<WrittenDiagram[]> {
  const engine = await loadEngine();
  const { text, lineOffset } = parserText(source);
  const svg = asShown ? prepareRawSvg(text) : undefined;
  const root = engine.mystParse(svg?.text ?? text, MYST_PARSE_OPTIONS);
  if (svg) expandAsShown(root, engine, svg);
  const diagrams: WrittenDiagram[] = [];
  const context: Walk = { engine, found: () => undefined, around: [], diagrams, line: 0, lineOffset };
  for (const child of root.children ?? []) walk(child, root, context, 0, true);
  return diagrams;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/** The bare addresses of the text of `source`, as the page shows them. */
export async function shownUrls(source: string): Promise<Set<string>> {
  const engine = await loadEngine();
  const found = new Set<string>();
  const visit = (node: MystNode, depth: number): void => {
    if (node.type === "text") for (const url of bareAddresses(node.value ?? "")) found.add(url.text);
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
