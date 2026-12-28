/**
 * What Mermaid cannot take from the page's theme variables alone (SwRS DIAG-005): the theme
 * variables of a treemap and of the bars of a dark Gantt chart, and a repaint of the finished SVG,
 * which Mermaid shows as a `data:` image where no page style reaches: the colours of a Sankey, the
 * rules under the nodes of a mindmap and the labels of the relationships of an entity diagram. The
 * repaint is a pass over the SVG markup, through an XML parser and serializer given as a parameter
 * (the browser's by default, a stub in Node tests).
 */
import { MERMAID_RELATIONSHIP_FONT_SIZE } from "../../core/render/mermaidFont";
import { readableTint, type ChartTheme } from "./chartTheme";

/** A node of a parsed SVG, as the repaint uses it: attributes and a first descendant. */
export interface SvgNode {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelector?(selector: string): SvgNode | null;
}

/** A parsed SVG, as the repaint uses it: a selection by a plain selector (a class or a tag). */
export interface SvgDoc {
  querySelectorAll(selector: string): Iterable<SvgNode>;
}

/** The XML parser and serializer of the repaint. */
export interface SvgXml {
  /** The parsed SVG, or null when it is not well-formed XML. */
  parse(svg: string): SvgDoc | null;
  serialize(doc: SvgDoc): string;
}

/** d3's `schemeTableau10`, the colours Mermaid's Sankey gives its nodes when the author sets none. */
const TABLEAU10 = ["#4e79a7", "#f28e2c", "#e15759", "#76b7b2", "#59a14f", "#edc949", "#af7aa1", "#ff9da7", "#9c755f", "#bab0ab"];

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * The theme variables of one treemap: lighter tints, so the label colour reaches 4.5:1, and every
 * label in `foreground`. Mermaid reads them for this diagram only; an author's `classDef` still
 * wins, fill opacity and label colour alike. They are not given to the other diagrams, which read
 * the `cScaleLabel` colours on their full category fills.
 */
