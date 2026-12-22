/**
 * Moving the two edges of a review thread written on text, on the host side (requirement REVIEW-083):
 * what a retarget message with a passage writes, and what it refuses.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { lastThreads, postNow, results, setup, type Setup } from "./commentHarness";

const CHANGED = "The document changed meanwhile. Try again.";
const LINE = "Alpha beta gamma delta epsilon.";
const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-10T10:00:00Z", body: "why?" }];
const BLOCK = serializeThreadBlock("t_1", false, MESSAGES, "\n");
const SOURCE = `Alpha ${markerText("t_1", "start")}beta gamma${markerText("t_1", "end")} delta epsilon.\n\n${BLOCK}\n`;

const edge = (offset: number) => ({ line: 1, endLine: 1, text: LINE, offset });
const passage = (from: string, to: string) => ({
  kind: "text", selection: { kind: "range", start: edge(LINE.indexOf(from)), end: edge(LINE.indexOf(to) + to.length) },
});

async function sent(source: string, message: Record<string, unknown>, extra: Record<string, unknown> = {},
  arrange?: (s: Setup) => void) {
  const s = setup();
  const document = s.openDocument(source);
  arrange?.(s);
  const preview = s.preview(extra);
  const revision = document.revision;
  await s.send("previewCommentRetarget", { threadId: "t_1", revision: 2, ...message }, preview);
  return { s, document, preview, revision };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1
test("a thread on text posts `text` as retarget and moving its edges writes the two markers in one undo step", async () => {
  const { s, document, preview } = await sent(SOURCE, { target: passage("gamma", "epsilon") });

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(),
    `Alpha beta ${markerText("t_1", "start")}gamma delta epsilon${markerText("t_1", "end")}.\n\n${BLOCK}\n`);
  assert.equal(s.store.applied.length, 1);
  assert.deepEqual(s.store.applied[0]!.options, { ownUndoStep: true });
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => posted.retarget), ["text"]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2
test("a move to the passage the thread holds answers ok and writes nothing", async () => {
  const { s, document, preview } = await sent(SOURCE, { target: passage("beta", "gamma") });

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), SOURCE);
  assert.equal(s.store.applied.length, 0);
  s.controller.clear(preview);
});

const FIX = "Fix the thread block in the Markdown source first.";
const OPEN_EDIT = "Save or cancel the open Markdown edit before changing a thread.";
const CANNOT = "The comment cannot be placed here.";
const SPLIT_BLOCK = serializeThreadBlock("t_1", false, MESSAGES, "\n");
const line = (text: string, at: number, number = 1) => ({ line: number, endLine: number, text, offset: at });
const range = (start: ReturnType<typeof line>, end: ReturnType<typeof line>) => ({ kind: "text", selection: { kind: "range", start, end } });

/** A paragraph after a table inside a quote: the catalogue writes its start marker alone on the line above it. */
const QUOTE_TEXT = "Alpha beta gamma delta.";
const QUOTED = `> | a | b |\n> | - | - |\n> | 1 | 2 |\n>\n> Alpha ${markerText("t_1", "start")}beta gamma${markerText("t_1", "end")} delta.\n\n${BLOCK}\n`;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2
test("each row of the refusal table refuses a move with its standing text and leaves the document as it was", async () => {
  const twin = `${LINE}\n\nAlpha ${markerText("t_1", "start")}beta gamma${markerText("t_1", "end")} delta epsilon.\n\n${BLOCK}\n`;
  const twoBlocks = `One ${markerText("t_1", "start")}two.\n\nThree${markerText("t_1", "end")} four.\n\n${BLOCK}\n`;
  const aim = passage("gamma", "epsilon");
  const cases: Array<{ name: string; source?: string; message?: Record<string, unknown>; reason: string; extra?: Record<string, unknown>; arrange?: (s: Setup) => void }> = [
    // "The document changed meanwhile": the thread is gone, orphaned, not a text thread of one block, or the passage is not sure.
    { name: "thread gone", message: { threadId: "t_none" }, reason: CHANGED },
    { name: "orphan", source: SOURCE.replace(markerText("t_1", "end"), ""), reason: CHANGED },
    { name: "not a text thread (two blocks)", source: twoBlocks, reason: CHANGED },
    { name: "not a text thread (a code target)", source: `${markerText("t_1", "start")}\n\n\`\`\`py\nx = 1\n\`\`\`\n\n${markerText("t_1", "end")}\n\n${BLOCK}\n`, reason: CHANGED },
    { name: "stale revision, passage twice", source: twin, message: { revision: 0, ...{ target: aim } }, reason: CHANGED },
    // "Fix the thread block": invalid block, duplicate id.
    { name: "invalid thread block", source: SOURCE.replace("<comment ", "<comment? "), reason: FIX },
    { name: "duplicate thread id", source: `${SOURCE}\n${BLOCK}\n`, reason: FIX },
    { name: "markdown edit open", extra: { edits: { active: true } }, reason: OPEN_EDIT },
    { name: "comments off", extra: { configuration: { showComments: false } }, reason: "Review comments are turned off (preview.showComments)." },
    { name: "read-only file", arrange: (s) => { s.store.applyEdits = async () => true; }, reason: "This file is read-only in VS Code." },
    { name: "untitled document", extra: { documentUri: "untitled:Untitled-1" }, reason: "save the document first." },
    // "The comment cannot be placed here".
    { name: "passage in another block", source: SOURCE.replace("\n\n<!--", "\n\nOther words here.\n\n<!--"),
      message: { target: range(line("Other words here.", 0, 3), line("Other words here.", 5, 3)) }, reason: CANNOT },
    { name: "passage over two blocks (forged)", source: SOURCE.replace("\n\n<!--", "\n\nOther words here.\n\n<!--"),
      message: { target: range(line(LINE, 6), line("Other words here.", 5, 3)) }, reason: CANNOT },
    { name: "no visible character", source: SOURCE.replace("beta gamma", "beta  gamma"),
      message: { target: range(line("Alpha beta  gamma delta epsilon.", 10), line("Alpha beta  gamma delta epsilon.", 11)) }, reason: CANNOT },
  ];
  for (const value of cases) {
    const text = value.source ?? SOURCE;
    const { s, document, preview } = await sent(text, { target: aim, ...value.message }, value.extra, value.arrange);
    assert.deepEqual(results(s), [[false, value.reason]], value.name);
    assert.equal(document.getText(), text, value.name);
    assert.equal(s.store.applied.length, 0, value.name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S5
test("a start dragged to the first character of a paragraph after a table in a quote is accepted: it was refused before CR-653", async () => {
  const { s, document, preview } = await sent(QUOTED, { target: range(line(QUOTE_TEXT, 0, 5), line(QUOTE_TEXT, QUOTE_TEXT.length, 5)) });

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(),
    `> | a | b |\n> | - | - |\n> | 1 | 2 |\n>\n> ${markerText("t_1", "start")}\n> Alpha beta gamma delta.${markerText("t_1", "end")}\n\n${BLOCK}\n`);
  assert.equal(s.store.applied.length, 1);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2
test("an edge dropped inside the inline code it already stood beside is answered ok and nothing is written", async () => {
  const text = "Intro: two three four five";
  const source = `Intro: ${markerText("t_1", "start")}\`two three\` four${markerText("t_1", "end")} five\n\n${BLOCK}\n`;
  const edgeAt = (offset: number) => ({ line: 1, endLine: 1, text, offset });
  const { s, document, preview, revision } = await sent(source, {
    target: { kind: "text", selection: { kind: "range", start: edgeAt(text.indexOf("three")), end: edgeAt(text.indexOf("four") + 4) } },
  });
  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), source);
  assert.equal(document.revision, revision, "the revision did not move");
  assert.equal(s.store.applied.length, 0, "no call to the document store, no undo step");
  s.controller.clear(preview);
});
