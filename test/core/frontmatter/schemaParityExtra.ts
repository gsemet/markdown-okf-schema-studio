import * as fs from "node:fs";
import * as path from "node:path";

import type { Case } from "./schemaParityCorpus";

/**
 * The cases added after the first corpus: the schemas of the unit tests with the values they use,
 * asynchronous schemas, a `Date` object, inherited names in `required`, and a passing and a failing
 * value for each format and each format limit.
 */

/** Where the schemas and values captured from the unit tests are kept. */
const CAPTURED_FILE = path.resolve(__dirname, "../../../../test/core/frontmatter/schemaParityCaptured.json");

function revive(_key: string, value: unknown): unknown {
  if (value && typeof value === "object") {
    const tagged = value as { $num?: string; $date?: string; $undef?: true };
    if (Object.keys(tagged).length === 1) {
      if (typeof tagged.$num === "string") return Number(tagged.$num);
      if (typeof tagged.$date === "string") return new Date(tagged.$date);
      if (tagged.$undef === true) return undefined;
    }
  }
  return value;
}

/**
 * Every schema the unit tests of `test/core/frontmatter/` (and of the in-memory host) compile, as
 * the previous validator received it, with up to ten values the tests ran it on. Captured by
 * wrapping `compile` while those tests ran; kept as data so the corpus does not depend on them.
 */
export function capturedCases(): Case[] {
  const entries = JSON.parse(fs.readFileSync(CAPTURED_FILE, "utf8"), revive) as Array<{ schema: unknown; values: unknown[] }>;
  return entries.map((entry, index) => ({ name: `captured #${index}`, schema: entry.schema, values: entry.values }));
}

const DATE = new Date("2020-01-01T00:00:00.000Z");

export const DATE_VALUES: unknown[] = [DATE, new Date("invalid"), [DATE], { d: DATE }, { d: DATE, e: DATE }, [DATE, new Date(DATE)], "2020-01-01", {}];

const DATE_SCHEMAS: Array<[string, unknown]> = [
  ["Date type object", { type: "object" }], ["Date type string", { type: "string" }],
  ["Date type number", { type: ["number", "integer"] }], ["Date format date", { format: "date" }],
  ["Date type string format date", { type: "string", format: "date" }], ["Date format limit", { type: "object", format: "date", formatMaximum: "2021-01-01" }],
  ["Date const", { const: "2020-01-01" }], ["Date const object", { const: {} }], ["Date enum", { enum: ["2020-01-01", {}] }],
  ["Date properties", { properties: { d: { type: "string" } } }], ["Date required", { required: ["d"] }],
  ["Date minProperties", { minProperties: 1 }], ["Date maxProperties", { maxProperties: 0 }],
  ["Date additionalProperties", { additionalProperties: false }], ["Date items", { items: { type: "string" } }],
  ["Date uniqueItems", { uniqueItems: true }], ["Date propertyNames", { propertyNames: { maxLength: 1 } }],
  ["Date unevaluatedProperties", { unevaluatedProperties: false }], ["Date minLength", { minLength: 1 }],
  ["Date minimum", { minimum: 1 }], ["Date contains", { contains: { type: "object" } }],
];

const INHERITED_VALUES: unknown[] = [
  {}, { a: 1 }, { toString: 1 }, { constructor: 1 }, { toString: "x", constructor: null }, { hasOwnProperty: 1 },
  { __proto__x: 1 }, { valueOf: 1, isPrototypeOf: 2 }, [], ["toString"], "toString", null, 3,
];

const REQUIRED_SCHEMAS: Array<[string, unknown]> = [
  ["required toString", { required: ["toString"] }], ["required constructor", { required: ["constructor"] }],
  ["required inherited list", { required: ["toString", "constructor", "hasOwnProperty", "valueOf"] }],
  ["required __proto__", { required: ["__proto__"] }], ["required isPrototypeOf", { type: "object", required: ["isPrototypeOf", "a"] }],
  ["required toString with properties", { properties: { toString: { type: "number" } }, required: ["toString"] }],
  ["required many inherited", { required: ["toString", "toLocaleString", "valueOf", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "constructor"] }],
  ["dependentRequired inherited", { dependentRequired: { a: ["toString"], toString: ["constructor"] } }],
  ["dependencies inherited", { dependencies: { a: ["toString"], constructor: ["a"] } }],
  ["properties inherited unevaluated", { properties: { toString: {} }, unevaluatedProperties: false }],
  ["additionalProperties inherited", { properties: { constructor: true }, additionalProperties: false }],
  ["required toString in allOf", { allOf: [{ required: ["toString"] }, { required: ["a"] }] }],
  ["required toString under if", { if: { required: ["toString"] }, then: { required: ["a"] }, else: { required: ["constructor"] } }],
  ["dependentSchemas inherited", { dependentSchemas: { toString: { required: ["a"] } } }],
];

