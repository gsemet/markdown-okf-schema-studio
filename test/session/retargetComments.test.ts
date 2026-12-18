/**
 * Moving the target of a review thread on the host side (requirements REVIEW-243 and REVIEW-244):
 * what a retarget message writes into the thread block, and what it refuses.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt, type CodeTarget } from "../../src/core/comments/codeTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { lastThreads, postNow, results, setup, type Setup } from "./commentHarness";

const CHANGED = "The document changed meanwhile. Try again.";
const CODE = "first = 1\nanswer = 42";
const FIRST = codeTargetAt(CODE, 1, 0, 5);
const ANSWER = codeTargetAt(CODE, 1, 10, 16);
const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-10T10:00:00Z", body: "why?" }];

const fence = (code: string): string => `\`\`\`py\n${code}\n\`\`\``;
const block = (target?: CodeTarget): string => serializeThreadBlock("t_1", false, MESSAGES, "\n", target);
/** A document whose markers of thread t_1, on their own lines, wrap `content`. */
const wrapped = (content: string, thread = block()): string => [
  "# Title", "", markerText("t_1", "start"), "", content, "", markerText("t_1", "end"), "", thread, "",
].join("\n");

const retarget = (target: CodeTarget, extra: Record<string, unknown> = {}) => ({ threadId: "t_1", target, revision: 2, ...extra });

