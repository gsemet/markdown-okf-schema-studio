/**
 * A comment action edits the open document, and the text editor beside the preview scrolls to the
 * lines it writes (requirement REVIEW-048): the page must not follow that echo.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PairedEditor } from "../../src/host-api/textEditors";
import { createScrollState, OWN_EDIT_ECHO_MS, ScrollSyncController } from "../../src/session/features/scrollSync";
import { DOCUMENT_ID, DOCUMENT, SIDECAR, setup, sidecarOf, thread, type Setup } from "./commentHarness";

const marked = (id: string, text: string): string => `<!-- COMMENT:${id}:start -->${text}<!-- COMMENT:${id}:end -->`;
const IN_DOCUMENT = `Intro ${marked("t_1", "word")} end.\n\n<!-- COMMENT:t_1:thread\n<comment id="c_1" name="Bo" date="2026-12-01T10:00:00.000Z">\nfirst\n</comment>\n-->\n`;

/** A preview beside a text editor of its document, scroll sync on, and the sync controller. */
function beside(s: Setup): { preview: any; sync: ScrollSyncController; sourceScrolls: () => number; scrolled: () => void } {
  const preview = s.preview({
    scroll: createScrollState(),
    configuration: { showComments: true, scrollPreviewWithEditor: true, markEditorSelection: false },
  });
  const editor: PairedEditor = {
    document: { id: DOCUMENT_ID } as never,
    fsPath: DOCUMENT,
    firstVisibleLine: 7,
    isLineVisible: () => true,
    selectionLine: 7,
    column: 1,
    revealLine: () => undefined,
  };
  const manager: any = { host: { editors: { visible: () => [editor] }, logger: { error: () => undefined } }, sessions: () => new Set([preview]) };
  const sync = new ScrollSyncController(manager);
  /** Every call is a new visible range of the editor: the echo guard would take a repeated line for its own. */
  const scrolled = (): void => {
    (editor as { firstVisibleLine: number }).firstVisibleLine += 1;
    sync.syncEditorToPreview(editor);
  };
  const sourceScrolls = (): number => s.posted.filter((message) => message.type === "sourceScroll").length;
  return { preview, sync, sourceScrolls, scrolled };
}

/** Sends one comment action and reports the editor's scroll during the write and just after it settled. */
async function actionWithScrolls(
  s: Setup,
  type: string,
  message: Record<string, unknown>,
  side: ReturnType<typeof beside>,
): Promise<{ during: number; after: number; guardEnd: number | undefined }> {
  const applyEdits = s.store.applyEdits.bind(s.store);
  let during = 0;
  s.store.applyEdits = (...args) => {
    const before = side.sourceScrolls();
    side.scrolled();
    const result = applyEdits(...args);
    side.scrolled();
    during += side.sourceScrolls() - before;
    return result;
  };
  await s.send(type, message, side.preview);
  const before = side.sourceScrolls();
  side.scrolled();
  return { during, after: side.sourceScrolls() - before, guardEnd: side.preview.scroll.ownEditUntil };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S6
test("the page does not follow the editor's scroll caused by a comment action, in the document or from a comments file", async () => {
  const actions: Array<{ name: string; arrange: (s: Setup) => void; type: string; message: Record<string, unknown> }> = [
    { name: "reply in the document", arrange: (s) => { s.openDocument(IN_DOCUMENT); }, type: "previewCommentReply", message: { threadId: "t_1", body: "second" } },
    { name: "resolve in the document", arrange: (s) => { s.openDocument(IN_DOCUMENT); }, type: "previewCommentResolve", message: { threadId: "t_1", resolved: true } },
    {
      name: "first action on a comments-file thread (move)",
      arrange: (s) => {
        s.openDocument("# Title\n\nThe quick brown fox.\n");
        s.files.set(SIDECAR, sidecarOf("a.md", [thread("t_one", 3, "quick brown")]));
      },
      type: "previewCommentReply",
      message: { threadId: "t_one", body: "Reply" },
    },
  ];
  for (const action of actions) {
    const s = setup();
    action.arrange(s);
    const side = beside(s);
    const start = Date.now();
    const seen = await actionWithScrolls(s, action.type, action.message, side);
    assert.equal(s.store.applied.length, 1, `${action.name}: the document is edited ${JSON.stringify(s.posted.filter((m) => m.type === "previewCommentResult"))}`);
    assert.equal(seen.during, 0, `${action.name}: no sourceScroll during the write`);
    assert.equal(seen.after, 0, `${action.name}: no sourceScroll just after it settled`);
    assert.ok(
      Number.isFinite(seen.guardEnd) && seen.guardEnd! >= start + OWN_EDIT_ECHO_MS - 5 && seen.guardEnd! <= Date.now() + OWN_EDIT_ECHO_MS,
      `${action.name}: the guard ends ${OWN_EDIT_ECHO_MS} ms after the write settled`,
    );
    // Once the window is over, the editor's scroll reaches the page again.
    side.preview.scroll.ownEditUntil = Date.now() - 1;
    const before = side.sourceScrolls();
    side.scrolled();
    assert.equal(side.sourceScrolls() - before, 1, `${action.name}: a scroll after the window reaches the page`);
    s.controller.clear(side.preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S6
test("a comment action that writes nothing leaves the guard of the editor's scroll alone", async () => {
  const s = setup();
  s.openDocument(IN_DOCUMENT);
  const side = beside(s);
  await s.send("previewCommentReply", { threadId: "t_unknown", body: "x" }, side.preview);
  assert.equal(s.store.applied.length, 0);
  assert.equal(side.preview.scroll.ownEditUntil, undefined);
  const before = side.sourceScrolls();
  side.scrolled();
  assert.equal(side.sourceScrolls() - before, 1);
  s.controller.clear(side.preview);
});
