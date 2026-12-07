/**
 * What the two settings files of the reverse-migration window hold once the migration is saved
 * (SwRS-MDOKFSTUDIO-LIFE-195 S1). VS Code writes a `.code-workspace` file in place (it empties it,
 * then writes), so a read can see an empty or cut text (CR 553, CI run 47306965721). A file is
 * therefore read whole and parsed: what does not parse is not saved yet, never the end state.
 *
 * No vscode: unit-testable.
 */

const RETIRED_PREFIX = "markdownOkfSchemaStudio.open.";
const ASSOCIATIONS = "workbench.editorAssociations";
/** JSONC: a string (captured, kept), else a comment or a comma before a closing bracket (blanked). */
const JSONC_TOKEN = /("(?:\\.|[^"\\\n])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\/|,(?=(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*[\]}])/gu;

function parseJsonc(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^﻿/u, "").replace(JSONC_TOKEN, (_token, string: string | undefined) => string ?? " "));
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function holdsRetiredKey(value: unknown): boolean {
  return typeof value === "object" && value !== null
    && Object.entries(value).some(([key, child]) => key.startsWith(RETIRED_PREFIX) || holdsRetiredKey(child));
}

/**
 * What the user `settings.json` or the `.code-workspace` file `file` lacks of the end state: no
 * retired key anywhere, and `*.md` associated with `viewType`. Undefined when it holds both. Never
 * throws: a file that cannot be read or does not parse is a problem like any other.
 */
export function settingsFileProblem(file: string, read: (file: string) => string, viewType: string): string | undefined {
  let text: string;
  try {
    text = read(file);
  } catch (error) {
    return `cannot be read (${(error as NodeJS.ErrnoException).code ?? "unknown error"})`;
  }
  const parsed = parseJsonc(text);
  if (!isRecord(parsed)) return "does not parse";
  if (holdsRetiredKey(parsed)) return "a retired key is left";
  const settings = file.endsWith(".code-workspace") ? parsed.settings : parsed;
  const associations = isRecord(settings) ? settings[ASSOCIATIONS] : undefined;
  if (associations === undefined) return "the association is not written";
  return isRecord(associations) && associations["*.md"] === viewType ? undefined : "*.md does not go to Studio";
}
