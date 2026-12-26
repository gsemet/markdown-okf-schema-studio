import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { buildDrawioBundle, readDrawioVendor } from "./scripts/drawio-bundle.mjs";
import { buildEmbedPageAssets, bundledPackages } from "./scripts/embed-page-assets.mjs";
import { mystPatchPlugin } from "./scripts/myst-patches.mjs";
import { excalidrawBundleOptions, extensionBundleOptions, lazyModuleOptions, mermaidBundleOptions, pageBundleOptions } from "./scripts/page-bundle.mjs";
import { javaScriptOutputs, writeShippedList } from "./scripts/shipped-list.mjs";

// The MyST engine is ESM-only and pulls in the whole unified ecosystem; bundling keeps the
// VSIX to a handful of files and avoids paying module resolution on activation.
const extensionOptions = extensionBundleOptions();
const extension = await build({ ...extensionOptions, plugins: [mystPatchPlugin, ...extensionOptions.plugins], metafile: true });

// The integration tests run in the VS Code extension host, which loads no Node hook: they get the
// renderer from this bundle (patched like the extension) and never import the MyST engine.
await build({
  entryPoints: ["src/core/render/mystRenderer.ts"],
  outfile: "out/test/bundle/mystRenderer.js",
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  sourcemap: false,
  external: ["vscode"],
  plugins: [mystPatchPlugin],
  logLevel: "info",
});

// The render worker (src/node-services/renderWorker.ts) is its own entry: the extension starts it
// as a worker thread from out/bundle/renderWorker.js, next to extension.js.
// It shares the extension's lazy Shiki/KaTeX files and the YAML shim, so it carries no second copy.
const renderWorker = await build({
  ...extensionOptions,
  entryPoints: ["src/node-services/renderWorker.ts"],
  outfile: "out/bundle/renderWorker.js",
  plugins: [mystPatchPlugin, ...extensionOptions.plugins],
  metafile: true,
});

// Shiki (with its grammars) and KaTeX are loaded by the extension host on first use only.
const lazy = await build({ ...lazyModuleOptions({ katexEntry: createRequire(import.meta.url).resolve("katex") }), metafile: true });

// Mermaid is an ES module with code splitting: diagram types load when a document uses them.
const mermaid = await build({ ...mermaidBundleOptions(), metafile: true });

// The chart runtime (Vega-Lite, Vega and the CSP-safe vega-interpreter) is its own bundle: the host
// adds it only to a page that has a chart figure, like Mermaid and PlantUML. No eval, no network.
const vega = await build({
  entryPoints: ["src/page/modules/vegaPreview.ts"],
  outfile: "out/bundle/vegaPreview.js",
  bundle: true,
  platform: "browser",
  target: "es2020",
  format: "iife",
  minify: true,
  metafile: true,
  logLevel: "info",
});

// The PlantUML engine (@plantuml/core, MIT) needs a DOM, so it runs in the webview. Smetana layout
// only: viz-global.js (Graphviz as WebAssembly) would need 'wasm-unsafe-eval' in the CSP.
const plantuml = await build({
  entryPoints: ["src/page/modules/plantumlPreview.ts"],
  outfile: "out/bundle/plantumlPreview.js",
  bundle: true,
  platform: "browser",
  target: "es2020",
  format: "iife",
  minify: true,
  metafile: true,
  logLevel: "info",
});

// The Excalidraw drawer (@excalidraw/excalidraw and React, fonts as base64) is a classic script too,
// loaded only on a page with an Excalidraw figure. No editor is mounted; the stubs of
// scripts/excalidraw-bundle.mjs remove the locales, Mermaid, and the worker and WebAssembly font subsetting.
const excalidraw = await build(excalidrawBundleOptions({ metafile: true }));

// The draw.io drawer is a classic script too, loaded only on a page with a draw.io figure: the
// prologue, the two vendored viewer files (verbatim, checked by sha256) and the drawer, joined by
// scripts/drawio-bundle.mjs. Like the other bundles it reads src/ and writes out/ in the working
// directory; the vendored files come from the folder of this script, wherever it is run from.
mkdirSync("out/bundle/drawio", { recursive: true });
const drawioMetafiles = [];
writeFileSync("out/bundle/drawioPreview.js", await buildDrawioBundle({ onMetafile: (metafile) => drawioMetafiles.push(metafile) }));

