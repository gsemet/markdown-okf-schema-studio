/**
 * The draw.io drawer of the preview page (bundled by `scripts/drawio-bundle.mjs` into
 * `out/bundle/drawioPreview.js`, a classic script, after the vendored draw.io viewer). It hands the
 * page runtime (`diagramRuntime.ts`) one `draw` function and nothing else: the runtime finds the
 * figures, queues, caches, themes, sizes and shows the result.
 *
 * The file text is read as XML (never evaluated), decoded by the viewer into a graph laid out off
 * screen, and exported with the viewer's own SVG export into a complete SVG document. The drawing
 * is an image, so nothing in it runs, and nothing is requested (see `drawioPrologue.ts`).
 */
import type { DiagramDrawer } from "./diagramRuntime";
import { structureProblem } from "./drawioStructure";
import type { DrawioGraph, DrawioViewerGlobals } from "./drawioViewer";

const SVG_NS = "http://www.w3.org/2000/svg";
/** The border `getSvg` adds around the drawing: the margin of the light panel of `adaptiveColors="none"`. */
const BORDER = 8;
/** draw.io's own page colour: the panel a drawing without adaptive colours is shown on in a dark preview. */
const PANEL = "#ffffff";

const viewerGlobals = (): DrawioViewerGlobals => globalThis as unknown as DrawioViewerGlobals;

const messageOf = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : String(error);
};

/** The first message line of the parser's error document. */
function parserMessage(document: Document): string | undefined {
  const error = document.getElementsByTagName("parsererror")[0];
  if (!error) return undefined;
  const text = error.getElementsByTagName("div")[0]?.textContent ?? error.textContent ?? "";
  return text.split(/\r?\n/u).map((line) => line.trim()).find((line) => line.length > 0) ?? "the XML is not well formed";
}

interface Page {
  readonly name: string;
  readonly node: Element;
}

