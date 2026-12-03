import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  markerText,
  sealThreadDrafts,
  serializeThreadBlock,
  type ThreadComment,
} from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import {
  editableThread,
  planDelete,
  planReply,
  planResolve,
  type DocumentThread,
  type OrphanReason,
} from "../../../src/core/comments/inFileThreads";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";

const DATE = "2026-12-03T13:00:00.000Z";
const FIX = { refused: "Fix the thread block in the Markdown source first." };

const message = (id: string, body: string, author = "Ada"): ThreadComment => ({ id, author, createdAt: DATE, body });
const START = markerText("t_1", "start");
const END = markerText("t_1", "end");
const BLOCK = serializeThreadBlock("t_1", false, [message("c_1", "first")], "\n");
const element = (attributes: string, body = "x"): string => `<comment ${attributes}>\n${body}\n</comment>`;
const attributes = (id = "c_1", name = "Ada", date = DATE): string => `id="${id}" name="${name}" date="${date}"`;
const block = (inner: string, header = "<!-- COMMENT:t_1:thread"): string => `${header}\n${inner}\n-->`;
const anchored = (threadBlock: string): string => `${START}passage${END}\n\n${threadBlock}\n`;

const threadsOf = async (source: string): Promise<DocumentThread[]> => (await readThreadSource(source)).threads;

