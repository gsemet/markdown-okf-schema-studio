// @implements_req SwRS-MDOKFSTUDIO-FM-018
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * lib/vocabularies/validation (limits, multipleOf, pattern, required, const, enum, uniqueItems) for the messages and the order of errors.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { boundedRegExp } from "../patternGuard";
import { deepEqual, fieldValue, ucs2Length } from "./helpers";
import { getSchemaTypes, matchesType } from "./typeCheck";
import { error } from "./types";
import type { Check, KCtx, KeywordDef } from "./types";

/**
 * The keywords that check one value against fixed limits: numbers, strings, counts, `required`,
 * `const`, `enum` and `uniqueItems`, with the messages and the order of errors of the previous
 * validator.
 */

/** Builds a pattern matcher; a pattern that is too costly is bounded by `boundedRegExp`. */
export function usePattern(pattern: string): { test(value: string): boolean } {
  // @implements_req SwRS-MDOKFSTUDIO-FM-022
  return boundedRegExp(pattern, "u");
}

function numberLimit(keyword: string, ok: string, fails: (d: number, l: number) => boolean): KeywordDef {
  return {
    schemaType: "number",
    build(c: KCtx): Check {
      const limit = c.schema as number;
      const message = `must be ${ok} ${limit}`;
      return (data, path, rt) => {
        const d = data as number;
        if (fails(d, limit) || Number.isNaN(d)) {
          rt.errors.push(error(path, keyword, message, { comparison: ok, limit }));
        }
      };
    },
  };
}

function countLimit(
  keyword: string,
  noun: string,
  size: (data: any) => number, // eslint-disable-line @typescript-eslint/no-explicit-any
  max: boolean,
): KeywordDef {
  return {
    schemaType: "number",
    build(c: KCtx): Check {
      const limit = c.schema as number;
      const message = `must NOT have ${max ? "more" : "fewer"} than ${limit} ${noun}`;
      return (data, path, rt) => {
        const n = size(data);
        if (max ? n > limit : n < limit) rt.errors.push(error(path, keyword, message, { limit }));
      };
    },
  };
}

const keyCount = (data: object): number => Object.keys(data).length;

function uniqueItems(): KeywordDef {
  return {
    schemaType: "boolean",
    build(c: KCtx): Check | undefined {
      if (!c.schema) return undefined;
      const itemTypes = c.parent.items ? getSchemaTypes(c.parent.items) : [];
      const optimize = itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array");
      const duplicate = (path: string, rt: Parameters<Check>[2], i: number, j: number): void => {
        rt.errors.push(
          error(path, "uniqueItems", `must NOT have duplicate items (items ## ${j} and ${i} are identical)`, { i, j }),
        );
      };
      return (data, path, rt) => {
        const list = data as unknown[];
        let i = list.length;
        if (!(i > 1)) return;
        if (optimize) {
          const indices = Object.create(null) as Record<string, unknown>;
          for (; i--; ) {
            let item = list[i] as any; // eslint-disable-line @typescript-eslint/no-explicit-any
            if (!itemTypes.some((t) => matchesType(t, item))) continue;
            if (itemTypes.length > 1 && typeof item === "string") item += "_";
            if (typeof indices[item] === "number") {
              duplicate(path, rt, i, indices[item] as number);
              return;
            }
            indices[item] = i;
          }
          return;
        }
        for (; i--; ) {
          for (let j = i; j--; ) {
            if (deepEqual(list[i], list[j])) {
              duplicate(path, rt, i, j);
              return;
            }
          }
        }
      };
    },
  };
}

function required(): KeywordDef {
  return {
    schemaType: "array",
    build(c: KCtx): Check | undefined {
      const names = c.schema as string[];
      if (names.length === 0) return undefined;
      return (data, path, rt) => {
        for (const name of names) {
          if (fieldValue(data, name) === undefined) {
            rt.errors.push(
              error(path, "required", `must have required property '${name}'`, { missingProperty: name }),
            );
          }
        }
      };
    },
  };
}

export function createValueKeywords(): Record<string, KeywordDef> {
  return {
    maximum: numberLimit("maximum", "<=", (d, l) => d > l),
    minimum: numberLimit("minimum", ">=", (d, l) => d < l),
    exclusiveMaximum: numberLimit("exclusiveMaximum", "<", (d, l) => d >= l),
    exclusiveMinimum: numberLimit("exclusiveMinimum", ">", (d, l) => d <= l),
    multipleOf: {
      schemaType: "number",
      build(c: KCtx): Check {
        const limit = c.schema as number;
        return (data, path, rt) => {
          const res = (data as number) / limit;
          if (limit === 0 || res !== parseInt(String(res), 10)) {
            rt.errors.push(error(path, "multipleOf", `must be multiple of ${limit}`, { multipleOf: limit }));
          }
        };
      },
    },
    maxLength: countLimit("maxLength", "characters", (s: string) => ucs2Length(s), true),
    minLength: countLimit("minLength", "characters", (s: string) => ucs2Length(s), false),
    pattern: {
      schemaType: "string",
      build(c: KCtx): Check {
        const pattern = c.schema as string;
        const rx = usePattern(pattern);
        return (data, path, rt) => {
          if (!rx.test(data as string)) {
            rt.errors.push(error(path, "pattern", `must match pattern "${pattern}"`, { pattern }));
          }
        };
      },
    },
    maxItems: countLimit("maxItems", "items", (a: unknown[]) => a.length, true),
    minItems: countLimit("minItems", "items", (a: unknown[]) => a.length, false),
    uniqueItems: uniqueItems(),
    maxProperties: countLimit("maxProperties", "properties", keyCount, true),
    minProperties: countLimit("minProperties", "properties", keyCount, false),
    required: required(),
    const: {
      build(c: KCtx): Check {
        const value = c.schema;
        const isObject = value && typeof value === "object";
        return (data, path, rt) => {
          if (isObject ? !deepEqual(data, value) : data !== value) {
            rt.errors.push(error(path, "const", "must be equal to constant", { allowedValue: value }));
          }
        };
      },
    },
    enum: {
      schemaType: "array",
      build(c: KCtx): Check {
        const values = c.schema as unknown[];
        if (values.length === 0) throw new Error("enum must have non-empty array");
        return (data, path, rt) => {
          const found = values.some((v) => (v && typeof v === "object" ? deepEqual(data, v) : data === v));
          if (!found) {
            rt.errors.push(
              error(path, "enum", "must be equal to one of the allowed values", { allowedValues: values }),
            );
          }
        };
      },
    },
  };
}
