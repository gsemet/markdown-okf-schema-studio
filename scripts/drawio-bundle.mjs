import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { build } from "esbuild";

/**
 * The draw.io drawer bundle (`out/bundle/drawioPreview.js`): the concatenation of the prologue, the
 * two vendored viewer files and the drawer, shared by the bundle step (`esbuild.mjs`) and the test
 * harness, so both build the same bytes. The vendored files are read from `vendor/drawio/` next to
 * this script (never from the working directory: `builtPackage.test.ts` builds from a temporary
 * folder) and checked against the sha256 in `SOURCE.json` first.
 */

/** The folder of the vendored files, as a file URL (ending in a slash). */
export const DRAWIO_VENDOR_URL = new URL("../vendor/drawio/", import.meta.url);

/** The two files that run in the page, in the order they run. */
export const DRAWIO_VENDORED_SCRIPTS = ["viewer-static.min.js", "stencils.min.js"];

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * Reads the vendored files and `SOURCE.json`, and throws when one file differs from its recorded
 * size or sha256.
 *
 * @param {URL | string} [vendorDirectory]
 * @returns {{ source: { repository: string; tag: string; commit: string; files: Record<string, { path: string; bytes: number; sha256: string }> }; files: Record<string, Buffer> }}
 */
export function readDrawioVendor(vendorDirectory = DRAWIO_VENDOR_URL) {
  const directory = typeof vendorDirectory === "string" ? pathToFileURL(path.join(vendorDirectory, path.sep)) : vendorDirectory;
  const source = JSON.parse(readFileSync(new URL("SOURCE.json", directory), "utf8"));
  const files = {};
  for (const [name, expected] of Object.entries(source.files)) {
    const bytes = readFileSync(new URL(name, directory));
    const actual = sha256(bytes);
    if (bytes.length !== expected.bytes || actual !== expected.sha256) {
      throw new Error(
        `vendor/drawio/${name} does not match SOURCE.json (expected ${expected.bytes} bytes, sha256 ${expected.sha256}; found ${bytes.length} bytes, sha256 ${actual}). `
        + "The vendored files are never edited: restore them, or run `just update-drawio TAG`.",
      );
    }
    files[name] = bytes;
  }
  for (const name of [...DRAWIO_VENDORED_SCRIPTS, "LICENSE"]) {
    if (!(name in files)) throw new Error(`vendor/drawio/SOURCE.json does not list ${name}.`);
  }
  return { source, files };
}

/**
 * One IIFE of the project's own code, for the part before or after the vendored files.
 *
 * @param {string} entry relative to esbuild's working directory
 * @param {{ minify: boolean; absWorkingDir?: string; onMetafile?: (metafile: import("esbuild").Metafile) => void }} options
 */
async function ownPart(entry, { minify, absWorkingDir, onMetafile }) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: "browser",
    target: "es2020",
    format: "iife",
    minify,
    logLevel: "silent",
    metafile: onMetafile !== undefined,
    ...(absWorkingDir === undefined ? {} : { absWorkingDir }),
  });
  if (result.metafile) onMetafile?.(result.metafile);
  // esbuild opens a module's output with a top-level "use strict": that would make the whole script
  // strict, and the vendored viewer assigns undeclared globals (`mxForceIncludes = false`). The
  // directive moves inside the IIFE, so only the project's own code stays strict.
  const text = result.outputFiles[0].text.replace(/^"use strict";\s*\(\(\)\s*=>\s*\{/u, '(() => {"use strict";');
  return Buffer.from(text, "utf8");
}

/**
 * The bytes of `drawioPreview.js`: the prologue (only sets globals), `viewer-static.min.js`,
 * `stencils.min.js` (both verbatim), then the drawer. Each part ends with a newline and a `;` guard,
 * so a minified file never joins the next one. The vendored code is not passed through esbuild: it
 * relies on its top-level declarations becoming globals.
 *
 * @param {{ minify?: boolean; absWorkingDir?: string; vendorDirectory?: URL | string; onMetafile?: (metafile: import("esbuild").Metafile) => void }} [options]
 * `onMetafile` receives the metafile of each part of the project's own code
 * @returns {Promise<Buffer>}
 */
export async function buildDrawioBundle({ minify = true, absWorkingDir, vendorDirectory, onMetafile } = {}) {
  const { files } = readDrawioVendor(vendorDirectory);
  const guard = Buffer.from("\n;\n", "utf8");
  const prologue = await ownPart("src/page/modules/drawioPrologue.ts", { minify, absWorkingDir, onMetafile });
  const drawer = await ownPart("src/page/modules/drawioPreview.ts", { minify, absWorkingDir, onMetafile });
  return Buffer.concat([prologue, guard, ...DRAWIO_VENDORED_SCRIPTS.flatMap((name) => [files[name], guard]), drawer, guard]);
}
