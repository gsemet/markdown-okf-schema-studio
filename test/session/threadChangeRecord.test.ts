/**
 * The record the host keeps of the page after a comment action the page took in place (CR-632): the
 * record is what a render of the new text builds, so the next edit is planned from it, and nothing
 * renders for the action.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { serializeSidecar } from "../../src/core/comments/commentModel";
import { markerText } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { contentOf, pageText } from "../../src/core/preview/pageParts";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import type { PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { PREVIEW_CONFIGURATION_SECTION } from "../../src/core/configuration/previewConfiguration";
import { BLOCK, DATE, FILE, fixture, settle, TEXT } from "./threadChangeFixture";
import { renderedRecord } from "./threadChangeRecordHelpers";

/** A long document (it is cut into chunks) with a thread on a passage in the middle of it. */
const MIDDLE = ["", `A ${markerText("t_1", "start")}passage${markerText("t_1", "end")} here.`, "", BLOCK, "", "After the thread.", ""].join("\n");
export const LONG_TEXT = documentOf([...sections(60), MIDDLE, ...sections(60, 61)]);

type Fixture = ReturnType<typeof fixture>;

/** A fixture whose preview holds the record a render of its text builds. */
export async function recorded(text = LONG_TEXT, options: Parameters<typeof fixture>[0] = {}): Promise<Fixture> {
  const f = fixture({ ...options, text });
  f.preview.webview = await renderedRecord(f, text, f.document.revision);
  return f;
}

/** The page answers the last update it was sent. */
export async function applied(f: Fixture): Promise<void> {
  await settle();
  const [change] = f.changes().slice(-1);
  assert.ok(change, "the page is told of the change");
  await f.answer("previewThreadChangeApplied", change.newRevision);
  await settle();
}

const sum = (record: Awaited<ReturnType<typeof renderedRecord>>, field: "topElementCount" | "blockCount"): number =>
  (record.sanitizedChunks ?? []).reduce((total, chunk) => total + chunk[field], 0);

/** The record of the preview equals the record a render of the text of the document builds. */
export async function assertRecordIsRender(f: Fixture, diagnostics: PreviewDiagnostic[] = []): Promise<boolean> {
  const fresh = await renderedRecord(f, f.document.getText(), f.document.revision, 1, diagnostics);
  const got = f.preview.webview;
  assert.equal(got.outdated, undefined, "the record is not outdated");
  const same = (text: string | undefined, nonce: string): string => (text ?? "").split(nonce).join("NONCE");
  assert.ok(got.parts && fresh.parts);
  assert.equal(same(got.parts.before, got.nonce), same(fresh.parts.before, fresh.nonce), "the shell before the content");
  assert.equal(same(got.parts.after, got.nonce), same(fresh.parts.after, fresh.nonce), "the shell after the content");
  assert.equal(contentOf(got), contentOf(fresh), "the content");
  assert.equal(sum(got, "topElementCount"), sum(fresh, "topElementCount"), "the top-level elements");
  assert.equal(sum(got, "blockCount"), sum(fresh, "blockCount"), "the blocks");
  assert.equal(got.blankRunsHtml, fresh.blankRunsHtml);
  assert.deepEqual(got.diagnostics, fresh.diagnostics);
  // Where the new text is cut into the chunks the record has, each chunk is the chunk of a render.
  const [mine, theirs] = [got.sanitizedChunks ?? [], fresh.sanitizedChunks ?? []];
  const facts = (chunks: typeof mine) => chunks.map((chunk) => [chunk.startLine, chunk.blockOffset, chunk.blockCount, chunk.topElementCount]);
  if (mine.length === theirs.length && facts(mine).join() === facts(theirs).join()) {
    assert.deepEqual(mine.map((chunk) => chunk.html), theirs.map((chunk) => chunk.html), "the chunks");
    return true;
  } else {
    // The cuts of a render follow the lines, so lines the action adds can move them: the content is the same.
    return false;
  }
}

const AFTER = LONG_TEXT.split("\n").indexOf("After the thread.") + 1;
const AFTER_TEXT = "After the thread.";
const part = (offset: number) => ({ line: AFTER, endLine: AFTER, text: AFTER_TEXT, offset });

