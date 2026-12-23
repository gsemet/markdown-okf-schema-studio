/**
 * Review threads on a passage of a code block, on the host side (requirements REVIEW-054,
 * REVIEW-237, REVIEW-238 and REVIEW-240): what a create writes and refuses, and what the page is
 * told about a thread with a code target.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { COMMENT_PASSAGE_UNSURE_ALERT as UNSURE } from "../../src/core/protocol/commentMessages";
import { isPageToHostMessage } from "../../src/core/protocol/pageToHost";
import type { HostDocument } from "../../src/host-api/documentStore";
import { lastThreads, postNow, results, setup, type Setup } from "./commentHarness";

const SOURCE = "# Title\n\n```py\nfirst = 1\nanswer = 42\n```\n";
const CODE = "first = 1\nanswer = 42";
const AIM = codeTargetAt(CODE, 1, 10, 16);

/** A create message on `answer` of the code block, as the page sends it for the current render. */
const createOnCode = (document: HostDocument, extra: Record<string, unknown> = {}) => ({
  selection: { kind: "block", line: 3, endLine: 6 }, target: AIM, body: "why 42?", revision: document.revision, ...extra,
});

const threadsIn = async (document: HostDocument) => (await readThreadSource(document.getText())).threads;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S1
test("a comment on a code passage writes markers around the block and a target, in one undo step", async () => {
  const s = setup();
  const document = s.openDocument(SOURCE);
  const preview = s.preview();

  await s.send("previewCommentCreate", createOnCode(document), preview);

  assert.deepEqual(results(s), [[true, undefined]]);
  const [thread] = await threadsIn(document);
  assert.deepEqual([thread!.target, thread!.found], [AIM, { from: 10, to: 16, exact: true }]);
  assert.deepEqual(thread!.comments.map((comment) => comment.body), ["why 42?"]);
  const written = document.getText();
  assert.ok(written.includes(`${markerText(thread!.id, "start")}\n`), written);
  assert.ok(written.includes("```py\nfirst = 1\nanswer = 42\n```"), "the code is unchanged");
  assert.ok(written.includes('<target kind="code" block="1" start="2:1" end="2:6">\nanswer\n</target>\n<comment '), written);
  assert.equal(s.store.applied.length, 1, "one undo removes the whole comment");
  assert.deepEqual(s.store.applied[0]!.options, { ownUndoStep: true });

  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => [posted.target, posted.targetNotFound]), [
    [{ kind: "code", block: 1, from: 10, to: 16 }, undefined],
  ]);

  // Reply, resolve and reopen keep the target element; delete removes it with the thread.
  const element = '<target kind="code" block="1" start="2:1" end="2:6">\nanswer\n</target>\n';
  await s.send("previewCommentReply", { threadId: thread!.id, body: "because" }, preview);
  await s.send("previewCommentResolve", { threadId: thread!.id, resolved: true }, preview);
  await s.send("previewCommentResolve", { threadId: thread!.id, resolved: false }, preview);
  assert.ok(document.getText().includes(element), document.getText());
  await s.send("previewCommentDelete", { threadId: thread!.id }, preview);
  assert.equal(document.getText().replace(/\n+$/u, "\n"), SOURCE);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S3
test("a comment on a code passage that is not at its positions, or cannot be written, changes nothing", async () => {
  const cases: Array<{ reason: string; extra?: Record<string, unknown>; message?: Record<string, unknown>; arrange?: (s: Setup) => void }> = [
    { reason: UNSURE, message: { target: { ...AIM, text: "reply!" } } },
    // The text is there, but not at the sent positions.
    { reason: UNSURE, message: { target: { ...AIM, start: { line: 1, column: 1 }, end: { line: 1, column: 6 } } } },
    { reason: UNSURE, message: { target: { ...AIM, end: { line: 2, column: 7 } } } },
    // The markers would go around a block that holds no code.
    { reason: UNSURE, message: { selection: { kind: "block", line: 1, endLine: 1 } } },
    { reason: UNSURE, message: { revision: 0 } },
    { reason: "Save or cancel the open Markdown edit before changing a thread.", extra: { edits: { active: true } } },
    { reason: "Review comments are turned off (preview.showComments).", extra: { configuration: { showComments: false } } },
    { reason: "This file is read-only in VS Code.", arrange: (s) => { s.store.applyEdits = async () => true; } },
  ];
  for (const value of cases) {
    const s = setup();
    const document = s.openDocument(SOURCE);
    value.arrange?.(s);
    const preview = s.preview(value.extra);
    await s.send("previewCommentCreate", createOnCode(document, value.message), preview);
    assert.deepEqual(results(s), [[false, value.reason]], JSON.stringify(value.message));
    assert.equal(document.getText(), SOURCE, value.reason);
    s.controller.clear(preview);
  }
});

