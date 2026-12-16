/**
 * Context tags (`<example>` ... `</example>` on their own lines): the tree passes that group the
 * blocks between a tag pair into an admonition, and keep an unknown or unsupported tag as text.
 */

import { html as parse5Html } from "parse5";

import { offsetNodeLines } from "./mystBlockTransforms";
import { MYST_PARSE_OPTIONS, type MystEngine } from "./mystEngine";
import { expandGithubAlertsWithLines, mapAlertSourceLines } from "./mystGithubAlerts";
import type { MystNode } from "./mystNode";

interface ContextTagBoundary {
  kind: "open" | "close" | "unsupported";
  name?: string;
}

const HTML_TAG_NAMES = new Set(Object.values(parse5Html.TAG_NAMES).map((name) => name.toLowerCase()));
const CONTEXT_TAG_NAME = "[a-z][a-z0-9_-]*";
const CONTEXT_TAG_OPEN = new RegExp(`^<(${CONTEXT_TAG_NAME})>$`, "u");
const CONTEXT_TAG_CLOSE = new RegExp(`^</(${CONTEXT_TAG_NAME})>$`, "u");
const UNSUPPORTED_CONTEXT_TAG = new RegExp(
  `^</?(${CONTEXT_TAG_NAME})(?:\\s+[^>]*|\\s*/|/)>$`,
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

function findContextTagClose(
  children: MystNode[],
  openingIndex: number,
  name: string,
): number | undefined {
  const stack = [name];
  for (let index = openingIndex + 1; index < children.length; index += 1) {
    const boundary = contextTagBoundary(children[index]);
    if (!boundary || boundary.kind === "unsupported" || !boundary.name) {
      continue;
    }
    if (boundary.kind === "open") {
      stack.push(boundary.name);
      continue;
    }
    if (stack.at(-1) !== boundary.name) {
      return undefined;
    }
    stack.pop();
    if (stack.length === 0) {
      return index;
    }
  }
  return undefined;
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

function groupContextTagChildren(children: MystNode[]): MystNode[] {
  const grouped: MystNode[] = [];
  for (let index = 0; index < children.length; index += 1) {
    const boundary = contextTagBoundary(children[index]);
    if (boundary?.kind === "open" && boundary.name) {
      const closingIndex = findContextTagClose(children, index, boundary.name);
      if (closingIndex !== undefined) {
        grouped.push(createContextAdmonition(
          children[index],
          children[closingIndex],
          groupContextTagChildren(children.slice(index + 1, closingIndex)),
        ));
        index = closingIndex;
        continue;
      }
    }
    grouped.push(
      boundary?.kind === "close" || boundary?.kind === "unsupported"
        ? literalizeContextTag(children[index])
        : boundary?.kind === "open" ? literalizeContextTag(children[index]) : children[index],
    );
  }
  return grouped;
}

/**
 * How many context tag levels one HTML block is split into. The page sanitizer cuts content nested
 * deeper than 256 levels anyway (SwRS-MDOKFSTUDIO-TRUST-009), so a deeper split is never shown; the
 * bound keeps a crafted block from being re-parsed once per level without end.
 */
const MAX_CONTEXT_TAG_SPLIT_DEPTH = 256;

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
  const body = mystParse(expanded.text, MYST_PARSE_OPTIONS);
  // The body's lines count from the line after the opening tag, as in the raw block.
  mapAlertSourceLines(body, expanded);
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
