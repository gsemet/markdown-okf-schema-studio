/**
 * The walk bench: a test page in Chromium driven by the real preview session, render, sanitizer,
 * page builder, content security policy and built page (`out/bundle/`), over memory ports with the
 * capabilities of VS Code. The bench stands for VS Code's webview and workbench only:
 * - the page comes from `http://127.0.0.1` with the policy the page builder wrote, and a file is
 *   served only when it lies in a folder the session allowed (`setResourceRoots`);
 * - `acquireVsCodeApi` hands the page's messages to the panel's `onDidReceiveMessage`, and
 *   `postMessage` reaches the page as a window `message` event;
 * - the workbench's part of the key bindings, read from `package.json`: it hears the save key and
 *   runs the save command, which the page never posts, and, while the host says a text box of the
 *   preview is edited, it runs the edit command bound to the key;
 * - a Markdown document the host shows, or the writer shows in a text editor, becomes the active text
 *   editor, which the side preview follows;
 * - an edit of a document is a round trip to the window, as in VS Code: what the page posted before
 *   the edit is done reaches the host first;
 * - the rest of VS Code a writer acts on outside the page, only when a walk asks: the undo and the
 *   save of the text editor beside the preview, a setting they change, the file dialog they pick a file in, and
 *   the preview they close to open a document in a new one, and the file they name in the save dialog.
 *
 * A walk acts only as the user does: it opens a document, clicks, presses a key, or types, undoes
 * and saves in the text editor. It posts no page message, calls no controller and fakes no answer of
 * the host. What happens around the preview is an input too: a file another program writes
 * (`changeFile`), a setting the user changes (`changeSettings`), the preview closed and opened again
 * (`reopen`), the file named in the save dialog (`answerSaveDialog`), and an installation that lacks
 * a file of the extension (`withheld`).
 *
 * A walk fails when its host logged an error: the check is made as the walk closes, at the end of the
 * test at the latest. A walk that expects an error takes it out of `host.errors`.
 *
 * The files are in memory unless the walk asks for a folder on the disk (`onDisk`), which the
 * product's Node services read: a walk on schema files needs them.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { BrowserContext, Page } from "playwright-core";

import { BuildQueue } from "../../src/core/render/buildQueue";
import { globMatcher } from "../../src/core/render/documentGlob";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import type { DiagnosticEntry } from "../../src/host-api/diagnostics";
import type { DocumentChange, DocumentStore, HostDocument } from "../../src/host-api/documentStore";
import { EventSource } from "../../src/host-api/events";
import type { FileStat } from "../../src/host-api/fileSystem";
import type { HostServices } from "../../src/host-api/index";
import type { KeyValueStore } from "../../src/host-api/keyValueStore";
import type { PickedFile, PickFileOptions } from "../../src/host-api/hostUi";
import type { PreviewPanel } from "../../src/host-api/previewPanel";
import type { ProcessResult, ProcessRunner } from "../../src/host-api/processRunner";
import type { SettingsChange } from "../../src/host-api/settings";
import type { PreviewEditCommandName } from "../../src/core/protocol/hostToPage";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryHostPorts } from "../../src/host-memory/memoryHostPorts";
import { replacementEdit } from "../../src/host-web/textChanges";
import { createNodeProcessRunner } from "../../src/node-services/processRunner";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeHostPaths } from "../../src/node-services/paths";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { PreviewManager } from "../../src/session/previewManager";
import { holdRenders, type PreviewSession } from "../../src/session/previewSession";
import { closePages, fileBrowser, TIMEOUT_MS } from "../page/chromiumPage";
import { createPlatformMemoryFileSystem } from "../shared/memoryHostPaths";
import { liesIn, openPageServer } from "./pageServer";

export { TIMEOUT_MS };

const repository = path.resolve(__dirname, "../../..");
const BUNDLE = path.join(repository, "out", "bundle");
/** The workspace folder of a walk whose files are in memory. */
const WORKSPACE = path.resolve("/studio-walk/workspace");
const PREVIEW_VIEW = "markdown-okf-schema-studio.preview";
const SAVE_COMMAND = "markdown-okf-schema-studio.saveDocument";
const EDIT_COMMAND_PREFIX = "markdown-okf-schema-studio.edit";
/** The context VS Code's edit key bindings wait for: `setPreviewEditing` of the host. */
const EDITING_CONTEXT = "markdownOkfSchemaStudio.previewEditing";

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
  /** The settings the user already set, by full name (`markdownOkfSchemaStudio.preview.…`). */
  settings?: Readonly<Record<string, unknown>>;
  /**
   * The workspace is a folder on the disk, made for the walk and removed after it, which the session
   * reads with the product's Node services (files, path facts, schema files); in memory by default.
   */
  onDisk?: boolean;
  /** A file saved with `saveFile` is told to the file watchers of the session, as VS Code tells them. */
  watched?: boolean;
  /** Files of `out/bundle/` the page is not served, by name: an installation that lacks them. */
  withheld?: readonly string[];
  /**
   * The workspace folder is a temporary folder on disk, and the host starts real programs, each
   * recorded in `host.programs`. By default the workspace exists in memory only and no program starts.
   */
  realPrograms?: boolean;
}

