/**
 * The {@link SchemaFiles} port for a host whose files only answer asynchronously: `prepare` loads,
 * through the `FileSystem` port, what the synchronous schema discovery of one document will ask,
 * and the port then answers from memory. A path no `prepare` asked about is a missing path.
 */

import * as path from "../path/hostPath";
import type { FileStat, FileSystem } from "../files/fileSystem";
import {
  isInsideFolder,
  parseSchemaText,
  REF_SUFFIX_FALLBACKS,
  schemaDirectoryCandidates,
} from "./okfFrontmatter";
import type { SchemaFiles } from "./schemaFiles";

/** The schema files of a host, loaded ahead of the analysis that reads them. */
export interface PreloadedSchemaFiles {
  readonly schemaFiles: SchemaFiles;
  /** Loads the schema directory of `filePath` (see `findSchemaDirectory`) as it is now. Never rejects. */
  prepare(filePath: string, stopDir?: string): Promise<void>;
  /** Forgets every loaded entry: the next `prepare` reads its folder again. */
  invalidate(): void;
}

type Entry =
  | { kind: "directory"; names: readonly string[]; real: string | undefined }
  | {
    kind: "file";
    size: number;
    mtimeMs: number | undefined;
    real: string | undefined;
    /** Undefined for a file outside the schema folder: only its existence and real path are asked. */
    text: string | undefined;
  };

/** What one load found, by path; `undefined` for a path that is not there. */
type Facts = Map<string, Entry | undefined>;

/** A file of the schema folder itself that can be a type's schema: it is read wherever a link takes it. */
const SCHEMA_FILE = /\.schema\.(?:json|json5|yaml|yml)$/iu;

