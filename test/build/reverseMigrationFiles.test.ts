import * as assert from "node:assert/strict";
import { test } from "node:test";

import { settingsFileProblem } from "../shared/reverseMigrationFiles";

const VIEW = "studio.editor";
const USER = "settings.json";
const WORKSPACE = "reverse-migration.code-workspace";
const ASSOCIATION = { "workbench.editorAssociations": { "*.md": VIEW } };
const problem = (file: string, text: string): string | undefined => settingsFileProblem(file, () => text, VIEW);

// CR 553: the disk check of reverse-migration-suite.ts can read a file in the middle of a save.
test("an empty or cut settings file is never the end state and never throws", () => {
  const saved = { [USER]: JSON.stringify(ASSOCIATION, null, 4), [WORKSPACE]: JSON.stringify({ folders: [{ path: "." }], settings: ASSOCIATION }) };
  for (const [file, text] of Object.entries(saved)) {
    assert.equal(problem(file, text), undefined, file);
    for (let length = 0; length < text.length; length += 1) {
      assert.equal(problem(file, text.slice(0, length)), "does not parse", `${file} cut at ${length}`);
    }
  }
});

test("the user settings are read as JSONC", () => {
  const text = `﻿// a comment\n{\n  /* another */\n  "a.url": "https://example.org/*, ]",\n`
    + `  "workbench.editorAssociations": { "*.md": "${VIEW}", }, // trailing\n}\n`;
  assert.equal(problem(USER, text), undefined);
  assert.equal(problem(USER, `${text}/* never closed`), "does not parse");
});

test("a parsed file without the end state names what is missing", () => {
  const retired = { "markdownOkfSchemaStudio.open.markdownFilesInStudio": true };
  assert.equal(problem(USER, JSON.stringify({ ...ASSOCIATION, ...retired })), "a retired key is left");
  assert.equal(problem(WORKSPACE, JSON.stringify({ settings: { ...ASSOCIATION, ...retired } })), "a retired key is left");
  assert.equal(problem(USER, "{}"), "the association is not written");
  // In a workspace file the association counts under "settings" only.
  assert.equal(problem(WORKSPACE, JSON.stringify(ASSOCIATION)), "the association is not written");
  assert.equal(problem(USER, JSON.stringify({ "workbench.editorAssociations": { "*.md": "default" } })), "*.md does not go to Studio");
});

test("a file that cannot be read is a problem, not a crash", () => {
  const busy = (): string => {
    throw Object.assign(new Error("busy"), { code: "EBUSY" });
  };
  assert.equal(settingsFileProblem(USER, busy, VIEW), "cannot be read (EBUSY)");
});
