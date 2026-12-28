/**
 * The fixture of the comment action tests (CR 602, CR-632): the real `PreviewManager` over an in-memory
 * document store, one preview whose page is a stub panel that records its posts.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after } from "node:test";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import type { PreviewRenderer } from "../../src/host-api/previewRenderer";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { PreviewManager } from "../../src/session/previewManager";
import { PreviewSession } from "../../src/session/previewSession";
import { nodeHostPorts } from "./nodeHostPorts";

export const DATE = "2026-12-03T13:00:00.000Z";
export const BLOCK = serializeThreadBlock("t_1", false, [{ id: "c_1", author: "Ada", createdAt: DATE, body: "first" }], "\n");
export const TEXT = [
  "# Title", "", `A ${markerText("t_1", "start")}passage${markerText("t_1", "end")} here.`, "", BLOCK, "", "After the thread.", "",
].join("\n");

export const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-thread-change-")));
export const FILE = path.join(root, "a.md");
fs.writeFileSync(FILE, TEXT);
after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

export const settle = async (): Promise<void> => {
  for (let index = 0; index < 30; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

const notFound = (): Error => Object.assign(new Error("not found"), { code: "ENOENT" });

/** A `conf.py` that enables some MyST extensions: the shown page is rendered with them. */
export const conf = { text: 'extensions = ["myst_parser"]\nmyst_enable_extensions = ["colon_fence"]\n' };

/** What the Problems panel holds, by document: the sink the host's diagnostics collection is faked with. */
export const problems = new Map<string, readonly { range: { start: { line: number } }; message: string }[]>();

export function fixture(options: {
  diagnostics?: unknown[]; dependencies?: string[]; sidecar?: string; conf?: boolean; text?: string; trusted?: boolean;
  /** The render worker of the host: none by default, so the session does the work itself. */
  previewRenderer?: PreviewRenderer;
} = {}) {
  const text = options.text ?? TEXT;
  const confPath = path.join(root, "conf.py");
  /** The comments file the controller reads and writes: one text, in memory. */
  const sidecar: { path: string; text: string | undefined } = { path: FILE.replace(/\.md$/u, ".comments.json"), text: options.sidecar };
  const files = {
    stat: async (file: string) => {
      if (options.conf && file === confPath) return { kind: "file", size: conf.text.length, mtimeMs: 1 };
      if (file !== sidecar.path || sidecar.text === undefined) throw notFound();
      return { kind: "file", size: Buffer.byteLength(sidecar.text) };
    },
    readFile: async (file: string) => {
      if (options.conf && file === confPath) return new TextEncoder().encode(conf.text);
      if (file !== sidecar.path || sidecar.text === undefined) throw notFound();
      return new TextEncoder().encode(sidecar.text);
    },
    writeFile: async (file: string, data: Uint8Array) => { sidecar.text = new TextDecoder().decode(data); void file; },
    rename: async (from: string, to: string) => { void from; void to; },
    delete: async () => { sidecar.text = undefined; },
    isSymbolicLink: async () => false,
    realpath: async (file: string) => file,
  };
  const store = createMemoryDocumentStore();
  const document = store.add(store.idOf(FILE), text, FILE);
  const host = {
    ...nodeHostPorts,
    files,
    documents: store,
    capabilities: { editorPairing: false },
    diagnostics: {
      create: () => ({
        set: (id: string, entries: never) => { problems.set(id, entries); },
        has: (id: string) => problems.has(id),
        delete: (id: string) => { problems.delete(id); },
        dispose: () => undefined,
      }),
    },
    ...(options.trusted ? { workspace: { trusted: true } } : {}),
    ...(options.previewRenderer ? { previewRenderer: options.previewRenderer } : {}),
    editors: { active: () => undefined },
    settings: { section: () => ({ get: (_key: string, fallback: unknown) => fallback }) },
    vcs: { userName: async () => "Ada" },
    logger: { error: () => undefined, warn: () => undefined, info: () => undefined },
    watcher: { watch: () => ({ onDidCreate: () => ({ dispose() {} }), onDidChange: () => ({ dispose() {} }), onDidDelete: () => ({ dispose() {} }), dispose() {} }) },
    ui: { setPreviewEditing: () => undefined, showWarning: () => Promise.resolve(undefined) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  store.onDidChange((event) => manager.events.onDocumentChanged(event));
  /** Another preview of the document, with its own page. */
  const show = () => {
    const posted: Array<Record<string, any>> = [];
    const panel = {
      active: true,
      visible: true,
      html: "<html>the record</html>",
      postMessage: (message: Record<string, unknown>) => {
        posted.push(message);
        return Promise.resolve(true);
      },
    };
    const preview = new PreviewSession({
      panel, followsActiveEditor: false, document, documentUri: document.id, workspaceRoot: root,
      sessionRoots: [], navigationRoots: [], workspaceFolder: undefined, restrictedReads: false, webview: { html: "<html><body><main id='sphinx-myst-preview-content'></main></body></html>" },
      states: {}, state: undefined, status: "success", configuration: { incrementalUpdates: true, showComments: true },
      plantUmlConfiguration: {}, plantUmlEngineSettings: {}, frontmatterConfiguration: {},
      rootSources: { bundleRoot: "user", projectRoot: "user" }, settingsDiagnostics: [], mode: "read-write",
    } as never);
    preview.stage = {
      activeDocumentIdentity: document.id, activeDocumentPath: FILE, activeDocumentRevision: document.revision, requestId: 1,
      sourceText: text, dependencies: options.dependencies ?? [],
      // What the shown render used (the pipeline keeps it on the stage), not what the conf.py says now.
      ...(options.conf ? { enabledMystExtensions: ["colon_fence"] } : {}), diagnostics: options.diagnostics ?? [],
    } as never;
    preview.page.readyRequestId = 1;
    preview.queue = { getState: () => ({ phase: "idle" }), cancel: () => undefined, clearLastGood: () => undefined, dispose: () => undefined } as never;
    (manager as unknown as { live: Set<PreviewSession> }).live.add(preview);
    return { preview, posted };
  };
  const { preview, posted } = show();
  const renders: Array<unknown> = [];
  manager.rendering.refreshPreviewDocument = (...args: unknown[]) => { renders.push(args[2]); return Promise.resolve() as never; };
  const sourceTexts: number[] = [];
  manager.view.postSourceText = (_preview: PreviewSession, requestId: number) => { sourceTexts.push(requestId); };
  const request = (type: string, extra: Record<string, unknown>) => manager.handlePageMessage(preview, {
    type, documentId: document.id, revision: preview.stage!.activeDocumentRevision, requestId: 1, ...extra,
  });
  const changes = () => posted.filter((message) => message.type === "previewThreadChange");
  const results = () => posted.filter((message) => message.type === "previewCommentResult");
  const answer = (type: "previewThreadChangeApplied" | "previewThreadChangeRefused", newRevision: number) =>
    manager.handlePageMessage(preview, { type, documentId: document.id, revision: document.revision, requestId: 1, newRevision });
  return { manager, preview, store, document, posted, renders, sourceTexts, request, changes, results, answer, show, sidecar };
}
