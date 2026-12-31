import assert from "node:assert/strict";
import { test } from "node:test";

import { extractFrontmatter, parseSchemaText, resolveSchemaRefs } from "../../../src/core/frontmatter/okfFrontmatter";
import type { SchemaFiles } from "../../../src/core/frontmatter/schemaFiles";
import { validateWithCachedValidator } from "../../../src/core/frontmatter/schemaValidator";

/** A document read as JSON, so that `__proto__` is a field of it like any other. */
const withField = (name: string): unknown => JSON.parse(`{"${name}":1}`);
const BUILT_IN_NAMES = ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"];

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a field named like a built-in member of an object is judged like any other", () => {
  const closed = { anyOf: [{ properties: { a: {} } }], unevaluatedProperties: false };
  const typed = { anyOf: [{ properties: { a: {} } }], unevaluatedProperties: { type: "string" } };
  assert.equal(validateWithCachedValidator(closed, { a: 1 }), true);
  for (const name of BUILT_IN_NAMES) {
    assert.equal(validateWithCachedValidator(closed, withField(name)), false, `closed: ${name}`);
    assert.equal(validateWithCachedValidator(typed, withField(name)), false, `typed: ${name}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a value holding toString or valueOf is compared with const and enum, and __proto__ can be a duplicate", () => {
  for (const name of ["toString", "valueOf"]) {
    assert.equal(validateWithCachedValidator({ const: { a: 1 } }, withField(name)), false, `const: ${name}`);
    assert.equal(validateWithCachedValidator({ enum: [{ a: 1 }] }, withField(name)), false, `enum: ${name}`);
    assert.equal(validateWithCachedValidator({ const: withField(name) }, withField(name)), true, `equal: ${name}`);
  }
  const unique = { type: "array", items: { type: "string" }, uniqueItems: true };
  assert.equal(validateWithCachedValidator(unique, ["__proto__", "__proto__"]), false);
  assert.equal(validateWithCachedValidator(unique, ["__proto__", "constructor"]), true);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a keyword beside a $dynamicRef that passes applies under not", () => {
  const schema = {
    $id: "http://example.test/dynamic",
    properties: {
      a: { $dynamicAnchor: "node", type: "string" },
      b: { not: { $dynamicRef: "#node", const: "refused" } },
    },
  };
  assert.equal(validateWithCachedValidator(schema, { a: "x", b: "allowed" }), true);
  assert.equal(validateWithCachedValidator(schema, { a: "x", b: "refused" }), false);
});

/** JSON text, so that `__proto__` is a name of the schema or of the value like any other. */
const json = (text: string): Record<string, unknown> => JSON.parse(text) as Record<string, unknown>;

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("required, properties and dependencies see only the fields the document holds", () => {
  for (const name of BUILT_IN_NAMES) {
    const required = { type: "object", required: [name] };
    assert.equal(validateWithCachedValidator(required, {}), false, `required, absent: ${name}`);
    assert.equal(validateWithCachedValidator(required, withField(name)), true, `required, written: ${name}`);
    const typed = json(`{"properties":{"${name}":{"type":"string"}}}`);
    assert.equal(validateWithCachedValidator(typed, {}), true, `properties: ${name}`);
    for (const keyword of ["dependencies", "dependentRequired"]) {
      const trigger = json(`{"${keyword}":{"${name}":["a"]}}`);
      assert.equal(validateWithCachedValidator(trigger, {}), true, `${keyword}, no trigger: ${name}`);
      const needed = { [keyword]: { a: [name] } };
      assert.equal(validateWithCachedValidator(needed, { a: 1 }), false, `${keyword}, absent: ${name}`);
    }
    for (const keyword of ["dependencies", "dependentSchemas"]) {
      const trigger = json(`{"${keyword}":{"${name}":{"required":["a"]}}}`);
      assert.equal(validateWithCachedValidator(trigger, {}), true, `${keyword} schema, no trigger: ${name}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a field named constructor that holds an object is equal to the same value", () => {
  const value = '{"constructor":{"a":1}}';
  assert.equal(validateWithCachedValidator({ const: json(value) }, json(value)), true);
  assert.equal(validateWithCachedValidator({ enum: [json(value)] }, json(value)), true);
  assert.equal(validateWithCachedValidator({ uniqueItems: true }, [json(value), json(value)]), false);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a reference, an anchor or a format named like a built-in member is looked up like any other", () => {
  for (const $ref of ["#/$defs/constructor", "#/properties/toString", "constructor", "toString"]) {
    const missing = { $defs: {}, properties: { a: { $ref } } };
    assert.throws(() => validateWithCachedValidator(missing, { a: 1 }), /can't resolve reference/, $ref);
  }
  const dynamic = {
    $id: "http://example.test/built-in-anchor",
    properties: { a: { $dynamicAnchor: "constructor", type: "string" }, b: { $dynamicRef: "#constructor" } },
  };
  assert.equal(validateWithCachedValidator(dynamic, { a: "x", b: "y" }), true);
  assert.equal(validateWithCachedValidator(dynamic, { a: "x", b: 1 }), false);
  const anchored = {
    dependentSchemas: { constructor: { $anchor: "named", type: "object" } },
    properties: { b: { $ref: "#named" } },
  };
  assert.equal(validateWithCachedValidator(anchored, { b: {} }), true);
  assert.equal(validateWithCachedValidator(anchored, { b: 1 }), false);
  for (const format of BUILT_IN_NAMES) {
    assert.equal(validateWithCachedValidator({ type: "string", format }, "x"), true, `format: ${format}`);
  }
  const holding = (keyword: string): boolean =>
    validateWithCachedValidator({ contains: { [keyword]: 1 }, unevaluatedItems: false }, [1]);
  assert.equal(holding("constructor"), holding("x-note"));
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a written __proto__ field is checked by the rules a schema declares for that name", () => {
  const typed = json('{"properties":{"__proto__":{"type":"string"}},"additionalProperties":false}');
  assert.equal(validateWithCachedValidator(typed, json('{"__proto__":"x"}')), true);
  assert.equal(validateWithCachedValidator(typed, json('{"__proto__":1}')), false);
  const matched = json('{"patternProperties":{"__proto__":{"type":"string"}}}');
  assert.equal(validateWithCachedValidator(matched, withField("__proto__")), false);
  for (const then of ['["a"]', '{"required":["a"]}']) {
    const legacy = json(`{"dependencies":{"__proto__":${then}}}`);
    assert.equal(validateWithCachedValidator(legacy, withField("__proto__")), false, then);
    assert.equal(validateWithCachedValidator(legacy, json('{"__proto__":1,"a":1}')), true, then);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-018#S11
test("a schema file keeps a key named __proto__ through the resolution of its references", () => {
  const load = (yaml: string): Record<string, unknown> =>
    resolveSchemaRefs({} as SchemaFiles, parseSchemaText(yaml, ".yaml"), ".");
  const written = extractFrontmatter("---\n__proto__: 1\n---\n").frontmatter;
  for (const rule of [
    "properties: {__proto__: {type: string}}",
    "dependencies: {__proto__: [a]}",
    "dependentRequired: {__proto__: [a]}",
    "dependentSchemas: {__proto__: {required: [a]}}",
  ]) {
    assert.equal(validateWithCachedValidator(load(rule), written), false, rule);
    assert.equal(validateWithCachedValidator(load(rule), {}), true, rule);
  }
});
