/**
 * Where a render finds the diagrams of registered kinds that name a file: a diagram directive with
 * a path, and an image link drawn as a diagram. The file read and the "diagram figures" pass both
 * ask this module, so they agree.
 */
import { splitDiagramDirective } from "./diagramDirective";
import { type DiagramKindDescriptor, diagramKindOfDirective, diagramKindOfImageUrl } from "./diagramKinds";
import type { MystNode } from "./mystNode";

/** The nodes whose content is a run of text: an image there is part of a sentence. */
const INLINE_PARENTS = new Set([
  "abbreviation", "admonitionTitle", "caption", "crossReference", "definitionTerm", "delete", "emphasis", "heading",
  "link", "linkReference", "mystRole", "smallcaps", "strong", "subscript", "summary", "superscript", "tableCell",
  "underline",
]);

/** The nodes that continue a run of text next to an image of a container without a paragraph. */
const INLINE_SIBLINGS = new Set([
  "abbreviation", "break", "cite", "crossReference", "delete", "emphasis", "footnoteReference", "imageReference",
  "inlineCode", "inlineMath", "link", "linkReference", "mystRole", "smallcaps", "strong", "subscript", "superscript",
  "underline",
]);

function isBlankText(node: MystNode): boolean {
  return node.type === "text" && !node.value?.trim();
}

function shareLine(first: MystNode, second: MystNode): boolean {
  const start = first.position?.start?.line;
  const otherStart = second.position?.start?.line;
  if (start === undefined || otherStart === undefined) return false;
  return start <= (second.position?.end?.line ?? otherStart) && otherStart <= (first.position?.end?.line ?? start);
}

/**
 * True when `image` stands alone: it is the only content of its paragraph, or it is a block of its
 * own in a container (the parser lifts a lone image out of its paragraph).
 */
export function isLoneImage(image: MystNode, parent: MystNode): boolean {
  const siblings = (parent.children ?? []).filter((child) => child !== image && !isBlankText(child));
  if (parent.type === "paragraph") return siblings.length === 0;
  if (INLINE_PARENTS.has(parent.type)) return false;
  return !siblings.some((sibling) => sibling.type === "text" || INLINE_SIBLINGS.has(sibling.type)
    || ((sibling.type === "image" || sibling.type === "html") && shareLine(sibling, image)));
}

/** A file a diagram node asks the render to read, and the kind it is read for. */
export interface DiagramFileRequest {
  readonly kind: DiagramKindDescriptor;
  /** The path as written. */
  readonly request: string;
}

/**
 * The file `node` (a child of `parent`) names: a diagram directive with a path and no inline
 * source, or a diagram image link that is drawn (one that stands alone).
 */
export function diagramFileRequest(node: MystNode, parent: MystNode): DiagramFileRequest | undefined {
  if (node.type === "mystDirective") {
    const kind = diagramKindOfDirective(node.name);
    if (!kind) return undefined;
    const { path, source } = splitDiagramDirective(node);
    return path && !source ? { kind, request: path } : undefined;
  }
  if (node.type !== "image" || !node.url) return undefined;
  const kind = diagramKindOfImageUrl(node.url);
  return kind && isLoneImage(node, parent) ? { kind, request: node.url } : undefined;
}
