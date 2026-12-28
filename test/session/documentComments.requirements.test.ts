/**
 * Review threads held by the Markdown document, on the host side (requirements REVIEW-004,
 * REVIEW-012, REVIEW-054, REVIEW-074 and REVIEW-227 to REVIEW-230): every comment action edits the
 * open document, a thread of a comments file moves there, and the setting turns it all off.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { COMMENT_PASSAGE_UNSURE_ALERT as UNSURE, COMMENT_THREAD_REMOVED_ALERT as REMOVED } from "../../src/core/protocol/commentMessages";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readPreviewConfiguration } from "../../src/core/configuration/previewConfiguration";
import type { HostDocument } from "../../src/host-api/documentStore";
import { HostEvents } from "../../src/session/hostEvents";
import { SourceEditController } from "../../src/session/features/sourceEdits";
import {
  DOCUMENT, DOCUMENT_ID, lastThreads, postNow, results, setup, SIDECAR, sidecarOf, thread, type Setup,
} from "./commentHarness";

const OFF = "Review comments are turned off (preview.showComments).";
const FIX = "Fix the thread block in the Markdown source first.";
const OPEN_EDIT = "Save or cancel the open Markdown edit before changing a thread.";
const READ_ONLY = "This file is read-only in VS Code.";

const element = (id: string, body: string): string =>
  `<comment id="${id}" name="Bo" date="2026-12-01T10:00:00.000Z">\n${body}\n</comment>\n`;
const block = (id: string, comments = element("c_1", "older")): string => `<!-- COMMENT:${id}:thread\n${comments}-->\n`;
const marked = (id: string, text: string): string => `<!-- COMMENT:${id}:start -->${text}<!-- COMMENT:${id}:end -->`;

const SOURCE = "# Title\n\nAlpha beta gamma.\n";

/** A create message for `beta` of the third line, as the page sends it for the current render. */
const createBeta = (document: HostDocument, extra: Record<string, unknown> = {}) => {
  const end = (offset: number) => ({ line: 3, endLine: 3, text: "Alpha beta gamma.", offset });
  return { selection: { kind: "range", start: end(6), end: end(10) }, body: "First remark", revision: document.revision, ...extra };
};

const threadsIn = async (document: HostDocument) => (await readThreadSource(document.getText())).threads;
const stored = (s: Setup): string[] => (JSON.parse(s.files.get(SIDECAR)!).threads as Array<{ id: string }>).map((value) => value.id);

