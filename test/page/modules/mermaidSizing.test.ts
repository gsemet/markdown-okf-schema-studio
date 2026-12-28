import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { diagramSizing, USE_MAX_WIDTH_SECTIONS } from "../../../src/page/modules/mermaidSizing";
import { MERMAID_12_LAYOUTS } from "../../shared/mermaid12Layouts";

const modules = path.resolve(__dirname, "../../../../node_modules");
const packages = path.join(modules, "@mermaid-js");
const load = async <T>(...parts: string[]): Promise<T> => await import(pathToFileURL(path.join(...parts)).href) as T;

/** Every section the installed Mermaid declares or reads `useMaxWidth` in. */
async function installedSections(): Promise<string[]> {
  const keys = await load<{ KEY_TREE: Record<string, unknown> }>(packages, "core/dist/config/generated/keys.js");
  const declared = Object.entries(keys.KEY_TREE)
    .filter(([, value]) => typeof value === "object" && value !== null && "useMaxWidth" in value)
    .map(([name]) => name);
  const read = fs.readdirSync(packages).filter((name) => name.startsWith("diagram-")).flatMap((name) => {
    const dist = path.join(packages, name, "dist");
    return fs.readdirSync(dist, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".js"))
      .flatMap((file) => Array.from(fs.readFileSync(path.join(dist, file), "utf8")
        .matchAll(/config\.(\w+)\?\.useMaxWidth/gu), (found) => found[1]!));
  });
  assert.ok(declared.length > 0 && read.length > 0, "the installed packages are read");
  return [...new Set([...declared, ...read])].sort();
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S6
test("every installed diagram type that reads useMaxWidth is in the page's list, so it keeps its natural width", async () => {
  const listed = new Set(USE_MAX_WIDTH_SECTIONS);
  assert.deepEqual((await installedSections()).filter((name) => !listed.has(name)), [],
    "add these sections to USE_MAX_WIDTH_SECTIONS");
  const sizing = diagramSizing();
  for (const name of USE_MAX_WIDTH_SECTIONS) assert.equal(sizing[name]!.useMaxWidth, false, name);
});

/** The diagram types the installed Mermaid lays out as graphs, whose layout the configuration names. */
async function installedGraphTypes(): Promise<string[]> {
  const found: string[] = [];
  for (const name of fs.readdirSync(packages).filter((entry) => entry.startsWith("diagram-"))) {
    const plugins = Object.values(await load<Record<string, unknown>>(packages, name, "dist/plugin.js"));
    for (const plugin of plugins as ReadonlyArray<{ id?: string; layoutKind?: string } | undefined>) {
      if (plugin?.layoutKind === "graph") found.push(plugin.id!);
    }
  }
  return found.sort();
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("every graph diagram type Mermaid 12 laid out by ELK is given ELK, and no other type is", async () => {
  const types = await installedGraphTypes();
  assert.deepEqual(types, Object.keys(MERMAID_12_LAYOUTS).sort(),
    "enter in MERMAID_12_LAYOUTS what Mermaid 12 did with each graph type, then give ELK in SECTION_LAYOUTS where it did");
  const sizing = diagramSizing();
  for (const type of types) {
    assert.equal(sizing[type]?.layout, MERMAID_12_LAYOUTS[type] === "elk" ? "elk" : undefined, type);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("a keyword that reads another type's section with a layout of its own keeps that layout", async () => {
  const registry = await load<{ FIRST_PARTY: ReadonlyArray<{ section?: string; layout?: string }> }>(
    modules, "mermaid/dist/generated/registry.gen.js");
  const own = registry.FIRST_PARTY.filter((row) => row.section && row.layout);
  assert.ok(own.some((row) => row.section === "swimlane"), "the installed Mermaid's registry is read");
  const sizing = diagramSizing();
  for (const row of own) assert.equal(sizing[row.section!]?.layout, row.layout, row.section);
});