/** A program the host started. */
export interface ProgramRun {
  readonly command: string;
  readonly args: readonly string[];
  /** How many programs of the walk were running as it started, itself included. */
  readonly atOnce: number;
  /** How it ended and what it wrote, once it did. */
  result?: ProcessResult;
  /** Why it could not be started. */
  failure?: string;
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
  /** Every program the host started, in order (see `realPrograms`). */
  readonly programs: ProgramRun[];
  /** Every document the host was asked to show: its path in the workspace, and the line selected (from 0). */
  readonly shown: Array<{ file: string; line: number | undefined }>;
  /** Every error the host logged: the walk fails on one still here as it closes. */
  readonly errors: string[];
  /** The problems the host lists now, by document. */
  readonly problems: Map<string, readonly DiagnosticEntry[]>;
}

/** The file dialog VS Code shows, until the writer picks a file in it. */
export interface FileDialog {
  /** What the host asked the dialog for. */
  readonly options: PickFileOptions;
  /** The writer picks a file of the workspace, named relative to its folder. */
  choose(file: string): void;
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
  /** Every breach of its content security policy the page reported, as `directive address`. */
  readonly violations: string[];
  /** The address of every worker a page started. */
  readonly workers: string[];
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
  /** How many times the preview's content was built since the preview opened: the page assigned or patched. */
  renders(): number;
  /**
   * Holds the start of the preview's next renders until `release()`: the render hook the window tests
   * use, so that a walk looks at the page between an edit and its render. `held()` counts the renders
   * that wait.
   */
  holdRenders(): { held(): number; release(): void };
  /** The text of a file in memory. */
  textOf(file: string): Promise<string>;
  /** The bytes of a file in memory. */
  bytesOf(file: string): Promise<Uint8Array>;
  /** The text of the opened document, saved or not. */
  documentText(): string;
  /** How many times the opened document changed since the walk opened it: one per applied edit. */
  documentChanges(): number;
  /** Every change the host applied to the opened document, oldest first, with the options it asked for. */
  appliedEdits(): ReturnType<typeof createMemoryDocumentStore>["applied"];
  /**
   * The user types `text` in the text editor beside the preview: before line `line` (from 1) of the
   * document, else at its end.
   */
  typeInEditor(text: string, line?: number): Promise<void>;
  /** The user selects the one occurrence of `find` in the text editor and types `replacement` over it. */
  replaceInEditor(find: string, replacement: string): Promise<void>;
  /** Another program creates or changes a file named relative to the workspace folder. */
  changeFile(file: string, content: string): Promise<void>;
  /**
   * The user saves `text` as the file `file`, outside the preview. For a `conf.py`, the workbench's
   * watcher tells the session of it, as `activation.ts` has it.
   */
  saveFile(file: string, text: string): Promise<void>;
  /** The user changes settings of VS Code, named by their full keys, with the preview open. */
  changeSettings(values: Readonly<Record<string, unknown>>): void;
  /** The user shows another Markdown file in a text editor, which becomes the active one. */
  showInEditor(file: string): Promise<void>;
  /**
   * The user asks undo in the text editor beside the preview: the last undo step of the document is
   * undone. Each edit is one step, unless it joins the step before it (the writes of one block
   * editor session).
   */
  undoInEditor(): Promise<void>;
  /** The user saves in the text editor. */
  saveInEditor(): Promise<void>;
  /** Resolves with the file dialog once the host has opened it. */
  fileDialog(): Promise<FileDialog>;
  /**
   * The user closes the preview and opens `file` (by default the document it showed) in a new one, in
   * the same window.
   */
  reopen(file?: string): Promise<Walk>;
  /** The file the user names in the save dialog the next time one is shown. */
  answerSaveDialog(file: string): void;
  /** Closes the preview before the test ends; fails when the host logged an error. */
  close(): Promise<void>;
}

