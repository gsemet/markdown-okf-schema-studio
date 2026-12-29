/**
 * The code blocks a reader can select in, found in a parse of the source the way the renderer builds
 * the page: the page counts the `pre > code` elements between the markers of a thread, this module
 * counts the same blocks of the parsed tree, so a block rank means the same code block on both sides.
 */

import { type DefaultTreeAdapterMap, parseFragment } from "parse5";

import { diagramKindOfFence } from "../render/diagramKinds";
import { walkHtml } from "../render/htmlWalk";
import { neutralizeDirectiveErrors } from "../render/mystDirectiveErrors";
import { MYST_PARSE_OPTIONS, type MystEngine } from "../render/mystEngine";
import { expandVersionAdmonitions } from "../render/mystBlockTransforms";
import { expandGrids } from "../render/mystGridToctree";
import { restoreDollarPlaceholders } from "../render/mystInlineTransforms";
import type { MystNode } from "../render/mystNode";
import { type RawSvgBlocks, restoreRawSvgBlocks } from "../render/svgPictures";
import { sanitizeSvg } from "../security/svgSanitizer";
import { lfText, NOT_DOCUMENT_CODE_ATTRIBUTES, NOT_DOCUMENT_CODE_CLASSES } from "./codeTarget";

/**
 * Applies to a parse of `svg.text` the passes of the renderer that change which code blocks the page
 * shows: grids, cards, tab sets and version admonitions hold Markdown the parser keeps as text, a
 * directive it cannot build is shown as code, and so is a raw `<svg>` that cannot be drawn.
 */