/** Sends one retarget message to a fresh preview of `source`. */
async function sent(source: string, message: Record<string, unknown>, extra: Record<string, unknown> = {},
  arrange?: (s: Setup) => void) {
  const s = setup();
  const document = s.openDocument(source);
  arrange?.(s);
  const preview = s.preview(extra);
  await s.send("previewCommentRetarget", message, preview);
  return { s, document, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
test("a retarget writes the new target into the thread block alone, in one undo step", async () => {
  for (const [name, before] of [["a found target", block(FIRST)], ["a whole-block thread", block()]] as const) {
    const { s, document, preview } = await sent(wrapped(fence(CODE), before), retarget(ANSWER));

    assert.deepEqual(results(s), [[true, undefined]], name);
    assert.equal(document.getText(), wrapped(fence(CODE), block(ANSWER)), name);
    assert.equal(s.store.applied.length, 1, name);
    assert.deepEqual(s.store.applied[0]!.options, { ownUndoStep: true }, name);
    await postNow(s, preview);
    assert.deepEqual(lastThreads(s).map((posted) => [posted.target, posted.targetNotFound, posted.retarget]), [
      [{ kind: "code", block: 1, from: 10, to: 16 }, undefined, "codeBlock"],
    ], name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-060#S4
test("a target that is not found is replaced, whatever render the message names", async () => {
  const lost = { ...FIRST, text: "gone!" };
  const { s, document, preview } = await sent(wrapped(fence(CODE), block(lost)), retarget(ANSWER, { revision: 0 }));

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), wrapped(fence(CODE), block(ANSWER)));
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => [posted.target, posted.targetNotFound]), [
    [{ kind: "code", block: 1, from: 10, to: 16 }, undefined],
  ]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S5
test("a thread with a target around an admonition takes the code block of its rank", async () => {
  const note = (...codes: string[]): string => `:::{note}\n${codes.map(fence).join("\n\n")}\n:::`;
  const content = note("other", CODE);
  const old = codeTargetAt("other", 1, 0, 5);
  const aim = { ...ANSWER, block: 2 };
  const { s, document, preview } = await sent(wrapped(content, block(old)), retarget(aim));

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal(document.getText(), wrapped(content, block(aim)));
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((posted) => [posted.target, posted.retarget]), [
    [{ kind: "code", block: 2, from: 10, to: 16 }, "content"],
  ]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-061#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S5
test("markers inside a block around a code block are not on the code block itself", async () => {
  const marked = [markerText("t_1", "start"), "", ...fence(CODE).split("\n"), "", markerText("t_1", "end")];
  const containers: Array<[string, string]> = [
    ["a note", [":::{note}", ...marked, ":::"].join("\n")],
    ["a card", ["::::{card}", ...marked, "::::"].join("\n")],
    ["a list item", ["- item", "", ...marked.map((line) => (line === "" ? "" : `  ${line}`))].join("\n")],
    ["a quote", marked.map((line) => (line === "" ? ">" : `> ${line}`)).join("\n")],
    ["a tight list item", ["- item", ...marked.filter(Boolean).map((line) => `  ${line}`)].join("\n")],
    ["a numbered tight list item", ["1. item", ...marked.filter(Boolean).map((line) => `   ${line}`), "2. next"].join("\n")],
    ["a tight list item starting with the marker", marked.filter(Boolean)
      .map((line, at) => `${at === 0 ? "- " : "  "}${line}`).join("\n")],
    ["raw details", ["<details>", "<summary>More</summary>", "", ...marked, "", "</details>"].join("\n")],
  ];
  for (const [name, content] of containers) {
    for (const before of [block(FIRST), block()]) {
      const source = ["# Title", "", content, "", before, ""].join("\n");
      const { s, document, preview } = await sent(source, retarget(ANSWER));

      assert.deepEqual(results(s), [[true, undefined]], name);
      assert.equal(document.getText(), source.replace(before, block(ANSWER)), name);
      await postNow(s, preview);
      assert.deepEqual(lastThreads(s).map((posted) => posted.retarget), ["innerCodeBlock"], name);
      s.controller.clear(preview);
    }
  }
  // A `+++` section is not a block that holds the code: its markers are on the code block itself.
  const section = `# Title\n\n+++\n\n${wrapped(fence(CODE), block(FIRST))}`;
  assert.equal((await readThreadSource(section)).threads[0]!.retarget, "codeBlock");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-062#S3
test("a text thread posts `text` as retarget, and a thread with no target around more than a code block posts none", async () => {
  const note = `:::{note}\n${fence(CODE)}\n:::`;
  const inline = (thread: string): string => [
    "# Title", "", `Some ${markerText("t_1", "start")}words${markerText("t_1", "end")}.`, "", fence(CODE), "", thread, "",
  ].join("\n");
  // A `<details>` that ends before the markers does not hold their code.
  const closed = `# Title\n\n<details>\n\nText\n\n</details>\n\n${wrapped(fence(CODE))}`;
  const cases: Array<[string, string, string | undefined]> = [
    ["a text thread", inline(block()), "text"],
    ["a text thread with a target", inline(block(FIRST)), undefined],
    ["no target on a note", wrapped(note), undefined],
    ["no target on prose", wrapped("Some words."), "text"],
    ["no target on raw details around the markers", wrapped(`<details>\n\n${fence(CODE)}\n\n</details>`), undefined],
    ["a target on a note", wrapped(note, block(FIRST)), "content"],
    ["no target on code after raw details", closed, "codeBlock"],
  ];
  for (const [name, source, expected] of cases) {
    const s = setup();
    s.openDocument(source);
    const preview = s.preview();
    await postNow(s, preview);
    assert.deepEqual(lastThreads(s).map((posted) => [posted.id, posted.retarget]), [["t_1", expected]], name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S4
test("a retarget that cannot be written is refused and changes nothing", async () => {
  const source = wrapped(fence(CODE), block(FIRST));
  const inline = [
    "# Title", "", `Some ${markerText("t_1", "start")}words${markerText("t_1", "end")} and \`code\`.`, "", fence(CODE), "",
    block(), "",
  ].join("\n");
  const cases: Array<{
    name: string; source?: string; message?: Record<string, unknown>; reason: string;
    extra?: Record<string, unknown>; arrange?: (s: Setup) => void;
  }> = [
    { name: "unknown thread", message: { threadId: "t_none" }, reason: CHANGED },
    { name: "changed text", message: { target: { ...ANSWER, text: "reply!" } }, reason: CHANGED },
    { name: "text elsewhere", message: { target: { ...ANSWER, start: { line: 1, column: 1 }, end: { line: 1, column: 6 } } }, reason: CHANGED },
    { name: "no such block", message: { target: { ...ANSWER, block: 2 } }, reason: CHANGED },
    { name: "block outside the markers", source: `${source}\n${fence("other")}\n`, message: { target: { ...codeTargetAt("other", 2, 0, 5) } }, reason: CHANGED },
    { name: "no target on a container", source: wrapped(`:::{note}\n${fence(CODE)}\n:::`), reason: CHANGED },
    { name: "text thread", source: inline, reason: CHANGED },
    { name: "orphaned thread", source: source.replace(markerText("t_1", "end"), ""), reason: CHANGED },
    { name: "open edit", extra: { edits: { active: true } }, reason: "Save or cancel the open Markdown edit before changing a thread." },
    { name: "read-only", arrange: (s) => { s.store.applyEdits = async () => true; }, reason: "This file is read-only in VS Code." },
    { name: "comments off", extra: { configuration: { showComments: false } }, reason: "Review comments are turned off (preview.showComments)." },
  ];
  for (const value of cases) {
    const text = value.source ?? source;
    const { s, document, preview } = await sent(text, retarget(ANSWER, value.message), value.extra, value.arrange);

    assert.deepEqual(results(s), [[false, value.reason]], value.name);
    assert.equal(document.getText(), text, value.name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S7
test("a thread block that is not valid is never rewritten", async () => {
  const source = wrapped(fence(CODE), block(FIRST).replace("<comment ", "<comment? "));
  assert.equal((await readThreadSource(source)).threads[0]!.reason, "the thread block is not valid");
  const { s, document, preview } = await sent(source, retarget(ANSWER));

  assert.equal(results(s)[0]![0], false);
  assert.equal(document.getText(), source);
  s.controller.clear(preview);
});
