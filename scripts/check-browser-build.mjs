// The browser build of the core and the session: bundles the browser render worker and every module of
// src/session and src/host-memory for a browser, and fails when a module is missing or a Node built-in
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
  return [...modulesOf("src/session"), ...modulesOf("src/host-memory")]
    .filter((file) => file !== "src/host-memory/browserRenderWorker.ts")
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
 * Builds `<outdir>/renderWorker.js` and `<outdir>/session.js` (`outdir` relative to the repository);
 * rejects when a module is missing or a Node built-in is reached.
 *
 * @param {string} outdir
 * @returns {Promise<void>}
 */
export async function buildBrowserBundles(outdir) {
  const entries = {
    renderWorker: { entryPoints: ["src/host-memory/browserRenderWorker.ts"] },
    session: { stdin: { contents: sessionEntry(), resolveDir: root, loader: /** @type {const} */ ("ts") } },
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
