import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { parse } from "yaml";

import { fullFormats } from "ajv-formats/dist/formats";

import { allCases, NUMBER_FORMAT_VALUES, POOL, STRING_FORMAT_VALUES } from "./schemaParityCorpus";
import {
  capturedCases,
  FORMAT_ACCEPTS_ALL,
  FORMAT_PAIRS,
  LIMIT_EXPECTED,
  LIMIT_KEYWORDS,
  LIMIT_VALUES,
} from "./schemaParityExtra";
import { fuzzCases } from "./schemaParityFuzz";
import { difference, runInterpreter, runPrevious } from "./schemaParityHarness";

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-084#S2
// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-093#S1
// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-093#S2
test("the interpreter agrees with the previous validator on every case of the corpus", async () => {
  const found: string[] = [];
  for (const entry of allCases()) {
    const diff = await difference(entry.schema, entry.values ?? POOL);
    if (diff) found.push(`[${entry.name}] ${diff}`);
  }
  assert.deepEqual(found, []);
});

function schemaFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "out", ".git"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) schemaFiles(full, out);
    else if (/\.schema\.(ya?ml|json)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function valuesFor(schema: unknown, out: unknown[] = [], depth = 0): unknown[] {
  if (depth > 6 || !schema || typeof schema !== "object") return out;
  const s = schema as Record<string, unknown>;
  const names = Object.keys((s.properties as object) ?? {});
  const object: Record<string, unknown> = {};
  for (const name of names) {
    const sub = (s.properties as Record<string, Record<string, unknown>>)[name] ?? {};
    object[name] = sub.const ?? (Array.isArray(sub.enum) ? sub.enum[0] : sub.type === "array" ? [] : sub.type === "object" ? {} : sub.type === "number" || sub.type === "integer" ? 1 : "x");
  }
  out.push(object, {}, { ...object, extra: 1 });
  for (const name of names) {
    out.push({ ...object, [name]: null }, { ...object, [name]: 3 }, { ...object, [name]: "2020-01-01" }, { ...object, [name]: [] });
    const sub = (s.properties as Record<string, Record<string, unknown>>)[name];
    if (sub && Array.isArray(sub.enum)) for (const v of sub.enum) out.push({ ...object, [name]: v });
  }
  for (const key of ["allOf", "anyOf", "oneOf"]) for (const sub of (s[key] as unknown[]) ?? []) valuesFor(sub, out, depth + 1);
  return out;
}

test("the interpreter agrees with the previous validator on the schemas of the repository", async () => {
  const root = path.resolve(__dirname, "../../../..");
  const files = schemaFiles(root);
  assert.ok(files.length >= 10, "the repository schema files are found");
  const found: string[] = [];
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const schema = /\.json$/.test(file) ? JSON.parse(text) : parse(text);
    const diff = await difference(schema, [...valuesFor(schema), ...POOL]);
    if (diff) found.push(`[${path.basename(file)}] ${diff}`);
  }
  assert.deepEqual(found, []);
});

test("the interpreter agrees with the previous validator on seeded random schemas", async () => {
  const found: string[] = [];
  // A campaign: PARITY_FUZZ_COUNT=20000 PARITY_FUZZ_SEED=7 node --test out/test/.../schemaValidatorParity.test.js
  const count = Number(process.env.PARITY_FUZZ_COUNT ?? 1000);
  const seed = Number(process.env.PARITY_FUZZ_SEED ?? 20260101);
  for (const entry of fuzzCases(count, seed)) {
    const diff = await difference(entry.schema, entry.values ?? []);
    if (diff) found.push(`[${entry.name}] ${diff}`);
    if (found.length >= 5) break;
  }
  assert.deepEqual(found, []);
});

function validities(schema: unknown, values: unknown[]): { previous: unknown[]; interpreter: unknown[] } {
  return {
    previous: runPrevious(schema, values).runs.map((run) => run.valid),
    interpreter: runInterpreter(schema, values).runs.map((run) => run.valid),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-084#S2
test("every format of the table has a passing and a failing value of its own type, or is named as accepting all", () => {
  const names = Object.keys(fullFormats).sort();
  assert.deepEqual(Object.keys(FORMAT_PAIRS).sort(), names, "a format was added or removed: update FORMAT_PAIRS");
  const acceptsAll: string[] = [];
  for (const name of names) {
    const pair = FORMAT_PAIRS[name] as { pass: unknown; fail: unknown };
    const numeric = typeof pair.pass === "number";
    const other = numeric ? "x" : 5;
    const values = [pair.pass, pair.fail, other];
    const { previous, interpreter } = validities({ format: name }, values);
    assert.deepEqual(previous, interpreter, `format ${name}`);
    assert.equal(previous[0], true, `format ${name} passes ${JSON.stringify(pair.pass)}`);
    assert.equal(previous[2], true, `format ${name} passes a value of another type`);
    if (pair.fail === undefined) {
      acceptsAll.push(name);
      const every = numeric ? NUMBER_FORMAT_VALUES.filter((v) => typeof v === "number") : STRING_FORMAT_VALUES.filter((v) => typeof v === "string");
      const all = validities({ format: name }, every);
      assert.deepEqual(all.previous, every.map(() => true), `format ${name} accepts every value of its type`);
      assert.deepEqual(all.interpreter, all.previous, `format ${name} accepts every value of its type`);
    } else {
      assert.equal(typeof pair.fail, numeric ? "number" : "string", `format ${name}: the failing value has the format's type`);
      assert.equal(previous[1], false, `format ${name} refuses ${JSON.stringify(pair.fail)}`);
      assert.equal(interpreter[1], false);
    }
  }
  assert.deepEqual(acceptsAll, ["binary", "double", "float", "password"], `${FORMAT_ACCEPTS_ALL}: named here`);
});

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-084#S2
test("every format limit has a passing and a failing value, under, at and over its limit", () => {
  assert.deepEqual(Object.keys(LIMIT_VALUES).sort(), ["date", "date-time", "iso-date-time", "iso-time", "time"]);
  for (const [format, v] of Object.entries(LIMIT_VALUES)) {
    for (const keyword of LIMIT_KEYWORDS) {
      const expected = LIMIT_EXPECTED[keyword];
      const { previous, interpreter } = validities({ format, [keyword]: v.limit }, [v.low, v.limit, v.high]);
      assert.deepEqual(previous, [expected.low, expected.limit, expected.high], `${keyword} ${format} (previous)`);
      assert.deepEqual(interpreter, previous, `${keyword} ${format} (interpreter)`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-084#S2
test("an asynchronous schema answers with a promise that is not true, as the previous validator", async () => {
  for (const schema of [{ $async: true, type: "string" }, { $async: "x", type: "string" }, { $async: true }]) {
    const previous = runPrevious(schema, ["a", 1]);
    const actual = runInterpreter(schema, ["a", 1]);
    assert.deepEqual(actual.runs.map((r) => r.valid), ["[promise]", "[promise]"]);
    await Promise.all([...previous.pending, ...actual.pending]);
    assert.deepEqual(actual.runs.map((r) => r.settled), previous.runs.map((r) => r.settled));
  }
  const failing = runInterpreter({ $async: true, type: "string" }, [1]);
  await Promise.all(failing.pending);
  assert.equal((failing.runs[0]?.settled as { rejected: string }).rejected, "ValidationError: validation failed");
});

test("the captured schemas of the unit tests are in the corpus", () => {
  const captured = capturedCases();
  assert.ok(captured.length > 900, `captured schemas: ${captured.length}`);
  assert.ok(captured.filter((c) => (c.values ?? []).length > 0).length > 500, "most captured schemas come with values");
});
