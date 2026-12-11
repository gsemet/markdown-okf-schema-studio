/**
 * The format check across languages: the comment CLI of the review skill (Python) writes a reply that
 * the thread reader of the extension (TypeScript) reads back as the last message of an open, anchored
 * thread. The shipped script runs through `uv run --no-sync python -I` on a copy of a document.
 */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";

const repositoryRoot = path.resolve(__dirname, "../../../..");
const SCRIPT = path.join(repositoryRoot, "skills", "review", "scripts", "comment.py");
const THREAD = "t_1a2b3c4d";
const BODY = "Use a < b & c, not --> here.\nSecond line.";

/** A document with one open thread, with `eol` between its lines. */
function document(eol: string): string {
  const block = serializeThreadBlock(
    THREAD,
    false,
    [{ id: "c_5e6f7a8b", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "Is week 3 realistic?" }],
    eol,
  );
  const lines = [
    "# Plan",
    "",
    `The export ships ${markerText(THREAD, "start")}in week 3${markerText(THREAD, "end")} after review.`,
    "",
    block,
    "",
  ];
  return lines.join(eol);
}

async function replyAndRead(eol: string): Promise<void> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-reply-"));
  try {
    const file = path.join(folder, "doc.md");
    fs.writeFileSync(file, document(eol));
    const run = spawnSync(
      "uv",
      ["run", "--no-sync", "python", "-I", SCRIPT, "reply", file, THREAD, "--name", "Claude", "--body", BODY],
      { cwd: repositoryRoot, encoding: "utf8" },
    );
    assert.equal(run.error, undefined, `uv did not start: ${String(run.error)}`);
    assert.equal(run.status, 0, run.stderr);
    const written = fs.readFileSync(file, "utf8");
    if (eol === "\r\n") assert.equal(written.replace(/\r\n/gu, "").includes("\n"), false, "a bare LF was written");
    else assert.equal(written.includes("\r"), false, "a CR was written");
    const { threads } = await readThreadSource(written);
    assert.equal(threads.length, 1);
    const thread = threads[0]!;
    assert.equal(thread.reason, undefined);
    assert.equal(thread.resolved, false);
    assert.equal(thread.starts.length, 1);
    assert.equal(thread.ends.length, 1);
    assert.equal(thread.comments.length, 2);
    const last = thread.comments[1]!;
    assert.equal(last.author, "Claude");
    assert.equal(last.body, BODY);
    assert.match(last.id, /^c_[0-9a-f]{8}$/u);
    assert.match(last.createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// @tests_req StRS-MDOKFSTUDIO-REVIEW-019#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-233#S1
test("a reply of the review skill is the last message of an open anchored thread (LF)", async () => {
  await replyAndRead("\n");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-233#S1
test("a reply of the review skill keeps a CRLF document in CRLF and is read the same", async () => {
  await replyAndRead("\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-233#S4
test("a reply into a thread with a code target keeps it, and Studio finds the passage", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-reply-"));
  try {
    const file = path.join(folder, "doc.md");
    const block = serializeThreadBlock(
      THREAD,
      false,
      [{ id: "c_5e6f7a8b", author: "Ada", createdAt: "2026-12-10T13:00:00.000Z", body: "Round it?" }],
      "\n",
      { kind: "code", block: 1, start: { line: 2, column: 12 }, end: { line: 2, column: 25 }, text: "width * height" },
    );
    const code = ["```python", "def area(width, height):", "    return width * height", "```"];
    const before = [markerText(THREAD, "start"), "", ...code, "", markerText(THREAD, "end"), "", block, ""].join("\n");
    fs.writeFileSync(file, before);
    const run = spawnSync(
      "uv",
      ["run", "--no-sync", "python", "-I", SCRIPT, "reply", file, THREAD, "--name", "Claude", "--body", "Done."],
      { cwd: repositoryRoot, encoding: "utf8" },
    );
    assert.equal(run.status, 0, run.stderr);
    const { threads } = await readThreadSource(fs.readFileSync(file, "utf8"));
    const thread = threads[0]!;
    assert.equal(thread.reason, undefined);
    assert.deepEqual(
      thread.comments.map((comment) => comment.body),
      ["Round it?", "Done."],
    );
    assert.equal(thread.target?.kind === "code" && thread.target.text, "width * height");
    assert.ok(thread.found, "the target is found");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-233#S5
test("a reply into a thread with a picture target keeps it, and Studio finds the picture", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-reply-"));
  try {
    const file = path.join(folder, "doc.md");
    const block = serializeThreadBlock(
      THREAD,
      false,
      [{ id: "c_5e6f7a8b", author: "Ada", createdAt: "2026-12-10T13:00:00.000Z", body: "Align these." }],
      "\n",
      { kind: "image", image: 1, src: "images/a&b.png", frames: [{ x: 40, y: 20, width: 120.5, height: 100 }] },
    );
    const picture = `Open ${markerText(THREAD, "start")}![Settings](images/a&b.png)${markerText(THREAD, "end")}`;
    fs.writeFileSync(file, [picture, "", block, ""].join("\n"));
    const run = spawnSync(
      "uv",
      ["run", "--no-sync", "python", "-I", SCRIPT, "reply", file, THREAD, "--name", "Claude", "--body", "Done."],
      { cwd: repositoryRoot, encoding: "utf8" },
    );
    assert.equal(run.status, 0, run.stderr);
    const written = fs.readFileSync(file, "utf8");
    assert.ok(written.includes(block.slice(block.indexOf("<target"), block.indexOf("</target>"))), "the target is kept");
    const { threads } = await readThreadSource(written);
    const thread = threads[0]!;
    assert.equal(thread.reason, undefined);
    assert.equal(thread.comments.length, 2);
    assert.equal(thread.target?.kind, "image");
    assert.equal(thread.pictureFound, true);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
