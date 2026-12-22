/**
 * CR 652: a new comment never breaks the thread written before it. A start marker is never written
 * on the line of a thread block, every other thread is the same after a placement, a block that
 * shares its line with a comment marker (the damage of the old placement) reads back, and deleting
 * the threads gives the document back.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { CommentThread } from "../../../src/core/comments/commentModel";
import type { CommentSelection } from "../../../src/core/comments/inFileFormat";
import { planJsonMove } from "../../../src/core/comments/inFileMove";
import { planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planTextMove } from "../../../src/core/comments/inFileTextMove";
import {
  editableThread, planDelete, planReply, planResolve, type DocumentThread,
} from "../../../src/core/comments/inFileThreads";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";

const DATE = "2026-12-03T13:00:00.000Z";
const FIX = "Fix the thread block in the Markdown source first.";

const thread = (id: string, body = "first"): NewThread => ({
  id: `t_${id}`,
  resolved: false,
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: DATE, body }],
});
const element = (id: string, body: string): string => `<comment id="c_${id}" name="Ada" date="${DATE}">\n${body}\n</comment>\n`;
const blockOf = (id: string, body = "first", resolved = false): string =>
  `<!-- COMMENT:t_${id}:thread${resolved ? " resolved" : ""}\n${element(id, body)}-->`;
const START = (id: string): string => `<!-- COMMENT:t_${id}:start -->`;
const END = (id: string): string => `<!-- COMMENT:t_${id}:end -->`;

const EOLS: Array<[string, (text: string) => string]> = [["LF", (text) => text], ["CRLF", (text) => text.replace(/\n/gu, "\r\n")]];

/** The source range of the `nth` occurrence of `word`. */
function around(source: string, word: string, nth = 0): { kind: "offsets"; start: number; end: number } {
  let start = -1;
  for (let index = 0; index <= nth; index += 1) start = source.indexOf(word, start + 1);
  assert.ok(start >= 0, `${word} in ${source}`);
  return { kind: "offsets", start, end: start + word.length };
}

async function create(source: string, word: string, id: string, nth = 0): Promise<string> {
  const placed = await planNewThread(source, around(source, word, nth), thread(id));
  assert.ok("edits" in placed, `${word}: ${"refused" in placed ? placed.refused : ""}\n${source}`);
  return applyTextEdits(source, placed.edits);
}

async function threadsOf(source: string): Promise<DocumentThread[]> {
  return (await readThreadSource(source)).threads;
}

async function acting(source: string, id: string): Promise<DocumentThread> {
  const found = editableThread(await threadsOf(source), `t_${id}`);
  assert.ok(found && !("refused" in found), `t_${id} takes actions in ${JSON.stringify(source)}`);
  return found;
}

async function remove(source: string, id: string): Promise<string> {
  return applyTextEdits(source, planDelete(source, await acting(source, id)));
}

async function reply(source: string, id: string, body: string): Promise<string> {
  const edits = planReply(source, await acting(source, id), { id: `c_r${id}`, author: "Bo", createdAt: DATE, body });
  assert.ok(Array.isArray(edits));
  return applyTextEdits(source, edits);
}

async function resolve(source: string, id: string): Promise<string> {
  return applyTextEdits(source, planResolve(source, await acting(source, id), true));
}

/** What a reader finds of one thread, besides its offsets. */
function summary(source: string, found: DocumentThread) {
  const [start] = found.starts;
  const [end] = found.ends;
  return {
    id: found.id,
    block: source.slice(found.block.start, found.block.end),
    comments: found.comments,
    resolved: found.resolved,
    reason: found.reason,
    between: start && end && start.end <= end.start ? source.slice(start.end, end.start).replace(/^[\s>]*(?::::*\{\w+\}\s*)?(?:(?:[-*+]|\d+\.)\s+)?(?:\[[ xX]\]\s+)?/u, "").trim() : undefined,
  };
}

/** The summaries of the threads other than `except`, in document order. */
async function others(source: string, ...except: string[]) {
  return (await threadsOf(source)).filter((found) => !except.includes(found.id)).map((found) => summary(source, found));
}