const ASYNC_SCHEMAS: Array<[string, unknown]> = [
  ["$async true", { $async: true, type: "string" }], ["$async false", { $async: false, type: "string" }],
  ["$async string", { $async: "x", type: "string" }], ["$async only", { $async: true }], ["$async string only", { $async: "x" }],
  ["$async zero", { $async: 0, type: "string" }], ["$async object", { $async: {}, type: "number" }],
  ["$async nested", { properties: { a: { $async: true, type: "string" } } }],
  ["$async nested no rule", { properties: { a: { $async: true } } }],
  ["$async nested in async", { $async: true, properties: { a: { $async: true, type: "string" } } }],
  ["$async ref sync", { $async: true, properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { type: "string" } } }],
  ["$async ref async", { $async: true, properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { $async: true, type: "string" } } }],
  ["$async ref async chained", { $async: true, properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { $async: true, $ref: "#/$defs/e" }, e: { $async: true, type: "string", minLength: 2 } } }],
  ["sync ref async", { properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { $async: true, type: "string" } } }],
  ["sync ref async top", { $ref: "#/$defs/d", $defs: { d: { $async: true, type: "string" } } }],
  ["sync ref async chained", { properties: { a: { $ref: "#/$defs/d" } }, $defs: { d: { $async: true, $ref: "#/$defs/e" }, e: { type: "string" } } }],
  ["$async not", { $async: true, not: { type: "string" } }],
  ["$async unevaluated", { $async: true, properties: { a: {} }, unevaluatedProperties: false }],
  ["$async recursive", { $id: "http://x/s", $async: true, properties: { a: { $ref: "#" } }, type: "object" }],
  ["$async invalid schema", { $async: true, type: "nope" }],
  ["$async all errors", { $async: true, type: "string", minLength: 3, pattern: "^z" }],
  ["$async object errors", { $async: true, required: ["a", "b"], properties: { a: { type: "string" } }, additionalProperties: false }],
  ["$async patternProperties", { $async: true, patternProperties: { "^(a+)+$": { type: "number" } } }],
  ["$async anyOf", { $async: true, anyOf: [{ type: "string" }, { minimum: 3 }] }],
  ["$async if", { $async: true, if: { type: "number" }, then: { minimum: 2 }, else: { type: "string" } }],
  ["$async format unknown", { $async: true, format: "nope" }],
  ["$async x-okf-link", { $async: true, type: "string", "x-okf-link": {} }],
  ["$async dynamicRef", { $id: "http://x/d", $async: true, $dynamicAnchor: "node", type: "object", properties: { a: { $dynamicRef: "#node" } } }],
  ["$async false schema ref", { $async: true, properties: { a: { $ref: "#/$defs/f" } }, $defs: { f: false } }],
];

const BASE_VALUES: unknown[] = [
  null, true, 0, 1, 3, "a", "ab", "abc", "zz", [], [1], ["a"], {}, { a: 1 }, { a: "x" }, { a: { a: 1 } }, { a: {} }, { b: 1 }, { a: "x", b: 2 },
];

export const FORMAT_ACCEPTS_ALL = "accepts every value of its type";