async function only(source: string): Promise<DocumentThread> {
  const threads = await threadsOf(source);
  assert.equal(threads.length, 1, source);
  return threads[0]!;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S1
test("a thread written with awkward bodies and authors reads back unchanged", async () => {
  const comments = [
    message("c_1", "--> then </comment>\n<script>x()</script>\n&amp; and \"quoted\"  ", 'Ada "the" <author>'),
    message("c_2", "\n-->\n</comment>\n<!-- COMMENT:t_9:start -->\n"),
  ];
  const written = serializeThreadBlock("t_1", true, comments, "\n");
  const thread = await only(`${START}passage${END}\n\n${written}\n\nAfter.\n`);
  assert.deepEqual(
    { id: thread.id, resolved: thread.resolved, reason: thread.reason, comments: thread.comments },
    { id: "t_1", resolved: true, reason: undefined, comments },
  );
  assert.equal(written.indexOf("-->"), written.length - 3, "nothing closes the HTML comment early");
  assert.equal(written.split("\n</comment>").length - 1, 2, "no body ends its element early");
  assert.match(written, /^--&gt; then &lt;\/comment&gt;$/mu);
  assert.match(written, /^&amp;amp; and "quoted" {2}$/mu);
  assert.match(written, /name="Ada &quot;the&quot; &lt;author&gt;"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S2
test("every line written into a document keeps its line ending", async () => {
  for (const eol of ["\r\n", "\n"]) {
    const threadBlock = serializeThreadBlock("t_1", false, [message("c_1", "two\nlines")], eol);
    const source = [`${START}passage${END}`, "", threadBlock, "", "After.", ""].join(eol);
    const thread = await only(source);
    assert.equal(thread.comments[0]!.body, "two\nlines");
    const reply = planReply(source, thread, message("c_2", "an\nanswer")) as TextEdit[];
    const answered = applyTextEdits(source, reply);
    assert.equal(answered.split(eol).join("").search(/[\r\n]/u), -1, JSON.stringify(eol));
    assert.deepEqual((await only(answered)).comments.map((comment) => comment.body), ["two\nlines", "an\nanswer"]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S3
test("IDs of 1 to 64 letters, digits, underscores and dashes are read; other forms are ordinary comments", async () => {
  for (const id of ["a", "A-_9", "x".repeat(64)]) {
    const threadBlock = serializeThreadBlock(id, false, [message(id, "hi")], "\n");
    const thread = await only(`${markerText(id, "start")}p${markerText(id, "end")}\n\n${threadBlock}\n`);
    assert.deepEqual([thread.id, thread.comments[0]!.id, thread.reason], [id, id, undefined]);
  }
  for (const id of ["x".repeat(65), "a.b", "a b", ""]) {
    const read = await readThreadSource(`<!-- COMMENT:${id}:start -->p\n\n<!-- COMMENT:${id}:thread\n-->\n`);
    assert.deepEqual([read.seen.length, read.threads.length], [0, 0], JSON.stringify(id));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S3
test("a message of 10000 characters and a block of 200 comments are read; more is not valid", async () => {
  const full = Array.from({ length: 200 }, (_, index) => message(`c_${index}`, index === 0 ? "y".repeat(10_000) : "ok"));
  const read = await only(anchored(serializeThreadBlock("t_1", false, full, "\n")));
  assert.deepEqual([read.reason, read.comments.length, read.comments[0]!.body.length], [undefined, 200, 10_000]);

  const long = await only(anchored(serializeThreadBlock("t_1", false, [
    message("c_1", "kept"), message("c_2", "y".repeat(10_001)),
  ], "\n")));
  assert.deepEqual([long.reason, long.comments.map((comment) => comment.body)], ["the thread block is not valid", ["kept"]]);

  const many = await only(anchored(serializeThreadBlock("t_1", false, [...full, message("c_200", "extra")], "\n")));
  assert.deepEqual([many.reason, many.comments.length], ["the thread block is not valid", 200]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S3
test("only the first 1000 thread blocks of a document are threads", async () => {
  const blocks = Array.from({ length: 1001 }, (_, index) => `<!-- COMMENT:t_${index}:thread\n-->`);
  const threads = await threadsOf(`Text.\n\n${blocks.join("\n\n")}\n`);
  assert.equal(threads.length, 1000);
  assert.equal(threads[999]!.id, "t_999");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S4
test("COMMENT text in code or front matter is neither a thread nor a marker", async () => {
  const sources = [
    `Text.\n\n\`\`\`markdown\n${anchored(BLOCK)}\`\`\`\n`,
    `Text.\n\n    ${START}\n    <!-- COMMENT:t_1:thread\n    -->\n`,
    `Write \`${START}\` and \`<!-- COMMENT:t_1:thread -->\`.\n`,
    `---\nnote: "${START} <!-- COMMENT:t_1:thread -->"\n---\n\nText.\n`,
  ];
  for (const source of sources) {
    assert.deepEqual(await readThreadSource(source), { seen: [], threads: [] }, source);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S5
test("a block that cannot be read for certain is not valid and keeps the messages that can be", async () => {
  const good = element(attributes("c_2"), "kept");
  const rows: Array<[string, string]> = [
    ["another header word", block(good, "<!-- COMMENT:t_1:thread closed")],
    ["a missing attribute", block(`${element('id="c_1" name="Ada"')}\n${good}`)],
    ["a repeated attribute", block(`${element(`${attributes()} name="Bob"`)}\n${good}`)],
    ["an unknown attribute", block(`${element(`${attributes()} role="x"`)}\n${good}`)],
    ["a date with an offset", block(`${element(attributes("c_1", "Ada", "2026-12-03T13:00:00+01:00"))}\n${good}`)],
    ["a day that does not exist", block(`${element(attributes("c_1", "Ada", "2026-02-30T13:00:00Z"))}\n${good}`)],
    ["no closing line", block(`${good}\n<comment ${attributes()}>\nx`)],
    ["loose text", block(`loose\n${good}`)],
  ];
  for (const [name, threadBlock] of rows) {
    const thread = await only(anchored(threadBlock));
    assert.equal(thread.reason, "the thread block is not valid", name);
    assert.ok(thread.comments.some((comment) => comment.body === "kept"), name);
  }
  for (const source of [
    `- item\n\n  ${block(good).replace(/\n/gu, "\n  ")}\n`,
    `> ${block(good).replace(/\n/gu, "\n> ")}\n`,
    `A paragraph ${block(good)}\n`,
  ]) {
    assert.equal((await only(source)).reason, "the thread block is not valid", source);
  }
  const nameless = await only(anchored(block(element(attributes("c_1", "")))));
  assert.deepEqual([nameless.reason, nameless.comments[0]!.author], [undefined, "Anonymous"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-227#S2
test("each broken arrangement of markers and blocks has its reason", async () => {
  const rows: Array<[string, OrphanReason | undefined]> = [
    [`${START}passage${END}\n\n${BLOCK}\n`, undefined],
    [`passage${END}\n\n${BLOCK}\n`, "the start marker is missing"],
    [`${START}passage\n\n${BLOCK}\n`, "the end marker is missing"],
    [`passage\n\n${BLOCK}\n`, "both markers are missing"],
    [`${START}one ${START}passage${END}\n\n${BLOCK}\n`, "a marker appears more than once"],
    [`${START}passage${END} and ${END}\n\n${BLOCK}\n`, "a marker appears more than once"],
    [`a ${END}passage${START}\n\n${BLOCK}\n`, "the end marker comes before the start marker"],
    [anchored(block("junk")), "the thread block is not valid"],
  ];
  for (const [source, reason] of rows) assert.equal((await only(source)).reason, reason, source);

  const twice = await threadsOf(`${START}passage${END}\n\n${BLOCK}\n\n${BLOCK}\n`);
  assert.deepEqual(twice.map((thread) => thread.reason), [
    "another thread block uses this ID", "another thread block uses this ID",
  ]);
  assert.deepEqual(editableThread(twice, "t_1"), FIX);
  assert.deepEqual(editableThread(await threadsOf(anchored(block("junk"))), "t_1"), FIX);
  assert.equal(editableThread(twice, "t_2"), undefined);
  assert.deepEqual(await threadsOf(`${START}no block${END}\n`), []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S2
test("reply, resolve and reopen change only their own ranges", async () => {
  const source = `# Title\n\nThe ${START}passage${END} here.\n\n${BLOCK}\n\nAfter  \n`;
  const reply = planReply(source, await only(source), message("c_2", "<ok>")) as TextEdit[];
  const answered = source.replace(
    "first\n</comment>\n",
    `first\n</comment>\n<comment ${attributes("c_2")}>\n&lt;ok&gt;\n</comment>\n`,
  );
  assert.equal(applyTextEdits(source, reply), answered);

  const resolved = applyTextEdits(source, planResolve(source, await only(source), true));
  assert.equal(resolved, source.replace("t_1:thread\n", "t_1:thread resolved\n"));
  assert.equal((await only(resolved)).resolved, true);
  assert.equal(applyTextEdits(resolved, planResolve(resolved, await only(resolved), false)), source);

  const full = anchored(serializeThreadBlock("t_1", false, Array.from({ length: 200 }, (_, i) => message(`c_${i}`, "x")), "\n"));
  assert.deepEqual(planReply(full, await only(full), message("c_new", "x")), {
    refused: "A thread holds at most 200 comments.",
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-228#S4
test("delete removes the thread block and every marker of its ID, and nothing else", async () => {
  const cases: Array<[string, string]> = [
    // Inline markers, a block between two paragraphs.
    [`Before.\n\nThe ${START}passage${END} here.\n\n${BLOCK}\n\nAfter.\n`, "Before.\n\nThe passage here.\n\nAfter.\n"],
    // Markers on their own lines go with their lines.
    [`${START}\n\n| a |\n| - |\n\n${END}\n\n${BLOCK}\n`, "\n| a |\n| - |\n\n"],
    // A block at the end of a file that has no final line break.
    [`The ${START}passage${END}.\n\n${BLOCK}`, "The passage."],
    // An orphaned thread with a repeated marker loses every one.
    [`${START}a${START}b\n\n${BLOCK}\n\nc${END}\n`, "ab\n\nc\n"],
  ];
  for (const [source, expected] of cases) {
    assert.equal(applyTextEdits(source, planDelete(source, await only(source))), expected, source);
  }
  const crlf = `The ${START}passage${END}.\r\n\r\n${BLOCK.replace(/\n/gu, "\r\n")}\r\n\r\nAfter.\r\n`;
  assert.equal(applyTextEdits(crlf, planDelete(crlf, await only(crlf))), "The passage.\r\n\r\nAfter.\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S6
test("sealing escapes the message typed in an inserted block, once, and nothing else", () => {
  const value = `a < b & c\n\n${block(element(attributes("c_new"), "a --> b </comment> <b> &amp; &"))}\n\ntail > end`;
  const drafts = new Map([["c_new", "t_1"]]);
  const sealed = sealThreadDrafts(value, drafts);
  assert.equal(
    sealed,
    `a < b & c\n\n${block(element(attributes("c_new"), "a --&gt; b &lt;/comment&gt; &lt;b&gt; &amp; &amp;"))}\n\ntail > end`,
  );
  assert.equal(sealThreadDrafts(sealed, drafts), sealed);
  assert.equal(sealThreadDrafts(value, new Map()), value);
  assert.equal(sealThreadDrafts("no block <here>", drafts), "no block <here>");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-225#S6
test("sealing ends a typed message where the next message, thread block or marker starts", () => {
  const typed = "a </comment>\n--> <b>\n</comment>\n-->\nmore";
  const escaped = "a &lt;/comment&gt;\n--&gt; &lt;b&gt;\n&lt;/comment&gt;\n--&gt;\nmore";
  const drafts = new Map([["c_new", "t_1"]]);
  const draft = (body: string): string => element(attributes("c_new"), body);
  const later = element(attributes("c_2"), "a &lt;later&gt; message");
  const handTyped = element('id="c_3" name="Me" date=""', "written by hand");
  const existing = block(element(attributes("c_old"), "older &amp; kept"), "<!-- COMMENT:t_old:thread");
  const marked = "<!-- COMMENT:t_old:start -->\nText.\n<!-- COMMENT:t_old:end -->";
  const cases: Array<[string, (body: string) => string]> = [
    ["a later message of the same block", (body) => block(`${draft(body)}\n\n\n${later}`)],
    ["a later message written by hand", (body) => block(`${draft(body)}\n${handTyped}`)],
    ["a later thread block", (body) => `${block(draft(body))}\n\n${existing}\n\ntail > end`],
    ["a later marker and thread block", (body) => `${block(draft(body))}\n\n${marked}\n\n${existing}`],
    ["an example of the format after the block", (body) => `${block(draft(body))}\n\nText.\n\n\`\`\`\n${existing}\n\`\`\``],
    ["a blank line before the end of the block", (body) => `${block(`${draft(body)}\n`)}\n\n${existing}`],
  ];
  for (const [name, value] of cases) {
    const sealed = sealThreadDrafts(value(typed), drafts);
    assert.equal(sealed, value(escaped), name);
    assert.equal(sealThreadDrafts(sealed, drafts), sealed, name);
  }
  // Two typed messages and an older thread block in one box.
  const two = (first: string, second: string): string =>
    `${block(draft(first))}\n\n${existing}\n\n${block(element(attributes("c_two"), second), "<!-- COMMENT:t_2:thread")}`;
  assert.equal(
    sealThreadDrafts(two("<one>", "<two>"), new Map([["c_new", "t_1"], ["c_two", "t_2"]])),
    two("&lt;one&gt;", "&lt;two&gt;"),
  );
});
