/**
 * Failure diagnostics of reverse-migration-suite.ts (CI rule 12; CR 553: in run 47306965721 the log
 * held neither the file nor what VS Code held). Passive while the checks pass: it records what they
 * read and VS Code's configuration events. On a failed wait or assertion it prints them with both
 * files, the `inspect` values and the extension's own log, then watches whether the end state arrives
 * later: a check that read a file in the middle of a save, a migration still running at the failure
 * (the end state arrives) and a lost association (it never does) then read apart.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import * as vscode from "vscode";

import { settingsFileProblem } from "../shared/reverseMigrationFiles";
import { EDITOR_VIEW_TYPE } from "./extensionApi";

/** How long a failed run watches for the end state; inside the step budget, after both 30 s waits. */
const LATE_STATE_WATCH_MS = 10_000;
const TEXTS_KEPT = 12;
const OUTPUT_CHANNEL_LOG = /Markdown OKF-Schema Studio\.log$/u;
const KEYS = [
  ["workbench", "editorAssociations"],
  ["markdownOkfSchemaStudio", "open.markdownFilesInStudio"],
  ["markdownOkfSchemaStudio", "open.searchResultsInStudio"],
] as const;

/** The global and workspace values VS Code holds for the association and both retired settings. */
function configured(): Record<string, { global: unknown; workspace: unknown }> {
  return Object.fromEntries(KEYS.map(([section, key]) => {
    const values = vscode.workspace.getConfiguration(section).inspect(key);
    return [`${section}.${key}`, { global: values?.globalValue ?? "(unset)", workspace: values?.workspaceValue ?? "(unset)" }];
  }));
}

/**
 * The end state of SwRS-MDOKFSTUDIO-LIFE-195 S1 as VS Code holds it: in both scopes `*.md` goes to
 * Studio and neither retired setting has a value. The suite's readiness wait is on it.
 */
export function configurationAtEndState(): boolean {
  const [association, ...retired] = Object.values(configured());
  const toStudio = (value: unknown): boolean => (value as Record<string, unknown>)["*.md"] === EDITOR_VIEW_TYPE;
  return toStudio(association!.global) && toStudio(association!.workspace)
    && retired.every((values) => values.global === "(unset)" && values.workspace === "(unset)");
}

/** The lines of the extension's output channel (the migration logs a failure there only). */
function extensionLog(userData: string): string {
  const logs = path.join(userData, "logs");
  if (!fs.existsSync(logs)) return "(no logs folder)";
  const files = (fs.readdirSync(logs, { recursive: true }) as string[]).filter((file) => OUTPUT_CHANNEL_LOG.test(file));
  return files.map((file) => fs.readFileSync(path.join(logs, file), "utf8")).join("\n") || "(nothing logged)";
}

/**
 * Runs `check`, which reads the settings files through the reader it receives; on a failure prints
 * the diagnostics and rethrows. The files are shown as JSON strings, so an empty or cut text shows.
 */
export async function withFailureDiagnostics(
  userData: string,
  files: Readonly<Record<string, string>>,
  read: (file: string) => string,
  check: (recordedRead: (file: string) => string) => Promise<void>,
): Promise<void> {
  const startedAt = Date.now();
  const at = (): string => `+${Date.now() - startedAt} ms`;
  const label = (file: string): string => Object.keys(files).find((name) => files[name] === file) ?? file;
  const seen = new Map<string, { time: string; text: string; last: string; count: number }[]>();
  const events: string[] = [];
  const recordedRead = (file: string): string => {
    const text = read(file);
    const history = seen.get(file) ?? [];
    const previous = history.at(-1);
    if (previous?.text === text) Object.assign(previous, { last: at(), count: previous.count + 1 });
    else seen.set(file, [...history, { time: at(), text, last: at(), count: 1 }].slice(-TEXTS_KEPT));
    return text;
  };
  const listener = vscode.workspace.onDidChangeConfiguration((event) => {
    const affected = KEYS.map(([section, key]) => `${section}.${key}`).filter((name) => event.affectsConfiguration(name));
    if (affected.length > 0) events.push(`${at()} ${affected.join(", ")} ${JSON.stringify(configured())}`);
  });
  const print = (line: string): void => console.log(`REVERSE-MIGRATION diagnostics: ${line}`);
  const printState = (when: string): void => {
    for (const [name, file] of Object.entries(files)) print(`${when} ${name} file: ${JSON.stringify(read(file))}`);
    print(`${when} inspect: ${JSON.stringify(configured())}`);
  };
  try {
    await check(recordedRead);
  } catch (error) {
    try {
      print(`failed at ${at()}: ${error instanceof Error ? error.message : String(error)}`);
      printState("at the failure,");
      for (const [file, history] of seen) {
        for (const entry of history) {
          print(`the checks read the ${label(file)} file ${entry.count} time(s), ${entry.time} to ${entry.last}: ${JSON.stringify(entry.text)}`);
        }
      }
      const watchedFrom = Date.now();
      let configurationAt: number | undefined;
      let filesAt: number | undefined;
      for (;;) {
        const waited = Date.now() - watchedFrom;
        if (configurationAt === undefined && configurationAtEndState()) configurationAt = waited;
        if (filesAt === undefined && Object.values(files).every((file) => settingsFileProblem(file, read, EDITOR_VIEW_TYPE) === undefined)) filesAt = waited;
        if ((configurationAt !== undefined && filesAt !== undefined) || waited >= LATE_STATE_WATCH_MS) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const reached = (ms: number | undefined): string =>
        ms === undefined ? `not reached within ${LATE_STATE_WATCH_MS} ms` : `reached ${ms} ms after the failure`;
      print(`end state in inspect: ${reached(configurationAt)}; in both files: ${reached(filesAt)}`);
      printState("after watching,");
      for (const event of events) print(`configuration event ${event}`);
      print(`${events.length} configuration event(s); extension log: ${JSON.stringify(extensionLog(userData))}`);
    } catch (diagnosticError) {
      print(`could not be completed: ${String(diagnosticError)}`);
    }
    throw error;
  } finally {
    listener.dispose();
  }
}
