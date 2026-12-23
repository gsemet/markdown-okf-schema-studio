/**
 * The shards of the edit equality tests (CR 614) cover the documents of the corpus: each document is in
 * exactly one shard, so the `equality` jobs that run one shard each run every case once.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { corpusDocuments, EQUALITY_SHARDS, inShard, shippedDocuments } from "./editEqualityCorpus";

const documents = [...corpusDocuments(), ...shippedDocuments()];

test("each document of the equality corpus is in exactly one shard", () => {
  const listed = EQUALITY_SHARDS.flat();
  assert.deepEqual([...listed].sort(), documents.map((document) => document.name).sort());
});

test("the shards together are the whole corpus, and no shard is empty", () => {
  const shards = EQUALITY_SHARDS.map((_names, index) => inShard(documents, String(index + 1)));
  assert.ok(shards.every((shard) => shard.length > 0));
  assert.equal(shards.reduce((count, shard) => count + shard.length, 0), documents.length);
});

test("no shard set is the whole corpus, and a shard out of range is an error", () => {
  assert.equal(inShard(documents, undefined).length, documents.length);
  assert.equal(inShard(documents, "").length, documents.length);
  assert.throws(() => inShard(documents, "0"), /STUDIO_EQUALITY_SHARD/u);
  assert.throws(() => inShard(documents, String(EQUALITY_SHARDS.length + 1)), /STUDIO_EQUALITY_SHARD/u);
});
