/**
 * The job `equality` of CI runs every shard of the edit equality tests: its matrix is exactly the shards of
 * `EQUALITY_SHARDS` (CR 669), so that a shard of the list cannot be left out of CI.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { parse } from "yaml";

import { EQUALITY_SHARDS } from "../page/editEqualityCorpus";

const root = path.resolve(__dirname, "../../..");

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the matrix of the job `equality` has exactly the shards of the equality tests", () => {
  const workflow = parse(fs.readFileSync(path.join(root, ".github", "workflows", "ci.yml"), "utf8")) as {
    jobs: { equality: { strategy: { matrix: Record<string, number[]> } } };
  };
  assert.deepEqual(workflow.jobs.equality.strategy.matrix, { shard: EQUALITY_SHARDS.map((_names, index) => index + 1) });
});
