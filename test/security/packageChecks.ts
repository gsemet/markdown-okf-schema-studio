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

/** Every setting the extension contributes, sorted. */
export const STUDIO_SETTINGS: readonly string[] = [
  "comments.authorName",
  "editing.defaultPaletteMode",
  "frontmatter.allowOutsideWorkspaceLinks",
  "frontmatter.bundleRoot",
  "frontmatter.projectRoot",
  "frontmatter.propertiesTable",
  "frontmatter.strictAdditionalProperties",
  "plantuml.jarPath",
  "plantuml.useJar",
  "preview.codeBlocks.darkBackground",
  "preview.codeBlocks.lineNumbers",
  "preview.hiddenComments",
  "preview.incrementalUpdates",
  "preview.listItemsInToc",
  "preview.markEditorSelection",
  "preview.maxContentWidth",
  "preview.rawCopy.balanceEdges",
  "preview.scrollEditorWithPreview",
  "preview.scrollPreviewWithEditor",
  "preview.showComments",
  "preview.showIncomingChanges",
  "preview.stickyHeadingDepth",
].map((name) => `markdownOkfSchemaStudio.${name}`);

/** The groups of the settings editor, in the order it shows them. */
const SETTING_GROUPS = ["Preview", "Editing", "Frontmatter", "Comments", "PlantUML"];

interface ContributedSetting {
  readonly type?: string | string[];
  readonly default?: unknown;
  readonly order?: number;
  readonly description?: string;
  readonly markdownDescription?: string;
}

export interface SettingGroup {
  readonly title: string;
  readonly order: number;
  readonly properties: Record<string, ContributedSetting>;
}

function isOfType(value: unknown, type: string): boolean {
  if (type === "array") return Array.isArray(value);
  if (type === "null") return value === null;
  if (type === "integer") return Number.isInteger(value);
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  return typeof value === type;
}

/**
 * The groups of a manifest as the settings editor lists them, groups by their order then settings by
 * theirs; fails when a group or a setting is missing or out of place, or lacks a default of its type
 * or a description.
 */
export function readSettingGroups(manifest: { contributes: { configuration: SettingGroup[] } }): Array<{ title: string; settings: string[] }> {
  const groups = [...manifest.contributes.configuration].sort((left, right) => left.order - right.order);
  assert.deepEqual(groups.map((group) => group.title), SETTING_GROUPS, "the groups are not in their order");
  const listed = groups.map((group) => {
    const settings = Object.entries(group.properties).sort(([, left], [, right]) => left.order! - right.order!);
    const prefix = `markdownOkfSchemaStudio.${group.title.toLowerCase()}.`;
    for (const [key, setting] of settings) {
      assert.ok(key.startsWith(prefix), `${key} is not in the group its key names`);
      assert.ok(Number.isInteger(setting.order), `${key} has no place in its group`);
      assert.ok(setting.default !== undefined, `${key} has no default`);
      const types = [setting.type ?? []].flat();
      assert.ok(types.some((type) => isOfType(setting.default, type)), `${key} has a default that is not of its type`);
      assert.ok((setting.markdownDescription ?? setting.description ?? "").trim() !== "", `${key} has no description`);
    }
    assert.equal(new Set(settings.map(([, setting]) => setting.order)).size, settings.length, `two settings of ${group.title} have the same place`);
    return { title: group.title, settings: settings.map(([key]) => key) };
  });
  assert.deepEqual(listed.flatMap((group) => group.settings).sort(), [...STUDIO_SETTINGS], "the settings listed are not those of the Studio");
  return listed;
}
