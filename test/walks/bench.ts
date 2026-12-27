/**
 * The walk bench: a test page in Chromium driven by the real preview session, render, sanitizer,
 * page builder, content security policy and built page (`out/bundle/`), over memory ports with the
 * capabilities of VS Code. The bench stands for VS Code's webview and workbench only:
 * - the page comes from `http://127.0.0.1` with the policy the page builder wrote, and a file is
 *   served only when it lies in a folder the session allowed (`setResourceRoots`);
 * - `acquireVsCodeApi` hands the page's messages to the panel's `onDidReceiveMessage`, and
 *   `postMessage` reaches the page as a window `message` event;
 * - the workbench's part of the save key binding, read from `package.json`: it hears the key and
 *   runs the save command, which the page never posts.
 *
 * A walk acts only as the user does: it opens a document, clicks, presses a key or types in the text
 * editor. It posts no page message, calls no controller and fakes no answer of the host.
 *
 * A walk fails when its host logged an error: the check is made as the walk closes, at the end of the
 * test at the latest. A walk that expects an error takes it out of `host.errors`.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { afterEach, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { BrowserContext, Page } from "playwright-core";

import { BuildQueue } from "../../src/core/render/buildQueue";
import { globMatcher } from "../../src/core/render/documentGlob";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import type { DiagnosticEntry } from "../../src/host-api/diagnostics";
import type { DocumentStore, HostDocument } from "../../src/host-api/documentStore";
import { EventSource } from "../../src/host-api/events";
import type { HostServices } from "../../src/host-api/index";
import type { KeyValueStore } from "../../src/host-api/keyValueStore";
import type { PreviewPanel } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryHostPorts } from "../../src/host-memory/memoryHostPorts";
import { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { contentType } from "../host-web/hostServer";
import { closePages, fileBrowser, TIMEOUT_MS } from "../page/chromiumPage";
import { createPlatformMemoryFileSystem } from "../shared/memoryHostPaths";

export { TIMEOUT_MS };

const repository = path.resolve(__dirname, "../../..");
const BUNDLE = path.join(repository, "out", "bundle");
/** The workspace folder of a walk: it exists in memory only. */
const WORKSPACE = path.resolve("/studio-walk/workspace");
const PREVIEW_VIEW = "markdown-okf-schema-studio.preview";
const SAVE_COMMAND = "markdown-okf-schema-studio.saveDocument";

/** The shut-down of every walk the running test opened; each answers the errors its host logged. */
const running: Array<() => Promise<readonly string[]>> = [];

const assertNoHostError = (errors: readonly string[]): void =>
  assert.deepEqual(errors, [], "the host of the walk logged errors");

// A hook of the file, not `t.after`: when an `after` hook of a test fails, node:test skips the ones
// registered after it, which would leave a walk's own servers open; when this one fails, they all run.
afterEach(async () => {
  const errors: string[] = [];
  for (const shutDown of running.splice(0)) errors.push(...await shutDown());
  assertNoHostError(errors);
});

/** What a walk starts from. */
export interface WalkSetup {
  /** The files, by path relative to the workspace folder (`/` separators); `../` names a file outside it. */
  files: Readonly<Record<string, string | Uint8Array>>;
  /** The document opened: one of `files`. */
  open: string;
  /** Workspace trust; trusted by default. */
  trusted?: boolean;
}

/** What reached the edge of the host during a walk. */
export interface HostRecord {
  /** Every file the host wrote: the path relative to the workspace folder, and the text. */
  readonly writes: Array<{ file: string; text: string }>;
  /** Every text put on the clipboard. */
  readonly clipboard: string[];
  /** Every notification shown, as `level: message`. */
  readonly notices: string[];
  /** Every link or document the host was asked to open. */
  readonly openedLinks: string[];
  /** Every error the host logged: the walk fails on one still here as it closes. */
  readonly errors: string[];
  /** The problems the host lists now, by document. */
  readonly problems: Map<string, readonly DiagnosticEntry[]>;
}

