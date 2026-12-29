/**
 * The fences left open in the middle of a document. Markdown runs an unclosed fence to the end of
 * the file, so the heading and every section after it would become the body of that directive (or
 * code block) and vanish from the preview. When a heading falls inside the unclosed part, the
 * opening line is shown as a code block of its own, with a warning, and the lines after it are
 * parsed again as ordinary document content. The source is never changed. Pure module: no host
 * API, no DOM, no Node built-ins.
 *
 * The lines after an opening line are read in pieces, each up to the next line that opens a fence
 * left open, in a loop: the text parsed grows with the document and the call stack does not grow
 * with the number of open fences. Both stay bounded whatever the lines hold (see the limits below).
 */

import type { RenderDiagnostic } from "./mystTypes";
import type { MystNode } from "./mystNode";
import { textifyNestedBlockBreaks } from "./mystNestedBlockBreaks";
import { ATX_HEADING, scanOpenRegion, type OpenRegion } from "./mystOpenRegion";

/** The nodes a fence produces: a directive (backticks or colons) or a plain code block. */
const FENCE_NODE_TYPES = new Set(["mystDirective", "code"]);
const OPENING_FENCE = /^[\s>]*(`{3,}|:{3,}|~{3,})/u;
const BLANK_LINE = /^[ \t]*$/u;

// The limits of one pass. Past one of them, a fence stays as the parser reads it.
/** How deep the lines read again are themselves read again: this bounds the call stack. */
const MAX_REREAD_DEPTH = 16;
/** The lines read in pieces, at most: so many times those of the document, plus a floor. */
const READ_FACTOR = 32;
const READ_FLOOR = 1_000;
/**
 * The lines read whole again for what a piece cut short cannot show: whole reads stop once they
 * passed this many, so the last one may go past it, by less than the document.
 */
const WHOLE_READ_LINES = 20_000;

/** The context of one pass, with what it may still read. */
interface Pass extends UnclosedFenceContext {
  readonly left: { lines: number; whole: number };
}

/** What the pass reads: both texts of the document, line for line, and how to parse a fragment. */
export interface UnclosedFenceContext {
  /** The document as written (frontmatter included), for the raw line shown to the author. */
  readonly sourceLines: readonly string[];
  /** The text the parser read (frontmatter removed): the rest is parsed again from here. */
  readonly parsedLines: readonly string[];
  /** Lines of frontmatter removed before parsing. */
  readonly lineOffset: number;
  readonly parse: (text: string) => MystNode;
  readonly diagnostics: RenderDiagnostic[];
  /**
   * The line of the document a line of the tree stands for, when the source passes changed the
   * number of lines (GitHub alerts); the tree's lines are mapped to the document's later.
   */
  readonly sourceLine?: (line: number) => number;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-029
/**
 * Replaces every fence of `root` that has no closing line and swallows a heading by its opening
 * line as a code block, followed by the nodes of the lines it had swallowed.
 */
export function splitUnclosedFences(root: MystNode, context: UnclosedFenceContext): void {
  const lines = READ_FACTOR * context.parsedLines.length + READ_FLOOR;
  visit(root, { ...context, left: { lines, whole: WHOLE_READ_LINES } }, 0);
}

/**
 * Splits the fences below `parent`. The recursion goes down the tree, which is capped, and into the
 * lines read again, `depth` times at most.
 */
function visit(parent: MystNode, pass: Pass, depth: number): void {
  const children = parent.children;
  if (!children) {
    return;
  }
  const result: MystNode[] = [];
  let split = false;
  for (const child of children) {
    const span = depth < MAX_REREAD_DEPTH && pass.left.lines > 0 ? unclosedSpan(child, pass) : undefined;
    if (!span) {
      visit(child, pass, depth);
      result.push(child);
      continue;
    }
    split = true;
    result.push(openingBlock(child, span.start, pass));
    for (const node of reparse(span, parent.type === "block", pass, depth + 1)) result.push(node);
  }
  if (split) parent.children = result;
}

/** The warning of an open fence and the code block that stands for its opening line. */
function openingBlock(node: MystNode, line: number, context: UnclosedFenceContext): MystNode {
  context.diagnostics.push({
    code: "unclosed-fence",
    severity: "warning",
    line: context.sourceLine?.(line) ?? line,
    message: "Unclosed fence: the closing fence is missing, so only this line is shown as written.",
  });
  return rawOpening(node, line, context);
}

/** The lines of an unclosed fence that swallows a heading, else undefined. */
function unclosedSpan(node: MystNode, context: UnclosedFenceContext): { start: number; end: number } | undefined {
  const start = node.position?.start?.line;
  const end = node.position?.end?.line;
  if (start === undefined || end === undefined || !leftOpen(node, start, end, context)) {
    return undefined;
  }
  for (let line = start + 1; line <= end; line += 1) {
    if (ATX_HEADING.test(parsedLine(context, line) ?? "")) {
      return { start, end };
    }
  }
  return undefined;
}

/** True when the fence `node`, from line `start` to line `end`, has no closing line there. */
function leftOpen(node: MystNode, start: number, end: number, context: UnclosedFenceContext): boolean {
  if (!FENCE_NODE_TYPES.has(node.type) || end <= start) {
    return false;
  }
  const opening = parsedLine(context, start);
  const fence = opening === undefined ? undefined : OPENING_FENCE.exec(opening)?.[1];
  const last = parsedLine(context, end);
  return fence !== undefined && last !== undefined && !closes(last, fence);
}

/** True when `line`, after its quote markers and indentation, closes a fence opened with `fence`. */
export function closes(line: string, fence: string): boolean {
  const trimmed = line.replace(/^[\s>]+/u, "").trimEnd();
  return trimmed.length >= fence.length && [...trimmed].every((char) => char === fence[0]);
}

function parsedLine(context: UnclosedFenceContext, line: number): string | undefined {
  return context.parsedLines[line - 1 - context.lineOffset];
}

/**
 * The nodes of the lines `start + 1` to `end`, with their lines in the document's numbering and
 * every fence left open among them split. `inBlock` is true when they land in a `+++` block.
 */
function reparse(
  { start, end }: { start: number; end: number },
  inBlock: boolean,
  pass: Pass,
  depth: number,
): MystNode[] {
  const region = scanOpenRegion((line) => parsedLine(pass, line) ?? "", start, end);
  const result: MystNode[] = [];
  /** Where the next piece goes: the result, then the `+++` block that held the last open fence. */
  let target = result;
  /** The footnotes of each piece stand after the nodes of the pieces that follow it. */
  const notes: Array<[MystNode[], MystNode[]]> = [];
  let cursor = start;
  /** Where the lines left to read end. */
  let last = end;
  /** Lines of the last piece that showed no open fence, 0 after one was found. */
  let rejected = 0;
  /** True when the next piece is all the lines left. */
  let whole = false;
  for (;;) {
    // With nothing left to read in pieces, the lines left are read once, as the parser reads them.
    const spent = pass.left.lines <= 0;
    const cut = spent || whole ? last : Math.min(region.nextCut(cursor, rejected), last);
    if (!whole) pass.left.lines -= cut - cursor;
    const fragment = parsePiece(region, cursor, cut, cut < last, pass);
    // A block inside a block is read as content anyway (see `textifyNestedBlockBreaks`): flat at once.
    if (inBlock) flattenBlocks(fragment);
    // An empty last line is the line break that ends the text: a fence left open ends before it.
    const runsTo = cut < last && BLANK_LINE.test(parsedLine(pass, last) ?? "") ? last - 1 : last;
    const found = spent ? undefined : openFence(fragment, region, cut < last ? runsTo : undefined, pass);
    if (!found && cut < last) {
      rejected = cut - cursor;
      continue;
    }
    if (found && cut < last && readsFurther(region, cursor, found, pass) && pass.left.whole > 0) {
      pass.left.whole -= last - cursor;
      whole = true;
      continue;
    }
    if (found) {
      found.nodes.pop();
      // The nodes at the root of the piece move to `target`: its footnotes follow them there.
      if (found.notes.length > 0) notes.push([found.nodes === fragment.children ? target : found.nodes, found.notes]);
    }
    visit(fragment, pass, depth);
    for (const node of fragment.children ?? []) target.push(node);
    if (!found) break;
    if (found.nodes !== fragment.children) {
      target = found.nodes;
      inBlock = true;
    }
    cursor = found.line;
    last = found.end;
    rejected = 0;
    whole = false;
    target.push(openingBlock(found.node, cursor, pass));
  }
  for (let index = notes.length - 1; index >= 0; index -= 1) {
    const [nodes, footnotes] = notes[index]!;
    for (const node of footnotes) nodes.push(node);
  }
  return result;
}

/**
 * True when what stands before the open fence may read differently with the lines after it: a
 * directive is read with its body, so its definitions serve the text before it, and options in a
 * YAML block decide whether it has a body.
 */
function readsFurther(
  region: OpenRegion,
  cursor: number,
  found: { node: MystNode; line: number },
  context: UnclosedFenceContext,
): boolean {
  if (found.node.type !== "mystDirective") {
    return false;
  }
  if (parsedLine(context, found.line + 1)?.trim() === "---") {
    return true;
  }
  if (region.lastDefinition <= found.line) {
    return false;
  }
  for (let line = cursor + 1; line <= found.line; line += 1) {
    if (parsedLine(context, line)?.includes("[")) return true;
  }
  return false;
}

/** The parsed lines `cursor + 1` to `cut`, followed by what a piece cut short needs to read the same. */
function parsePiece(
  region: OpenRegion,
  cursor: number,
  cut: number,
  cutShort: boolean,
  context: UnclosedFenceContext,
): MystNode {
  const lines = context.parsedLines.slice(cursor - context.lineOffset, cut - context.lineOffset);
  if (cutShort) {
    for (const line of region.closingLines(cursor, cut)) lines.push(line);
  }
  const fragment = context.parse(lines.join("\n"));
  shift(fragment, cursor);
  return fragment;
}

/**
 * The fence a piece leaves open at its top level, and the line it runs to in the whole text: it is
 * the last node but the footnotes, at the root of the piece or in its last `+++` block. `runsTo` is
 * given for a piece cut short, where the node's own end is that of the piece.
 */
function openFence(
  fragment: MystNode,
  region: OpenRegion,
  runsTo: number | undefined,
  context: UnclosedFenceContext,
): { node: MystNode; line: number; end: number; nodes: MystNode[]; notes: MystNode[] } | undefined {
  let nodes = fragment.children ?? [];
  let last = lastBeforeNotes(nodes);
  while (nodes[last]?.type === "block" && nodes[last]!.kind === undefined) {
    nodes = nodes[last]!.children ?? [];
    last = lastBeforeNotes(nodes);
  }
  const node = nodes[last];
  const line = node?.position?.start?.line;
  const end = runsTo ?? node?.position?.end?.line;
  if (!node || line === undefined || end === undefined) {
    return undefined;
  }
  if (!region.isOpen(line) || !leftOpen(node, line, end, context)) {
    return undefined;
  }
  const notes = nodes.splice(last + 1);
  return { node, line, end, nodes, notes };
}

function lastBeforeNotes(nodes: MystNode[]): number {
  let index = nodes.length - 1;
  while (index >= 0 && nodes[index]!.type === "footnoteDefinition") index -= 1;
  return index;
}

function flattenBlocks(fragment: MystNode): void {
  const holder: MystNode = { type: "paragraph", children: fragment.children ?? [] };
  textifyNestedBlockBreaks({ type: "root", children: [holder] });
  fragment.children = holder.children;
}

function shift(node: MystNode, offset: number): void {
  if (node.position?.start?.line !== undefined) {
    node.position.start.line += offset;
  }
  if (node.position?.end?.line !== undefined) {
    node.position.end.line += offset;
  }
  for (const child of node.children ?? []) {
    shift(child, offset);
  }
}

function rawOpening(node: MystNode, line: number, context: UnclosedFenceContext): MystNode {
  const text = context.sourceLines[(context.sourceLine?.(line) ?? line) - 1] ?? parsedLine(context, line) ?? "";
  return {
    type: "code",
    lang: "",
    value: text.trim(),
    position: { start: { line }, end: { line } },
    ...(node.data?.included === true ? { data: { included: true } } : {}),
  };
}
