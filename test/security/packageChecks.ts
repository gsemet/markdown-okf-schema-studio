/** What the package tests of this folder check about an installation and its package, at a given root. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

/** The files of `out/bundle` that the extension and the preview page load by name. */
export const LOADED_BUNDLES = [
  "extension.js",
  "renderWorker.js",
  "lazy/highlight.js",
  "lazy/katex.js",
  "preview.js",
  "preview.css",
  "mermaidPreview.js",
  "vegaPreview.js",
  "plantumlPreview.js",
  "excalidrawPreview.js",
  "drawioPreview.js",
  "katex/katex.min.css",
  "plantuml/LICENSE",
  "excalidraw/LICENSE",
  "drawio/LICENSE",
];

interface LockEntry {
  readonly version?: string;
  readonly resolved?: string;
}

export function readText(root: string, ...segments: string[]): string {
  return fs.readFileSync(path.join(root, ...segments), "utf8");
}

export function lockedPackages(root: string, ...segments: string[]): Record<string, LockEntry> {
  return (JSON.parse(readText(root, ...segments)) as { packages: Record<string, LockEntry> }).packages;
}

/** The installation under `root`: pinned Node.js, the lock file's versions, the official registry. */
export function assertPinnedInstall(root: string): void {
  assert.equal(readText(root, ".nvmrc").trim(), "24", ".nvmrc pins another Node.js version");
  assert.equal(process.versions.node.split(".")[0], "24",
    `this run uses Node.js ${process.versions.node}, not the pinned major 24`);
  const locked = lockedPackages(root, "package-lock.json");
  const installed = lockedPackages(root, "node_modules", ".package-lock.json");
  assert.ok(Object.keys(installed).length > 0, "npm records no installed package");
  for (const [name, entry] of Object.entries(installed)) {
    assert.equal(entry.version, locked[name]?.version, `${name} is installed in another version than the locked one`);
  }
  for (const [name, entry] of [...Object.entries(locked), ...Object.entries(installed)]) {
    if (entry.resolved === undefined) continue;
    assert.equal(new URL(entry.resolved).origin, "https://registry.npmjs.org", `${name} comes from ${entry.resolved}`);
  }
}

/** The built-in PlantUML engine: one exact version, and that version installed under `root`. */
export function assertExactEngine(root: string): void {
  const manifest = JSON.parse(readText(root, "package.json")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const pin = { ...manifest.dependencies, ...manifest.devDependencies }["@plantuml/core"] ?? "";
  assert.match(pin, /^\d+\.\d+\.\d+$/u, `@plantuml/core is not pinned to one exact version: "${pin}"`);
  assert.equal(lockedPackages(root, "node_modules", ".package-lock.json")["node_modules/@plantuml/core"]?.version, pin,
    "the installed PlantUML engine is not the pinned one");
}

/** The files below `folder` of `root`, as the forward-slash paths the packaging tool prints. */
export function filesUnder(root: string, folder: string): string[] {
  return fs.readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => fs.statSync(path.join(root, folder, name)).isFile())
    .map((name) => `${folder}/${name.replace(/\\/gu, "/")}`)
    .sort();
}
