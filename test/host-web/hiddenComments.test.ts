/**
 * CR-720: the list of hidden comments of the web Studio, given at creation and changed later.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { pageText } from "../../src/core/preview/pageParts";
import { createWebStudio } from "../../src/host-web/webStudio";
import { PREVIEW_CONFIGURATION_SECTION } from "../../src/core/configuration/previewConfiguration";
import {
  fakeApp, fakeContainer, FakeFrame, settle, settleRender, startStudio, until, type StartedStudio,
} from "./harness";

// The paragraph has a marker on the line above it and one on the line below it.
const MARKDOWN = [
  "# Title", "", "<!-- markspec:begin -->", "A paragraph between.", "<!-- markspec:end -->",
  "<!-- markspec:end-list -->", "", "<!-- a note -->", "", "Second paragraph.", "",
].join("\n");
const EDIT = { editId: "e1", line: 4, endLine: 4, originalText: "A paragraph between.\n", editedText: "Changed.\n", final: true };
const LIST = ["markspec:"];

/** How many comments the page the reader sees has a chip for. */
const chipsOf = (started: StartedStudio): number =>
  pageText(started.internals.session.webview).match(/data-okf-comment-kind=/gu)?.length ?? 0;
const chips = (started: StartedStudio, wanted: number): Promise<void> =>
  until(started.frame, () => chipsOf(started) === wanted, `${wanted} chips (shown: ${chipsOf(started)})`);
/** What the page was given since the start: a loaded document or a content patch. */
const shows = (started: StartedStudio): number => started.frame.loads.length + started.frame.of("previewContentPatch").length;
const rendered = (started: StartedStudio): number => started.internals.session.probe.renderedStages;
/**
 * Does `ask`, then waits until the host's record of the page is that of a render made after it, so
 * that what is read next is not the page from before.
 */
