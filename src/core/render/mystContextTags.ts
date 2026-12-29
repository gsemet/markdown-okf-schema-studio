/**
 * Context tags (`<example>` ... `</example>` on their own lines): the tree passes that group the
 * blocks between a tag pair into an admonition, and keep an unknown or unsupported tag as text.
 */

import { html as parse5Html } from "parse5";

import { offsetNodeLines } from "./mystBlockTransforms";
import { MYST_PARSE_OPTIONS, type MystEngine } from "./mystEngine";
import { expandGithubAlertsWithLines, mapAlertSourceLines } from "./mystGithubAlerts";
import { textifyNestedBlockBreaks } from "./mystNestedBlockBreaks";
import { MAX_TREE_DEPTH, type MystNode } from "./mystNode";
import { holdsElements } from "./mystRawHtml";
import { advanceFence } from "../syntax/markdownSyntax";

interface ContextTagBoundary {
  kind: "open" | "close" | "unsupported";
  name?: string;
}

const HTML_TAG_NAMES = new Set(Object.values(parse5Html.TAG_NAMES).map((name) => name.toLowerCase()));
const CONTEXT_TAG_NAME = "[a-z][a-z0-9_-]*";
const CONTEXT_TAG_OPEN = new RegExp(`^<(${CONTEXT_TAG_NAME})>$`, "u");
const CONTEXT_TAG_CLOSE = new RegExp(`^</(${CONTEXT_TAG_NAME})>$`, "u");
const UNSUPPORTED_CONTEXT_TAG = new RegExp(
  `^</?(${CONTEXT_TAG_NAME})(?:\\s[^>]*|/)>$`,
  "u",
);

/** True for a context tag opening line (`<example>`, without its leading spaces): a name that is not an HTML tag. */
export function isContextTagOpenLine(trimmed: string): boolean {
  const opening = CONTEXT_TAG_OPEN.exec(trimmed);
  return opening !== null && !HTML_TAG_NAMES.has(opening[1]);
}

function standaloneContextTagValue(node: MystNode): string | undefined {
  if (node.type === "html" && node.value !== undefined && node.value.trim() === node.value) {
    return node.value;
  }
  if (
    node.type === "paragraph"
    && node.children?.length === 1
    && node.children[0].type === "text"
    && node.children[0].value !== undefined
    && node.children[0].value.trim() === node.children[0].value
  ) {
    return node.children[0].value;
  }
  return undefined;
}

function contextTagBoundary(node: MystNode): ContextTagBoundary | undefined {
  const value = standaloneContextTagValue(node);
  if (value === undefined) {
    return undefined;
  }
  const opening = CONTEXT_TAG_OPEN.exec(value);
  if (opening) {
    if (HTML_TAG_NAMES.has(opening[1])) {
      return undefined;
    }
    return { kind: "open", name: opening[1] };
  }
  const closing = CONTEXT_TAG_CLOSE.exec(value);
  if (closing) {
    if (HTML_TAG_NAMES.has(closing[1])) {
      return undefined;
    }
    return { kind: "close", name: closing[1] };
  }
  const unsupported = UNSUPPORTED_CONTEXT_TAG.exec(value);
  return unsupported && !HTML_TAG_NAMES.has(unsupported[1]) ? { kind: "unsupported" } : undefined;
}

function literalizeContextTag(node: MystNode): MystNode {
  return {
    type: "paragraph",
    position: node.position,
    children: [{ type: "text", value: standaloneContextTagValue(node) ?? "" }],
  };
}

/**
 * The closing tag of each opening tag that has one, by index, in one reading: an opening tag has one
 * when every tag between the two is paired.
 */
function pairContextTags(boundaries: ReadonlyArray<ContextTagBoundary | undefined>): Map<number, number> {
  const closes = new Map<number, number>();
  let opened: number[] = [];
  for (const [index, boundary] of boundaries.entries()) {
    if (boundary?.kind === "open") opened.push(index);
    if (boundary?.kind !== "close") continue;
    const last = opened.pop();
    if (last !== undefined && boundaries[last]!.name === boundary.name) closes.set(last, index);
    else opened = [];
  }
  return closes;
}

const endsLine = (node: MystNode | undefined): boolean =>
  node === undefined || node.type === "break" || (node.type === "text" && /\n[ \t]*$/u.test(node.value ?? ""));
const startsLine = (node: MystNode | undefined): boolean =>
  node === undefined || node.type === "break" || (node.type === "text" && /^[ \t]*\n/u.test(node.value ?? ""));

