/**
 * A page that reloads with a comment box or a reply editor open (requirement REVIEW-085): where the
 * host says the box goes now, and how its last Save or Reply ended.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  COMMENT_PASSAGE_CHANGED_ALERT as CHANGED,
  COMMENT_PASSAGE_UNSURE_ALERT as UNSURE,
  COMMENT_THREAD_REMOVED_ALERT as REMOVED,
  isValidBoxLocateResult,
} from "../../src/core/protocol/commentMessages";
import { answers, type Box, change, createMessage, openBox, render, words } from "./boxHarness";
import { DOCUMENT_ID } from "./commentHarness";

const SOURCE = "# Title\n\nTop words.\n\nAlpha beta gamma.\n";
const MOVED = SOURCE.replace("Top words.", "New.\n\nTop words.");
const beta = words("beta", "Alpha beta gamma.");

const located = (box: Box) => answers(box.s, "previewCommentBoxLocateResult").at(-1)!;

const locate = (box: Box, extra: Record<string, unknown> = box.passage as unknown as Record<string, unknown>) =>
  box.s.send("previewCommentBoxLocate", { boxId: "box-1", documentId: DOCUMENT_ID, ...extra }, box.preview);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a box kept through a reload is placed on its passage, or comes back as a conflict", async () => {
  const same = await openBox(SOURCE, beta);
  await locate(same);
  assert.deepEqual(located(same).place, { line: 5, endLine: 5, selection: same.passage.selection });
  assert.ok(isValidBoxLocateResult(located(same)), "the page accepts the answer");

  const moved = await openBox(SOURCE, beta);
  await change(moved, MOVED);
  render(moved);
  await locate(moved);
  const { place, conflict, documentId, revision } = located(moved);
  assert.deepEqual([place.line, place.endLine, conflict, documentId, revision], [7, 7, undefined, DOCUMENT_ID, moved.document.revision]);
  assert.equal(moved.document.getText(), MOVED, "locating writes nothing");

  const changed = await openBox(SOURCE, beta);
  await change(changed, SOURCE.replace("beta", "zeta"));
  render(changed);
  await locate(changed);
  assert.deepEqual([located(changed).conflict, located(changed).reason, located(changed).place], [true, CHANGED, undefined]);

  // A box the host does not hold, on a passage today's rule does not find: it is in doubt.
  const unknown = await openBox(SOURCE, beta);
  await change(unknown, SOURCE.replace("beta", "zeta"));
  render(unknown);
  await unknown.s.send("previewCommentBoxClose", { boxId: "box-1" }, unknown.preview);
  await locate(unknown);
  assert.deepEqual([located(unknown).conflict, located(unknown).reason], [true, UNSURE]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("how the last Save ended is told to the reloaded page", async () => {
  const saved = await openBox(SOURCE, beta);
  await saved.s.send("previewCommentCreate", createMessage(saved), saved.preview);
  render(saved);
  await locate(saved);
  assert.equal(located(saved).outcome.ok, true);
  assert.equal(located(saved).place, undefined, "a saved comment has no box");

  const refused = await openBox(SOURCE, beta);
  refused.preview.edits.active = true;
  await refused.s.send("previewCommentCreate", createMessage(refused), refused.preview);
  await locate(refused);
  assert.deepEqual(located(refused).outcome, { ok: false, reason: "Save or cancel the open Markdown edit before changing a thread." });
  assert.equal(located(refused).place.line, 5);

  const running = await openBox(SOURCE, beta);
  const save = running.s.send("previewCommentCreate", createMessage(running), running.preview);
  await locate(running);
  assert.deepEqual([located(running).pending, located(running).outcome], [true, undefined]);
  await save;
  assert.equal(answers(running.s)[0]!.boxId, "box-1");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("a reply editor is told how its reply ended, and only that", async () => {
  const box = await openBox(SOURCE, beta);
  const ask = () => box.s.send("previewCommentBoxLocate", { boxId: "reply-1", documentId: DOCUMENT_ID }, box.preview);
  await ask();
  assert.deepEqual(Object.keys(located(box)).sort(), ["boxId", "documentId", "requestId", "revision", "type"]);

  await box.s.send("previewCommentReply", { boxId: "reply-1", threadId: "t_gone", documentId: DOCUMENT_ID, body: "x" }, box.preview);
  await ask();
  assert.deepEqual(located(box).outcome, { ok: false, reason: REMOVED, conflict: true, threadId: "t_gone" });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("an answer is addressed to the document of the request, whatever the preview shows", async () => {
  const box = await openBox(SOURCE, beta);
  box.preview.stage = { ...box.preview.stage, activeDocumentIdentity: "file:///other.md" };

  await box.s.send("previewCommentCreate", createMessage(box), box.preview);

  assert.equal(answers(box.s)[0]!.documentId, DOCUMENT_ID);
});
