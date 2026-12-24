/**
 * The shards of the edit equality tests (CR 614) cover the documents of the corpus: each document is in
 * exactly one shard, so the `equality` jobs that run one shard each run every case once. A shipped
 * document that gives the tests nothing to edit fails here too, without a browser.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { assertTestsSomething, corpusDocuments, EQUALITY_SHARDS, inShard, shippedDocument, shippedDocuments } from "./editEqualityCorpus";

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

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
test("each shipped document has a paragraph to edit, and every edit of it changes its text", () => {
  for (const document of shippedDocuments()) assertTestsSomething(document);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
test("a shipped document with no editable paragraph gets no edit and fails, naming the file and the cause", () => {
  const document = shippedDocument("docs/prepared.md", "# A title\n\n- a list item, long enough to be a paragraph were it not an item\n");
  assert.deepEqual(document.edits, []);
  assert.throws(() => assertTestsSomething(document), { message: "docs/prepared.md: the edit equality tests find no paragraph to edit" });
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
test("an edit that changes nothing fails, naming the file and the edit", () => {
  // No word of four letters or more for "replace a word" to replace.
  const document = shippedDocument("docs/prepared.md", "The cat sat on the mat and the dog ran off to the big red van.");
  assert.throws(() => assertTestsSomething(document), { message: 'docs/prepared.md: the edit "replace a word (first)" leaves the text unchanged' });
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
test("a document with no case left to run fails", () => {
  const [document] = corpusDocuments();
  assert.throws(() => assertTestsSomething(document!, []), { message: `${document!.name}: the edit equality tests find no case to run` });
});
