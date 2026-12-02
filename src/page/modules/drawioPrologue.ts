/**
 * The first part of `out/bundle/drawioPreview.js`, run before the vendored draw.io viewer
 * (`vendor/drawio/viewer-static.min.js`): it only sets the globals the viewer reads at load, so that
 * nothing is loaded and nothing is requested. The viewer's own defaults point at
 * `https://viewer.diagrams.net/...` (its proxy, styles, shapes, stencils, images and math files) and
 * its last lines call `window.onDrawioViewerLoad()` if it is set, else scan the page for
 * `div.mxgraph` elements and replace them: the page must never be scanned.
 *
 * The viewer keeps a value it finds already set (`window.X = window.X || "https://..."`), so each
 * address is set to a `data:` URL that nothing resolves to a request.
 */

// @implements_req SwRS-MDOKFSTUDIO-DIAG-139

const NEVER_REQUESTED = "data:,";

const scope = globalThis as unknown as Record<string, unknown>;

for (const name of ["PROXY_URL", "STYLE_PATH", "SHAPES_PATH", "STENCIL_PATH", "DRAW_MATH_URL", "GRAPH_IMAGE_PATH", "mxImageBasePath", "mxBasePath"]) {
  scope[name] = NEVER_REQUESTED;
}
// No resource bundle and no stylesheet link: the viewer would add a `link` element to the page.
scope["mxLoadResources"] = false;
scope["mxLoadStylesheets"] = false;
// The viewer calls this instead of scanning the page for diagrams to replace.
scope["onDrawioViewerLoad"] = (): void => undefined;
// The SVG export adds a "Text is not SVG" link to the draw.io site to a drawing with HTML labels.
scope["urlParams"] = { "svg-warning": "0" };

// While it loads, the viewer adds two `style` elements to `document.getElementsByTagName("head")[0]`
// (the spinner rules of spin.js, the edge animation): the page's policy refuses a style element it
// did not nonce. For the time of the load the viewer finds a detached `head` instead, so the page
// document is never touched; the drawer (`drawioPreview.ts`) gives the real lookup back.
const documentLookup = document.getElementsByTagName;
const detachedHead = document.createElement("head");
(document as unknown as { getElementsByTagName: unknown }).getElementsByTagName = function (this: Document, name: string): unknown {
  return name.toLowerCase() === "head" ? [detachedHead] : documentLookup.call(this, name);
};
