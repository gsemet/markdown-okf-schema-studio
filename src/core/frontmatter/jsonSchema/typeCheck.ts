/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/compile/validate/dataType.ts and getSchemaTypes of lib/compile/validate/index.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import type { SchemaObject } from "./types";

const JSON_TYPES = new Set(["number", "integer", "string", "boolean", "null", "array", "object"]);

function jsonTypes(type: unknown): string[] {
  const types: unknown[] = Array.isArray(type) ? type : type ? [type] : [];
  if (types.every((t) => JSON_TYPES.has(t as string))) return types as string[];
  throw new Error(`type must be JSONType or JSONType[]: ${types.join(",")}`);
}

/** The types a schema accepts: `type`, plus `null` when `nullable` is true. */
export function getSchemaTypes(schema: SchemaObject | boolean): string[] {
  const types = jsonTypes((schema as SchemaObject).type);
  if (types.includes("null")) {
    if ((schema as SchemaObject).nullable === false) {
      throw new Error("type: null contradicts nullable: false");
    }
  } else {
    if (!types.length && (schema as SchemaObject).nullable !== undefined) {
      throw new Error('"nullable" cannot be used without "type"');
    }
    if ((schema as SchemaObject).nullable === true) types.push("null");
  }
  return types;
}

/** Whether a value is of a JSON type, with numbers not checked for finiteness. */
export function matchesType(type: string, value: unknown): boolean {
  switch (type) {
    case "null":
      return value === null;
    case "number":
      return typeof value === "number";
    case "integer":
      return typeof value === "number" && !((value as number) % 1) && !Number.isNaN(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    default:
      return false;
  }
}
