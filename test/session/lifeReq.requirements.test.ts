/**
 * Requirement tests of the editor reveal and pairing rules of the scroll sync controller
 * (`src/session/features/scrollSync.ts`), run on a preview manager over stub ports.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";
import * as path from "node:path";

import type { HostServices } from "../../src/host-api/index";
import { nodeHostPorts } from "./nodeHostPorts";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { EditorEchoGuard } from "../../src/core/scroll/anchorPolicy";
import { PreviewManager } from "../../src/session/previewManager";

const SOURCE = path.resolve("/workspace/active.md");
const DOCUMENT_ID = "file:///workspace/active.md";

interface StubEditor {
  fsPath: string;
  document: { id: string; lineCount: number };
  firstVisibleLine: number;
  revealLine(line: number, position: string): void;
}

function setup(options: { pairing?: boolean; lineCount?: number; editorSettings?: Record<string, unknown> } = {}) {
  const revealed: Array<{ line: number; position: string }> = [];
  const editor: StubEditor = {
    fsPath: SOURCE,
    document: { id: DOCUMENT_ID, lineCount: options.lineCount ?? 50 },
    firstVisibleLine: 0,
    revealLine: (line, position) => revealed.push({ line, position }),
  };
  const host = {
    ...nodeHostPorts,
    files: {},
    capabilities: { editorPairing: options.pairing ?? true },
    editors: { visible: () => [editor] },
    settings: { section: () => ({ get: (key: string, fallback: unknown) => options.editorSettings?.[key] ?? fallback }) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const preview = {
    documentUri: DOCUMENT_ID,
    configuration: { scrollEditorWithPreview: true, scrollPreviewWithEditor: true },
    stage: { activeDocumentPath: SOURCE },
    scroll: { echoGuard: new EditorEchoGuard() },
  };
  const scroll = manager.scroll as unknown as {
    revealFromPage(session: unknown, message: Record<string, unknown>): void;
    visibleEditorFor(session: unknown): StubEditor | undefined;
  };
  return { scroll, preview, revealed, editor };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-019#S8
test("a revealed line is clamped between the first and the last line of the document", () => {
  const { scroll, preview, revealed } = setup({ lineCount: 50 });
  scroll.revealFromPage(preview, { type: "previewReveal", line: 400 });
  scroll.revealFromPage(preview, { type: "previewReveal", line: 0 });
  scroll.revealFromPage(preview, { type: "previewReveal", line: -7 });
  scroll.revealFromPage(preview, { type: "previewReveal", line: 12 });
  assert.deepEqual(revealed.map((entry) => entry.line), [49, 0, 0, 11]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-019#S7
test("a reveal that names another source file moves nothing", () => {
  const { scroll, preview, revealed } = setup();
  scroll.revealFromPage(preview, { type: "previewReveal", line: 10, sourceFile: path.resolve("/workspace/other.md") });
  scroll.revealFromPage(preview, { type: "previewScroll", line: 10, sourceFile: path.resolve("/workspace/other.md") });
  assert.equal(revealed.length, 0, "a foreign file does not move the editor");
  scroll.revealFromPage(preview, { type: "previewReveal", line: 10, sourceFile: SOURCE });
  scroll.revealFromPage(preview, { type: "previewScroll", line: 20 });
  assert.deepEqual(revealed.map((entry) => entry.line), [9, 19], "the own file and a message without a file reveal");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-018#S7
// @tests_req SwRS-MDOKFSTUDIO-WORK-018#S8
test("a host without text editors reports no pairing", () => {
  const none = setup({ pairing: false });
  assert.equal(none.scroll.visibleEditorFor(none.preview), undefined);
  const vscode = setup({ pairing: true });
  assert.equal(vscode.scroll.visibleEditorFor(vscode.preview), vscode.editor, "an editor that shows the document is paired");
  assert.equal(vscode.scroll.visibleEditorFor({ ...vscode.preview, documentUri: "file:///workspace/other.md" }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S3
test("a new render starts at the stored anchor, else at the editor's first visible line, else nowhere", () => {
  const { scroll, preview, editor } = setup();
  const anchorOf = (candidate: unknown): number | undefined =>
    (scroll as unknown as { initialAnchorLine(session: unknown): number | undefined }).initialAnchorLine(candidate);
  const withScroll = (anchor: unknown, follow = true): unknown => ({
    ...preview,
    configuration: { ...preview.configuration, scrollPreviewWithEditor: follow },
    scroll: { ...preview.scroll, anchor },
  });

  assert.equal(anchorOf(withScroll({ documentId: DOCUMENT_ID, line: 80 })), 80, "the anchor of the shown document");
  editor.firstVisibleLine = 30;
  assert.equal(anchorOf(withScroll(undefined)), 31, "no anchor: the editor's zero-based first visible line, one-based");
  assert.equal(anchorOf(withScroll({ documentId: "file:///workspace/other.md", line: 80 })), 31, "an anchor of another document is not used");
  assert.equal(anchorOf(withScroll(undefined, false)), undefined, "no anchor and the follow setting off: none is passed");
  assert.equal(anchorOf(withScroll({ documentId: DOCUMENT_ID, line: 80 }, false)), 80, "the stored anchor does not depend on the setting");
  const unpaired = setup({ pairing: false });
  assert.equal(
    (unpaired.scroll as unknown as { initialAnchorLine(session: unknown): number | undefined }).initialAnchorLine(unpaired.preview),
    undefined, "without a visible editor of the document there is no anchor");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-020#S3
test("a panel restored after a reload keeps its saved line under the editor's sticky scroll, else follows the editor", () => {
  // The first initial anchor of a restored panel, `first` being the editor's one-based first visible line.
  const restored = (first: number, editorSettings?: Record<string, unknown>): Array<number | undefined> => {
    const { scroll, preview, editor } = setup({ ...(editorSettings ? { editorSettings } : {}) });
    editor.firstVisibleLine = first - 1;
    const panel = { ...preview, scroll: { ...preview.scroll, restoredLine: 95 } };
    const anchorOf = (): number | undefined =>
      (scroll as unknown as { initialAnchorLine(session: unknown): number | undefined }).initialAnchorLine(panel);
    return [anchorOf(), anchorOf()];
  };
  const off = { "stickyScroll.enabled": false };

  assert.deepEqual(restored(90), [95, 95], "the five lines VS Code keeps above a revealed line: the saved place, then kept");
  assert.deepEqual(restored(95), [95, 95]);
  assert.deepEqual(restored(89), [89, 89], "the editor is above the saved place: it leads");
  assert.deepEqual(restored(96), [96, 96], "the editor is below the saved place: it leads");
  assert.deepEqual(restored(90, off), [90, 90], "without sticky scroll a revealed line is the first visible one");
  assert.deepEqual(restored(95, off), [95, 95]);
  assert.deepEqual(restored(85, { "stickyScroll.maxLineCount": 10 }), [95, 95]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-052#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S12
test("only a Studio tab in the pair's Studio pane is told it is in a source/Studio pair", () => {
  const { scroll } = setup();
  const inPair = scroll as unknown as { inSourceStudioPair(session: unknown): boolean };
  const manager = (scroll as unknown as { manager: { sourceStudioPair: unknown } }).manager;
  const studioTab = { inStudioTab: true, panel: { column: 2 } };
  assert.equal(inPair.inSourceStudioPair(studioTab), false, "no pair: no pane is the Studio pane");
  manager.sourceStudioPair = { isStudioPane: (column: number | undefined) => column === 2, anchorModeChanged: () => undefined };
  assert.equal(inPair.inSourceStudioPair(studioTab), true);
  assert.equal(inPair.inSourceStudioPair({ inStudioTab: true, panel: { column: 1 } }), false, "the source pane's column");
  assert.equal(inPair.inSourceStudioPair({ inStudioTab: false, panel: { column: 2 } }), false, "a side preview panel is no Studio tab");
});