/** Every thread of `source` is valid, with the passage `passages` (by id) between its markers. */
async function assertUnder(source: string, passages: Record<string, string>): Promise<void> {
  const found = await threadsOf(source);
  assert.deepEqual(found.map((one) => one.id).sort(), Object.keys(passages).map((id) => `t_${id}`).sort(), source);
  for (const one of found) {
    assert.equal(one.reason, undefined, `t_ ${one.id} in ${JSON.stringify(source)}`);
    assert.equal(summary(source, one).between, passages[one.id.slice(2)], one.id);
    assert.ok(!("refused" in (editableThread(found, one.id) ?? {})), one.id);
  }
}

/** No comment marker shares a line with a line of a thread block. */
async function assertNoSharedLine(source: string): Promise<void> {
  const lines = source.split(/\r\n|\r|\n/u);
  for (const one of await threadsOf(source)) {
    const text = source.slice(one.block.start, one.block.end);
    const closing = source.slice(0, one.block.end).split(/\r\n|\r|\n/u).length - 1;
    const first = closing - (text.split(/\r\n|\r|\n/u).length - 1);
    for (let line = first; line <= closing; line += 1) {
      const markers = lines[line]!.match(/<!--\s*COMMENT:/gu)?.length ?? 0;
      assert.ok(markers <= (line === first ? 1 : 0), `line ${line + 1} shares a thread block: ${JSON.stringify(lines[line])}`);
    }
    assert.ok(/-->$/u.test(lines[closing]!.trimEnd()) && !/--><!--/u.test(lines[closing]!), `closing line: ${lines[closing]}`);
  }
}

/** The Studio page without the marker elements, the source line numbers, the space between tags and the second space a task box keeps. */
async function studio(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/(<input\b[^>]*>)[ \t]{2,}/gu, "$1 ")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

