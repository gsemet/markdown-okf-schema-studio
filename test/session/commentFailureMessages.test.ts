/**
 * What a failed comment action says (requirement REVIEW-048): "Could not <action>: <reason>", a
 * short reason for a file error, which names the comments file only when the error comes from it,
 * and the raw error in the log only.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { commentFailureReason } from "../../src/core/comments/commentFailures";
import { answers, picture, shown, words } from "./boxHarness";
import { DOCUMENT_ID, results, type Setup, SIDECAR, sidecarOf, thread } from "./commentHarness";

const failure = (code: string): Error => Object.assign(new Error(`${code}: failed, open '${SIDECAR}'`), { code });

const DENIED = failure("EACCES");
const BUSY = failure("EBUSY");
const UNKNOWN = new Error(`boom at '${SIDECAR}'`);

const inDocument = `<!-- COMMENT:t_1:start -->One<!-- COMMENT:t_1:end --> two.\n\nAlpha beta gamma.\n\n<!-- COMMENT:t_1:thread
<comment id="c_1" name="Bo" date="2026-12-01T10:00:00.000Z">\nolder\n</comment>\n-->\n`;
const beta = words("beta", "Alpha beta gamma.");

interface Failing {
  name: string;
  source?: string;
  /** Threads of the comments file, which holds `t_file` then. */
  inFile?: boolean;
  type: string;
  message: (source: string, revision: number) => Record<string, unknown>;
  arrange: (s: Setup, error: Error) => void;
  start: string;
}

const failDocument = (s: Setup, error: Error): void => { s.store.applyEdits = async () => { throw error; }; };
const failComments = (s: Setup, error: Error): void => {
  s.hooks.readFile = (path) => path === SIDECAR ? Promise.reject(error) : undefined;
};

/** Each action on a thread of the document or on the passage: the error comes from the document. */
const ON_DOCUMENT: Failing[] = [
  { name: "create", type: "previewCommentCreate", arrange: failDocument, start: "Could not save the comment: ",
    message: (source, revision) => ({ ...beta(source), body: "x", revision }) },
  { name: "reply", type: "previewCommentReply", arrange: failDocument, start: "Could not send the reply: ",
    message: () => ({ threadId: "t_1", body: "x" }) },
  { name: "resolve", type: "previewCommentResolve", arrange: failDocument, start: "Could not resolve the thread: ",
    message: () => ({ threadId: "t_1", resolved: true }) },
  { name: "reopen", type: "previewCommentResolve", arrange: failDocument, start: "Could not reopen the thread: ",
    source: inDocument.replace(":thread\n", ":thread resolved\n"), message: () => ({ threadId: "t_1", resolved: false }) },
  { name: "delete", type: "previewCommentDelete", arrange: failDocument, start: "Could not delete the thread: ",
    message: () => ({ threadId: "t_1" }) },
  { name: "move the target", type: "previewCommentRetarget", arrange: failDocument, start: "Could not move the comment: ",
    source: "<!-- COMMENT:t_1:start -->\n\n```py\nfirst = 1\n```\n\n<!-- COMMENT:t_1:end -->\n\n<!-- COMMENT:t_1:thread\n<target kind=\"code\" block=\"1\" start=\"1:1\" end=\"1:5\">\nfirst\n</target>\n<comment id=\"c_1\" name=\"Bo\" date=\"2026-12-01T10:00:00.000Z\">\nolder\n</comment>\n-->\n",
    message: (_source, revision) => ({ threadId: "t_1", revision,
      target: { kind: "code", block: 1, start: { line: 1, column: 7 }, end: { line: 1, column: 7 }, text: "=" } }) },
];