/** A passing and a failing value for each format of `fullFormats`; `undefined` where every value of its type passes. */
export const FORMAT_PAIRS: Record<string, { pass: unknown; fail: unknown }> = {
  date: { pass: "2020-01-01", fail: "2020-02-30" },
  time: { pass: "12:00:00Z", fail: "25:00:00" },
  "date-time": { pass: "2020-01-01T00:00:00Z", fail: "2020-13-01T00:00:00Z" },
  "iso-time": { pass: "12:00:00+01:00", fail: "25:00:00" },
  "iso-date-time": { pass: "2020-01-01T00:00:00Z", fail: "2020-01-01T25:00:00Z" },
  duration: { pass: "P1D", fail: "1D" },
  uri: { pass: "http://x.y/z", fail: "x.y" },
  "uri-reference": { pass: "../x", fail: "http://x y" },
  "uri-template": { pass: "http://x/{a}", fail: "http://x/{a" },
  url: { pass: "http://example.com/z", fail: "x.y" },
  email: { pass: "a@b.co", fail: "a@" },
  hostname: { pass: "a-b.c", fail: "-a.b" },
  ipv4: { pass: "192.168.0.1", fail: "999.1.1.1" },
  ipv6: { pass: "::1", fail: "1:::" },
  regex: { pass: "^a$", fail: "(" },
  uuid: { pass: "550e8400-e29b-41d4-a716-446655440000", fail: "550e8400" },
  "json-pointer": { pass: "/a/b", fail: "a/b" },
  "json-pointer-uri-fragment": { pass: "#/a/b", fail: "/a/b" },
  "relative-json-pointer": { pass: "1/a", fail: "/a" },
  byte: { pass: "aGVsbG8=", fail: "@@@" },
  int32: { pass: 2147483647, fail: 2147483648 },
  int64: { pass: 9007199254740991, fail: 1.5 },
  float: { pass: 1.5, fail: undefined },
  double: { pass: 1.5, fail: undefined },
  password: { pass: "anything", fail: undefined },
  binary: { pass: "anything", fail: undefined },
};

/** The formats with a limit, with a value under, at and over the limit used below. */
export const LIMIT_VALUES: Record<string, { limit: string; low: string; high: string }> = {
  date: { limit: "2020-06-01", low: "2020-01-01", high: "2021-01-01" },
  time: { limit: "12:00:00Z", low: "10:00:00Z", high: "14:00:00Z" },
  "date-time": { limit: "2020-06-01T00:00:00Z", low: "2020-01-01T00:00:00Z", high: "2021-01-01T00:00:00Z" },
  "iso-time": { limit: "12:00:00Z", low: "10:00:00Z", high: "14:00:00Z" },
  "iso-date-time": { limit: "2020-06-01T00:00:00Z", low: "2020-01-01T00:00:00Z", high: "2021-01-01T00:00:00Z" },
};

export const LIMIT_KEYWORDS = ["formatMaximum", "formatMinimum", "formatExclusiveMaximum", "formatExclusiveMinimum"] as const;

/** What each limit does to a value under (`low`), at (`limit`) and over (`high`) its limit. */
export const LIMIT_EXPECTED: Record<(typeof LIMIT_KEYWORDS)[number], { low: boolean; limit: boolean; high: boolean }> = {
  formatMaximum: { low: true, limit: true, high: false },
  formatMinimum: { low: false, limit: true, high: true },
  formatExclusiveMaximum: { low: true, limit: false, high: false },
  formatExclusiveMinimum: { low: false, limit: false, high: true },
};

export function limitCases(): Case[] {
  const cases: Case[] = [];
  for (const [format, v] of Object.entries(LIMIT_VALUES)) {
    for (const keyword of LIMIT_KEYWORDS) {
      cases.push({
        name: `limit ${keyword} ${format}`,
        schema: { format, [keyword]: v.limit },
        values: [v.low, v.limit, v.high, 5, null, "garbage", "", true, [v.low], { a: v.high }],
      });
    }
    cases.push({
      name: `limit both ${format}`,
      schema: { type: "string", format, formatMinimum: v.low, formatExclusiveMaximum: v.high },
      values: [v.low, v.limit, v.high, "garbage", 5],
    });
  }
  return cases;
}

export function formatPairCases(): Case[] {
  return Object.entries(FORMAT_PAIRS).flatMap(([format, pair]) => {
    const numeric = typeof pair.pass === "number";
    const other = numeric ? "x" : 5;
    const values = [pair.pass, pair.fail, other, null, true].filter((v, i) => i !== 1 || v !== undefined);
    return [
      { name: `format pair ${format}`, schema: { format }, values },
      { name: `format pair ${format} typed`, schema: { type: numeric ? "number" : "string", format }, values },
      { name: `format pair ${format} under properties`, schema: { properties: { a: { format } } }, values: values.map((v) => ({ a: v })) },
    ];
  });
}

export function extraCases(): Case[] {
  const cases: Case[] = [];
  for (const [name, schema] of DATE_SCHEMAS) cases.push({ name, schema, values: DATE_VALUES });
  for (const [name, schema] of REQUIRED_SCHEMAS) cases.push({ name, schema, values: INHERITED_VALUES });
  for (const [name, schema] of ASYNC_SCHEMAS) cases.push({ name, schema, values: BASE_VALUES });
  return [...cases, ...limitCases(), ...formatPairCases(), ...capturedCases()];
}
