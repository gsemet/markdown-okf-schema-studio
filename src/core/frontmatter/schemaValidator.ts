import { compileSchema } from "./jsonSchema";
import type { SchemaValidator } from "./jsonSchema";

/**
 * The compiled validators of the frontmatter schemas. They are built by the project's own
 * interpreter (`./jsonSchema`), which never generates or evaluates code, so they run in a page
 * whose content security policy refuses `eval`. Each cache holds its validators weakly, by the
 * schema object they were built from.
 */

export type { SchemaValidator } from "./jsonSchema";

const validatorCache = new WeakMap<object, SchemaValidator>();
const branchValidatorCache = new WeakMap<object, WeakMap<object, SchemaValidator>>();
// The branches validated for a resolved root, so they can be released with it.
const branchesByRoot = new WeakMap<object, object[]>();

// The number of cache entries still alive: one per compiled schema and one per branch of a root.
// An entry leaves the count when its root releases it or when the schema it hangs on is collected.
interface Entry {
  counted: boolean;
}
let liveEntries = 0;
const collected = new FinalizationRegistry<Entry>((entry) => uncount(entry));

function uncount(entry: Entry): void {
  if (!entry.counted) return;
  entry.counted = false;
  liveEntries -= 1;
}

function count(owner: object): Entry {
  const entry: Entry = { counted: true };
  liveEntries += 1;
  collected.register(owner, entry);
  return entry;
}

const entryOfSchema = new WeakMap<object, Entry>();
const entryOfBranch = new WeakMap<object, WeakMap<object, Entry>>();

// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
export function getCachedValidator(schema: object): SchemaValidator {
  const cached = validatorCache.get(schema);
  if (cached) return cached;
  const compiled = compileSchema(schema);
  validatorCache.set(schema, compiled);
  entryOfSchema.set(schema, count(schema));
  return compiled;
}

export function getCachedBranchValidator(
  branch: object,
  rootSchema: object,
  expandedBranch: unknown,
): SchemaValidator {
  let validatorsByRoot = branchValidatorCache.get(branch);
  if (!validatorsByRoot) {
    validatorsByRoot = new WeakMap<object, SchemaValidator>();
    branchValidatorCache.set(branch, validatorsByRoot);
  }
  const cached = validatorsByRoot.get(rootSchema);
  if (cached) return cached;
  const compiled = compileSchema(expandedBranch);
  validatorsByRoot.set(rootSchema, compiled);
  let entries = entryOfBranch.get(branch);
  if (!entries) {
    entries = new WeakMap<object, Entry>();
    entryOfBranch.set(branch, entries);
  }
  entries.set(rootSchema, count(branch));
  const branches = branchesByRoot.get(rootSchema) ?? [];
  branches.push(branch);
  branchesByRoot.set(rootSchema, branches);
  return compiled;
}

export function validateWithCachedValidator(schema: unknown, value: unknown): boolean {
  if (schema === true) return true;
  if (schema === false || !schema || typeof schema !== "object") return false;
  return getCachedValidator(schema)(value) === true;
}

/**
 * Drops every compiled validator that belongs to a resolved schema (the root, its sub-schemas such
 * as `if`, and the validators of its branches) from the caches so they can be collected.
 */
export function releaseSchemaValidators(root: object): void {
  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    if (validatorCache.has(node)) {
      validatorCache.delete(node);
      const entry = entryOfSchema.get(node);
      if (entry) uncount(entry);
    }
    for (const child of Object.values(node)) visit(child);
  };
  visit(root);
  for (const branch of branchesByRoot.get(root) ?? []) {
    branchValidatorCache.get(branch)?.delete(root);
    const entry = entryOfBranch.get(branch)?.get(root);
    if (entry) uncount(entry);
  }
  branchesByRoot.delete(root);
}

export function schemaValidatorCacheSizeForTests(): number {
  return liveEntries;
}
