/** The MyST warnings the diagnostics controller puts in the host's problems list. */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { RenderResult } from "../../src/core/render/renderPipeline";
import type { DiagnosticEntry } from "../../src/host-api/diagnostics";
import { DiagnosticsController } from "../../src/session/features/diagnostics";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";

const DOCUMENT = "file:///doc.md";
const LINES = ["# Title", "", "last"];

function setUp() {
  const entries = new Map<string, readonly DiagnosticEntry[]>();
  const sessions: Array<{ disposed: boolean; documentUri: string }> = [];
  const manager = {
    host: {
      workspace: { trusted: true },
      diagnostics: { create: () => ({
        set: (id: string, list: readonly DiagnosticEntry[]) => { entries.set(id, list); },
        has: (id: string) => entries.has(id),
        delete: (id: string) => { entries.delete(id); },
        dispose: () => entries.clear(),
      }) },
    },
    sessions: () => sessions,
  };
  const controller = new DiagnosticsController(manager as unknown as PreviewManager);
  controller.start();
  const preview = { document: { id: DOCUMENT, lineCount: LINES.length, lineText: (line: number) => LINES[line]! } };
  const publish = (...lines: number[]): void => controller.publish(preview as unknown as PreviewSession, {
    stage: { activeDocumentIdentity: DOCUMENT },
    diagnostics: lines.map((line) => ({ code: "myst-extension", line, message: `line ${line}`, severity: "warning" })),
  } as unknown as RenderResult);
  const shownLines = (): number[] | undefined => entries.get(DOCUMENT)?.map((entry) => entry.range.start.line);
  return { controller, sessions, entries, publish, shownLines };
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-018#S2
test("a warning beyond the last line of the document is put on its last line", () => {
  const { publish, entries, shownLines } = setUp();
  publish(99);
  assert.deepEqual(shownLines(), [2]);
  assert.deepEqual(entries.get(DOCUMENT)![0]!.range.end, { line: 2, character: 4 });
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-018#S4
test("a new render replaces the entries, and they go when no preview shows the document", () => {
  const { controller, sessions, entries, publish, shownLines } = setUp();
  publish(1, 3);
  assert.deepEqual(shownLines(), [0, 2]);
  publish(3);
  assert.deepEqual(shownLines(), [2], "the old entries are replaced");
  publish();
  assert.deepEqual(shownLines(), []);
  publish(1);
  sessions.push({ disposed: false, documentUri: DOCUMENT });
  controller.clear(DOCUMENT);
  assert.deepEqual(shownLines(), [0], "a preview still shows the document");
  sessions[0]!.disposed = true;
  controller.clear(DOCUMENT);
  assert.equal(entries.has(DOCUMENT), false);
});
