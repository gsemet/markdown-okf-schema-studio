import { fullFormats } from "ajv-formats/dist/formats";

import { extraCases } from "./schemaParityExtra";

/** The hand-written cases of the parity test: a schema and the values it is run on. */

export interface Case {
  name: string;
  schema: unknown;
  values?: unknown[];
}

/** Values of every JSON type, with the ones that sit on a limit. */
export const POOL: unknown[] = [
  null, true, false, 0, 1, -1, 1.5, 2, 3, 10, 1e21, 2147483648, 9007199254740993, NaN, Infinity,
  "", "a", "ab", "abc", "abcdef", "aaaaa", "x1", "2020-01-01", "2020-06-01", "2021-01-01", "12:00:00Z",
  "2020-01-01T00:00:00Z", "a@b.co", "http://x.y/z", "192.168.0.1", "::1", "/a/b", "1/a", "P1D", "(", "^a$",
  "550e8400-e29b-41d4-a716-446655440000", "\u{1F600}x",
  [], [1], [1, 1], [1, "1"], ["a", "b"], ["a", "a"], [[1], [1]], [{ a: 1 }, { a: 1 }], [1, 2, 3], [null, null],
  [1, "a", true], [{}, 1],
  {}, { a: 1 }, { a: "x" }, { a: "x", b: 2 }, { a: 1, b: 2, c: 3 }, { b: 1 }, { ab: 1, x: 2 }, { a: null },
  { a: [1] }, { a: { a: 1 } }, { constructor: 1 }, { "a/b": 1, "c~d": 2 },
  // A YAML date reaches the validator as a Date object.
  new Date("2020-01-01T00:00:00.000Z"), { toString: 1 },
];

export const STRING_FORMAT_VALUES: unknown[] = [
  "", "x", "2020-01-01", "2020-02-30", "12:00:00Z", "12:00:00+01:00", "25:00:00", "2020-01-01T00:00:00Z",
  "2020-01-01 00:00:00", "a@b.co", "a@", "http://x.y/z", "x.y", "//x", "192.168.0.1", "999.1.1.1", "::1", "1::",
  "550e8400-e29b-41d4-a716-446655440000", "urn:uuid:550e8400-e29b-41d4-a716-446655440000", "/a/b", "1/a", "~", "P1D",
  "P1Y2M", "(", "^a$", "{a}", "{a", "a.b", "a-b.c", "AAA=", "aGVsbG8=", "abc", "123", "-1", "1.5", "5e3",
  "https://example.com/a b", "#frag", "../x", "[1,2]", "\\d", "a*", "[", "a$", "\u00e9",
];
export const NUMBER_FORMAT_VALUES: unknown[] = [
  0, 1, -1, 1.5, 2147483647, 2147483648, -2147483648, -2147483649, 9007199254740991, 9007199254740992,
  3.4028234663852886e38, 3.5e38, 1.7976931348623157e308, 1e309, NaN, Infinity, -Infinity, "1", null,
];

