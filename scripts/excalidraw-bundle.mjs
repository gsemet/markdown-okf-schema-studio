/**
 * The esbuild plugin of the Excalidraw drawer bundle (`out/bundle/excalidrawPreview.js`). The
 * package `@excalidraw/excalidraw` is the whole editor; the preview only runs `restore` and
 * `exportToSvg`, so everything the export never reaches, and everything the page's Content Security
 * Policy refuses, is replaced by an empty module. `STUBBED_MODULES` is the list, with the reason of
 * each (the pull request lists them). The plugin also removes the Firebase web configuration of
 * excalidraw.com from the engine's build environment object (`STRIPPED_ENV_KEYS`): no code of the
 * bundle reads it, and its apiKey makes package registries refuse the extension.
 */

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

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

/**
 * Properties of the engine's build environment object (`dist/prod/chunk-*.js`, a hashed name that
 * changes with the version, so the plugin matches on content) that the bundle drops, with the reason.
 * @type {readonly { name: string; why: string }[]}
 */
export const STRIPPED_ENV_KEYS = [
  {
    name: "VITE_APP_FIREBASE_CONFIG",
    why: "the public Firebase web configuration of excalidraw.com, read by no code of the bundle (the export reads named properties of the object only); its apiKey makes package registries refuse the extension",
  },
];

/** The installed version of the engine, for the build errors. */
function excalidrawVersion() {
  const manifest = new URL("../node_modules/@excalidraw/excalidraw/package.json", import.meta.url);
  return JSON.parse(readFileSync(manifest, "utf8")).version;
}

const GOOGLE_API_KEY = /AIza[\w-]{35}/u;

/** @param {string} name */
const quotedProperty = (name) => new RegExp(`${name}:'[^']*',`, "gu");

/** @returns {import("esbuild").Plugin} */
export function excalidrawStubPlugin() {
  return {
    name: "excalidraw-stubs",
    setup(build) {
      let loadedModules = 0;
      let strippedModules = 0;
      build.onStart(() => {
        loadedModules = 0;
        strippedModules = 0;
      });
      // @implements_req SwRS-MDOKFSTUDIO-DIAG-131
      build.onLoad({ filter: /\.js$/, namespace: "file" }, async (args) => {
        if (!inExcalidraw(args.path)) return undefined;
        loadedModules += 1;
        const text = await readFile(args.path, "utf8");
        let stripped = text;
        let found = false;
        for (const { name } of STRIPPED_ENV_KEYS) {
          if (!text.includes(name)) continue;
          found = true;
          const occurrences = text.split(name).length - 1;
          const property = quotedProperty(name);
          if (occurrences !== 1 || (text.match(property)?.length ?? 0) !== 1) {
            return { errors: [{ text: `excalidraw-bundle: ${name} is not one quoted property in ${args.path}; review the strip for @excalidraw/excalidraw@${excalidrawVersion()}` }] };
          }
          stripped = stripped.replace(property, "");
        }
        if (!found) return undefined;
        if (GOOGLE_API_KEY.test(stripped)) {
          return { errors: [{ text: `excalidraw-bundle: ${args.path} still holds a Google API key after the strip; review the strip for @excalidraw/excalidraw@${excalidrawVersion()}` }] };
        }
        strippedModules += 1;
        return { contents: stripped, loader: "js" };
      });
      build.onEnd((result) => {
        // A build that bundles no module of the engine (packages left external) has nothing to strip.
        if (loadedModules === 0 || strippedModules > 0 || result.errors.length > 0) return;
        throw new Error(`excalidraw-bundle: no module of @excalidraw/excalidraw defines ${STRIPPED_ENV_KEYS[0].name}; review the strip for @excalidraw/excalidraw@${excalidrawVersion()}`);
      });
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
