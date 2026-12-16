// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-084
/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the table of keywords and of rule groups of lib/compile/rules.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
import { formatKeyword, formatLimitKeywords } from "./formats";
import { itemsKeywords } from "./kwItems";
import { applicatorKeywords } from "./kwApplicator";
import { propsKeywords } from "./kwProps";
import { refKeywords } from "./kwRefs";
import { createValueKeywords } from "./kwValue";
import type { KeywordDef } from "./types";

/** Every keyword the interpreter knows, and the groups they run in: by value type, in the order of the previous validator. */

// A plain object on purpose: it is looked up by schema keys, as the previous validator did.
export const KEYWORDS: Record<string, KeywordDef> = {
  ...refKeywords,
  ...createValueKeywords(),
  ...applicatorKeywords,
  ...propsKeywords,
  ...itemsKeywords,
  format: formatKeyword,
  ...formatLimitKeywords,
};

export interface Group {
  type: string | undefined;
  keywords: string[];
}

export const GROUPS: Group[] = [
  {
    type: undefined,
    keywords: [
      "$dynamicAnchor", "$dynamicRef", "$recursiveAnchor", "$recursiveRef", "$comment", "id", "$ref", "type",
      "nullable", "const", "enum", "not", "anyOf", "oneOf", "allOf", "if", "then", "else", "x-okf-link",
    ],
  },
  {
    type: "number",
    keywords: ["maximum", "minimum", "exclusiveMaximum", "exclusiveMinimum", "multipleOf", "format"],
  },
  {
    type: "string",
    keywords: [
      "maxLength", "minLength", "pattern", "format", "formatMaximum", "formatMinimum",
      "formatExclusiveMaximum", "formatExclusiveMinimum",
    ],
  },
  {
    type: "array",
    keywords: [
      "maxItems", "minItems", "prefixItems", "items", "contains", "uniqueItems", "maxContains", "minContains",
      "unevaluatedItems",
    ],
  },
  {
    type: "object",
    keywords: [
      "maxProperties", "minProperties", "required", "propertyNames", "additionalProperties", "dependencies",
      "properties", "patternProperties", "dependentRequired", "dependentSchemas", "unevaluatedProperties",
    ],
  },
];