const KEYWORD_SCHEMAS: Array<[string, unknown]> = [
  ["maximum", { maximum: 2 }], ["minimum", { minimum: 2 }], ["exclusiveMaximum", { exclusiveMaximum: 2 }],
  ["exclusiveMinimum", { exclusiveMinimum: 2 }], ["multipleOf", { multipleOf: 2 }],
  ["multipleOf fraction", { multipleOf: 0.5 }], ["multipleOf zero", { multipleOf: 0 }],
  ["maxLength", { maxLength: 2 }], ["minLength", { minLength: 2 }], ["pattern", { pattern: "^a" }],
  ["pattern unicode", { pattern: "^.$" }], ["maxItems", { maxItems: 1 }], ["minItems", { minItems: 2 }],
  ["uniqueItems", { uniqueItems: true }], ["uniqueItems false", { uniqueItems: false }],
  ["uniqueItems typed", { items: { type: "number" }, uniqueItems: true }],
  ["uniqueItems typed multi", { items: { type: ["string", "number"] }, uniqueItems: true }],
  ["uniqueItems typed object", { items: { type: "object" }, uniqueItems: true }],
  ["maxProperties", { maxProperties: 1 }], ["minProperties", { minProperties: 2 }],
  ["required", { required: ["a", "b"] }], ["required empty", { required: [] }],
  ["required typed", { type: "object", required: ["a"] }],
  ["const", { const: 1 }], ["const object", { const: { a: 1 } }], ["const array", { const: [1, "a"] }],
  ["const null", { const: null }], ["enum", { enum: [1, "a", null, { a: 1 }, [1]] }],
  ["not", { not: { type: "string" } }], ["not true", { not: true }], ["not false", { not: false }],
  ["not empty", { not: {} }], ["not nested", { not: { not: { type: "number" } } }],
  ["anyOf", { anyOf: [{ type: "string" }, { minimum: 2 }] }], ["anyOf true", { anyOf: [{}, { type: "string" }] }],
  ["oneOf", { oneOf: [{ type: "number" }, { minimum: 2 }] }],
  ["oneOf three", { oneOf: [{ type: "number" }, { minimum: 0 }, { maximum: 10 }] }],
  ["oneOf true", { oneOf: [true, { type: "string" }] }],
  ["allOf", { allOf: [{ type: "number" }, { minimum: 2 }, { maximum: 10 }] }],
  ["if then else", { if: { type: "number" }, then: { minimum: 2 }, else: { type: "string" } }],
  ["if then", { if: { type: "number" }, then: { minimum: 2 } }], ["if else", { if: { type: "number" }, else: { maxLength: 1 } }],
  ["if alone", { if: { type: "number" } }],
  ["if false", { if: false, then: { type: "string" }, else: { type: "number" } }],
  ["propertyNames", { propertyNames: { maxLength: 1 } }],
  ["propertyNames pattern", { propertyNames: { pattern: "^[a-b]+$" } }],
  ["additionalProperties false", { additionalProperties: false }],
  ["additionalProperties schema", { additionalProperties: { type: "number" } }],
  ["additionalProperties with properties", { properties: { a: {} }, additionalProperties: false }],
  ["additionalProperties with pattern", { patternProperties: { "^a": {} }, additionalProperties: { type: "number" } }],
  ["additionalProperties many", { properties: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {}, h: {}, i: {} }, additionalProperties: false }],
  ["dependencies", { dependencies: { a: ["b"], b: { required: ["c"] } } }],
  ["dependentRequired", { dependentRequired: { a: ["b", "c"] } }], ["dependentRequired one", { dependentRequired: { a: ["b"] } }],
  ["dependentSchemas", { dependentSchemas: { a: { required: ["b"] }, b: { properties: { c: { type: "string" } } } } }],
  ["properties", { properties: { a: { type: "string" }, b: { type: "number" } } }],
  ["properties prototype", { properties: { constructor: { type: "string" }, toString: { type: "number" } } }],
  ["patternProperties", { patternProperties: { "^a": { type: "number" }, "b$": { type: "string" } } }],
  ["prefixItems", { prefixItems: [{ type: "number" }, { type: "string" }] }],
  ["prefixItems items false", { prefixItems: [{ type: "number" }], items: false }],
  ["prefixItems items schema", { prefixItems: [{ type: "number" }], items: { type: "string" } }],
  ["items", { items: { type: "number" } }], ["items false", { items: false }], ["items true", { items: true }],
  ["contains", { contains: { type: "number" } }], ["contains true", { contains: {} }],
  ["contains min", { contains: { type: "number" }, minContains: 2 }],
  ["contains max", { contains: { type: "number" }, maxContains: 1 }],
  ["contains min max", { contains: { type: "number" }, minContains: 1, maxContains: 2 }],
  ["contains min zero", { contains: { type: "number" }, minContains: 0 }],
  ["contains min zero max", { contains: { type: "number" }, minContains: 0, maxContains: 1 }],
  ["contains min over max", { contains: { type: "number" }, minContains: 3, maxContains: 1 }],
  ["contains true min", { contains: true, minContains: 2, maxContains: 3 }],
  ["unevaluatedProperties false", { properties: { a: {} }, unevaluatedProperties: false }],
  ["unevaluatedProperties schema", { properties: { a: {} }, unevaluatedProperties: { type: "number" } }],
  ["unevaluatedProperties allOf", { allOf: [{ properties: { a: {} } }], unevaluatedProperties: false }],
  ["unevaluatedProperties anyOf", { anyOf: [{ properties: { a: {} } }, { properties: { b: {} } }], unevaluatedProperties: false }],
  ["unevaluatedProperties oneOf", { oneOf: [{ properties: { a: {} } }, { properties: { b: {} } }], unevaluatedProperties: false }],
  ["unevaluatedProperties if", { if: { properties: { a: { const: 1 } } }, then: { properties: { b: {} } }, unevaluatedProperties: false }],
  ["unevaluatedProperties pattern", { patternProperties: { "^a": {} }, unevaluatedProperties: false }],
  ["unevaluatedProperties dependentSchemas", { dependentSchemas: { a: { properties: { b: {} } } }, unevaluatedProperties: false }],
  ["unevaluatedProperties nested", { properties: { a: { properties: { b: {} }, unevaluatedProperties: false } } }],
  ["unevaluatedProperties in allOf", { allOf: [{ properties: { a: {} }, unevaluatedProperties: false }, { properties: { b: {} } }] }],
  ["unevaluatedProperties additional", { additionalProperties: {}, unevaluatedProperties: false }],
  ["unevaluatedItems false", { prefixItems: [{}], unevaluatedItems: false }],
  ["unevaluatedItems schema", { prefixItems: [{}], unevaluatedItems: { type: "number" } }],
  ["unevaluatedItems alone", { unevaluatedItems: false }], ["unevaluatedItems contains", { contains: { type: "number" }, unevaluatedItems: false }],
  ["unevaluatedItems allOf", { allOf: [{ prefixItems: [{}, {}] }], unevaluatedItems: false }],
  ["unevaluatedItems anyOf", { anyOf: [{ prefixItems: [{}] }, { prefixItems: [{}, {}] }], unevaluatedItems: false }],
  ["unevaluatedItems items", { items: {}, unevaluatedItems: false }],
  ["nullable", { type: "string", nullable: true }], ["nullable array", { type: ["string"], nullable: true }],
  ["type number", { type: "number" }], ["type integer", { type: "integer" }], ["type string", { type: "string" }],
  ["type boolean", { type: "boolean" }], ["type null", { type: "null" }], ["type array", { type: "array" }],
  ["type object", { type: "object" }], ["type multi", { type: ["string", "number"] }],
  ["type array object", { type: ["array", "object"] }], ["type integer number", { type: ["integer", "number"] }],
  ["type with rules", { type: "string", minLength: 2 }], ["type integer with rules", { type: "integer", minimum: 2, const: 3 }],
  ["type multi with rules", { type: ["string", "number"], minLength: 2, minimum: 2 }],
  ["type nullable rules", { type: "string", nullable: true, minLength: 2 }],
  ["true", true], ["false", false], ["empty", {}], ["title only", { title: "x", description: "d" }],
  ["multi keyword", { type: "object", required: ["a", "z"], minProperties: 4, maxProperties: 1, properties: { a: { type: "string", minLength: 3 } }, additionalProperties: false }],
  ["multi string", { type: "string", maxLength: 1, minLength: 3, pattern: "^z", format: "email", const: "q", enum: ["w"] }],
  ["multi number", { type: "number", maximum: 0, minimum: 5, exclusiveMaximum: 0, exclusiveMinimum: 5, multipleOf: 3, const: 7 }],
  ["multi array", { type: "array", maxItems: 0, minItems: 3, uniqueItems: true, contains: { const: 9 }, items: { type: "string" } }],
  ["x-okf-link", { type: "string", "x-okf-link": { resolution: "x" } }], ["x-okf-link alone", { "x-okf-link": 5 }],
  ["comment", { $comment: "x", type: "string" }],
  ["format unknown", { format: "nope" }], ["format unknown typed", { type: "string", format: "nope" }],
  ["format password", { format: "password" }], ["format binary", { format: "binary" }],
  ["$schema 2020", { $schema: "https://json-schema.org/draft/2020-12/schema", type: "string" }],
  ["$schema 2020 hash", { $schema: "https://json-schema.org/draft/2020-12/schema#", type: "string" }],
  ["$schema alias", { $schema: "http://json-schema.org/schema", type: "string" }],
  ["$schema draft-07", { $schema: "http://json-schema.org/draft-07/schema#", type: "string" }],
  ["$schema draft-2019", { $schema: "https://json-schema.org/draft/2019-09/schema", type: "string" }],
  ["$schema number", { $schema: 3 }], ["$schema unknown", { $schema: "http://x/y" }],
  ["$schema meta validation", { $schema: "https://json-schema.org/draft/2020-12/meta/validation", type: "string" }],
  ["$id recursive", { $id: "http://x/s", properties: { a: { $ref: "#" } }, type: "object" }],
  ["no $id recursive", { properties: { a: { $ref: "#" } }, type: "object" }],
  ["$id slash recursive", { $id: "http://x/s", properties: { a: { $ref: "#/" } }, type: "object" }],
  ["$id urn", { $id: "urn:x", type: "string" }], ["$id urn trailing", { $id: "urn:x:", type: "string" }],
  ["$id urn full", { $id: "urn:a:b", properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { type: "number" } } }],
  ["$id uuid", { $id: "urn:uuid:550e8400-e29b-41d4-a716-446655440000", properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { type: "number" } } }],
  ["$id absolute relative ref", { $id: "http://x/dir/s.json", properties: { a: { $ref: "other.json" } } }],
  ["$id absolute relative ref found", { $id: "http://x/dir/s.json", properties: { a: { $ref: "other.json" } }, $defs: { o: { $id: "other.json", type: "number" } } }],
  ["$id nested missing", { type: "object", properties: { a: { $id: "http://x/n", properties: { b: { $ref: "missing" } } } } }],
  ["$id root missing", { $id: "http://x/r", properties: { a: { $ref: "missing" } } }],
  ["$id nested found", { type: "object", properties: { a: { $id: "http://x/n", $defs: { q: { type: "string" } }, properties: { b: { $ref: "#/$defs/q" } } } } }],
  ["$id host case", { $id: "HTTP://X.Y:80/a/../b", properties: { a: { $ref: "#" } } }],
  ["$id fragment", { $id: "http://x/s#", type: "string" }], ["$id empty", { $id: "", type: "string" }],
  ["$anchor", { properties: { a: { $ref: "#foo" } }, $defs: { f: { $anchor: "foo", type: "number" } } }],
  ["$anchor invalid", { $defs: { f: { $anchor: "1x", type: "number" } } }],
  ["$anchor under $id", { $id: "http://x/s", properties: { a: { $ref: "#foo" } }, $defs: { f: { $anchor: "foo", type: "number" } } }],
  ["$anchor duplicated", { $defs: { f: { $anchor: "foo", type: "number" }, g: { $anchor: "foo", type: "string" } }, properties: { a: { $ref: "#foo" } } }],
  ["$anchor same", { $defs: { f: { $anchor: "foo", type: "number" } }, allOf: [{ $ref: "#foo" }] }],
  ["$defs ref", { properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { type: "number" } } }],
  ["$defs ref recursive", { $ref: "#/$defs/t", $defs: { t: { type: "object", properties: { n: { $ref: "#/$defs/t" } } } } }],
  ["$defs ref missing", { properties: { a: { $ref: "#/$defs/nope" } } }],
  ["$ref missing", { $ref: "#/nope" }], ["$ref external", { $ref: "http://x/y" }], ["$ref relative", { $ref: "other.json" }],
  ["$ref with siblings", { $ref: "#/$defs/d", minimum: 5, $defs: { d: { type: "number" } } }],
  ["$ref only with title", { $ref: "#/$defs/d", title: "t", $defs: { d: { type: "number" } } }],
  ["$ref true", { $ref: "#/$defs/d", $defs: { d: true } }], ["$ref false", { $ref: "#/$defs/d", $defs: { d: false } }],
  ["$ref pointer escaped", { $ref: "#/$defs/a~1b%25", $defs: { "a/b%": { type: "number" } } }],
  ["$ref to meta", { $ref: "https://json-schema.org/draft/2020-12/meta/validation#/$defs/nonNegativeInteger" }],
  ["$ref to meta schema", { properties: { a: { $ref: "https://json-schema.org/draft/2020-12/schema" } } }],
  ["$ref unevaluated static", { $ref: "#/$defs/d", unevaluatedProperties: false, $defs: { d: { properties: { a: {} } } } }],
  ["$ref unevaluated dynamic", { $ref: "#/$defs/d", unevaluatedProperties: false, $defs: { d: { anyOf: [{ properties: { a: {} } }, { properties: { b: {} } }] } } }],
  ["$ref unevaluated recursive", { $ref: "#/$defs/d", unevaluatedProperties: false, $defs: { d: { properties: { a: { $ref: "#/$defs/d" } } } } }],
  ["$ref unevaluatedItems dynamic", { $ref: "#/$defs/d", unevaluatedItems: false, $defs: { d: { oneOf: [{ prefixItems: [{}] }, { prefixItems: [{}, {}] }] } } }],
  ["$ref unevaluatedItems static", { $ref: "#/$defs/d", unevaluatedItems: false, $defs: { d: { prefixItems: [{}], $ref: "#/$defs/e" }, e: { type: "array" } } }],
  ["$ref in not", { not: { $ref: "#/$defs/d" }, $defs: { d: { type: "object", properties: { a: { pattern: "x" }, b: { pattern: "y" } }, required: ["a"] } } }],
  ["$dynamicRef", { $id: "http://x/d", $dynamicAnchor: "node", type: "object", properties: { a: { $dynamicRef: "#node" } } }],
  ["$dynamicRef no anchor", { $id: "http://x/d", type: "object", properties: { a: { $dynamicRef: "#node" } } }],
  ["$dynamicRef bad", { $id: "http://x/d", properties: { a: { $dynamicRef: "x" } } }],
  ["$dynamicAnchor nested", { $id: "http://x/d", properties: { a: { $dynamicAnchor: "n", type: "string" }, b: { $dynamicRef: "#n" } } }],
  ["$recursiveRef", { $id: "http://x/r", $recursiveAnchor: true, type: "object", properties: { a: { $recursiveRef: "#" } } }],
  ["$recursiveAnchor false", { $recursiveAnchor: false, type: "string" }],
  ["$recursiveAnchor string", { $recursiveAnchor: "x" }],
  ["id keyword", { id: "x", type: "string" }],
  ["definitions", { definitions: { d: { type: "number" } }, properties: { a: { $ref: "#/definitions/d" } } }],
  ["dependencies array legacy", { dependencies: { a: ["b"] } }],
  ["additionalItems legacy", { items: [{ type: "string" }], additionalItems: false }],
  ["unknown keyword", { foo: 1, type: "string" }], ["unknown keyword only", { foo: 1 }],
  ["constructor key schema", { constructor: 1, toString: 2 }], ["proto key", JSON.parse('{"properties":{"__proto__":{"type":"string"}},"unevaluatedProperties":false}')],
  ["pattern bound", { pattern: "^(a+)+$" }], ["pattern bound long", { pattern: "^a*$" }],
  ["patternProperties bound", { patternProperties: { "^(a+)+$": { type: "number" } } }],
  ["patternProperties bound unevaluated", { patternProperties: { "^(a+)+$": {} }, unevaluatedProperties: false }],
  ["additionalProperties bound", { patternProperties: { "^(a+)+$": {} }, additionalProperties: false }],
  ["pattern in not", { not: { pattern: "^(a+)+$" } }], ["pattern in anyOf", { anyOf: [{ pattern: "^a" }, { pattern: "^(b+)+$" }] }],
  ["pattern in if", { if: { properties: { a: { pattern: "^x" }, b: { pattern: "^(y+)+$" } } }, then: { required: ["a"] } }],
  ["pattern in oneOf", { oneOf: [{ pattern: "^a*$" }, { pattern: "^(c+)+$" }] }],
  ["patternProperties not", { not: { patternProperties: { "^a": { pattern: "^(z+)+$" }, "^b": { type: "string" } } } }],
  ["invalid type", { type: "nope" }], ["invalid type member", { type: ["string", "nope"] }],
  ["invalid property", { properties: { a: 3 } }], ["invalid minLength nested", { properties: { a: { minLength: -1 } } }],
  ["invalid minLength", { minLength: -1 }], ["invalid pattern", { pattern: "(" }], ["invalid pattern flag", { pattern: "(?<a>x)(?<a>y)" }],
  ["invalid ref none", { $ref: "#/properties/missing" }], ["invalid required", { required: "a" }],
  ["invalid required dup", { required: ["a", "a"] }], ["invalid enum empty", { enum: [] }], ["invalid items", { items: "x" }],
  ["invalid nested ref", { properties: { a: { $ref: 5 } } }], ["invalid format", { format: 3 }],
  ["invalid not", { not: 3 }], ["invalid root", 5], ["invalid root null", null], ["invalid root string", "x"], ["invalid root array", []],
  ["invalid nullable", { nullable: true }], ["invalid nullable false", { type: "null", nullable: false }],
  ["invalid additionalProperties", { additionalProperties: 3 }], ["invalid patternProperties key", { patternProperties: { "(": {} } }],
  ["invalid enum non array", { enum: 3 }], ["invalid multipleOf", { multipleOf: -1 }], ["invalid contains", { contains: 3 }],
  ["invalid dependentRequired", { dependentRequired: { a: "b" } }], ["invalid propertyNames", { propertyNames: 3 }],
  ["invalid $defs", { $defs: 3 }], ["invalid $id", { $id: 3 }], ["invalid $id fragment", { $id: "http://x/s#a" }],
  ["invalid $anchor type", { $anchor: 3 }], ["invalid anyOf empty", { anyOf: [] }], ["invalid anyOf", { anyOf: 3 }],
  ["invalid long id", { $id: `http://x/${"a".repeat(2100)}` }],
  ["invalid unknown nested", { allOf: [{ type: "nope" }] }], ["invalid format in nested", { properties: { a: { format: 4 } } }],
  ["invalid $ref meta nested", { properties: { a: { $schema: 3 } } }],
  ["invalid uniqueItems", { uniqueItems: "x" }],
];