export function expandAsShown(root: MystNode, engine: MystEngine, svg: RawSvgBlocks): void {
  const lines = svg.text.split(/\r\n|\r|\n/u);
  const parse = (fragment: string): MystNode => engine.mystParse(fragment, MYST_PARSE_OPTIONS);
  restoreRawSvgBlocks(root, svg.sources, svg.token);
  expandGrids(root, parse, { lines, firstLine: 1 });
  expandVersionAdmonitions(root, engine.mystParse, lines, () => undefined);
  neutralizeDirectiveErrors(root, lines);
  restoreDollarPlaceholders(root);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-057
/** The content of `node` when the page shows it as a code block: not a diagram, not a drawn picture. */
export function shownCode(node: MystNode): string | undefined {
  if (node.type !== "code" || diagramKindOfFence(node.lang)) return undefined;
  const value = node.value ?? "";
  return node.lang?.toLowerCase() === "svg" && sanitizeSvg(value, "okf-svg-count-") ? undefined : lfText(value);
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/**
 * How many code blocks the page counts before the start marker of `threadId`, in the element of its
 * content that holds the marker; `html` is the render of the text with the markers. A comment is
 * selected before its markers exist, so the page counts its rank in that whole element, which holds
 * code the markers do not go around when it is made of several source blocks (raw HTML holding
 * Markdown, a `+++` section).
 */
export function codesBeforeMarker(html: string, threadId: string): number {
  return countBeforeMarker(html, threadId, NOT_DOCUMENT_CODE_CLASSES, ({ tag, parent }) => parent === "pre" && tag === "code");
}

/** A diagram stands inside its figure: the figure does not take it out of the document. */
const NOT_DOCUMENT_DIAGRAM_CLASSES = NOT_DOCUMENT_CODE_CLASSES.filter((name) => !name.startsWith("myst-"));

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/** How many diagrams the page counts before the start marker of `threadId`, as `codesBeforeMarker` counts code blocks. */
export function diagramsBeforeMarker(html: string, threadId: string): number {
  return countBeforeMarker(html, threadId, NOT_DOCUMENT_DIAGRAM_CLASSES, isDiagram);
}

/** A drawn diagram, from text or from a file, or the place of a file the render refused. */
const isDiagram = ({ classes, attributes }: ShownElement): boolean =>
  classes.includes("myst-diagram") || attributes.has("data-diagram-refused");

/** A diagram of the rendered document: the kind and the source it draws; a refused file has none. */
export interface ShownDiagram {
  kind?: string;
  source?: string;
}

type HtmlNode = DefaultTreeAdapterMap["node"];

const textOf = (node: HtmlNode): string => "value" in node
  ? node.value
  : ("childNodes" in node ? node.childNodes : []).map(textOf).join("");

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The diagrams between the two markers of each thread in the render `html`, in page order. */
export function diagramsByThread(html: string): Map<string, ShownDiagram[]> {
  const found = new Map<string, ShownDiagram[]>();
  const open = new Set<string>();
  walkHtml<HtmlNode, boolean>(parseFragment(html).childNodes, true, (node, counted) => {
    if (!("attrs" in node)) return undefined;
    const attributes = new Map(node.attrs.map((attribute) => [attribute.name, attribute.value]));
    const start = attributes.get("data-okf-comment-start");
    if (start !== undefined && !found.has(start)) {
      found.set(start, []);
      open.add(start);
    }
    open.delete(attributes.get("data-okf-comment-end") ?? "");
    const classes = (attributes.get("class") ?? "").split(/\s+/u);
    const ofDocument = isOfDocument(counted, classes, attributes, NOT_DOCUMENT_DIAGRAM_CLASSES);
    if (ofDocument && isDiagram({ tag: node.tagName, parent: "", classes, attributes })) {
      const kind = attributes.get("data-diagram-kind");
      const diagram = kind === undefined ? {} : { kind, source: textOf(node) };
      for (const id of open) found.get(id)!.push(diagram);
    }
    return ofDocument;
  });
  return found;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/** The text the render `html` draws from each diagram file the document itself names, by its path as written. */
export function drawnDiagramFiles(html: string): Map<string, string> {
  const found = new Map<string, string>();
  walkHtml<HtmlNode, boolean>(parseFragment(html).childNodes, true, (node, counted) => {
    if (!("attrs" in node)) return undefined;
    const attributes = new Map(node.attrs.map((attribute) => [attribute.name, attribute.value]));
    const classes = (attributes.get("class") ?? "").split(/\s+/u);
    const ofDocument = isOfDocument(counted, classes, attributes, NOT_DOCUMENT_DIAGRAM_CLASSES);
    const path = attributes.get("data-diagram-file");
    if (ofDocument && path !== undefined) found.set(path, textOf(node));
    return ofDocument;
  });
  return found;
}

/** Whether an element is part of the document: not inside what the render adds or brings from elsewhere. */
const isOfDocument = (
  counted: boolean,
  classes: readonly string[],
  attributes: ReadonlyMap<string, string>,
  outside: readonly string[],
): boolean => counted && !outside.some((name) => classes.includes(name))
  && !NOT_DOCUMENT_CODE_ATTRIBUTES.some((name) => attributes.has(name));

interface ShownElement {
  tag: string;
  parent: string;
  classes: readonly string[];
  attributes: ReadonlyMap<string, string>;
}

/**
 * The elements `counts` before the start marker of `threadId`, in the element of the content that
 * holds it; one inside an element of one of the classes `outside` is not one of the document.
 */
function countBeforeMarker(
  html: string,
  threadId: string,
  outside: readonly string[],
  counts: (element: ShownElement) => boolean,
): number {
  for (const element of parseFragment(html).childNodes) {
    let count = 0;
    let reached = false;
    walkHtml<DefaultTreeAdapterMap["node"], { parent: string; counted: boolean }>(
      [element],
      { parent: "", counted: true },
      (node, { parent, counted }) => {
        if (reached || !("attrs" in node)) return undefined;
        const attributes = new Map(node.attrs.map((attribute) => [attribute.name, attribute.value]));
        reached = attributes.get("data-okf-comment-start") === threadId;
        if (reached) return undefined;
        const classes = (attributes.get("class") ?? "").split(/\s+/u);
        const ofDocument = isOfDocument(counted, classes, attributes, outside);
        if (ofDocument && counts({ tag: node.tagName, parent, classes, attributes })) count += 1;
        return { parent: node.tagName, counted: ofDocument };
      },
    );
    if (reached) return count;
  }
  return 0;
}