/** The text of a long document with one thread on its code block, whose passage a retarget can change. */
async function codeLong(): Promise<string> {
  const source = documentOf([...sections(60), "```js\nx();\n```\n\nAfter the code.\n", ...sections(60, 61)]);
  const first = source.split("\n").indexOf("```js") + 1;
  const thread = { id: "t_code", resolved: false, comments: [{ id: "c_code", author: "Ada", createdAt: DATE, body: "why?" }], target: codeTargetAt("x();", 1, 0, 1) };
  const placed = await planNewThread(source, { kind: "block", line: first, endLine: first + 2 }, thread);
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  return applyTextEdits(source, placed.edits);
}

const ACTIONS: Record<string, (f: Fixture) => unknown> = {
  "create on a whole block": (f) => f.request("previewCommentCreate", { selection: { kind: "block", line: AFTER, endLine: AFTER }, body: "A new thread" }),
  "create on a passage": (f) => f.request("previewCommentCreate", { selection: { kind: "range", start: part(6), end: part(9) }, body: "A new thread" }),
  reply: (f) => f.request("previewCommentReply", { threadId: "t_1", body: "second" }),
  resolve: (f) => f.request("previewCommentResolve", { threadId: "t_1", resolved: true }),
  delete: (f) => f.request("previewCommentDelete", { threadId: "t_1" }),
};