interface Chord {
  key: string;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
}

interface KeyBinding {
  command: string;
  key: string;
  mac?: string;
  when?: string;
}

/** The key bindings `package.json` declares. */
const keyBindings = (): KeyBinding[] => (JSON.parse(fs.readFileSync(path.join(repository, "package.json"), "utf8")) as {
  contributes: { keybindings: KeyBinding[] };
}).contributes.keybindings;

/** The keys of a binding on this platform. */
function chordOf(binding: KeyBinding): Chord {
  const parts = ((process.platform === "darwin" ? binding.mac : undefined) ?? binding.key).toLowerCase().split("+");
  return {
    key: parts.at(-1) ?? "",
    ctrl: parts.includes("ctrl"),
    meta: parts.includes("cmd"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
  };
}

const sameChord = (left: Chord, right: Chord): boolean => left.key === right.key && left.ctrl === right.ctrl
  && left.meta === right.meta && left.shift === right.shift && left.alt === right.alt;

/** The save key binding of the preview, as `package.json` declares it for this platform. */
function saveChord(): Chord {
  const binding = keyBindings().find((entry) =>
    entry.command === SAVE_COMMAND && entry.when?.includes(`activeWebviewPanelId == '${PREVIEW_VIEW}'`) === true);
  if (!binding) throw new Error(`package.json binds no key to ${SAVE_COMMAND} on the preview panel.`);
  return chordOf(binding);
}

/** The key bindings of the edit commands of a text box of the preview. */
function editChords(): Array<{ command: PreviewEditCommandName; chord: Chord }> {
  const bound = keyBindings().filter((entry) => entry.when === EDITING_CONTEXT);
  if (bound.length === 0) throw new Error(`package.json binds no key under ${EDITING_CONTEXT}.`);
  return bound.map((binding) => {
    const name = binding.command.slice(EDIT_COMMAND_PREFIX.length);
    return { command: `${name.charAt(0).toLowerCase()}${name.slice(1)}` as PreviewEditCommandName, chord: chordOf(binding) };
  });
}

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

/** A watch the host holds open: what it watches, and what it tells. */
interface Watched {
  readonly base: string | undefined;
  readonly matches: (name: string) => boolean;
  readonly created: EventSource<string>;
  readonly changed: EventSource<string>;
}

/** The `stat` of a file of the disk, for the programs a walk with real programs names. */
async function diskStat(file: string): Promise<FileStat> {
  const found = await fs.promises.stat(file);
  const kind = found.isFile() ? "file" : found.isDirectory() ? "directory" : "other";
  return { kind, size: found.size, mtimeMs: found.mtimeMs };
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

  const record: HostRecord = {
    writes: [], clipboard: [], notices: [], openedLinks: [], programs: [], shown: [], errors: [], problems: new Map(),
  };
  const trusted = setup.trusted ?? true;
  const onDisk = setup.onDisk === true;
  // The folder on the disk is inside one of its own, so a `../` file is removed with it.
  const temporary = onDisk || setup.realPrograms
    ? fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "studio-walk-"))) : undefined;
  const workspace = temporary === undefined ? WORKSPACE : path.join(temporary, "workspace");
  const pathOf = (file: string): string => path.resolve(workspace, file);
  const relativeOf = (file: string): string => path.relative(workspace, file).split(path.sep).join("/");
  const memory = Object.assign(createPlatformMemoryFileSystem(), { caseInsensitivePaths: process.platform === "win32" });
  const files = onDisk ? createNodeFileSystem() : memory;
  if (temporary !== undefined) fs.mkdirSync(workspace);
  if (!onDisk) memory.addDirectory(workspace);
  for (const [name, content] of Object.entries(setup.files)) {
    const file = pathOf(name);
    if (onDisk) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
    } else if (typeof content === "string") memory.addFile(file, content);
    else {
      memory.addDirectory(path.dirname(file));
      await memory.writeFile(file, content);
    }
    if (setup.realPrograms) {
      fs.mkdirSync(path.dirname(pathOf(name)), { recursive: true });
      fs.writeFileSync(pathOf(name), content);
    }
  }
  const inMemory = (file: string): boolean =>
    memory.memory.fileExists(file.replace(/^[A-Za-z]:/u, "").split(path.sep).join("/"));

  // The watches of the session, told by `changeFile`, and by `saveFile` when the walk asks for it.
  const watches = new Set<Watched>();
  /** Tells the watches that cover `file` that it was created, or changed when it `existed`. */
  const tellWatchers = (file: string, existed: boolean): void => {
    for (const watched of [...watches]) {
      const base = watched.base ?? workspace;
      if (!liesIn([base], file) || !watched.matches(path.relative(base, file).split(path.sep).join("/"))) continue;
      (existed ? watched.changed : watched.created).fire(file);
    }
  };

  // The server: the assigned pages, and the files of the allowed folders.
  let roots: readonly string[] = [];
  const withheld = new Set((setup.withheld ?? []).map((name) => path.join(BUNDLE, name)));
  const server = await openPageServer({
    allowed: (file) => liesIn(roots, file),
    read: async (file) => {
      // The page server answers 404 to a rejected read.
      if (withheld.has(file)) throw new Error(`The walk withholds ${file}.`);
      return liesIn([BUNDLE], file) ? fs.promises.readFile(file) : files.readFile(file);
    },
  });
  const { origin, addressOfPath } = server;

  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  const violations: string[] = [];
  const workers: string[] = [];
  const never = new EventSource<void>();
  let closed = false;

  // The store of the documents, with the URIs of real files (memory paths are the platform's).
  const store = createMemoryDocumentStore({
    write: async (document) => {
      const file = document.path as string;
      await files.writeFile(file, new TextEncoder().encode(document.getText()));
      record.writes.push({ file: relativeOf(file), text: document.getText() });
    },
  });
  const idOf = (file: string): string => pathToFileURL(file).href;
  // The undo history of the text editor, by document: the text before each step.
  const undoSteps = new Map<string, string[]>();
  let undoing = false;
  /** Resolves once the host has every message the page posted so far. */
  let roundTrip = (): Promise<unknown> => Promise.resolve();
  const documents: DocumentStore = {
    ...store,
    idOf,
    applyEdits: async (document, edits, options) => {
      await roundTrip();
      const before = document.getText();
      const applied = store.applyEdits(document, edits, options);
      if (document.getText() !== before) {
        const steps = undoSteps.get(document.id) ?? [];
        // As in VS Code: each edit is a step of its own (a `WorkspaceEdit` cannot be joined, so
        // consecutive plain edits are not merged), unless it joins the step before it.
        if (options?.undoGroup !== "join" || steps.length === 0) steps.push(before);
        undoSteps.set(document.id, steps);
      }
      return applied;
    },
    // An undo is the text editor's change, never an edit of the preview in flight.
    isApplying: (id) => !undoing && store.isApplying(id),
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

  const ports = createMemoryHostPorts(memory.memory);
  const folder = { id: idOf(workspace), path: workspace, name: "workspace" };
  const folderOf = (file: string) => (file === workspace || liesIn([workspace], file) ? folder : undefined);

  // The settings the user set; every other one has its default.
  const settings = new Map<string, unknown>(Object.entries(setup.settings ?? {}));
  const settingsChanged = new EventSource<SettingsChange>();
  const runner = createNodeProcessRunner();
  let programsRunning = 0;
  const processes: ProcessRunner = setup.realPrograms
    ? {
      environment: runner.environment,
      platform: runner.platform,
      run: async (command, args, options) => {
        const program: ProgramRun = { command, args: [...args], atOnce: ++programsRunning };
        record.programs.push(program);
        try {
          program.result = await runner.run(command, args, options);
          return program.result;
        } catch (error) {
          program.failure = String(error);
          throw error;
        } finally {
          programsRunning -= 1;
        }
      },
    }
    : {
      environment: {},
      platform: process.platform,
      run: () => Promise.reject(new Error("The walk bench starts no process.")),
    };

  const notice = (level: string) => (message: string): Promise<undefined> => {
    record.notices.push(`${level}: ${message}`);
    return Promise.resolve(undefined);
  };
  let editing = false;
  let dialog: FileDialog | undefined;
  let saveChoice: string | undefined;
  const pickFile = (options: PickFileOptions): Promise<PickedFile | undefined> => new Promise((resolve) => {
    dialog = {
      options,
      choose: (file) => {
        const extension = path.extname(file).slice(1).toLowerCase();
        assert.ok(inMemory(pathOf(file)), `the file dialog lists no ${file}`);
        assert.ok(Object.values(options.filters).some((extensions) => extensions.includes(extension)),
          `the file dialog's filter hides ${file}`);
        dialog = undefined;
        resolve({ path: pathOf(file), local: true });
      },
    };
  });
  const host: HostServices = {
    // As VS Code.
    capabilities: { undo: true, save: true, processes: true, watch: true, editorPairing: true, trust: true },
    documents,
    // A program of the machine lies outside the workspace: its `stat` is the disk's.
    files: setup.realPrograms && !onDisk
      ? { ...memory, stat: (file) => (liesIn([workspace], file) ? memory.stat(file) : diskStat(file)) }
      : files,
    paths: onDisk
      ? { ...nodeHostPaths, userName: () => undefined }
      : { canonicalPath: (file) => path.resolve(file), sourceExists: inMemory, userName: () => undefined },
    // Without this port the session loads the schema folders through `files` itself.
    ...(onDisk ? { schemaFiles: nodeSchemaFiles } : {}),
    renderQueues: { create: (options) => new BuildQueue({ canonicalize: (file) => path.resolve(file), ...options }) },
    linkedTargets: ports.linkedTargets,
    settings: {
      section: (section) => ({
        get: <T>(key: string, defaultValue: T) => {
          const name = `${section}.${key}`;
          return settings.has(name) ? settings.get(name) as T : defaultValue;
        },
      }),
      onDidChange: settingsChanged.event,
    },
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
      pickFile,
      pickSaveFile: () => {
        const chosen = saveChoice;
        saveChoice = undefined;
        return Promise.resolve(chosen);
      },
      confirm: () => Promise.resolve(false),
      showProblems: () => Promise.resolve(),
      setPreviewEditing: (value) => { editing = value; },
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
      watch: (base, pattern) => {
        const watched: Watched = {
          base,
          matches: globMatcher(pattern),
          created: new EventSource<string>(),
          changed: new EventSource<string>(),
        };
        watches.add(watched);
        return {
          onDidCreate: watched.created.event,
          onDidChange: watched.changed.event,
          onDidDelete: new EventSource<string>().event,
          dispose: () => { watches.delete(watched); },
        };
      },
    },
    processes,
    navigation: {
      showDocument: async (documentId, selection) => {
        record.openedLinks.push(documentId);
        record.shown.push({ file: relativeOf(documents.pathOf(documentId)), line: selection?.start.line });
        // As VS Code: its editor opens and becomes the active one, so the side preview follows it.
        if (documentId.toLowerCase().endsWith(".md")) manager.events.onActiveDocumentChanged(await documents.open(documentId));
        return "other" as const;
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
  const chord = saveChord();
  const commands = editChords();

  const manager = new PreviewManager(host, { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined });
  // As `activation.ts` does with the first preview: the Problems collection is the host's from here.
  manager.diagnostics.start();
  manager.choices.load(preferences());
  manager.choices.refreshThreadAuthor(folder.id);
  const changeCounts = new Map<string, number>();
  const changes = store.onDidChange((event: DocumentChange) => {
    const { id } = event.document;
    if (event.changes.length > 0) changeCounts.set(id, (changeCounts.get(id) ?? 0) + 1);
    manager.events.onDocumentChanged(undoing ? { ...event, reason: "undo" } : event);
  });
  const configured = settingsChanged.event((event) => manager.events.onSettingsChanged(event));
  const participant = store.onWillSave((document) => manager.events.onDocumentWillSave(document));

  /** The preview open now, and what waits for every page step asked of any preview of the walk. */
  let session: PreviewSession | undefined;
  const tails: Array<() => Promise<unknown>> = [];
  const shutDown = async (): Promise<readonly string[]> => {
    if (closed) return [];
    closed = true;
    changes.dispose();
    configured.dispose();
    participant.dispose();
    if (session) manager.disposeSession(session, true);
    manager.diagnostics.stop();
    for (const settled of tails) await settled();
    await closePages(browser);
    await server.close();
    if (temporary !== undefined) fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5 });
    return record.errors;
  };
  running.push(shutDown);

  /** A new side preview of `file`, in a page of its own: it starts with no saved state. */
  const openPreview = async (file: string): Promise<Walk> => {
    const opened = pathOf(file);
    const page = await context.newPage();
    // A page that is loading or closed has nothing more to post.
    roundTrip = () => page.evaluate(() => 0).catch(() => undefined);
    const received = new EventSource<unknown>();
    const disposed = new EventSource<void>();
    page.on("worker", (worker) => workers.push(worker.url()));
    let gone = false;

    // What the panel does to the page happens one step at a time, in the order asked.
    let tail: Promise<unknown> = Promise.resolve();
    const queue = <T>(step: () => Promise<T>): Promise<T> => {
      const done = tail.then(step);
      tail = done.catch((error: unknown) => {
        if (!closed && !gone) record.errors.push(`bench: ${error instanceof Error ? error.message : String(error)}`);
      });
      return done;
    };
    tails.push(() => tail);

    let html = "";
    const panel: PreviewPanel = {
      get html() {
        return html;
      },
      set html(value: string) {
        // As VS Code: the same string loads nothing.
        if (closed || gone || value === html) return;
        html = value;
        const address = server.addPage(value);
        void queue(() => page.goto(address));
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
    await page.exposeFunction("__walkKey", (pressed: Chord) => {
      if (sameChord(pressed, chord)) manager.runSaveCommand();
      else if (editing) {
        const bound = commands.find((entry) => sameChord(pressed, entry.chord));
        if (bound) manager.runEditCommand(bound.command);
      }
    });
    await page.exposeFunction("__walkViolation", (violation: string) => void violations.push(violation));
    await page.addInitScript(() => {
      const bench = window as unknown as {
        __walkPost(message: unknown): void;
        __walkKey(key: unknown): void;
        __walkViolation(violation: string): void;
      };
      window.document.addEventListener("securitypolicyviolation", (event) => {
        bench.__walkViolation(`${event.violatedDirective} ${event.blockedURI}`);
      });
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
      violations,
      workers,
      addressOf: (file) => addressOfPath(pathOf(file)),
      pathOf,
      allowedFolders: () => roots,
      restrictedReads: () => preview.restrictedReads,
      pageHtml: () => html,
      renders: () => preview.probe.htmlAssignments + preview.probe.contentPatches,
      holdRenders: () => holdRenders(preview),
      textOf: async (file) => new TextDecoder().decode(await files.readFile(pathOf(file))),
      bytesOf: (file) => files.readFile(pathOf(file)),
      documentText: () => document.getText(),
      documentChanges: () => changeCounts.get(document.id) ?? 0,
      appliedEdits: () => store.applied.filter((entry) => entry.id === document.id),
      typeInEditor: async (text, line) => {
        const at = line === undefined ? document.getText().length
          : document.getText().split("\n").slice(0, line - 1).reduce((offset, before) => offset + before.length + 1, 0);
        await documents.applyEdits(document, [{ start: at, end: at, text }]);
      },
      replaceInEditor: async (find, replacement) => {
        const parts = document.getText().split(find);
        assert.equal(parts.length, 2, `the document holds ${JSON.stringify(find)} once`);
        const start = parts[0]!.length;
        await documents.applyEdits(document, [{ start, end: start + find.length, text: replacement }]);
      },
      changeFile: async (name, content) => {
        const file = pathOf(name);
        const known = onDisk ? fs.existsSync(file) : inMemory(file);
        if (onDisk) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, content);
        } else memory.addFile(file, content);
        tellWatchers(file, known);
      },
      saveFile: async (name, text) => {
        const file = pathOf(name);
        const existed = await files.stat(file).then(() => true, () => false);
        await files.writeFile(file, new TextEncoder().encode(text));
        if (setup.watched === true) {
          tellWatchers(file, existed);
          ports.linkedTargets.fire(file);
        }
        if (path.basename(file) === "conf.py") await manager.events.onConfFileEvent(file);
      },
      changeSettings: (values) => {
        for (const [name, value] of Object.entries(values)) settings.set(name, value);
        settingsChanged.fire({
          affects: (section) => Object.keys(values).some((name) => name === section || name.startsWith(`${section}.`)),
        });
      },
      showInEditor: async (file) => manager.events.onActiveDocumentChanged(await documents.open(idOf(pathOf(file)))),
      undoInEditor: async () => {
        const step = undoSteps.get(document.id)?.pop();
        assert.ok(step !== undefined, "the text editor has nothing to undo");
        const edit = replacementEdit(document.getText(), step);
        if (!edit) return;
        undoing = true;
        // The store announces the change before its call returns: the flag covers that call alone.
        const applied = store.applyEdits(document, [edit]);
        undoing = false;
        await applied;
      },
      saveInEditor: async () => assert.equal(await documents.save(document), true, "the text editor saves"),
      fileDialog: async () => {
        await until("the file dialog", () => dialog !== undefined);
        return dialog as FileDialog;
      },
      reopen: async (next = file) => {
        panel.dispose();
        gone = true;
        await tail;
        await page.close();
        return openPreview(next);
      },
      answerSaveDialog: (name) => { saveChoice = pathOf(name); },
      close: async () => assertNoHostError(await shutDown()),
    };
  };
  return openPreview(setup.open);
}

/** The walk fixtures of a scope, by name, from the folder the walk in VS Code opens them from. */
export function fixtures(group: string, ...names: string[]): Record<string, string> {
  const folder = path.join(repository, "test", "integration", "fixtures", "acceptance", group);
  return Object.fromEntries(names.map((name) => [name, fs.readFileSync(path.join(folder, name), "utf8")]));
}
