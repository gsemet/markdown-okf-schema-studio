import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

import { settingsFileProblem } from "../shared/reverseMigrationFiles";
import { EDITOR_VIEW_TYPE } from "./extensionApi";
import { connectWorkbench } from "./realInput/harness";
import { configurationAtEndState, withFailureDiagnostics } from "./reverseMigrationDiagnostics";
import { withSuiteWatchdog } from "./stepWatchdog";

const RETIRED = /markdownOkfSchemaStudio\.open\./u;
/** One bound for the migration: VS Code's own values, then the two files that hold them. */
const MIGRATION_TIMEOUT_MS = 30_000;

function read(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

async function waitUntil(label: string, condition: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

/**
 * Watches VS Code's configuration for the end state of the migration: tested once on subscription,
 * then on each configuration event. `within` fails when it has not been seen in that time.
 */
function watchForEndState(): { within(timeoutMs: number): Promise<void>; dispose(): void } {
  let listener: vscode.Disposable | undefined;
  const reached = new Promise<void>((resolve) => {
    const check = (): void => {
      if (configurationAtEndState()) resolve();
    };
    listener = vscode.workspace.onDidChangeConfiguration(check);
    check();
  });
  return {
    async within(timeoutMs) {
      let timer: NodeJS.Timeout | undefined;
      const timedOut = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timed out waiting for VS Code to report the migrated settings in both scopes.")), timeoutMs);
      });
      try {
        await Promise.race([reached, timedOut]);
      } finally {
        clearTimeout(timer);
      }
    },
    dispose: () => listener?.dispose(),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-046#S1
/**
 * CR 477 reverse migration, in a window of its own (the launcher `runReverseMigrationScenario` of
 * run-tests.ts): the user `settings.json` was seeded with the retired setting on, and so was the
 * `.code-workspace` file. After one activation both files carry `"*.md": "<Studio type>"` in
 * `workbench.editorAssociations` and no retired `open.*` key; nothing is shown to the reader.
 * `activate()` does not stand for the migration, which runs after it: the suite waits until VS Code
 * reports that state, then reads it back from both files (CR 553).
 * A failed wait or assertion prints what both files and VS Code held (reverseMigrationDiagnostics.ts).
 */
export async function run(): Promise<void> {
  await withSuiteWatchdog("reverse-migration-suite", runReverseMigration);
}

async function runReverseMigration(): Promise<void> {
  const userData = process.env.STUDIO_USER_DATA_DIR;
  assert.ok(userData, "the launcher passes STUDIO_USER_DATA_DIR");
  const userSettings = path.join(userData, "User", "settings.json");
  const workspaceFile = vscode.workspace.workspaceFile;
  assert.ok(workspaceFile && workspaceFile.scheme === "file", "the window opened a .code-workspace file");
  await withFailureDiagnostics(userData, { "user settings": userSettings, workspace: workspaceFile.fsPath }, read,
    (recordedRead) => checkReverseMigration(userSettings, workspaceFile, recordedRead));
}

// @accepts_req StRS-MDOKFSTUDIO-WORK-009#S4
async function checkReverseMigration(userSettings: string, workspaceFile: vscode.Uri,
  readSettings: (file: string) => string): Promise<void> {
  assert.match(readSettings(userSettings), RETIRED, "the user settings were seeded with the retired setting");
  assert.match(readSettings(workspaceFile.fsPath), RETIRED, "the workspace file was seeded with the retired setting");

  // The Markdown file that triggers the activation (onLanguage:markdown) opens before the association exists.
  const folder = path.dirname(workspaceFile.fsPath);
  const trigger = path.join(folder, "trigger.md");
  const next = path.join(folder, "next.md");
  fs.writeFileSync(trigger, "# Trigger\n");
  fs.writeFileSync(next, "# Next\n");
  const endState = watchForEndState(); // before the activation, so no change goes unseen
  try {
    await vscode.window.showTextDocument(vscode.Uri.file(trigger), { preview: false });
    await vscode.extensions.getExtension("GaetanSemet.markdown-okf-schema-studio")?.activate();
    const deadline = Date.now() + MIGRATION_TIMEOUT_MS;
    await endState.within(MIGRATION_TIMEOUT_MS);

    // Read back from the files, whole and parsed. A save may still be under way: wait for it, in the same bound.
    const onDisk = (): string => [userSettings, workspaceFile.fsPath]
      .map((file) => settingsFileProblem(file, readSettings, EDITOR_VIEW_TYPE) ?? "holds the end state").join(" | ");
    const first = onDisk();
    console.log(`reverse-migration: when VS Code reported the end state, user settings | workspace file: ${first}`);
    const saved = "holds the end state | holds the end state";
    if (first !== saved) {
      await waitUntil("both files to parse and hold the association and no retired key", () => onDisk() === saved, deadline - Date.now());
    }
  } finally {
    endState.dispose();
  }
  const configuration = vscode.workspace.getConfiguration("workbench").inspect<Record<string, string>>("editorAssociations");
  assert.equal(configuration?.globalValue?.["*.md"], EDITOR_VIEW_TYPE, "the user value, read by VS Code");
  assert.equal(configuration?.workspaceValue?.["*.md"], EDITOR_VIEW_TYPE, "the workspace value, read by VS Code");

  const tabInputs = (): vscode.Tab[] => vscode.window.tabGroups.all.flatMap((group) => group.tabs);
  const triggerTabs = tabInputs().filter((tab) => tab.input instanceof vscode.TabInputText && tab.input.uri.fsPath === trigger);
  assert.equal(triggerTabs.length, 1, "the file that triggered the activation is still a text editor");
  assert.equal(tabInputs().some((tab) => tab.input instanceof vscode.TabInputCustom && tab.input.uri.fsPath === trigger), false,
    "no Studio tab took the triggering file's place");
  // The migration tells the reader nothing: the window holds no message about it.
  const { browser, page } = await connectWorkbench();
  try {
    assert.deepEqual(await page.locator(".notification-toast, .notifications-center .notification-list-item, .monaco-dialog-box")
      .filter({ hasText: /studio|markdown|association|setting/iu }).allInnerTexts(), [], "the window shows a message");
  } finally {
    await browser.close();
  }
  await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(next));
  await waitUntil("a Studio tab for the next Markdown file", () => tabInputs().some((tab) => tab.input instanceof vscode.TabInputCustom
    && tab.input.viewType === EDITOR_VIEW_TYPE && tab.input.uri.fsPath === next), 30_000);
}