/** The context tags that stand alone on a line of a paragraph, where the page shows nothing of them. */
function paragraphTags(node: MystNode): ContextTagBoundary[] {
  // A thread marker shows nothing: a tag with one on its line is still alone on it.
  const inline = node.type === "paragraph"
    ? (node.children ?? []).filter((child) => child.type !== "okfComment")
    : [];
  return inline.flatMap((child, index) => {
    const boundary = child.type === "html" ? contextTagBoundary(child) : undefined;
    return boundary && endsLine(inline[index - 1]) && startsLine(inline[index + 1]) ? [boundary] : [];
  });
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-005
function createContextAdmonition(
  opening: MystNode,
  closing: MystNode,
  body: MystNode[],
): MystNode {
  return {
    type: "admonition",
    kind: "admonition",
    class: "myst-context-admonition",
    icon: false,
    position: {
      ...(opening.position?.start ? { start: { ...opening.position.start } } : {}),
      ...(closing.position?.end ? { end: { ...closing.position.end } } : {}),
    },
    children: [
      {
        type: "admonitionTitle",
        position: opening.position,
        children: [{ type: "text", value: standaloneContextTagValue(opening) ?? opening.value ?? "" }],
      },
      ...body,
    ],
  };
}

// Pairs of sibling tags nest one level per pair: past the depth the tree keeps, they stay text.
// @implements_req SwRS-MDOKFSTUDIO-MYST-005
function groupContextTagChildren(children: readonly MystNode[]): MystNode[] {
  const boundaries = children.map(contextTagBoundary);
  const closes = pairContextTags(boundaries);
  const group = (start: number, end: number, depth: number): MystNode[] => {
    const grouped: MystNode[] = [];
    /** For each name, how many tags that paragraphs above opened no closing tag has taken. */
    const open = new Map<string, number>();
    /** Counts a tag; true for a closing tag that takes one of these. */
    const count = ({ kind, name = "" }: ContextTagBoundary): boolean => {
      const before = open.get(name) ?? 0;
      if (kind === "open") open.set(name, before + 1);
      if (kind !== "close" || before === 0) return false;
      open.set(name, before - 1);
      return true;
    };
    for (let index = start; index < end; index += 1) {
      const child = children[index]!;
      const boundary = boundaries[index];
      const close = depth < MAX_TREE_DEPTH ? closes.get(index) : undefined;
      if (close !== undefined) {
        grouped.push(createContextAdmonition(child, children[close]!, group(index + 1, close, depth + 1)));
        index = close;
      } else if (!boundary) {
        paragraphTags(child).forEach(count);
        grouped.push(child);
      } else if (child.type !== "html" || boundary.kind !== "close" || !count(boundary)) {
        // A counted closing tag goes, and only its own node: its opening tag shows nothing either.
        grouped.push(literalizeContextTag(child));
      }
    }
    return grouped;
  };
  return group(0, children.length, 0);
}

/**
 * How many context tag levels one HTML block is split into. The page sanitizer cuts content nested
 * deeper than 256 levels anyway (SwRS-MDOKFSTUDIO-TRUST-009), so a deeper split is never shown; the
 * bound keeps a crafted block from being re-parsed once per level without end.
 */
const MAX_CONTEXT_TAG_SPLIT_DEPTH = 256;

/**
 * Parses lines taken out of an HTML block. They are the middle of a document, not a document: a
 * leading `---` is no front matter (which would hide the lines after it), and a `+++` line, which
 * the HTML writer refuses inside a panel, is text.
 */
function parseInnerLines(text: string, mystParse: MystEngine["mystParse"]): MystNode {
  // Front matter opens on the first line only.
  const above = text.startsWith("---") ? 1 : 0;
  const body = mystParse("\n".repeat(above) + text, MYST_PARSE_OPTIONS);
  if (above > 0) offsetNodeLines(body, -above);
  textifyNestedBlockBreaks({ type: "root", children: [body] });
  return body;
}

/** True when `first` opens the context tag that `last` closes. */
function isContextTagPair(first: string, last: string): boolean {
  const opening = contextTagBoundary({ type: "html", value: first });
  const closing = contextTagBoundary({ type: "html", value: last });
  return opening?.kind === "open" && closing?.kind === "close" && opening.name === closing.name;
}

/** An opening tag line that starts an HTML block for the parser, whose tag names hold no `_`. */
const HTML_BLOCK_OPEN = /^<[a-z][a-z0-9-]*>$/u;

/** A line the parser does not keep as written in an HTML block: it ends the block, or is rewritten. */
const NOT_VERBATIM = /^[ \t]*$|[\r\0]/u;

/**
 * How many of the tag pairs around `lines` one parse splits (at least the outer one). The lines
 * inside a pair parse to one HTML block that holds them as written when they start with the tag of
 * the next pair, none of them ends or changes the block and no GitHub alert is rewritten. Parsing
 * them would only give them back, so only the lines inside the last of these pairs are parsed.
 */
function contextTagLevels(lines: readonly string[], depth: number): number {
  const inside = lines.slice(1, -1);
  if (inside.some((line) => NOT_VERBATIM.test(line)) || expandGithubAlertsWithLines(inside.join("\n")).sourceLines) {
    return 1;
  }
  let levels = 1;
  while (
    depth + levels < MAX_CONTEXT_TAG_SPLIT_DEPTH
    && lines.length - 2 * levels >= 3
    && HTML_BLOCK_OPEN.test(lines[levels])
    && isContextTagPair(lines[levels], lines[lines.length - 1 - levels])
  ) {
    levels += 1;
  }
  return levels;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-005
// @implements_req SwRS-MDOKFSTUDIO-MYST-005
function splitGroupedContextTagHtml(
  node: MystNode,
  mystParse: MystEngine["mystParse"],
  depth: number,
): MystNode[] | undefined {
  if (depth >= MAX_CONTEXT_TAG_SPLIT_DEPTH || node.type !== "html" || node.value === undefined) {
    return undefined;
  }
  const lines = node.value.split(/\r?\n/u);
  if (lines.length < 3 || !isContextTagPair(lines[0], lines[lines.length - 1])) {
    return undefined;
  }

  const sourceLine = node.position?.start?.line;
  const endLine = node.position?.end?.line
    ?? (sourceLine === undefined ? undefined : sourceLine + lines.length - 1);
  const levels = contextTagLevels(lines, depth);
  const expanded = expandGithubAlertsWithLines(lines.slice(levels, -levels).join("\n"));
  const body = parseInnerLines(expanded.text, mystParse);
  // The body's lines count from the line after the opening tag, as in the raw block.
  mapAlertSourceLines(body, expanded);
  unwrapListItemContextTags(body);
  repairGroupedContextTagHtml(body, mystParse, depth + levels);
  // Each level starts one line below the level around it and ends one line above it. The levels
  // under the outer one count from line 0 in a block with no position.
  const firstLine = sourceLine ?? 0;
  if (sourceLine !== undefined || levels > 1) {
    offsetNodeLines(body, firstLine + levels - 1);
  }
  const openings = lines.slice(0, levels).map((value, level): MystNode => ({
    type: "html",
    value,
    position: level === 0 && sourceLine === undefined ? undefined : { start: { line: firstLine + level } },
  }));
  const closings = lines.slice(-levels).map((value, index): MystNode => {
    const level = levels - 1 - index;
    const line = level === 0 ? endLine : firstLine + lines.length - 1 - level;
    return { type: "html", value, position: line === undefined ? undefined : { end: { line } } };
  });
  return openings.concat(body.children ?? [], closings);
}

/** The context tag of a line, indented up to three spaces and followed by spaces or not. */
function looseContextTag(line: string): string | undefined {
  const value = line.trim();
  return /^ {0,3}</u.test(line) && contextTagBoundary({ type: "html", value }) ? value : undefined;
}

/** True for a raw node that is a context tag line, or a raw block a context tag line starts. */
function holdsContextTags(node: MystNode): boolean {
  if (node.type !== "html" || node.value === undefined) {
    return false;
  }
  return looseContextTag(node.value.split(/\r?\n/u)[0]) !== undefined;
}

function unwrapContextTagParagraph(child: MystNode): MystNode[] {
  const held = child.type === "paragraph" ? child.children ?? [] : [];
  return held.every((node) => node.type === "html") && held.some(holdsContextTags) ? held : [child];
}

/**
 * A list item holds its tag lines inside a paragraph of raw nodes only: they take the paragraph's
 * place, where the split and the grouping of context tags find them. Run before both.
 */
// @implements_req SwRS-MDOKFSTUDIO-MYST-005
function unwrapListItemContextTags(node: MystNode): void {
  if (node.type === "listItem" && node.children) {
    node.children = node.children.flatMap(unwrapContextTagParagraph);
  }
  for (const child of node.children ?? []) {
    unwrapListItemContextTags(child);
  }
}

/**
 * Re-parses a raw HTML block the parser kept whole from an opening to a closing context tag: the
 * tag lines stay HTML and the Markdown between them is parsed (GitHub alerts included).
 */
export function repairGroupedContextTagHtml(node: MystNode, mystParse: MystEngine["mystParse"], depth = 0): void {
  if (!node.children) {
    return;
  }
  const children: MystNode[] = [];
  for (const child of node.children) {
    const replacement = splitGroupedContextTagHtml(child, mystParse, depth);
    if (replacement) {
      children.push(...replacement);
    } else {
      repairGroupedContextTagHtml(child, mystParse, depth);
      children.push(child);
    }
  }
  node.children = children;
}

/** The start of a link or footnote definition: parsed apart from the document, it would show nothing. */
const DEFINITION = /^( {0,3})\[(?=[^\]]+\]:)/u;

/** Turns the raw blocks of other tags (`<Example>`) that the page would drop, with their text, into text. */
function showDroppedHtml(node: MystNode): void {
  for (const child of node.children ?? []) {
    const dropped = child.type === "html" && /^\s*<\/?[A-Za-z][^]*\n/u.test(child.value ?? "")
      && !holdsElements(child.value) && !/<table[\s>]/iu.test(child.value ?? "");
    if (dropped) {
      child.type = "paragraph";
      child.children = [{ type: "text", value: child.value }];
      delete child.value;
    } else {
      showDroppedHtml(child);
    }
  }
}

/**
 * A raw HTML block that a context tag line starts and that no tag pair holds whole (spaces around a
 * tag, text after the closing tag, a missing closing tag): the page would drop all of it. Each tag
 * line becomes a node of its own and the lines between two of them are parsed, so none is hidden.
 * A block of more tag lines than the split bound allows is left as it is.
 *
 * The page shows the text of a block that holds an HTML element (`<br>`): the parts of such a block
 * all stay visible.
 */
function splitLooseContextTagHtml(node: MystNode, mystParse: MystEngine["mystParse"]): MystNode[] | undefined {
  if (node.type !== "html" || node.value === undefined) return undefined;
  const lines = node.value.split(/\r?\n/u);
  // An exact pair is the other split's: one it left whole lies below its depth bound.
  if (isContextTagPair(lines[0], lines[lines.length - 1]) || looseContextTag(lines[0]) === undefined) return undefined;
  if (lines.length === 1 && lines[0] === lines[0].trim()) return undefined;
  const sourceLine = node.position?.start?.line;
  const split: MystNode[] = [];
  let fence: string | undefined;
  let parsedTo = 0;
  let tags = 0;
  const shown = holdsElements(node.value);
  const parseUpTo = (end: number): void => {
    if (end <= parsedTo) return;
    const body = parseInnerLines(lines.slice(parsedTo, end).join("\n"), mystParse);
    unwrapListItemContextTags(body);
    repairGroupedContextTagHtml(body, mystParse);
    repairLooseContextTagHtml(body, mystParse);
    if (shown) showDroppedHtml(body);
    if (sourceLine !== undefined) offsetNodeLines(body, sourceLine + parsedTo - 1);
    split.push(...body.children ?? []);
  };
  for (const [index, line] of lines.entries()) {
    const inFence = fence !== undefined;
    fence = advanceFence(line, fence);
    if (inFence || fence !== undefined) continue;
    const value = looseContextTag(line);
    if (value === undefined) {
      lines[index] = line.replace(DEFINITION, "$1\\[");
      continue;
    }
    tags += 1;
    if (tags > 2 * MAX_CONTEXT_TAG_SPLIT_DEPTH) return undefined;
    parseUpTo(index);
    const at = sourceLine === undefined ? undefined : { line: sourceLine + index };
    split.push({ type: "html", value, position: at ? { start: { ...at }, end: { ...at } } : undefined });
    parsedTo = index + 1;
  }
  parseUpTo(lines.length);
  return split;
}

/** Splits the context tag blocks `repairGroupedContextTagHtml` leaves whole; run after it. */
// @implements_req SwRS-MDOKFSTUDIO-MYST-005
function repairLooseContextTagHtml(node: MystNode, mystParse: MystEngine["mystParse"]): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    const split = splitLooseContextTagHtml(child, mystParse);
    if (!split) repairLooseContextTagHtml(child, mystParse);
    return split ?? [child];
  });
}

/**
 * Splits the raw HTML blocks that hold context tag lines, in a parsed tree: each tag line becomes a
 * node of its own and the Markdown between them is parsed. `normalizeContextTagContainers` pairs them.
 */
export function splitContextTagHtml(root: MystNode, mystParse: MystEngine["mystParse"]): void {
  unwrapListItemContextTags(root);
  repairGroupedContextTagHtml(root, mystParse);
  repairLooseContextTagHtml(root, mystParse);
}

const CONTEXT_TAG_BLOCK_PARENTS = new Set([
  "root",
  "blockquote",
  "container",
  "definitionDescription",
  "definitionList",
  "listItem",
]);

/** Groups the blocks between context tag pairs into admonitions, in every block container. */
export function normalizeContextTagContainers(node: MystNode): void {
  if (node.children && CONTEXT_TAG_BLOCK_PARENTS.has(node.type)) {
    node.children = groupContextTagChildren(node.children);
  }
  for (const child of node.children ?? []) {
    normalizeContextTagContainers(child);
  }
}
