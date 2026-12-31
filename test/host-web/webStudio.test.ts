/**
 * The web Studio (CR 596) over fakes: the application's text in and out, the text it sets from
 * outside, the instance's life (theme, mode, refresh, dispose), the keys it takes and hands back,
 * and the mode gate of the session over this host.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { COMMENT_PASSAGE_CHANGED_ALERT } from "../../src/core/protocol/commentMessages";
import { DISPOSE_FLUSH_FAILED, RELOAD_LABEL, SET_TEXT_CONFLICT } from "../../src/host-web/webStudio";
import { bootContextOf, fakeApp, settle, settleRender, startStudio, until, type StartedStudio } from "./harness";

const MARKDOWN = "# Title\n\n- [ ] task\n\nSecond paragraph.\n";
const EDIT_SAVE = { editId: "e1", line: 5, endLine: 5, originalText: "Second paragraph.\n", editedText: "Changed.\n", final: true };
const KEY = { key: "k", code: "KeyK", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

const textOf = (started: StartedStudio): string => started.internals.document.getText();
/** The page opens the editor of the last paragraph of MARKDOWN. */
async function openEditor(started: StartedStudio): Promise<void> {
  started.frame.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await settle();
  assert.equal(started.internals.session.edits.lock.pageEditorOpen, true);
}
const edit = (started: StartedStudio, start: number, end: number, text: string): Promise<boolean> =>
  Promise.resolve(started.internals.store.applyEdits(started.internals.document, [{ start, end, text }]));

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S2
test("the Studio shows the document it was given, with the identity of its render, and calls nothing", async () => {
  const started = await startStudio({ text: MARKDOWN });
  assert.ok(started.frame.loads.length >= 1);
  const context = bootContextOf(started.frame.html) as Record<string, unknown>;
  assert.equal(context.documentId, "file:///project/doc.md");
  assert.match(started.frame.html, /Second paragraph/u, "the page holds the rendered document");
  assert.deepEqual(started.changes, [], "a document shown is not a change");
  assert.deepEqual(started.opened, []);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S3
test("onChange is given the whole text after each change the Studio makes, undo and redo included, once each", async () => {
  const started = await startStudio({ text: "one\n" });
  await edit(started, 0, 3, "two");
  assert.deepEqual(started.changes, ["two\n"]);
  await edit(started, 0, 3, "three");
  assert.deepEqual(started.changes, ["two\n", "three\n"]);
  started.internals.store.undo(started.internals.document.id);
  started.internals.store.redo(started.internals.document.id);
  assert.deepEqual(started.changes, ["two\n", "three\n", "two\n", "three\n"]);
  await started.studio.dispose();
  assert.equal(started.changes.length, 4, "nothing more is emitted when the instance is disposed with nothing pending");
});

test("an onChange that throws is logged and does not break the Studio", async () => {
  const errors: string[] = [];
  const started = await startStudio({
    text: "one\n",
    onChange: () => { throw new Error("boom"); },
    logger: { error: (message) => { errors.push(message); }, warn: () => undefined, info: () => undefined },
  });
  await edit(started, 0, 3, "two");
  assert.deepEqual(errors, ["onChange threw."]);
  assert.equal(textOf(started), "two\n");
  await edit(started, 0, 3, "six");
  assert.equal(textOf(started), "six\n");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S1
test("setText with the text the document already has changes nothing and renders nothing", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const posted = started.frame.posted.length;
  const loads = started.frame.loads.length;
  started.studio.setText(MARKDOWN);
  await settle();
  assert.equal(started.frame.posted.length, posted);
  assert.equal(started.frame.loads.length, loads);
  assert.deepEqual(started.changes, []);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S2
test("setText with a new text replaces the document silently, clears the undo history and shows the new text", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await edit(started, 0, 1, "!");
  assert.equal(started.changes.length, 1);
  assert.equal(started.internals.store.history(started.internals.document.id).undo, 1);
  const before = started.frame.posted.length + started.frame.loads.length;
  started.studio.setText("# Other title\n\nNew words.\n");
  await until(started.frame, () => started.frame.html.includes("New words")
    || started.frame.posted.some((message) => JSON.stringify(message).includes("New words")), "the render of the new text");
  assert.equal(textOf(started), "# Other title\n\nNew words.\n");
  assert.equal(started.changes.length, 1, "onChange is never called for a setText");
  assert.deepEqual(started.internals.store.history(started.internals.document.id), { undo: 0, redo: 0 });
  assert.ok(started.frame.posted.length + started.frame.loads.length > before, "the page is given the new render");
  assert.ok(started.frame.html.includes("New words") || started.frame.posted.some((message) => JSON.stringify(message).includes("New words")));
  started.studio.setText("# Other title\n\nNew words.\n");
  assert.deepEqual(started.changes.length, 1);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S3
test("setText that reaches the block being edited is held, the reader is told, and the document keeps its text", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await openEditor(started);
  started.studio.setText("# Title\n\n- [ ] task\n\nOutside change.\n");
  await settle();
  assert.equal(textOf(started), MARKDOWN, "the edit being typed is not overwritten");
  const notices = started.frame.of("previewNotice");
  assert.equal(notices.length, 1);
  assert.equal(notices[0]!.message, SET_TEXT_CONFLICT);
  assert.deepEqual(notices[0]!.actions, [RELOAD_LABEL]);
  assert.deepEqual(started.changes, []);
  // Declining the notice keeps the edit and the text.
  started.frame.send("previewNoticeAnswer", { noticeId: notices[0]!.noticeId });
  await settle();
  assert.equal(textOf(started), MARKDOWN);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S4
test("answering Reload applies the held text and closes the edit; a later setText replaces what was held", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await openEditor(started);
  started.studio.setText("# Title\n\n- [ ] task\n\nOutside change.\n");
  await settle();
  const notice = started.frame.of("previewNotice")[0]!;
  started.frame.send("previewNoticeAnswer", { noticeId: notice.noticeId, action: RELOAD_LABEL });
  await settle();
  assert.equal(textOf(started), "# Title\n\n- [ ] task\n\nOutside change.\n");
  assert.deepEqual(started.changes, [], "the application's own text is not told back");
  await started.studio.dispose();

  const second = await startStudio({ text: MARKDOWN });
  await openEditor(second);
  second.studio.setText("# Title\n\n- [ ] task\n\nFirst held.\n");
  await settle();
  const held = second.frame.of("previewNotice")[0]!;
  second.studio.setText(MARKDOWN);
  await settle();
  second.frame.send("previewNoticeAnswer", { noticeId: held.noticeId, action: RELOAD_LABEL });
  await settle();
  assert.equal(textOf(second), MARKDOWN, "a text replaced by a newer setText is not applied by the old notice");
  await second.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S3
test("a conflict notice no page could show is offered again when a page is ready: the held text can still be reloaded", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await openEditor(started);
  const outside = "# Title\n\n- [ ] task\n\nOutside change.\n";
  started.frame.hasPage = false;
  started.studio.setText(outside);
  await settle();
  assert.equal(started.frame.of("previewNotice").length, 0, "no page was there to show it");
  assert.equal(textOf(started), MARKDOWN);
  started.frame.hasPage = true;
  started.frame.send("previewReady", { blockEditOpen: true });
  await settle();
  const notices = started.frame.of("previewNotice");
  assert.equal(notices.length, 1, "the notice is offered again");
  assert.deepEqual(notices[0]!.actions, [RELOAD_LABEL]);
  started.frame.send("previewNoticeAnswer", { noticeId: notices[0]!.noticeId, action: RELOAD_LABEL });
  await settle();
  assert.equal(textOf(started), outside, "the held text is reloaded");
  // A notice the reader closed is not offered again by the next render.
  const second = await startStudio({ text: MARKDOWN });
  await openEditor(second);
  second.studio.setText(outside);
  await settle();
  second.frame.send("previewNoticeAnswer", { noticeId: second.frame.of("previewNotice")[0]!.noticeId });
  await settle();
  second.frame.send("previewReady", { blockEditOpen: true });
  await settle();
  assert.equal(second.frame.of("previewNotice").length, 1);
  await started.studio.dispose();
  await second.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S1
test("refresh reads the application's files again and renders again", async () => {
  const app = fakeApp({ "doc.md": MARKDOWN, "pics/x.png": "" });
  const started = await startStudio({ text: MARKDOWN, app });
  const listed = app.calls.list.length;
  await started.internals.files.readDirectory("/project/pics");
  await started.internals.files.readDirectory("/project/pics");
  assert.equal(app.calls.list.length, listed + 1, "answers are cached until refresh");
  const renders = (): number => started.frame.loads.length + started.frame.of("previewContentPatch").length;
  const shown = renders();
  started.studio.refresh();
  await until(started.frame, () => renders() > shown, "the render that follows the refresh");
  const afterRefresh = app.calls.list.length;
  await started.internals.files.readDirectory("/project/pics");
  await started.internals.files.readDirectory("/project/pics");
  assert.ok(afterRefresh >= listed + 1 && app.calls.list.length <= afterRefresh + 1, "refresh forgets what was read: asked again once, then cached");
  assert.ok(app.calls.list.slice(listed + 1).includes("pics"), "the folder is asked again after refresh");
  assert.ok(started.frame.of("previewContentPatch").length > 0 || started.frame.loads.length > 3, "the page is given a new render");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S1
test("refresh tells the page to read the files its PlantUML diagrams include again", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const told = () => started.frame.of("previewPlantUmlIncludesChanged");
  assert.equal(told().length, 0);
  started.studio.refresh();
  await until(started.frame, () => told().length > 0, "the message that has the diagrams drawn again");
  assert.deepEqual(told().map((message) => message.documentId), [started.internals.document.id]);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S2
// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S4
test("setTheme tells the page the new theme kind, and an unknown theme is ignored", async () => {
  const started = await startStudio({ text: MARKDOWN, theme: "light" });
  started.frame.posted.length = 0;
  started.studio.setTheme("dark");
  await settle();
  const changed = started.frame.of("themeChanged");
  assert.equal(changed.length, 1);
  assert.equal(changed[0]!.themeKind, 2);
  started.studio.setTheme("light");
  await settle();
  assert.equal(started.frame.of("themeChanged").pop()!.themeKind, 1);
  const count = started.frame.of("themeChanged").length;
  started.studio.setTheme("blue" as never);
  await settle();
  assert.equal(started.frame.of("themeChanged").length, count);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S3
test("setMode reaches the page as previewMode, and what is being typed is written first when editing is taken away", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const mark = started.frame.posted.length;
  await started.studio.setMode("readonly");
  const after = started.frame.posted.slice(mark).map((message) => message.type);
  assert.deepEqual(after.filter((type) => ["previewSaveCommand", "previewFlushEdit", "previewMode"].includes(type)), ["previewSaveCommand", "previewFlushEdit", "previewMode"]);
  assert.equal(started.frame.of("previewMode").pop()!.mode, "readonly");
  assert.equal(started.internals.session.mode, "readonly");
  await started.studio.setMode("readwrite");
  assert.equal(started.frame.of("previewMode").pop()!.mode, "readwrite");
  assert.equal(started.frame.of("previewSaveCommand").length, 1, "nothing is flushed when editing is given");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S4
test("an unknown mode is refused with a TypeError and the mode stays", async () => {
  const started = await startStudio({ text: MARKDOWN, mode: "limited" });
  await assert.rejects(async () => started.studio.setMode("admin" as never), TypeError);
  assert.equal(started.internals.session.mode, "limited");
  assert.equal(started.frame.of("previewMode").length, 0);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S1
test("dispose writes what was typed, emits it once, removes the frame and the listeners and leaves nothing behind", async () => {
  const started = await startStudio({ text: MARKDOWN });
  let flushed = 0;
  const flush = started.internals.manager.edits.flushSession.bind(started.internals.manager.edits);
  started.internals.manager.edits.flushSession = async (session) => {
    flushed += 1;
    // The text typed in the open block reaches the document while the instance flushes.
    await edit(started, 0, 1, "!");
    return flush(session);
  };
  await started.studio.dispose();
  assert.equal(flushed, 1);
  assert.deepEqual(started.changes, ["!" + MARKDOWN.slice(1)], "the typed text is emitted once");
  assert.equal(started.frame.removed, true);
  assert.equal(started.frame.listeners.size, 0);
  assert.equal(started.internals.session.disposed, true);
  await edit(started, 0, 1, "?");
  assert.equal(started.changes.length, 1, "nothing is emitted after dispose");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S2
test("a flush that fails rejects dispose, keeps the instance usable and lets dispose be asked again", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const real = started.internals.manager.edits.flushSession.bind(started.internals.manager.edits);
  started.internals.manager.edits.flushSession = () => Promise.resolve(false);
  await assert.rejects(async () => started.studio.dispose(), { message: DISPOSE_FLUSH_FAILED });
  assert.equal(started.frame.removed, false);
  assert.equal(started.internals.session.disposed, false);
  started.studio.setText("# Title\n\nStill alive.\n");
  await settle();
  assert.equal(textOf(started), "# Title\n\nStill alive.\n");
  started.internals.manager.edits.flushSession = real;
  await started.studio.dispose();
  assert.equal(started.frame.removed, true);
});

test("a page that never answers the flush makes dispose reject after the bound, not hang", async () => {
  const started = await startStudio({ text: MARKDOWN });
  started.frame.answersFlush = false;
  await assert.rejects(async () => started.studio.dispose(), { message: DISPOSE_FLUSH_FAILED });
  assert.equal(started.frame.removed, false);
  started.frame.answersFlush = true;
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S3
test("dispose asked twice at once is one disposal, and every call after it does nothing", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const first = started.studio.dispose();
  const second = started.studio.dispose();
  assert.equal(first, second, "the same promise");
  await first;
  assert.equal(await started.studio.dispose(), undefined);
  const posted = started.frame.posted.length;
  started.studio.setText("# Else\n");
  started.studio.setTheme("dark");
  started.studio.refresh();
  await started.studio.setMode("readonly");
  await settle();
  assert.equal(started.frame.posted.length, posted);
  assert.equal(textOf(started), MARKDOWN);
  assert.deepEqual(started.changes, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S4
test("a new Studio follows a disposed one in the same container and shows its document", async () => {
  const one = await startStudio({ text: MARKDOWN });
  await one.studio.dispose();
  const two = await startStudio({ text: "# Second\n\nAnother document.\n", path: "second.md" });
  assert.match(two.frame.html, /Another document/u);
  assert.equal((bootContextOf(two.frame.html) as Record<string, unknown>).documentId, "file:///project/second.md");
  await edit(two, 0, 1, "!");
  assert.equal(two.changes.length, 1);
  assert.deepEqual(one.changes, []);
  await two.studio.dispose();
});

test("two Studios on one page do not hear each other: a flush reaches the page of its own instance", async () => {
  const one = await startStudio({ text: MARKDOWN });
  const two = await startStudio({ text: MARKDOWN, path: "other.md" });
  two.frame.posted.length = 0;
  const savedOne = one.frame.of("previewSaveCommand").length;
  await one.internals.manager.edits.flushSession(one.internals.session);
  assert.equal(one.frame.of("previewSaveCommand").length, savedOne + 1);
  assert.equal(two.frame.of("previewSaveCommand").length, 0);
  await one.studio.dispose();
  await two.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S1
test("a key the Studio does not take is handed back to the container as a new keydown, never prevented", async () => {
  const started = await startStudio({ text: MARKDOWN });
  started.frame.send("previewKeyDown", { ...KEY, ctrlKey: true, shiftKey: true });
  await settle();
  assert.deepEqual(started.keys, [{ type: "keydown", init: { key: "k", code: "KeyK", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, bubbles: true } }]);
  started.frame.send("previewKeyDown", { ...KEY, key: "F5", code: "F5" });
  await settle();
  assert.equal(started.keys.length, 2);
  assert.equal(started.keys[1]!.init.key, "F5");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S2
test("the save key writes what is being typed first, emits it, and then is handed back", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const flush = started.internals.manager.edits.flushSession.bind(started.internals.manager.edits);
  let keysAtFlush = -1;
  started.internals.manager.edits.flushSession = async (session) => {
    keysAtFlush = started.keys.length;
    await edit(started, 0, 1, "!");
    return flush(session);
  };
  started.frame.send("previewKeyDown", { ...KEY, key: "s", code: "KeyS", ctrlKey: true });
  await settle();
  assert.equal(keysAtFlush, 0, "the key was not handed back before the flush");
  assert.deepEqual(started.changes, ["!" + MARKDOWN.slice(1)]);
  assert.equal(started.keys.length, 1);
  assert.equal(started.keys[0]!.init.key, "s");
  started.frame.send("previewKeyDown", { ...KEY, key: "S", code: "KeyS", metaKey: true });
  await settle();
  assert.equal(started.keys.length, 2, "Cmd+S too");
  started.internals.manager.edits.flushSession = () => Promise.reject(new Error("no page"));
  started.frame.send("previewKeyDown", { ...KEY, key: "s", code: "KeyS", ctrlKey: true });
  await settle();
  assert.equal(started.keys.length, 3, "a flush that fails does not swallow the key");
  started.internals.manager.edits.flushSession = flush;
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S3
test("a key of another document is ignored", async () => {
  const started = await startStudio({ text: MARKDOWN });
  started.frame.send("previewKeyDown", { ...KEY, documentId: "file:///project/elsewhere.md", ctrlKey: true });
  started.frame.send("previewKeyDown", { ...KEY, documentId: "file:///project/elsewhere.md", key: "z", code: "KeyZ", ctrlKey: true });
  await settle();
  assert.deepEqual(started.keys, []);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-007#S6
test("Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z and Cmd+Shift+Z undo and redo the Studio's own history and are not handed back", async () => {
  const started = await startStudio({ text: "one\n" });
  const id = started.internals.document.id;
  await edit(started, 0, 3, "two");
  await edit(started, 0, 3, "three");
  started.frame.send("previewKeyDown", { ...KEY, key: "z", code: "KeyZ", ctrlKey: true });
  assert.equal(textOf(started), "two\n");
  started.frame.send("previewKeyDown", { ...KEY, key: "z", code: "KeyZ", ctrlKey: true });
  assert.equal(textOf(started), "one\n");
  started.frame.send("previewKeyDown", { ...KEY, key: "z", code: "KeyZ", ctrlKey: true });
  assert.equal(textOf(started), "one\n", "nothing left to undo: the key is still taken");
  started.frame.send("previewKeyDown", { ...KEY, key: "y", code: "KeyY", ctrlKey: true });
  assert.equal(textOf(started), "two\n");
  started.frame.send("previewKeyDown", { ...KEY, key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true });
  assert.equal(textOf(started), "three\n");
  started.frame.send("previewKeyDown", { ...KEY, key: "z", code: "KeyZ", metaKey: true });
  started.frame.send("previewKeyDown", { ...KEY, key: "Z", code: "KeyZ", metaKey: true, shiftKey: true });
  assert.equal(textOf(started), "three\n");
  await settle();
  assert.deepEqual(started.keys, [], "none of these keys is handed back");
  assert.deepEqual(started.internals.store.history(id), { undo: 2, redo: 0 });
  assert.deepEqual(started.changes, ["two\n", "three\n", "two\n", "one\n", "two\n", "three\n", "two\n", "three\n"]);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-007#S6
test("in read-only mode the undo keys do nothing, and are not handed back either", async () => {
  const started = await startStudio({ text: "one\n", mode: "readonly" });
  await edit(started, 0, 3, "two");
  started.frame.send("previewKeyDown", { ...KEY, key: "z", code: "KeyZ", ctrlKey: true });
  started.frame.send("previewKeyDown", { ...KEY, key: "y", code: "KeyY", ctrlKey: true });
  await settle();
  assert.equal(textOf(started), "two\n");
  assert.deepEqual(started.keys, []);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S2
test("a limited Studio refuses an edit message of its page and keeps the document, and the reading writes stay", async () => {
  const started = await startStudio({ text: MARKDOWN, mode: "limited" });
  started.frame.send("previewEditSave", EDIT_SAVE);
  await settle();
  assert.equal(textOf(started), MARKDOWN);
  assert.deepEqual(started.changes, []);
  assert.ok(started.frame.of("previewEditSource").length > 0, "the page is answered");
  started.frame.send("previewCheckboxToggle", { editId: "t1", line: 3, endLine: 3, column: 2, checked: true });
  await settle();
  assert.match(textOf(started), /- \[x\] task/u);
  assert.equal(started.changes.length, 1, "the checkbox is a change the application is told");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S3
test("a read-write Studio applies an edit message of its page, and changing the mode first flushes the page", async () => {
  const started = await startStudio({ text: MARKDOWN });
  started.frame.send("previewEditSave", EDIT_SAVE);
  await settle();
  assert.match(textOf(started), /Changed\./u);
  assert.equal(started.changes.length, 1);
  const mark = started.frame.posted.length;
  await started.studio.setMode("limited");
  const sent = started.frame.posted.slice(mark).map((message) => message.type);
  assert.ok(sent.indexOf("previewSaveCommand") < sent.indexOf("previewMode"), sent.join(","));
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-016#S6
test("CR-600: a page that acknowledges a patch and reports ready after more than 2 s keeps its document", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const loads = started.frame.loads.length;
  await edit(started, 0, 7, "# Slower");
  await until(started.frame, () => started.frame.of("previewContentPatch").length > 0, "the content patch");
  const patch = started.frame.of("previewContentPatch").at(-1);
  assert.ok(patch, "the change reaches the page as a content patch");
  assert.equal(started.frame.loads.length, loads, "patched, not reloaded");
  started.frame.emit({ type: "previewContentPatchReceived", documentId: patch.documentId, ...patch.next });
  await new Promise<void>((resolve) => setTimeout(resolve, 2_300));
  assert.equal(started.frame.loads.length, loads, "no reload after the 2 s of the delivery wait");
  started.frame.emit({ type: "previewReady", documentId: patch.documentId, ...patch.next, blockEditOpen: false });
  await settle();
  assert.equal(started.frame.loads.length, loads, "no reload after the late ready report");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("CR-602: a reply in read-write mode adds no render and no load: the page is told what moved and answers", async () => {
  const block = serializeThreadBlock("t_1", false, [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "first" }], "\n");
  const text = `# Title\n\nA ${markerText("t_1", "start")}passage${markerText("t_1", "end")} here.\n\n${block}\n\nAfter the thread.\n`;
  const started = await startStudio({ text });
  const loads = started.frame.loads.length;
  const rendered = started.internals.session.probe.renderedStages;
  started.frame.send("previewCommentReply", { threadId: "t_1", body: "second" });
  await until(started.frame, () => started.frame.of("previewThreadChange").length > 0, "the thread update");
  await settleRender();
  const changes = started.frame.of("previewThreadChange");
  assert.equal(changes.length, 1, `the page is told one update: ${JSON.stringify(started.frame.posted.map((message) => [message.type, message.ok, message.reason]))}`);
  assert.equal(started.frame.of("previewContentPatch").length, 0, "no content patch");
  assert.equal(started.frame.loads.length, loads, "no load");
  assert.equal(started.internals.session.probe.renderedStages, rendered, "no render");
  assert.match(textOf(started), /second/u, "the reply is in the document the application is given");
  assert.equal(started.changes.length, 1, "the application is told the change once");
  assert.equal(changes[0]!.threads[0].comments.length, 2, "the update carries the thread with the reply");
  started.frame.send("previewThreadChangeApplied", { newRevision: changes[0]!.newRevision });
  await until(started.frame, () => started.internals.session.probe.threadChanges > 0, "the applied thread change");
  await settleRender();
  assert.equal(started.internals.session.probe.threadChanges, 1);
  assert.equal(started.frame.of("previewContentPatch").length, 0);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-026#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-026#S2
test("CR-645: a comment on frames of an image the application gives an https address for is saved, and its frames can be changed", async () => {
  const frames = [{ x: 64, y: 702, width: 260.25, height: 88 }];
  const app = fakeApp({ "doc.md": "Look at ![A](a.png) here.\n", "a.png": "PNG" });
  app.urls.set("a.png", () => "https://cdn.test/a.png?sig=1");
  const started = await startStudio({ text: "Look at ![A](a.png) here.\n", app, mode: "readwrite" });
  const src = "https://cdn.test/a.png?sig=1";
  started.frame.send("previewCommentCreate", {
    selection: { kind: "block", line: 1, endLine: 1 }, body: "Align these.",
    target: { kind: "image", image: 1, line: 1, endLine: 1, src, width: 1600, height: 900, frames },
  });
  const results = (): unknown[] => started.frame.of("previewCommentResult").map((message) => [message.ok, message.reason]);
  await until(started.frame, () => results().length > 0, "the answer to the create");
  assert.deepEqual(results(), [[true, undefined]], "the create is accepted, not answered 'The document changed meanwhile'");
  const created = textOf(started);
  assert.match(created, /<target kind="image" image="1" src="a\.png">/u, created);
  assert.deepEqual(started.changes, [created], "the application is given the text with the comment");
  const threadId = /COMMENT:(t_\w+):start/u.exec(created)![1]!;
  const retargeted = [...frames, { x: 0, y: 0, width: 8, height: 8.5 }];
  started.frame.send("previewCommentRetarget", {
    threadId, revision: started.internals.document.revision,
    target: { kind: "image", image: 1, src, width: 1600, height: 900, frames: retargeted },
  });
  await until(started.frame, () => results().length > 1, "the answer to the retarget");
  assert.deepEqual(results(), [[true, undefined], [true, undefined]], "the retarget is accepted too");
  const changed = textOf(started);
  assert.match(changed, /<frame x="0" y="0" width="8" height="8\.5"\/>/u, changed);
  assert.equal(started.changes.length, 2, "the new frames are given to the application");
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
test("CR-671: a comment box open when the application calls setText follows its passage, or keeps the text of a changed one", async () => {
  const written = "# Title\n\nFirst.\n\nSecond paragraph.\n";
  const added = "# Title\n\nAdded by the application.\n\nFirst.\n\nSecond paragraph.\n";
  for (const [outside, expected] of [
    [added, [true, undefined]],
    [added.replace("Second paragraph.", "Rewritten."), [false, COMMENT_PASSAGE_CHANGED_ALERT]],
  ] as const) {
    const started = await startStudio({ text: written, mode: "readwrite" });
    const opened = started.frame.identity();
    started.frame.send("previewCommentBoxOpen", { boxId: "b1" });
    await settle();
    started.studio.setText(outside);
    await until(started.frame, () => started.frame.of("previewContentPatch").length > 0, "the content patch of the new text");
    // The page takes the content patch of the new text.
    const patch = started.frame.of("previewContentPatch").at(-1)!;
    started.frame.emit({ type: "previewContentPatchReceived", documentId: patch.documentId, ...patch.next });
    started.frame.emit({ type: "previewReady", documentId: patch.documentId, ...patch.next, blockEditOpen: false });
    await settle();
    // Save carries the render the passage was selected on, from the render the page shows.
    started.frame.emit({
      type: "previewCommentCreate", ...opened, requestId: patch.next.requestId,
      boxId: "b1", selection: { kind: "block", line: 5, endLine: 5 }, body: "Why?",
    });
    await until(started.frame, () => started.frame.of("previewCommentResult").length > 0, "the answer to the create");

    assert.deepEqual(started.frame.of("previewCommentResult").map((message) => [message.ok, message.reason]), [expected]);
    if (expected[0]) {
      assert.match(textOf(started), /^<!-- COMMENT:(t_\w+):start -->\n+Second paragraph\.\n+<!-- COMMENT:\1:end -->$/mu);
      assert.deepEqual(started.changes, [textOf(started)], "the application is given the text with the comment, once");
      started.internals.store.undo(started.internals.document.id);
    } else {
      assert.deepEqual(started.changes, []);
    }
    assert.equal(textOf(started), outside, "what the application set is kept byte for byte");
    await started.studio.dispose();
  }
});
