/**
 * The colours Mermaid cannot take from its theme variables alone (SwRS DIAG-005): the tints of the
 * treemap (a style sheet in the diagram), and a repaint of the finished SVG, which Mermaid shows as
 * a `data:` image where no page style reaches. The repaint is a pass over the SVG markup, through
 * an XML parser and serializer given as a parameter (the browser's by default, a stub in Node tests).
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

/** The classes of the texts of a treemap. */
const TREEMAP_LABEL_CLASSES = ["treemapLabel", "treemapValue", "treemapSectionLabel", "treemapSectionValue"];

/** The colour an edge label is drawn on when the page gives none: a light page. */
const EDGE_LABEL_BACKGROUND_FALLBACK = "#ffffff";

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/**
 * The style sheet given to Mermaid as `themeCSS`, which applies inside the image (SwRS DIAG-005):
 * - lighter tints for the treemap, so the label colour reaches 4.5:1. Mermaid writes `fill-opacity`
 *   as an attribute, which a rule beats, and an author's own `fill-opacity` is inline, which beats
 *   the rule;
 * - an edge label drawn on the page background, whole: Mermaid fills it half transparent with the
 *   edge label colour, so a line shows through the text and, whatever the colour, a box shows
 *   beside it. With the page background (the same value as the `edgeLabelBackground` theme
 *   variable, which the page gives Mermaid) the box reads as no frame and still hides the line.
 * No `!important`: an author's `classDef`, `style` and `linkStyle` still win.
 */
export function mermaidThemeCss(edgeLabelBackground: string = EDGE_LABEL_BACKGROUND_FALLBACK): string {
  return [
    "rect.treemapSection { fill-opacity: 0.25; }",
    "rect.treemapLeaf { fill-opacity: 0.2; }",
    `.edgeLabel rect, .edgeLabel .label rect { fill: ${edgeLabelBackground}; opacity: 1; }`,
    `.edgeLabel, .edgeLabel p, .labelBkg { background-color: ${edgeLabelBackground}; }`,
  ].join("\n");
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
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

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/** `mix-blend-mode: multiply` of a style, as `mix-blend-mode: normal`. */
export function blendNormal(style: string): string {
  return style.replace(/mix-blend-mode\s*:\s*multiply/giu, "mix-blend-mode: normal");
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/** A Tableau10 colour as the colour of the same index in `categories`; any other colour as it is. */
export function mapTableau(colour: string, categories: readonly string[]): string {
  const index = TABLEAU10.indexOf(colour.trim().toLowerCase());
  return index === -1 || categories.length === 0 ? colour : categories[index % categories.length]!;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/**
 * A style with every `fill` that has no `!important` set to `foreground`, whatever its value (hex,
 * `rgb()`), and every `fill` with `!important` kept: Mermaid writes an author's style only that way.
 */
export function rewriteDefaultFills(style: string, foreground: string): string {
  return style.replace(/(^|;)(\s*)fill\s*:\s*([^;]*)/giu, (match, before: string, space: string, value: string) =>
    /!\s*important/iu.test(value) ? match : `${before}${space}fill: ${foreground}`);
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

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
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

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/**
 * A Mermaid treemap with the default fill of its labels set to `foreground` (see
 * {@link rewriteDefaultFills}). Any other diagram, and a treemap that is not well-formed XML, is
 * returned as it is.
 */
export function recolourTreemapLabels(svg: string, foreground: string, xml: SvgXml): string {
  if (!hasRole(svg, "treemap")) return svg;
  const doc = xml.parse(svg);
  if (!doc) return svg;
  for (const labelClass of TREEMAP_LABEL_CLASSES) {
    for (const label of doc.querySelectorAll(`.${labelClass}`)) {
      const style = label.getAttribute("style");
      if (style !== null) label.setAttribute("style", rewriteDefaultFills(style, foreground));
    }
  }
  return xml.serialize(doc);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-005
/** The repaint of a finished Mermaid SVG, by the type of the diagram (Sankey, treemap). */
export function repaintMermaidSvg(
  svg: string,
  colours: { readonly categories: readonly string[]; readonly foreground: string },
  xml: SvgXml = browserSvgXml,
): string {
  if (hasRole(svg, "sankey")) return recolourSankey(svg, colours.categories, xml);
  if (hasRole(svg, "treemap")) return recolourTreemapLabels(svg, colours.foreground, xml);
  return svg;
}
