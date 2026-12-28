/**
 * The text contrast of every edge label of a Mermaid diagram, as its SVG image draws it (CR-572,
 * SwRS DIAG-005 S8: edge label text at 4.5:1 on what is behind it).
 *
 * Like `measureMermaidImageLabels` (same folder), the SVG is copied into a shadow root of the
 * preview page that resets every inherited property, with its style sheet as a constructed style
 * sheet and its `style` attributes through the CSSOM, so the page's Content Security Policy lets it
 * through and the colours are the image's. The background of a label is the first background that
 * is not transparent from its text up to the diagram (the `.labelBkg` box, or the fill of a `rect`
 * of an older Mermaid), over the page background when it is translucent or absent.
 *
 * Self-contained, no import: it is passed to `page.evaluate`, and its source is also put in the
 * expression of a visual scenario assertion (`test/visual/diagramCompactScenarios.ts`), which the
 * screenshot run evaluates in the page.
 */
export interface EdgeLabelContrast {
  readonly label: string;
  /** The text colour, the colour behind it, once laid over the page background, and their contrast ratio. */
  readonly text: string;
  readonly background: string;
  readonly ratio: number;
}

export function measureEdgeLabelContrast(src: string): EdgeLabelContrast[] {
  const markup = decodeURIComponent(src.slice(src.indexOf(",") + 1));
  const parsed = new DOMParser().parseFromString(markup, "image/svg+xml");
  const styles = Array.from(parsed.querySelectorAll("style"));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles.map((style) => style.textContent ?? "").join("\n"));
  for (const style of styles) style.remove();

  // A computed colour as [red, green, blue, alpha], red to blue in 0..255: `rgb()`, `rgba()` or `color(srgb ...)`.
  const parse = (value: string): [number, number, number, number] | undefined => {
    const numbers = (text: string): number[] => (text.match(/-?\d*\.?\d+(?:e-?\d+)?%?/giu) ?? []).map((part) => Number.parseFloat(part));
    const rgb = /^rgba?\(([^)]*)\)$/iu.exec(value.trim());
    if (rgb) {
      const parts = numbers(rgb[1]!);
      return parts.length >= 3 ? [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1] : undefined;
    }
    const srgb = /^color\(srgb ([^)]*)\)$/iu.exec(value.trim());
    if (srgb) {
      const parts = numbers(srgb[1]!);
      return parts.length >= 3 ? [parts[0]! * 255, parts[1]! * 255, parts[2]! * 255, parts[3] ?? 1] : undefined;
    }
    return undefined;
  };
  const over = (top: [number, number, number, number], below: [number, number, number, number]): [number, number, number, number] => {
    const alpha = top[3] + below[3] * (1 - top[3]);
    if (alpha === 0) return [0, 0, 0, 0];
    const mix = (index: 0 | 1 | 2): number => (top[index] * top[3] + below[index] * below[3] * (1 - top[3])) / alpha;
    return [mix(0), mix(1), mix(2), alpha];
  };
  const luminance = (colour: [number, number, number, number]): number => {
    const [red, green, blue] = colour.slice(0, 3).map((channel) => {
      const unit = Math.min(Math.max(channel / 255, 0), 1);
      return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const format = (colour: [number, number, number, number]): string => `rgba(${colour.map((channel) => Math.round(channel * 100) / 100).join(", ")})`;

  const white: [number, number, number, number] = [255, 255, 255, 1];
  const pageBackground = [document.body, document.documentElement]
    .map((element) => parse(getComputedStyle(element).backgroundColor))
    .find((colour) => colour !== undefined && colour[3] > 0) ?? white;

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

    return Array.from(svg.querySelectorAll("g.edgeLabel")).flatMap((group): EdgeLabelContrast[] => {
      // A label wrapped on several lines is one `<tspan>` for each line, with no space between them.
      const lines = Array.from(group.querySelectorAll("text"))
        .flatMap((text) => text.children.length > 0 ? Array.from(text.children) : [text]);
      const label = (lines.length > 0 ? lines : [group]).map((line) => line.textContent?.trim()).join(" ").trim();
      if (!label) return [];
      const walker = document.createTreeWalker(group, NodeFilter.SHOW_TEXT);
      let owner: Element | null = null;
      for (let node = walker.nextNode(); node && !owner; node = walker.nextNode()) {
        if (node.textContent?.trim()) owner = node.parentElement;
      }
      if (!owner) return [];
      const style = getComputedStyle(owner);
      const html = owner.closest("foreignObject") !== null;
      const textColour = parse(html ? style.color : style.fill);
      if (!textColour) return [];

      // From the text up to the diagram: each box's own background (an HTML box) or fill (a `rect`
      // beside the text, in the same group), laid over what is behind it, ending on the page.
      const layers: [number, number, number, number][] = [];
      for (let element: Element | null = owner; element && element !== svg; element = element.parentElement) {
        const own = getComputedStyle(element);
        const colour = parse(own.backgroundColor);
        if (colour && colour[3] > 0) layers.push(colour);
        if (element === group) {
          for (const rect of Array.from(group.querySelectorAll("rect"))) {
            const fill = parse(getComputedStyle(rect).fill);
            const opacity = Number.parseFloat(getComputedStyle(rect).opacity);
            if (fill && fill[3] > 0) layers.push([fill[0], fill[1], fill[2], fill[3] * (Number.isNaN(opacity) ? 1 : opacity)]);
          }
        }
      }
      let behind = pageBackground;
      for (const layer of layers.reverse()) behind = over(layer, behind);
      const shown = over(textColour, behind);
      const light = Math.max(luminance(shown), luminance(behind));
      const dark = Math.min(luminance(shown), luminance(behind));
      return [{ label, text: format(textColour), background: format(behind), ratio: (light + 0.05) / (dark + 0.05) }];
    });
  } finally {
    holder.remove();
  }
}
