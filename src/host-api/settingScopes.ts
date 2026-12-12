/**
 * The `SettingScopes` port: where a setting's value comes from, and the one place the extension
 * writes a setting. `inspect` reads what the user, the workspace and the workspace folder each hold
 * for one key; `write` writes one key in the user or the workspace scope. The editor association
 * migration (`src/session/associationMigration.ts`) reads and writes through it, and the session
 * reads it to tell a value a repository set (a workspace or folder settings file) from the user's
 * own: the restricted settings (`src/session/restrictedSettings.ts`) and the link roots. The
 * everyday settings are read through {@link Settings}.
 */

/** A settings scope the extension may write. */
export type SettingScope = "user" | "workspace";

/** The value `section.key` holds at each level (undefined when that level does not set it). */
export interface SettingLevels {
  /** The user (or remote) settings. */
  user?: unknown;
  /** The workspace settings: the `.code-workspace` file, or `.vscode/settings.json` of a single folder. */
  workspace?: unknown;
  /** The settings file of the workspace folder that holds the resource (`.vscode/settings.json`). */
  workspaceFolder?: unknown;
}

/** Reads and writes one setting in the user and the workspace scopes. */
export interface SettingScopes {
  /**
   * The values `section.key` holds at each level, for the document `resource` (its URI) when given:
   * the folder level is the one of the workspace folder that holds it. A host reports a workspace or
   * folder value even for a setting its own settings store ignores there (a `machine` setting), so
   * the session can tell the user that the value is ignored.
   */
  inspect(section: string, key: string, resource?: string): SettingLevels;
  /**
   * Writes `section.key` in one scope (`undefined` removes it). Refuses any other key than
   * `workbench.editorAssociations` and the `markdownOkfSchemaStudio.*` settings.
   */
  write(section: string, key: string, value: unknown, scope: SettingScope): PromiseLike<void>;
}