function pagesOf(root: Element): Page[] {
  return Array.from(root.children).filter((child) => child.nodeName === "diagram")
    .map((node, index) => ({ name: node.getAttribute("name") ?? `Page ${index + 1}`, node }));
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-141
/** The page the writer asked for: an exact name first, then a 1-based number; the first page by default. */
function pickPage(pages: readonly Page[], wanted: string | undefined): Page {
  if (wanted === undefined || wanted === "") return pages[0]!;
  const byName = pages.find((page) => page.name === wanted);
  if (byName) return byName;
  if (/^\d+$/u.test(wanted) && Number(wanted) >= 1 && Number(wanted) <= pages.length) return pages[Number(wanted) - 1]!;
  throw new Error(`The draw.io file has no page "${wanted}". Its pages: ${pages.map((page) => page.name).join(", ")}.`);
}

/** The `mxGraphModel` element of a page: its child, or its text decompressed by the viewer. */
function modelOf(page: Page): Element {
  const { Editor } = viewerGlobals();
  let model: Element | null;
  try {
    model = Editor.parseDiagramNode(page.node);
  } catch (error) {
    throw new Error(`The draw.io page "${page.name}" could not be read: ${messageOf(error)}.`);
  }
  if (model === null || model.nodeName !== "mxGraphModel") {
    throw new Error(`The draw.io page "${page.name}" could not be read: it holds no mxGraphModel.`);
  }
  return model;
}

/** The shapes the graph drew (a page of hidden or no cells draws none). */
function drawnShapes(graph: DrawioGraph): number {
  let count = 0;
  graph.view.states.visit((_key, state) => {
    if (state.shape !== null && state.shape !== undefined && (graph.model.isVertex(state.cell) || graph.model.isEdge(state.cell))) count += 1;
  });
  return count;
}

/**
 * The viewer's stencil lookup falls back to a request for a stencil set it does not hold (the
 * bundled `stencils.min.js` holds 202). For the time of one call the request functions answer "no
 * such file" without sending anything, so an unknown shape is drawn as the viewer's plain
 * rectangle and a bundled one is untouched.
 */
function withoutStencilRequests<T>(run: () => T): T {
  const { mxUtils } = viewerGlobals();
  const saved = { load: mxUtils.load, get: mxUtils.get };
  const missing = { getStatus: () => 404, getXml: () => null, getText: () => "", getDocumentElement: () => null };
  mxUtils.load = () => missing;
  mxUtils.get = (_url: string, _onload?: unknown, onerror?: unknown) => {
    if (typeof onerror === "function") (onerror as (request: unknown) => void)(missing);
    return missing;
  };
  try {
    return run();
  } finally {
    mxUtils.load = saved.load;
    mxUtils.get = saved.get;
  }
}

/** The attributes that carry a link, and the elements that fetch what they link to. */
const LINK_ATTRIBUTES = ["href", "xlink:href"];
const FETCHING_ELEMENTS = new Set(["image", "feimage", "use"]);
const REMOVED_ELEMENTS = new Set(["script", "iframe", "object", "embed", "link", "meta", "base", "audio", "video"]);

/**
 * Defence in depth: the drawing is shown as an image, which runs nothing and fetches nothing, but the
 * SVG text is also copied and exported. It keeps no script, no event attribute, no `javascript:`
 * link, and no image but a `data:` one (a remote image is absent, as the preview fetches nothing).
 */
function sanitised(svg: Element): void {
  for (const element of Array.from(svg.querySelectorAll("*"))) {
    const name = element.localName.toLowerCase();
    if (REMOVED_ELEMENTS.has(name)) {
      element.remove();
      continue;
    }
    const source = element.getAttribute("src")?.trim().toLowerCase();
    if (source !== undefined && !source.startsWith("data:image/")) {
      element.remove();
      continue;
    }
    for (const attribute of Array.from(element.attributes)) {
      const attributeName = attribute.name.toLowerCase();
      if (attributeName.startsWith("on")) element.removeAttribute(attribute.name);
      else if (LINK_ATTRIBUTES.includes(attributeName)) {
        const target = attribute.value.trim().toLowerCase();
        if (/^(?:javascript|vbscript):/u.test(target)) element.removeAttribute(attribute.name);
        else if (FETCHING_ELEMENTS.has(name) && !target.startsWith("data:image/") && !target.startsWith("#")) {
          element.remove();
          break;
        }
      }
    }
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-140
/** The SVG text, with the light panel of a drawing without adaptive colours in a dark preview. */
function serialised(svg: SVGSVGElement, dark: boolean, adaptiveColors: string): string {
  sanitised(svg);
  if (dark && adaptiveColors === "none") {
    const view = (svg.getAttribute("viewBox") ?? "0 0 0 0").split(/\s+/u);
    const panel = svg.ownerDocument.createElementNS(SVG_NS, "rect");
    panel.setAttribute("x", view[0]!);
    panel.setAttribute("y", view[1]!);
    panel.setAttribute("width", view[2]!);
    panel.setAttribute("height", view[3]!);
    panel.setAttribute("fill", PANEL);
    svg.insertBefore(panel, svg.firstChild);
  }
  return new XMLSerializer().serializeToString(svg).replaceAll(` ${HELD_STYLE}=`, " style=");
}

/** The nonce of the script element this bundle runs in: the page's own, which its policy lets a style element carry. */
const PAGE_NONCE = (document.currentScript as HTMLScriptElement | null)?.nonce ?? "";

/**
 * Runs `run` the way the page's policy allows the viewer to draw. The policy refuses, and reports, a
 * style set as an attribute and a style element without the page's nonce, on any document (the
 * off-screen documents the viewer draws in too), while it allows a style set through `element.style`.
 * So, for the time of one drawing: `setAttribute("style", ...)` goes through the CSSOM, a `style`
 * element made by the viewer carries the page's nonce (it never enters the page document, and the
 * nonce is not part of the exported text), and a web font is never added (the viewer would add a
 * `link` element to the page's `head`). The exported SVG holds the styles the viewer wrote.
 */
function withinPolicy<T>(run: () => T): T {
  const { Graph } = viewerGlobals();
  const setAttribute = Element.prototype.setAttribute;
  const createElement = Document.prototype.createElement;
  const createElementNS = Document.prototype.createElementNS;
  const addFont = Graph.addFont;
  const marked = <E extends Element>(element: E): E => {
    if (element.localName.toLowerCase() === "style") (element as unknown as HTMLElement).nonce = PAGE_NONCE;
    return element;
  };
  Element.prototype.setAttribute = function (this: Element, name: string, value: string): void {
    const style = (this as Partial<ElementCSSInlineStyle>).style;
    if (style !== undefined && name.toLowerCase() === "style") style.cssText = String(value);
    else setAttribute.call(this, name, value);
  };
  Document.prototype.createElement = function (this: Document, ...rest: Parameters<Document["createElement"]>): HTMLElement {
    return marked(createElement.apply(this, rest));
  } as Document["createElement"];
  Document.prototype.createElementNS = function (this: Document, ...rest: Parameters<Document["createElementNS"]>): Element {
    return marked((createElementNS as (...args: unknown[]) => Element).apply(this, rest));
  } as Document["createElementNS"];
  Graph.addFont = (name: string): string => name;
  try {
    return run();
  } finally {
    Element.prototype.setAttribute = setAttribute;
    Document.prototype.createElement = createElement;
    Document.prototype.createElementNS = createElementNS;
    Graph.addFont = addFont;
  }
}

/** The attribute a label's inline `style` waits in while the viewer parses the label (see `quietLabel`). */
const HELD_STYLE = "data-okf-style";
const HTML_TAG = /<[a-z][^<>]*>/giu;
const EVENT_ATTRIBUTE = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/giu;
const REMOTE_SOURCE = /(\ssrc\s*=\s*)(?:"(?!data:)[^"]*"|'(?!data:)[^']*'|(?!data:|["'])[^\s>]+)/giu;
const STYLE_ATTRIBUTE = /(\s)style(\s*=)/giu;
const REMOTE_IMAGE_STYLE = /(^|;)image=(?!data:)[^;]*/giu;

/**
 * An HTML label as the viewer is given it. The page's policy reports every inline `style` and event
 * attribute the HTML parser meets, on any document, so the viewer would log a violation for each
 * styled label even though the drawing is an image. Event attributes are dropped, a remote image
 * source is emptied (it is not fetched anyway), and `style` waits as `data-okf-style` until the text
 * of the SVG is written, where it becomes `style` again (`serialised`).
 */
const quietLabel = (html: string): string => html.replace(HTML_TAG,
  (tag) => tag.replace(EVENT_ATTRIBUTE, "").replace(REMOTE_SOURCE, '$1""').replace(STYLE_ATTRIBUTE, `$1${HELD_STYLE}$2`));

/**
 * The model as the viewer is given it: the labels of its HTML cells made quiet, and a remote image
 * left out of the shapes' styles (the viewer would try to load it, and the policy would refuse).
 */
function quietModel(model: Element): void {
  for (const element of Array.from(model.getElementsByTagName("*"))) {
    const cell = element.nodeName === "mxCell" ? element : element.getElementsByTagName("mxCell")[0];
    const style = cell?.getAttribute("style") ?? "";
    if (element.nodeName === "mxCell") element.setAttribute("style", style.replace(REMOTE_IMAGE_STYLE, "$1"));
    if (!/(?:^|;)html=1(?:;|$)/u.test(style)) continue;
    for (const attribute of ["value", "label"]) {
      const label = element.getAttribute(attribute);
      if (label !== null && label.includes("<")) element.setAttribute(attribute, quietLabel(label));
    }
  }
}

const drawModel = (model: Element, dark: boolean, pageName: string): string => {
  quietModel(model);
  return withinPolicy(() => drawModelNow(model, dark, pageName));
};

function drawModelNow(model: Element, dark: boolean, pageName: string): string {
  const { Editor, mxCodec, Graph } = viewerGlobals();
  // Math is typeset by a script the viewer would add to the page: its labels stay their LaTeX text.
  Editor.MathJaxRender = (): void => undefined;
  Editor.loadMath = (): void => undefined;
  // The off-screen graph copies the styles it is given: draw.io's default theme (the viewer holds it
  // in `defaultThemes`: white fill, black stroke and text, the colours the adaptive modes act on).
  const theme = Graph.prototype.defaultThemes["default-style2"]!;
  const graph = Graph.createOffscreenGraph(new mxCodec(theme.ownerDocument).decode(theme));
  const editor = new Editor(true, null, null, graph);
  try {
    graph.setTooltips(false);
    graph.setEnabled(false);
    editor.setGraphXml(model);
    graph.mathEnabled = false;
    const svg = withoutStencilRequests(() => {
      if (drawnShapes(graph) === 0) throw new Error(`The draw.io page "${pageName}" is empty.`);
      return graph.getSvg(null, 1, BORDER, true, false, true, true, null, null, false, false, dark ? "dark" : "light", null, null, null, true, false);
    });
    return serialised(svg, dark, graph.getAdaptiveColors());
  } finally {
    editor.destroy();
    graph.destroy();
  }
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-139
// @implements_req SwRS-MDOKFSTUDIO-DIAG-142
/** A complete SVG document of the draw.io file `source`, in the light or the dark look. */
async function drawDrawio(source: string, dark: boolean, wanted: string | undefined): Promise<string> {
  const structure = structureProblem(source);
  if (structure !== undefined) throw new Error(`Not a draw.io file: ${structure}`);
  const parsed = new DOMParser().parseFromString(source, "application/xml");
  const problem = parserMessage(parsed);
  if (problem !== undefined) throw new Error(`Not a draw.io file: ${problem}`);
  const root = parsed.documentElement;
  let page: Page;
  let model: Element;
  if (root.nodeName === "mxfile") {
    const pages = pagesOf(root);
    if (pages.length === 0) throw new Error("Not a draw.io file: it has no page.");
    page = pickPage(pages, wanted);
    model = modelOf(page);
  } else if (root.nodeName === "mxGraphModel") {
    page = { name: "Page 1", node: root };
    model = root;
  } else {
    throw new Error(`Not a draw.io file: the root element is ${root.nodeName}.`);
  }
  return drawModel(model, dark, page.name);
}

const drawer: DiagramDrawer = {
  kind: "drawio",
  draw: (source, options) => drawDrawio(source, options.dark, options.options["page"]),
};

// The viewer's HTML sanitiser keeps the attribute a label's inline style waits in (see `quietLabel`).
viewerGlobals().DOM_PURIFY_CONFIG.ADD_ATTR.push(HELD_STYLE);

// The viewer has loaded: the page document answers for its own `head` again, and the browser for its
// own storage (see `drawioPrologue.ts`).
delete (document as { getElementsByTagName?: unknown }).getElementsByTagName;
(globalThis as { studioRestoreDrawioStorage?: () => void }).studioRestoreDrawioStorage?.();

(((globalThis as { studioDiagramDrawers?: DiagramDrawer[] }).studioDiagramDrawers) ??= []).push(drawer);
