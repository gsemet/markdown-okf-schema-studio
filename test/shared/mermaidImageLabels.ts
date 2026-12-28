/**
 * Measures the labels of a Mermaid diagram as its SVG image draws them, from inside the preview
 * page (the real VS Code window has no other document to open the image in).
 *
 * An SVG image uses none of the page: no style sheet, no inherited font or size, no web font. The
 * page's Content Security Policy also blocks the style sheet and the `style` attributes of SVG
 * markup put in the page. So the SVG is copied into a shadow root whose host resets every
 * inherited property (`all: initial`, like the image root), the SVG's own style sheet is given
 * back as a constructed style sheet and its `style` attributes through the CSSOM (both allowed by
 * the policy). The page has no `@font-face` font, so the fonts are the image's: system fonts.
 *
 * The headless test `test/page/mermaidLabelFit.test.ts` checks that this measure agrees with the
 * SVG opened as a document of its own. Passed to `evaluate`: self-contained, no import.
 */
export interface ImageLabelFit {
  readonly label: string;
  /** The text's line boxes: width, right and bottom edges. */
  readonly text: { readonly width: number; readonly right: number; readonly bottom: number };
  /** The box of the shapes around the text: the node's shapes, or the edge label's rectangle. */
  readonly box: { readonly width: number; readonly right: number; readonly bottom: number };
  /** The node shape's width; undefined for an edge label. */
  readonly shapeWidth: number | undefined;
}

export function measureMermaidImageLabels(src: string): ImageLabelFit[] {
  const markup = decodeURIComponent(src.slice(src.indexOf(",") + 1));
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  const styles = Array.from(parsed.querySelectorAll("style"));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles.map((style) => style.textContent ?? "").join("\n"));
  for (const style of styles) style.remove();

  const holder = document.createElement("div");
  holder.style.setProperty("all", "initial");
  holder.style.setProperty("position", "absolute");
  holder.style.setProperty("left", "0");
  holder.style.setProperty("top", "0");
  holder.style.setProperty("visibility", "hidden");
  document.body.append(holder);
  try {
    const shadow = holder.attachShadow({ mode: "open" });
    shadow.adoptedStyleSheets = [sheet];
    const svg = document.importNode(parsed.documentElement, true);
    shadow.append(svg);
    for (const element of [svg, ...Array.from(svg.querySelectorAll("[style]"))]) {
      const inline = element.getAttribute("style");
      if (inline) (element as HTMLElement | SVGElement).style.cssText = inline;
    }

    // Mermaid draws a label as SVG `<text>`, beside the shapes of its node or edge label.
    const union = (elements: readonly Element[]) => {
      const rects = elements.map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0);
      const left = Math.min(...rects.map((rect) => rect.left));
      const right = Math.max(...rects.map((rect) => rect.right));
      return { width: right - left, right, bottom: Math.max(...rects.map((rect) => rect.bottom)) };
    };
    // A label wrapped on several lines is one `<tspan>` for each line.
    const words = (text: Element) => (text.children.length > 0 ? Array.from(text.children) : [text])
      .map((line) => line.textContent?.trim()).join(" ");
    const groups = Array.from(svg.querySelectorAll("g.node, g.edgeLabel"));
    return groups.flatMap((group): ImageLabelFit[] => {
      const texts = Array.from(group.querySelectorAll("text")).filter((text) => text.textContent?.trim());
      const shapes = Array.from(group.querySelectorAll("rect, polygon, path, circle, ellipse"));
      if (texts.length === 0 || shapes.length === 0) return [];
      const box = union(shapes);
      return [{
        label: texts.map(words).join(" "),
        text: union(texts),
        box,
        shapeWidth: group.matches("g.node") ? box.width : undefined,
      }];
    });
  } finally {
    holder.remove();
  }
}

/** The labels whose text goes past their box (half a pixel of rounding allowed). */
export function cutLabels(fits: readonly ImageLabelFit[]): ImageLabelFit[] {
  return fits.filter((fit) => fit.text.right > fit.box.right + 0.5 || fit.text.bottom > fit.box.bottom + 0.5
    || (fit.shapeWidth !== undefined && fit.text.width > fit.shapeWidth + 0.5));
}
