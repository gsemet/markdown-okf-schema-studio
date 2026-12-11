/**
 * The bundle of the web host (`out/embed/host/`): `src/host-web/index.ts` with its dynamic imports as
 * chunks, built for a browser as ES modules. `@studio/embed-page-assets`, the specifier the entry
 * imports for the text of each page asset, is aliased to the built index of the assets
 * (`out/embed/page/index.js`, written by `scripts/embed-page-assets.mjs` as part of `npm run bundle`),
 * so run `npm run bundle` first. The options are exported so that the package step of the embeddable
 * Studio builds from the same entry and the same asset lookup; nothing of `out/embed/` ships in the
 * VSIX (`.vscodeignore`). Run as a script (`npm run bundle:web-host`), it reads and writes in the
 * working directory, like `esbuild.mjs`.
 */

import { build } from "esbuild";
import { existsSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { browserBundleOptions } from "./check-browser-build.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

/** The folder the bundle is written to, relative to the working directory. */
export const WEB_HOST_OUTPUT = "out/embed/host";

/** The built index of the page assets, relative to the working directory. */
export const PAGE_ASSETS_INDEX = "out/embed/page/index.js";

/**
 * The esbuild options of the web host bundle, with the paths of the working directory `cwd`.
 *
 * @param {{ cwd?: string; minify?: boolean }} [options] `cwd` holds `out/embed/page/` (the process
 * directory by default)
 * @returns {import("esbuild").BuildOptions}
 */
export function webHostBundleOptions({ cwd = process.cwd(), minify = false } = {}) {
  const shared = browserBundleOptions();
  return {
    ...shared,
    absWorkingDir: cwd,
    entryPoints: [path.join(root, "src/host-web/index.ts")],
    outdir: path.join(cwd, WEB_HOST_OUTPUT),
    format: "esm",
    splitting: true,
    minify,
    alias: { ...shared.alias, "@studio/embed-page-assets": path.join(cwd, PAGE_ASSETS_INDEX) },
  };
}

/**
 * Builds `out/embed/host/`; rejects when the page assets are not built.
 *
 * @param {{ cwd?: string; minify?: boolean }} [options]
 * @returns {Promise<void>}
 */
export async function buildWebHost(options = {}) {
  const { cwd = process.cwd() } = options;
  if (!existsSync(path.join(cwd, PAGE_ASSETS_INDEX))) {
    throw new Error(`${PAGE_ASSETS_INDEX} is missing: run \`npm run bundle\` before the web host bundle`);
  }
  await build(webHostBundleOptions(options));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // No top-level await: a test loads this module with `require`.
  buildWebHost().then(() => console.log(`Web host built: ${WEB_HOST_OUTPUT}/`), (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
