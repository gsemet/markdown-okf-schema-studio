/**
 * The assets of the standalone page as ES modules (`out/embed/page/`), called by `esbuild.mjs` after
 * its bundles. Each module's default export is the text a host writes into the page
 * (`assembleStandalonePage`, `src/core/preview/standalonePage.ts`) or starts as its render worker;
 * `index.js` maps each asset name to the import of its module, so a consuming build makes each one a
 * chunk and loads it when it is asked for. Next to each module, `<asset>.packages.json` lists the npm
 * packages it bundles, from its esbuild metafile; next to them, the licences of the engines.
 * Nothing of out/embed/ ships in the VSIX (.vscodeignore).
 *
 * Like `esbuild.mjs`, it reads `src/` and writes `out/` in the working directory.
 */

import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

import { browserBundleOptions } from "./check-browser-build.mjs";
import { readDrawioVendor } from "./drawio-bundle.mjs";
import { mermaidBundleOptions } from "./page-bundle.mjs";

const OUTPUT = "out/embed/page";

/** The engines whose licence file `esbuild.mjs` writes under `out/bundle/<name>/`. */
const LICENSED = ["katex", "plantuml", "excalidraw", "drawio"];

const require = createRequire(import.meta.url);

/** @param {string} directory of an installed package */
function packageOf(directory) {
  const manifest = JSON.parse(readFileSync(path.join(directory, "package.json"), "utf8"));
  const license = manifest.license ?? manifest.licenses?.map((item) => item.type).join(" OR ") ?? "";
  return { name: manifest.name, version: manifest.version, license: typeof license === "string" ? license : license.type };
}

/**
 * The packages whose code is in the output of the builds, one line per name and version.
 *
 * @param {readonly import("esbuild").Metafile[]} metafiles
 * @returns {{ name: string; version: string; license: string }[]}
 */
export function bundledPackages(metafiles) {
  const directories = new Set();
  for (const metafile of metafiles) {
    for (const output of Object.values(metafile.outputs)) {
      for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
        // The last node_modules/ of the path: a nested install is its own package.
        const found = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//u.exec(input.replaceAll("\\", "/"));
        if (found && bytesInOutput > 0) directories.add(found[1]);
      }
    }
  }
  const packages = new Map([...directories].map((directory) => {
    const item = packageOf(path.resolve(directory));
    return [`${item.name}@${item.version}`, item];
  }));
  return [...packages.keys()].sort().map((key) => packages.get(key));
}

/** The text and the packages of a build of one entry that writes no file. */
async function builtAsset(options) {
  const result = await build({ ...options, write: false, metafile: true });
  return { text: result.outputFiles[0].text, packages: bundledPackages([result.metafile]), metafile: result.metafile };
}

/** The Mermaid renderer as one classic script: a page that loads no file has no module chunks. */
function mermaidAsset() {
  return builtAsset({ ...mermaidBundleOptions(), splitting: false, format: "iife" });
}

/** The browser render worker (part of the web host, not of the page) as one classic script. */
export async function renderWorkerAsset() {
  return builtAsset({
    ...browserBundleOptions(),
    absWorkingDir: process.cwd(),
    entryPoints: ["src/host-memory/browserRenderWorker.ts"],
    outdir: OUTPUT,
    minify: true,
  });
}

/**
 * Writes the asset modules, their package lists, the index and the licences.
 *
 * @param {object} options
 * @param {Record<"runtime" | "vega" | "plantuml" | "excalidraw" | "drawio", import("esbuild").Metafile[]>} options.metafiles
 * of the builds of `esbuild.mjs` whose output in `out/bundle/` is an asset
 * @param {string} options.katexStylesheet the KaTeX stylesheet with its fonts as `data:` URLs
 * @returns {Promise<void>}
 */
export async function buildEmbedPageAssets({ metafiles, katexStylesheet }) {
  const bundled = (file) => readFileSync(path.join("out/bundle", file), "utf8");
  const fromBundle = (file, name) => ({ text: bundled(file), packages: bundledPackages(metafiles[name]) });
  const vendor = readDrawioVendor().source;
  const drawio = fromBundle("drawioPreview.js", "drawio");
  // The viewer is no npm package: its release of the vendored files.
  drawio.packages.push({ name: "draw.io", version: vendor.tag, license: "Apache-2.0" });
  const assets = {
    runtime: fromBundle("preview.js", "runtime"),
    styles: { text: bundled("preview.css"), packages: [] },
    katex: { text: katexStylesheet, packages: [packageOf(path.dirname(require.resolve("katex/package.json")))] },
    mermaid: await mermaidAsset(),
    plantuml: fromBundle("plantumlPreview.js", "plantuml"),
    vega: fromBundle("vegaPreview.js", "vega"),
    excalidraw: fromBundle("excalidrawPreview.js", "excalidraw"),
    drawio,
    "render-worker": await renderWorkerAsset(),
  };

  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });
  for (const [name, { text, packages }] of Object.entries(assets)) {
    writeFileSync(path.join(OUTPUT, `${name}.js`), `export default ${JSON.stringify(text)};\n`, "utf8");
    writeFileSync(path.join(OUTPUT, `${name}.packages.json`), `${JSON.stringify(packages, undefined, 2)}\n`, "utf8");
  }
  const imports = Object.keys(assets).map((name) => `  ${JSON.stringify(name)}: () => import("./${name}.js"),`);
  writeFileSync(path.join(OUTPUT, "index.js"), `export default {\n${imports.join("\n")}\n};\n`, "utf8");
  for (const name of LICENSED) {
    mkdirSync(path.join(OUTPUT, name), { recursive: true });
    cpSync(path.join("out/bundle", name, "LICENSE"), path.join(OUTPUT, name, "LICENSE"));
  }
}
