import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

import {
  COMMAND_ID,
  disposeActivePreviewForTests,
  getActivePreviewForTests,
  getActivePreviewPanelForTests,
} from "./extensionApi";
import { comparablePath } from "../shared/pathIdentity";

async function waitFor(
  description: string,
  predicate: () => boolean,
  timeoutMs = 20_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${description}.`);
}

export async function run(): Promise<void> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  assert.ok(workspaceFolder);
  const extensionRoot = path.resolve(__dirname, "../../..");
  const fixturePath = path.join(extensionRoot, "test", "integration", "fixtures", "preview.md");
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(fixturePath));

  await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
  await vscode.commands.executeCommand(COMMAND_ID);
  await waitFor("the workspace-disposal render", () => {
    const preview = getActivePreviewForTests();
    return preview?.phase === "ready" && preview.status === "success";
  });

  const outputDirectory = getActivePreviewForTests()?.outputDirectory;
  assert.ok(outputDirectory);
  assert.equal(getActivePreviewForTests()?.restrictedReads, false);
  const panel = getActivePreviewPanelForTests();
  assert.ok(panel);
  let panelDisposed = false;
  panel.onDidDispose(() => {
    panelDisposed = true;
  });
  assert.equal(comparablePath(outputDirectory), comparablePath(path.dirname(fixturePath)));
  const workspaceFolders = vscode.workspace.workspaceFolders ?? [];
  assert.ok(workspaceFolders.length >= 2, "workspace disposal requires a multi-root host");
  const activeFolderIndex = workspaceFolders.findIndex(
    (folder) => folder.uri.toString() === workspaceFolder.uri.toString(),
  );
  assert.ok(activeFolderIndex >= 0);
  assert.equal(
    vscode.workspace.updateWorkspaceFolders(activeFolderIndex, 1),
    true,
    "the extension-host workspace folder could not be removed",
  );
  // @tests_req SwRS-MDOKFSTUDIO-LIFE-143#S5
  await waitFor("the preview with restricted reads after workspace removal", () => {
    const preview = getActivePreviewForTests();
    return preview?.restrictedReads === true && preview.phase === "ready" && preview.status === "success";
  });
  assert.equal(panelDisposed, false, "removing the folder keeps the preview tab open");
  assert.equal(getActivePreviewPanelForTests(), panel, "the same panel shows the file, with restricted reads");
  assert.equal(comparablePath(getActivePreviewForTests()?.outputDirectory), comparablePath(path.dirname(fixturePath)));
  assert.equal(comparablePath(outputDirectory), comparablePath(path.dirname(fixturePath)));
  assert.equal(fs.existsSync(outputDirectory), true, "workspace removal deleted the source directory");

  disposeActivePreviewForTests();
}