/** Each action on a thread of the comments file: the error comes from that file. */
const ON_COMMENTS_FILE: Failing[] = [
  { name: "reply", type: "previewCommentReply", start: "Could not send the reply: " },
  { name: "resolve", type: "previewCommentResolve", start: "Could not resolve the thread: " },
  { name: "reopen", type: "previewCommentResolve", start: "Could not reopen the thread: " },
  { name: "delete", type: "previewCommentDelete", start: "Could not delete the thread: " },
].map((value) => ({
  ...value,
  inFile: true,
  arrange: failComments,
  message: () => ({ threadId: "t_file", body: "x", resolved: value.name === "resolve" }),
}));

/** Fails one action with `error` and returns what was said, after checking what every failure holds. */
async function failed(value: Failing, error: Error): Promise<Setup> {
  const source = value.source ?? inDocument;
  const { s, document, preview } = shown(source);
  if (value.inFile) s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_file", 1, "two")]));
  value.arrange(s, error);

  await s.send(value.type, { documentId: DOCUMENT_ID, ...value.message(source, Number(document.revision)) }, preview);

  const [[ok, reason]] = results(s);
  assert.equal(ok, false, value.name);
  assert.equal(answers(s)[0]!.conflict, undefined, "a file error keeps Save");
  assert.deepEqual(s.warnings, [`${value.start}${reason}`]);
  assert.doesNotMatch(s.warnings[0]!, /EACCES|EBUSY|boom|[\\/]w[\\/]/u);
  assert.ok(s.logged.some(([, logged]) => logged === error), `${value.name}: the log holds the raw error`);
  assert.equal(document.getText(), source);
  return s;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S9
for (const value of ON_DOCUMENT) {
  test(`${value.name}: an error of the document never names the comments file`, async () => {
    for (const [error, reason] of [
      [DENIED, "a file could not be read"], [BUSY, "a file could not be read"], [UNKNOWN, "an unexpected error occurred"],
    ] as const) {
      const s = await failed(value, error);
      assert.equal(results(s)[0]![1], reason);
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S9
for (const value of ON_COMMENTS_FILE) {
  test(`${value.name}: an error of the comments file says what is wrong with it`, async () => {
    for (const [error, reason] of [
      [DENIED, "the comments file is read-only"], [BUSY, "the comments file is in use by another program"],
      [UNKNOWN, "an unexpected error occurred"],
    ] as const) {
      const s = await failed(value, error);
      assert.equal(results(s)[0]![1], reason);
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S9
test("a picture that cannot be read says so without naming the comments file", async () => {
  const { s, document, preview } = shown("![A](a.png)\n");
  (s.controller as any).manager.host.files.realpath = async () => { throw DENIED; };

  await s.send("previewCommentCreate",
    { ...picture("a.png", 1)(), body: "x", documentId: DOCUMENT_ID, revision: document.revision }, preview);

  assert.deepEqual(s.warnings, ["Could not save the comment: a file could not be read"]);
  assert.ok(s.logged.some(([, logged]) => logged === DENIED));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S5
test("an entry that stays in the comments file is told with a plain reason", async () => {
  const { s, document, preview } = shown("The quick fox.\n");
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_file", 1, "quick")]));
  s.hooks.failWrite = (path) => path.startsWith(SIDECAR) ? BUSY : false;

  await s.send("previewCommentReply", { threadId: "t_file", documentId: DOCUMENT_ID, body: "x" }, preview);

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.ok(document.getText().includes("<!-- COMMENT:t_file:thread"));
  assert.deepEqual(s.warnings, [
    "The comment is now in the document, but its entry stays in a.comments.json: the comments file is in use by another program",
  ]);
  assert.ok(s.logged.some(([, logged]) => logged === BUSY));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S9
test("each file error has its short reason", () => {
  const reasons = (error: unknown): string => commentFailureReason(error);
  assert.deepEqual(["EPERM", "EROFS", "NoPermissions", "Unavailable", "ENOSPC", "EIO"].map((code) => reasons(failure(code))), [
    "a file could not be read", "a file could not be read", "a file could not be read", "a file could not be read",
    "the disk is full", "an unexpected error occurred",
  ]);
  assert.equal(reasons(new Error("This file is read-only in VS Code.")), "This file is read-only in VS Code.");
});
