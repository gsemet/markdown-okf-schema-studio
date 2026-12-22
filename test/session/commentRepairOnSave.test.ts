/**
 * The repair of an old comment marker placement on the memory host: a save through the store runs the
 * session's will-save event and applies the edits it returns before the file is written.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryFileSystem } from "../../src/host-memory/memoryFileSystem";
import { createMemoryHostPorts } from "../../src/host-memory/memoryHostPorts";
import { PreviewManager } from "../../src/session/previewManager";

const START = "<!-- COMMENT:t_1:start -->";
const BLOCK = "<!-- COMMENT:t_1:thread\n<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-03T13:00:00.000Z\">\nwhy?\n</comment>\n-->";
const OLD = `Scanner output.${START}\n\n## Title here<!-- COMMENT:t_1:end -->\n\n${BLOCK}\n`;
const REPAIRED = `Scanner output.\n\n## ${START}Title here<!-- COMMENT:t_1:end -->\n\n${BLOCK}\n`;
const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });

function memorySession(options: { showComments?: boolean; trusted?: boolean } = {}) {
  const files = createMemoryFileSystem();
  const ports = createMemoryHostPorts(files, "ada");
  const written: string[] = [];
  const store = createMemoryDocumentStore({ write: (document) => { written.push(document.getText()); return Promise.resolve(); } });
  const messages: string[] = [];
  const say = (message: string): Promise<undefined> => {
    messages.push(message);
    return Promise.resolve(undefined);
  };
  const host = {
    files,
    documents: store,
    ...ports,
    settings: {
      section: () => ({ get: <T,>(key: string, fallback: T): T => (key === "showComments" ? (options.showComments ?? true) as T : fallback) }),
      onDidChange: noEvent,
    },
    ui: { showInformation: say, showWarning: say, showError: say },
    logger: { error: () => undefined, warn: () => undefined, info: () => undefined },
    workspace: { trusted: options.trusted ?? true, folders: () => [{ path: "/ws", name: "ws", id: "file:///ws" }] },
    watcher: { watch: () => ({ onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => undefined }) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  store.onWillSave((document) => manager.events.onDocumentWillSave(document));
  return { store, written, messages };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("a save applies the repair before the file is written, as one change", async () => {
  const { store, written } = memorySession();
  const document = store.add("file:///ws/a.md", OLD, "/ws/a.md");
  assert.equal(await store.save(document), true);
  assert.equal(document.getText(), REPAIRED);
  assert.deepEqual(written, [REPAIRED]);
  assert.equal(store.applied.length, 1);
  assert.equal(document.isDirty, false);
  // A second save finds nothing to repair.
  await store.save(document);
  assert.equal(store.applied.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S2
test("a save of a document with no comment, or no misplaced marker, applies no edit", async () => {
  const { store, written } = memorySession();
  for (const text of ["# Title\n\nText.\n", REPAIRED]) {
    const document = store.add(`file:///ws/${written.length}.md`, text, `/ws/${written.length}.md`);
    await store.save(document);
    assert.equal(document.getText(), text);
    assert.equal(written.at(-1), text);
  }
  assert.deepEqual(store.applied, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S3
test("with preview.showComments off the save goes on unchanged and no message is shown", async () => {
  const { store, written, messages } = memorySession({ showComments: false });
  const document = store.add("file:///ws/a.md", OLD, "/ws/a.md");
  assert.equal(await store.save(document), true);
  assert.equal(document.getText(), OLD);
  assert.deepEqual(written, [OLD]);
  assert.deepEqual(messages, []);
  assert.deepEqual(store.applied, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S3
test("the repair runs with the workspace untrusted", async () => {
  const { store, messages } = memorySession({ trusted: false });
  const document = store.add("file:///ws/a.md", OLD, "/ws/a.md");
  await store.save(document);
  assert.equal(document.getText(), REPAIRED);
  assert.deepEqual(messages, []);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S7
test("a save moves a start marker that shares the line of a thread block, and both threads stay valid", async () => {
  const { store, written } = memorySession();
  const block = (id: string): string => `<!-- COMMENT:t_${id}:thread\n<comment id="c_${id}" name="Ada" date="2026-12-03T13:00:00.000Z">\nwhy?\n</comment>\n-->`;
  const shared = `First <!-- COMMENT:t_1:start -->words<!-- COMMENT:t_1:end -->.\n\n${block("1")}<!-- COMMENT:t_2:start -->\n\n> Quoted<!-- COMMENT:t_2:end --> words.\n\n${block("2")}\n`;
  const fixed = `First <!-- COMMENT:t_1:start -->words<!-- COMMENT:t_1:end -->.\n\n${block("1")}\n\n> <!-- COMMENT:t_2:start -->\n> Quoted<!-- COMMENT:t_2:end --> words.\n\n${block("2")}\n`;
  const document = store.add("file:///ws/shared.md", shared, "/ws/shared.md");
  assert.equal(document.getText(), shared);
  assert.equal(await store.save(document), true);
  assert.equal(document.getText(), fixed);
  assert.deepEqual(written, [fixed]);
  assert.equal(store.applied.length, 1);
  // Nothing more to repair.
  await store.save(document);
  assert.equal(store.applied.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-055#S1
test("opening writes nothing; the next save writes the old forms of a body word in the catalogue's place", async () => {
  const { store, written } = memorySession();
  const end = "<!-- COMMENT:t_1:end -->";
  const old = `Intro.\n\n:::{note}\n- one${START}\n- Inner${end} two\n:::\n\n${BLOCK}\n`;
  const fixed = `Intro.\n\n:::{note}\n- one\n- ${START}\n  Inner${end} two\n:::\n\n${BLOCK}\n`;
  const document = store.add("file:///ws/body.md", old, "/ws/body.md");
  // Opened, it is as it was written: no edit, no write.
  assert.equal(document.getText(), old);
  assert.deepEqual(store.applied, []);
  assert.deepEqual(written, []);
  assert.equal(await store.save(document), true);
  assert.equal(document.getText(), fixed);
  assert.deepEqual(written, [fixed]);
  assert.equal(store.applied.length, 1);
  await store.save(document);
  assert.equal(store.applied.length, 1);
});
