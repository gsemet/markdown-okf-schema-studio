/**
 * Removal of the folders a test run made. Windows refuses to delete a file a process still holds,
 * and a window that was just closed or killed holds some for a moment (`EPERM`, `EBUSY`,
 * `ENOTEMPTY`), so each removal retries before it fails.
 *
 * No vscode: unit-testable. A removal error never replaces the failure of what ran before it: a
 * launcher removes through `withCleanup` (finallyCleanup.ts), a suite through `removeFixtureFolder`.
 */
import * as fs from "node:fs";

/** The retries of one removal: Node waits `retryDelay` ms longer before each of them. */
export const REMOVAL_OPTIONS = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 } as const;

/** Removes every folder, even after one fails; then throws what failed. */
export function removeFolders(folders: readonly string[],
  remove: (folder: string, options: fs.RmOptions) => void = fs.rmSync): void {
  const failures: unknown[] = [];
  for (const folder of folders) {
    try {
      remove(folder, REMOVAL_OPTIONS);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new Error(failures.map(String).join("; "), { cause: failures[0] });
}

/** The fixture folders that could not be removed since the last `throwFixtureRemovalFailures`. */
const fixtureFailures: unknown[] = [];

/**
 * The removal of a suite's fixture folder. It runs in a `finally`, where a throw would replace the
 * failure of the body, so it only logs and keeps the error: the suite fails with it at its end
 * (`throwFixtureRemovalFailures`, which `withSuiteWatchdog` runs for every suite).
 */
export function removeFixtureFolder(folder: string,
  remove?: (folder: string, options: fs.RmOptions) => void): void {
  try {
    removeFolders([folder], remove);
  } catch (error) {
    console.error(`fixture folder not removed: ${String(error)}`);
    fixtureFailures.push(error);
  }
}

/** Throws what the fixture removals could not do, once; passes when every folder was removed. */
export function throwFixtureRemovalFailures(): void {
  const failures = fixtureFailures.splice(0);
  if (failures.length === 0) return;
  throw new Error(`${failures.length} fixture folder(s) not removed: ${failures.map(String).join("; ")}`,
    { cause: failures[0] });
}
