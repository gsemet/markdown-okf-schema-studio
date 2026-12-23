/**
 * A comment written while the document changes (requirement REVIEW-084): the passage is followed
 * from the text the box was opened on, the plan is made again when the text moves under a save, and
 * a passage that changed or is in doubt is refused as a conflict.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readThreadSource } from "../../src/core/comments/inFileSource";
import {
  COMMENT_PASSAGE_CHANGED_ALERT as CHANGED,
  COMMENT_PASSAGE_UNSURE_ALERT as UNSURE,
  COMMENT_THREAD_REMOVED_ALERT as REMOVED,
} from "../../src/core/protocol/commentMessages";
import type { HostDocument } from "../../src/host-api/documentStore";
import {
  answers, block, type Box, change, code, conflicts, createMessage, marked, openBox, type Passage, picture, render,
  saves, shown, words,
} from "./boxHarness";
import { DOCUMENT_ID, results, type Setup } from "./commentHarness";

const PARAGRAPHS = "# Title\n\nTop words.\n\nAlpha beta gamma.\n\nBottom words.\n";
const beta = words("beta", "Alpha beta gamma.");

const thread = (id: string): string =>
  `<!-- COMMENT:${id}:thread\n<comment id="c_1" name="Bo" date="2026-12-01T10:00:00.000Z">\nolder\n</comment>\n-->\n`;
const commented = (id: string, text: string): string => `<!-- COMMENT:${id}:start -->${text}<!-- COMMENT:${id}:end -->`;

const ROWS = (answer: (name: string) => string): string => `Intro.\n\n| Case | Ok |\n| --- | --- |\n${
  ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliett"]
    .map((name) => `| ${name} | ${answer(name)} |\n`).join("")}`;
const CELLS = ROWS((name) => name === "echo" ? "Yes" : "No");
const TWINS = (count: number): string => `| Case | Ok |\n| --- | --- |\n${"| same | Yes |\n".repeat(count)}`;

const PY = (...lines: string[]): string => `# Title\n\n\`\`\`py\n${lines.join("\n")}\n\`\`\`\n`;
const FIRST = "first = 1\nanswer = 42";
const answer42 = code(FIRST, 10, 16, 3, 6);

interface Followed {
  name: string;
  source: string;
  passage: (source: string) => Passage;
  changed: string;
  /** What the markers stand around once saved; absent when refused. */
  held?: string;
  alert?: string;
}

