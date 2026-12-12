/**
 * A real preview manager and one real session over files in a temporary folder, with a fake host
 * `Watcher`: what the session watches (base and pattern of each host watcher) and what its handlers do
 * with an event can be read without a real window. The render itself is not run: a test shows a
 * render result with `manager.rendering.updatePreview` or calls the controllers it is about.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { mock } from "node:test";

import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryLogger } from "../../src/host-memory/memoryLogger";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { renderPreviewDocument, type RenderResult } from "../../src/core/render/renderPipeline";
import { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { nodeHostPorts } from "./nodeHostPorts";

type Handler = (filePath: string) => void;

/** One host watcher the fake port opened. */
export interface FakeWatcher {
  base: string | undefined;
  pattern: string;
  disposed: boolean;
  changed: Set<Handler>;
  created: Set<Handler>;
  deleted: Set<Handler>;
}

/** A host `Watcher` that opens nothing: it records each watcher and lets a test fire its events. */
export function fakeWatcherPort() {
  const watchers: FakeWatcher[] = [];
  const subscribe = (set: Set<Handler>) => (handler: Handler) => {
    set.add(handler);
    return { dispose: () => { set.delete(handler); } };
  };
  return {
    watchers,
    live: () => watchers.filter((entry) => !entry.disposed),
    port: {
      watch(base: string | undefined, pattern: string) {
        const entry: FakeWatcher = {
          base, pattern, disposed: false, changed: new Set(), created: new Set(), deleted: new Set(),
        };
        watchers.push(entry);
        return {
          onDidChange: subscribe(entry.changed),
          onDidCreate: subscribe(entry.created),
          onDidDelete: subscribe(entry.deleted),
          dispose: () => { entry.disposed = true; },
        };
      },
    },
  };
}

/** What a session of {@link watchFixture} needs: the file shown, and the others of the folder. */
export interface WatchFixtureOptions {
  /** The files to write below the folder, by relative path. */
  files: Record<string, string>;
  /** The relative path of the file the session shows. */
  shown: string;
  /** False for a host that cannot watch files (`capabilities.watch`, as the web host); true by default. */
  watch?: boolean;
}

/** A session over `options.shown`, its manager, the fake watchers and the way to show a render. */
export function watchFixture(options: WatchFixtureOptions) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-watch-")));
  const write = (relative: string, text: string): string => {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return target;
  };
  for (const [relative, text] of Object.entries(options.files)) write(relative, text);
  const store = createMemoryDocumentStore();
  const fakeWatchers = fakeWatcherPort();
  const logger = createMemoryLogger();
  const files = createNodeFileSystem();
  const host = {
    ...nodeHostPorts,
    capabilities: { watch: options.watch ?? true },
    files,
    logger,
    documents: store,
    editors: { active: () => undefined },
    settings: { section: () => ({ get: <T>(_key: string, fallback: T): T => fallback }) },
    workspace: { trusted: true, folders: () => [{ path: root }], folderOf: () => ({ path: root }) },
    watcher: fakeWatchers.port,
    ui: { setPreviewEditing: () => undefined },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  Object.assign(manager.scroll, { restorePreviewState: () => undefined, markEditorSelectionInPreview: () => undefined, postPageLiveState: () => undefined });
  Object.assign(manager.rendering, {
    setResourceRoots: () => undefined,
    assignWebviewHtml: () => undefined,
    clearPendingOverlay: () => undefined,
    runtimeContext: () => ({ documentId: "", revision: 1, requestId: 1, activeSourceFile: "" }),
  });
  Object.assign(manager.diagnostics, { publish: () => undefined });
  const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });
  const posted: Array<Record<string, unknown>> = [];
  const panel = {
    visible: false, active: false, html: "", title: "", cspSource: "csp", bundleRoot: undefined, column: 1,
    assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file: string) => `webview://${file}` }),
    setResourceRoots: () => undefined,
    postMessage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); },
    onDidReceiveMessage: noEvent, onDidChangeLayout: noEvent, onDidDispose: noEvent, onDidChangeViewState: noEvent,
    dispose: () => undefined,
  };
  const shownPath = path.join(root, options.shown);
  const document = store.add(`file://${shownPath}`, fs.readFileSync(shownPath, "utf8"), shownPath);
  const session: PreviewSession = manager.createSession(panel as never, document, { path: root } as never);
  const sync = (): void => session.dependencyWatch.sync();
  /** Makes `dependencies` the files of the last good render (what a finished build records), and watches them. */
  const setDependencies = (dependencies: string[]): void => {
    (session.queue as unknown as { lastGood: unknown }).lastGood = { stage: { dependencies, dispose: () => undefined } };
    sync();
  };

  /** Renders the current text of the shown document, as the queue does, and shows the result. */
  const show = async (): Promise<RenderResult> => {
    const result = await renderPreviewDocument({
      files,
      document: { uri: { scheme: "file", fsPath: shownPath }, languageId: "markdown", version: document.revision, getText: () => document.getText() },
      workspaceRoot: root,
      requestId: document.revision,
      documentIdentity: document.id,
      revision: document.revision,
      isWorkspaceTrusted: () => true,
      allowUntrusted: true,
      plantUmlEngine: "builtin",
    });
    await manager.rendering.updatePreview(session, result);
    return result;
  };
  /** Replaces the whole text of the shown document. */
  const setText = async (text: string): Promise<void> => {
    await store.applyEdits(document, [{ start: 0, end: document.getText().length, text }]);
  };
  /** Fires `kind` for `filePath` on the host watchers of its folder (only those of `pattern` when given). */
  const emit = (kind: "changed" | "created" | "deleted", filePath: string, pattern?: string): void => {
    for (const watcher of fakeWatchers.live().filter((entry) => entry.base === path.dirname(filePath) && (pattern === undefined || entry.pattern === pattern))) {
      for (const handler of [...watcher[kind]]) handler(filePath);
    }
  };
  return {
    root, manager, session, document, store, fakeWatchers, logger, posted, shownPath, write, show, setText, emit, sync, setDependencies,
    cleanup: () => {
      mock.restoreAll();
      manager.disposeAll(false);
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
