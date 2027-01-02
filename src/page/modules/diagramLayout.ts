/**
 * A drawn diagram laid out once more, out of sight, to measure its elements (CR 696, CR 733), in the
 * units of its `viewBox`: a drawing is an `<img>` whose SVG nothing can reach. Also what the page keeps
 * of a diagram: its source as the panel after it shows it, and what its drawing was made from.
 */

/** How far apart the points read along an arrow are, in the units of the drawing, and how many at most. */
const POINT_STEP = 4;
const MOST_POINTS = 500;

export interface DrawingArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawingPoint {
  x: number;
  y: number;
}

/** How the drawing shows a label: what the field that edits it takes after. */
export interface LabelLook {
  /** Where the text of the label stands, in the units of the drawing. */
  area: DrawingArea;
  family: string;
  /** The size of the text and the distance of its lines, in the units of the drawing. */
  size: number;
  step: number;
  weight: string;
  style: string;
  color: string | undefined;
  /** The fill behind the label, and how opaque it is; none where the page shows behind it. */
  fill?: string;
  opacity?: number;
  /** How wide the label goes before it wraps, in the units of the drawing. */
  wrap: number;
  /** `wrap` is the width of the shape: the field, its padding included, stays inside it. */
  inShape?: boolean;
}

export interface DrawnElement {
  /** The area of the element; of an arrow, its line and its label. */
  area: DrawingArea;
  /** The rows of a class box or of an entity under its name: its members or attributes. */
  rows?: ReadonlyArray<DrawingArea>;
  /** The area of the second drawing of the element: a participant is drawn above and below its lifeline. */
  twin?: DrawingArea;
  /** The label of the element, and of its second drawing; none of a group. */
  text?: LabelLook;
  twinText?: LabelLook;
  /**
   * Of an arrow: its line, how it is moved into the drawing, how long it is, the area of its label and
   * points along it, in the units of the drawing.
   */
  line?: { path: string; transform: string; length: number; label?: DrawingArea; points: ReadonlyArray<DrawingPoint> };
}

/** A diagram the preview engine drew: the texts it was given for the includes of the diagram. */
export interface DrawnFromTexts extends Element {
  okfIncludedTexts?: readonly string[];
}

/** The source of the diagram, as the panel that follows it shows it: of a file, after the link to it. */
export function diagramSourceText(diagram: Element): string | undefined {
  const framed = diagram.parentElement?.matches("a.myst-diagram-file") ? diagram.parentElement : diagram;
  for (let next = framed.nextElementSibling; next; next = next.nextElementSibling) {
    if (next.classList.contains("myst-diagram-source")) {
      return next.querySelector("code")?.textContent?.replace(/\r\n?/gu, "\n");
    }
    if (next.classList.contains("myst-diagram")) return undefined;
  }
  return undefined;
}

export const union = (one: DrawingArea, other: DrawingArea): DrawingArea => {
  const x = Math.min(one.x, other.x);
  const y = Math.min(one.y, other.y);
  return {
    x,
    y,
    width: Math.max(one.x + one.width, other.x + other.width) - x,
    height: Math.max(one.y + one.height, other.y + other.height) - y,
  };
};

export interface Measures {
  svg: SVGSVGElement;
  /** The area of an element of the drawing. */
  areaOf(element: Element): DrawingArea | undefined;
  /** The area of those of `elements` that take room. */
  areaOfAll(elements: readonly Element[]): DrawingArea | undefined;
  /** The computed style of an element of the drawing. */
  styleOf(element: Element): CSSStyleDeclaration | undefined;
  /** The arrow whose line is `path`, a path or a line of the drawing. */
  arrow(path: Element): DrawnElement | undefined;
}

/** The arrow with the area of its label. */
export const labelled = (arrow: DrawnElement, label: DrawingArea | undefined): DrawnElement =>
  label ? { area: union(arrow.area, label), line: { ...arrow.line!, label } } : arrow;