const REVIEW = "# Review\n\n- [ ] Check this item\n\n> Quoted words here.\n\nLast paragraph.\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S10
test("three comments in a row, with an edit and a reply between them, leave every thread valid under its passage", async () => {
  for (const [label, eol] of EOLS) {
    let source = await create(eol(REVIEW), "Check", "1");
    await assertUnder(source, { 1: "Check" });
    source = source.replace("this item", "this updated item");
    source = await reply(source, "1", "an answer");
    source = await create(source, "Quoted", "2");
    await assertUnder(source, { 1: "Check", 2: "Quoted" });
    await assertNoSharedLine(source);
    source = await create(source, "Last", "3");
    await assertUnder(source, { 1: "Check", 2: "Quoted", 3: "Last" });
    await assertNoSharedLine(source);
    assert.equal(source.replace(/\r\n/gu, "").includes("\n"), label === "LF" ? true : false, label);
    assert.equal((await threadsOf(source))[0]!.comments.length, 2, "the reply of the first thread is kept");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
test("a passage opening a block right after a thread block never takes a marker on that block's line", async () => {
  const shapes: Array<[string, string, string]> = [
    ["a paragraph", "Second words here.", "Second"],
    ["a list item", "- Second item here.", "Second"],
    ["a checklist item", "- [ ] Second item here.", "Second"],
    ["a quote", "> Second words here.", "Second"],
    ["an untitled note", ":::{note}\nSecond words here.\n:::", "Second"],
    ["a list of two items", "- One\n- Second item", "One"],
    ["a numbered item", "1. Second item here.", "Second"],
  ];
  for (const [label, shape, word] of shapes) {
    for (const [name, eol] of EOLS) {
      const original = eol(`First words here.\n\n${shape}\n`);
      const first = await create(original, "First", "1");
      const second = await create(first, word, "2");
      await assertUnder(second, { 1: "First", 2: word });
      await assertNoSharedLine(second);
      assert.equal(await studio(second), await studio(original), `${label} ${name}: the page`);
      assert.equal(second.includes("\r\n"), name === "CRLF", `${label}: the line ending`);
      assert.equal(second.replace(/\r\n/gu, "").includes("\n"), name === "LF", `${label}: no mixed ending`);
    }
  }
});

/** A document with a resolved thread, an orphan, a malformed block and a duplicate, ending in a thread block. */
const MIXED = [
  "# Review",
  "",
  `${START("a")}Intro${END("a")} paragraph one.`,
  "",
  `Orphan ${START("o")}text.`,
  "",
  `${START("m")}Malformed${END("m")} words.`,
  "",
  `${START("d")}Dup${END("d")} words.`,
  "",
  blockOf("o", "orphan message"),
  "",
  "<!-- COMMENT:t_m:thread\nnot a comment element\n-->",
  "",
  blockOf("d", "one"),
  "",
  blockOf("d", "two"),
  "",
  blockOf("z", "moving"),
  "",
  blockOf("a", "resolved one", true),
  "",
  `Second paragraph with ${START("z")}target${END("z")} words.`,
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S10
test("a new thread leaves a resolved thread, an orphan, a malformed block and a duplicate as they were", async () => {
  for (const [name, eol] of EOLS) {
    const before = eol(MIXED);
    const created = await create(before, "Second", "n");
    assert.deepEqual(await others(created, "t_n"), await others(before), name);
    assert.equal((await threadsOf(created)).find((one) => one.id === "t_n")!.reason, undefined);
    assert.ok(created.includes(blockOf("a", "resolved one", true).replace(/\n/gu, name === "LF" ? "\n" : "\r\n")), "the resolved block is untouched");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S10
test("moving the markers of a thread to the start of a block leaves the other threads as they were", async () => {
  for (const [name, eol] of EOLS) {
    const before = eol(MIXED);
    const moved = (await threadsOf(before)).find((one) => one.id === "t_z")!;
    assert.equal(moved.retarget, "text");
    const line = before.split(/\r\n|\n/u).findIndex((text) => text.startsWith("Second paragraph")) + 1;
    const rendered = "Second paragraph with target words.";
    const edge = (offset: number) => ({ line, endLine: line, text: rendered, offset });
    const selection: Extract<CommentSelection, { kind: "range" }> = { kind: "range", start: edge(0), end: edge(rendered.length) };
    // The passage starts right after the thread block of t_a in the document with the markers cut out.
    const planned = await planTextMove(before, moved, selection, undefined, "stale");
    assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
    const after = applyTextEdits(before, planned.edits);
    assert.deepEqual(await others(after, "t_z"), await others(before, "t_z"), name);
    assert.equal((await threadsOf(after)).find((one) => one.id === "t_z")!.reason, undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S10
test("moving a thread of a comments file into the document leaves the other threads as they were", async () => {
  for (const [name, eol] of EOLS) {
    const before = eol(MIXED);
    const row = before.split(/\r\n|\n/u).findIndex((text) => text.startsWith("Second paragraph")) + 1;
    const fromFile: CommentThread = {
      id: "t_file",
      anchor: { line: row, endLine: row, quote: "Second", prefix: "", suffix: " paragraph with" },
      resolved: false,
      createdAt: DATE,
      comments: [{ id: "c_file", author: "Ada", createdAt: DATE, body: "from the file" }],
    };
    const moved = await planJsonMove(before, fromFile);
    assert.ok("edits" in moved, "refused" in moved ? moved.refused : "");
    const after = applyTextEdits(before, moved.edits);
    assert.deepEqual(await others(after, "t_file"), await others(before), name);
    const made = (await threadsOf(after)).find((one) => one.id === "t_file")!;
    assert.equal(made.reason, undefined);
    assert.equal(summary(after, made).between, "Second");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
test("resolving or replying to the first thread before the second is created keeps both valid and the first state", async () => {
  for (const [, eol] of EOLS) {
    const first = await create(eol(REVIEW), "Check", "1");
    const resolved = await resolve(first, "1");
    const both = await create(resolved, "Quoted", "2");
    await assertUnder(both, { 1: "Check", 2: "Quoted" });
    const [one] = await threadsOf(both);
    assert.equal(one!.resolved, true);
    const answered = await create(await reply(first, "1", "more"), "Quoted", "2");
    await assertUnder(answered, { 1: "Check", 2: "Quoted" });
    assert.deepEqual((await threadsOf(answered))[0]!.comments.map((one) => one.body), ["first", "more"]);
    // And actions on the first thread still work after the second exists.
    await assertUnder(await resolve(both, "1"), { 1: "Check", 2: "Quoted" });
    await assertUnder(await reply(both, "1", "late"), { 1: "Check", 2: "Quoted" });
  }
});

/** The document of a reader's two comments as the old placement wrote them (one shared line). */
const DAMAGED_ONE = [
  "# Review",
  "",
  `- [ ] ${START("1")}Check${END("1")} this updated item`,
  "",
  `${blockOf("1")}${START("2")}`,
  "",
  `> Quoted${END("2")} words here.`,
  "",
  blockOf("2", "second"),
  "",
  "Last paragraph.",
  "",
].join("\n");

/** The same with a third comment: two shared lines in a row. */
const DAMAGED_TWO = [
  "# Review",
  "",
  `- [ ] ${START("1")}Check${END("1")} this updated item`,
  "",
  `${blockOf("1")}${START("2")}`,
  "",
  `> Quoted${END("2")} words here.`,
  "",
  `${blockOf("2", "second")}${START("3")}`,
  "",
  `Last${END("3")} paragraph.`,
  "",
  blockOf("3", "third"),
  "",
].join("\n");

const ORIGINAL = "# Review\n\n- [ ] Check this updated item\n\n> Quoted words here.\n\nLast paragraph.\n";

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
test("a block that shares its line with the next start marker reads as valid, under its passage", async () => {
  for (const [, eol] of EOLS) {
    await assertUnder(eol(DAMAGED_ONE), { 1: "Check", 2: "Quoted" });
    await assertUnder(eol(DAMAGED_TWO), { 1: "Check", 2: "Quoted", 3: "Last" });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
test("a block that shares its line with a marker keeps the orphan reason it really has", async () => {
  const source = DAMAGED_ONE.replace(START("2"), "");
  const found = await threadsOf(source);
  assert.deepEqual(found.map((one) => [one.id, one.reason]), [["t_1", undefined], ["t_2", "the start marker is missing"]]);
  const noEnd = (await threadsOf(DAMAGED_ONE.replace(START("1"), "")))[0]!;
  assert.equal(noEnd.reason, "the start marker is missing");
  assert.ok(!("refused" in (editableThread([noEnd], "t_1") ?? {})));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
test("reply, resolve and delete work on every thread of a recovered document and lose no message", async () => {
  for (const [, eol] of EOLS) {
    for (const damaged of [eol(DAMAGED_ONE), eol(DAMAGED_TWO)]) {
      const ids = (await threadsOf(damaged)).map((one) => one.id.slice(2));
      const passages: Record<string, string> = { 1: "Check", 2: "Quoted", 3: "Last" };
      for (const id of ids) {
        const rest = Object.fromEntries(ids.map((other) => [other, passages[other]!]));
        const replied = await reply(damaged, id, "recovered reply");
        await assertUnder(replied, rest);
        const mine = (await threadsOf(replied)).find((one) => one.id === `t_${id}`)!;
        assert.equal(mine.comments.length, 2, "the reply is added");
        assert.deepEqual(await others(replied, `t_${id}`), await others(damaged, `t_${id}`), "the neighbours are the same");
        const resolved = await resolve(damaged, id);
        await assertUnder(resolved, rest);
        assert.equal((await threadsOf(resolved)).find((one) => one.id === `t_${id}`)!.resolved, true);
        assert.deepEqual(await others(resolved, `t_${id}`), await others(damaged, `t_${id}`));
        const gone = await remove(damaged, id);
        assert.deepEqual(Object.keys(Object.fromEntries((await threadsOf(gone)).map((one) => [one.id, 1]))).sort(), ids.filter((other) => other !== id).map((other) => `t_${other}`));
        assert.deepEqual(await others(gone, `t_${id}`), await others(damaged, `t_${id}`));
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
test("a recovered document is not changed by reading it", async () => {
  for (const text of [DAMAGED_ONE, DAMAGED_TWO]) {
    const copy = `${text}`;
    await threadsOf(text);
    await threadsOf(text);
    assert.equal(text, copy);
  }
});

/** A block that stays refused, in the document it is read from. */
const REFUSED: Array<[string, string]> = [
  ["a malformed message", `${START("1")}A${END("1")} one.\n\n<!-- COMMENT:t_1:thread\nnot a comment element\n-->${START("2")}\n\nB${END("2")} two.\n\n${blockOf("2")}\n`],
  ["a duplicate id", `${START("1")}A${END("1")} one.\n\n${blockOf("1")}\n\n${blockOf("1", "again")}${START("2")}\n\nB${END("2")} two.\n\n${blockOf("2")}\n`],
  ["visible text after the block", `${START("1")}A${END("1")} one.\n\n${blockOf("1")} hello${START("2")}\n\nB${END("2")} two.\n\n${blockOf("2")}\n`],
  ["a block in an HTML element", `${START("1")}A${END("1")} one.\n\n<div>\n${blockOf("1")}${START("2")}\n</div>\n\nB${END("2")} two.\n\n${blockOf("2")}\n`],
  ["a block in a quote", `${START("1")}A${END("1")} one.\n\n> ${blockOf("1").replace(/\n/gu, "\n> ")}\n\nB two.\n`],
  ["a block in a list", `${START("1")}A${END("1")} one.\n\n- ${blockOf("1").replace(/\n/gu, "\n  ")}\n\nB two.\n`],
  ["a block in a paragraph", `${START("1")}A${END("1")} one.\n\ntext ${blockOf("1")}\n\nB two.\n`],
  ["a block that opens inside another comment", `${START("1")}A${END("1")} one.\n\n<!-- note ${blockOf("1")}${START("2")}\n\nB${END("2")} two.\n`],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S5
test("the shapes the format never writes stay refused and an action on them writes nothing", async () => {
  for (const [label, source] of REFUSED) {
    const found = await threadsOf(source);
    const one = found.find((candidate) => candidate.id === "t_1");
    assert.ok(one, label);
    const asked = editableThread(found, "t_1");
    const broken = one.reason === "the thread block is not valid" || one.reason === "another thread block uses this ID";
    assert.ok(broken, `${label}: ${one.reason}`);
    assert.deepEqual(asked, { refused: FIX }, label);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S7
test("deleting two comments in either order gives back the original document, in a new document and a damaged one", async () => {
  for (const [name, eol] of EOLS) {
    const original = eol(ORIGINAL);
    const created = await create(await create(original, "Check", "1"), "Quoted", "2");
    for (const order of [["1", "2"], ["2", "1"]] as const) {
      let source = created;
      for (const id of order) source = await remove(source, id);
      assert.equal(source, original, `new ${name} ${order.join(",")}`);
    }
    for (const order of [["1", "2"], ["2", "1"]] as const) {
      let source = eol(DAMAGED_ONE);
      for (const id of order) source = await remove(source, id);
      assert.equal(source, original, `damaged ${name} ${order.join(",")}`);
    }
    const three = await create(created, "Last", "3");
    const permutations = [["1", "2", "3"], ["1", "3", "2"], ["2", "1", "3"], ["2", "3", "1"], ["3", "1", "2"], ["3", "2", "1"]];
    for (const order of permutations) {
      for (const start of [three, eol(DAMAGED_TWO)]) {
        let source = start;
        for (const id of order) source = await remove(source, id);
        assert.equal(source, original, `three ${name} ${order.join(",")}`);
      }
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S7
test("a start marker on a line of its own, followed by a blank line, leaves no extra blank line when deleted", async () => {
  const spaced = `Intro.\n\n${START("1")}\n\n> Quoted${END("1")} words here.\n\n${blockOf("1")}\n\nLast.\n`;
  assert.equal(await remove(spaced, "1"), "Intro.\n\n> Quoted words here.\n\nLast.\n");
  const endSpaced = `Intro words.\n\n${START("1")}\n\n> Quoted words here.\n\n${END("1")}\n\n${blockOf("1")}\n\nLast.\n`;
  assert.equal(await remove(endSpaced, "1"), "Intro words.\n\n> Quoted words here.\n\nLast.\n");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S7
test("deleting a thread never changes another one", async () => {
  for (const damaged of [DAMAGED_ONE, DAMAGED_TWO]) {
    for (const found of await threadsOf(damaged)) {
      const after = await remove(damaged, found.id.slice(2));
      assert.deepEqual(await others(after), await others(damaged, found.id));
    }
  }
});
