/**
 * The colours Mermaid cannot take from the page's theme variables alone (SwRS DIAG-005): the theme
 * variables of a treemap, and a repaint of the finished SVG of a Sankey, which Mermaid shows as a
 * `data:` image where no page style reaches. The repaint is a pass over the SVG markup, through an
 * XML parser and serializer given as a parameter (the browser's by default, a stub in Node tests).
 */

/** A node of a parsed SVG, as the repaint uses it: attributes only. */
export interface SvgNode {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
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
function hasRole(svg: string, role: string): boolean {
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
/** The repaint of a finished Mermaid SVG: a Sankey's colours. Any other diagram is returned as it is. */
export function repaintMermaidSvg(svg: string, categories: readonly string[], xml: SvgXml = browserSvgXml): string {
  return recolourSankey(svg, categories, xml);
}