const CASES: Followed[] = [
  { name: "lines added above", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("Top words.", "New.\n\nMore new.\n\nTop words."), held: "beta" },
  { name: "a section moved as a whole", source: "# A\n\nOne.\n\n# B\n\nAlpha beta gamma.\n\nTwo.\n", passage: beta,
    changed: "# B\n\nAlpha beta gamma.\n\nTwo.\n\n# A\n\nOne.\n", held: "beta" },
  // A passage of a cell is marked around its table.
  { name: "one Yes cell among ten, a change elsewhere", source: CELLS, passage: words("Yes", "| echo |", "Yes"),
    changed: CELLS.replace("| alpha | No |", "| alpha | Maybe |").replace("Intro.", "Intro.\n\nMore."),
    held: CELLS.replace("| alpha | No |", "| alpha | Maybe |").slice("Intro.\n\n".length, -1) },
  { name: "another word of the same paragraph changed", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("gamma", "delta"), held: "beta" },
  { name: "two changes, one on each side", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("Top words.", "Top text.").replace("Bottom words.", "Bottom text."), held: "beta" },
  { name: "identical rows, one removed, no unique line between", source: TWINS(5),
    passage: () => ({ selection: { kind: "range",
      start: { line: 5, endLine: 5, text: "Yes", offset: 0 }, end: { line: 5, endLine: 5, text: "Yes", offset: 3 } } }),
    changed: TWINS(4), alert: UNSURE },
  { name: "the passage changed", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("beta", "zeta"), alert: CHANGED },
  { name: "the passage removed", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("Alpha beta gamma.\n\n", ""), alert: CHANGED },
  { name: "the passage removed and written elsewhere", source: PARAGRAPHS, passage: beta,
    changed: `${PARAGRAPHS.replace("Alpha beta gamma.\n\n", "")}\nTail beta here.\n`, alert: CHANGED },
  // Removed, with its words written once in what stands next: never followed there.
  { name: "removed, its word in the next paragraph", source: PARAGRAPHS, passage: beta,
    changed: PARAGRAPHS.replace("Alpha beta gamma.\n\n", "").replace("Bottom words.", "Bottom beta words."), alert: CHANGED },
  { name: "removed, its word in another list item", source: "- Alpha beta gamma.\n- Bottom words.\n",
    passage: words("beta", "Alpha beta gamma."), changed: "- Bottom beta words.\n", alert: CHANGED },
  { name: "removed, its word in another table row", source: "| A | B |\n| - | - |\n| one | beta |\n| two | b |\n",
    passage: words("beta", "| one |", "onebeta"), changed: "| A | B |\n| - | - |\n| two | beta |\n", alert: CHANGED },
  { name: "a code passage removed, its word on another line of the block", source: PY("first = 1", "answer = 42"),
    passage: answer42, changed: PY("first = answer"), alert: CHANGED },
  { name: "a code passage removed, its word outside the block", source: `${PY("first = 1", "answer = 42")}Then stop.\n\n\`\`\`\nlast\n\`\`\`\n`,
    passage: answer42, changed: `${PY("first = 1")}Then answer.\n\n\`\`\`\nlast\n\`\`\`\n`, alert: CHANGED },
  { name: "a code passage removed with its block, its word in another block",
    source: `${PY("first = 1", "answer = 42")}\n\`\`\`py\nlast = 0\n\`\`\`\n`, passage: answer42,
    changed: "# Title\n\n```py\nlast = answer\n```\n", alert: CHANGED },
  { name: "another cell of the same row changed",
    source: "| A | B | C |\n| - | - | - |\n| one | tall | beta |\n| two | x | b |\n",
    passage: words("beta", "| one |", "onetallbeta"),
    changed: "| A | B | C |\n| - | - | - |\n| one | small | beta |\n| two | x | b |\n", held: "beta" },
  { name: "a sign, another word of its paragraph changed", source: "Deploy the service → then watch.\n",
    passage: words("→", "Deploy the service → then watch."), changed: "Deploy the service → then rest.\n", held: "→" },
  // Another block, sentence or row written in place of the one that was removed: never followed there.
  ...[
    ["paragraph", "", "Buy milk.", "Never pour sour milk down the kitchen sink."],
    ["list item", "- ", "Buy milk.", "Never pour sour milk down the kitchen sink."],
    ["heading", "## ", "Buy milk", "Never pour sour milk down the kitchen sink"],
    ["paragraph of a common word", "", "Buy the milk.", "Never pour the milk down the sink."],
    ["sentence", "", "This point stays here. Buy milk.", "This point stays here. Never pour sour milk away."],
  ].map(([what, mark, was, now]): Followed => ({ name: `another ${what} written in its place`,
    source: `Intro.\n\n${mark}${was}\n\nOutro.\n`, passage: words("milk", was!),
    changed: `Intro.\n\n${mark}${now}\n\nOutro.\n`, alert: CHANGED })),
  { name: "another table row written in its place", source: "| A | B |\n| - | - |\n| buy | milk |\n",
    passage: words("milk", "| buy |", "buymilk"), changed: "| A | B |\n| - | - |\n| never pour | milk |\n", alert: CHANGED },
  { name: "a whole block moved", source: PARAGRAPHS, passage: block(5),
    changed: PARAGRAPHS.replace("Top words.", "New.\n\nTop words."), held: "Alpha beta gamma." },
  { name: "a whole block changed", source: PARAGRAPHS, passage: block(5),
    changed: PARAGRAPHS.replace("gamma", "delta"), alert: CHANGED },
  { name: "a code passage moved", source: PY("first = 1", "answer = 42"), passage: answer42,
    changed: PY("first = 1", "answer = 42").replace("# Title", "# Title\n\nNew."), held: "```py\nfirst = 1\nanswer = 42\n```" },
  { name: "a code passage changed", source: PY("first = 1", "answer = 42"), passage: answer42,
    changed: PY("first = 1", "result = 42"), alert: CHANGED },
  { name: "another line of its code block changed", source: PY("first = 1", "answer = 42"), passage: answer42,
    changed: PY("first = 100", "answer = 42"), held: "```py\nfirst = 100\nanswer = 42\n```" },
  { name: "a line added above the passage in its code block", source: PY("first = 1", "answer = 42"), passage: answer42,
    changed: PY("first = 1", "second = 2", "answer = 42"), held: "```py\nfirst = 1\nsecond = 2\nanswer = 42\n```" },
  { name: "a code passage with a twin it cannot be told from", source: PY("pass", "pass", "pass"),
    passage: code("pass\npass\npass", 5, 9, 3, 7), changed: PY("pass", "pass"), alert: UNSURE },
  { name: "a picture moved", source: "Text.\n\nLook at ![A](a.png) here.\n", passage: picture("a.png", 3),
    changed: "Text.\n\nNew.\n\nLook at ![A](a.png) there.\n", held: "![A](a.png)" },
  { name: "a picture whose address changed", source: "Text.\n\nLook at ![A](a.png) here.\n", passage: picture("a.png", 3),
    changed: "Text.\n\nLook at ![A](b.png) here.\n", alert: CHANGED },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
for (const value of CASES) {
  test(`a comment box on a document that changed: ${value.name}`, async () => {
    const box = await openBox(value.source, value.passage);
    await change(box, value.changed);
    render(box);

    if (value.held !== undefined) await saves(box, value.held);
    else await conflicts(box, value.alert!);
    box.s.controller.clear(box.preview);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("the positions of a code target and the rank of a picture are counted again", async () => {
  const lines = await openBox(PY("first = 1", "answer = 42"), answer42);
  await change(lines, PY("first = 1", "second = 2", "answer = 42"));
  await saves(lines, "```py\nfirst = 1\nsecond = 2\nanswer = 42\n```");
  const [passage] = (await readThreadSource(lines.document.getText())).threads;
  assert.ok(passage!.target?.kind === "code" && passage!.target.start.line === 3 && passage!.found?.exact);

  const images = await openBox("![A](a.png)\n", picture("a.png", 1));
  await change(images, "![B](b.png) then ![A](a.png)\n");
  // The picture is now the second of its line: it is still the one marked.
  await saves(images, "![A](a.png)");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
test("replies added to other threads above and below are kept with the new comment", async () => {
  const source = `${commented("t_above", "Top")} words.\n\nAlpha beta gamma.\n\n${commented("t_below", "Bottom")} words.\n\n${
    thread("t_above")}\n${thread("t_below")}`;
  const box = await openBox(source, words("beta", "Alpha beta gamma."));
  for (const threadId of ["t_above", "t_below"]) {
    await box.s.send("previewCommentReply", { threadId, documentId: DOCUMENT_ID, body: "meanwhile" }, box.preview);
  }
  box.s.posted.length = 0;

  await box.s.send("previewCommentCreate", createMessage(box), box.preview);

  assert.deepEqual(results(box.s), [[true, undefined]]);
  const { threads } = await readThreadSource(box.document.getText());
  assert.deepEqual(threads.map((one) => one.comments.length).sort(), [1, 2, 2]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S4
test("several changes while a box is open are followed from one kept text, and close releases it", async () => {
  const box = await openBox(PARAGRAPHS, beta);
  let text = PARAGRAPHS;
  for (let count = 1; count <= 6; count += 1) {
    text = text.replace("# Title\n", `# Title\n\nAdded ${count}.\n`);
    await change(box, text);
    render(box);
    box.s.controller.schedule(box.preview, 1000);
  }
  const held = box.preview.comments.boxes;
  assert.equal(held.boxes.size, 1);
  assert.equal(held.boxes.get("box-1").text, PARAGRAPHS);
  assert.ok(held.shown.length <= 4, "the texts of the last renders only");
  await saves(box, "beta");

  await box.s.send("previewCommentBoxClose", { boxId: "box-1" }, box.preview);
  assert.equal(held.boxes.size, 0);
  box.s.controller.clear(box.preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S4
test("without the text of its box, a comment on an older render keeps today's rule", async () => {
  // Accepted as before: the passage is still alone at its line.
  const accepted = await openBox(PARAGRAPHS, beta);
  await accepted.s.send("previewCommentBoxClose", { boxId: "box-1" }, accepted.preview);
  await change(accepted, PARAGRAPHS.replace("Bottom words.", "Bottom text."));
  await saves(accepted, "beta");

  // A box the host does not hold is taken as older even at the same revision: here the passage has a twin.
  const twins = shown("Alpha beta gamma.\n\nIntro.\n\nAlpha beta gamma.\n");
  const box: Box = {
    ...twins, revision: Number(twins.document.revision), passage: beta("Alpha beta gamma.\n"),
  };
  await conflicts(box, UNSURE);

  // Without a box, the passage of the render on screen is trusted as it was.
  const today = shown(PARAGRAPHS);
  await today.s.send("previewCommentCreate",
    { ...beta(PARAGRAPHS), body: "x", documentId: DOCUMENT_ID, revision: today.document.revision }, today.preview);
  assert.deepEqual(results(today.s), [[true, undefined]]);
  assert.equal(marked(today.document.getText()), "beta");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S4
test("the oldest of too many boxes is dropped", async () => {
  const { s, preview, document } = shown(PARAGRAPHS);
  for (let index = 0; index < 33; index += 1) {
    await s.send("previewCommentBoxOpen", { boxId: `box-${index}`, documentId: DOCUMENT_ID, revision: document.revision }, preview);
  }
  const { boxes } = preview.comments.boxes;
  assert.deepEqual([boxes.size, boxes.has("box-0"), boxes.has("box-32")], [32, false, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("each refusal of the content is a conflict with its alert, another refusal is not", async () => {
  // No marker can be placed there.
  const unclosed = await openBox("Text.\n\n```\nunclosed\n", block(3, 4));
  await conflicts(unclosed, "The comment cannot be placed here.");

  // A planner's own check answers that the document changed: no picture at that address.
  const gone = await openBox("![A](a.png)\n", picture("b.png", 1));
  await conflicts(gone, UNSURE);

  // Neither the followed passage nor today's rule can be placed.
  const lost = await openBox(PARAGRAPHS, block(5));
  await change(lost, "Nothing of it is left.\n");
  await conflicts(lost, CHANGED);

  // A refusal that selecting again would not help is no conflict.
  const many = `${PARAGRAPHS}\n${Array.from({ length: 1000 }, (_, index) => thread(`t_${index}`)).join("\n")}`;
  const full = await openBox(many, beta);
  await full.s.send("previewCommentCreate", createMessage(full), full.preview);
  assert.deepEqual([answers(full.s)[0]!.reason, answers(full.s)[0]!.conflict], ["the document holds too many threads.", undefined]);
  assert.equal(full.document.getText(), many);
});

/**
 * Makes the document move on right after it is read: `after` reads pass, then each of the next
 * `times` reads is followed by an outside change above everything.
 */
function movingAfterRead(s: Setup, document: HostDocument, after: number, times: number): void {
  let reads = 0;
  let changes = 0;
  s.open.set(DOCUMENT_ID, {
    id: document.id,
    path: document.path,
    get isDirty() { return document.isDirty; },
    get revision() { return document.revision; },
    getText: () => {
      const text = document.getText();
      reads += 1;
      if (reads > after && changes < times) {
        changes += 1;
        void s.store.applyEdits(document, [{ start: 0, end: 0, text: `Outside ${changes}.\n\n` }]);
      }
      return text;
    },
  } as never);
}

const SHOWN = `${commented("t_1", "One")} two.\n\nAlpha beta gamma.\n\n${thread("t_1")}`;
const ACTIONS: Array<{ name: string; type: string; message: Record<string, unknown>; reads: number; start: string }> = [
  { name: "reply", type: "previewCommentReply", message: { body: "x" }, reads: 1, start: "Could not send the reply: " },
  { name: "resolve", type: "previewCommentResolve", message: { resolved: true }, reads: 1, start: "Could not resolve the thread: " },
  { name: "reopen", type: "previewCommentResolve", message: { resolved: false }, reads: 1, start: "Could not reopen the thread: " },
  { name: "delete", type: "previewCommentDelete", message: {}, reads: 1, start: "Could not delete the thread: " },
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S8
for (const action of ACTIONS) {
  test(`a ${action.name} whose document changes during the save is made on the new text`, async () => {
    const source = action.name === "reopen" ? SHOWN.replace(":thread\n", ":thread resolved\n") : SHOWN;
    const { s, document, preview } = shown(source);
    movingAfterRead(s, document, action.reads, 1);

    await s.send(action.type, { threadId: "t_1", documentId: DOCUMENT_ID, ...action.message }, preview);

    assert.deepEqual(results(s), [[true, undefined]]);
    assert.ok(document.getText().startsWith("Outside 1.\n\n"), document.getText());
  });

  test(`a ${action.name} whose document never stops changing is refused`, async () => {
    const source = action.name === "reopen" ? SHOWN.replace(":thread\n", ":thread resolved\n") : SHOWN;
    const { s, document, preview } = shown(source);
    movingAfterRead(s, document, action.reads, 100);

    await s.send(action.type, { threadId: "t_1", documentId: DOCUMENT_ID, ...action.message }, preview);

    const reason = "The document changed meanwhile. Try again.";
    assert.deepEqual(results(s), [[false, reason]]);
    assert.deepEqual(s.warnings, [`${action.start}${reason}`]);
    assert.equal(document.getText().replace(/Outside \d+\.\n\n/gu, ""), source, "only the outside changes");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S8
test("a new comment whose document changes during the save is made on the new text, or is a conflict", async () => {
  const once = await openBox(PARAGRAPHS, beta);
  movingAfterRead(once.s, once.document, 0, 2);
  await once.s.send("previewCommentCreate", createMessage(once), once.preview);
  assert.deepEqual(results(once.s), [[true, undefined]]);
  assert.equal(marked(once.document.getText()), "beta");

  const always = await openBox(PARAGRAPHS, beta);
  movingAfterRead(always.s, always.document, 0, 100);
  await always.s.send("previewCommentCreate", createMessage(always), always.preview);
  const [answer] = answers(always.s);
  assert.deepEqual([answer!.ok, answer!.reason, answer!.conflict], [false, UNSURE, true]);
  assert.equal(always.document.getText().replace(/Outside \d+\.\n\n/gu, ""), PARAGRAPHS);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
test("a reply to a thread removed meanwhile is a conflict that says so", async () => {
  const { s, document, preview } = shown(SHOWN);
  await change({ s, document }, "One two.\n");

  await s.send("previewCommentReply", { threadId: "t_1", documentId: DOCUMENT_ID, boxId: "box-9", body: "x" }, preview);

  const [answer] = answers(s);
  assert.deepEqual([answer!.ok, answer!.reason, answer!.conflict, answer!.boxId, answer!.documentId],
    [false, REMOVED, true, "box-9", DOCUMENT_ID]);
  assert.equal(document.getText(), "One two.\n");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S8
test("a target moved on a document that changed meanwhile is refused with today's message", async () => {
  const source = "```py\nfirst = 1\n```\n";
  const { s, document, preview } = shown(source);
  const revision = document.revision;
  await change({ s, document }, `New.\n\n${source}`);
  movingAfterRead(s, document, 1, 1);

  await s.send("previewCommentRetarget",
    { threadId: "t_1", documentId: DOCUMENT_ID, revision, target: { kind: "code", block: 1, start: { line: 1, column: 1 }, end: { line: 1, column: 5 }, text: "first" } },
    preview);

  assert.equal(answers(s)[0]!.ok, false);
  assert.equal(answers(s)[0]!.conflict, undefined);
});
