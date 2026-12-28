/**
 * The setting of hidden comments in VS Code (CR 720): a change of the list renders each open preview
 * again, a change that leaves it the same renders nothing, and the renders a session makes beside
 * the preview follow the list of the shown one.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { mock, test } from "node:test";

import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { PREVIEW_CONFIGURATION_SECTION } from "../../src/core/configuration/previewConfiguration";
import { createMystRenderContext } from "../../src/core/render/mystRenderContext";
import { resetRenderHooksForTests, setRenderOverrideForTests } from "../../src/core/render/renderPipeline";
import type { RenderResult } from "../../src/core/render/renderPipeline";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { renderBaselineContent } from "../../src/session/features/baselineDiff";
import { placementInputOf } from "../../src/session/features/placementContext";
import { PreviewManager } from "../../src/session/previewManager";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { nodeHostPorts } from "./nodeHostPorts";

/** The debounce of a preview's queue (`debounceMs` in `src/session/sessionFactory.ts`). */
const QUEUE_DEBOUNCE_MS = 40;

const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });

/** One preview of one document, on fake timers; `renders` holds the list each finished render used. */
async function fixture(initial: Record<string, unknown> = {}) {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-hidden-comments-"));
  const text = "# Title\n\n<!-- markspec:begin -->\nText.\n";
  const file = path.join(root, "a.md");
  fs.writeFileSync(file, text);
  const store = createMemoryDocumentStore();
  const document = store.add("file:///w/a.md", text, file);
  const settingsFile = path.join(root, "settings.json");
  fs.writeFileSync(settingsFile, "{}\n");
  const settingsDocument = store.add("file:///w/settings.json", "{}\n", settingsFile);
  const values: Record<string, unknown> = { ...initial };
  let activeDocument = document;
  const host = {
    ...nodeHostPorts,
    files: createNodeFileSystem(),
    documents: store,
    editors: { active: () => ({ document: activeDocument }) },
    settings: {
      section: () => ({ get: <T>(key: string, fallback: T): T => (key in values ? values[key] as T : fallback) }),
    },
    capabilities: { processes: false },
    workspace: { trusted: true, folders: () => [{ path: root }], folderOf: () => ({ path: root }) },
    watcher: {
      watch: () => ({
        onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => undefined,
      }),
    },
    ui: { setPreviewEditing: () => undefined },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const renders: Array<readonly string[]> = [];
  manager.rendering.handleQueueState = ((_session: unknown, state: { phase: string; result?: RenderResult }) => {
    if (state.phase === "ready" && state.result) renders.push(state.result.stage.hiddenComments ?? []);
  }) as never;
  manager.scroll.restorePreviewState = (() => undefined) as never;
  manager.rendering.setResourceRoots = (() => undefined) as never;
  manager.rendering.assignWebviewHtml = (() => undefined) as never;
  manager.rendering.updatePreview = (() => Promise.resolve()) as never;
  setRenderOverrideForTests(() => Promise.resolve({ html: "<p>x</p>" }));

  const shown: Array<() => void> = [];
  const panel = {
    visible: true, active: false, html: "", title: "", cspSource: "csp", assets: {}, bundleRoot: undefined, column: 1,
    setResourceRoots: () => undefined,
    postMessage: () => Promise.resolve(true),
    onDidReceiveMessage: noEvent, onDidChangeLayout: noEvent, onDidDispose: noEvent,
    onDidChangeViewState: (listener: () => void) => { shown.push(listener); return noEvent(); },
    dispose: () => undefined,
  };
  const session = manager.createSession(panel as never, document, { path: root } as never);

  const settle = async (): Promise<void> => {
    for (let turn = 0; turn < 5; turn += 1) await new Promise<void>((resolve) => setImmediate(resolve));
  };
  const advance = async (): Promise<void> => {
    await settle();
    mock.timers.tick(QUEUE_DEBOUNCE_MS);
    await settle();
  };
  const first = manager.requestDocument(session, document);
  await advance();
  await first;

  return {
    session, renders, advance,
    /** Writes the setting and reports the change of the preview section, as VS Code does. */
    async change(key: string, value: unknown): Promise<void> {
      values[key] = value;
      manager.events.onSettingsChanged({ affects: (section) => section === PREVIEW_CONFIGURATION_SECTION });
      await advance();
    },
    /** The user edits `settings.json`: it is the active editor when the change arrives. */
    openSettingsFile: (): void => { activeDocument = settingsDocument; },
    async setVisible(visible: boolean): Promise<void> {
      panel.visible = visible;
      shown.forEach((listener) => listener());
      await advance();
    },
    cleanup: (): void => {
      mock.timers.reset();
      resetRenderHooksForTests();
      manager.disposeAll(false);
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C10: a change of the list renders the open preview again", async () => {
  const f = await fixture();
  try {
    assert.deepEqual(f.renders, [[]]);
    await f.change("hiddenComments", [" markspec: "]);
    assert.deepEqual(f.renders, [[], ["markspec:"]]);
    await f.change("hiddenComments", []);
    assert.deepEqual(f.renders, [[], ["markspec:"], []]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C10: the preview renders its own document when settings.json is the active editor", async () => {
  const f = await fixture();
  try {
    f.openSettingsFile();
    await f.change("hiddenComments", ["markspec:"]);
    assert.deepEqual(f.renders, [[], ["markspec:"]]);
    assert.equal(f.session.document?.id, "file:///w/a.md");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C10: a hidden preview renders with the new list when it is shown", async () => {
  const f = await fixture();
  try {
    await f.setVisible(false);
    await f.change("hiddenComments", ["markspec:"]);
    assert.equal(f.renders.length, 1, "nothing renders while hidden");
    await f.setVisible(true);
    assert.deepEqual(f.renders, [[], ["markspec:"]]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S14
test("CR-720 C10: with a block editor open the render waits until it closes", async () => {
  const f = await fixture();
  try {
    f.session.edits.lock.openPageEditor("e1");
    await f.change("hiddenComments", ["markspec:"]);
    assert.equal(f.renders.length, 1, "the editor keeps its page");
    for (const work of f.session.edits.lock.release()) work();
    await f.advance();
    assert.deepEqual(f.renders, [[], ["markspec:"]]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S15
test("CR-720 C11: a change that leaves the list the same renders nothing", async () => {
  const f = await fixture({ hiddenComments: ["markspec:"] });
  try {
    await f.change("showComments", false);
    // Written another way, the same list: spaces around an entry and an empty entry count for nothing.
    await f.change("hiddenComments", ["", " markspec: "]);
    assert.deepEqual(f.renders, [["markspec:"]]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S16
test("CR-720 C12: the text a comparison renders has no chip for a listed comment", async () => {
  const stage: any = {
    activeDocumentPath: "/ws/doc.md",
    activeDocumentIdentity: "file:///ws/doc.md",
    activeDocumentRevision: 4,
    requestId: 9,
    hiddenComments: ["markspec:"],
  };
  const manager: any = {
    host: { capabilities: { processes: false }, workspace: { trusted: true }, files: createNodeFileSystem() },
    plantUml: { engineFor: () => "builtin" },
    rendering: {
      runtimeContext: () => ({
        documentId: stage.activeDocumentIdentity,
        revision: stage.activeDocumentRevision,
        requestId: stage.requestId,
        activeSourceFile: stage.activeDocumentPath,
      }),
    },
  };
  const preview: any = {
    workspaceRoot: "/ws",
    restrictedReads: false,
    plantUmlConfiguration: {},
    configuration: {},
    panel: { assets: fakeAssetResolver({ cspSource: "vscode-resource:", url: (filePath) => `vscode-resource:${filePath}` }) },
  };
  const html = await renderBaselineContent(manager, preview, stage, "<!-- markspec:begin -->\n\nOld.\n\n<!-- a note -->\n");
  assert.ok(html !== undefined);
  assert.doesNotMatch(html, /markspec/u);
  assert.match(html, /a note/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-024#S16
test("CR-720 C12: a review comment is added beside a listed comment, which stays as written", async () => {
  const source = "<!-- markspec:begin -->\n\nThe paragraph.\n\n<!-- markspec:end -->\n";
  const input = placementInputOf({
    workspaceRoot: "/ws",
    restrictedReads: false,
    stage: { activeDocumentPath: "/ws/doc.md", hiddenComments: ["markspec:"] },
  } as never);
  const context = input && createMystRenderContext(input, createNodeFileSystem());
  assert.deepEqual(context?.hiddenComments, ["markspec:"]);
  const placed = await planNewThread(source, { kind: "block", line: 3, endLine: 3 }, {
    id: "t_1",
    resolved: false,
    comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-28T10:00:00.000Z", body: "why?" }],
  }, context);
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  let written = source;
  for (const edit of [...placed.edits].sort((a, b) => b.start - a.start)) {
    written = written.slice(0, edit.start) + edit.text + written.slice(edit.end);
  }
  assert.match(written, /^<!-- markspec:begin -->$/mu);
  assert.match(written, /^<!-- markspec:end -->$/mu);
});
