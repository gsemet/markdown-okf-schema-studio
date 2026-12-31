// @implements_req SwRS-MDOKFSTUDIO-FM-018
/*
 * Derived from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * getSchemaRefs, addRef, resolve order and inlineRef of lib/compile/resolve.ts, and from json-schema-traverse 1.0.0
 * (https://github.com/epoberezkin/json-schema-traverse, MIT licence, Copyright (c) 2017 Evgeny Poberezkin): the
 * keyword tables and the walk of index.js (the `traverse` function below).
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { deepEqual, unescapeFragment } from "./helpers";
import { RULE_KEYWORDS } from "./ruleNames";
import { Env, normalizeId } from "./types";
import type { Registry, SchemaObject } from "./types";
import { parseUri, resolveUriString, serializeUri } from "./uri";
import type { UriParts } from "./uri";

/**
 * Where a `$ref` points: the identifiers and anchors of a schema, the lookup of a reference and
 * the decision to compile its target on its own or to inline it. It follows the order of
 * resolution of the previous validator, so that the same references resolve, or fail, alike, except
 * for a name only inherited from Object, such as `constructor`, which finds nothing here. (The
 * keywords of properties and dependencies also apply a key `__proto__`, which that validator skips.)
 */

type Target = Env | SchemaObject | boolean;

export function resolveUrl(base: string, id: string): string {
  return resolveUriString(base, normalizeId(id));
}

function fullPathOf(parts: UriParts): string {
  return `${serializeUri(parts).split("#")[0]}#`;
}

export function getFullPath(id = "", normalize?: boolean): string {
  const text = normalize !== false ? normalizeId(id) : id;
  return fullPathOf(parseUri(text));
}

// Sets, so that a schema key named like a built-in member, such as `constructor`, is in none of them.
const ARRAY_KEYWORDS = new Set(["items", "allOf", "anyOf", "oneOf"]);
const PROPS_KEYWORDS = new Set(["$defs", "definitions", "properties", "patternProperties", "dependencies"]);
const SCHEMA_KEYWORDS = new Set([
  "additionalItems", "items", "contains", "additionalProperties", "propertyNames", "not", "if", "then", "else",
]);
const SKIP_KEYWORDS = new Set([
  "default", "enum", "const", "required", "maximum", "minimum", "exclusiveMaximum", "exclusiveMinimum", "multipleOf",
  "maxLength", "minLength", "pattern", "format", "maxItems", "minItems", "uniqueItems", "maxProperties",
  "minProperties",
]);

type Visit = (sch: SchemaObject, ptr: string, parentPtr: string | undefined) => void;

function escapePtr(str: string): string {
  return str.replace(/~/g, "~0").replace(/\//g, "~1");
}

function traverse(schema: any, ptr: string, visit: Visit, parentPtr?: string): void { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return;
  visit(schema, ptr, parentPtr);
  for (const key in schema) {
    const sch = schema[key];
    if (Array.isArray(sch)) {
      if (ARRAY_KEYWORDS.has(key)) {
        for (let i = 0; i < sch.length; i++) traverse(sch[i], `${ptr}/${key}/${i}`, visit, ptr);
      }
    } else if (PROPS_KEYWORDS.has(key)) {
      if (sch && typeof sch === "object") {
        for (const prop in sch) traverse(sch[prop], `${ptr}/${key}/${escapePtr(prop)}`, visit, ptr);
      }
    } else if (SCHEMA_KEYWORDS.has(key) || !SKIP_KEYWORDS.has(key)) {
      traverse(sch, `${ptr}/${key}`, visit, ptr);
    }
  }
}

const ANCHOR = /^[a-z_][-a-z0-9._]*$/i;

/** Registers the nested identifiers and returns the anchors of a schema; throws on a clash. */
export function getSchemaRefs(
  reg: Registry,
  schema: SchemaObject | boolean,
  baseId: string,
): Record<string, SchemaObject> {
  if (typeof schema === "boolean") return {};
  const schId = normalizeId(schema.$id || baseId);
  const baseIds: Record<string, string> = { "": schId };
  const pathPrefix = getFullPath(schId, false);
  // Looked up by reference: no prototype, so `$ref: "constructor"` finds nothing.
  const localRefs: Record<string, SchemaObject> = Object.create(null);
  const schemaRefs = new Set<string>();
  const ambiguous = (ref: string): Error => new Error(`reference "${ref}" resolves to more than one schema`);
  const checkAmbiguous = (a: unknown, b: unknown, ref: string): void => {
    if (b !== undefined && !deepEqual(a, b)) throw ambiguous(ref);
  };
  traverse(schema, "", (sch, ptr, parentPtr) => {
    if (parentPtr === undefined) return;
    const fullPath = pathPrefix + ptr;
    let innerBaseId = baseIds[parentPtr] as string;
    const addRef = (rawRef: string): string => {
      const ref = normalizeId(innerBaseId ? resolveUriString(innerBaseId, rawRef) : rawRef);
      if (schemaRefs.has(ref)) throw ambiguous(ref);
      schemaRefs.add(ref);
      let schOrRef = reg.refs.get(ref);
      if (typeof schOrRef === "string") schOrRef = reg.refs.get(schOrRef);
      if (typeof schOrRef === "object") checkAmbiguous(sch, schOrRef.schema, ref);
      else if (ref !== normalizeId(fullPath)) {
        if (ref[0] === "#") {
          checkAmbiguous(sch, localRefs[ref], ref);
          localRefs[ref] = sch;
        } else reg.refs.set(ref, fullPath);
      }
      return ref;
    };
    const addAnchor = (anchor: unknown): void => {
      if (typeof anchor !== "string") return;
      if (!ANCHOR.test(anchor)) throw new Error(`invalid anchor "${anchor}"`);
      addRef(`#${anchor}`);
    };
    if (typeof sch.$id === "string") innerBaseId = addRef(sch.$id);
    addAnchor(sch.$anchor);
    addAnchor(sch.$dynamicAnchor);
    baseIds[ptr] = innerBaseId;
  });
  return localRefs;
}

const REF_KEYWORDS = new Set(["$ref", "$recursiveRef", "$recursiveAnchor", "$dynamicRef", "$dynamicAnchor"]);

function hasRef(schema: any): boolean { // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const key in schema) {
    if (REF_KEYWORDS.has(key)) return true;
    const sch = schema[key];
    if (Array.isArray(sch) && sch.some(hasRef)) return true;
    if (typeof sch === "object" && hasRef(sch)) return true;
  }
  return false;
}