const fence = (code: string): string => `\`\`\`py\n${code}\n\`\`\``;
const note = (...codes: string[]): string => `:::{note}\n${codes.map(fence).join("\n\n")}\n:::`;
/** The 1-based lines of the last fence of `source` that holds `code`. */
const fenceLines = (source: string, code: string) => {
  const line = source.slice(0, source.lastIndexOf(fence(code))).split("\n").length;
  return { kind: "block", line, endLine: line + fence(code).split("\n").length - 1 };
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S12
test("a rank counted over the code of several blocks in one element of the page is brought to its block", async () => {
  const cases: Array<[source: string, aimed: string, sent: number, written: number]> = [
    // Raw HTML holding Markdown: the markers go around the second fence only.
    [`<div>\n\n${fence("other")}\n\n${fence(CODE)}\n\n</div>\n`, CODE, 2, 1],
    // The same text in a later block between the markers is not taken for the one aimed at.
    [`<div>\n\n${fence("other")}\n\n${note(CODE, `${CODE}\n# copy`)}\n\n</div>\n`, CODE, 2, 1],
    // A collapsible section, and a `+++` section.
    [`<details>\n<summary>s</summary>\n\n${fence("other")}\n\n${fence(CODE)}\n\n</details>\n`, CODE, 2, 1],
    [`Text.\n\n+++\n\n${fence("other")}\n\n${fence(CODE)}\n`, CODE, 2, 1],
  ];
  for (const [source, aimed, sent, written] of cases) {
    const s = setup();
    const document = s.openDocument(source);
    const preview = s.preview();
    await s.send("previewCommentCreate",
      createOnCode(document, { selection: fenceLines(source, aimed), target: { ...AIM, block: sent } }), preview);

    assert.deepEqual(results(s), [[true, undefined]], source);
    const [thread] = await threadsIn(document);
    assert.deepEqual([thread!.target?.kind === "code" && thread!.target.block, thread!.found], [written, { from: 10, to: 16, exact: true }], source);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S12
test("a passage that left its code block is never written onto another block with the same text", async () => {
  const cases: Array<[source: string, selected: string, sent: number]> = [
    // The block named no longer holds it; the one before it does.
    [`${note(CODE, "other")}\n`, "other", 2],
    // The block named is gone.
    [`${note(CODE)}\n`, CODE, 2],
    // In an element of several source blocks, past what that element holds ahead of the markers.
    [`<div>\n\n${fence(CODE)}\n\n${fence("other")}\n\n</div>\n`, "other", 2],
    [`<div>\n\n${fence("other")}\n\n${note(CODE)}\n\n</div>\n`, CODE, 3],
  ];
  for (const [source, selected, sent] of cases) {
    const s = setup();
    const document = s.openDocument(source);
    const preview = s.preview();
    await s.send("previewCommentCreate",
      createOnCode(document, { selection: fenceLines(source, selected), target: { ...AIM, block: sent } }), preview);

    assert.deepEqual(results(s), [[false, UNSURE]], source);
    assert.equal(document.getText(), source);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-060#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-058#S2
test("the page is told where a moved passage is now, and when it is not found", async () => {
  const stored = (code: string): string => [
    markerText("t_1", "start"), "", "```py", code, "```", "", markerText("t_1", "end"), "",
    serializeThreadBlock("t_1", false, [{ id: "c_1", author: "Ada", createdAt: "2026-12-10T10:00:00Z", body: "?" }], "\n", AIM), "",
  ].join("\n");
  for (const [code, target, notFound] of [
    ["# a new first line\nfirst = 1\nanswer = 42", { kind: "code", block: 1, from: 29, to: 35 }, undefined],
    ["first = 1\nreply = 42", { kind: "code", block: 1 }, true],
  ] as const) {
    const s = setup();
    const document = s.openDocument(stored(code));
    const preview = s.preview();
    await postNow(s, preview);
    assert.deepEqual(lastThreads(s).map((posted) => [posted.target, posted.targetNotFound, posted.orphaned]), [
      [target, notFound, false],
    ]);
    assert.equal(document.getText(), stored(code), "reading never rewrites the stored target");
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-057#S2
test("a create message with a malformed code target is dropped", () => {
  const message = {
    type: "previewCommentCreate", documentId: "doc", revision: 1, requestId: 1,
    selection: { kind: "block", line: 3, endLine: 6 }, target: AIM, body: "Q",
  };
  assert.equal(isPageToHostMessage(message), true);
  assert.equal(isPageToHostMessage({ ...message, target: { ...AIM, text: "x".repeat(10_000) } }), true);
  for (const target of [
    null, "answer", {}, { ...AIM, kind: "text" }, { ...AIM, block: 0 }, { ...AIM, block: 1.5 },
    { ...AIM, start: { line: 0, column: 1 } }, { ...AIM, start: { line: 2 } }, { ...AIM, end: { line: 1, column: 9 } },
    { ...AIM, text: "" }, { ...AIM, text: "x".repeat(10_001) }, { ...AIM, text: 4 },
  ]) {
    assert.equal(isPageToHostMessage({ ...message, target }), false, JSON.stringify(target).slice(0, 80));
  }
});