export function treemapThemeVariables(foreground: string): Record<string, string | number> {
  const labels: Record<string, string> = { treemapLeafLabelColor: foreground };
  for (let index = 0; index < 12; index += 1) {
    labels[`cScaleLabel${index}`] = foreground;
    labels[`cScaleLeafLabel${index}`] = foreground;
  }
  return { treemapSectionFillOpacity: 0.25, treemapLeafFillOpacity: 0.2, ...labels };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * The bar fills of a Gantt chart on a dark page, so the light text of the theme reads on them:
 * Mermaid's own done bar is light grey and its critical bar bright red. A light page keeps them.
 */
export function ganttThemeVariables(theme: ChartTheme): Record<string, string> {
  if (!theme.dark) return {};
  return {
    doneTaskBkgColor: readableTint(theme, theme.foreground, 0.3),
    activeTaskBkgColor: readableTint(theme, theme.foreground, 0.15),
    critBkgColor: readableTint(theme, "#ff0000", 0.55),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/** The parser and serializer of the browser, created at each call: Node has neither global. */
export const browserSvgXml: SvgXml = {
  parse(svg) {
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    return doc.querySelector("parsererror") ? null : (doc as unknown as SvgDoc);
  },
  serialize(doc) {
    return new XMLSerializer().serializeToString(doc as unknown as Node);
  },
};

/** True when the root `<svg>` carries `aria-roledescription` with this diagram type. */
export function hasRole(svg: string, role: string): boolean {
  const root = /<svg\b[^>]*>/u.exec(svg)?.[0] ?? "";
  return new RegExp(`\\saria-roledescription=(["'])${role}\\1`, "u").test(root);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/** `mix-blend-mode: multiply` of a style, as `mix-blend-mode: normal`. */
export function blendNormal(style: string): string {
  return style.replace(/mix-blend-mode\s*:\s*multiply/giu, "mix-blend-mode: normal");
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/** A Tableau10 colour as the colour of the same index in `categories`; any other colour as it is. */
export function mapTableau(colour: string, categories: readonly string[]): string {
  const index = TABLEAU10.indexOf(colour.trim().toLowerCase());
  return index === -1 || categories.length === 0 ? colour : categories[index % categories.length]!;
}

/** Maps the Tableau10 colours of the attribute `name` of every `selector` element to `categories`. */
function remapAttribute(doc: SvgDoc, selector: string, name: string, categories: readonly string[]): void {
  for (const node of doc.querySelectorAll(selector)) {
    const colour = node.getAttribute(name);
    if (colour === null) continue;
    const mapped = mapTableau(colour, categories);
    if (mapped !== colour) node.setAttribute(name, mapped);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * A Mermaid Sankey with its nodes and links in `categories` instead of Tableau10, and its links not
 * multiplied. Any other diagram, and a Sankey that is not well-formed XML, is returned as it is.
 */
export function recolourSankey(svg: string, categories: readonly string[], xml: SvgXml): string {
  if (!hasRole(svg, "sankey")) return svg;
  const doc = xml.parse(svg);
  if (!doc) return svg;
  remapAttribute(doc, "rect", "fill", categories);
  remapAttribute(doc, "stop", "stop-color", categories);
  remapAttribute(doc, "path", "stroke", categories);
  for (const link of doc.querySelectorAll("g.link")) {
    const style = link.getAttribute("style");
    if (style !== null) link.setAttribute("style", blendNormal(style));
  }
  return xml.serialize(doc);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * A mindmap without the rule Mermaid 13 draws under each node, in a colour that is not the node's.
 * Any other diagram, and a mindmap that is not well-formed XML, is returned as it is.
 */
function hideMindmapRules(svg: string, xml: SvgXml): string {
  if (!hasRole(svg, "mindmap")) return svg;
  const doc = xml.parse(svg);
  if (!doc) return svg;
  for (const line of doc.querySelectorAll("line")) {
    if (line.getAttribute("class")?.startsWith("node-line-")) line.setAttribute("stroke-width", "0");
  }
  return xml.serialize(doc);
}

/** The label size, in px, the root of a Mermaid 13 SVG says it draws its texts at; undefined when it says none. */
export function drawnFontSize(svg: string): number | undefined {
  const found = /--mermaid-fontSize,\s*(\d+(?:\.\d+)?)(px|pt)\)/u.exec(/<svg\b[^>]*>/u.exec(svg)?.[0] ?? "");
  return found ? Number(found[1]) * (found[2] === "pt" ? 4 / 3 : 1) : undefined;
}

/** The middle of the box of a relationship label: a `rect`, or the paths of a hand-drawn one. */
function labelCentre(label: SvgNode): readonly [number, number] | undefined {
  const rect = label.querySelector?.("rect");
  if (rect) {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => Number(rect.getAttribute(name)));
    return [x! + width! / 2, y! + height! / 2];
  }
  // The first hand-drawn path fills the box, in absolute commands: its numbers are pairs of x and y.
  const points = (label.querySelector?.("path")?.getAttribute("d")?.match(/-?\d+(?:\.\d+)?/gu) ?? []).map(Number);
  if (points.length < 2) return undefined;
  const middle = (at: number): number => {
    const values = points.filter((_, index) => index % 2 === at);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [middle(0), middle(1)];
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
/**
 * An entity diagram with the labels of its relationships, box and text, at
 * `MERMAID_RELATIONSHIP_FONT_SIZE`, each about its own centre. Any other diagram is returned as it is.
 */
function sizeRelationshipLabels(svg: string, xml: SvgXml): string {
  const drawn = hasRole(svg, "er") ? drawnFontSize(svg) : undefined;
  if (!drawn) return svg;
  const doc = xml.parse(svg);
  if (!doc) return svg;
  const scale = MERMAID_RELATIONSHIP_FONT_SIZE / drawn;
  for (const label of doc.querySelectorAll("g.edgeLabel")) {
    const centre = labelCentre(label);
    if (!centre) continue;
    const [centreX, centreY] = centre;
    label.setAttribute("transform", `translate(${centreX} ${centreY}) scale(${scale}) translate(${-centreX} ${-centreY})`);
  }
  return xml.serialize(doc);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-002
/**
 * The repaint of a finished Mermaid SVG: a Sankey's colours, a mindmap's rules and the size of an
 * entity diagram's relationship labels. Any other diagram is returned as it is.
 */
export function repaintMermaidSvg(svg: string, categories: readonly string[], xml: SvgXml = browserSvgXml): string {
  return sizeRelationshipLabels(hideMindmapRules(recolourSankey(svg, categories, xml), xml), xml);
}
