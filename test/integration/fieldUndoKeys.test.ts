import * as assert from "node:assert/strict";
import * as vscode from "vscode";

import { undoOneStep, type UndoStepDriver } from "../shared/undoSteps";
import {
  bufferText,
  caretToEnd,
  closeAllEditors,
  connectWorkbench,
  createFixture,
  findCurrentFrame,
  MOD,
  openSidePreview,
  openStudioEditor,
  press,
  setEditMode,
  typeText,
  waitFor,
  waitForEditor,
  waitForRender,
  withCurrentFrame,
} from "./realInput/harness";

const DOCUMENT = "---\ntitle: Field undo\nmetadata:\n  owner: Ada\n---\n\n# Field undo\n\nBody text.\n";
const FIELD = "[data-okf-frontmatter-editor] textarea";

/** The text and focus of the raw YAML box, or undefined when it is not the focused element. */
async function readField(page: Parameters<typeof findCurrentFrame>[0]): Promise<string | undefined> {
  const frame = await findCurrentFrame(page);
  if (frame === undefined) return undefined;
  return frame.evaluate((selector) => {
    const box = document.querySelector(selector);
    return box instanceof HTMLTextAreaElement && document.activeElement === box ? box.value : undefined;
  }, FIELD);
}

async function scenario(page: Parameters<typeof findCurrentFrame>[0], source: vscode.TextDocument): Promise<void> {
  const original = bufferText(source);
  await setEditMode(page, true);
  await withCurrentFrame(page, (frame) =>
    frame.locator('tr[data-okf-field="metadata"] [data-okf-edit-cell="value"]').click(),
  );
  await waitForEditor(page, FIELD);
  await caretToEnd(page);
  const base = await readField(page);
  assert.ok(base !== undefined, "the raw YAML box opens focused");
  await typeText(page, " abc");
  // A caret move closes the browser's typing command: the two chunks are two undo steps.
  await press(page, "ArrowLeft");
  await press(page, "ArrowRight");
  await typeText(page, " def");
  const typed = await readField(page);
  assert.ok(typed !== undefined && typed.length > base.length, "the typed text is in the box");

  const driver: UndoStepDriver = {
    pressUndo: () => press(page, MOD + "+z"),
    read: () => readField(page),
    waitFor: (description, predicate) => waitFor(description, predicate),
  };
  const afterOne = await undoOneStep(driver, typed);
  assert.ok(afterOne.length < typed.length, "the first undo removes the last chunk of the box");
  const afterTwo = await undoOneStep(driver, afterOne);
  assert.ok(afterTwo.length < afterOne.length, "the second undo removes the earlier chunk");

  await press(page, MOD + "+Shift+z");
  await waitFor("the redo to restore the earlier chunk", async () => (await readField(page)) === afterOne);

  assert.equal(bufferText(source), original, "the undo keys act on the field only; the document is untouched");
  await press(page, "Escape");
  await waitFor("Escape to close the raw YAML box", async () => {
    const frame = await findCurrentFrame(page);
    return frame !== undefined && (await frame.locator(FIELD).count()) === 0;
  });
  assert.equal(bufferText(source), original, "Escape saves nothing");
}

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
/**
 * CR 618: in the raw YAML box of the properties table, real Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z step
 * through the typing of the box in the side preview and in the custom editor, keep the focus in the
 * box and never undo the document.
 */
export async function run(): Promise<void> {
  const { browser, page } = await connectWorkbench();
  const fixture = createFixture("field-undo-keys", { "field.md": DOCUMENT });
  try {
    const uri = vscode.Uri.file(fixture.path("field.md"));
    const source = await vscode.workspace.openTextDocument(uri);
    await openSidePreview(source);
    await waitForRender(source);
    await scenario(page, source);
    await closeAllEditors();
    await openStudioEditor(uri);
    await waitForRender(source);
    await scenario(page, source);
  } finally {
    try {
      await setEditMode(page, false);
    } catch {
      // Best effort: a failure here must not hide the scenario's own result.
    }
    await closeAllEditors();
    fixture.dispose();
    await browser.close();
  }
}
