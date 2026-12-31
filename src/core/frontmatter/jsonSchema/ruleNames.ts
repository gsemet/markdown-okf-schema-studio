/*
 * Derived in part from ajv 8.20.0 (https://github.com/ajv-validator/ajv, MIT licence, Copyright (c) 2015-2021 Evgeny Poberezkin):
 * the names of the rule keywords of lib/compile/rules.ts.
 * The licence texts are in THIRD-PARTY-NOTICES.md at the root of the repository.
 */
/** Every keyword the interpreter treats as a rule: a schema object with none of them accepts everything. */
export const RULE_KEYWORDS: Record<string, true> = Object.create(null);
for (const name of [
  "$dynamicAnchor", "$dynamicRef", "$recursiveAnchor", "$recursiveRef", "$comment", "id", "$ref",
  "maximum", "minimum", "exclusiveMaximum", "exclusiveMinimum", "multipleOf", "maxLength", "minLength",
  "pattern", "maxProperties", "minProperties", "required", "maxItems", "minItems", "uniqueItems",
  "type", "nullable", "const", "enum", "not", "anyOf", "oneOf", "allOf", "if", "then", "else",
  "propertyNames", "additionalProperties", "dependencies", "properties", "patternProperties",
  "prefixItems", "items", "contains", "format", "dependentRequired", "dependentSchemas",
  "maxContains", "minContains", "unevaluatedProperties", "unevaluatedItems",
  "formatMaximum", "formatMinimum", "formatExclusiveMaximum", "formatExclusiveMinimum", "x-okf-link",
]) {
  RULE_KEYWORDS[name] = true;
}
