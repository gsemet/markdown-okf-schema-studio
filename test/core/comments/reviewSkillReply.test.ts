/**
 * The format check across languages: the comment CLI of the review skill (Python) writes a reply that
 * the thread reader of the extension (TypeScript) reads back as the last message of an open, anchored
 * thread. The first test walks use case REVIEW-008 as the agent: the commands of SKILL.md, the shipped
 * watcher and CLI, on a document the writer saves. The others run the shipped script through
 * `uv run --no-sync python -I` on a copy of a document.
 */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import {
  type Filled, readReviewSkill, type SkillRun, startSkillCommand, watcherStarted,
} from "../../shared/reviewSkill";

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

/** The reply of Claude is the second and last message of the one open anchored thread of `written`. */
async function assertStudioReads(written: string, eol: string): Promise<void> {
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
}

// @tests_req StRS-MDOKFSTUDIO-REVIEW-008#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-053#S1
test("walk REVIEW-008 S1: the agent of the review skill answers a comment and waits again", async (t) => {
  const skill = readReviewSkill(path.join(repositoryRoot, "skills", "review"));
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-walk-"));
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-state-"));
  const started: SkillRun[] = [];
  t.after(async () => {
    for (const run of started) run.stop();
    await Promise.allSettled(started.map((run) => run.done));
    for (const used of [folder, state]) fs.rmSync(used, { recursive: true, force: true });
  });
  const file = path.join(folder, "plan.md");
  const run = (command: string, filled: Partial<Filled> = {}, added: string[] = []): SkillRun => {
    const begun = startSkillCommand(skill, command, { file, ...filled }, folder, added);
    started.push(begun);
    return begun;
  };
  const wait = (...first: string[]): SkillRun =>
    run(skill.oneShotWait, {}, [...first, "--delay", "0.5", "--timeout", "60", "--state-dir", state]);
  fs.writeFileSync(file, "# Plan\n\nThe export ships in week 3 after review.\n");

  // The writer started the review on this file: the agent waits, from the file as it is.
  const first = wait(skill.firstStart);
  await until("the watcher to start", () => watcherStarted(state));
  assert.equal(first.running(), true, "the watcher waits");
  fs.writeFileSync(file, document("\n"));
  const reported = await first.done;
  assert.equal(reported.code, 0, reported.stderr);
  for (const line of [`changed: ${file}`, `+<!-- COMMENT:${THREAD}:thread`, "+Is week 3 realistic?"]) {
    assert.ok(reported.stdout.includes(line), `the watcher did not print ${line}: ${reported.stdout}`);
  }

  // The agent holds the change: it lists the threads and replies in the thread.
  const listed = await run(skill.list).done;
  assert.equal(listed.code, 0, listed.stderr);
  for (const part of [`${THREAD} open`, "passage: in week 3", "Is week 3 realistic?"]) {
    assert.ok(listed.stdout.includes(part), `the list lacks ${part}: ${listed.stdout}`);
  }
  const replied = await run(skill.reply, { thread: THREAD, body: BODY }).done;
  assert.equal(replied.code, 0, replied.stderr);
  await assertStudioReads(fs.readFileSync(file, "utf8"), "\n");
  assert.deepEqual(fs.readdirSync(folder), ["plan.md"], "nothing but the watched file was written");

  // The agent waits again: first its own reply comes back, which the skill says to ignore.
  const own = await wait().done;
  assert.equal(own.code, 0, own.stderr);
  assert.ok(own.stdout.includes("name=\"Claude\""), own.stdout);
  const next = wait();
  await sleep(1500);
  assert.equal(next.running(), true, `the watcher waits for the writer: ${next.stdout()}`);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(`${THREAD}:thread`, `${THREAD}:thread resolved`));
  const resolved = await next.done;
  assert.equal(resolved.code, 0, resolved.stderr);
  assert.ok(resolved.stdout.includes(`+<!-- COMMENT:${THREAD}:thread resolved`), resolved.stdout);
});

/** Waits until `done` answers true. */
async function until(what: string, done: () => boolean): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (!done()) {
    assert.ok(Date.now() < deadline, `waiting for ${what}`);
    await sleep(50);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-053#S1
test("a reply of the review skill keeps a CRLF document in CRLF and is read the same", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "review-skill-reply-"));
  try {
    const file = path.join(folder, "doc.md");
    fs.writeFileSync(file, document("\r\n"));
    const run = spawnSync(
      "uv",
      ["run", "--no-sync", "python", "-I", SCRIPT, "reply", file, THREAD, "--name", "Claude", "--body", BODY],
      { cwd: repositoryRoot, encoding: "utf8" },
    );
    assert.equal(run.error, undefined, `uv did not start: ${String(run.error)}`);
    assert.equal(run.status, 0, run.stderr);
    await assertStudioReads(fs.readFileSync(file, "utf8"), "\r\n");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-080#S2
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

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-080#S3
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