const require = createRequire(import.meta.url);

// The page stylesheet and the build-time values of the page come from TypeScript modules that run
// once here, in Node (src/core/preview/pageBuildEntry.ts).
const pageAssets = await build({
  entryPoints: ["src/core/preview/pageBuildEntry.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  minify: true,
  write: false,
  logLevel: "info",
});
const pageAssetsModule = { exports: {} };
new Function("module", "exports", "require", pageAssets.outputFiles[0].text)(pageAssetsModule, pageAssetsModule.exports, require); // nosemgrep: js-new-function -- build time only: runs the page assets module esbuild just bundled from src/; never shipped
mkdirSync("out/bundle", { recursive: true });
writeFileSync("out/bundle/preview.css", pageAssetsModule.exports.previewStylesheet(), "utf8");

// The preview runtime is a browser bundle with normal imports (src/page/main.ts), loaded by the page
// as a cacheable file next to the JSON element that carries its boot context (PERF-11).
const preview = await build({
  ...pageBundleOptions({ highlightLanguages: pageAssetsModule.exports.highlightLanguages(), minify: true }),
  outfile: "out/bundle/preview.js",
  metafile: true,
});

const katexDirectory = path.dirname(require.resolve("katex"));
const mathAssets = "out/bundle/katex";
mkdirSync(mathAssets, { recursive: true });
cpSync(path.join(katexDirectory, "katex.min.css"), path.join(mathAssets, "katex.min.css"));
cpSync(path.join(katexDirectory, "fonts"), path.join(mathAssets, "fonts"), { recursive: true });
cpSync(path.join(katexDirectory, "..", "LICENSE"), path.join(mathAssets, "LICENSE"));
const plantUmlDirectory = path.dirname(require.resolve("@plantuml/core/package.json"));
mkdirSync("out/bundle/plantuml", { recursive: true });
cpSync(path.join(plantUmlDirectory, "LICENSE"), "out/bundle/plantuml/LICENSE");
// The licences of the Excalidraw bundle: Excalidraw and the fonts (scripts/excalidraw-licenses.txt, the
// package has no LICENSE file), then React and React DOM from their packages.
mkdirSync("out/bundle/excalidraw", { recursive: true });
const reactLicenses = ["react", "react-dom"].map((name) => {
  const licenseFile = path.join(path.dirname(require.resolve(`${name}/package.json`)), "LICENSE");
  return `==== ${name} ====\n\n${readFileSync(licenseFile, "utf8")}`;
});
writeFileSync("out/bundle/excalidraw/LICENSE", [readFileSync(fileURLToPath(new URL("./scripts/excalidraw-licenses.txt", import.meta.url)), "utf8"), ...reactLicenses].join("\n"), "utf8");
// The licences of the draw.io bundle: the notices of the libraries in the viewer
// (scripts/drawio-notices.txt), then draw.io's own LICENSE from vendor/drawio/.
writeFileSync("out/bundle/drawio/LICENSE", [
  readFileSync(fileURLToPath(new URL("./scripts/drawio-notices.txt", import.meta.url)), "utf8"),
  readDrawioVendor().files["LICENSE"].toString("utf8"),
].join(""), "utf8");

// The same assets as text modules, for the standalone page of a host that serves no file by URL
// (out/embed/page/, not in the VSIX).
await buildEmbedPageAssets({
  metafiles: {
    runtime: [preview.metafile],
    vega: [vega.metafile],
    plantuml: [plantuml.metafile],
    excalidraw: [excalidraw.metafile],
    drawio: drawioMetafiles,
  },
  katexStylesheet: pageAssetsModule.exports.standaloneKatexStylesheet(
    readFileSync(path.join(katexDirectory, "katex.min.css"), "utf8"),
    (font) => `data:font/woff2;base64,${readFileSync(path.join(katexDirectory, font)).toString("base64")}`,
  ),
});

// What ships in the VSIX, for the audit (scripts/audit-shipped.mjs): the builds of out/bundle/.
// drawioPreview.js is joined from parts, whose metafiles count.
const shipped = [extension, renderWorker, lazy, mermaid, vega, plantuml, excalidraw, preview].map((result) => result.metafile);
writeShippedList("vsix", {
  files: [...javaScriptOutputs(shipped), "out/bundle/drawioPreview.js"],
  packages: bundledPackages([...shipped, ...drawioMetafiles]),
});
