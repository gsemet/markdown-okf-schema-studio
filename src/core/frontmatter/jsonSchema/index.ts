// @implements_req SwRS-MDOKFSTUDIO-FM-018
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the compilation and schema validation flow of lib/core.ts and lib/compile/index.ts, and its error texts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { compileEnv, schemaHasRules } from "./build";
import { META_SCHEMAS_2020 } from "./metaSchema2020";
import { getSchemaEnv, getSchemaRefs } from "./resolve";
import { Env, normalizeId } from "./types";
import type { Registry, Runtime, SchemaObject, ValidationError } from "./types";
import { ValidationError as AsyncValidationError } from "./validationError";

/**
 * Compiles a JSON Schema (draft 2020-12) into a validator that never generates or evaluates code,
 * so it runs under a strict content security policy. It validates the schema against the
 * meta-schema first and reports a problem in the words of the previous validator.
 */

export type { ValidationError } from "./types";

export interface SchemaValidator {
  /** `true` or `false`; for an asynchronous schema (`$async`) a promise, which is never `true`. */
  (data: unknown): boolean;
  errors: ValidationError[] | null;
  $async?: true;
}

const META_SCHEMA_ID = "https://json-schema.org/draft/2020-12/schema";

interface MetaTables {
  schemas: Map<string, Env>;
  refs: Map<string, string | Env>;
}

function newRegistry(tables: MetaTables | undefined): Registry {
  const reg: Registry = {
    schemas: tables?.schemas ?? new Map(),
    refs: new Map(tables?.refs ?? []),
    compiling: [],
    compileEnv: (env) => compileEnv(reg, env),
  };
  return reg;
}

let metaTables: MetaTables | undefined;

function getMetaTables(): MetaTables {
  if (metaTables) return metaTables;
  const holder = newRegistry(undefined);
  for (const doc of META_SCHEMAS_2020) {
    const schema = doc as SchemaObject;
    const baseId = normalizeId(schema.$id);
    const localRefs = getSchemaRefs(holder, schema, baseId);
    const env = new Env({ schema, baseId, localRefs, meta: true, isRootUnit: true });
    holder.refs.set(baseId, env);
    holder.schemas.set(baseId, env);
  }
  holder.refs.set("http://json-schema.org/schema", META_SCHEMA_ID);
  metaTables = { schemas: holder.schemas, refs: holder.refs };
  return metaTables;
}

function errorsText(errors: ValidationError[]): string {
  return errors
    .map((e) => `data${e.instancePath} ${e.message}`)
    .reduce((text, msg) => `${text}, ${msg}`);
}

function run(env: Env, data: unknown): { ok: boolean; errors: ValidationError[] } {
  const rt: Runtime = { errors: [], quick: false, dynamicAnchors: Object.create(null) };
  const ok = (env.validate as NonNullable<Env["validate"]>)(data, "", rt, undefined);
  return { ok, errors: rt.errors };
}

function validateSchema(reg: Registry, schema: SchemaObject | boolean): void {
  let $schema = (schema as SchemaObject).$schema;
  if ($schema !== undefined && typeof $schema !== "string") throw new Error("$schema must be a string");
  $schema = $schema || META_SCHEMA_ID;
  const env = getSchemaEnv(reg, $schema as string);
  if (!env) throw new Error(`no schema with key or ref "${$schema}"`);
  if (!env.validate) reg.compileEnv(env);
  const { ok, errors } = run(env, schema);
  if (!ok) throw new Error(`schema is invalid: ${errorsText(errors)}`);
}

/** Compiles a schema; it throws, with the message of the previous validator, when the schema is invalid. */
export function compileSchema(schema: unknown): SchemaValidator {
  let id: string | undefined;
  if (typeof schema === "object") id = (schema as SchemaObject).$id;
  else if (typeof schema !== "boolean") throw new Error("schema must be object or boolean");
  const reg = newRegistry(getMetaTables());
  const baseId = normalizeId(id);
  const localRefs = getSchemaRefs(reg, schema as SchemaObject | boolean, baseId);
  const env = new Env({ schema: schema as SchemaObject | boolean, baseId, localRefs, isRootUnit: true });
  validateSchema(reg, schema as SchemaObject | boolean);
  reg.compileEnv(env);
  const validate = ((data: unknown): boolean => {
    const { ok, errors } = run(env, data);
    validate.errors = ok ? null : errors;
    return ok;
  }) as SchemaValidator;
  validate.errors = null;
  if (env.isAsync) return asyncValidator(env, schema as SchemaObject, validate);
  return validate;
}

/**
 * An asynchronous schema answers with a promise: the value when it is valid (`true` for a schema
 * without a rule whose `$async` is not exactly `true`), a `ValidationError` with the errors when it
 * is not, and whatever a failing run throws.
 */
function asyncValidator(env: Env, schema: SchemaObject, sync: SchemaValidator): SchemaValidator {
  const keepsData = schemaHasRules(schema) || schema.$async === true;
  const validate = ((data: unknown): Promise<unknown> => {
    try {
      const { ok, errors } = run(env, data);
      return ok ? Promise.resolve(keepsData ? data : true) : Promise.reject(new AsyncValidationError(errors));
    } catch (error) {
      return Promise.reject(error);
    }
  }) as unknown as SchemaValidator;
  validate.errors = sync.errors;
  validate.$async = true;
  return validate;
}
