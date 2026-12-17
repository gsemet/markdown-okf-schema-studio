/**
 * The GFM spec 0.29-gfm examples as evidence for the `gfm` requirements. Each example of
 * `gfm-spec-examples/examples.json` (written for this project, citing the spec example it follows)
 * is rendered as the Studio shows it and compared by structure with the HTML the spec expects; the
 * comparison is in `gfmSpecTree.ts`. An example either matches or is listed in
 * `gfm-spec-examples/deviations.json`, the only source of the known deviations. The test fails on an
 * unlisted mismatch, on a listed example that now matches and on a listed example that renders another
 * structure than the one recorded.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { expectedStructure, renderedStructure } from "./gfmSpecTree";

const ROOT = path.resolve(__dirname, "../../../..");
const FOLDER = path.join(ROOT, "test/core/render/gfm-spec-examples");

interface Example {
  readonly section: string;
  readonly example: number;
  readonly markdown: string;
  readonly html: string;
}

interface Deviation {
  readonly example: number;
  readonly reason: string;
  readonly rendered: string;
  readonly requirement: string;
  readonly scenario?: string;
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(FOLDER, file), "utf8")) as T;
}

const EXAMPLES = readJson<{ specVersion: string; notice: string; examples: Example[] }>("examples.json");
const DEVIATIONS = readJson<{ specVersion: string; deviations: Deviation[] }>("deviations.json");

async function checkExample(number: number): Promise<void> {
  const example = EXAMPLES.examples.find((entry) => entry.example === number);
  assert.ok(example, `examples.json has no example ${number}`);
  const expected = expectedStructure(example.html);
  const rendered = await renderedStructure(example.markdown);
  const shown = `\nexpected by the spec: ${expected}\nrendered by the Studio: ${rendered}`;
  const deviation = DEVIATIONS.deviations.find((entry) => entry.example === number);
  if (!deviation) {
    assert.equal(rendered, expected, `GFM 0.29 example ${number} (${example.section}) does not match and is not in deviations.json:${shown}`);
    return;
  }
  assert.notEqual(rendered, expected, `GFM 0.29 example ${number} (${example.section}) now matches the spec: remove it from deviations.json:${shown}`);
  assert.equal(
    rendered,
    deviation.rendered,
    `GFM 0.29 example ${number} (${example.section}) renders another structure than deviations.json records:${shown}\nrecorded in deviations.json: ${deviation.rendered}`,
  );
}

test("every example of examples.json has its test and every deviation names an example", () => {
  const source = fs.readFileSync(path.join(ROOT, "test/core/render/gfmSpecExamples.test.ts"), "utf8");
  const tested = [...source.matchAll(/^test\("GFM 0\.29 example (\d+) \(([^)]+)\)"/gmu)].map((match) => `${match[1]} ${match[2]}`);
  const listed = EXAMPLES.examples.map((entry) => `${entry.example} ${entry.section}`);
  assert.deepEqual([...tested].sort(), [...listed].sort());
  assert.equal(new Set(listed.map((entry) => entry.split(" ")[0])).size, listed.length, "an example number appears twice");
  const numbers = new Set(EXAMPLES.examples.map((entry) => entry.example));
  for (const deviation of DEVIATIONS.deviations) {
    assert.ok(numbers.has(deviation.example), `deviation ${deviation.example} names no example of examples.json`);
    assert.ok(deviation.reason.length > 0 && deviation.rendered.length > 0, `deviation ${deviation.example} lacks a reason or a rendered structure`);
  }
  assert.equal(new Set(DEVIATIONS.deviations.map((entry) => entry.example)).size, DEVIATIONS.deviations.length, "a deviation is listed twice");
  assert.equal(EXAMPLES.specVersion, "0.29-gfm");
  assert.equal(DEVIATIONS.specVersion, "0.29-gfm");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-020#S2
test("GFM 0.29 example 198 (tables)", async () => {
  await checkExample(198);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-020#S1
test("GFM 0.29 example 199 (tables)", async () => {
  await checkExample(199);
});

test("GFM 0.29 example 200 (tables)", async () => {
  await checkExample(200);
});

test("GFM 0.29 example 201 (tables)", async () => {
  await checkExample(201);
});

test("GFM 0.29 example 204 (tables)", async () => {
  await checkExample(204);
});

test("GFM 0.29 example 205 (tables)", async () => {
  await checkExample(205);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S2
test("GFM 0.29 example 491 (strikethrough)", async () => {
  await checkExample(491);
});

test("GFM 0.29 example 492 (strikethrough)", async () => {
  await checkExample(492);
});

test("GFM 0.29 example 493 (strikethrough)", async () => {
  await checkExample(493);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S1
test("GFM 0.29 example 622 (autolinks)", async () => {
  await checkExample(622);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S1
test("GFM 0.29 example 623 (autolinks)", async () => {
  await checkExample(623);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S2
test("GFM 0.29 example 624 (autolinks)", async () => {
  await checkExample(624);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S2
test("GFM 0.29 example 629 (autolinks)", async () => {
  await checkExample(629);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S3
test("GFM 0.29 example 630 (autolinks)", async () => {
  await checkExample(630);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-013#S4
test("GFM 0.29 example 633 (autolinks)", async () => {
  await checkExample(633);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-016#S1
test("GFM 0.29 example 279 (task lists)", async () => {
  await checkExample(279);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-016#S1
test("GFM 0.29 example 280 (task lists)", async () => {
  await checkExample(280);
});

test("GFM 0.29 example 657 (tagfilter)", async () => {
  await checkExample(657);
});