/** Nothing changed: the document, the comments file and the disk are as they were. */
function assertUntouched(s: Setup, document: HostDocument, text: string, sidecar?: string): void {
  assert.equal(document.getText(), text, "the document is unchanged");
  assert.deepEqual(s.writes, [], "no file is written");
  assert.equal(s.files.get(SIDECAR), sidecar, "the comments file is unchanged");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S1
test("with no user setting a comment is written into the open document, unsaved, in one undo step", async () => {
  const s = setup();
  const source = `${SOURCE}\n${block("t_0")}`;
  const document = s.openDocument(source);
  const preview = s.preview({ configuration: readPreviewConfiguration({ get: (_key, fallback) => fallback }) });

  await s.send("previewCommentCreate", createBeta(document), preview);

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.deepEqual(s.warnings, []);
  const [older, made] = [...await threadsIn(document)].sort((left, right) => Number(left.id !== "t_0") - Number(right.id !== "t_0"));
  assert.equal(older!.id, "t_0");
  assert.ok(document.getText().includes(block("t_0")), "the earlier thread is unchanged");
  assert.match(made!.id, /^t_[0-9a-f]{8}$/u);
  assert.match(made!.comments[0]!.id, /^c_[0-9a-f]{8}$/u);
  assert.deepEqual(
    [made!.resolved, made!.reason, made!.comments.map((comment) => [comment.author, comment.body])],
    [false, undefined, [["Ada", "First remark"]]],
  );
  assert.equal(new Date(made!.comments[0]!.createdAt).toISOString(), made!.comments[0]!.createdAt);
  assert.ok(document.getText().includes(`Alpha ${marked(made!.id, "beta")} gamma.`), document.getText());
  assert.equal(s.store.applied.length, 1, "one undo removes the whole comment");
  assert.deepEqual(s.store.applied[0]!.options, { ownUndoStep: true });
  assert.equal(document.isDirty, true);
  assert.equal(s.files.get(DOCUMENT), source, "the file on disk waits for a save");
  assert.deepEqual(s.writes, []);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-004#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S2
test("a new comment goes into the document and leaves a comments file as it was, an invalid one too", async () => {
  for (const sidecar of [undefined, sidecarOf("a.md", [thread("t_file", 3, "gamma")]), "{not json"]) {
    const s = setup();
    const document = s.openDocument(SOURCE);
    if (sidecar !== undefined) s.files.set(SIDECAR, sidecar);
    const preview = s.preview();
    await s.send("previewCommentCreate", createBeta(document), preview);
    assert.deepEqual(results(s), [[true, undefined]]);
    assert.equal((await threadsIn(document)).length, 1);
    assert.equal(s.files.get(SIDECAR), sidecar, "no comments file is created or changed");
    assert.deepEqual(s.writes, []);
    s.controller.clear(preview);
  }

  // A change that names a thread of the invalid file is refused.
  const s = setup();
  const document = s.openDocument(SOURCE);
  s.files.set(SIDECAR, "{not json");
  const preview = s.preview();
  await s.send("previewCommentReply", { threadId: "t_file", body: "Reply" }, preview);
  await s.send("previewCommentResolve", { threadId: "t_file", resolved: true }, preview);
  await s.send("previewCommentDelete", { threadId: "t_file" }, preview);
  assert.deepEqual(results(s).map(([ok]) => ok), [false, false, false]);
  assert.match(results(s)[0]![1]!, /^the comments file is not valid/u);
  assertUntouched(s, document, SOURCE, "{not json");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S5
test("a comment the document cannot take is refused with its reason and changes nothing", async () => {
  const many = `${SOURCE}\n${Array.from({ length: 1000 }, (_, index) => block(`t_${index}`)).join("\n")}`;
  const unclosed = "Text.\n\n```\nunclosed\n";
  interface Case {
    reason: string;
    source?: string;
    extra?: Record<string, unknown>;
    message?: (document: HostDocument) => Record<string, unknown>;
    arrange?: (s: Setup) => HostDocument | void;
  }
  const cases: Case[] = [
    { reason: "save the document first.", extra: { documentUri: "untitled:Untitled-1" } },
    { reason: OPEN_EDIT, extra: { edits: { active: true } } },
    { reason: "the document holds too many threads.", source: many },
    {
      reason: UNSURE,
      message: (document) => {
        const gone = (offset: number) => ({ line: 3, endLine: 3, text: "Words that are gone.", offset });
        return createBeta(document, { selection: { kind: "range", start: gone(0), end: gone(5) }, revision: Number(document.revision) - 1 });
      },
    },
    {
      reason: UNSURE,
      arrange: (s) => {
        // The text moves on between the plan and the apply.
        let revision = 1;
        const moving = {
          id: DOCUMENT_ID, path: DOCUMENT, isDirty: true,
          get revision() { return revision; },
          getText: () => { revision += 1; return SOURCE; },
        };
        s.open.set(DOCUMENT_ID, moving as never);
        return moving as unknown as HostDocument;
      },
    },
    { reason: READ_ONLY, arrange: (s) => { s.store.applyEdits = async () => true; } },
    { reason: "VS Code could not apply the change.", arrange: (s) => { s.store.refuseEdits(true); } },
    {
      reason: "The comment cannot be placed here.",
      source: unclosed,
      message: (document) => ({ selection: { kind: "block", line: 3, endLine: 4 }, body: "x", revision: document.revision }),
    },
  ];
  for (const value of cases) {
    const s = setup();
    const source = value.source ?? SOURCE;
    const opened = s.openDocument(source);
    const document = value.arrange?.(s) ?? opened;
    const preview = s.preview(value.extra);
    await s.send("previewCommentCreate", (value.message ?? createBeta)(document), preview);
    assert.deepEqual(results(s), [[false, value.reason]]);
    assert.deepEqual(s.warnings, [`Could not save the comment: ${value.reason}`]);
    assert.equal(opened.getText(), source, value.reason);
    assert.deepEqual(s.writes, []);
    s.controller.clear(preview);
  }

  // An older selection whose text is also somewhere else is refused: the one at the sent lines may
  // be a twin that moved onto them.
  const twins = setup();
  const twice = twins.openDocument("Alpha beta gamma.\n\nIntro.\n\nAlpha beta gamma.\n");
  const twinsPreview = twins.preview();
  await twins.send("previewCommentCreate", createBeta(twice, { revision: Number(twice.revision) - 1, selection: {
    kind: "range", start: { line: 5, endLine: 5, text: "Alpha beta gamma.", offset: 6 }, end: { line: 5, endLine: 5, text: "Alpha beta gamma.", offset: 10 },
  } }), twinsPreview);
  assert.deepEqual(results(twins), [[false, UNSURE]]);
  assert.doesNotMatch(twice.getText(), /COMMENT:/u);
  twins.controller.clear(twinsPreview);

  // An older render is trusted where its exact text is still found.
  const s = setup();
  const document = s.openDocument(SOURCE);
  const preview = s.preview();
  await s.send("previewCommentCreate", createBeta(document, { revision: Number(document.revision) - 1 }), preview);
  assert.deepEqual(results(s), [[true, undefined]]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S3
test("reply, resolve, reopen and delete change only their own ranges, each as one undo step", async () => {
  const s = setup();
  const source = `Intro ${marked("t_1", "word")} end.\r\n\r\n${block("t_1", element("c_1", "first")).replace(/\n/gu, "\r\n")}\r\nTail.\r\n`;
  const document = s.openDocument(source);
  const preview = s.preview();
  const added = /<comment id="c_[0-9a-f]{8}" name="Ada" date="[^"]+">\r\nsecond\r\n<\/comment>\r\n/u;

  await s.send("previewCommentReply", { threadId: "t_1", body: "second" }, preview);
  const replied = document.getText();
  assert.match(replied, added);
  assert.equal(replied.replace(added, ""), source, "one comment element before the end of the block");

  await s.send("previewCommentResolve", { threadId: "t_1", resolved: true }, preview);
  assert.equal(document.getText(), replied.replace("t_1:thread", "t_1:thread resolved"));
  await s.send("previewCommentResolve", { threadId: "t_1", resolved: false }, preview);
  assert.equal(document.getText(), replied);

  await s.send("previewCommentDelete", { threadId: "t_1" }, preview);
  assert.doesNotMatch(document.getText(), /COMMENT:|<comment/u);
  assert.match(document.getText(), /^Intro word end\.\r\n[\s\S]*Tail\.\r\n$/u);

  assert.deepEqual(results(s).map(([ok]) => ok), [true, true, true, true]);
  assert.equal(s.store.applied.length, 4);
  assert.ok(s.store.applied.every((value) => value.options?.ownUndoStep === true));
  assert.equal(s.files.get(DOCUMENT), source, "the file on disk waits for a save");
  assert.deepEqual(s.writes, []);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S5
test("an orphaned thread still takes actions, an invalid or duplicated thread block is never rewritten", async () => {
  // A missing end marker: the actions run, and delete removes the marker that is left.
  const s = setup();
  const document = s.openDocument(`One <!-- COMMENT:t_1:start -->two.\n\n${block("t_1")}`);
  const preview = s.preview();
  await s.send("previewCommentReply", { threadId: "t_1", body: "still here" }, preview);
  await s.send("previewCommentResolve", { threadId: "t_1", resolved: true }, preview);
  assert.equal((await threadsIn(document))[0]!.comments.length, 2);
  await s.send("previewCommentDelete", { threadId: "t_1" }, preview);
  assert.deepEqual(results(s).map(([ok]) => ok), [true, true, true]);
  assert.doesNotMatch(document.getText(), /COMMENT:/u);
  assert.match(document.getText(), /^One two\./u);
  await s.send("previewCommentReply", { threadId: "t_1", body: "gone" }, preview);
  assert.deepEqual(results(s).at(-1), [false, REMOVED]);
  s.controller.clear(preview);

  const broken = [
    `${marked("t_1", "One")}.\n\n${block("t_1")}\n${block("t_1")}`,
    `${marked("t_1", "One")}.\n\n<!-- COMMENT:t_1:thread\nnot a comment element\n-->\n`,
  ];
  for (const source of broken) {
    const held = setup();
    const unreadable = held.openDocument(source);
    const to = held.preview();
    await held.send("previewCommentReply", { threadId: "t_1", body: "x" }, to);
    await held.send("previewCommentResolve", { threadId: "t_1", resolved: true }, to);
    await held.send("previewCommentResolve", { threadId: "t_1", resolved: false }, to);
    await held.send("previewCommentDelete", { threadId: "t_1" }, to);
    assert.deepEqual(results(held), Array.from({ length: 4 }, () => [false, FIX]), source);
    assert.deepEqual(held.warnings[0], `Could not send the reply: ${FIX}`);
    assertUntouched(held, unreadable, source);
    held.controller.clear(to);
  }

  const full = setup();
  const source = `${marked("t_1", "One")}.\n\n${block("t_1", Array.from({ length: 200 }, (_, index) => element(`c_${index}`, "x")).join(""))}`;
  const crowded = full.openDocument(source);
  const to = full.preview();
  await full.send("previewCommentReply", { threadId: "t_1", body: "one more" }, to);
  assert.deepEqual(results(full), [[false, "A thread holds at most 200 comments."]]);
  assertUntouched(full, crowded, source);
  full.controller.clear(to);
});

const FOX = "# Title\n\nThe quick brown fox.\n";
const TWO = (): string => sidecarOf("a.md", [thread("t_one", 3, "quick brown"), thread("t_two", 3, "fox")]);

/** The document `FOX` with two threads in its comments file. */
function moving(sidecar = TWO()): { s: Setup; document: HostDocument; preview: any } {
  const s = setup();
  const document = s.openDocument(FOX);
  s.files.set(SIDECAR, sidecar);
  return { s, document, preview: s.preview() };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S1
test("a reply moves a thread of the comments file into the document before it leaves the file", async () => {
  const { s, document, preview } = moving();
  const applyEdits = s.store.applyEdits.bind(s.store);
  let whileApplied: string[] | undefined;
  s.store.applyEdits = (...args) => { whileApplied = stored(s); return applyEdits(...args); };

  await s.send("previewCommentReply", { threadId: "t_one", body: "Reply" }, preview);

  assert.deepEqual(results(s), [[true, undefined]]);
  assert.deepEqual(whileApplied, ["t_one", "t_two"], "the document is edited first");
  assert.deepEqual(stored(s), ["t_two"]);
  assert.deepEqual(JSON.parse(s.files.get(SIDECAR)!).threads, JSON.parse(TWO()).threads.slice(1), "the other is unchanged");
  assert.ok(document.getText().includes(marked("t_one", "quick brown")), document.getText());
  const [moved] = await threadsIn(document);
  assert.deepEqual(
    moved!.comments.map((comment) => [comment.author, comment.body]),
    [["Ada", "body of t_one"], ["Ada", "Reply"]],
  );
  assert.match(moved!.comments[1]!.id, /^c_[0-9a-f]{8}$/u);
  assert.equal(s.store.applied.length, 1, "the markers, the block and the reply are one edit");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S3
test("a resolve or a reopen moves the thread into the document with that state", async () => {
  const { s, document, preview } = moving();
  await s.send("previewCommentResolve", { threadId: "t_one", resolved: true }, preview);
  assert.deepEqual((await threadsIn(document)).map((value) => [value.id, value.resolved]), [["t_one", true]]);
  assert.deepEqual(stored(s), ["t_two"]);
  await s.send("previewCommentResolve", { threadId: "t_one", resolved: false }, preview);
  assert.deepEqual((await threadsIn(document)).map((value) => [value.id, value.resolved]), [["t_one", false]]);
  assert.deepEqual(stored(s), ["t_two"]);
  s.controller.clear(preview);

  const closed = moving(sidecarOf("a.md", [{ ...thread("t_one", 3, "fox"), resolved: true }]));
  await closed.s.send("previewCommentResolve", { threadId: "t_one", resolved: false }, closed.preview);
  assert.deepEqual((await threadsIn(closed.document)).map((value) => value.resolved), [false], "reopened as it moves");
  assert.deepEqual(stored(closed.s), []);
  closed.s.controller.clear(closed.preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S6
test("a delete removes a thread from the comments file only, an unknown or full thread is refused", async () => {
  const { s, document, preview } = moving();
  await s.send("previewCommentReply", { threadId: "t_ffffffff", body: "x" }, preview);
  await s.send("previewCommentResolve", { threadId: "t_ffffffff", resolved: true }, preview);
  await s.send("previewCommentDelete", { threadId: "t_ffffffff" }, preview);
  const gone = [false, "the thread no longer exists."];
  assert.deepEqual(results(s), [[false, REMOVED], gone, gone]);
  assert.deepEqual(s.posted.filter((value) => value.type === "previewCommentResult").map((value) => value.kind),
    ["reply", "resolve", "delete"]);
  assertUntouched(s, document, FOX, TWO());

  await s.send("previewCommentDelete", { threadId: "t_one" }, preview);
  assert.deepEqual(stored(s), ["t_two"]);
  await s.send("previewCommentDelete", { threadId: "t_two" }, preview);
  assert.deepEqual(stored(s), [], "the file stays with an empty list");
  assert.deepEqual(lastThreads(s), []);
  assert.equal(document.getText(), FOX);
  assert.equal(s.store.applied.length, 0);
  s.controller.clear(preview);

  const crowded = thread("t_one", 3, "fox");
  crowded.comments = Array.from({ length: 200 }, (_, index) => ({ ...crowded.comments[0]!, id: `c_${index}` }));
  const full = moving(sidecarOf("a.md", [crowded]));
  await full.s.send("previewCommentReply", { threadId: "t_one", body: "x" }, full.preview);
  assert.deepEqual(results(full.s), [[false, "the thread has too many comments."]]);
  assertUntouched(full.s, full.document, FOX, sidecarOf("a.md", [crowded]));
  full.s.controller.clear(full.preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S5
test("when the removal from the comments file fails the thread stays in both and a warning says so", async () => {
  const { s, document, preview } = moving();
  s.hooks.failWrite = (path) => path.startsWith(SIDECAR);
  await s.send("previewCommentReply", { threadId: "t_one", body: "Reply" }, preview);
  assert.deepEqual(results(s), [[true, undefined]]);
  assert.equal((await threadsIn(document))[0]!.id, "t_one");
  assert.equal(s.files.get(SIDECAR), TWO());
  assert.equal(s.warnings.length, 1);
  assert.match(s.warnings[0]!, /^The comment is now in the document, but its entry stays in a\.comments\.json: /u);
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((value) => [value.id, value.source]), [["t_one", "document"], ["t_two", "json"]]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-049#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S8
test("a move that cannot be made leaves the document and the comments file unchanged", async () => {
  interface Case {
    reason: RegExp;
    arrange: (s: Setup) => void;
    source?: string;
  }
  const cases: Case[] = [
    { reason: /^VS Code could not apply the change\.$/u, arrange: (s) => s.store.refuseEdits(true) },
    {
      reason: /^a\.comments\.json has unsaved changes in an editor; save or close it first\.$/u,
      arrange: (s) => s.open.set(`file://${SIDECAR}`, { path: SIDECAR, isDirty: true, getText: () => "" }),
    },
    { reason: /^the comments file is a symbolic link and is left untouched\.$/u, arrange: (s) => s.links.add(SIDECAR) },
    {
      reason: /^The comment cannot be placed here\.$/u,
      source: "Text.\n\n```\nunclosed\n",
      arrange: () => undefined,
    },
  ];
  for (const value of cases) {
    const { s, preview } = moving();
    const source = value.source ?? FOX;
    const document = s.openDocument(source);
    if (value.source) s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_one", 1, "not anywhere")]));
    const sidecar = s.files.get(SIDECAR)!;
    value.arrange(s);
    await s.send("previewCommentReply", { threadId: "t_one", body: "Reply" }, preview);
    const [ok, reason] = results(s)[0]!;
    assert.equal(ok, false);
    assert.match(reason!, value.reason);
    assert.deepEqual(s.warnings, [`Could not send the reply: ${reason}`]);
    assertUntouched(s, document, source, sidecar);

    // Once the cause is gone the change is made.
    s.open.delete(`file://${SIDECAR}`);
    s.links.clear();
    s.store.refuseEdits(false);
    if (!value.source) {
      await s.send("previewCommentReply", { threadId: "t_one", body: "Reply" }, preview);
      assert.equal(results(s).at(-1)![0], true);
    }
    s.controller.clear(preview);
  }
});

/** Waits until `done`, for the debounced post that follows a change. */
async function until(done: () => boolean): Promise<void> {
  for (let round = 0; round < 200 && !done(); round += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(done(), "the expected post did not come");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S12
test("the threads of a text the page does not show yet wait for its render, unless that render failed", async () => {
  const s = setup();
  const source = `The ${marked("t_one", "quick")} brown fox.\n\n${block("t_one", element("c_1", "in the text"))}`;
  s.openDocument(source);
  const stage = (sourceText: string, requestId: number) => ({
    activeDocumentPath: DOCUMENT, activeDocumentIdentity: DOCUMENT_ID, activeDocumentRevision: requestId, requestId, sourceText,
  });
  const preview = s.preview({ stage: stage("The quick brown fox.\n", 1), status: "success" });
  const lists = (): number => s.posted.filter((message) => message.type === "previewComments").length;

  await postNow(s, preview);
  assert.equal(lists(), 0, "the page still shows the text before the change");
  preview.stage = stage(source, 2);
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s).map((value) => value.id), ["t_one"]);
  assert.equal(s.posted.at(-1)!.revision, 2, "told with the render that shows them");

  const failed = s.preview({ stage: stage("The quick brown fox.\n", 1), status: "stale" });
  await postNow(s, failed);
  assert.equal(lists(), 2, "no newer render is coming: the threads do not wait");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S5
test("the threads of the document are posted with those of the file, follow its changes and survive a failed read", async () => {
  const s = setup();
  const source = `The ${marked("t_one", "quick")} brown fox.\n\n${block("t_one", element("c_1", "in the text"))}`;
  const document = s.openDocument(source);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_one", 1, "brown"), thread("t_two", 1, "fox")]));
  const preview = s.preview();
  s.store.onDidChange((event) => s.controller.shiftForEdits(event));
  const lists = (): number => s.posted.filter((message) => message.type === "previewComments").length;
  const shown = () => lastThreads(s).map((value) => [value.id, value.source, value.comments.length]);

  await postNow(s, preview);
  assert.deepEqual(shown(), [["t_one", "document", 1], ["t_two", "json", 1]], "one ID: the document's thread only");
  assert.equal(lastThreads(s)[0]!.comments[0].body, "in the text");

  // A comment action: the new list follows the change of the document.
  await s.send("previewCommentReply", { threadId: "t_one", body: "again" }, preview);
  await until(() => lists() === 2);
  assert.deepEqual(shown(), [["t_one", "document", 2], ["t_two", "json", 1]]);

  // A read of the comments file that fails keeps the threads last read from it.
  s.hooks.readFile = (path) => path === SIDECAR
    ? Promise.reject(Object.assign(new Error("resource busy"), { code: "EBUSY" }))
    : undefined;
  await s.store.applyEdits(document, [{ start: 0, end: document.getText().length, text: "No thread here.\n" }]);
  await postNow(s, preview);
  assert.deepEqual(shown(), [["t_one", "json", 1], ["t_two", "json", 1]], "the threads last read from the file stay");
  await s.store.applyEdits(document, [{ start: 0, end: document.getText().length, text: source }]);
  await postNow(s, preview);
  assert.deepEqual(shown(), [["t_one", "document", 1], ["t_two", "json", 1]]);

  // The thread block goes: the next post is the file's threads alone.
  s.hooks.readFile = undefined;
  await s.store.applyEdits(document, [{ start: 0, end: document.getText().length, text: "The quick brown fox.\n" }]);
  await until(() => shown().every(([, from]) => from === "json"));
  assert.deepEqual(shown(), [["t_one", "json", 1], ["t_two", "json", 1]]);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-022#S1
test("a save writes nothing to the comments file, whose threads moved", async () => {
  const s = setup();
  const document = s.openDocument("added\n\nsee the needle\n");
  const sidecar = sidecarOf("a.md", [thread("t1", 1)]);
  s.files.set(SIDECAR, sidecar);
  const preview = s.preview();
  await postNow(s, preview);
  assert.equal(lastThreads(s)[0]!.anchor.line, 3);
  const events = new HostEvents({
    canonicalPath: (path: string) => path,
    pathOf: () => DOCUMENT,
    sessions: () => new Set([{ ...preview, document }]),
    frontmatter: { watchesLinkedTarget: () => false },
    comments: s.controller,
    host: { logger: { error: () => undefined } },
  } as never);

  events.onDocumentSaved(document);
  await new Promise((resolve) => setTimeout(resolve, 50));

  assert.deepEqual(s.writes, []);
  assert.equal(s.files.get(SIDECAR), sidecar);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S3
test("with review comments turned off every comment message is refused and both files stay byte for byte", async () => {
  const s = setup();
  const source = `The ${marked("t_one", "quick")} brown fox.\n\n${block("t_one")}`;
  const document = s.openDocument(source);
  const sidecar = sidecarOf("a.md", [thread("t_two", 1, "fox")]);
  s.files.set(SIDECAR, sidecar);
  const preview = s.preview({ configuration: { showComments: false } });

  await s.send("previewCommentCreate", createBeta(document), preview);
  for (const threadId of ["t_one", "t_two"]) {
    await s.send("previewCommentReply", { threadId, body: "x" }, preview);
    await s.send("previewCommentResolve", { threadId, resolved: true }, preview);
    await s.send("previewCommentDelete", { threadId }, preview);
  }
  assert.deepEqual(results(s), Array.from({ length: 7 }, () => [false, OFF]));
  assert.equal(s.warnings[0], `Could not save the comment: ${OFF}`);
  assertUntouched(s, document, source, sidecar);
  assert.equal(s.store.applied.length, 0);

  // The two messages of an ordinary `<!-- THREAD` comment.
  const answers: Array<Record<string, unknown>> = [];
  const handlers = new Map<string, (message: any, preview: any) => unknown>();
  new SourceEditController({ host: {}, edits: {} } as never)
    .register({ on: (type: string, handler: any) => { handlers.set(type, handler); } } as never);
  const old = {
    configuration: { showComments: false }, edits: { active: false }, document, documentUri: DOCUMENT_ID,
    stage: { activeDocumentRevision: 1 },
    postToPage: (message: Record<string, unknown>) => { answers.push(message); return Promise.resolve(); },
  };
  const request = { documentId: DOCUMENT_ID, revision: 1, requestId: 1, editId: "e1", line: 1, endLine: 4, text: "hi" };
  await handlers.get("previewThreadReply")!(request, old);
  await handlers.get("previewThreadDelete")!(request, old);
  assert.deepEqual(answers.map((value) => [value.type, value.ok, value.reason]), [
    ["previewThreadReplyResult", false, OFF],
    ["previewThreadDeleteResult", false, OFF],
  ]);
  assert.equal(document.getText(), source);
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-050#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S9
test("with review comments turned off no thread is posted, the comments file is not read and shown threads go", async () => {
  const s = setup();
  s.openDocument(`The ${marked("t_one", "quick")} brown fox.\n\n<!-- a note -->\n\n${block("t_one")}`);
  s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_two", 1, "fox")]));

  const off = s.preview({ configuration: { showComments: false } });
  await postNow(s, off);
  assert.deepEqual(s.posted, []);
  assert.deepEqual(s.reads, [], "the comments file is not read");
  assert.deepEqual(s.watching, { watchers: 0, subscriptions: 0 });

  // Turned off while the threads show.
  const preview = s.preview();
  await postNow(s, preview);
  assert.equal(lastThreads(s).length, 2);
  preview.configuration = { showComments: false };
  await postNow(s, preview);
  assert.deepEqual(lastThreads(s), []);
  assert.deepEqual(s.watching, { watchers: 0, subscriptions: 0 });
  preview.configuration = { showComments: true };
  await postNow(s, preview);
  assert.equal(lastThreads(s).length, 2, "turned on again");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
test("a document an earlier version damaged takes reply, resolve and delete on both threads, and delete gives back the text", async () => {
  const damaged = `Intro ${marked("t_1", "first")} words.\n\n${block("t_1")}<!-- COMMENT:t_2:start -->\n\n> Quoted<!-- COMMENT:t_2:end --> words.\n\n${block("t_2", element("c_2", "second"))}\nTail.\n`;
  for (const eol of ["\n", "\r\n"]) {
    const s = setup();
    const document = s.openDocument(damaged.replace(/\n/gu, eol));
    const preview = s.preview();
    assert.deepEqual((await threadsIn(document)).map((one) => one.reason), [undefined, undefined]);
    await s.send("previewCommentReply", { threadId: "t_2", body: "third" }, preview);
    await s.send("previewCommentResolve", { threadId: "t_1", resolved: true }, preview);
    await s.send("previewCommentDelete", { threadId: "t_2" }, preview);
    await s.send("previewCommentDelete", { threadId: "t_1" }, preview);
    assert.deepEqual(results(s).map(([ok]) => ok), [true, true, true, true]);
    assert.doesNotMatch(document.getText(), /COMMENT:|<comment/u);
    assert.equal(document.getText(), `Intro first words.\n\n> Quoted words.\n\nTail.\n`.replace(/\n/gu, eol));
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-004#S5
test("the same invalid comments file warns once, changed invalid content warns again", async () => {
  const s = setup();
  s.openDocument(SOURCE);
  s.files.set(SIDECAR, "{not json");
  const preview = s.preview();
  await postNow(s, preview);
  await postNow(s, preview);
  const warning = "The review comments file a.comments.json is not valid and is ignored: the sidecar is not valid JSON.";
  assert.deepEqual(s.warnings, [warning]);
  s.files.set(SIDECAR, "[]");
  await postNow(s, preview);
  assert.equal(s.warnings.length, 2, s.warnings.join("\n"));
  assert.match(s.warnings[1]!, /ignored: the sidecar must be a JSON object\.$/u);
  assert.deepEqual(s.posted.filter((message) => message.type === "previewComments"), [], "no thread is posted");
  s.controller.clear(preview);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S9
test("a blank or too long comment or reply is answered as empty and nothing is written", async () => {
  const s = setup();
  const source = `${SOURCE}\n${block("t_0")}`;
  const document = s.openDocument(source);
  const preview = s.preview();
  // The protocol drops an over-long body before the host; the handler still refuses one.
  for (const body of ["   ", "x".repeat(10001)]) {
    await s.send("previewCommentCreate", createBeta(document, { body }), preview);
    await s.send("previewCommentReply", { threadId: "t_0", body }, preview);
  }
  const create = [false, "the comment is empty or too long."];
  const reply = [false, "the reply is empty or too long."];
  assert.deepEqual(results(s), [create, reply, create, reply]);
  assert.deepEqual(s.warnings, []);
  assert.equal(document.getText(), source);
  assert.deepEqual(s.writes, []);
  s.controller.clear(preview);
});
