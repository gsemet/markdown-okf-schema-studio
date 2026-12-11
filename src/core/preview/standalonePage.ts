/**
 * A standalone page: a page that holds everything it runs and styles itself with as text, for a host
 * that cannot serve a file by URL (a sandboxed `srcdoc` frame). The page builder writes an inert
 * placeholder wherever it would write the URL of a bundle file ({@link assetPlaceholder}); the host
 * turns the placeholders into inline elements with {@link assembleStandalonePage}, taking each text
 * from the asset modules `scripts/embed-page-assets.mjs` builds. Pure module: no host API, no DOM.
 */

import { PAGE_STATE_ATTRIBUTE } from "../protocol/framePage";

/** The `type` of a placeholder element: a type no browser runs. */
const PLACEHOLDER_TYPE = "application/x-studio-asset";
/** The attribute of a placeholder element that names its asset. */
const PLACEHOLDER_ATTRIBUTE = "data-studio-asset";

/**
 * The assets a page can ask for, by the element its text goes into. The asset modules of the build
 * also hold `render-worker`, which a host starts in its own window, never in the page.
 */
const ASSET_ELEMENTS = {
  runtime: "script",
  styles: "style",
  katex: "style",
  mermaid: "script",
  plantuml: "script",
  vega: "script",
  excalidraw: "script",
  drawio: "script",
} as const;

/** The name of an asset a page can ask for. */
export type PageAssetName = keyof typeof ASSET_ELEMENTS;

/** The text of an asset, or `undefined` when the host does not have it. */
export type PageAssets = (name: PageAssetName) => string | undefined;

/** The asset that draws a diagram kind, by the bundle file the VS Code page loads for it. */
export const DIAGRAM_BUNDLE_ASSETS: Readonly<Record<string, PageAssetName>> = {
  "mermaidPreview.js": "mermaid",
  "plantumlPreview.js": "plantuml",
  "vegaPreview.js": "vega",
  "excalidrawPreview.js": "excalidraw",
  "drawioPreview.js": "drawio",
};

/** The element that stands where an asset goes: `marker` is the attribute the inline element keeps. */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-096
export function assetPlaceholder(name: PageAssetName, nonce: string, marker = ""): string {
  return `<script type="${PLACEHOLDER_TYPE}" ${PLACEHOLDER_ATTRIBUTE}="${name}" nonce="${nonce}"${marker ? ` ${marker}` : ""}></script>`;
}

/**
 * The text as the content of a `<script>` that nothing in it can end, or put in the state where its
 * own end tag no longer ends it (`<!--` before `<script`). Both escapes mean the same inside a
 * string, a template, a regular expression and a comment, which is where such text is.
 */
function inlineScriptText(text: string): string {
  return text.replace(/<\/(script)/giu, (_match, name: string) => `<\\/${name}`).replace(/<!--/gu, () => "\\x3C!--");
}

/** The text as the content of a `<style>` that nothing in it can end. */
function inlineStyleText(text: string): string {
  return text.replace(/<\/(style)/giu, (_match, name: string) => `<\\/${name}`);
}

/** The inert element that holds the saved state of the page. */
function stateElement(state: unknown): string {
  const json = state === undefined ? undefined : JSON.stringify(state)?.replace(/</gu, "\\u003c");
  return json === undefined ? "" : `<script type="application/json" ${PAGE_STATE_ATTRIBUTE}>${json}</script>`;
}

/**
 * The page with each placeholder that carries `nonce` replaced by its asset, as an inline `<script>`
 * or `<style>` with the nonce and the placeholder's marker attribute; an asset `assets` does not have
 * leaves no element, and the page shows what it shows for a missing renderer. `state` is the saved
 * state the page starts with (see `src/page/frameTransport.ts`).
 */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-096
export function assembleStandalonePage(html: string, nonce: string, assets: PageAssets, state?: unknown): string {
  // The state element goes in first: the text of an asset may name `</head>`.
  const element = stateElement(state);
  const withState = element === "" ? html : html.replace(/<\/head>/iu, () => `${element}</head>`);
  const escapedNonce = nonce.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  // The serializer of a page it parsed again writes a bare attribute as `name=""`.
  const placeholder = new RegExp(
    `<script type="${PLACEHOLDER_TYPE}" ${PLACEHOLDER_ATTRIBUTE}="([a-z-]+)" nonce="${escapedNonce}"((?: [a-z0-9-]+(?:="")?)*)></script>`,
    "gu",
  );
  return withState.replace(placeholder, (_match, name: string, marker: string) => {
    if (!Object.hasOwn(ASSET_ELEMENTS, name)) return "";
    const asset = name as PageAssetName;
    const text = assets(asset);
    if (text === undefined) return "";
    const tag = ASSET_ELEMENTS[asset];
    const content = tag === "style" ? inlineStyleText(text) : inlineScriptText(text);
    return `<${tag} nonce="${nonce}"${marker}>${content}</${tag}>`;
  });
}
