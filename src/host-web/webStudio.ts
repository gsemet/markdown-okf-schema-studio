/**
 * The web Studio: what `createStudio` runs once its module is loaded (`index.ts` loads this one at
 * the first call). It builds the web host, a `PreviewManager` and one session for the document, in a
 * sandboxed frame, and answers the `Studio` API over them. The asset lookup is a parameter, so a test
 * gives it fakes; so is the frame. No Node built-ins.
 */

import { PREVIEW_CONFIGURATION_SECTION } from "../core/configuration/previewConfiguration";
import { normalizeHiddenComments } from "../core/configuration/settingsRegistry";
import type { TextEdit } from "../core/edits/textEdit";
import type { PageAssetName } from "../core/preview/standalonePage";
import type { PageIdentity } from "../core/protocol/envelope";
import type { PreviewKeyDownMessage } from "../core/protocol/pageToHost";
import { HIDDEN_CONTROLS, isStudioMode, type StudioMode } from "../core/protocol/studioMode";
import { rebaseBlockRange } from "../core/state/blockRange";
import type { ColorTheme } from "../host-api/colorTheme";
import type { HostDocument } from "../host-api/documentStore";
import type { HostServices } from "../host-api/index";
import type { KeyValueStore } from "../host-api/keyValueStore";
import type { Logger } from "../host-api/logger";
import type { PanelGroups } from "../host-api/previewPanel";
import { createEndpointRenderer } from "../host-memory/endpointRenderer";
import { PreviewManager } from "../session/previewManager";
import type { PreviewSession } from "../session/previewSession";
import { revisionOfStage } from "../session/sessionDocuments";
import type { Studio, StudioOptions, StudioTheme } from "./types";
import { replacementEdit } from "./textChanges";
import { createWebDocumentStore, type WebDocumentStore } from "./webDocumentStore";
import { createWebFiles, internalPathOf, isAppPath, type WebFiles } from "./webFiles";
import { createWebHost } from "./webHost";
import { createIframeFrame, createWebPanel, type PageFrame, type WebPanel } from "./webPanel";
import { createWebPreferences } from "./webPreferences";
import { createWebUi, type ClipboardLike, type WebUi } from "./webUi";
import { sharedBlobWorkers, type SharedRenderWorkers } from "./webWorker";

/** Why `dispose()` was refused: the text being typed did not reach the document in time. */
export const DISPOSE_FLUSH_FAILED = "The Studio could not write the text being edited.";
/** The notice of a `setText` that touches the block being edited. */
export const SET_TEXT_CONFLICT = "The document changed outside the Studio while a block was being edited. Your edit is kept.";
/** The label of the notice's action that takes the new text. */
export const RELOAD_LABEL = "Reload";

/** The text of an asset of the build: a page asset, or the render worker's script. */
export type StudioAssets = (name: PageAssetName | "render-worker") => Promise<string | undefined>;

/** What `createWebStudio` takes besides the options of `createStudio`: the parts a test replaces. */
export interface WebStudioEnvironment {
  /** The text of the page and worker assets. */
  assets: StudioAssets;
  /** The frame of the page; the sandboxed `iframe` in the container by default. */
  frame?: PageFrame;
  /** The reader's choices; the guarded `localStorage` by default. */
  preferences?: KeyValueStore;
  /** The clipboard; `navigator.clipboard` by default. */
  clipboard?: ClipboardLike;
  /** The render workers of the realm; the shared blob worker by default (no render worker when the build has no script). */
  workers?: SharedRenderWorkers;
  logger?: Logger;
}

/** What a test of the web Studio reaches into. */
export interface WebStudioInternals {
  host: HostServices;
  manager: PreviewManager;
  session: PreviewSession;
  panel: WebPanel;
  store: WebDocumentStore;
  files: WebFiles;
  ui: WebUi;
  document: HostDocument;
}

/** The Studio, and what a test reaches into. */
export interface WebStudioParts {
  studio: Studio;
  internals: WebStudioInternals;
}

const NO_GROUPS: PanelGroups = {
  lockNewPanelGroup: () => Promise.resolve(false),
  release: () => undefined,
};

const themeKind = (theme: StudioTheme): number => (theme === "dark" ? 2 : 1);

const isStringList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