/** The `$ref` strings anywhere in a parsed schema. */
function referencesOf(node: unknown, found: Set<string>, seen: Set<object> = new Set()): void {
  if (!node || typeof node !== "object" || seen.has(node)) return;
  seen.add(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === "$ref" && typeof value === "string") found.add(value);
    else referencesOf(value, found, seen);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-019
// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-023
/** Schema files read through `files`; one instance serves every document of a host. */
export function createPreloadedSchemaFiles(files: FileSystem): PreloadedSchemaFiles {
  const known = new Map<string, Entry>();
  // Loads may overlap and end out of order. Each takes a ticket when it starts: it never replaces
  // what a later one said of a path, and one started before the last `invalidate` starts again.
  let tickets = 0;
  let invalidatedAt = 0;
  const decidedBy = new Map<string, number>();

  const statOf = (target: string): Promise<FileStat | undefined> => files.stat(target).catch(() => undefined);
  const realOf = (target: string): Promise<string | undefined> => files.realpath(target).catch(() => undefined);
  const isWithin = (folder: string | undefined, real: string | undefined): boolean =>
    folder !== undefined && real !== undefined && isInsideFolder(folder, real);

  /** The entry of a file; its text, when wanted, is read again only for another size or modification time. */
  const fileEntry = async (target: string, stat: FileStat, real: string | undefined, withText: boolean): Promise<Entry> => {
    let text: string | undefined;
    if (withText) {
      const before = known.get(target);
      const unchanged = before?.kind === "file" && before.text !== undefined && before.size === stat.size
        && (stat.mtimeMs === undefined || before.mtimeMs === stat.mtimeMs);
      text = unchanged ? before.text : await files.readFile(target).then(
        // A leading byte order mark is kept, as a Node host reads it.
        (bytes) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes),
        () => undefined,
      );
    }
    return { kind: "file", size: stat.size, mtimeMs: stat.mtimeMs, real, text };
  };

  /** Loads a folder of the schema directory `root` (its real path), and the folders below it that stay inside. */
  const loadFolder = async (
    facts: Facts,
    folder: string,
    real: string | undefined,
    root: string | undefined,
    visited: Set<string>,
  ): Promise<void> => {
    const entries = await files.readDirectory(folder).catch(() => []);
    const names = entries.filter(([, kind]) => kind === "file").map(([name]) => name);
    facts.set(folder, { kind: "directory", names, real });
    await Promise.all(entries.map(async ([name, kind]) => {
      const child = path.join(folder, name);
      if (kind === "directory") {
        const childReal = await realOf(child);
        if (childReal === undefined || !isWithin(root, childReal) || visited.has(childReal)) return;
        visited.add(childReal);
        await loadFolder(facts, child, childReal, root, visited);
      } else if (kind === "file") {
        const stat = await statOf(child);
        if (!stat) return;
        const childReal = await realOf(child);
        const matched = real === root && SCHEMA_FILE.test(name);
        facts.set(child, await fileEntry(child, stat, childReal, matched || isWithin(root, childReal)));
      }
    }));
  };

  /**
   * Asks about every path the `$ref`s of the loaded files can name that the folder did not give: one
   * outside the folder is only checked to exist, with its real path, so that it is refused as such.
   */
  const loadReferences = async (facts: Facts, folder: string, root: string | undefined): Promise<void> => {
    const texts = [...facts].flatMap(([target, entry]) =>
      entry?.kind === "file" && entry.text !== undefined ? [{ target, text: entry.text }] : []);
    // The list grows while it is walked: a file reached by a reference holds references of its own.
    for (let index = 0; index < texts.length; index += 1) {
      const { target, text } = texts[index]!;
      const references = new Set<string>();
      try {
        referencesOf(parseSchemaText(text, path.extname(target)), references);
      } catch {
        continue;
      }
      for (const reference of references) {
        const base = reference.split("#", 1)[0];
        // An absolute base is refused before any file is asked about.
        if (!base || path.isAbsolute(base)) continue;
        for (const suffix of REF_SUFFIX_FALLBACKS) {
          const candidate = path.resolve(folder, `${base}${suffix}`);
          if (facts.has(candidate)) continue;
          const stat = await statOf(candidate);
          if (stat?.kind !== "file") {
            if (!stat) facts.set(candidate, undefined);
            continue;
          }
          const real = await realOf(candidate);
          const entry = await fileEntry(candidate, stat, real, isWithin(root, real));
          facts.set(candidate, entry);
          if (entry.kind === "file" && entry.text !== undefined) texts.push({ target: candidate, text: entry.text });
        }
      }
    }
  };

  const load = async (filePath: string, stopDir: string | undefined): Promise<Facts> => {
    const facts: Facts = new Map();
    for (const folder of schemaDirectoryCandidates(filePath, stopDir)) {
      if ((await statOf(folder))?.kind !== "directory") {
        facts.set(folder, undefined);
        continue;
      }
      const real = await realOf(folder);
      await loadFolder(facts, folder, real, real, new Set(real === undefined ? [] : [real]));
      await loadReferences(facts, folder, real);
      break;
    }
    return facts;
  };

  /** Whether a load later than `ticket` said what is at `target`, or listed a folder above it. */
  const decidedSince = (target: string, ticket: number): boolean => {
    for (let at = target; ; at = path.dirname(at)) {
      if ((decidedBy.get(at) ?? 0) > ticket) return true;
      if (path.dirname(at) === at) return false;
    }
  };

  /**
   * Replaces what was known of every loaded path in one step, with what was below a folder or a gone
   * path; what a later load found stays.
   */
  const commit = (loaded: Facts, ticket: number): void => {
    const facts = [...loaded].filter(([target]) => !decidedSince(target, ticket));
    const replaced = facts.filter(([, entry]) => entry?.kind !== "file").map(([target]) => target);
    for (const key of [...known.keys()]) {
      if (replaced.some((target) => key === target || key.startsWith(`${target}${path.sep}`))
        && !decidedSince(key, ticket)) known.delete(key);
    }
    for (const [target, entry] of facts) {
      decidedBy.set(target, ticket);
      if (entry) known.set(target, entry);
      else known.delete(target);
    }
  };

  const schemaFiles: SchemaFiles = {
    isDirectory: (target) => known.get(target)?.kind === "directory",
    isFile: (target) => known.get(target)?.kind === "file",
    listFiles: (directory) => {
      const entry = known.get(directory);
      return entry?.kind === "directory" ? [...entry.names] : [];
    },
    realpath: (target) => known.get(target)?.real,
    readText: (target) => {
      const entry = known.get(target);
      if (entry?.kind !== "file" || entry.text === undefined) throw new Error(`The schema file ${target} cannot be read.`);
      return entry.text;
    },
  };

  return {
    schemaFiles,
    async prepare(filePath, stopDir) {
      let ticket: number;
      let facts: Facts;
      do {
        ticket = ++tickets;
        facts = await load(filePath, stopDir);
      } while (ticket < invalidatedAt);
      commit(facts, ticket);
    },
    invalidate() {
      invalidatedAt = ++tickets;
      known.clear();
      decidedBy.clear();
    },
  };
}
