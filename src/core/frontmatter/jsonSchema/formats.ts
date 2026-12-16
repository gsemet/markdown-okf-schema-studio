// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin)
 * (lib/vocabularies/format/format.ts) and from ajv-formats 3.0.1 (https://github.com/ajv-validator/ajv-formats, MIT licence,
 * Copyright (c) 2020 Evgeny Poberezkin): src/limit.ts, the format limits. The format table itself is the
 * dependency ajv-formats/dist/formats, read at run time, not copied.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { fullFormats } from "ajv-formats/dist/formats";
import { error } from "./types";
import type { Check, KCtx, KeywordDef } from "./types";

/**
 * The `format` keyword and the four format limits (`formatMaximum`, `formatMinimum`,
 * `formatExclusiveMaximum`, `formatExclusiveMinimum`) over the `ajv-formats` "full" table. A format
 * that is not in the table is ignored without a warning.
 */

interface FormatObject {
  type?: string;
  validate: (data: unknown) => boolean;
  compare?: (a: string, b: string) => number;
}

// A plain object on purpose: the lookup then behaves as the one the previous validator did.
const FORMATS: Record<string, unknown> = {};
for (const name of Object.keys(fullFormats)) {
  FORMATS[name] = (fullFormats as unknown as Record<string, unknown>)[name];
}

export const formatKeyword: KeywordDef = {
  schemaType: "string",
  build(c: KCtx): Check | undefined {
    const name = c.schema as string;
    // The previous validator compiled its meta-schemas without format validation.
    if (c.it.env.meta) return undefined;
    const def = name === "__proto__" ? undefined : FORMATS[name];
    if (!def || def === true) return undefined;
    let type = "string";
    let validate: (data: unknown) => boolean;
    if (def instanceof RegExp) validate = (data) => def.test(data as string);
    else if (typeof def === "object") {
      const obj = def as FormatObject;
      type = obj.type || "string";
      validate = (data) => obj.validate(data);
    } else validate = def as (data: unknown) => boolean;
    if (type !== c.ruleType) return undefined;
    return (data, path, rt) => {
      if (!validate(data)) {
        rt.errors.push(error(path, "format", `must match format "${name}"`, { format: name }));
      }
    };
  },
};

const LIMITS: Record<string, { ok: string; fail: (diff: number) => boolean }> = {
  formatMaximum: { ok: "<=", fail: (diff) => diff > 0 },
  formatMinimum: { ok: ">=", fail: (diff) => diff < 0 },
  formatExclusiveMaximum: { ok: "<", fail: (diff) => diff >= 0 },
  formatExclusiveMinimum: { ok: ">", fail: (diff) => diff <= 0 },
};

function formatLimit(keyword: string): KeywordDef {
  const limit = LIMITS[keyword] as { ok: string; fail: (diff: number) => boolean };
  return {
    schemaType: "string",
    dependencies: ["format"],
    build(c: KCtx): Check | undefined {
      const def = FORMATS[c.parent.format];
      if (!def || def === true) return undefined;
      const obj = def as FormatObject;
      if (typeof def !== "object" || def instanceof RegExp || typeof obj.compare !== "function") {
        throw new Error(
          `"${keyword}": format "${c.parent.format}" does not define "compare" function`,
        );
      }
      const bound = c.schema as string;
      return (data, path, rt) => {
        if (limit.fail((obj.compare as (a: string, b: string) => number)(data as string, bound))) {
          rt.errors.push(
            error(path, keyword, `should be ${limit.ok} ${bound}`, {
              comparison: limit.ok,
              limit: bound,
            }),
          );
        }
      };
    },
  };
}

export const formatLimitKeywords: Record<string, KeywordDef> = {
  formatMaximum: formatLimit("formatMaximum"),
  formatMinimum: formatLimit("formatMinimum"),
  formatExclusiveMaximum: formatLimit("formatExclusiveMaximum"),
  formatExclusiveMinimum: formatLimit("formatExclusiveMinimum"),
};