export function keywordCases(): Case[] {
  return KEYWORD_SCHEMAS.map(([name, schema]) => ({ name, schema, values: POOL }));
}

/** Values that stress the bounds of a pattern: nested quantifiers, a long string, a refused key. */
export const PATTERN_VALUES: unknown[] = [
  `${"a".repeat(30)}!`, "a".repeat(2048), "a".repeat(2049), "b".repeat(2049), "", "x", "ab",
  { [`${"a".repeat(30)}!`]: 1, a: 2 }, { aaaa: 1 }, { [`${"a".repeat(2049)}`]: 1 }, { a: "a".repeat(2049), b: "y" },
  { a: "x", b: `${"y".repeat(30)}!` },
];

export function patternCases(): Case[] {
  return KEYWORD_SCHEMAS.filter(([name]) => /pattern|bound/.test(name)).map(([name, schema]) => ({
    name: `${name} (bound values)`,
    schema,
    values: PATTERN_VALUES,
  }));
}

const COMPARABLE = ["date", "time", "date-time", "iso-time", "iso-date-time"];

export function formatCases(): Case[] {
  const cases: Case[] = [];
  for (const name of Object.keys(fullFormats)) {
    const definition = (fullFormats as Record<string, unknown>)[name] as { type?: string } | boolean | RegExp | Function;
    const numeric = typeof definition === "object" && !(definition instanceof RegExp) && definition.type === "number";
    const values = numeric ? NUMBER_FORMAT_VALUES : [...STRING_FORMAT_VALUES, 5, null, true, [], {}];
    cases.push({ name: `format ${name}`, schema: { format: name }, values });
    cases.push({ name: `format ${name} typed`, schema: { type: numeric ? "number" : "string", format: name }, values });
    cases.push({ name: `format ${name} in array`, schema: { items: { format: name } }, values: [values, ...values.slice(0, 5).map((v) => [v])] });
  }
  for (const name of COMPARABLE) {
    for (const [keyword, limit] of [
      ["formatMaximum", "2020-06-01"], ["formatMinimum", "2020-06-01"], ["formatExclusiveMaximum", "2020-06-01"],
      ["formatExclusiveMinimum", "2020-06-01"], ["formatMaximum", "12:00:00Z"], ["formatMinimum", "2020-06-01T00:00:00Z"],
    ] as const) {
      cases.push({ name: `${keyword} ${name} ${limit}`, schema: { format: name, [keyword]: limit }, values: STRING_FORMAT_VALUES });
    }
  }
  cases.push(
    { name: "formatMaximum without compare", schema: { format: "email", formatMaximum: "a" } },
    { name: "formatMaximum without format", schema: { formatMaximum: "a" } },
    { name: "formatMaximum unknown format", schema: { format: "nope", formatMaximum: "a" } },
    { name: "formatMaximum password", schema: { format: "password", formatMaximum: "a" } },
    { name: "formatMaximum number", schema: { format: "date", formatMaximum: 3 } },
    { name: "formatMinimum typed", schema: { type: "string", format: "date", formatMinimum: "2020-01-01", formatExclusiveMaximum: "2022-01-01" }, values: STRING_FORMAT_VALUES },
    { name: "format __proto__", schema: { format: "__proto__" } },
    { name: "format constructor", schema: { format: "constructor" } },
    { name: "format toString", schema: { format: "toString" } },
  );
  return cases;
}

export function allCases(): Case[] {
  return [...keywordCases(), ...patternCases(), ...formatCases(), ...extraCases()];
}