/** An opened document with its page shown and ready. */
export interface Walk {
  /** The Playwright page that shows the preview. */
  readonly page: Page;
  readonly context: BrowserContext;
  /** The origin of the bench: the only one the walk's page has business with. */
  readonly origin: string;
  readonly host: HostRecord;
  /** Every address the browser context asked for, in order. */
  readonly requests: string[];
  /** The address the page gets for a file named relative to the workspace folder. */
  addressOf(file: string): string;
  /** The absolute path of a file named relative to the workspace folder. */
  pathOf(file: string): string;
  /** The folders the session allows the page to load from, now. */
  allowedFolders(): readonly string[];
  /** True when the preview reads with restricted reads. */
  restrictedReads(): boolean;
  /** The page as the host last assigned it. */
  pageHtml(): string;
  /** The text of a file in memory. */
  textOf(file: string): Promise<string>;
  /** The text of the opened document, saved or not. */
  documentText(): string;
  /** The user types `text` at the end of the document in the text editor beside the preview. */
  typeInEditor(text: string): Promise<void>;
  /** Closes the preview before the test ends; fails when the host logged an error. */
  close(): Promise<void>;
}

/** The save key binding of the preview, as `package.json` declares it for this platform. */
function saveChord(): { key: string; ctrl: boolean; meta: boolean; shift: boolean; alt: boolean } {
  const manifest = JSON.parse(fs.readFileSync(path.join(repository, "package.json"), "utf8")) as {
    contributes: { keybindings: Array<{ command: string; key: string; mac?: string; when?: string }> };
  };
  const binding = manifest.contributes.keybindings.find((entry) =>
    entry.command === SAVE_COMMAND && entry.when?.includes(`activeWebviewPanelId == '${PREVIEW_VIEW}'`) === true);
  if (!binding) throw new Error(`package.json binds no key to ${SAVE_COMMAND} on the preview panel.`);
  const parts = ((process.platform === "darwin" ? binding.mac : undefined) ?? binding.key).toLowerCase().split("+");
  return {
    key: parts.at(-1) ?? "",
    ctrl: parts.includes("ctrl"),
    meta: parts.includes("cmd"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
  };
}

/** True when `file` lies below one of `folders`. */
const liesIn = (folders: readonly string[], file: string): boolean => folders.some((folder) => {
  const relative = path.relative(folder, file);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
});

/** The path of the URL of a file: one segment per folder, so a relative address in the page resolves. */
const urlPathOf = (file: string): string =>
  `/fs/${path.resolve(file).split(path.sep).filter((segment) => segment !== "").map(encodeURIComponent).join("/")}`;

const fileOfUrlPath = (urlPath: string): string => {
  const segments = urlPath.slice("/fs/".length).split("/").map(decodeURIComponent);
  return path.resolve(process.platform === "win32" ? segments.join(path.sep) : `/${segments.join("/")}`);
};

/** The reader's choices, kept for the walk. */
function preferences(): KeyValueStore {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string) => values.get(key) as T | undefined,
    update: (key, value) => {
      if (value === undefined) values.delete(key);
      else values.set(key, value);
      return Promise.resolve();
    },
    keys: () => [...values.keys()],
  };
}

