/**
 * The draw.io files of the page tests: small, hand-written, and each aimed at one thing the preview
 * must hold (the pages and stencils, the compressed page, the labels, the math and web fonts and
 * remote images it does not draw, the hostile content it must not run, the three adaptive-colour
 * modes). Written as the draw.io editor saves them.
 */
import * as zlib from "node:zlib";

const MODEL_ATTRIBUTES = 'dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169"';

/** The `mxGraphModel` element of a page holding `cells` (layer 1 is the parent of every cell). */
export function model(cells: string, attributes = ""): string {
  return `<mxGraphModel ${MODEL_ATTRIBUTES}${attributes}><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;
}

/** A vertex with its style and geometry. */
export function vertex(id: string, value: string, style: string, x: number, y: number, width = 120, height = 60): string {
  return `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;
}

/** An edge between two vertices. */
export function edge(id: string, source: string, target: string, style = "endArrow=classic;html=1;"): string {
  return `<mxCell id="${id}" style="${style}" edge="1" parent="1" source="${source}" target="${target}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
}

export const page = (name: string, body: string): string => `<diagram name="${name}" id="${name.toLowerCase()}">${body}</diagram>`;
export const file = (...pages: string[]): string => `<mxfile host="app.diagrams.net" version="29.0.0">${pages.join("")}</mxfile>`;

/** Two boxes and an edge: the smallest drawing. */
export const TWO_BOXES = model(
  vertex("a", "Start", "rounded=1;whiteSpace=wrap;html=1;", 40, 40) + vertex("b", "End", "rounded=1;whiteSpace=wrap;html=1;", 240, 40) + edge("e", "a", "b"));

/** The style of a Flowchart stencil shape in a page of `pages.drawio`; `name` is the stencil's name. */
export const stencilStyle = (name: string): string => `shape=mxgraph.${name};whiteSpace=wrap;html=1;`;

export const PAGES_FILE = file(
  page("Overview", TWO_BOXES),
  page("Flow", model(
    vertex("s", "Begin", stencilStyle("flowchart.terminator"), 40, 20) + vertex("d", "Ok?", stencilStyle("flowchart.decision"), 40, 120, 120, 80)
    + vertex("p", "Work", stencilStyle("flowchart.process"), 240, 130) + edge("e1", "s", "d") + edge("e2", "d", "p"))),
  page("Network", model(
    vertex("r", "Router", "shape=mxgraph.cisco.routers.router;html=1;", 40, 40, 78, 53) + vertex("l", "Lambda", "shape=mxgraph.aws4.lambda_function;html=1;", 240, 40, 78, 78)
    + edge("e", "r", "l"))),
);

/** The same page as `page`, stored the way draw.io saved a file before version 14: deflate, then base64. */
export function compressedFile(xml: string): string {
  const deflated = zlib.deflateRawSync(Buffer.from(encodeURIComponent(xml), "utf8")).toString("base64");
  return `<mxfile host="app.diagrams.net"><diagram name="Compressed" id="c1">${deflated}</diagram></mxfile>`;
}

export const COMPRESSED_FILE = compressedFile(TWO_BOXES);

export const LABELS_FILE = file(page("Labels", model(
  vertex("h", "&lt;b&gt;Bold&lt;/b&gt; text&lt;br&gt;second line", "rounded=0;whiteSpace=wrap;html=1;", 40, 40, 160, 70)
  + vertex("k", "Sketch", "rounded=1;whiteSpace=wrap;html=1;sketch=1;", 240, 40)
  + vertex("g", "Web font", "text;html=1;fontFamily=Lato;fontSource=https%3A%2F%2Ffonts.googleapis.com%2Fcss%3Ffamily%3DLato;", 40, 160, 160, 30))));

export const MATH_FILE = file(page("Math", model(
  vertex("m", "$$x^2$$", "rounded=1;whiteSpace=wrap;html=1;", 40, 40, 160, 60), ' math="1"')));

/** A 1 x 1 red pixel, for the `data:` image shape. */
export const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

export const REMOTE_IMAGE_FILE = file(page("Images", model(
  vertex("r", "", "shape=image;html=1;image=https://example.org/a.png;", 40, 40, 60, 60)
  + vertex("d", "", `shape=image;html=1;image=${PIXEL.replace(";base64", "")};`, 160, 40, 60, 60))));

export const HOSTILE_FILE = file(page("Hostile", model(
  vertex("i", '&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;', "whiteSpace=wrap;html=1;", 40, 40)
  + vertex("s", "&lt;script&gt;window.__xss=2&lt;/script&gt;", "whiteSpace=wrap;html=1;", 200, 40)
  + vertex("a", '&lt;a href=&quot;javascript:window.__xss=3&quot;&gt;x&lt;/a&gt;', "whiteSpace=wrap;html=1;", 360, 40)
  + vertex("f", '&lt;iframe src=&quot;https://example.org&quot;&gt;&lt;/iframe&gt;', "whiteSpace=wrap;html=1;", 520, 40))));

/** The same page in each adaptive-colour mode: default black strokes and text, and one explicit fill and stroke. */
function themePage(adaptiveColors: string | undefined): string {
  return file(page("Theme", model(
    vertex("d", "Default", "rounded=0;whiteSpace=wrap;html=1;", 40, 40) + vertex("x", "Explicit", "rounded=0;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;", 240, 40)
    + edge("e", "d", "x"), adaptiveColors === undefined ? "" : ` adaptiveColors="${adaptiveColors}"`)));
}

export const THEME_AUTO_FILE = themePage(undefined);
export const THEME_SIMPLE_FILE = themePage("simple");
export const THEME_NONE_FILE = themePage("none");

export const EMPTY_PAGE_FILE = file(page("Blank", model("")));

/** A label with an inline style (it must survive), one with a remote image and one with an event attribute (they must not be fetched or run). */
export const STYLED_LABELS_FILE = file(page("Styled", model(
  vertex("c", '&lt;span style=&quot;color: rgb(204, 0, 0);&quot;&gt;Red text&lt;/span&gt;', "whiteSpace=wrap;html=1;", 40, 40)
  + vertex("r", '&lt;img src=&quot;https://example.org/label.png&quot; width=&quot;20&quot;&gt; Remote', "whiteSpace=wrap;html=1;", 240, 40)
  + vertex("e", '&lt;b onclick=&quot;window.__xss=4&quot; style=&quot;font-size: 20px;&quot;&gt;Event&lt;/b&gt;', "whiteSpace=wrap;html=1;", 440, 40))));