function measures(svg: SVGSVGElement): Measures | undefined {
  const root = svg.getScreenCTM();
  if (!root) return undefined;
  const back = root.inverse();
  const matrixOf = (element: SVGGraphicsElement): DOMMatrix | undefined => {
    const own = element.getScreenCTM();
    return own ? back.multiply(own) : undefined;
  };
  const areaOf = (element: Element): DrawingArea | undefined => {
    const graphics = element as SVGGraphicsElement;
    const matrix = matrixOf(graphics);
    if (!matrix) return undefined;
    const box = graphics.getBBox();
    const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
      .map(([x, y]) => ({ x: matrix.a * x! + matrix.c * y! + matrix.e, y: matrix.b * x! + matrix.d * y! + matrix.f }));
    const x = Math.min(...corners.map((point) => point.x));
    const y = Math.min(...corners.map((point) => point.y));
    return { x, y, width: Math.max(...corners.map((point) => point.x)) - x, height: Math.max(...corners.map((point) => point.y)) - y };
  };
  return {
    svg,
    areaOf,
    styleOf: (element) => svg.ownerDocument.defaultView?.getComputedStyle(element),
    areaOfAll(elements) {
      const measured = elements.map(areaOf).filter((area): area is DrawingArea => !!area && area.width > 0 && area.height > 0);
      return measured.length === 0 ? undefined : measured.reduce(union);
    },
    arrow(element) {
      const path = element as SVGGeometryElement;
      const matrix = matrixOf(path);
      const area = areaOf(path);
      if (!matrix || !area) return undefined;
      const length = path.getTotalLength();
      const steps = Math.max(1, Math.min(MOST_POINTS, Math.ceil(length / POINT_STEP)));
      const points = Array.from({ length: steps + 1 }, (_unused, step) => {
        const { x, y } = path.getPointAtLength((length * step) / steps);
        return { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f };
      });
      return {
        area,
        line: {
          // A message of a sequence diagram that goes to another participant is a `<line>`, with no path data.
          path: path.localName === "line"
            ? `M${path.getAttribute("x1")} ${path.getAttribute("y1")}L${path.getAttribute("x2")} ${path.getAttribute("y2")}`
            : path.getAttribute("d") ?? "",
          transform: `matrix(${matrix.a},${matrix.b},${matrix.c},${matrix.d},${matrix.e},${matrix.f})`,
          length,
          points,
        },
      };
    },
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** Lays the drawing at `address` out once, out of sight, and gives what `read` measures on it. */
export function layOut<T>(
  document: Document, window: Window & typeof globalThis, address: string, read: (drawn: Measures) => T,
): { viewBox: DrawingArea; read: T } | undefined {
  if (!address.startsWith("data:image/svg+xml")) return undefined;
  const parsed = new window.DOMParser().parseFromString(
    decodeURIComponent(address.slice(address.indexOf(",") + 1)), "image/svg+xml");
  const root = parsed.documentElement;
  const [x, y, width, height] = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/u).map(Number);
  if (root.localName !== "svg" || !(width! > 0) || !(height! > 0)) return undefined;
  // No style moves a shape, and the page's policy refuses a style written in markup. The style of the
  // root declares the fonts Mermaid draws its text in: it is given back below.
  const fonts = root.getAttribute("style");
  for (const style of Array.from(parsed.querySelectorAll("style, script"))) style.remove();
  for (const styled of Array.from(parsed.querySelectorAll("[style]"))) styled.removeAttribute("style");
  // The drawing shown as a picture loads nothing: its copy in the page must load nothing either.
  for (const picture of Array.from(parsed.querySelectorAll("image, feImage, img"))) {
    for (const name of ["href", "xlink:href", "src", "srcset"]) picture.removeAttribute(name);
  }
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.setProperty("position", "absolute");
  host.style.setProperty("left", "-100000px");
  host.style.setProperty("top", "0");
  host.style.setProperty("visibility", "hidden");
  // A tree of its own: the ids of the drawing are not ids of the page.
  const tree = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  try {
    const svg = tree.appendChild(document.importNode(root, true)) as unknown as SVGSVGElement;
    // Through the CSSOM, which the page's policy allows.
    if (fonts) svg.style.cssText = fonts;
    const drawn = measures(svg);
    return drawn && { viewBox: { x: x!, y: y!, width: width!, height: height! }, read: read(drawn) };
  } finally {
    host.remove();
  }
}

/** The value of `key`, read once: the `most` last ones are kept. */
export function keep<T>(kept: Map<string, T>, most: number, key: string, read: () => T): T {
  if (kept.has(key)) return kept.get(key)!;
  const value = read();
  if (kept.size >= most) kept.delete(kept.keys().next().value!);
  kept.set(key, value);
  return value;
}
