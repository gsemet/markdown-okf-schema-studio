import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_PREVIEW_CONFIGURATION,
  PREVIEW_CONFIGURATION_SECTION,
  readPreviewConfiguration,
} from "../../../src/core/configuration/previewConfiguration";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-061#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-069#S5
test("reads independent studio preview settings without stock configuration keys", () => {
  const values = new Map<string, boolean | number>([
    ["scrollPreviewWithEditor", false],
    ["scrollEditorWithPreview", true],
    ["markEditorSelection", true],
    ["maxContentWidth", 1120],
    ["stickyHeadingDepth", 2],
    ["showComments", false],
    ["showIncomingChanges", false],
    ["codeBlocks.darkBackground", false],
    ["listItemsInToc", true],
    ["rawCopy.balanceEdges", true],
  ]);
  const sections: string[] = [];
  const configuration = readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      sections.push(section);
      return (values.get(section) ?? defaultValue) as T;
    },
  });

  assert.deepEqual(configuration, {
    scrollPreviewWithEditor: false,
    scrollEditorWithPreview: true,
    markEditorSelection: true,
    maxContentWidth: 1120,
    stickyHeadingDepth: 2,
    incrementalUpdates: true,
    showComments: false,
    "codeBlocks.darkBackground": false,
    "codeBlocks.lineNumbers": true,
    listItemsInToc: true,
    "rawCopy.balanceEdges": true,
    showIncomingChanges: false,
    hiddenComments: [],
  });
  assert.deepEqual(new Set(sections), new Set([
    "scrollPreviewWithEditor",
    "scrollEditorWithPreview",
    "markEditorSelection",
    "maxContentWidth",
    "stickyHeadingDepth",
    "incrementalUpdates",
    "showComments",
    "codeBlocks.darkBackground",
    "codeBlocks.lineNumbers",
    "listItemsInToc",
    "rawCopy.balanceEdges",
    "showIncomingChanges",
    "hiddenComments",
  ]));
  assert.match(PREVIEW_CONFIGURATION_SECTION, /^markdownOkfSchemaStudio\.preview$/u);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.scrollPreviewWithEditor, true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.scrollEditorWithPreview, true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.markEditorSelection, false);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.maxContentWidth, 960);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.stickyHeadingDepth, 3);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.incrementalUpdates, true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.showComments, true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.showIncomingChanges, true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION["codeBlocks.darkBackground"], true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION["codeBlocks.lineNumbers"], true);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION.listItemsInToc, false);
  assert.equal(DEFAULT_PREVIEW_CONFIGURATION["rawCopy.balanceEdges"], false);
});

test("comment chips are shown by default and can be turned off", () => {
  const read = (value?: boolean): boolean => readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (section === "showComments" && value !== undefined ? value : defaultValue) as T;
    },
  }).showComments;
  assert.equal(read(), true);
  assert.equal(read(false), false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-011#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S2
test("incremental updates can be turned off and default to on", () => {
  const read = (value?: boolean): boolean => readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (section === "incrementalUpdates" && value !== undefined ? value : defaultValue) as T;
    },
  }).incrementalUpdates;
  assert.equal(read(), true);
  assert.equal(read(true), true);
  assert.equal(read(false), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-017#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-017#S4
test("normalizes preview content width and reserves zero for unlimited", () => {
  const values = new Map<string, number>([
    ["maxContentWidth", 2500],
  ]);
  const configuration = readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (values.get(section) ?? defaultValue) as T;
    },
  });

  assert.equal(configuration.maxContentWidth, 2400);
  assert.equal(readPreviewConfiguration({
    get<T>(_section: string, defaultValue: T): T {
      return 0 as T;
    },
  }).maxContentWidth, 0);
  assert.equal(readPreviewConfiguration({
    get<T>(_section: string, defaultValue: T): T {
      return Number.NaN as T;
    },
  }).maxContentWidth, DEFAULT_PREVIEW_CONFIGURATION.maxContentWidth);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-044#S8
test("normalizes sticky heading depth to one through six levels", () => {
  const readDepth = (value: number): number => readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (section === "stickyHeadingDepth" ? value : defaultValue) as T;
    },
  }).stickyHeadingDepth;

  assert.equal(readDepth(0), 1);
  assert.equal(readDepth(2.4), 2);
  assert.equal(readDepth(2.6), 3);
  assert.equal(readDepth(8), 6);
  assert.equal(readDepth(Number.NaN), 3);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-017#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-017#S3
test("the content width setting is rounded to whole pixels and a negative value gives the default", () => {
  const readWidth = (value: number): number => readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (section === "maxContentWidth" ? value : defaultValue) as T;
    },
  }).maxContentWidth;
  assert.equal(readWidth(1049.6), 1050);
  assert.equal(readWidth(2400), 2400);
  assert.equal(readWidth(-1), DEFAULT_PREVIEW_CONFIGURATION.maxContentWidth);
  assert.equal(readWidth(0), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S13
test("the list of hidden comments is empty by default and reads trimmed strings only", () => {
  const read = (value?: unknown): string[] => readPreviewConfiguration({
    get<T>(section: string, defaultValue: T): T {
      return (section === "hiddenComments" && value !== undefined ? value : defaultValue) as T;
    },
  }).hiddenComments;
  assert.deepEqual(read(), []);
  assert.deepEqual(DEFAULT_PREVIEW_CONFIGURATION.hiddenComments, []);
  for (const notAList of ["markspec:", 1, true, null, { 0: "markspec:" }]) {
    assert.deepEqual(read(notAList), [], JSON.stringify(notAList));
  }
  assert.deepEqual(read([1, null, "", "   ", ["note "], " markspec: ", "note "]), ["markspec:", "note"]);
  const stored = ["markspec:"];
  assert.notEqual(read(stored), stored, "the result is a new list");
});
