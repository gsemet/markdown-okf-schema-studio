/**
 * OKF frontmatter awareness for the MyST preview.
 *
 * Extracts YAML frontmatter, discovers the OKF schema of the enclosing bundle
 * (nearest `_schema`/`_schemas` ancestor directory), and validates the
 * frontmatter against it with JSON Schema Draft 2020-12. The result is a
 * structured payload injected into the preview webview, which renders the
 * Obsidian-style properties table with validation overlays.
 *
 * This module holds the schema discovery (through the {@link SchemaFiles} port, so the core reads
 * no file itself) and the analysis; parsing, validation rules and serialization live in
 * `frontmatterParse.ts`, `frontmatterValidate.ts` and `frontmatterSerialize.ts`, re-exported here.
 */

import * as path from "../path/hostPath";
import { isWithin } from "../path/isWithin";
import { parseDocument } from "yaml";
import type { FileLinkInspectionOptions, FrontmatterLinkResult, LinkRootSource } from "./fileLinkTypes";
import {
  frontmatterLinkSignature,
  inspectFrontmatterLink,
  inspectFrontmatterLinks,
  type FrontmatterLinkIdentity,
  filenameStemSuggestions,
  pendingFrontmatterLinks,
} from "./fileLinks";
import { frontmatterEndLine, frontmatterFieldLines } from "./frontmatterChanges";
import { extractFrontmatter, extractFrontmatterShared, stripJson5Comments } from "./frontmatterParse";
import {
  defaultValueOf,
  docOf,
  effectiveProperties,
  enumsOf,
  fieldIconType,
  fieldsFromYaml,
  fieldUsesFilenameStemLinks,
  type AvailableFieldEntry,
  type FieldIssue,
  type FrontmatterResult,
} from "./frontmatterValidate";
import { addUncheckedPatternWarnings, takeUncheckedPatterns } from "./patternGuard";
import { unescapeFragment, unescapePointer } from "./jsonSchema/helpers";
import type { LinkFiles } from "./linkFiles";
import type { SchemaFiles } from "./schemaFiles";
import { getResolvedSchema, resetSchemaRegistryForTests, type SchemaDependencyCheck } from "./schemaRegistry";
import { getCachedValidator } from "./schemaValidator";

export {
  extractFrontmatter,
  matchFrontmatterBlock,
  parseYamlValue,
  type FrontmatterBlock,
  type FrontmatterExtraction,
  type ParsedYamlValue,
} from "./frontmatterParse";
export {
  effectiveProperties,
  fieldIconType,
  type AvailableFieldEntry,
  type FieldEntry,
  type FieldIssue,
  type FieldType,
  type FrontmatterResult,
  type ValidationSeverity,
} from "./frontmatterValidate";
export {
  createFrontmatterFieldPatch,
  createFrontmatterFieldRemovePatch,
  createFrontmatterFieldRenamePatch,
  frontmatterAddPlacement,
  guardedPatch,
  isPlainSafeScalar,
  type FrontmatterFieldPatch,
} from "./frontmatterSerialize";
export type { SchemaFiles } from "./schemaFiles";

/** The names of a bundle's schema directory, in order of preference at each level. */
 const SCHEMA_DIRECTORIES = ["_schema", "_schemas"] as const;
/** The extensions of schema files (`<type>.schema<extension>`). */
 const SCHEMA_FILE_EXTENSIONS = [".json", ".json5", ".yaml", ".yml"] as const;

/** Returns the identity used by an x-okf-link marker hint. */
export function frontmatterLinkIdentity(
  source: string,
  filePath: string,
  idMarker?: string,
): string | undefined {
  if (idMarker !== undefined && idMarker.trim()) {
    const value = extractFrontmatter(source).frontmatter?.[idMarker];
    return typeof value === "string" && value.trim() ? value : undefined;
  }
  return path.basename(filePath, path.extname(filePath));
}

// @implements_req SwRS-MDOKFSTUDIO-FM-006
/**
 * The folders that can be the schema directory of a file, nearest first: `_schema` then `_schemas`
 * of each ancestor, up to the filesystem root or `stopDir`.
 */
