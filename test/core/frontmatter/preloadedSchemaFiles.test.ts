/**
 * Loads of the preloaded schema files that overlap, as two renders of a host with late files do:
 * what a later load found stays, whatever load ends last.
 */

import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { createPreloadedSchemaFiles } from "../../../src/core/frontmatter/preloadedSchemaFiles";
import type { FileSystem } from "../../../src/host-api/fileSystem";
import { createPlatformMemoryFileSystem } from "../../shared/memoryHostPaths";

const ROOT = path.resolve("/ws");
const DOCUMENT = path.join(ROOT, "docs", "a.md");
const FOLDER = path.join(ROOT, "_schema");
const SCHEMA = path.join(FOLDER, "note.schema.yaml");
const NEARER = path.join(ROOT, "docs", "_schema");
const NEARER_SCHEMA = path.join(NEARER, "note.schema.yaml");

/** Memory files whose next `readFile` answers, with what it read then, only once released. */
function holding() {
  const memory = createPlatformMemoryFileSystem();
  let held: { reached: () => void; released: Promise<void> } | undefined;
  // Folders a test removed: the memory files keep a folder once it exists.
  const gone = new Set<string>();
  const files: FileSystem = {
    ...memory,
    stat: (file) => (gone.has(file) ? Promise.reject(new Error(`gone: ${file}`)) : memory.stat(file)),
    readFile: async (file) => {
      const mine = held;
      held = undefined;
      const data = await memory.readFile(file);
      if (mine) {
        mine.reached();
        await mine.released;
      }
      return data;
    },
  };
  /** Holds the next read; `reached` resolves once it is waiting. */
  const hold = (): { reached: Promise<void>; release: () => void } => {
    let reached!: () => void;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => { reached = resolve; });
    held = { reached, released: new Promise<void>((resolve) => { release = resolve; }) };
    return { reached: waiting, release };
  };
  return { memory, files, gone, hold };
}

test("an older load that ends last does not replace what a newer one read", async () => {
  const { memory, files, hold } = holding();
  memory.addFile(SCHEMA, "old", 1);
  const preload = createPreloadedSchemaFiles(files);

  const gate = hold();
  const older = preload.prepare(DOCUMENT, ROOT);
  await gate.reached;
  memory.addFile(SCHEMA, "new", 2);
  await preload.prepare(DOCUMENT, ROOT);
  gate.release();
  await older;

  assert.equal(preload.schemaFiles.readText(SCHEMA), "new");
});

test("an older load that ends last does not bring back a file or a folder a newer one found gone", async () => {
  const { memory, files, gone, hold } = holding();
  memory.addFile(SCHEMA, "root", 1);
  memory.addFile(NEARER_SCHEMA, "near", 1);
  const preload = createPreloadedSchemaFiles(files);

  const gate = hold();
  const older = preload.prepare(DOCUMENT, ROOT);
  await gate.reached;
  await memory.delete(NEARER_SCHEMA);
  gone.add(NEARER);
  await preload.prepare(DOCUMENT, ROOT);
  gate.release();
  await older;

  assert.equal(preload.schemaFiles.isDirectory(NEARER), false);
  assert.equal(preload.schemaFiles.isFile(NEARER_SCHEMA), false);
  assert.equal(preload.schemaFiles.readText(SCHEMA), "root");
});

test("an older load of another schema folder still gives what it read", async () => {
  const { memory, files, hold } = holding();
  const other = path.resolve("/other");
  memory.addFile(SCHEMA, "first", 1);
  memory.addFile(path.join(other, "_schema", "note.schema.yaml"), "second", 1);
  const preload = createPreloadedSchemaFiles(files);

  const gate = hold();
  const older = preload.prepare(DOCUMENT, ROOT);
  await gate.reached;
  await preload.prepare(path.join(other, "b.md"), other);
  gate.release();
  await older;

  assert.equal(preload.schemaFiles.readText(SCHEMA), "first");
  assert.equal(preload.schemaFiles.readText(path.join(other, "_schema", "note.schema.yaml")), "second");
});

test("a load running at an invalidate reads its folder again", async () => {
  const { memory, files, hold } = holding();
  memory.addFile(SCHEMA, "old", 1);
  const preload = createPreloadedSchemaFiles(files);

  const gate = hold();
  const running = preload.prepare(DOCUMENT, ROOT);
  await gate.reached;
  memory.addFile(SCHEMA, "new", 2);
  preload.invalidate();
  gate.release();
  await running;

  assert.equal(preload.schemaFiles.readText(SCHEMA), "new");
});
