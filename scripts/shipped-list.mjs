/**
 * The list of one shipped target (the VSIX, the embed package or the Copilot canvas plugin): the
 * JavaScript files its build writes and the npm packages whose code is in them. The build writes it to
 * `out/reports/shipped/<target>.json` from its esbuild metafiles, and `scripts/audit-shipped.mjs`
 * (`just audit`) reads it. Nothing of `out/reports/` ships.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";

export const SHIPPED_FOLDER = "out/reports/shipped";
/** The page assets `esbuild.mjs` writes, which the embed package and the canvas plugin take. */
export const PAGE_FOLDER = "out/embed/page";

export const isJavaScript = (file) => /\.[cm]?js$/u.test(file);

/**
 * The JavaScript files the builds wrote, relative to `root` with `/`.
 *
 * @param {readonly import("esbuild").Metafile[]} metafiles
 * @param {{ base?: string; root?: string }} [folders] `base` is the folder the output paths of the
 * metafiles are relative to (the working directory of the build), `root` that of the result
 * @returns {string[]}
 */
export function javaScriptOutputs(metafiles, { base = process.cwd(), root = base } = {}) {
  return metafiles.flatMap((metafile) => Object.keys(metafile.outputs))
    .filter(isJavaScript)
    .map((output) => path.relative(root, path.resolve(base, output)).replaceAll("\\", "/"));
}

/**
 * The page assets that have a list of packages (`<asset>.packages.json`, from their metafiles) with
 * their index, and the packages of those lists.
 *
 * @param {string} root the folder that holds `out/`
 * @returns {{ files: string[]; packages: { name: string; version: string; license: string }[] }}
 */
export function pageAssets(root) {
  const folder = path.join(root, PAGE_FOLDER);
  const lists = readdirSync(folder).filter((name) => name.endsWith(".packages.json"));
  return {
    files: [...lists.map((name) => name.replace(/packages\.json$/u, "js")), "index.js"].map((name) => `${PAGE_FOLDER}/${name}`),
    packages: lists.flatMap((name) => JSON.parse(readFileSync(path.join(folder, name), "utf8"))),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-DELIV-052
/**
 * Writes the list of one target.
 *
 * @param {"vsix" | "embed" | "canvas"} target
 * @param {object} built
 * @param {string[]} built.files the JavaScript files the recorded builds account for
 * @param {{ name: string; version: string }[]} built.packages
 * @param {string} [built.root] the folder that holds `out/`
 */
export function writeShippedList(target, { files, packages, root = process.cwd() }) {
  // The draw.io viewer is no npm package but vendored files: npm knows no advisory of it.
  const byKey = new Map(packages.filter((item) => item.name !== "draw.io")
    .map(({ name, version }) => [`${name}@${version}`, { name, version }]));
  const list = { files: [...new Set(files)].sort(), packages: [...byKey.keys()].sort().map((key) => byKey.get(key)) };
  mkdirSync(path.join(root, SHIPPED_FOLDER), { recursive: true });
  writeFileSync(path.join(root, SHIPPED_FOLDER, `${target}.json`), `${JSON.stringify(list, undefined, 2)}\n`, "utf8");
}
