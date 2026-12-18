// The browser build of the core and the session: bundles the browser render worker and every module of
// src/session, src/host-memory and src/host-web for a browser, and the web host's entry
// (src/host-web/index.ts, with its dynamic imports), and fails when a module is missing or a Node built-in
// is reached. `tsc -p scripts/tsconfig.browser.json` (the other half of `npm run check:browser`) checks the
// types. Nothing of these bundles ships (.vscodeignore leaves .artifacts/ out of the VSIX); run as a
// script, they are written to .artifacts/browser-build/check/.
import { build } from "esbuild";
import { readdirSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { mystPatchPlugin } from "./myst-patches.mjs";
import { jsYamlAlias } from "./page-bundle.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

/**
 * What a browser build replaces, as `scripts/tsconfig.browser.json` does for the type-check: `node:path` by
 * the path shim, and the lazy modules by those a browser bundle imports at its top.
 *
 * @type {import("esbuild").Plugin}
 */
const browserModules = {
  name: "browser-modules",
  setup(plugin) {
    plugin.onResolve({ filter: /^node:path$/ }, () => ({ path: path.join(root, "src/core/path/browserPath.ts") }));
    plugin.onResolve({ filter: /^\.\/lazyModules$/ }, (args) => ({ path: path.join(args.resolveDir, "lazyModules.browser.ts") }));
  },
};

/**
 * `@studio/embed-page-assets`, the specifier of the page assets that `scripts/web-host-bundle.mjs` aliases to the
 * built index, as an index of no asset: the check bundles the code, not the assets.
 *
 * @type {import("esbuild").Plugin}
 */
const emptyPageAssets = {
  name: "empty-page-assets",
  setup(plugin) {
    plugin.onResolve({ filter: /^@studio\/embed-page-assets$/ }, (args) => ({ path: args.path, namespace: "empty-page-assets" }));
    plugin.onLoad({ filter: /.*/, namespace: "empty-page-assets" }, () => ({ contents: "export default {};", loader: "js" }));
  },
};

/**
 * The esbuild options of a browser bundle of this repository's core, without its entry and output.
 *
 * @returns {import("esbuild").BuildOptions}
 */
export function browserBundleOptions() {
  return {
    absWorkingDir: root,
    bundle: true,
    platform: "browser",
    target: "es2022",
    format: "iife",
    alias: jsYamlAlias,
    plugins: [mystPatchPlugin, browserModules],
    logLevel: "warning",
  };
}

/** The TypeScript modules under `folder`, relative to the repository. */
function modulesOf(folder) {
  return readdirSync(path.join(root, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

/**
 * An entry that keeps every export of the session and of the in-memory host, so all their code is
 * bundled. The worker is left out: it is an entry of its own, which serves as soon as it is loaded.
 */
function sessionEntry() {
  // The public entry is also bundled apart; browser clients can import it transitively.
  return [...modulesOf("src/session"), ...modulesOf("src/host-memory"), ...modulesOf("src/host-web")]
    .filter((file) => file !== "src/host-memory/browserRenderWorker.ts" && file !== "src/host-web/index.ts" && !file.endsWith(".d.ts"))
    .map((file, index) => `export * as module${index} from "./${file.slice(0, -".ts".length)}";`)
    .join("\n");
}

/**
 * Why `result` is no browser bundle: a warning, an import or a `require` its output still resolves at
 * run time, or a module a package replaces by nothing in a browser (a Node built-in it needs).
 *
 * @param {import("esbuild").BuildResult<{ metafile: true }>} result
 * @param {string} script the bundled code
 * @returns {string[]}
 */
function problemsOf(result, script) {
  const problems = result.warnings.map((warning) => `${warning.location?.file ?? "?"}: ${warning.text}`);
  for (const [file, output] of Object.entries(result.metafile.outputs)) {
    for (const imported of output.imports) problems.push(`${file}: "${imported.path}" is not bundled`);
  }
  for (const file of Object.keys(result.metafile.inputs)) {
    if (file.startsWith("(disabled)")) problems.push(`${file}: replaced by an empty module`);
  }
  // The helper esbuild adds for a `require` it could not bundle.
  if (script.includes("Dynamic require of")) problems.push("a `require` call is left in the bundle");
  return problems;
}

/**
 * Builds `<outdir>/renderWorker.js`, `<outdir>/session.js` and `<outdir>/hostWeb.js` (`outdir` relative to the repository);
 * rejects when a module is missing or a Node built-in is reached.
 *
 * @param {string} outdir
 * @returns {Promise<void>}
 */
export async function buildBrowserBundles(outdir) {
  const entries = {
    renderWorker: { entryPoints: ["src/host-memory/browserRenderWorker.ts"] },
    session: {
      stdin: { contents: sessionEntry(), resolveDir: root, loader: /** @type {const} */ ("ts") },
      plugins: [...(browserBundleOptions().plugins ?? []), emptyPageAssets],
    },
    hostWeb: { entryPoints: ["src/host-web/index.ts"], plugins: [...(browserBundleOptions().plugins ?? []), emptyPageAssets] },
  };
  for (const [name, entry] of Object.entries(entries)) {
    const outfile = path.join(outdir, `${name}.js`);
    const result = await build({ ...browserBundleOptions(), ...entry, outfile, metafile: true });
    const problems = problemsOf(result, readFileSync(path.resolve(root, outfile), "utf8"));
    if (problems.length > 0) throw new Error(`${name}.js is no browser bundle:\n${problems.join("\n")}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // No top-level await: the tests load this module with `require`.
  const outdir = ".artifacts/browser-build/check";
  buildBrowserBundles(outdir).then(() => console.log(`Browser bundles built: ${outdir}/`));
}
