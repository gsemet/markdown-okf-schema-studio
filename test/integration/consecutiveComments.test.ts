import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

import {
  COMMAND_ID,
  disposeActivePreviewForTests,
  getActivePreviewForTests,
  sendPreviewMessageForTests,
} from "./extensionApi";

async function waitFor(description: string, predicate: () => boolean, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

/** The preview shows the current text of `document`: a comment message then names its current render. */
async function settled(document: vscode.TextDocument): Promise<void> {
  await waitFor("the preview to show the current document", () => {
    const now = getActivePreviewForTests();
    return now?.documentUri === document.uri.toString() && now.phase === "ready"
      && now.documentVersion === document.version && now.shownRequestId === now.requestId;
  });
}

/** Sends one comment message once the preview is current, and gives back what the page is told. */
async function act(document: vscode.TextDocument, type: string, fields: Record<string, unknown>) {
  await settled(document);
  const now = getActivePreviewForTests()!;
  await sendPreviewMessageForTests({
    type,
    documentId: now.documentUri,
    revision: now.documentVersion,
    requestId: now.requestId,
    ...fields,
  });
  const outcome = getActivePreviewForTests()!.comments.result!;
  assert.equal(outcome.ok, true, `${type}: ${outcome.reason ?? ""}`);
  return outcome;
}

const posted = () => getActivePreviewForTests()?.comments.last ?? [];

/** The 1-based line of the first line holding `text`. */
const lineOf = (document: vscode.TextDocument, text: string): number =>
  document.getText().split(/\r?\n/u).findIndex((line) => line.includes(text)) + 1;

/** A create message for `selected` inside the rendered text `text` of the block that holds `inLine`. */
function selectionOf(document: vscode.TextDocument, inLine: string, text: string, selected: string) {
  const line = lineOf(document, inLine);
  assert.ok(line > 0, `the document holds "${inLine}"`);
  const offset = text.indexOf(selected);
  assert.ok(offset >= 0, `"${text}" holds "${selected}"`);
  return {
    kind: "range",
    start: { line, endLine: line, text, offset },
    end: { line, endLine: line, text, offset: offset + selected.length },
  };
}

/** The thread blocks of a text with their ids and the text each holds between its markers. */
function threadsIn(text: string): Array<{ id: string; block: string; passage: string | undefined }> {
  return [...text.matchAll(/<!-- COMMENT:([A-Za-z0-9_-]+):thread( resolved)?\r?\n[\s\S]*?-->/gu)].map((block) => {
    const id = block[1]!;
    const between = new RegExp(`<!-- COMMENT:${id}:start -->([\\s\\S]*?)<!-- COMMENT:${id}:end -->`, "u").exec(text);
    return { id, block: block[0], passage: between?.[1] };
  });
}

/** Every thread of the text is valid, under the passage expected for it, and the page shows exactly those. */
async function everyThreadValid(
  document: vscode.TextDocument,
  passages: readonly string[],
  step: string,
  ownLines = true,
): Promise<void> {
  const found = threadsIn(document.getText());
  // A start marker at the end of the line before the passage holds the block prefix (`- [ ] `, `> `) too.
  assert.deepEqual(
    found.map((one, index) => (one.passage?.endsWith(passages[index]!) ? passages[index] : one.passage)),
    passages,
    `${step}: each thread is between its markers`,
  );
  if (ownLines) {
    // The closing `-->` of a block ends its line, and its header opens one.
    const lines = document.getText().split(/\r?\n/u);
    assert.equal(lines.some((line) => /^-->./u.test(line) || /.<!-- COMMENT:[^:]+:thread/u.test(line)), false,
      `${step}: no marker shares its line with a thread block`);
  }
  await waitFor(`${step}: the page to show the ${passages.length} threads`, () => {
    const now = posted();
    return now.length === passages.length && found.every((one) => now.some((shown) => shown.id === one.id));
  });
  for (const shown of posted()) {
    assert.deepEqual([shown.source, shown.orphaned ?? false, shown.reason], ["document", false, undefined], `${step}: ${shown.id} is valid`);
  }
}

/** The text with the blocks of `ids` taken out: what an action on those threads must not touch. */
function without(text: string, ids: readonly string[]): string {
  let rest = text;
  for (const one of threadsIn(text)) if (ids.includes(one.id)) rest = rest.replace(one.block, "");
  return rest;
}

async function withDocument(
  eol: string,
  initial: (eol: string) => string,
  body: (document: vscode.TextDocument, original: string, filePath: string) => Promise<void>,
): Promise<void> {
  const extensionRoot = path.resolve(__dirname, "../../..");
  const directory = fs.mkdtempSync(path.join(extensionRoot, "test", "integration", "fixtures", "consecutive-comments-"));
  const filePath = path.join(directory, "review.md");
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.comments");
  const originalAuthor = settings.inspect<string>("authorName")?.globalValue;
  try {
    await settings.update("authorName", "Ada Reviewer", vscode.ConfigurationTarget.Global);
    const original = initial(eol);
    fs.writeFileSync(filePath, original);
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
    await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
    await vscode.commands.executeCommand(COMMAND_ID);
    await waitFor("the preview to be ready", () => {
      const preview = getActivePreviewForTests();
      return preview?.documentUri === document.uri.toString() && preview.phase === "ready" && preview.webviewReady;
    });
    await body(document, original, filePath);
  } finally {
    await settings.update("authorName", originalAuthor, vscode.ConfigurationTarget.Global);
    disposeActivePreviewForTests();
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

const DATE = "2026-12-03T13:00:00.000Z";
const block = (id: string, body: string, eol: string): string =>
  [`<!-- COMMENT:t_${id}:thread`, `<comment id="c_${id}" name="Ada" date="${DATE}">`, body, "</comment>", "-->"].join(eol);
const START = (id: string): string => `<!-- COMMENT:t_${id}:start -->`;
const END = (id: string): string => `<!-- COMMENT:t_${id}:end -->`;

/** The document of the reproduction, before the first comment. */
const review = (eol: string): string =>
  ["# Review", "", "- [ ] Check this item", "", "> Quoted words here.", "", "Last paragraph.", ""].join(eol);

/** A document damaged as the old placement wrote it: a thread block shares its line with the next start marker. */
const damaged = (eol: string): string => [
  "# Review",
  "",
  `- [ ] ${START("0000a001")}Check${END("0000a001")} this updated item`,
  "",
  `${block("0000a001", "First remark", eol)}${START("0000a002")}`,
  "",
  `> Quoted${END("0000a002")} words here.`,
  "",
  `${block("0000a002", "Second remark", eol)}${START("0000a003")}`,
  "",
  `Last${END("0000a003")} paragraph.`,
  "",
  block("0000a003", "Third remark", eol),
  "",
].join(eol);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-046#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S2
/**
 * A new comment never breaks the thread written before it (CR 652), played in the real editor with
 * the real preview: comment `Check`, edit the passage, reply, comment `Quoted` then `Last`, with
 * every thread valid and under its passage after each step; then reply, resolve and delete on the
 * first thread, and delete the rest, which gives the edited document back. Then a document already
 * damaged (a thread block sharing its line with the next start marker) is opened: nothing is
 * written by reading it, and its first thread takes a reply with nothing lost.
 */
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  for (const eol of ["\n", "\r\n"]) {
    const label = eol === "\n" ? "LF" : "CRLF";
    await withDocument(eol, review, async (document) => {
      const create = (inLine: string, text: string, selected: string, body: string) =>
        act(document, "previewCommentCreate", { selection: selectionOf(document, inLine, text, selected), body });

      await create("this item", "Check this item", "Check", "First remark");
      await everyThreadValid(document, ["Check"], `${label} step 1`);

      // The reader edits the passage next to the comment.
      const at = document.getText().indexOf("this item");
      const edit = new vscode.WorkspaceEdit();
      edit.replace(document.uri, new vscode.Range(document.positionAt(at), document.positionAt(at + "this item".length)), "this updated item");
      assert.equal(await vscode.workspace.applyEdit(edit), true);
      await everyThreadValid(document, ["Check"], `${label} after the edit`);

      const firstId = threadsIn(document.getText())[0]!.id;
      await act(document, "previewCommentReply", { threadId: firstId, body: "A reply" });
      await everyThreadValid(document, ["Check"], `${label} after the reply`);

      await create("words here", "Quoted words here.", "Quoted", "Second remark");
      await everyThreadValid(document, ["Check", "Quoted"], `${label} step 2`);

      await create("Last paragraph.", "Last paragraph.", "Last", "Third remark");
      await everyThreadValid(document, ["Check", "Quoted", "Last"], `${label} step 3`);
      const full = document.getText();
      const [first, second, third] = threadsIn(full).map((one) => one.id) as [string, string, string];

      // Reply, resolve and delete on the first thread leave the other two as they were.
      await act(document, "previewCommentReply", { threadId: first, body: "A late reply" });
      assert.match(threadsIn(document.getText())[0]!.block, /A reply[\s\S]*A late reply/u, `${label}: both replies are kept`);
      assert.equal(without(document.getText(), [first]), without(full, [first]), `${label}: a reply changes only its thread`);
      await everyThreadValid(document, ["Check", "Quoted", "Last"], `${label} reply on the first`);

      await act(document, "previewCommentResolve", { threadId: first, resolved: true });
      assert.equal(threadsIn(document.getText())[0]!.block.startsWith(`<!-- COMMENT:${first}:thread resolved`), true, `${label}: resolved`);
      assert.equal(without(document.getText(), [first]), without(full, [first]), `${label}: Resolve changes only its thread`);
      await everyThreadValid(document, ["Check", "Quoted", "Last"], `${label} resolve on the first`);

      await act(document, "previewCommentDelete", { threadId: first });
      assert.equal(document.getText().includes(first), false, `${label}: the first thread is gone`);
      await everyThreadValid(document, ["Quoted", "Last"], `${label} delete of the first`);
      assert.equal(threadsIn(document.getText()).map((one) => one.id).join(), [second, third].join());

      await act(document, "previewCommentDelete", { threadId: second });
      await act(document, "previewCommentDelete", { threadId: third });
      assert.equal(
        document.getText(),
        review(eol).replace("this item", "this updated item"),
        `${label}: deleting every thread gives back the document with the reader's own edit`,
      );
    });

    await withDocument(eol, damaged, async (document, original, filePath) => {
      await everyThreadValid(document, ["Check", "Quoted", "Last"], `${label} damaged document opened`, false);
      assert.equal(document.getText(), original, `${label}: reading changes nothing in the buffer`);
      assert.equal(document.isDirty, false, `${label}: the document is not dirty`);
      assert.equal(fs.readFileSync(filePath, "utf8"), original, `${label}: nothing is written to the file`);

      await act(document, "previewCommentReply", { threadId: "t_0000a001", body: "Answer on a recovered thread" });
      const replied = document.getText();
      const [one] = threadsIn(replied);
      assert.match(one!.block, /First remark[\s\S]*Answer on a recovered thread/u, `${label}: no message is lost`);
      assert.equal(without(replied, ["t_0000a001"]), without(original, ["t_0000a001"]), `${label}: the neighbours and the shared line are untouched`);
      await everyThreadValid(document, ["Check", "Quoted", "Last"], `${label} reply on the damaged first thread`, false);

      await act(document, "previewCommentResolve", { threadId: "t_0000a002", resolved: true });
      await act(document, "previewCommentDelete", { threadId: "t_0000a003" });
      await everyThreadValid(document, ["Check", "Quoted"], `${label} resolve and delete on the others`, false);
      assert.match(threadsIn(document.getText())[0]!.block, /First remark[\s\S]*Answer on a recovered thread/u);
    });
  }
}
