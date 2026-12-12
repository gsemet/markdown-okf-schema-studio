import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { parseJsonc, stripJsonComments } from "../../src/node-services/jsonc";
import { createSettingsFileReader } from "../../src/node-services/settingsFiles";

test("parseJsonc reads comments, trailing commas and a byte order mark", () => {
  const text = '﻿{\n  // a line comment\n  "a": 1, /* inline */ "b": [1, 2,],\n  "c": { "d": "x // not a comment", },\n}\n';
  assert.deepEqual(parseJsonc(text), { a: 1, b: [1, 2], c: { d: "x // not a comment" } });
});

test("parseJsonc keeps an escaped quote inside a string", () => {
  assert.deepEqual(parseJsonc('{"a": "say \\"hi\\" // still text"}'), { a: 'say "hi" // still text' });
});

test("parseJsonc gives undefined for text that is not JSON", () => {
  assert.equal(parseJsonc("{ not json"), undefined);
});

test("stripJsonComments keeps the positions of what follows a comment", () => {
  const text = '{ /* x */ "a": 1 }';
  assert.equal(stripJsonComments(text).length, text.length);
});

function withFolder(run: (folder: string) => void): void {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "studio-settings-files-"));
  try {
    run(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test("the reader returns the whole object of a settings.json", () => {
  withFolder((folder) => {
    const file = path.join(folder, "settings.json");
    fs.writeFileSync(file, '{ // c\n "markdownOkfSchemaStudio.plantuml.useJar": true }');
    assert.deepEqual(createSettingsFileReader().read(file, "folder"), { "markdownOkfSchemaStudio.plantuml.useJar": true });
  });
});

test("the reader returns the settings object of a code-workspace file", () => {
  withFolder((folder) => {
    const file = path.join(folder, "a.code-workspace");
    fs.writeFileSync(file, '{ "folders": [], "settings": { "x.y": 1 } }');
    assert.deepEqual(createSettingsFileReader().read(file, "workspace"), { "x.y": 1 });
  });
});

test("the reader gives an empty object for a missing, broken or non-object file", () => {
  withFolder((folder) => {
    const reader = createSettingsFileReader();
    assert.deepEqual(reader.read(path.join(folder, "missing.json"), "folder"), {});
    const broken = path.join(folder, "broken.json");
    fs.writeFileSync(broken, "{ nope");
    assert.deepEqual(reader.read(broken, "folder"), {});
    const list = path.join(folder, "list.json");
    fs.writeFileSync(list, "[1]");
    assert.deepEqual(reader.read(list, "folder"), {});
    const noSettings = path.join(folder, "b.code-workspace");
    fs.writeFileSync(noSettings, '{ "folders": [] }');
    assert.deepEqual(reader.read(noSettings, "workspace"), {});
  });
});

test("the reader parses again once the file changed, and forget drops what it knows", () => {
  withFolder((folder) => {
    const file = path.join(folder, "settings.json");
    const reader = createSettingsFileReader();
    fs.writeFileSync(file, '{ "a": 1 }');
    assert.deepEqual(reader.read(file, "folder"), { a: 1 });
    fs.writeFileSync(file, '{ "a": 22 }');
    assert.deepEqual(reader.read(file, "folder"), { a: 22 });
    reader.forget(file);
    assert.deepEqual(reader.read(file, "folder"), { a: 22 });
    fs.rmSync(file);
    assert.deepEqual(reader.read(file, "folder"), {});
  });
});
