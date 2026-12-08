/**
 * Acceptance of the trust-security use case that starts in an untrusted workspace: the window runs
 * in Restricted Mode, with the repository as its workspace.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { withCleanup } from "../../shared/finallyCleanup";
import { getActivePreviewForTests } from "../extensionApi";
import {
  caretToEnd,
  currentPreviewFrame,
  MOD,
  press,
  setEditMode,
  typeText,
  waitForEditor,
  withCurrentFrame,
} from "../realInput/harness";
import { step } from "../stepWatchdog";
import { waitForFirstClickReady } from "../windowFocus";
import { prepareWorkbench, waitForState, withFixturePreview } from "./support";

export const windowKind: WindowKind = "restricted";

const TOGGLE = "[data-sphinx-preview-edit-toggle]";
const EDITOR = "[data-sphinx-preview-block-editor] textarea";

/**
 * Path "edit in an untrusted workspace": a preview is created for a document of an untrusted
 * workspace, the document is editable there, and the text typed in the preview is written to the
 * document and saved to its file.
 */
// @accepts_req StRS-MDOKFSTUDIO-TRUST-001#S1
async function editsInAnUntrustedWorkspace(page: Page): Promise<void> {
  const paragraph = "First line of the restricted note.";
  const typed = " Typed in Restricted Mode.";
  await withFixturePreview("trust-security", ["edit-restricted.md"], async (document) => {
    assert.ok(vscode.workspace.getWorkspaceFolder(document.uri), "the document is not in the untrusted workspace");
    assert.equal(getActivePreviewForTests()?.restrictedReads, true, "the preview does not have restricted reads");
    const expected = document.getText().replace(paragraph, `${paragraph}${typed}`);

    const toggle = (await currentPreviewFrame(page)).locator(TOGGLE);
    assert.equal(await toggle.count(), 1, "the page has no edit toggle");
    assert.equal(await toggle.getAttribute("aria-disabled"), null, "the edit toggle is disabled in Restricted Mode");
    // Notifications of the Restricted Mode window would cover the preview.
    await vscode.commands.executeCommand("notifications.clearAll");
    await waitForFirstClickReady(page);
    // What the host sees of the file from the typing on, printed when the path fails.
    const sequence: string[] = [];
    const ofDocument = (kind: string, changed: vscode.TextDocument, detail = ""): void => {
      if (changed.uri.toString() !== document.uri.toString()) return;
      sequence.push(`${kind}: version ${changed.version}, dirty ${changed.isDirty}${detail}`);
    };
    const listeners = [
      vscode.workspace.onDidChangeTextDocument((event) =>
        ofDocument("change", event.document, `, content changes ${event.contentChanges.length}`)),
      vscode.workspace.onDidSaveTextDocument((saved) => ofDocument("save", saved)),
    ];
    await withCleanup(async () => {
      try {
        await setEditMode(page, true);
        await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: paragraph }).click());
        const editing = await waitForEditor(page, EDITOR);
        assert.equal(await editing.locator(EDITOR).inputValue(), paragraph, "the editor does not hold the paragraph");

        await caretToEnd(page);
        await typeText(page, typed);
        sequence.push("save key pressed");
        await press(page, `${MOD}+s`);
        // The disk is part of the wait: the host can report the edited text as not dirty before VS Code
        // has marked it dirty, so before the save has written the file.
        const saved = await waitForState("the typed text to be written to the document and saved", () => ({
          dirty: document.isDirty,
          text: document.getText(),
          disk: fs.readFileSync(document.uri.fsPath, "utf8"),
        }), (state) => !state.dirty && state.text === expected && state.disk === expected);
        sequence.push(`wait passed: disk ${JSON.stringify(saved.disk)}`);
        assert.equal(fs.readFileSync(document.uri.fsPath, "utf8"), expected, "the file does not hold the edit");
      } catch (error) {
        throw new Error(`${String(error)}\nSeen (document.version ${document.version}):\n${sequence.join("\n")}`, { cause: error });
      }
    }, async () => {
      for (const listener of listeners) listener.dispose();
      // The next window starts with edit mode off.
      await setEditMode(page, false);
    }, "leave edit mode");
  });
}

export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, false, "this acceptance file runs in a Restricted Mode window");
  const { browser, page } = await prepareWorkbench();
  try {
    await step("trust-001-s1-restricted-edit", () => editsInAnUntrustedWorkspace(page));
  } finally {
    await browser.close();
  }
}
