import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import {
  PREVIEW_STARTUP_SETTING_KEYS,
  previewBootSettings,
  readPreviewBootSettings,
  readPreviewConfiguration,
} from "../../../src/core/configuration/previewConfiguration";
import {
  bootSettingKeys,
  contributedConfiguration,
  PREVIEW_SETTINGS,
  readSettings,
  SETTING_CATEGORIES,
  settingDefaults,
  settingSection,
} from "../../../src/core/configuration/settingsRegistry";

const projectRoot = path.resolve(__dirname, "../../../..");

// @tests_req SwRS-MDOKFSTUDIO-WORK-026#S4
test("the generated settings schema is the package.json one, byte for byte", () => {
  const text = fs.readFileSync(path.join(projectRoot, "package.json"), "utf8");
  const manifest = JSON.parse(text) as { contributes: { configuration: unknown } };
  assert.deepStrictEqual(contributedConfiguration(), manifest.contributes.configuration);
  assert.equal(
    JSON.stringify(contributedConfiguration(), null, 2),
    JSON.stringify(manifest.contributes.configuration, null, 2),
    "same key order too",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-007#S7
// @tests_req SwRS-MDOKFSTUDIO-DIAG-007#S8
// @tests_req SwRS-MDOKFSTUDIO-WORK-026#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-061#S1
test("categories keep their titles and order, and settings are sorted by their order", () => {
  const configuration = contributedConfiguration();
  assert.deepEqual(configuration.map((category) => [category.title, category.order]), [
    ["Preview", 1], ["Editing", 2], ["Frontmatter", 3], ["Comments", 4], ["PlantUML", 5],
  ]);
  for (const category of configuration) {
    const orders = Object.values(category.properties).map((schema) => schema.order);
    assert.deepEqual(orders, [...orders].sort((left, right) => left - right), category.title);
  }
  const names = configuration.flatMap((category) => Object.keys(category.properties));
  assert.equal(new Set(names).size, names.length, "every setting name is unique");
  assert.ok(names.every((name) => name.startsWith("markdownOkfSchemaStudio.")));
  assert.equal(names.length, SETTING_CATEGORIES.reduce((count, category) =>
    count + Object.keys(category.settings).length, 0));
});

test("a setting with nothing stored reads as its schema default", () => {
  const unset = { get: <T>(_key: string, defaultValue: T): T => defaultValue };
  for (const category of SETTING_CATEGORIES) {
    assert.deepEqual(readSettings(category.settings, unset), settingDefaults(category.settings), category.section);
  }
  assert.equal(settingSection("preview"), "markdownOkfSchemaStudio.preview");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S5
test("the page gets the scroll, reveal, sticky band and comment chip settings in its boot context", () => {
  assert.deepEqual(bootSettingKeys(PREVIEW_SETTINGS), [
    "scrollPreviewWithEditor",
    "scrollEditorWithPreview",
    "markEditorSelection",
    "stickyHeadingDepth",
    "showComments",
    "codeBlocks.darkBackground",
    "codeBlocks.lineNumbers",
    "listItemsInToc",
    "rawCopy.balanceEdges",
  ]);
  assert.deepEqual(PREVIEW_STARTUP_SETTING_KEYS, [
    "scrollPreviewWithEditor",
    "scrollEditorWithPreview",
    "markEditorSelection",
    "stickyHeadingDepth",
    "codeBlocks.darkBackground",
    "codeBlocks.lineNumbers",
    "listItemsInToc",
    "rawCopy.balanceEdges",
  ]);
  assert.deepEqual(bootSettingKeys(PREVIEW_SETTINGS, "live"), ["showComments"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S3
test("the host writes the boot settings as configured, in table order", () => {
  const configuration = readPreviewConfiguration({
    get: <T>(key: string, defaultValue: T): T => (key === "stickyHeadingDepth" ? 9 : defaultValue) as T,
  });
  const boot = previewBootSettings(configuration);
  assert.equal(JSON.stringify(boot), JSON.stringify({
    scrollPreviewWithEditor: true,
    scrollEditorWithPreview: true,
    markEditorSelection: false,
    stickyHeadingDepth: 6,
    showComments: true,
    "codeBlocks.darkBackground": true,
    "codeBlocks.lineNumbers": true,
    listItemsInToc: false,
    "rawCopy.balanceEdges": false,
  }));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S5
test("the page reads missing or odd boot entries with the page defaults", () => {
  assert.deepEqual(readPreviewBootSettings({}), {
    scrollPreviewWithEditor: true,
    scrollEditorWithPreview: true,
    markEditorSelection: false,
    stickyHeadingDepth: 3,
    showComments: true,
    "codeBlocks.darkBackground": true,
    "codeBlocks.lineNumbers": true,
    listItemsInToc: false,
    "rawCopy.balanceEdges": false,
  });
  assert.deepEqual(readPreviewBootSettings({
    scrollPreviewWithEditor: "no",
    scrollEditorWithPreview: false,
    markEditorSelection: "yes",
    stickyHeadingDepth: "4",
    showComments: false,
    "codeBlocks.darkBackground": "no",
    "codeBlocks.lineNumbers": false,
    listItemsInToc: "yes",
    "rawCopy.balanceEdges": "yes",
  }), {
    scrollPreviewWithEditor: true,
    scrollEditorWithPreview: false,
    markEditorSelection: false,
    stickyHeadingDepth: 3,
    showComments: false,
    "codeBlocks.darkBackground": true,
    "codeBlocks.lineNumbers": false,
    listItemsInToc: false,
    "rawCopy.balanceEdges": false,
  });
});

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.name.endsWith(".ts") ? [full] : [];
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-024#S3
test("the Studio settings live under their own prefix, and no source writes a setting of the built-in Markdown preview", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8")) as {
    contributes: { configuration: Array<{ properties: Record<string, unknown> }> };
  };
  const keys = manifest.contributes.configuration.flatMap((category) => Object.keys(category.properties));
  assert.ok(keys.length > 0);
  for (const key of keys) {
    assert.ok(key.startsWith("markdownOkfSchemaStudio."), `${key} is a Studio setting, not a markdown.* one`);
  }
  const readers: string[] = [];
  const writers: string[] = [];
  for (const file of sourceFiles(path.join(projectRoot, "src"))) {
    const text = fs.readFileSync(file, "utf8");
    // CR-445: the editor association migration writes settings, through the one writer of vscodeHost.ts.
    if (/ConfigurationTarget/u.test(text)) writers.push(path.relative(projectRoot, file).split(path.sep).join("/"));
    if (/getConfiguration\(/u.test(text)) readers.push(path.relative(projectRoot, file).split(path.sep).join("/"));
    assert.ok(!/["'`]markdown\.(preview|styles)/u.test(text), `${path.relative(projectRoot, file)} names no markdown.preview key`);
  }
  assert.deepEqual(readers, ["src/host-vscode/vscodeHost.ts"], "settings are reached through one reader, by section name");
  assert.deepEqual(writers, ["src/host-vscode/vscodeHost.ts"], "settings are written through one writer, by section name");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-061#S1
test("no Opening Files category and no open.* setting is declared: the raw text stays text", () => {
  assert.equal(SETTING_CATEGORIES.some((category) => category.section === "open"), false);
  const configuration = contributedConfiguration();
  assert.equal(configuration.some((category) => category.title === "Opening Files"), false);
  const names = configuration.flatMap((category) => Object.keys(category.properties));
  assert.deepEqual(names.filter((name) => name.startsWith("markdownOkfSchemaStudio.open.")), []);
});