/** Waits until `check` is true. */
export async function until(what: string, check: () => boolean | Promise<boolean>): Promise<void> {
  const end = Date.now() + TIMEOUT_MS;
  while (!await check()) {
    if (Date.now() > end) throw new Error(`Timed out after ${TIMEOUT_MS} ms waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/**
 * Opens a preview of `setup.open` and resolves once its page shows the document and is ready, or
 * undefined after the test was skipped for the lack of Chromium (STUDIO_REQUIRE_CHROMIUM=1: it
 * fails instead). The walk is closed when the test ends, and fails then on an error of its host.
 */
export async function openWalk(t: TestContext, setup: WalkSetup): Promise<Walk | undefined> {
  if (!fs.existsSync(path.join(BUNDLE, "preview.js"))) {
    throw new Error("out/bundle/ is not built: run `npm run compile` and `npm run bundle`.");
  }
  const browser = await fileBrowser(t);
  if (!browser) return undefined;

  const record: HostRecord = { writes: [], clipboard: [], notices: [], openedLinks: [], errors: [], problems: new Map() };
  const trusted = setup.trusted ?? true;
  const pathOf = (file: string): string => path.resolve(WORKSPACE, file);
  const relativeOf = (file: string): string => path.relative(WORKSPACE, file).split(path.sep).join("/");
  const files = Object.assign(createPlatformMemoryFileSystem(), { caseInsensitivePaths: process.platform === "win32" });
  files.addDirectory(WORKSPACE);
  for (const [name, content] of Object.entries(setup.files)) {
    if (typeof content === "string") files.addFile(pathOf(name), content);
    else {
      files.addDirectory(path.dirname(pathOf(name)));
      await files.writeFile(pathOf(name), content);
    }
  }
  const inMemory = (file: string): boolean =>
    files.memory.fileExists(file.replace(/^[A-Za-z]:/u, "").split(path.sep).join("/"));

  // The server: the assigned pages, and the files of the allowed folders.
  let roots: readonly string[] = [];
  const pages = new Map<number, string>();
  const serve = async (url: URL, response: http.ServerResponse): Promise<void> => {
    const page = /^\/page\/(\d+)$/u.exec(url.pathname);
    if (page) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(pages.get(Number(page[1])));
      return;
    }
    if (!url.pathname.startsWith("/fs/")) {
      response.writeHead(404).end();
      return;
    }
    const file = fileOfUrlPath(url.pathname);
    if (!liesIn(roots, file)) {
      response.writeHead(403).end();
      return;
    }
    const body = liesIn([BUNDLE], file) ? await fs.promises.readFile(file) : Buffer.from(await files.readFile(file));
    response.writeHead(200, { "content-type": contentType(file) }).end(body);
  };
  const server = http.createServer((request, response) => {
    void serve(new URL(request.url ?? "/", "http://127.0.0.1"), response)
      .catch(() => { response.writeHead(404).end(); });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const addressOfPath = (file: string): string => `${origin}${urlPathOf(file)}`;

  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  const page = await context.newPage();
  const received = new EventSource<unknown>();
  const disposed = new EventSource<void>();
  const never = new EventSource<void>();
  let closed = false;

  // What the panel does to the page happens one step at a time, in the order asked.
  let tail: Promise<unknown> = Promise.resolve();
  const queue = <T>(step: () => Promise<T>): Promise<T> => {
    const done = tail.then(step);
    tail = done.catch((error: unknown) => {
      if (!closed) record.errors.push(`bench: ${error instanceof Error ? error.message : String(error)}`);
    });
    return done;
  };

  // The store of the documents, with the URIs of real files (memory paths are the platform's).
  const store = createMemoryDocumentStore({
    write: async (document) => {
      const file = document.path as string;
      await files.writeFile(file, new TextEncoder().encode(document.getText()));
      record.writes.push({ file: relativeOf(file), text: document.getText() });
    },
  });
  const idOf = (file: string): string => pathToFileURL(file).href;
  const documents: DocumentStore = {
    ...store,
    idOf,
    pathOf: (id) => (id.startsWith("file:") ? fileURLToPath(id) : id),
    open: async (id) => {
      const open = store.get(id);
      if (open) return open;
      const file = fileURLToPath(id);
      const text = new TextDecoder().decode(await files.readFile(file));
      return store.get(id) ?? store.add(id, text, file);
    },
    save: async (document: HostDocument) => {
      const saved = await store.save(document);
      if (saved) manager.events.onDocumentSaved(document);
      return saved;
    },
  };

  const ports = createMemoryHostPorts(files.memory);
  const folder = { id: idOf(WORKSPACE), path: WORKSPACE, name: "workspace" };
  const folderOf = (file: string) => (file === WORKSPACE || liesIn([WORKSPACE], file) ? folder : undefined);
  const notice = (level: string) => (message: string): Promise<undefined> => {
    record.notices.push(`${level}: ${message}`);
    return Promise.resolve(undefined);
  };
  const host: HostServices = {
    // As VS Code.
    capabilities: { undo: true, save: true, processes: true, watch: true, editorPairing: true, trust: true },
    documents,
    files,
    paths: {
      canonicalPath: (file) => path.resolve(file),
      sourceExists: inMemory,
      userName: () => undefined,
    },
    renderQueues: { create: (options) => new BuildQueue({ canonicalize: (file) => path.resolve(file), ...options }) },
    linkedTargets: ports.linkedTargets,
    settings: { section: () => ({ get: (_key, defaultValue) => defaultValue }), onDidChange: never.event as never },
    workspace: {
      trusted,
      onDidGrantTrust: never.event,
      folders: () => [folder],
      folderOf,
      findFiles: async (search) => {
        const matches = globMatcher(search.pattern);
        const found: string[] = [];
        const walk = async (directory: string): Promise<void> => {
          for (const [name, kind] of await files.readDirectory(directory)) {
            const file = path.join(directory, name);
            if (kind === "directory") await walk(file);
            else if (matches(path.relative(search.base, file).split(path.sep).join("/"))) found.push(file);
          }
        };
        await walk(search.base).catch(() => undefined);
        return found.slice(0, search.maxResults);
      },
    },
    ui: {
      showInformation: notice("information"),
      showWarning: notice("warning"),
      showError: notice("error"),
      pickFile: () => Promise.resolve(undefined),
      pickSaveFile: () => Promise.resolve(undefined),
      confirm: () => Promise.resolve(false),
      showProblems: () => Promise.resolve(),
      setPreviewEditing: () => undefined,
      readClipboard: () => Promise.resolve(record.clipboard.at(-1) ?? ""),
      writeClipboard: (text) => {
        record.clipboard.push(text);
        return Promise.resolve();
      },
    },
    vcs: {
      headText: () => Promise.resolve(undefined),
      userName: () => Promise.resolve(undefined),
      watchHead: () => undefined,
    },
    diagnostics: {
      create: () => ({
        set: (documentId, entries) => {
          if (entries.length > 0) record.problems.set(documentId, entries);
          else record.problems.delete(documentId);
        },
        has: (documentId) => record.problems.has(documentId),
        delete: (documentId) => void record.problems.delete(documentId),
        dispose: () => undefined,
      }),
    },
    logger: {
      error: (message, error) => void record.errors.push(`${message} ${error instanceof Error ? error.message : ""}`.trim()),
      warn: () => undefined,
      info: () => undefined,
    },
    watcher: {
      watch: () => ({
        onDidCreate: new EventSource<string>().event,
        onDidChange: new EventSource<string>().event,
        onDidDelete: new EventSource<string>().event,
        dispose: () => undefined,
      }),
    },
    processes: {
      environment: {},
      platform: process.platform,
      run: () => Promise.reject(new Error("The walk bench starts no process.")),
    },
    navigation: {
      showDocument: (documentId) => {
        record.openedLinks.push(documentId);
        return Promise.resolve("other" as const);
      },
      openExternal: (url) => {
        record.openedLinks.push(url);
        return Promise.resolve(true);
      },
    },
    editors: { active: () => undefined, visible: () => [] },
    theme: { kind: 1 },
  };

  const assets: AssetResolver = {
    cspSource: origin,
    resourceUri: addressOfPath,
    bundleUri: (...segments) => addressOfPath(path.join(BUNDLE, ...segments)),
  };
  let html = "";
  let generation = 0;
  const panel: PreviewPanel = {
    get html() {
      return html;
    },
    set html(value: string) {
      // As VS Code: the same string loads nothing.
      if (closed || value === html) return;
      html = value;
      const next = ++generation;
      pages.set(next, value);
      void queue(() => page.goto(`${origin}/page/${next}`));
    },
    cspSource: origin,
    assets,
    bundleRoot: BUNDLE,
    setResourceRoots: (next) => { roots = [...next]; },
    title: "",
    visible: true,
    active: true,
    column: 1,
    postMessage: (message) => {
      const data = JSON.parse(JSON.stringify(message)) as object;
      return queue(() => page.evaluate((sent) => window.postMessage(sent, "*"), data)).then(() => true, () => false);
    },
    reveal: () => undefined,
    dispose: () => {
      disposed.fire();
    },
    onDidReceiveMessage: received.event,
    onDidChangeViewState: never.event,
    onDidChangeLayout: never.event,
    onDidDispose: disposed.event,
  };

  // The webview's `acquireVsCodeApi`, and the key events the workbench hears.
  await page.exposeFunction("__walkPost", (message: unknown) => received.fire(message));
  const chord = saveChord();
  await page.exposeFunction("__walkKey", (pressed: ReturnType<typeof saveChord>) => {
    if (pressed.key === chord.key && pressed.ctrl === chord.ctrl && pressed.meta === chord.meta
      && pressed.shift === chord.shift && pressed.alt === chord.alt) manager.runSaveCommand();
  });
  await page.addInitScript(() => {
    const bench = window as unknown as { __walkPost(message: unknown): void; __walkKey(key: unknown): void };
    Object.assign(window, {
      acquireVsCodeApi: () => ({
        postMessage: (message: unknown) => { bench.__walkPost(message); },
        // Kept across the pages of this tab, as a webview keeps its state across a new `html`.
        getState: () => JSON.parse(sessionStorage.getItem("walk-state") ?? "null") ?? undefined,
        setState: (state: unknown) => { sessionStorage.setItem("walk-state", JSON.stringify(state)); return state; },
      }),
    });
    window.addEventListener("keydown", (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      bench.__walkKey({ key: event.key.toLowerCase(), ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey, alt: event.altKey });
    }, true);
  });

  const manager = new PreviewManager(host, { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined });
  manager.choices.load(preferences());
  manager.choices.refreshThreadAuthor(folder.id);
  const changes = store.onDidChange((event) => manager.events.onDocumentChanged(event));
  const participant = store.onWillSave((document) => manager.events.onDocumentWillSave(document));

  let session: PreviewSession | undefined;
  const shutDown = async (): Promise<readonly string[]> => {
    if (closed) return [];
    closed = true;
    changes.dispose();
    participant.dispose();
    if (session) manager.disposeSession(session, true);
    await tail;
    await closePages(browser);
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    return record.errors;
  };
  running.push(shutDown);

  const opened = pathOf(setup.open);
  const document = await documents.open(idOf(opened));
  const preview = manager.createSession(panel, document, folderOf(opened));
  session = preview;
  await manager.requestDocument(preview, document);
  await until("the page to show the document and be ready", () =>
    preview.stage !== undefined && preview.page.readyRequestId === preview.stage.requestId);
  await page.locator("#sphinx-myst-preview-content").waitFor({ timeout: TIMEOUT_MS });

  return {
    page,
    context,
    origin,
    host: record,
    requests,
    addressOf: (file) => addressOfPath(pathOf(file)),
    pathOf,
    allowedFolders: () => roots,
    restrictedReads: () => preview.restrictedReads,
    pageHtml: () => html,
    textOf: async (file) => new TextDecoder().decode(await files.readFile(pathOf(file))),
    documentText: () => document.getText(),
    typeInEditor: async (text) => {
      const end = document.getText().length;
      await documents.applyEdits(document, [{ start: end, end, text }]);
    },
    close: async () => assertNoHostError(await shutDown()),
  };
}

/** The walk fixtures of a scope, by name, from the folder the walk in VS Code opens them from. */
export function fixtures(group: string, ...names: string[]): Record<string, string> {
  const folder = path.join(repository, "test", "integration", "fixtures", "acceptance", group);
  return Object.fromEntries(names.map((name) => [name, fs.readFileSync(path.join(folder, name), "utf8")]));
}