function inlineRef(schema: SchemaObject | boolean): boolean {
  return typeof schema === "boolean" ? true : !hasRef(schema);
}

export function schemaHasRulesButRef(schema: SchemaObject): boolean {
  for (const key in schema) if (key !== "$ref" && RULE_KEYWORDS[key]) return true;
  return false;
}

const PREVENT_SCOPE_CHANGE = new Set(["properties", "patternProperties", "enum", "dependencies", "definitions"]);

function getJsonPointer(reg: Registry, parsed: UriParts, env: Env): Env | undefined {
  if (parsed.fragment?.[0] !== "/") return undefined;
  let { baseId, schema } = env;
  for (const part of parsed.fragment.slice(1).split("/")) {
    if (typeof schema === "boolean") return undefined;
    const name = unescapeFragment(part);
    const partSchema = (schema as SchemaObject)[name];
    // A name the schema does not hold, such as `#/$defs/constructor`, leads nowhere.
    if (partSchema === undefined || !Object.hasOwn(schema as object, name)) return undefined;
    schema = partSchema;
    const schId = typeof schema === "object" && (schema as SchemaObject).$id;
    if (!PREVENT_SCOPE_CHANGE.has(part) && schId) baseId = resolveUrl(baseId, schId);
  }
  let found: Env | undefined;
  if (typeof schema !== "boolean" && schema.$ref && !schemaHasRulesButRef(schema)) {
    found = resolveSchema(reg, env.root, resolveUrl(baseId, schema.$ref));
  }
  found = found || new Env({ schema, root: env.root, baseId });
  if (found.schema !== found.root.schema) return found;
  return undefined;
}

function resolveSchema(reg: Registry, root: Env, ref: string): Env | undefined {
  const parsed = parseUri(ref);
  const refPath = fullPathOf(parsed);
  let baseId = getFullPath(root.baseId, undefined);
  if (typeof root.schema === "object" && Object.keys(root.schema).length > 0 && refPath === baseId) {
    return getJsonPointer(reg, parsed, root);
  }
  const id = normalizeId(refPath);
  const schOrRef = reg.refs.get(id) || reg.schemas.get(id);
  if (typeof schOrRef === "string") {
    const sch = resolveSchema(reg, root, schOrRef);
    if (typeof sch?.schema !== "object") return undefined;
    return getJsonPointer(reg, parsed, sch);
  }
  if (typeof schOrRef?.schema !== "object") return undefined;
  if (!schOrRef.validate) reg.compileEnv(schOrRef);
  if (id === normalizeId(ref)) {
    const schema = schOrRef.schema as SchemaObject;
    const schId = schema.$id;
    if (schId) baseId = resolveUrl(baseId, schId);
    return new Env({ schema, root, baseId });
  }
  return getJsonPointer(reg, parsed, schOrRef);
}

function resolveKnown(reg: Registry, root: Env, ref: string): Env | undefined {
  let current = ref;
  let sch: string | Env | undefined;
  while (typeof (sch = reg.refs.get(current)) === "string") current = sch;
  return sch || reg.schemas.get(current) || resolveSchema(reg, root, current);
}

/** The target of a reference: an environment to compile, or a schema to inline. */
export function resolveRef(reg: Registry, root: Env, baseId: string, rawRef: string): Target | undefined {
  const ref = resolveUrl(baseId, rawRef);
  const known = root.refs[ref];
  if (known) return known;
  let sch = resolveKnown(reg, root, ref);
  if (sch === undefined) {
    const schema = root.localRefs?.[ref];
    if (schema) sch = new Env({ schema, root, baseId });
  }
  if (sch === undefined) return undefined;
  const target: Target = inlineRef(sch.schema) ? sch.schema : sch.validate ? sch : reg.compileEnv(sch) ?? sch;
  root.refs[ref] = target;
  return target;
}

/** Resolves a `$schema` reference, as a meta-schema is looked up by its identifier. */
export function getSchemaEnv(reg: Registry, keyRef: string): Env | undefined {
  let ref = keyRef;
  let sch: string | Env | undefined;
  const lookup = (key: string): string | Env | undefined => {
    const id = normalizeId(key);
    return reg.schemas.get(id) || reg.refs.get(id);
  };
  while (typeof (sch = lookup(ref)) === "string") ref = sch;
  if (sch === undefined) {
    const root = new Env({ schema: {} });
    sch = resolveSchema(reg, root, ref);
    if (!sch) return undefined;
    reg.refs.set(ref, sch);
  }
  return sch;
}
