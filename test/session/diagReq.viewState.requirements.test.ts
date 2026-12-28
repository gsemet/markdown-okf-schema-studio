/**
 * Requirement tests of the view choices a read-only preview may make (`ViewStateController`) and
 * of how the theme mode is kept when the workspace storage fails (`WorkspaceChoices`). The page
 * message dispatcher, the router and the choices are the real ones; the manager is a fake.
 */
import * as assert from "node:assert/strict";
import { mock, test } from "node:test";

import { createMessageRouter } from "../../src/core/protocol/router";
import type { PageToHostMessage } from "../../src/core/protocol/pageToHost";
import type { HostServices } from "../../src/host-api/index";
import type { KeyValueStore } from "../../src/host-api/keyValueStore";
import { createMemoryLogger, type MemoryLogger } from "../../src/host-memory/memoryLogger";
import { ViewStateController } from "../../src/session/features/viewState";
import { PageMessageDispatcher, type PageMessageRouter } from "../../src/session/pageMessages";
import { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { WorkspaceChoices } from "../../src/session/workspaceChoices";

const DOCUMENT = "file:///notes/doc.md";

function memoryStore(): KeyValueStore & { values: Map<string, unknown> } {
  const values = new Map<string, unknown>();
  return {
    values,
    get: <T>(key: string) => values.get(key) as T | undefined,
    update: (key, value) => {
      if (value === undefined) values.delete(key); else values.set(key, value);
      return Promise.resolve();
    },
    keys: () => [...values.keys()],
  };
}

function readOnlyHarness() {
  const choices = new WorkspaceChoices({} as HostServices);
  const store = memoryStore();
  choices.load(store);
  const errors: string[] = [];
  const session = {
    disposed: false,
    restrictedReads: true,
    mode: "readwrite",
    documentUri: DOCUMENT,
    stage: { activeDocumentIdentity: DOCUMENT, activeDocumentRevision: 4, requestId: 9 },
    edits: { active: undefined },
    page: {},
    scroll: {},
  } as unknown as PreviewSession;
  const manager = {
    live: new Set<unknown>([session]),
    matchesCurrent: PreviewManager.prototype.matchesCurrent,
    has: () => true,
    choices,
    host: { logger: createMemoryLogger() },
    incoming: { schedule: () => undefined },
    edits: { postEditSourceError: (_preview: unknown, _message: unknown, text: string) => errors.push(text) },
    frontmatter: { postEditError: () => undefined },
  };
  const router = createMessageRouter() as unknown as PageMessageRouter;
  new ViewStateController(manager as unknown as PreviewManager).register(router);
  const dispatcher = new PageMessageDispatcher(manager as unknown as PreviewManager, router);
  const send = (message: Record<string, unknown>): unknown =>
    dispatcher.handle(session, { documentId: DOCUMENT, revision: 4, requestId: 9, ...message } as PageToHostMessage);
  return { choices, errors, send, store };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S2
// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S6
test("a preview with restricted reads stores a zoom change, and a message of an older render is dropped", () => {
  const { choices, send } = readOnlyHarness();

  send({ type: "previewViewPreferenceChanged", preference: "zoom", value: 130 });
  assert.equal(choices.viewPreferences.zoom, 130);

  send({ type: "previewViewPreferenceChanged", preference: "zoom", value: 150, revision: 3 });
  assert.equal(choices.viewPreferences.zoom, 130, "the render gate drops a message with the old revision");
});

test("a restricted-reads preview stores a theme choice; its edit requests reach the handlers", () => {
  const { choices, errors, send } = readOnlyHarness();

  send({ type: "previewThemeModeChanged", previewThemeMode: "white" });
  assert.equal(choices.previewThemeMode, "white");
  assert.deepEqual(errors, []);

  send({ type: "previewEditOpen", line: 3, endLine: 4, editId: "e1" });
  assert.deepEqual(errors, [], "no refusal is posted");
  assert.equal(choices.previewThemeMode, "white");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S8
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S12
test("a preview with restricted reads stores its palette mode, and a message of an older render or with an unknown mode stores nothing", async () => {
  const { store, send } = readOnlyHarness();
  const key = "markdownOkfSchemaStudio.paletteMode";

  send({ type: "previewPaletteModeChanged", mode: "myst" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(store.values.get(key), "myst", "stored like in a trusted workspace");

  send({ type: "previewPaletteModeChanged", mode: "full", revision: 3 });
  send({ type: "previewPaletteModeChanged", mode: "turbo" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(store.values.get(key), "myst", "the stale message and the unknown mode are dropped");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S5
test("a view preference message of a render older than the host holds stores nothing, whatever the preference", () => {
  const { choices, send } = readOnlyHarness();

  send({ type: "previewViewPreferenceChanged", preference: "toc", value: true });
  send({ type: "previewViewPreferenceChanged", preference: "toc", value: false, requestId: 8 });
  send({ type: "previewViewPreferenceChanged", preference: "widthMode", value: "full", documentId: "file:///notes/other.md" });
  assert.equal(choices.viewPreferences.toc, true, "an older request id is dropped");
  assert.notEqual(choices.viewPreferences.widthMode, "full", "another document's message is dropped");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-028#S7
test("a stored theme mode outside the four is not carried to the page, so the page starts in Cream", () => {
  for (const stored of ["sepia", 3, null, ""]) {
    const store = memoryStore();
    store.values.set("previewThemeMode", stored);
    const choices = new WorkspaceChoices({} as HostServices);
    choices.load(store);
    assert.equal(choices.previewThemeMode, undefined, `${String(stored)} is skipped`);
  }
  const valid = memoryStore();
  valid.values.set("previewThemeMode", "current");
  const kept = new WorkspaceChoices({} as HostServices);
  kept.load(valid);
  assert.equal(kept.previewThemeMode, "current", "current is a choice of its own, not replaced by Cream");
});

const NOT_SAVED = "The Markdown preview could not save your display choice; it holds until VS Code closes.";

function failingStore(): KeyValueStore {
  return {
    get: () => undefined,
    update: () => Promise.reject(new Error("disk full")),
    keys: () => [],
  };
}

function hostWithWarnings(warnings: string[], logger: MemoryLogger = createMemoryLogger()): HostServices {
  return {
    logger,
    ui: { showWarning: (text: string) => { warnings.push(text); return Promise.resolve(); } },
  } as unknown as HostServices;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-002#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S5
test("a view preference that cannot be saved holds for the session and warns the reader once", async () => {
  const log = createMemoryLogger();
  const warnings: string[] = [];
  const rejected = new WorkspaceChoices(hostWithWarnings(warnings, log));
  rejected.load(failingStore());
  rejected.setViewPreference("zoom", 130);
  rejected.setViewPreference("widthMode", "full");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rejected.viewPreferences.zoom, 130);
  assert.equal(rejected.viewPreferences.widthMode, "full");
  assert.equal(log.entries[0]!.message, "Failed to persist the Markdown preview view preferences.");
  assert.deepEqual(warnings, [NOT_SAVED], "one warning for a run of failures");
  mock.restoreAll();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S11
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S12
test("a theme mode that cannot be saved still holds for the session", async () => {
  const log = createMemoryLogger();
  const warnings: string[] = [];
  const rejected = new WorkspaceChoices(hostWithWarnings(warnings, log));
  rejected.load(failingStore());
  rejected.setPreviewThemeMode("dark");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(rejected.previewThemeMode, "dark");
  assert.equal(log.entries.length, 1);
  assert.equal(log.entries[0]!.message, "Failed to persist the Markdown preview theme mode.");
  assert.deepEqual(warnings, [NOT_SAVED]);

  const store = memoryStore();
  const unloaded = new WorkspaceChoices(hostWithWarnings(warnings));
  unloaded.setPreviewThemeMode("white");
  assert.equal(unloaded.previewThemeMode, "white");
  unloaded.load(store);
  unloaded.unload();
  unloaded.setPreviewThemeMode("cream");
  assert.equal(unloaded.previewThemeMode, "cream");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(store.values.size, 0, "nothing is written");
  assert.equal(log.entries.length, 1, "nothing more is logged");
  assert.deepEqual(warnings, [NOT_SAVED], "nothing more is shown");
  mock.restoreAll();
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S10
test("a choice of the full mode is stored for the workspace", async () => {
  const { store, send } = readOnlyHarness();
  send({ type: "previewPaletteModeChanged", mode: "full" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(store.values.get("markdownOkfSchemaStudio.paletteMode"), "full");
});