function assertOptions(options: StudioOptions): void {
  if (typeof options.path !== "string" || options.path === "" || !isAppPath(options.path)) {
    throw new TypeError("createStudio: `path` must be a POSIX path relative to the project root, with no `.` or `..` segment.");
  }
  if (typeof options.text !== "string") throw new TypeError("createStudio: `text` must be a string.");
  if (options.hiddenComments !== undefined && !isStringList(options.hiddenComments)) {
    throw new TypeError("createStudio: `hiddenComments` must be a list of strings.");
  }
  if (options.mode !== undefined && !isStudioMode(options.mode)) throw new TypeError(`createStudio: unknown mode "${String(options.mode)}".`);
  if (options.theme !== "light" && options.theme !== "dark") throw new TypeError("createStudio: `theme` must be \"light\" or \"dark\".");
  if (typeof options.onChange !== "function" || typeof options.onOpen !== "function") throw new TypeError("createStudio: `onChange` and `onOpen` are required.");
  if (!options.files || typeof options.files.read !== "function" || typeof options.files.list !== "function" || typeof options.files.url !== "function") {
    throw new TypeError("createStudio: `files` needs `read`, `list` and `url`.");
  }
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-009
// @implements_req SwRS-MDOKFSTUDIO-EMBED-010
// @implements_req SwRS-MDOKFSTUDIO-EMBED-011
/** Creates the web Studio in `container`, and what a test reaches into. Resolves once the page shows the document. */
export async function createWebStudioParts(
  container: HTMLElement,
  options: StudioOptions,
  environment: WebStudioEnvironment,
): Promise<WebStudioParts> {
  assertOptions(options);
  const logger = environment.logger;
  const files = createWebFiles(options.files);
  const documentPath = internalPathOf(options.path);
  files.pin(documentPath);
  const store = createWebDocumentStore({
    load: async (id) => new TextDecoder().decode(await files.readFile(store.pathOf(id))),
  });
  const documentId = store.idOf(documentPath);
  const document = store.add(documentId, options.text, documentPath);
  const theme = { kind: themeKind(options.theme) };
  const colorTheme: ColorTheme = theme;
  // Plain copies, so a reactive array of the application still crosses to the render worker.
  const hidden = { list: [...(options.hiddenComments ?? [])] };

  const frame = environment.frame ?? createIframeFrame(container);
  const panel = createWebPanel({ frame, files, assets: (name) => environment.assets(name), ...(logger ? { logger } : {}) });
  let session: PreviewSession | undefined;
  const identity = (): PageIdentity | undefined => {
    const stage = session?.stage;
    return stage ? { documentId: stage.activeDocumentIdentity, revision: revisionOfStage(stage), requestId: stage.requestId } : undefined;
  };
  const ui = createWebUi({
    files,
    identity,
    post: (message) => panel.postMessage(message),
    answers: panel.webMessages,
    ...(environment.clipboard ? { clipboard: environment.clipboard } : {}),
  });

  // The source renders run in the realm's shared worker when the build has the script.
  const workerText = await environment.assets("render-worker").catch(() => undefined);
  const worker = workerText === undefined ? undefined : (environment.workers ?? sharedBlobWorkers).acquire(workerText);
  const renderer = worker ? createEndpointRenderer(files, () => worker.start()) : undefined;

  const host = createWebHost({
    documents: store,
    files,
    ui,
    theme: colorTheme,
    hiddenComments: hidden,
    ...(options.userName ? { userName: options.userName } : {}),
    documentFolder: internalPathOf(options.path.includes("/") ? options.path.slice(0, options.path.lastIndexOf("/")) : ""),
    onOpen: (target) => options.onOpen(target),
    ...(renderer ? { renderer } : {}),
    ...(logger ? { logger } : {}),
  });
  const manager = new PreviewManager(host, NO_GROUPS);
  manager.choices.load(environment.preferences ?? createWebPreferences());
  const folder = host.workspace.folders()[0];
  manager.choices.refreshThreadAuthor(folder?.id);
  manager.studio.initialMode = options.mode ?? "readwrite";
  manager.studio.initialHiddenControls = HIDDEN_CONTROLS;

  const preview = manager.createSession(panel, document, host.workspace.folderOf(documentPath), undefined, false);
  session = preview;
  preview.inStudioTab = true;

  /** The last text `onChange` was given, or the application gave with `setText`. */
  let lastEmitted = options.text;
  let finished = false;
  /** The text of a `setText` held back by the block being edited. */
  let held: string | undefined;
  const emitIfChanged = (): void => {
    const text = document.getText();
    if (text === lastEmitted) return;
    lastEmitted = text;
    try {
      options.onChange(text);
    } catch (error) {
      logger?.error("onChange threw.", error);
    }
  };
  const changes = store.onDidChange((event) => {
    if (event.document.id !== documentId) return;
    manager.events.onDocumentChanged(event);
    emitIfChanged();
  });

  /** Gives the key back to the application: a new `keydown` on the container (never `preventDefault`). */
  const handBack = (key: PreviewKeyDownMessage): void => {
    const view = container.ownerDocument?.defaultView;
    const KeyEvent = view?.KeyboardEvent ?? globalThis.KeyboardEvent;
    container.dispatchEvent(new KeyEvent("keydown", {
      key: key.key,
      code: key.code,
      ctrlKey: key.ctrlKey,
      metaKey: key.metaKey,
      shiftKey: key.shiftKey,
      altKey: key.altKey,
      bubbles: true,
    }));
  };
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-015
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-007
  const keys = panel.webMessages((message) => {
    if (finished || message.type !== "previewKeyDown" || message.documentId !== documentId) return;
    const modifier = message.ctrlKey || message.metaKey;
    const key = message.key.toLowerCase();
    if (modifier && !message.altKey && key === "z") {
      if (preview.mode !== "readonly") {
        if (message.shiftKey) store.redo(documentId);
        else store.undo(documentId);
      }
      return;
    }
    if (message.ctrlKey && !message.metaKey && !message.shiftKey && !message.altKey && key === "y") {
      if (preview.mode !== "readonly") store.redo(documentId);
      return;
    }
    if (modifier && !message.shiftKey && !message.altKey && key === "s") {
      void manager.edits.flushSession(preview).then(() => undefined, () => undefined).then(() => {
        if (finished) return;
        emitIfChanged();
        handBack(message);
      });
      return;
    }
    handBack(message);
  });

  /** True when applying `edit` would reach the block being edited, or a text not yet written. */
  const touchesOpenEdit = (edit: TextEdit): boolean => {
    const { active, lock } = preview.edits;
    const change = { rangeOffset: edit.start, rangeLength: edit.end - edit.start, text: edit.text };
    if (active) {
      if (active.pendingText !== undefined || active.finalRequested) return true;
      if (rebaseBlockRange({ start: active.sourceStartOffset, length: active.lastSavedText.length }, [change]) === "conflict") return true;
    }
    const cell = lock.pageCellEditorRange;
    if (cell && rebaseBlockRange(cell, [change]) === "conflict") return true;
    // An editor the host knows no range of: any change may reach it.
    return lock.pageEditorOpen && !active && !cell;
  };
  const apply = (text: string): void => {
    held = undefined;
    lastEmitted = text;
    store.setText(documentId, text);
  };

  /** True when the notice of the held text was shown to no page: it is offered again when a page is ready. */
  let awaitingPage = false;
  /** Holds `text` (a `setText` that reaches the open edit) and offers the reader to reload it. */
  const offerReload = (text: string): void => {
    held = text;
    awaitingPage = false;
    void ui.warnWithAction(SET_TEXT_CONFLICT, RELOAD_LABEL).then((outcome) => {
      if (finished || held !== text) return;
      if (outcome.action === RELOAD_LABEL) {
        manager.edits.releaseActiveBlockEdit(preview, true);
        apply(text);
      } else if (!outcome.delivered) {
        awaitingPage = true;
      }
    });
  };
  // The page was not there to show the notice: once a page is ready the held text is looked at again
  // (the edit it reached may be gone with the page that was reloaded), and offered if it still conflicts.
  const pageReady = panel.onDidReceiveMessage((message) => {
    if (finished || !awaitingPage || held === undefined || (message as { type?: unknown }).type !== "previewReady") return;
    awaitingPage = false;
    studio.setText(held);
  });

  let disposing: Promise<void> | undefined;

  const studio: Studio = {
    setText(text) {
      if (finished) return;
      held = undefined;
      const edit = replacementEdit(document.getText(), text);
      if (!edit) return;
      if (!touchesOpenEdit(edit)) {
        apply(text);
        return;
      }
      offerReload(text);
    },
    setTheme(next) {
      if (finished || (next !== "light" && next !== "dark")) return;
      theme.kind = themeKind(next);
      manager.events.onThemeChanged();
    },
    setHiddenComments(prefixes) {
      if (finished || !isStringList(prefixes)) return;
      const next = [...prefixes];
      // The same list as the page follows: nothing to read again.
      if (JSON.stringify(normalizeHiddenComments(next)) === JSON.stringify(normalizeHiddenComments(hidden.list))) return;
      hidden.list = next;
      manager.events.onSettingsChanged({ affects: (section) => section === PREVIEW_CONFIGURATION_SECTION });
    },
    async setMode(mode: StudioMode) {
      if (finished) return;
      if (!isStudioMode(mode)) throw new TypeError(`setMode: unknown mode "${String(mode)}".`);
      await manager.studio.setMode(preview, mode);
      emitIfChanged();
    },
    refresh() {
      if (finished) return;
      files.refresh();
      manager.prepareRefresh(preview);
      manager.startRender(preview, document);
      // The render of an unchanged source keeps the page's drawings: the files they include are read again when told.
      // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
      manager.plantUml.notifyIncludesChanged(preview);
    },
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-012
    dispose() {
      if (finished) return Promise.resolve();
      if (disposing) return disposing;
      const run = (async (): Promise<void> => {
        if (!(await manager.edits.flushSession(preview))) throw new Error(DISPOSE_FLUSH_FAILED);
        emitIfChanged();
        finished = true;
        changes.dispose();
        keys.dispose();
        pageReady.dispose();
        ui.dispose();
        manager.disposeSession(preview, true);
        renderer?.dispose();
        worker?.release();
      })();
      const result = run.finally(() => { disposing = undefined; });
      disposing = result;
      return result;
    },
  };

  try {
    await manager.requestDocument(preview, document);
  } catch (error) {
    finished = true;
    changes.dispose();
    keys.dispose();
    pageReady.dispose();
    ui.dispose();
    manager.disposeSession(preview, true);
    renderer?.dispose();
    worker?.release();
    throw error;
  }
  return { studio, internals: { host, manager, session: preview, panel, store, files, ui, document } };
}

/** Creates the web Studio in `container`. */
export async function createWebStudio(container: HTMLElement, options: StudioOptions, environment: WebStudioEnvironment): Promise<Studio> {
  return (await createWebStudioParts(container, options, environment)).studio;
}
