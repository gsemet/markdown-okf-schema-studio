/**
 * The esbuild plugin of the Excalidraw drawer bundle (`out/bundle/excalidrawPreview.js`). The
 * package `@excalidraw/excalidraw` is the whole editor; the preview only runs `restore` and
 * `exportToSvg`, so everything the export never reaches, and everything the page's Content Security
 * Policy refuses, is replaced by an empty module. `STUBBED_MODULES` is the list, with the reason of
 * each (the pull request lists them).
 */

/**
 * @typedef {{ name: string; why: string; test: (path: string, importer: string) => boolean }} Stub
 */

const inExcalidraw = (importer) => /[\\/]@excalidraw[\\/]excalidraw[\\/]dist[\\/]prod[\\/]/u.test(importer);

/** @type {readonly Stub[]} */
export const STUBBED_MODULES = [
  {
    name: "@excalidraw/mermaid-to-excalidraw",
    why: "converts Mermaid text to a scene (the editor's paste feature); it would pull Mermaid into the bundle",
    test: (path) => path === "@excalidraw/mermaid-to-excalidraw",
  },
  {
    name: "the 55 locale files (locales/*.js)",
    why: "the editor's interface texts (about 1.7 MB); a drawing has none",
    test: (path, importer) => inExcalidraw(importer) && /(?:^|\/)locales\/[^/]+\.js$/u.test(path),
  },
  {
    name: "subset-worker.chunk.js, subset-shared.chunk.js",
    why: "font subsetting for the export: it starts a Worker and runs WebAssembly (harfbuzz, woff2, about 1.8 MB), which the page's policy refuses; the preview embeds whole font files instead",
    test: (path, importer) => inExcalidraw(importer) && /(?:^|\/)subset-(?:worker|shared)\.chunk\.js$/u.test(path),
  },
  {
    name: "canvas-roundrect-polyfill",
    why: "adds roundRect to old canvases; the preview's Chromium has it",
    test: (path) => path === "canvas-roundrect-polyfill",
  },
  {
    name: "image-blob-reduce, pica",
    why: "resize a picture the editor inserts (pica starts workers); a drawing's pictures are already in the scene",
    test: (path, importer) => (path === "image-blob-reduce" || path === "pica") && inExcalidraw(importer),
  },
];

/** @returns {import("esbuild").Plugin} */
export function excalidrawStubPlugin() {
  return {
    name: "excalidraw-stubs",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind !== "dynamic-import" && args.kind !== "import-statement") return undefined;
        return STUBBED_MODULES.some((stub) => stub.test(args.path, args.importer))
          ? { path: args.path, namespace: "excalidraw-stub" }
          : undefined;
      });
      build.onLoad({ filter: /.*/, namespace: "excalidraw-stub" }, () => ({ contents: "export {};", loader: "js" }));
    },
  };
}
