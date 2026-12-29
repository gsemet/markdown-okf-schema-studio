/**
 * What the preview renderer is told of the visibility of the previews (CR 729): it keeps its thread
 * while one preview is visible.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { PreviewManager } from "../../src/session/previewManager";
import { nodeHostPorts } from "./nodeHostPorts";

const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });

/** A panel the test shows, hides and closes, as the editor does. */
function fakePanel() {
  const viewState: Array<() => void> = [];
  const closed: Array<() => void> = [];
  const panel = {
    visible: true, active: false, html: "", title: "", cspSource: "csp", assets: {}, bundleRoot: undefined,
    column: 1,
    setResourceRoots: () => undefined,
    postMessage: () => Promise.resolve(true),
    onDidReceiveMessage: noEvent, onDidChangeLayout: noEvent,
    onDidChangeViewState: (listener: () => void) => { viewState.push(listener); return noEvent(); },
    onDidDispose: (listener: () => void) => { closed.push(listener); return noEvent(); },
    dispose: () => undefined,
  };
  return {
    panel,
    setVisible(visible: boolean): void {
      panel.visible = visible;
      viewState.forEach((listener) => listener());
    },
    close: (): void => { closed.forEach((listener) => listener()); },
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S5
test("the renderer is told whether at least one preview is visible", () => {
  let visible: boolean | undefined;
  const store = createMemoryDocumentStore();
  const document = store.add("file:///w/a.md", "# A\n", "/w/a.md");
  const host = {
    ...nodeHostPorts,
    files: createNodeFileSystem(),
    documents: store,
    editors: { active: () => undefined },
    settings: { section: () => ({ get: <T>(_key: string, fallback: T): T => fallback }) },
    capabilities: { processes: false },
    workspace: { trusted: true, folders: () => [], folderOf: () => undefined },
    watcher: { watch: () => ({ onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => undefined }) },
    ui: { setPreviewEditing: () => undefined },
    previewRenderer: {
      render: () => Promise.reject(new Error("not rendered")),
      warm: () => undefined,
      dispose: () => undefined,
      setAnyPreviewVisible: (next: boolean) => { visible = next; },
    },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  manager.scroll.restorePreviewState = (() => undefined) as never;
  manager.rendering.setResourceRoots = (() => undefined) as never;
  manager.rendering.renderIfDirty = (() => undefined) as never;

  const first = fakePanel();
  const second = fakePanel();
  manager.createSession(first.panel as never, document, undefined);
  assert.equal(visible, true, "a preview opens visible");
  manager.createSession(second.panel as never, document, undefined);
  first.setVisible(false);
  assert.equal(visible, true, "one preview is still visible");
  second.setVisible(false);
  assert.equal(visible, false, "every preview is hidden");
  first.setVisible(true);
  assert.equal(visible, true, "a hidden preview is shown");
  first.close();
  assert.equal(visible, false, "the last visible preview is closed");
  second.setVisible(true);
  manager.disposeAll(false);
  assert.equal(visible, false, "no preview is left");
});
