/**
 * The settings the workspace and the workspace folder hold in their files, read from the disk.
 *
 * VS Code drops the value of a `machine` setting that a workspace or folder file sets (and the
 * folder value of a window-scope one) before `inspect` returns it, and does not report the change.
 * To tell the user that a repository set one, this reader parses `.vscode/settings.json` of the
 * folder that holds a document and the `settings` of the `.code-workspace` file itself, and watches
 * them for changes.
 */

import * as path from "node:path";

import * as vscode from "vscode";

import { PLANTUML_CONFIGURATION_SECTION } from "../core/configuration/plantUmlConfiguration";
import { FRONTMATTER_CONFIGURATION_SECTION } from "../core/configuration/frontmatterConfiguration";
import type { SettingLevels } from "../host-api/settingScopes";
import { createSettingsFileReader } from "../node-services/settingsFiles";

/** The sections whose settings a settings file can make the extension tell the user about. */
const WATCHED_SECTIONS: readonly string[] = [PLANTUML_CONFIGURATION_SECTION, FRONTMATTER_CONFIGURATION_SECTION];

/** True when a change of the settings files touches `section` (or a setting below it, or above it). */
export function settingsFilesAffect(section: string): boolean {
  return WATCHED_SECTIONS.some((watched) => watched === section || watched.startsWith(`${section}.`) || section.startsWith(`${watched}.`));
}

/** The workspace and folder levels of one setting, read from their files. */
export interface WorkspaceSettingsFiles {
  /** What the workspace file and the folder file of `resource` hold for `section.key`. */
  levels(section: string, key: string, resource: string | undefined): Pick<SettingLevels, "workspace" | "workspaceFolder">;
  /** Fires (once for a burst) after a settings file of the workspace changed. */
  onDidChange(listener: () => void): vscode.Disposable;
}

const COALESCE_MS = 100;

const folderSettingsFile = (folder: vscode.WorkspaceFolder): string | undefined =>
  folder.uri.scheme === "file" ? path.join(folder.uri.fsPath, ".vscode", "settings.json") : undefined;

/** The reader of this window's settings files. */
export function createWorkspaceSettingsFiles(): WorkspaceSettingsFiles {
  const reader = createSettingsFileReader();

  const workspaceLevelFile = (): { file: string; kind: "folder" | "workspace" } | undefined => {
    const workspaceFile = vscode.workspace.workspaceFile;
    if (workspaceFile?.scheme === "file") {
      return { file: workspaceFile.fsPath, kind: "workspace" };
    }
    const folders = vscode.workspace.workspaceFolders ?? [];
    const only = folders.length === 1 ? folderSettingsFile(folders[0]!) : undefined;
    return only === undefined ? undefined : { file: only, kind: "folder" };
  };

  // The listeners of `onDidChange`, and the watchers that feed them: started by the first read of a
  // settings file (the first preview), so an activation with no preview creates none.
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watching: vscode.Disposable | undefined;

  const changed = (uri: vscode.Uri): void => {
    reader.forget(uri.fsPath);
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const listener of [...listeners]) listener();
    }, COALESCE_MS);
  };

  const startWatching = (): void => {
    if (watching !== undefined || listeners.size === 0) {
      return;
    }
    const watchers: vscode.FileSystemWatcher[] = [vscode.workspace.createFileSystemWatcher("**/.vscode/settings.json")];
    const workspaceFile = vscode.workspace.workspaceFile;
    if (workspaceFile?.scheme === "file") {
      watchers.push(vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(vscode.Uri.file(path.dirname(workspaceFile.fsPath)), path.basename(workspaceFile.fsPath)),
      ));
    }
    const subscriptions = watchers.flatMap((watcher) => [
      watcher, watcher.onDidCreate(changed), watcher.onDidChange(changed), watcher.onDidDelete(changed),
    ]);
    watching = new vscode.Disposable(() => {
      for (const subscription of subscriptions) subscription.dispose();
    });
  };

  const stopWatching = (): void => {
    clearTimeout(timer);
    watching?.dispose();
    watching = undefined;
  };

  return {
    levels(section, key, resource) {
      startWatching();
      const name = `${section}.${key}`;
      const workspaceFile = workspaceLevelFile();
      const folder = resource === undefined ? undefined : vscode.workspace.getWorkspaceFolder(vscode.Uri.parse(resource));
      const folderFile = folder === undefined ? undefined : folderSettingsFile(folder);
      return {
        workspace: workspaceFile === undefined ? undefined : reader.read(workspaceFile.file, workspaceFile.kind)[name],
        workspaceFolder: folderFile === undefined ? undefined : reader.read(folderFile, "folder")[name],
      };
    },
    onDidChange(listener) {
      listeners.add(listener);
      return new vscode.Disposable(() => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopWatching();
        }
      });
    },
  };
}
