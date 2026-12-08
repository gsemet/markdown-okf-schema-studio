/**
 * Compares two spellings of a file path. On Windows VS Code's `Uri.fsPath` has a lower-case drive
 * letter while `os.tmpdir()`, `mkdtempSync` and `realpathSync` give an upper-case one, so a plain
 * string comparison of the two fails, or passes a "must not be open" check whatever is open.
 *
 * No vscode: unit-testable.
 */

/**
 * The form two paths are compared in. On Windows: `\` separators and an upper-case drive letter;
 * the case of every other character is kept. Elsewhere: the path as it is.
 */
export function comparablePath(filePath: string, platform?: NodeJS.Platform): string;
export function comparablePath(filePath: string | undefined, platform?: NodeJS.Platform): string | undefined;
export function comparablePath(filePath: string | undefined,
  platform: NodeJS.Platform = process.platform): string | undefined {
  if (filePath === undefined || platform !== "win32") return filePath;
  return filePath.replace(/\//gu, "\\").replace(/^[a-z]:/u, (drive) => drive.toUpperCase());
}

/** Whether `actual` names the file of `expected`; false for no path (no active editor). */
export function isSameFilePath(actual: string | undefined, expected: string,
  platform: NodeJS.Platform = process.platform): boolean {
  return comparablePath(actual, platform) === comparablePath(expected, platform);
}