export function* schemaDirectoryCandidates(filePath: string, stopDir?: string): Generator<string> {
  let dir = path.dirname(path.resolve(filePath));
  const stop = stopDir ? path.resolve(stopDir) : path.parse(dir).root;
  for (;;) {
    for (const name of SCHEMA_DIRECTORIES) {
      yield path.join(dir, name);
    }
    if (dir === stop || path.dirname(dir) === dir) {
      return;
    }
    dir = path.dirname(dir);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-FM-006
/**
 * Finds the schema directory for a file: walks ancestors and returns the
 * first directory named `_schema` or `_schemas` (with `_schema` preferred at
 * each level). Search stops at the filesystem root or at `stopDir` (exclusive).
 */
export function findSchemaDirectory(files: SchemaFiles, filePath: string, stopDir?: string): string | undefined {
  for (const candidate of schemaDirectoryCandidates(filePath, stopDir)) {
    if (files.isDirectory(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/** A schema file that matches a type value, with its extension (which picks the parser). */
export interface SchemaCandidate {
  path: string;
  extension: string;
}

/** Case-folds only the part before `.schema` when matching a type value. */
export function matchSchemaFile(
  files: SchemaFiles,
  schemaDir: string,
  typeValue: string,
): SchemaCandidate | undefined {
  const wanted = typeValue.toLowerCase();
  // Prefer .yaml, then .yml, .json, .json5 — the dominant convention in bundles.
  const extensionPreference = [".yaml", ".yml", ".json", ".json5"] as const;
  let best: SchemaCandidate | undefined;
  let bestPriority = Number.POSITIVE_INFINITY;
  for (const name of files.listFiles(schemaDir)) {
    for (const extension of SCHEMA_FILE_EXTENSIONS) {
      if (!name.toLowerCase().endsWith(`.schema${extension}`)) {
        continue;
      }
      const stem = name.slice(0, name.length - `.schema${extension}`.length).toLowerCase();
      if (stem !== wanted) {
        continue;
      }
      const priority = extensionPreference.indexOf(extension);
      if (priority < bestPriority) {
        best = { path: path.join(schemaDir, name), extension };
        bestPriority = priority;
      }
    }
  }
  return best;
}

let fileReader: ((schemaPath: string) => string) | undefined;

/** Test hook: replaces the text of every schema file read (undefined restores the port's reads). */
export function setSchemaFileReaderForTests(reader: ((schemaPath: string) => string) | undefined): void {
  fileReader = reader;
  resetSchemaRegistryForTests();
}


// While a schema is being resolved, every file read and `$ref` probe registers a re-check here so
// the registry can tell whether the cached result is still exact.
let activeDependencies: SchemaDependencyCheck[] | undefined;

function readSchemaFile(files: SchemaFiles, schemaPath: string): string {
  const read = (): string => (fileReader ? fileReader(schemaPath) : files.readText(schemaPath));
  const text = read();
  activeDependencies?.push(() => {
    try {
      return read() === text;
    } catch {
      return false;
    }
  });
  return text;
}


// @implements_req SwRS-MDOKFSTUDIO-FM-007
/** The value a schema file's text holds, parsed as its extension says (JSON, JSON5 comments, else YAML). */
export function parseSchemaText(raw: string, extension: string): Record<string, unknown> {
  if (extension === ".json" || extension === ".json5") {
    const stripped = stripJson5Comments(raw);
    return JSON.parse(stripped) as Record<string, unknown>;
  }
  // An empty or comment-only YAML file parses to null: the schema has no content yet.
  return parseDocument(raw).toJS() as Record<string, unknown>;
}

// @implements_req SwRS-MDOKFSTUDIO-FM-007
function parseSchemaFile(files: SchemaFiles, candidate: SchemaCandidate): Record<string, unknown> {
  return parseSchemaText(readSchemaFile(files, candidate.path), candidate.extension);
}

/** True for a parsed schema with no content (an empty or comment-only file). */
function isEmptySchema(schema: unknown): boolean {
  return schema === null || schema === undefined;
}

/** The names a `$ref` base is tried under, in order. */
export const REF_SUFFIX_FALLBACKS = ["", ".json", ".json5", ".yaml", ".yml"] as const;

/** What a `$ref` base names: a file of the schema folder, a file outside it (refused), or nothing. */
type RefTarget = { path: string } | { refused: true } | undefined;

/** Another schema file a `$ref` reads: its path, and what a `#` names where a reference is written. */
interface ReferredFile {
  path: string;
  content: unknown;
}

/** True when `target` is `folder` or below it, compared by path segments. */
export function isInsideFolder(folder: string, target: string): boolean {
  return isWithin(folder, target);
}

function refTarget(files: SchemaFiles, schemaDir: string, ref: string): RefTarget {
  const base = ref.split("#", 1)[0];
  if (!base) {
    return undefined;
  }
  // The schema folder only: an absolute base is refused, a relative one must stay inside by real path.
  if (path.isAbsolute(base)) {
    return { refused: true };
  }
  for (const suffix of REF_SUFFIX_FALLBACKS) {
    const candidate = path.resolve(schemaDir, `${base}${suffix}`);
    const exists = files.isFile(candidate);
    activeDependencies?.push(() => files.isFile(candidate) === exists);
    if (exists) {
      const real = files.realpath(candidate);
      const realFolder = files.realpath(schemaDir);
      activeDependencies?.push(() => files.realpath(candidate) === real && files.realpath(schemaDir) === realFolder);
      return real !== undefined && realFolder !== undefined && isInsideFolder(realFolder, real)
        ? { path: candidate }
        : { refused: true };
    }
  }
  return undefined;
}

// The references refused while a schema was resolved, kept with the resolved schema (the registry
// returns the same object while it is valid), so every analysis of the schema shows them.
const refusedReferences = new WeakMap<object, readonly string[]>();

function resolveCandidateSchema(files: SchemaFiles, candidate: SchemaCandidate): Record<string, unknown> {
  return getResolvedSchema(candidate.path, (dependencies) => {
    const outer = activeDependencies;
    activeDependencies = dependencies;
    try {
      const refused: string[] = [];
      const resolved = resolveSchemaRefs(files, parseSchemaFile(files, candidate), path.dirname(candidate.path), new Set(), refused);
      if (refused.length > 0 && resolved !== null && typeof resolved === "object") refusedReferences.set(resolved, refused);
      return resolved;
    } finally {
      activeDependencies = outer;
    }
  });
}

// @implements_req SwRS-MDOKFSTUDIO-FM-007
/**
 * Recursively inlines relative `$ref`s inside the schema directory, such as `base.schema.yaml` or one
 * definition of it, `base.schema.yaml#/$defs/x` (`okf-schema` reads the files too, but not a `#` part).
 * A `#/…` reference written in another file reads that file, or the node with its own `$id` that holds
 * it. It is inlined only where the validator would read it elsewhere: below an `$id` copied with it,
 * and in a file that is the whole schema, it stays as written. The whole of a file is inlined once and a
 * definition at every use, except inside itself; there the reference is left as its fragment. A
 * definition the file does not have becomes a reference nothing resolves, so the schema does not
 * compile. The references are confined to the schema folder by real path: an absolute path, a path
 * that leaves the folder and a symbolic link that points outside it are not read; the node becomes a
 * reference to the schema root, and the reference is added to `refused`.
 */
export function resolveSchemaRefs(
  files: SchemaFiles,
  schema: unknown,
  schemaDir: string,
  seen: Set<string> = new Set(),
  refused: string[] = [],
): Record<string, unknown> {
  const contents = new Map<string, unknown>();
  // The definitions being inlined, around the node in hand.
  const expanding = new Set<unknown>();

  const readReferred = (target: string): ReferredFile => {
    if (!contents.has(target)) {
      contents.set(target, parseSchemaFile(files, { path: target, extension: path.extname(target) }));
    }
    return { path: target, content: contents.get(target) };
  };

  // `home` is where a `#/…` reference is read; without one, it is left to the validator.
  const inlineRef = (ref: string, home: ReferredFile | undefined, atRoot: boolean): unknown => {
    const base = ref.split("#", 1)[0];
    const pointer = ref.slice(base.length) || "#";
    let target: string | undefined;
    if (base) {
      const found = refTarget(files, schemaDir, base);
      if (found && "refused" in found) {
        if (!refused.includes(ref)) refused.push(ref);
        return { $ref: pointer };
      }
      target = found?.path;
    } else if (pointer.startsWith("#/")) {
      target = home?.path;
    }
    if (!target) {
      return { $ref: pointer };
    }
    if (pointer === "#") {
      if (seen.has(target)) return { $ref: pointer };
      seen.add(target);
      const file = readReferred(target);
      // A file that is the whole schema: the validator reads its `#/` in it.
      return walk(file.content, atRoot ? undefined : file, atRoot);
    }
    const file = (!base && home) || readReferred(target);
    const found = lookupJsonPointer(file.content, pointer.slice(1));
    if (!found) {
      return { $ref: `missing-definition:${ref}` };
    }
    if (expanding.has(found.node)) {
      return { $ref: pointer };
    }
    expanding.add(found.node);
    const inlined = walk(found.node, { path: file.path, content: found.resource }, atRoot);
    expanding.delete(found.node);
    return inlined;
  };

  const walk = (node: unknown, home: ReferredFile | undefined, atRoot = false): unknown => {
    if (Array.isArray(node)) {
      return node.map((item) => walk(item, home));
    }
    if (!node || typeof node !== "object") {
      return node;
    }
    const record = node as Record<string, unknown>;
    // A node that is exactly a {$ref: "..."} reference is replaced wholesale
    // by the referenced schema fragment, not wrapped under a "$ref" key.
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === "$ref" && typeof record.$ref === "string") {
      return inlineRef(record.$ref, home, atRoot);
    }
    // Below an `$id`, `#` names that resource, which the validator reads: a file root with one too.
    const inner = typeof record.$id === "string" ? undefined : home;
    // `fromEntries` keeps a key `__proto__` as a key; an assignment would set the copy's prototype.
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, walk(value, inner)]));
  };
  return walk(schema, undefined, true) as Record<string, unknown>;
}

/**
 * The node a `$ref` fragment (without its `#`) names in a file, or undefined when there is none, and
 * the resource that holds it: the nearest node above it with its own `$id`, else the file.
 * With the leading slash it is a JSON pointer, read as the validator reads one; without it, its
 * parts name keys.
 */
function lookupJsonPointer(root: unknown, fragment: string): { node: unknown; resource: unknown } | undefined {
  const pointer = fragment.startsWith("/");
  let node: unknown = root;
  let resource = root;
  for (const part of (pointer ? fragment.slice(1) : fragment).split("/")) {
    let name: string;
    try {
      name = pointer ? unescapeFragment(part) : unescapePointer(part);
    } catch {
      return undefined; // a broken `%` escape
    }
    if (!node || typeof node !== "object" || !Object.hasOwn(node, name)) {
      return undefined;
    }
    const parent = node as Record<string, unknown>;
    if (typeof parent.$id === "string") resource = parent;
    node = parent[name];
  }
  return { node, resource };
}

/** What {@link analyzeFrontmatter} reads: the document, where to look for its schema, and how. */
export interface FrontmatterOptions {
  /** The schema files of the bundle: the host's port (Node's file system in a Node host). */
  schemaFiles: SchemaFiles;
  filePath: string;
  sourceText: string;
  /** Stop walking ancestors at this directory (exclusive). */
  stopDir?: string;
  /** Skip project schema discovery when the source has no trusted root. */
  allowSchemaResolution?: boolean;
  /** Skip filesystem-backed link inspection for the first-paint table. */
  inspectLinks?: boolean;
  strictAdditionalProperties: boolean;
  schemaDirOverride?: string;
  bundleRoot?: string;
  projectRoot?: string;
  /** Where `bundleRoot` and `projectRoot` come from: a `workspace` value is confined to the workspace folders. */
  bundleRootSource?: LinkRootSource;
  projectRootSource?: LinkRootSource;
  workspaceRoots?: readonly string[];
  allowOutsideWorkspaceLinks?: boolean;
  /**
   * An earlier analysis of this document with its links resolved: {@link analyzeFrontmatter} takes
   * its link results (and stem suggestions) instead of leaving the links pending when the links
   * of the text have the same `linkSignature`. The caller drops it when anything else the results
   * depend on (a linked file, the settings, the stem index) changed.
   */
  reuseLinks?: FrontmatterResult;
}

/** What {@link analyzeFrontmatterWithLinks} reads: {@link FrontmatterOptions} and the files the links resolve through. */
export interface FrontmatterWithLinksOptions extends FrontmatterOptions {
  /** The file access of the link inspection (the host's `FileSystem` satisfies it). */
  files: LinkFiles;
}

/**
 * Builds the webview payload for a document's frontmatter, without looking up any link target: the
 * links that parse are `pending`, and no stem suggestion is made. Synchronous (the first paint,
 * the refresh, the save validation). {@link analyzeFrontmatterWithLinks} resolves the links.
 */
export function analyzeFrontmatter(options: Omit<FrontmatterOptions, "inspectLinks"> & { inspectLinks?: false }): FrontmatterResult {
  const prepared = prepareAnalysis(options);
  if (!("effective" in prepared)) return withSourceLines(prepared, options.sourceText);
  const signature = frontmatterLinkSignature(prepared.frontmatter, prepared.schema, prepared.linkInspectionOptions.schemaDirectory);
  const reused = signature !== undefined && options.reuseLinks?.linkSignature === signature && options.reuseLinks.linkResults
    ? options.reuseLinks
    : undefined;
  const linkResults = reused?.linkResults ?? pendingFrontmatterLinks(prepared.frontmatter, prepared.schema);
  const fields = buildFields(prepared, options.strictAdditionalProperties, linkResults);
  if (reused) {
    for (const field of fields) {
      const known = reused.fields.find((candidate) => candidate.name === field.name);
      if (known?.linkSuggestions) field.linkSuggestions = known.linkSuggestions;
      if (known?.linkKnownStems) field.linkKnownStems = known.linkKnownStems;
    }
  }
  return withSourceLines({ ...completeAnalysis(prepared, fields, linkResults), ...signatureOf(signature) }, options.sourceText);
}

function signatureOf(signature: string | undefined): { linkSignature?: string } {
  return signature === undefined ? {} : { linkSignature: signature };
}

/**
 * Builds the webview payload with the links resolved (and, with `inspectLinks: true`, the stem
 * suggestions of the filename-stem fields), reading files only through `options.files`.
 */
export async function analyzeFrontmatterWithLinks(options: FrontmatterWithLinksOptions): Promise<FrontmatterResult> {
  const prepared = prepareAnalysis(options);
  if (!("effective" in prepared)) return withSourceLines(prepared, options.sourceText);
  const inspection: FileLinkInspectionOptions = { ...prepared.linkInspectionOptions, files: options.files };
  const linkResults = options.inspectLinks === false
    ? pendingFrontmatterLinks(prepared.frontmatter, prepared.schema)
    : await inspectFrontmatterLinks(prepared.frontmatter, prepared.schema, inspection);
  const fields = buildFields(prepared, options.strictAdditionalProperties, linkResults);
  if (options.inspectLinks === true) {
    let stems: Awaited<ReturnType<typeof filenameStemSuggestions>> | undefined;
    for (const field of fields) {
      if (!fieldUsesFilenameStemLinks(prepared.effective.properties[field.name])) continue;
      stems ??= await filenameStemSuggestions(inspection);
      if (stems.suggestions.length > 0) {
        field.linkSuggestions = stems.suggestions;
        // Only a capped dropdown needs the full list; otherwise the suggestions are the known set.
        if (stems.known.length > stems.suggestions.length) field.linkKnownStems = stems.known;
      }
    }
  }
  const signature = frontmatterLinkSignature(prepared.frontmatter, prepared.schema, prepared.linkInspectionOptions.schemaDirectory);
  return withSourceLines({ ...completeAnalysis(prepared, fields, linkResults), ...signatureOf(signature) }, options.sourceText);
}

/**
 * Resolves only the link `identity` names (a click on a pending link), with the same inspection
 * settings as {@link analyzeFrontmatterWithLinks}; no other target is read, no stem suggestion
 * and no field is built. Undefined when the frontmatter has no such link.
 */
// @implements_req SwRS-MDOKFSTUDIO-FM-017
export async function analyzeFrontmatterLink(
  options: FrontmatterWithLinksOptions,
  identity: FrontmatterLinkIdentity,
): Promise<FrontmatterLinkResult | undefined> {
  const prepared = prepareAnalysis(options);
  if (!("effective" in prepared)) return undefined;
  const inspection: FileLinkInspectionOptions = { ...prepared.linkInspectionOptions, files: options.files };
  return inspectFrontmatterLink(prepared.frontmatter, prepared.schema, inspection, identity);
}

/**
 * The analysis with every `pending` link replaced by an unavailable one (code W15) that says why:
 * the link resolution failed, so no spinner must stay. The other links keep their result.
 */
// @implements_req SwRS-MDOKFSTUDIO-FM-015
export function withPendingLinksUnavailable(result: FrontmatterResult, reason: string): FrontmatterResult {
  const unavailable = (link: FrontmatterLinkResult): FrontmatterLinkResult => link.status === "pending"
    ? {
      ...link,
      status: "unavailable",
      code: "W15",
      severity: "warning",
      message: `The linked files could not be resolved: ${reason}`,
    }
    : link;
  return {
    ...result,
    ...(result.linkResults ? { linkResults: result.linkResults.map(unavailable) } : {}),
    fields: result.fields.map((field) => field.linkResults
      ? { ...field, linkResults: field.linkResults.map(unavailable) }
      : field),
  };
}

function withSourceLines(result: FrontmatterResult, sourceText: string): FrontmatterResult {
  const lines = frontmatterFieldLines(sourceText);
  const fields = lines.size === 0 ? result.fields : result.fields.map((field) => {
    const sourceLines = lines.get(field.name);
    return sourceLines ? { ...field, sourceLines } : field;
  });
  // Without a matched schema every key is allowed.
  const endLine = result.present ? frontmatterEndLine(sourceText) : undefined;
  return {
    ...result,
    fields,
    additionalPropertiesAllowed: result.additionalPropertiesAllowed ?? true,
    ...(endLine === undefined ? {} : { endLine }),
  };
}

/** The analysis up to the link step: what the fields and the summary are built from. */
interface PendingAnalysis {
  frontmatter: Record<string, unknown>;
  schema: Record<string, unknown>;
  effective: ReturnType<typeof effectiveProperties>;
  info: FieldIssue[];
  missingRequiredFields: string[];
  /** The link inspection settings, before the files are attached. */
  linkInspectionOptions: Omit<FileLinkInspectionOptions, "files">;
}

/** Everything that needs no link lookup: the final result when no table is built, else the state to finish. */
function prepareAnalysis(options: FrontmatterOptions): FrontmatterResult | PendingAnalysis {
  // @implements_req SwRS-MDOKFSTUDIO-FM-001
  const extraction = extractFrontmatterShared(options.sourceText);
  if (!extraction.present) {
    return {
      present: false,
      fields: [],
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info: [],
      summary: { errors: 0, warnings: 0, infos: 0 },
    };
  }
  if (extraction.error || !extraction.frontmatter) {
    return {
      present: true,
      fields: [],
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info: [{ severity: "error", message: `Invalid frontmatter YAML: ${extraction.error}` }],
      summary: { errors: 1, warnings: 0, infos: 0 },
    };
  }
  const frontmatter = extraction.frontmatter;
  const info: FieldIssue[] = [];
  const typeValue = typeof frontmatter.type === "string" ? frontmatter.type : undefined;
  // @implements_req SwRS-MDOKFSTUDIO-FM-003
  if (!typeValue) {
    return {
      present: true,
      fields: fieldsFromYaml(frontmatter, undefined, false),
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info,
      summary: { errors: 0, warnings: 0, infos: 0 },
    };
  }
  const schemaDir = options.allowSchemaResolution === false
    ? undefined
    : options.schemaDirOverride ?? findSchemaDirectory(options.schemaFiles, options.filePath, options.stopDir);
  // @implements_req SwRS-MDOKFSTUDIO-FM-003
  if (!schemaDir) {
    const schemaSuppressed = options.allowSchemaResolution === false;
    const suppressionInfo = schemaSuppressed
      ? [{
        severity: "info" as const,
        message: "Schema validation requires a trusted workspace; showing generic frontmatter.",
      }]
      : info;
    return {
      present: true,
      fields: fieldsFromYaml(frontmatter, undefined, false),
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info: suppressionInfo,
      summary: { errors: 0, warnings: 0, infos: suppressionInfo.length },
    };
  }
  const candidate = matchSchemaFile(options.schemaFiles, schemaDir, typeValue);
  if (!candidate) {
    return {
      present: true,
      fields: fieldsFromYaml(frontmatter, undefined, false),
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info: [{ severity: "info", message: `No schema found for type "${typeValue}" in ${path.basename(schemaDir)}/.` }],
      summary: { errors: 0, warnings: 0, infos: 1 },
    };
  }
  let schema: Record<string, unknown>;
  try {
    schema = resolveCandidateSchema(options.schemaFiles, candidate);
    if (isEmptySchema(schema)) {
      // A schema file with no content yet (just created): the type stays without schema and the
      // note carries okf-schema's wording.
      return {
        present: true,
        fields: fieldsFromYaml(frontmatter, undefined, false),
        orderMode: "yaml",
        schemaFound: false,
        missingRequiredFields: [],
        info: [{ severity: "info", message: `schema file '${path.basename(candidate.path)}' is empty` }],
        summary: { errors: 0, warnings: 0, infos: 1 },
      };
    }
  } catch (error) {
    return {
      present: true,
      fields: fieldsFromYaml(frontmatter, undefined, false),
      orderMode: "yaml",
      schemaFound: false,
      missingRequiredFields: [],
      info: [{ severity: "warning", message: `Schema could not be parsed: ${error instanceof Error ? error.message : String(error)}` }],
      summary: { errors: 0, warnings: 1, infos: 0 },
    };
  }

  for (const ref of refusedReferences.get(schema) ?? []) {
    info.push({ severity: "warning", message: `Schema reference "${ref}" leaves the schema folder and was not read.`, origin: "schema" });
  }
  const effective = effectiveProperties(schema, frontmatter);
  // @implements_req SwRS-MDOKFSTUDIO-FM-035
  const missingRequiredFields = [...effective.required].filter(
    (name) => !Object.hasOwn(frontmatter, name),
  );
  const linkInspectionOptions: Omit<FileLinkInspectionOptions, "files"> = {
    filePath: options.filePath,
    ...(options.bundleRoot ? { bundleRoot: options.bundleRoot } : {}),
    ...(options.projectRoot ? { projectRoot: options.projectRoot } : {}),
    ...(options.bundleRootSource ? { bundleRootSource: options.bundleRootSource } : {}),
    ...(options.projectRootSource ? { projectRootSource: options.projectRootSource } : {}),
    ...(options.workspaceRoots ? { workspaceRoots: options.workspaceRoots } : {}),
    ...(options.allowOutsideWorkspaceLinks !== undefined
      ? { allowOutsideWorkspaceLinks: options.allowOutsideWorkspaceLinks }
      : {}),
    schemaDirectory: schemaDir,
  };
  return { frontmatter, schema, effective, info, missingRequiredFields, linkInspectionOptions };
}

function buildFields(
  pending: PendingAnalysis,
  strictAdditionalProperties: boolean,
  linkResults: FrontmatterLinkResult[],
): FrontmatterResult["fields"] {
  return fieldsFromYaml(pending.frontmatter, pending.effective, strictAdditionalProperties, linkResults);
}

/** The result of an analysis whose fields are built (links resolved or pending). */
function completeAnalysis(
  pending: PendingAnalysis,
  fields: FrontmatterResult["fields"],
  linkResults: FrontmatterLinkResult[],
): FrontmatterResult {
  const { frontmatter, schema, effective, info, missingRequiredFields } = pending;
  const availableFields = effective.order
    .filter((name) => !fields.some((field) => field.name === name))
    .map((name): AvailableFieldEntry => {
      const property = effective.properties[name];
      const enums = enumsOf(property);
      const fieldType = fieldIconType(property, undefined, enums);
      return {
        name,
        fieldType,
        enums,
        defaultValue: defaultValueOf(property, fieldType, enums),
      };
    });

  // @implements_req SwRS-MDOKFSTUDIO-FM-018
  // Map the validator's instance paths to field names for per-row underlines.
  const fieldIssues = new Map<string, FieldIssue[]>();
  try {
    const validate = getCachedValidator(schema);
    takeUncheckedPatterns();
    const valid = validate(frontmatter);
    addUncheckedPatternWarnings(takeUncheckedPatterns(), effective.properties, fieldIssues, info);
    if (!valid) {
      for (const error of [...validate.errors ?? []]) {
        const validationError = error as { instancePath: string; message?: string; keyword?: string; params?: { missingProperty?: string } };
        const name = validationError.instancePath.replace(/^\//u, "").split("/", 1)[0];
        const message = validationError.keyword === "required" && validationError.params?.missingProperty
          ? `Required field "${validationError.params.missingProperty}" is missing.`
          : validationError.message ?? "The value does not satisfy the schema.";
        const target = name || validationError.params?.missingProperty;
        if (target) {
          const issues = fieldIssues.get(target) ?? [];
          issues.push({ severity: "error", message, origin: "schema" });
          fieldIssues.set(target, issues);
        } else {
          info.push({ severity: "error", message, origin: "schema" });
        }
      }
    }
  } catch (error) {
    info.push({
      severity: "error",
      message: `Schema validation failed to run: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  for (const field of fields) {
    const issues = fieldIssues.get(field.name);
    if (issues) {
      field.issues.push(...issues);
    }
  }
  // Required-but-absent fields get their own (empty-value) rows so the
  // missing error is visible in the table instead of vanishing.
  for (const [name, issues] of fieldIssues) {
    if (fieldIssues.get(name) && !fields.some((field) => field.name === name)) {
      const property = effective.properties[name];
      fields.push({
        name,
        value: null,
        valueKind: "null",
        nullable: effective.nullable.has(name),
        fieldType: fieldIconType(property, null, property ? enumsOf(property) : null),
        doc: property ? docOf(property) : null,
        enums: property ? enumsOf(property) : null,
        issues: [...issues],
        known: Object.hasOwn(effective.properties, name),
        ...(effective.required.has(name) ? { required: true } : {}),
      });
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-010
  const summary = { errors: 0, warnings: 0, infos: 0 };
  for (const field of fields) {
    for (const issue of field.issues) {
      summary[issue.severity === "error" ? "errors" : issue.severity === "warning" ? "warnings" : "infos"] += 1;
    }
  }
  for (const issue of info) {
    summary[issue.severity === "error" ? "errors" : issue.severity === "warning" ? "warnings" : "infos"] += 1;
  }
  return {
    present: true,
    fields,
    availableKeys: effective.order,
    availableFields,
    orderMode: "schema",
    schemaFound: true,
    missingRequiredFields,
    info,
    summary,
    linkResults,
    additionalPropertiesAllowed: schema.additionalProperties !== false,
  };
}
