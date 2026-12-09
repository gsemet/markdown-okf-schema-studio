import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { type Page } from "playwright-core";

import {
  getActivePreviewForTests,
  getActivePreviewPanelForTests,
  holdLinkEnrichmentForTests,
} from "../extensionApi";
import {
  closeAllEditors,
  createFixture,
  type Evidence,
  openSidePreview,
  waitFor,
  waitForRender,
  withCurrentFrame,
  writeSchema,
} from "./harness";

const NOTE_SCHEMA = [
  "type: object",
  "properties:",
  "  type:",
  "    const: note",
  "  related:",
  "    type: string",
  "    x-okf-link:",
  "      resolution: document-relative",
  "      syntax: plain",
  "required: [type]",
  "",
].join("\n");

const NOTE = ["---", "type: note", "related: references/target.md", "---", "# Note", "", "Body.", ""].join("\n");
const TARGET = ["---", "description: Target description", "---", "# Target", "", "Target body.", ""].join("\n");

const PENDING_LINK = "[data-okf-field=\"related\"] a[data-okf-link-status=\"pending\"]";
const VALID_LINK = "[data-okf-field=\"related\"] [data-okf-link-status=\"valid\"]";

async function withHeldLink(
  prefix: string,
  scenario: (note: vscode.TextDocument, targetUri: vscode.Uri, directory: string) => Promise<void>,
): Promise<void> {
  const fixture = createFixture(prefix, { "note.md": NOTE, "references/target.md": TARGET });
  try {
    writeSchema(fixture.directory, "note", NOTE_SCHEMA);
    const note = await vscode.workspace.openTextDocument(vscode.Uri.file(fixture.path("note.md")));
    const targetUri = vscode.Uri.file(fixture.path("references/target.md"));
    try {
      await openSidePreview(note);
      // Held before the 150 ms enrichment debounce of the first render runs: the link stays pending.
      holdLinkEnrichmentForTests(true);
      await waitForRender(note);
      await scenario(note, targetUri, fixture.directory);
    } finally {
      try {
        holdLinkEnrichmentForTests(false);
      } catch {
        // Best effort: the preview may already be gone; the scenario's own result matters.
      }
      await closeAllEditors();
    }
  } finally {
    fixture.dispose();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-073#S7
/**
 * CR 581: a real click on a frontmatter link whose resolution is still pending opens its target.
 */
export async function scenarioPendingLinkClickFollows(page: Page, _evidence: Evidence): Promise<void> {
  await withHeldLink("realinput-cr581a", async (_note, targetUri) => {
    await withCurrentFrame(page, async (frame) => {
      await frame.locator(PENDING_LINK).waitFor({ state: "attached" });
      await frame.locator(PENDING_LINK).click();
    });
    await waitFor("the preview to show the target of the pending link", () => {
      const preview = getActivePreviewForTests();
      return preview?.documentUri === targetUri.toString() && preview.phase === "ready";
    });
  });
}

// @tests_req SwRS-MDOKFSTUDIO-FMSCHEMA-063#S11
/**
 * CR 581: a preview hidden while its links are pending and shown again resolves them without a
 * refresh: the table shows the valid link, not the first-paint spinner.
 */
export async function scenarioPendingLinkResolvesAfterHideShow(page: Page, _evidence: Evidence): Promise<void> {
  await withHeldLink("realinput-cr581b", async (note, _target, directory) => {
    const panel = getActivePreviewPanelForTests();
    assert.ok(panel, "the side preview panel exists");
    await withCurrentFrame(page, (frame) => frame.locator(PENDING_LINK).waitFor({ state: "attached" }));
    const otherPath = path.join(directory, "other.txt");
    fs.writeFileSync(otherPath, "Other\n");
    const other = await vscode.workspace.openTextDocument(vscode.Uri.file(otherPath));
    await vscode.window.showTextDocument(other, { viewColumn: panel.viewColumn, preserveFocus: true });
    await waitFor("the preview panel to be hidden", () => !panel.visible);
    // The resolution finishes while the panel is hidden; the shown panel reloads from the host.
    holdLinkEnrichmentForTests(false);
    await waitFor("the host to record the resolved links", () => {
      const preview = getActivePreviewForTests();
      return preview?.documentUri === note.uri.toString()
        && /data-okf-field="related"[^]*?data-okf-link-status="valid"/u.test(preview.html);
    });
    panel.reveal(panel.viewColumn, true);
    await waitFor("the preview panel to be visible again", () => panel.visible);
    await waitFor("the shown table to hold the resolved link", async () =>
      withCurrentFrame(page, async (frame) =>
        (await frame.locator(VALID_LINK).count()) > 0 && (await frame.locator(PENDING_LINK).count()) === 0));
  });
}
