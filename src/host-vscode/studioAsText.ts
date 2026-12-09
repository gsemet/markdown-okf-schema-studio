/**
 * Putting the text editor of a Studio tab's file in the tab's place: the step of the Open as Text
 * command, shared with the source/Studio pair (its source pane shows the text of the split tab).
 */

import * as vscode from "vscode";

import type { PreviewManager } from "../session/previewManager";
import type { StudioSelections } from "./studioSelections";

/** What {@link replaceStudioTabWithText} reads. */
export interface StudioAsTextDeps {
  readonly manager: PreviewManager;
  readonly studioSelections: StudioSelections;
}

/** How the text editor opens. */
export interface StudioAsTextOptions {
  /** True: the text tab is a preview tab (the italic tab that the next preview replaces). */
  readonly preview?: boolean;
  /** True: the focus stays where it is. */
  readonly preserveFocus?: boolean;
}

/**
 * Opens the text editor of `input`'s file in `group` at the line shown at the top of that Studio
 * page when known (else the top), then closes the Studio tab `tab`: the text document stays open
 * in the new view. Rejects when the file
 * cannot be opened.
 */
export async function replaceStudioTabWithText(
  deps: StudioAsTextDeps,
  group: vscode.TabGroup,
  tab: vscode.Tab,
  input: vscode.TabInputCustom,
  options: StudioAsTextOptions = {},
): Promise<void> {
  const documentUri = input.uri.toString();
  const line = deps.manager.latest((preview) => !preview.followsActiveEditor && preview.documentUri === documentUri)
    ?.state?.sourceLine;
  // Studio's own selection: a jump to this very line is not one.
  deps.studioSelections.expect(documentUri, line === undefined ? 0 : line - 1, "no-mark");
  const document = await vscode.workspace.openTextDocument(input.uri);
  const at = new vscode.Position(line === undefined ? 0 : line - 1, 0);
  await vscode.window.showTextDocument(document, {
    viewColumn: group.viewColumn,
    preview: options.preview ?? false,
    preserveFocus: options.preserveFocus ?? false,
    selection: new vscode.Range(at, at),
  });
  // A preview tab that the text opening replaced is gone already: VS Code throws "Invalid tab not found" for it.
  try {
    await vscode.window.tabGroups.close(tab, true);
  } catch (error) {
    if (group.tabs.includes(tab)) throw error;
  }
}