async function newPage(started: StartedStudio, ask: () => void, holds: (page: string) => boolean = () => true): Promise<void> {
  await settleRender();
  const before = rendered(started);
  ask();
  await until(started.frame, () => rendered(started) > before && holds(pageText(started.internals.session.webview)), "a new page");
}
const moreWords = (page: string): boolean => page.includes("More words");
/** The page answers each content patch, as the real one does, so that the next render can patch it too. */
function answerPatches(started: StartedStudio): void {
  const post = started.frame.post.bind(started.frame);
  started.frame.post = (message: unknown): boolean => {
    const sent = post(message);
    const patch = message as { type?: string; documentId?: string; next?: Record<string, unknown> };
    if (sent && patch.type === "previewContentPatch") {
      setImmediate(() => started.frame.emit({ type: "previewContentPatchReceived", documentId: patch.documentId, ...patch.next }));
    }
    return sent;
  };
}

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S5
test("CR-720 C19: a Studio created with a list has no chip for its comments, and keeps the others", async () => {
  const listed = [...LIST];
  const started = await startStudio({ text: MARKDOWN, hiddenComments: listed });
  await chips(started, 1);
  listed.length = 0;
  await newPage(started, () => started.studio.setText(`${MARKDOWN}\nMore words.\n`), moreWords);
  assert.equal(chipsOf(started), 1, "the list holds after setText, whatever the application does with its array");
  await newPage(started, () => started.studio.refresh());
  assert.equal(chipsOf(started), 1);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S5
test("CR-720 C19: without a list or with an empty one every comment has its chip, and each Studio has its own", async () => {
  const none = await startStudio({ text: MARKDOWN });
  const empty = await startStudio({ text: MARKDOWN, hiddenComments: [] });
  const listed = await startStudio({ text: MARKDOWN, hiddenComments: LIST });
  await chips(none, 4);
  await chips(empty, 4);
  await chips(listed, 1);
  const settings = none.internals.host.settings.section(PREVIEW_CONFIGURATION_SECTION);
  assert.equal(settings.get("showComments", true), true);
  assert.equal(listed.internals.host.settings.section("other").get("hiddenComments", "default"), "default");
  assert.equal(listed.internals.host.settings.section(PREVIEW_CONFIGURATION_SECTION).get("maxContentWidth", "default"), "default");
  await Promise.all([none.studio.dispose(), empty.studio.dispose(), listed.studio.dispose()]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S4
test("CR-720 C20: createStudio refuses a list that is not a list of strings, before it reads anything", async () => {
  for (const hiddenComments of ["markspec:", ["markspec:", 1], {}]) {
    const app = fakeApp({ "a.md": "x" });
    const { container } = fakeContainer();
    const frame = new FakeFrame();
    await assert.rejects(
      async () => createWebStudio(container, {
        path: "a.md", text: "x", theme: "light", files: app.files, hiddenComments: hiddenComments as never,
        onChange: () => undefined, onOpen: () => undefined,
      }, { assets: () => Promise.resolve(""), frame }),
      { name: "TypeError", message: /hiddenComments/u },
    );
    assert.deepEqual(app.calls, { read: [], list: [], url: [], find: [] });
    assert.equal(frame.loads.length, 0);
  }
  const blank = await startStudio({ text: MARKDOWN, hiddenComments: ["", " "] });
  await chips(blank, 4);
  await blank.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S5
test("CR-720 C23: setHiddenComments changes the chips in place", async () => {
  const started = await startStudio({ text: MARKDOWN });
  const second = await startStudio({ text: MARKDOWN });
  answerPatches(started);
  await chips(started, 4);
  await settleRender();
  const loads = started.frame.loads.length;
  started.studio.setHiddenComments(LIST);
  await chips(started, 1);
  await settleRender();
  assert.equal(started.frame.loads.length, loads, "the page is not created again");
  started.studio.setHiddenComments(["a note"]);
  await chips(started, 3);
  const given = ["markspec:", "a note"];
  started.studio.setHiddenComments(given);
  await chips(started, 0);
  given.length = 0;
  await newPage(started, () => started.studio.refresh());
  assert.equal(chipsOf(started), 0, "a copy of the list is kept");
  await newPage(started, () => started.studio.setText(`${MARKDOWN}\nMore words.\n`), moreWords);
  assert.equal(chipsOf(started), 0, "the list holds after setText");
  await newPage(started, () => started.studio.setText(MARKDOWN), (page) => !moreWords(page));
  started.studio.setHiddenComments([]);
  await chips(started, 4);
  assert.deepEqual(started.changes, []);
  assert.equal(started.internals.document.getText(), MARKDOWN);
  assert.equal(started.frame.loads.length, loads, "the page was never created again");
  assert.equal(chipsOf(second), 4, "the second Studio keeps its own list");
  await Promise.all([started.studio.dispose(), second.studio.dispose()]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S5
test("CR-720 C23: the same list renders nothing, and undo, mode and theme stay", async () => {
  const started = await startStudio({ text: MARKDOWN, theme: "dark", mode: "limited", hiddenComments: LIST });
  await chips(started, 1);
  await settleRender();
  const before = { rendered: rendered(started), shows: shows(started) };
  started.studio.setHiddenComments([" markspec: ", ""]);
  await settleRender();
  assert.deepEqual({ rendered: rendered(started), shows: shows(started) }, before);
  started.studio.setHiddenComments([]);
  await chips(started, 4);
  assert.equal(started.internals.host.theme.kind, 2);
  await started.studio.setMode("readonly");
  started.studio.setHiddenComments(LIST);
  await chips(started, 1);
  assert.deepEqual(started.changes, []);
  await started.studio.dispose();

  const edited = await startStudio({ text: "one\n\n<!-- markspec:x -->\n" });
  await Promise.resolve(edited.internals.store.applyEdits(edited.internals.document, [{ start: 0, end: 3, text: "two" }]));
  assert.equal(edited.internals.document.getText(), "two\n\n<!-- markspec:x -->\n", "the edit changed the text");
  edited.studio.setHiddenComments(LIST);
  await chips(edited, 0);
  assert.ok(edited.internals.store.undo(edited.internals.document.id) !== false);
  assert.equal(edited.internals.document.getText(), "one\n\n<!-- markspec:x -->\n", "the undo history stays");
  await edited.studio.dispose();
});

async function openEditor(started: StartedStudio): Promise<void> {
  started.frame.send("previewEditOpen", { editId: EDIT.editId, line: EDIT.line, endLine: EDIT.endLine });
  await settle();
  assert.equal(started.internals.session.edits.lock.pageEditorOpen, true);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C24: a change of the list waits for the open editor, which closes with no change", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await chips(started, 4);
  await openEditor(started);
  const shown = shows(started);
  started.studio.setHiddenComments(LIST);
  await settleRender();
  assert.equal(shows(started), shown, "the editor keeps its text: the page is given nothing");
  assert.equal(chipsOf(started), 4);
  started.frame.send("previewEditClosed", { editId: "e1" });
  await chips(started, 1);
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C24: a change of the list waits for the open editor, whose block then changes", async () => {
  const started = await startStudio({ text: MARKDOWN });
  await openEditor(started);
  const shown = shows(started);
  started.studio.setHiddenComments(LIST);
  await settleRender();
  assert.equal(shows(started), shown);
  started.frame.send("previewEditSave", EDIT);
  await until(started.frame, () => started.changes.length === 1, "the saved block");
  await chips(started, 1);
  // Only the edited block differs: the hidden comments around it are still in the text.
  assert.equal(started.internals.document.getText(), MARKDOWN.replace(EDIT.originalText, EDIT.editedText));
  await started.studio.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S4
test("CR-720 C25: a value that is not valid is ignored, and after dispose a list does nothing", async () => {
  const started = await startStudio({ text: MARKDOWN, hiddenComments: LIST });
  await chips(started, 1);
  await settleRender();
  const before = { rendered: rendered(started), shows: shows(started) };
  for (const value of ["markspec:", ["a note", 3], undefined, null]) {
    assert.doesNotThrow(() => started.studio.setHiddenComments(value as never));
  }
  await settleRender();
  assert.deepEqual({ rendered: rendered(started), shows: shows(started) }, before);
  await newPage(started, () => started.studio.refresh());
  assert.equal(chipsOf(started), 1, "the previous list is kept");
  await started.studio.dispose();
  const after = shows(started);
  started.studio.setHiddenComments([]);
  await settleRender();
  assert.equal(shows(started), after);
});
