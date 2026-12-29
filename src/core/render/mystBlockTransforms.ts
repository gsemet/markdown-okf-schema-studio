/**
 * Block-level tree passes of the MyST renderer: figure captions and caption-less references, raw
 * `<details>` and `<kbd>` HTML, version admonitions, bare block images, and the source line shift
 * of a document that starts with frontmatter.
 */

import { parseFragment } from "parse5";

import { unmapBlocksUnder } from "./mystBoxLines";
import { MYST_PARSE_OPTIONS, type MystEngine } from "./mystEngine";
import { MAX_TREE_DEPTH, mergeProperties, type MystNode, type RawHtmlNode } from "./mystNode";

/** Applies to a tree parsed by a pass what the earlier passes did to the document's tree. */
type ConvertParsed = (root: MystNode) => void;

const VERSION_ADMONITION_TITLES: Record<string, string> = {
  versionadded: "Added in version",
  versionchanged: "Changed in version",
  deprecated: "Deprecated since version",
};

// @implements_req SwRS-MDOKFSTUDIO-MYST-009
/** Turns the trailing paragraph the MyST writer leaves in a figure into its caption. */
export function normalizeFigureCaptions(node: MystNode): void {
  if (node.type === "container" && node.kind === "figure" && node.children) {
    const hasCaption = node.children.some((child) => child.type === "caption");
    const paragraphIndex = node.children.findIndex((child) => child.type === "paragraph");
    if (!hasCaption && paragraphIndex >= 0) {
      const paragraph = node.children[paragraphIndex];
      node.children = [
        ...node.children.slice(0, paragraphIndex),
        { type: "caption", children: [paragraph] },
        ...node.children.slice(paragraphIndex + 1),
      ];
    }
  }
  for (const child of node.children ?? []) {
    normalizeFigureCaptions(child);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/**
 * The quote that `{epigraph}`, `{pull-quote}` and `{blockquote}` render has no position of its own:
 * it takes the one of its directive, so it is mapped from the opening to the closing fence and holds
 * the blank runs between its paragraphs.
 */
export function mapQuoteDirectives(node: MystNode): void {
  if (node.type === "mystDirective" && node.position?.start?.line !== undefined && node.position.end?.line !== undefined) {
    for (const container of node.children ?? []) {
      // @implements_req SwRS-MDOKFSTUDIO-MYST-027
      // A `{dropdown}` yields a bare `details` node: it takes the range of its directive.
      if (container.type === "details" && container.position === undefined) container.position = node.position;
      if (container.type !== "container" || container.kind !== "quote") continue;
      for (const quote of container.children ?? []) {
        if (quote.type === "blockquote" && quote.position === undefined) quote.position = node.position;
      }
    }
  }
  for (const child of node.children ?? []) {
    mapQuoteDirectives(child);
  }
}

function collectCaptionlessTargets(node: MystNode, targets: Set<string>): void {
  if (
    node.type === "container"
    && (node.kind === "figure" || node.kind === "table")
    && !node.children?.some((child) => child.type === "caption")
  ) {
    if (node.identifier) targets.add(node.identifier);
    if (node.label) targets.add(node.label);
  }
  for (const child of node.children ?? []) {
    collectCaptionlessTargets(child, targets);
  }
}

function preserveCaptionlessReferences(node: MystNode, targets: ReadonlySet<string>): void {
  if (
    node.type === "crossReference"
    && node.kind === "ref"
    && node.identifier
    && targets.has(node.identifier)
    && !node.children?.length
  ) {
    node.children = [{ type: "text", value: node.identifier }];
  }
  for (const child of node.children ?? []) {
    preserveCaptionlessReferences(child, targets);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-007
/** A reference to a caption-less figure or table shows its label instead of nothing. */
export function normalizeCaptionlessReferences(root: MystNode): void {
  const targets = new Set<string>();
  collectCaptionlessTargets(root, targets);
  preserveCaptionlessReferences(root, targets);
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-006
/**
 * A `{doc}` or `{download}` role written without a label shows its target as the link text: the
 * written path for `{doc}`, the file name for `{download}`. A role with a label is unchanged.
 */
export function labelLinkRoles(node: MystNode): void {
  if (node.type === "mystRole" && (node.name === "doc" || node.name === "download")) {
    for (const link of node.children ?? []) {
      if (link.type === "link" && link.url && !link.children?.length) {
        const text = node.name === "download" ? link.url.replace(/^.*[\\/]/u, "") || link.url : link.url;
        link.children = [{ type: "text", value: text }];
      }
    }
  }
  for (const child of node.children ?? []) {
    labelLinkRoles(child);
  }
}

const RAW_DETAILS_HEAD = /^<details((?:\s+open(?:=(?:""|"open"))?)?)\s*>\s*(?:<summary>([^<]*)<\/summary>\s*)?$/iu;
const RAW_DETAILS_WHOLE = /^<details((?:\s+open(?:=(?:""|"open"))?)?)\s*>\s*(?!\s)(?:<summary>([^<]*)<\/summary>)?([\s\S]*?)<\/details>\s*$/iu;

/** The Markdown inside a `<details>` element written in one HTML block, else `undefined`. */
export function rawDetailsBody(value: string): string | undefined {
  const body = RAW_DETAILS_WHOLE.exec(value.trim())?.[3];
  return body === undefined || /<details/iu.test(body) ? undefined : body.trim();
}

const DETAILS_CLOSE = /^<\/details>$/iu;
const KBD_OPEN = /^<kbd>$/iu;
const KBD_CLOSE = /^<\/kbd>$/iu;
const SPAN_OPEN = /^<span(?:\s[^<>]*)?>$/iu;
const SPAN_CLOSE = /^<\/span>$/iu;

/** The tag of each sibling that is raw HTML, else "". */
const rawTags = (siblings: readonly MystNode[]): string[] =>
  siblings.map((node) => node.type === "html" ? (node.value ?? "").trim() : "");

/** Adds to `closes` the block that closes each opening one, elements of the same kind nested: one pass. */
function pairNested(tags: readonly string[], opening: RegExp, closing: RegExp, closes: Map<number, number>): Map<number, number> {
  const open: number[] = [];
  tags.forEach((tag, index) => {
    if (opening.test(tag)) {
      open.push(index);
    } else if (closing.test(tag)) {
      const head = open.pop();
      if (head !== undefined) closes.set(head, index);
    }
  });
  return closes;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-012
/**
 * For each `<details>` head block among `siblings` that is closed: the index of the `</details>`
 * block that closes it, by the index of the head block.
 */
export function detailsCloses(siblings: readonly MystNode[]): Map<number, number> {
  return pairNested(rawTags(siblings), RAW_DETAILS_HEAD, DETAILS_CLOSE, new Map());
}

/**
 * The block that closes each `<details>` head, `<span>` and `<kbd>` among `siblings`, by the index
 * of the opening block. `<kbd>` does not nest: it closes at the next `</kbd>`.
 */
function closingTags(siblings: readonly MystNode[]): Map<number, number> {
  const tags = rawTags(siblings);
  const closes = pairNested(tags, SPAN_OPEN, SPAN_CLOSE, detailsCloses(siblings));
  let keys: number[] = [];
  tags.forEach((tag, index) => {
    if (KBD_OPEN.test(tag)) {
      keys.push(index);
    } else if (KBD_CLOSE.test(tag)) {
      for (const key of keys) closes.set(key, index);
      keys = [];
    }
  });
  return closes;
}

/** The pairs of a sibling list, seen from a part of it that starts `offset` blocks into it. */
interface HandedPairs {
  closes: ReadonlyMap<number, number>;
  offset: number;
}

function rawDetailsNode(
  open: boolean,
  summary: string | undefined,
  body: MystNode[],
  position: MystNode["position"],
): MystNode {
  const summaryText = (summary ?? "").trim() || "Details";
  const node: MystNode = {
    type: "rawDetails",
    position,
    children: [
      { type: "rawSummary", data: { hName: "summary" }, children: [{ type: "text", value: summaryText }] },
      ...body,
    ],
  };
  node.data = { hName: "details", hProperties: open ? { open: true } : {} };
  return node;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-012
/**
 * Renders the raw HTML a Markdown author writes for a collapsible section and a keyboard key.
 * `<details>` (optionally `open`, with a plain `<summary>`) becomes a details element: either a
 * head block, the Markdown between, and a closing `</details>` block (the form the edition
 * palette writes), or one block holding all of it. `<kbd>` without attributes wraps the inline
 * content up to its `</kbd>`. `<span style="…">` keeps its style for the sanitizer, which retains
 * only restricted colours. Any other raw HTML stays dropped, as before.
 */
export function normalizeRawDetailsAndKbd(
  node: MystNode,
  mystParse: MystEngine["mystParse"],
  convertParsed: ConvertParsed,
): void {
  wrapRawElements(node, mystParse, convertParsed, undefined);
}

/**
 * {@link normalizeRawDetailsAndKbd} of one node. The content of a wrapper is a part of the list it
 * was cut from: its closing tags are those already paired there (`handed`), not paired again.
 */
function wrapRawElements(
  node: MystNode,
  mystParse: MystEngine["mystParse"],
  convertParsed: ConvertParsed,
  handed: HandedPairs | undefined,
  depth = 0,
): void {
  // Pairs across sibling blocks nest one level per pair: past the depth the tree keeps, they stay apart.
  if (!node.children || depth >= MAX_TREE_DEPTH) {
    return;
  }
  const source = node.children;
  const { closes, offset } = handed ?? { closes: closingTags(source), offset: 0 };
  // The index in `source` of the block that closes the one at `at`; a close past its end is none.
  const closeOf = (at: number): number => {
    const close = closes.get(offset + at);
    return close !== undefined && close - offset < source.length ? close - offset : -1;
  };
  const output: MystNode[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const child = source[index];
    const value = child.type === "html" ? (child.value ?? "").trim() : "";
    const head = RAW_DETAILS_HEAD.exec(value);
    if (head) {
      const close = closeOf(index);
      if (close !== -1) {
        const body = source.slice(index + 1, close);
        const closeEnd = source[close].position?.end;
        const wrapper = rawDetailsNode(head[1] !== "", head[2], body, {
          ...(child.position?.start ? { start: { ...child.position.start } } : {}),
          ...(closeEnd ? { end: { ...closeEnd } } : {}),
        });
        // Its first child is the summary: the body starts at its second one.
        wrapRawElements(wrapper, mystParse, convertParsed, { closes, offset: offset + index }, depth + 1);
        // The blocks between two tag lines stay blocks of the document (`tagLines`, for `markPictureLines`).
        wrapper.data = { ...wrapper.data, tagLines: true };
        output.push(wrapper);
        index = close;
        continue;
      }
    }
    const whole = RAW_DETAILS_WHOLE.exec(value);
    if (whole && !/<details/iu.test(whole[3])) {
      const body = mystParse(whole[3].trim(), MYST_PARSE_OPTIONS);
      const line = child.position?.start?.line;
      if (line !== undefined) {
        offsetNodeLines(body, line);
      }
      convertParsed(body);
      output.push(rawDetailsNode(whole[1] !== "", whole[2], body.children ?? [], child.position));
      continue;
    }
    if (KBD_OPEN.test(value)) {
      const close = closeOf(index);
      if (close !== -1) {
        const key: MystNode = {
          type: "rawKbd",
          data: { hName: "kbd" },
          children: source.slice(index + 1, close),
        };
        output.push(key);
        index = close;
        continue;
      }
    }
    const colourSpan = /^<span\s+style\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>$/iu.exec(value);
    if (colourSpan) {
      const close = closeOf(index);
      if (close !== -1) {
        // The sanitizer keeps only restricted colours from the style (data-okf-color/-background).
        const colours: MystNode = {
          type: "rawColourSpan",
          data: { hName: "span", hProperties: { style: colourSpan[1] ?? colourSpan[2] ?? "" }, tagLines: true },
          children: source.slice(index + 1, close),
        };
        wrapRawElements(colours, mystParse, convertParsed, { closes, offset: offset + index + 1 }, depth + 1);
        output.push(colours);
        index = close;
        continue;
      }
    }
    wrapRawElements(child, mystParse, convertParsed, undefined, depth + 1);
    output.push(child);
  }
  node.children = output;
}

/** Shifts every source line of a subtree by `offset` (a fragment parsed on its own). */
export function offsetNodeLines(node: MystNode, offset: number): void {
  if (node.position?.start?.line !== undefined) {
    node.position.start.line += offset;
  }
  if (node.position?.end?.line !== undefined) {
    node.position.end.line += offset;
  }
  for (const child of node.children ?? []) {
    offsetNodeLines(child, offset);
  }
}

/**
 * The lines before the body of a directive: where its value stands, line for line, between the
 * directive's first and last lines. The parser strips the blank lines around the value and rewrites
 * some option lines; undefined when the value stands nowhere as written.
 */
function bodyLineOffset(node: MystNode, sourceLines: readonly string[]): number | undefined {
  const start = node.position?.start?.line;
  const end = node.position?.end?.line;
  if (start === undefined || end === undefined || node.data?.included === true) return undefined;
  const body = (node.value ?? "").split(/\r\n|\r|\n/u).map((line) => line.trim());
  const stands = (offset: number): boolean => body.every((line, index) => {
    const source = sourceLines[offset + index] ?? "";
    return line === "" ? /^[ \t>]*$/u.test(source) : source.trimEnd().endsWith(line);
  });
  for (let offset = start; offset + body.length <= end; offset += 1) {
    if (stands(offset)) return offset;
  }
  return undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-003
/**
 * Renders `{versionadded}`, `{versionchanged}` and `{deprecated}` as admonitions titled with the
 * version, their body parsed. A body whose source lines cannot be found maps no block.
 */
export function expandVersionAdmonitions(
  node: MystNode,
  mystParse: MystEngine["mystParse"],
  sourceLines: readonly string[],
  convertParsed: ConvertParsed,
): void {
  for (const child of node.children ?? []) {
    const name = child.name?.toLowerCase();
    const title = name ? VERSION_ADMONITION_TITLES[name] : undefined;
    if (child.type === "mystDirective" && name && title) {
      const body = mystParse(child.value ?? "", MYST_PARSE_OPTIONS);
      const offset = bodyLineOffset(child, sourceLines);
      offsetNodeLines(body, offset ?? child.position?.start?.line ?? 0);
      convertParsed(body);
      if (offset === undefined) unmapBlocksUnder(body);
      child.type = "admonition";
      child.kind = name;
      child.class = name;
      child.children = body.children ?? [];
      const version = child.args?.trim();
      child.children.unshift({
        type: "admonitionTitle",
        children: [{
          type: "text",
          value: `${title}${version ? ` ${version}` : ""}`,
        }],
      });
    }
    expandVersionAdmonitions(child, mystParse, sourceLines, convertParsed);
  }
}

/** The image node of a value holding only `<img …>` (optionally inside `<p>`), else undefined. */
function rawImageNode(value: string): MystNode | undefined {
  const match = /^\s*(?:<p(?:\s[^>]*)?>\s*)?(<img\s[^>]*>)\s*(?:<\/p>\s*)?$/iu.exec(value);
  if (!match) return undefined;
  const fragment = parseFragment(match[1]) as unknown as RawHtmlNode;
  const element = (fragment.childNodes ?? []).find((child) => child.tagName?.toLowerCase() === "img");
  const attr = (name: string): string | undefined =>
    element?.attrs?.find((candidate) => candidate.name.toLowerCase() === name)?.value;
  const src = attr("src")?.trim();
  if (!src) return undefined;
  const title = attr("title");
  return { type: "image", url: src, alt: attr("alt") ?? "", ...(title ? { title } : {}) } as MystNode;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-002
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-003
// @implements_req SwRS-MDOKFSTUDIO-EDIT-005
/**
 * MyST lifts a paragraph that holds only an image to a bare block-level image (as does an `{image}`
 * directive), which would render as an unmapped `<img>`; wrapping it back keeps its source lines for editing and insertion.
 */
export function wrapBareBlockImages(root: MystNode): void {
  // The paragraph of an included block stays flagged as included.
  const wrap = (image: MystNode, { position, data }: MystNode): MystNode =>
    ({ type: "paragraph", position, ...(data?.included === true ? { data: { included: true } } : {}), children: [image] });
  root.children = root.children?.map((child): MystNode => {
    if (child.type === "image" && child.position) {
      return wrap(child, child);
    }
    // A raw `<img …>` block is dropped by the HTML writer; it becomes a regular image block.
    const rawImage = child.type === "html" && child.position ? rawImageNode(child.value ?? "") : undefined;
    if (rawImage) {
      return wrap(rawImage, child);
    }
    // An `{image}` directive holds a position-less image; it takes the directive's line range.
    if (child.type === "mystDirective" && child.name === "image" && child.position
      && child.children?.length === 1 && child.children[0].type === "image") {
      child.children = [wrap(child.children[0], child)];
    }
    return child;
  });
}

/** A node the page shows as a picture: an image, a drawn SVG picture or an HTML `<img>`. */
const isPicture = (node: MystNode): boolean => node.type === "image" || node.type === "svgPicture"
  || (node.type === "rawHtmlElement" && node.data?.hName === "img");

function markPictures(node: MystNode, lines: Record<string, number>): void {
  // A footnote picture is anchored by `data-okf-footnote-line`: its definition does not say where it is.
  if (node.data?.included === true || node.type === "footnoteDefinition") return;
  if (isPicture(node)) mergeProperties(node, lines);
  else for (const child of node.children ?? []) markPictures(child, lines);
}

const writtenLine = (node: MystNode): unknown =>
  (node.data?.hProperties as Record<string, unknown> | undefined)?.["data-line"];

/** Whether the one element a block's wrappers hold says the block's `line`: the page reads it from there. */
function wrapsLine(node: MystNode, line: number): boolean {
  const only = node.children?.length === 1 ? node.children[0]! : undefined;
  return only !== undefined && (writtenLine(only) === undefined ? wrapsLine(only, line) : writtenLine(only) === line);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-066
/**
 * Gives each picture of a block that is no mapped block of the page the lines of that block, in
 * page-only attributes (never `data-line`): a frame comment on that picture is sent with them, as the
 * lines under it may not say the line the host counts it by. The blocks are those the host counts
 * pictures by (core/comments/inFileSource.ts): the root's, those of a `+++` section and those between
 * two tag lines (`<details>`, `<span style>`).
 */
export function markPictureLines(parent: MystNode): void {
  for (const node of parent.children ?? []) {
    if (node.type === "block" || node.data?.tagLines === true) {
      markPictureLines(node);
      continue;
    }
    const start = node.position?.start?.line;
    if (start === undefined || writtenLine(node) !== undefined || wrapsLine(node, start) || node.type === "svgPicture") {
      continue;
    }
    markPictures(node, {
      "data-okf-picture-line": start,
      "data-okf-picture-end-line": Math.max(start, node.position?.end?.line ?? start),
    });
  }
}

/** Shifts the source lines of the tree by the lines of frontmatter removed before parsing. */
export function shiftSourcePositions(node: MystNode, lineOffset: number): void {
  if (lineOffset === 0) return;
  if (node.position?.start?.line !== undefined) {
    node.position.start.line += lineOffset;
  }
  if (node.position?.end?.line !== undefined) {
    node.position.end.line += lineOffset;
  }
  for (const child of node.children ?? []) {
    shiftSourcePositions(child, lineOffset);
  }
}