for (const [name, act] of Object.entries(ACTIONS)) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
  test(`CR-632: ${name} leaves the record equal to a render of the new text`, async () => {
    const f = await recorded();
    await act(f);
    await applied(f);
    assert.equal(f.renders.length, 0, "no render");
    assert.equal(f.preview.probe.threadChangeFallbacks, 0);
    await assertRecordIsRender(f);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
test("CR-632: reopen leaves the record equal to a render of the new text", async () => {
  const f = await recorded();
  await f.request("previewCommentResolve", { threadId: "t_1", resolved: true });
  await applied(f);
  await f.request("previewCommentResolve", { threadId: "t_1", resolved: false });
  await applied(f);
  assert.equal(f.renders.length, 0, "no render");
  await assertRecordIsRender(f);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
test("CR-632: a thread moved into the document leaves the record equal to a render of the new text", async () => {
  const stored = {
    id: "t_side", resolved: false, createdAt: DATE,
    anchor: { line: AFTER, endLine: AFTER, quote: "After the thread", prefix: "", suffix: "." },
    comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
  };
  const f = await recorded(LONG_TEXT, { sidecar: serializeSidecar({ document: "a.md", threads: [stored] }) });
  await f.request("previewCommentReply", { threadId: "t_side", body: "now in the document" });
  await applied(f);
  assert.equal(f.renders.length, 0, "no render");
  await assertRecordIsRender(f);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
test("CR-632: a retarget leaves the record equal to a render of the new text", async () => {
  const f = await recorded(await codeLong());
  await f.request("previewCommentRetarget", { threadId: "t_code", target: codeTargetAt("x();", 1, 1, 3) });
  await applied(f);
  assert.equal(f.renders.length, 0, "no render");
  await assertRecordIsRender(f);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
test("CR-632: a diagnostic below the action: the status region and the diagnostics of the record hold the line a render gives", async () => {
  const last = LONG_TEXT.split("\n").length;
  const shown = [
    { message: "above", line: 1, code: "myst-diagnostic", file: FILE, severity: "warning" },
    { message: "below", line: last - 1, code: "myst-diagnostic", file: FILE, severity: "warning" },
  ] as PreviewDiagnostic[];
  const f = fixture({ text: LONG_TEXT, diagnostics: shown, trusted: true });
  f.preview.webview = await renderedRecord(f, LONG_TEXT, f.document.revision, 1, shown);
  await f.request("previewCommentCreate", { selection: { kind: "block", line: AFTER, endLine: AFTER }, body: "A new thread" });
  await applied(f);
  assert.equal(f.renders.length, 0, "no render");
  const lines = f.preview.stage!.diagnostics.map((diagnostic) => diagnostic.line);
  assert.deepEqual(lines, [1, last - 1 + (f.document.getText().split("\n").length - last)], "the one below moved");
  assert.match(pageText(f.preview.webview), new RegExp(`a\\.md:${lines[1]}: below`, "u"));
  await assertRecordIsRender(f, f.preview.stage!.diagnostics);
});

const SMALL_LINE = TEXT.split("\n").indexOf("After the thread.") + 1;
const SMALL: Record<string, (f: Fixture) => unknown> = {
  "create on the last block": (f) => f.request("previewCommentCreate", { selection: { kind: "block", line: SMALL_LINE, endLine: SMALL_LINE }, body: "A new thread" }),
  "create on the first block": (f) => f.request("previewCommentCreate", { selection: { kind: "block", line: 1, endLine: 1 }, body: "A new thread" }),
  reply: (f) => f.request("previewCommentReply", { threadId: "t_1", body: "second" }),
  delete: (f) => f.request("previewCommentDelete", { threadId: "t_1" }),
};

for (const [name, act] of Object.entries(SMALL)) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
  test(`CR-632: in a small document, ${name} leaves the record equal to a render of the new text`, async () => {
    const f = await recorded(TEXT);
    assert.equal(f.preview.webview.sanitizedChunks, undefined, "a document that is not rendered by chunks");
    await act(f);
    await applied(f);
    assert.equal(f.renders.length, 0, "no render");
    await assertRecordIsRender(f);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S10
test("CR-632: a new thread on the blocks that start and end a chunk, and on the last block, leaves the record equal to a render", async () => {
  const lines = LONG_TEXT.split("\n");
  const probe = await recorded();
  const starts = (probe.preview.webview.sanitizedChunks ?? []).map((chunk) => chunk.startLine).filter((line) => line > 1);
  const paragraphBefore = (line: number): number => lines.slice(0, line - 1).map((text) => text.startsWith("Body paragraph")).lastIndexOf(true) + 1;
  const targets = [1, paragraphBefore(lines.length)];
  for (const start of starts.slice(0, 3)) {
    targets.push(start, paragraphBefore(start));
  }
  for (const line of targets) {
    const f = await recorded();
    await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
    await settle();
    assert.equal(f.changes().length, 1, `line ${line} (${lines[line - 1]}): the page is told ${JSON.stringify(f.results())} renders ${f.renders.length}`);
    await applied(f);
    assert.equal(f.renders.length, 0, `line ${line}: no render`);
    await assertRecordIsRender(f);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S11
// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S7
test("CR-632: a webview created again after a comment loads the record under a fresh nonce, and nothing renders", async () => {
  const f = await recorded();
  const loadedHtml = f.preview.panel.html;
  const loadedNonce = f.preview.webview.nonce;
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await applied(f);
  assert.equal(f.preview.webview.outdated, undefined);
  const stage = f.preview.stage!;
  const assignments = f.preview.probe.htmlAssignments;
  // The webview loaded the html of the last assignment: its ready report names the old revision.
  await f.manager.handlePageMessage(f.preview, {
    type: "previewReady", documentId: stage.activeDocumentIdentity, revision: stage.activeDocumentRevision - 1, requestId: stage.requestId,
  });
  await settle();
  assert.equal(f.renders.length, 0, "no render");
  assert.equal(f.preview.probe.htmlAssignments, assignments + 1, "the record is loaded as a new document");
  assert.notEqual(f.preview.panel.html, loadedHtml);
  assert.equal(f.preview.panel.html, pageText(f.preview.webview), "the document is the record");
  assert.notEqual(f.preview.webview.nonce, loadedNonce, "a fresh nonce");
  assert.ok(f.preview.panel.html.includes(f.preview.webview.nonce));
  assert.ok(!f.preview.panel.html.includes(loadedNonce));
  assert.ok(f.preview.panel.html.includes("second"), "the reply is in the document");
  assert.equal(f.preview.page.readyRequestId, undefined, "the new document reports ready again");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S11
test("CR-632: a setting that changes after a comment shows the text with the comment, not the render before it", async () => {
  const f = await recorded();
  const before = f.preview.stage!;
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await applied(f);
  // The build queue still keeps the render of the text before the comment as its last good render.
  const lastGood = { stage: before, html: "" };
  (f.preview.queue as unknown as { getState: () => unknown }).getState = () => ({ phase: "idle", lastGood });
  const shown: unknown[] = [];
  f.manager.rendering.updatePreview = (_preview, result) => { shown.push(result); return Promise.resolve(); };
  f.manager.events.onSettingsChanged({ affects: (section: string) => section === PREVIEW_CONFIGURATION_SECTION } as never);
  await settle();
  assert.deepEqual(shown, [], "the render before the comment is not shown again");
  assert.equal(f.renders.length, 1, "the current text is rendered");
});
