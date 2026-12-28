import { fileURLToPath } from "node:url";

import { excalidrawStubPlugin } from "./excalidraw-bundle.mjs";

/**
 * The esbuild options of the preview page runtime (`out/bundle/preview.js`), shared by the bundle
 * step (`esbuild.mjs`) and the unit-test harness, which builds the same page without minifying it.
 * Paths are relative to esbuild's working directory (`absWorkingDir`, else the process directory).
 *
 * @param {{ highlightLanguages: readonly string[]; minify: boolean }} options
 * @returns {import("esbuild").BuildOptions}
 */
export function pageBundleOptions({ highlightLanguages, minify }) {
  return {
    entryPoints: ["src/page/main.ts"],
    bundle: true,
    platform: "browser",
    target: "es2022",
    format: "iife",
    minify,
    // The script is strict, like the "use strict" function the runtime used to be: esbuild emits the
    // directive because tsconfig.json sets "strict" (which implies alwaysStrict).
    // Build-time values the page reads as constants (see src/page/buildConstants.ts).
    // The measured zone's margin is left to its default (a test build sets it, see test/page/runtimeHarness.ts).
    define: { STUDIO_HIGHLIGHT_LANGUAGES: JSON.stringify(highlightLanguages), STUDIO_ZONE_MARGIN_VIEWPORTS: "undefined" },
    logLevel: "info",
  };
}

/** `js-yaml` aliased to the shim on `yaml` (`scripts/js-yaml-shim.mjs`). */
export const jsYamlAlias = { "js-yaml": fileURLToPath(new URL("./js-yaml-shim.mjs", import.meta.url)) };

// @implements_req SwRS-MDOKFSTUDIO-GFM-007
// @implements_req SwRS-MDOKFSTUDIO-MYST-008
/**
 * The extension host bundle (`out/bundle/extension.js`). Shiki and KaTeX load on first use from
 * `out/bundle/lazy/` (see {@link lazyModuleOptions}): the renderer reaches them through a `require`
 * call, which this plugin leaves as a runtime `require` of the lazy file instead of bundling it.
 * `js-yaml` (pulled in by the MyST engine only for `yaml.load`) is aliased to a shim on `yaml`.
 *
 * @param {{ minify?: boolean }} [options]
 * @returns {import("esbuild").BuildOptions}
 */
export function extensionBundleOptions({ minify = true } = {}) {
  /** @type {import("esbuild").Plugin} */
  const lazyRequires = {
    name: "lazy-requires",
    setup(build) {
      const lazyFiles = { "./highlight": "./lazy/highlight.js", katex: "./lazy/katex.js" };
      build.onResolve({ filter: /^(\.\/highlight|katex)$/ }, (args) => {
        const target = lazyFiles[args.path];
        return args.kind === "require-call" && target ? { path: target, external: true } : undefined;
      });
    },
  };
  return {
    entryPoints: ["src/extension.ts"],
    outfile: "out/bundle/extension.js",
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    sourcemap: true,
    minify,
    external: ["vscode"],
    alias: jsYamlAlias,
    plugins: [lazyRequires],
    logLevel: "info",
  };
}

/**
 * The modules the extension host loads on first use: the syntax highlighter (Shiki with its
 * grammars, about 2.3 MB) and KaTeX. Each is a CommonJS file next to `extension.js`.
 *
 * @param {{ katexEntry: string; minify?: boolean }} options `katexEntry` is the resolved KaTeX main file
 * @returns {import("esbuild").BuildOptions}
 */
export function lazyModuleOptions({ katexEntry, minify = true }) {
  return {
    entryPoints: { "lazy/highlight": "src/core/render/highlight.ts", "lazy/katex": katexEntry },
    outdir: "out/bundle",
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    sourcemap: true,
    minify,
    logLevel: "info",
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
/**
 * The Mermaid renderer of the page: an ES module with code splitting, so the diagram types a
 * document does not use, the ELK layout engine and the plugins (`@mermaid-js/*`) are separate chunks
 * fetched when needed instead of one script of several megabytes. Loaded with `<script type="module">`.
 *
 * @param {{ minify?: boolean }} [options]
 * @returns {import("esbuild").BuildOptions}
 */
export function mermaidBundleOptions({ minify = true } = {}) {
  return {
    entryPoints: ["src/page/modules/mermaidPreview.ts"],
    outdir: "out/bundle",
    chunkNames: "mermaid-chunks/[name]-[hash]",
    bundle: true,
    splitting: true,
    platform: "browser",
    target: "es2022",
    format: "esm",
    minify,
    logLevel: "info",
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-030
/**
 * The Excalidraw drawer of the page (`out/bundle/excalidrawPreview.js`): a classic script with the
 * Excalidraw package and React (only `restore` and `exportToSvg` run; no editor is mounted) and the
 * woff2 fonts as base64, loaded only on a page with an Excalidraw figure. The stub plugin removes
 * what the export never needs and what the page's policy refuses (see `excalidraw-bundle.mjs`).
 *
 * @param {{ minify?: boolean; entry?: string; outfile?: string; metafile?: boolean }} [options]
 * @returns {import("esbuild").BuildOptions}
 */
export function excalidrawBundleOptions({
  minify = true,
  entry = "src/page/modules/excalidrawPreview.ts",
  outfile = "out/bundle/excalidrawPreview.js",
  metafile = false,
} = {}) {
  return {
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: "browser",
    target: "es2020",
    format: "iife",
    minify,
    metafile,
    conditions: ["production"],
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".woff2": "base64" },
    plugins: [excalidrawStubPlugin()],
    logLevel: "info",
  };
}
