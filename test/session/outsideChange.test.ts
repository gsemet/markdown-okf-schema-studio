/** A change of the document made outside the open block editor (STAB-06): the block is followed, or the writer is told. */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { fixture, MARKDOWN, settle } from "./blockFixture";

const OPEN = { editId: "e1", line: 3, endLine: 3, originalText: "First paragraph.\n" };
const CONFLICT =
  "The source block changed outside the preview while it was being edited. Copy your text, then reopen the block.";
const START = MARKDOWN.indexOf("First paragraph.");
const END = START + "First paragraph.\n".length;

/** One change: at `offset` of the text before the event, `length` characters become `text`. */
type Change = [offset: number, length: number, text: string];

/** Opens the first block, then changes the document from outside, as VS Code reports one event. */
async function openThenChange(...changes: Change[]) {
  const run = fixture();
  await run.send("previewEditOpen", OPEN);
  // The first autosave, of the unchanged text, gives the host its edit of the block.
  await run.send("previewEditSave", { ...OPEN, editedText: OPEN.originalText, final: false });
  await settle();
  const edit = run.preview.edits.active!;
  assert.equal(edit.sourceStartOffset, START);
  Object.assign(run.manager.host, { editors: {} });
  run.manager.sourceAvailable = () => true;
  // The frontmatter and the render of the outside text are out of scope: the host only asks for them.
  Object.assign(run.manager.frontmatter, { refresh: () => undefined });
  Object.assign(run.manager.rendering, { refreshOpenDocument: () => Promise.resolve() });
  let text = run.document.getText();
  for (const [offset, length, inserted] of [...changes].sort((a, b) => b[0] - a[0])) {
    text = text.slice(0, offset) + inserted + text.slice(offset + length);
  }
  Reflect.set(run.document, "text", text);
  run.manager.events.onDocumentChanged({
    document: run.document,
    changes: changes.map(([start, length, inserted]) => ({ start, length, text: inserted, startLine: 0, endLine: 0 })),
  } as never);
  await settle();
  const errors = run.of("previewEditSource").filter((entry) => typeof entry.error === "string");
  return { run, edit, errors };
}

const FOLLOWED: Array<{ name: string; changes: Change[]; offset: number }> = [
  { name: "three characters inserted above the block", changes: [[0, 0, "ab\n"]], offset: START + 3 },
  { name: "a change at the end of the block", changes: [[END, 0, "more\n"]], offset: START },
  { name: "a change after the block", changes: [[END + 1, 6, "Third"]], offset: START },
  { name: "several changes of one event", changes: [[0, 0, "ab\n"], [2, 3, ""], [END + 1, 1, "s"]], offset: START },
];

for (const followed of FOLLOWED) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-135#S1
  test(`the open block is followed through ${followed.name}`, async () => {
    const { run, edit, errors } = await openThenChange(...followed.changes);
    assert.equal(run.preview.edits.active, edit, "the host edit goes on");
    assert.equal(edit.sourceStartOffset, followed.offset);
    assert.equal(run.preview.edits.lock.pageEditor, "e1", "the editor stays open");
    assert.deepEqual(errors, []);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-135#S2
test("a change inside the open block ends the host edit with the conflict and frees the lock", async () => {
  const { run, errors } = await openThenChange([START + 2, 1, "X"]);
  assert.deepEqual(errors.map((entry) => [entry.editId, entry.error]), [["e1", CONFLICT]]);
  assert.equal(run.preview.edits.active, undefined, "the host edit is released");
  assert.equal(run.preview.edits.lock.pageEditor, "e1", "the editor stays open with the typed text");
  await run.send("previewEditOpen", { editId: "e2", line: 5, endLine: 5, originalText: "Second paragraph.\n" });
  assert.equal(run.of("previewEditSource").filter((entry) => typeof entry.error === "string").length, 1,
    "the next open is not refused as busy");
  assert.equal(run.preview.edits.lock.pageEditor, "e2");
});
