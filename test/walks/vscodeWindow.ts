/**
 * The window in memory: VS Code's editor groups, tabs, text editors, webviews, settings, files and
 * folders, around the real activation of the extension (`src/extension.ts`). Only the `vscode`
 * module is in memory (`createFakeVscode`, extended here); the host adapter, the session, the render
 * and the built page are the real ones, the files are real files in a temporary folder, and time runs
 * as it does.
 *
 * A walk acts only as the user does, on this window (open a file, split, close, type, run a palette
 * command, change a setting or a file, rename a file, commit, reload) and on a page. It never calls the activation, the
 * preview manager or a session. Each behaviour below that stands for VS Code's workbench names the
 * real-window test that shows VS Code doing the same; a behaviour no such test shows does not belong
 * here.
 *
 * A walk fails when its host logged an error or read a member of `vscode` the fake does not have.
 */
import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, type TestContext } from "node:test";

import type { BrowserContext, Page } from "playwright-core";

import { globMatcher } from "../../src/core/render/documentGlob";
import { applyEditorEdit, createFakeVscode, type EditCallback, Emitter, FakeTextDocument, FakeWebviewPanel, missingMembers, Position, Range, Selection, Uri } from "../host/fakeVscode";
import { closePages, fileBrowser, TIMEOUT_MS } from "../page/chromiumPage";
import { until } from "./bench";
import { liesIn, openPageServer, type PageServer } from "./pageServer";

export { TIMEOUT_MS, until };

const repository = path.resolve(__dirname, "../../..");
const BUNDLE = path.join(repository, "out", "bundle");
export const PREVIEW_VIEW = "markdown-okf-schema-studio.preview";
export const STUDIO_VIEW = "markdown-okf-schema-studio.editor";
/** The lines a text editor of the window shows at once. */
const EDITOR_LINES = 30;

type TabKind = "text" | "studio" | "preview";

/** A text editor of the window: what the extension reads of `vscode.TextEditor`. */
export interface Editor {
  readonly document: FakeTextDocument;
  selection: Selection;
  selections: Selection[];
  visibleRanges: Range[];
  readonly viewColumn: number;
  options: object;
  revealRange(range: Range, type?: number): void;
  setDecorations(): void;
  edit(build: EditCallback): Promise<boolean>;
}

/** One editor tab. */
export interface Tab {
  readonly kind: TabKind;
  /** The absolute path of the tab's document; a side preview has none. */
  readonly file: string | undefined;
  label: string;
  isPreview: boolean;
  group: Group;
  readonly input: unknown;
  readonly isActive: boolean;
  editor?: Editor | undefined;
  panel?: FakeWebviewPanel | undefined;
  /** What the webview kept with `setState`: it outlives the page, as VS Code keeps it with the tab. */
  state?: string | undefined;
  page?: Page | undefined;
  html?: string | undefined;
  queue: Promise<unknown>;
}

/** One editor group. */
export interface Group {
  viewColumn: number;
  readonly tabs: Tab[];
  locked: boolean;
  activeTab: Tab | undefined;
  readonly isActive: boolean;
}

export interface WindowSetup {
  /** The files of the workspace folder `workspace` (the second folder of the window), by relative path. */
  files: Readonly<Record<string, string | Uint8Array>>;
  /** The settings stored before the extension starts, by full key (`section.key`). */
  settings?: Readonly<Record<string, { globalValue?: unknown; workspaceValue?: unknown }>>;
}

/** The running windows' shut-downs; each answers what went wrong in its host. */
const running: Array<() => Promise<readonly string[]>> = [];

afterEach(async () => {
  const errors: string[] = [];
  for (const shutDown of running.splice(0)) errors.push(...await shutDown());
  assert.deepEqual(errors, [], "the host of the window logged errors");
});

/** The `vscode` module the extension gets now; one loader hook serves every window of the file. */
let currentVscode: unknown;
let hooked = false;
function hookVscode(): void {
  if (hooked) return;
  hooked = true;
  const loader = require("node:module") as { _load(request: string, ...rest: unknown[]): unknown };
  const load = loader._load;
  loader._load = function (this: unknown, request: string, ...rest: unknown[]): unknown {
    return request === "vscode" ? currentVscode : load.apply(this, [request, ...rest]);
  };
}

/** Loads the extension as a new extension host does: no module of `out/src` keeps its state. */
function loadExtension(): { activate(context: unknown): unknown; deactivate(): unknown } {
  const sources = path.join(repository, "out", "src") + path.sep;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(sources)) delete require.cache[key];
  }
  return require("../../src/extension") as ReturnType<typeof loadExtension>;
}

export class VsWindow {
  /** The editor groups, from left to right. */
  public readonly groups: Group[] = [];
  /** The problems the window lists, by file path. */
  public readonly problems = new Map<string, readonly unknown[]>();
  public readonly errors: string[] = [];
  /** Every link handed to the operating system. */
  public readonly openedExternally: string[] = [];
  /** The root of the two workspace folders. */
  public readonly root: string;
  public readonly folder: string;
  public readonly otherFolder: string;

  private readonly fake: ReturnType<typeof createFakeVscode>;
  private active!: Group;
  /** The groups that were active, the last one last. */
  private readonly recent: Group[] = [];
  private readonly watchers: Array<{
    base: string | undefined; pattern: string; disposed: boolean;
    created: Emitter<Uri>; changed: Emitter<Uri>; deleted: Emitter<Uri>;
  }> = [];
  private readonly memento = new Map<string, unknown>();
  private readonly globalMemento = new Map<string, unknown>();
  private extension!: ReturnType<typeof loadExtension>;
  private subscriptions: Array<{ dispose(): unknown }> = [];
  private editorProvider?: { resolveCustomTextEditor(document: unknown, panel: unknown, token: unknown): unknown };
  private serializer?: { deserializeWebviewPanel(panel: unknown, state: unknown): unknown };
  private closed = false;
  /** What the user typed in the text editors, in order, for undo. */
  private readonly typed: Array<{ editor: Editor; offset: number; length: number }> = [];
  private lastActiveEditor: Editor | undefined;
  private lastVisible: readonly Editor[] = [];
  private lastPanelState = new Map<FakeWebviewPanel, string>();
  /** Set once the walk made a Git repository: the built-in Git extension is then there. */
  private gitExtension: object | undefined;

  public constructor(
    private readonly server: PageServer,
    public readonly context: BrowserContext,
    root: string,
  ) {
    this.root = root;
    this.otherFolder = path.join(root, "notes");
    this.folder = path.join(root, "workspace");
    this.fake = createFakeVscode({ workspaceRoot: this.folder });
    this.active = this.newGroup(0);
    this.recent.push(this.active);
    this.install();
  }

  // -------------------------------------------------------------------------------------------
  // The `vscode` module
  // -------------------------------------------------------------------------------------------

  private install(): void {
    const { vscode, controls } = this.fake;
    // previewHistory.test.ts: an edit of the preview reaches the document of the text editor.
    controls.enableApplyEdit();
    const window = vscode.window as unknown as Record<string, unknown>;
    const workspace = vscode.workspace as unknown as Record<string, unknown>;
    const owner = this;
    // sourceStudioPair.test.ts: VS Code keeps one object per group and per tab and renumbers a group's
    // view column in place.
    window.tabGroups = {
      get all() { return [...owner.groups]; },
      get activeTabGroup() { return owner.active; },
      onDidChangeTabGroups: controls.events.changeTabGroups.event,
      onDidChangeTabs: controls.events.changeTabs.event,
      close: (target: Tab) => { this.closeTab(target); return Promise.resolve(true); },
    };
    window.createWebviewPanel = (viewType: string, title: string, show: number | { viewColumn: number }, options?: object) => {
      const column = typeof show === "number" ? show : show.viewColumn;
      return this.change(() => {
        const group = this.groupFor(column);
        const tab = this.newTab("preview", undefined, group);
        const panel = this.newPanel(viewType, title, tab, options);
        this.place(group, tab);
        this.activate(group);
        return panel;
      });
    };
    window.registerCustomEditorProvider = (_viewType: string, provider: VsWindow["editorProvider"]) => {
      this.editorProvider = provider!;
      return { dispose: () => { this.editorProvider = undefined!; } };
    };
    window.registerWebviewPanelSerializer = (_viewType: string, serializer: VsWindow["serializer"]) => {
      this.serializer = serializer!;
      return { dispose: () => { this.serializer = undefined!; } };
    };
    window.showTextDocument = (document: FakeTextDocument, options: {
      viewColumn?: number; preview?: boolean; preserveFocus?: boolean; selection?: Range;
    } = {}) => Promise.resolve(this.showText(document, options));
    window.createOutputChannel = () => ({
      appendLine: (line: string) => { if (line.includes(" [error] ")) this.errors.push(line); },
    });
    const extensions = vscode.extensions as unknown as Record<string, unknown>;
    extensions.getExtension = (id: string) => (id === "vscode.git" ? this.gitExtension : undefined);
    const env = vscode.env as unknown as Record<string, unknown>;
    env.openExternal = (uri: Uri) => { this.openedExternally.push(uri.toString()); return Promise.resolve(true); };

    const folders = [this.otherFolder, this.folder].map((folder) => ({ uri: Uri.file(folder), name: path.basename(folder), index: 0 }));
    folders.forEach((folder, index) => { folder.index = index; });
    workspace.workspaceFolders = folders;
    workspace.getWorkspaceFolder = (uri: Uri) => (workspace.workspaceFolders as typeof folders)
      .find((folder) => uri.fsPath === folder.uri.fsPath || liesIn([folder.uri.fsPath], uri.fsPath));
    workspace.createFileSystemWatcher = (glob: string | { base: Uri; pattern: string }) => {
      const watcher = {
        base: typeof glob === "string" ? undefined : glob.base.fsPath,
        pattern: typeof glob === "string" ? glob : glob.pattern,
        disposed: false,
        created: new Emitter<Uri>(),
        changed: new Emitter<Uri>(),
        deleted: new Emitter<Uri>(),
      };
      this.watchers.push(watcher);
      return {
        onDidCreate: watcher.created.event,
        onDidChange: watcher.changed.event,
        onDidDelete: watcher.deleted.event,
        dispose: () => { watcher.disposed = true; },
      };
    };
    workspace.findFiles = (search: { base: Uri; pattern: string }, _exclude?: unknown, max?: number) => {
      const matches = globMatcher(search.pattern);
      const found: Uri[] = [];
      const walk = (directory: string): void => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const file = path.join(directory, entry.name);
          if (entry.isDirectory()) walk(file);
          else if (matches(path.relative(search.base.fsPath, file).split(path.sep).join("/"))) found.push(Uri.file(file));
        }
      };
      if (fs.existsSync(search.base.fsPath)) walk(search.base.fsPath);
      return Promise.resolve(found.slice(0, max));
    };
    const files = workspace.fs as Record<string, unknown>;
    files.readDirectory = (uri: Uri) => fs.promises.readdir(uri.fsPath, { withFileTypes: true })
      .then((entries) => entries.map((entry) => [entry.name, entry.isDirectory() ? 2 : 1]));
    files.delete = (uri: Uri) => fs.promises.rm(uri.fsPath);

    const languages = vscode.languages as unknown as Record<string, unknown>;
    languages.createDiagnosticCollection = () => ({
      set: (uri: Uri, entries: readonly unknown[]) => {
        if (entries.length > 0) this.problems.set(uri.fsPath, entries);
        else this.problems.delete(uri.fsPath);
      },
      delete: (uri: Uri) => this.problems.delete(uri.fsPath),
      has: (uri: Uri) => this.problems.has(uri.fsPath),
      clear: () => this.problems.clear(),
      dispose: () => this.problems.clear(),
    });

    const commands = vscode.commands as unknown as Record<string, unknown>;
    commands.executeCommand = (id: string, ...args: unknown[]) => {
      const registered = controls.commands.get(id);
      return Promise.resolve(registered ? registered(...args) : this.builtIn(id, args));
    };
  }

  /** The commands of VS Code itself that the extension runs. */
  private builtIn(id: string, args: unknown[]): unknown {
    // openAtLineProbe.test.ts and sourceStudioPair.test.ts: the command gives its group the focus.
    const focus = /^workbench\.action\.focus(First|Second|Third)EditorGroup$/u.exec(id);
    if (focus) {
      const group = this.groups[["First", "Second", "Third"].indexOf(focus[1]!)];
      if (group) this.change(() => this.activate(group));
      return undefined;
    }
    switch (id) {
      case "vscode.open": {
        const [uri, options] = args as [Uri, { viewColumn?: number; preview?: boolean; selection?: Range; preserveFocus?: boolean } | undefined];
        this.open(uri.fsPath, options ?? {});
        return undefined;
      }
      case "vscode.openWith": {
        const [uri, viewType, options] = args as [Uri, string, number | { viewColumn?: number; preview?: boolean; preserveFocus?: boolean } | undefined];
        this.open(uri.fsPath, { ...(typeof options === "number" ? { viewColumn: options } : options), viewType });
        return undefined;
      }
      // realInput/previewWindow.ts `scenarioPreviewGroupLock`: the lock is the active group's.
      case "workbench.action.lockEditorGroup":
        this.active.locked = true;
        return undefined;
      // workspaceDisposal.test.ts: an empty group closes once it is unlocked.
      case "workbench.action.unlockEditorGroup":
        this.change(() => { this.active.locked = false; this.dropIfEmpty(this.active); });
        return undefined;
      case "setContext":
      case "workbench.actions.view.problems":
        return undefined;
      default:
        this.errors.push(`the window has no command ${id}`);
        return undefined;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Groups and tabs
  // -------------------------------------------------------------------------------------------

  private newGroup(index: number): Group {
    const owner = this;
    const group: Group = {
      viewColumn: index + 1,
      tabs: [],
      locked: false,
      activeTab: undefined,
      get isActive() { return owner.active === group; },
    };
    this.groups.splice(index, 0, group);
    this.renumber();
    return group;
  }

  private renumber(): void {
    this.groups.forEach((group, index) => { group.viewColumn = index + 1; });
  }

  private newTab(kind: TabKind, file: string | undefined, group: Group): Tab {
    const { vscode } = this.fake;
    const inputs = vscode as unknown as {
      TabInputText: new (uri: Uri) => unknown;
      TabInputCustom: new (uri: Uri, viewType: string) => unknown;
      TabInputWebview: new (viewType: string) => unknown;
    };
    // VS Code prefixes the view type of a webview tab (groupLock reads it that way).
    const input = kind === "text" ? new inputs.TabInputText(Uri.file(file!))
      : kind === "studio" ? new inputs.TabInputCustom(Uri.file(file!), STUDIO_VIEW)
        : new inputs.TabInputWebview(`mainThreadWebview-${PREVIEW_VIEW}`);
    const tab: Tab = {
      kind,
      file,
      label: file ? path.basename(file) : "",
      isPreview: false,
      group,
      input,
      get isActive() { return tab.group.activeTab === tab; },
      queue: Promise.resolve(),
    };
    return tab;
  }

  private newPanel(viewType: string, title: string, tab: Tab, options?: object): FakeWebviewPanel {
    const panel = new FakeWebviewPanel(viewType, title);
    tab.panel = panel;
    Object.defineProperty(panel, "title", {
      get: () => tab.label,
      set: (value: string) => { tab.label = value; },
    });
    tab.label = title;
    panel.viewColumn = tab.group.viewColumn;
    panel.webview.options = { ...options };
    panel.webview.cspSource = this.server.origin;
    panel.webview.asWebviewUri = (uri: Uri) => ({ toString: () => this.server.addressOfPath(uri.fsPath) }) as Uri;
    // realInput/previewWindow.ts RI-T31b: a hidden preview catches up when it shows again.
    // A webview whose page is gone (a hidden tab) takes no message: `postMessage` answers false.
    panel.webview.postMessage = (message) => {
      const data = JSON.parse(JSON.stringify(message)) as object;
      if (panel.disposed || tab.panel !== panel || !tab.isActive) return Promise.resolve(false);
      return this.queue(tab, async () => { await tab.page?.evaluate((sent) => window.postMessage(sent, "*"), data); });
    };
    panel.reveal = () => { this.change(() => { tab.group.activeTab = tab; this.activate(tab.group); }); };
    panel.onDidDispose(() => { if (tab.group.tabs.includes(tab)) this.change(() => this.remove(tab)); });
    panel.onHtml.event(() => { if (tab.panel === panel && tab.isActive) this.load(tab); });
    return panel;
  }

  /** Puts `tab` in `group` as its active tab; a preview tab takes the place of the group's preview tab (sourceStudioPair.test.ts). */
  private place(group: Group, tab: Tab): void {
    const replaced = tab.isPreview ? group.tabs.find((candidate) => candidate.isPreview) : undefined;
    group.tabs.push(tab);
    group.activeTab = tab;
    if (replaced) this.remove(replaced);
  }

  private activate(group: Group): void {
    this.active = group;
    this.recent.push(group);
  }

  private remove(tab: Tab): void {
    const group = tab.group;
    const index = group.tabs.indexOf(tab);
    if (index < 0) return;
    group.tabs.splice(index, 1);
    if (group.activeTab === tab) {
      // No real-window test shows which tab VS Code shows next, so the window does not choose one.
      assert.ok(group.tabs.length < 2, "the window cannot tell which tab shows after the active one closes");
      group.activeTab = group.tabs[0];
    }
    this.unload(tab);
    if (tab.panel && !tab.panel.disposed) tab.panel.dispose();
    this.dropIfEmpty(group);
  }

  /** sourceStudioPair.test.ts and workspaceDisposal.test.ts: an empty group closes, unless it is locked or the only one. */
  private dropIfEmpty(group: Group): void {
    if (group.tabs.length > 0 || group.locked || this.groups.length === 1 || !this.groups.includes(group)) return;
    this.groups.splice(this.groups.indexOf(group), 1);
    this.renumber();
    if (this.active === group) {
      // No real-window test shows which group VS Code focuses next, so the window does not choose one.
      assert.ok(this.groups.length === 1, "the window cannot tell which group gets the focus after the active one closes");
      this.activate(this.groups[0]!);
    }
  }

  /** The group of a `ViewColumn`: none or Active (-1) the active one, Beside (-2) the next one. */
  private groupFor(column: number | undefined): Group {
    if (column === undefined || column === -1) return this.active;
    const index = column === -2 ? this.groups.indexOf(this.active) + 1 : column - 1;
    return this.groups[index] ?? this.newGroup(this.groups.length);
  }

  /**
   * The group a file opens in when the reader names none: the active one, or, when it is locked, the
   * unlocked group used last (realInput/previewWindow.ts `scenarioPreviewGroupLock`).
   */
  private openingGroup(): Group {
    if (!this.active.locked) return this.active;
    return [...this.recent].reverse().find((group) => this.groups.includes(group) && !group.locked)
      ?? this.groups.find((group) => !group.locked)
      ?? this.newGroup(0);
  }

  // -------------------------------------------------------------------------------------------
  // Opening
  // -------------------------------------------------------------------------------------------

  /**
   * The editor `workbench.editorAssociations` names for a file (reverse-migration-suite.ts: a `*.md`
   * association opens Studio), else the text editor.
   */
  private associatedViewType(file: string): string | undefined {
    const stored = this.fake.controls.configuration.values.get("workbench.editorAssociations");
    const associations = { ...stored?.globalValue as object, ...stored?.workspaceValue as object } as Record<string, string>;
    return Object.entries(associations).find(([glob]) => globMatcher(glob)(path.basename(file)))?.[1];
  }

  private documentOf(file: string): FakeTextDocument {
    const documents = this.fake.vscode.workspace.textDocuments;
    const existing = documents.find((document) => document.uri.fsPath === path.resolve(file));
    if (existing) return existing;
    const document = new FakeTextDocument(Uri.file(file), fs.readFileSync(file, "utf8"));
    documents.push(document);
    return document;
  }

  private open(file: string, options: {
    viewColumn?: number; preview?: boolean; preserveFocus?: boolean; selection?: Range; viewType?: string;
  }): Tab {
    const viewType = options.viewType ?? this.associatedViewType(file);
    const kind: TabKind = viewType === STUDIO_VIEW ? "studio" : "text";
    const tab = this.change(() => {
      const group = options.viewColumn === undefined || options.viewColumn === -1 ? this.openingGroup() : this.groupFor(options.viewColumn);
      let opened = group.tabs.find((candidate) => candidate.kind === kind && candidate.file === path.resolve(file));
      if (opened) group.activeTab = opened;
      else {
        opened = this.newTab(kind, path.resolve(file), group);
        opened.isPreview = options.preview ?? false;
        if (kind === "text") opened.editor = this.newEditor(opened);
        this.place(group, opened);
      }
      if (!options.preserveFocus) this.activate(group);
      if (kind === "studio" && !opened.panel) this.resolve(opened);
      return opened;
    });
    // openAtLineProbe.test.ts: the editor shows at its place and the selection of an opening lands a
    // tick later, as a change of kind Command.
    const selection = options.selection;
    if (selection && tab.editor) {
      const editor = tab.editor;
      setImmediate(() => this.select(editor, selection.start.line, 3));
    }
    return tab;
  }

  private resolve(tab: Tab): void {
    const panel = this.newPanel(STUDIO_VIEW, path.basename(tab.file!), tab, {});
    panel.visible = tab.isActive;
    panel.active = tab.isActive && tab.group.isActive;
    this.editorProvider!.resolveCustomTextEditor(this.documentOf(tab.file!), panel, {});
  }

  private showText(document: FakeTextDocument, options: {
    viewColumn?: number; preview?: boolean; preserveFocus?: boolean; selection?: Range;
  }): Editor {
    return this.open(document.uri.fsPath, { ...options, viewType: "default" }).editor!;
  }

  // -------------------------------------------------------------------------------------------
  // Text editors
  // -------------------------------------------------------------------------------------------

  private newEditor(tab: Tab): Editor {
    const document = this.documentOf(tab.file!);
    const owner = this;
    const start = new Selection(new Position(0, 0), new Position(0, 0));
    const editor: Editor = {
      document,
      selection: start,
      selections: [start],
      visibleRanges: [new Range(0, 0, Math.min(EDITOR_LINES, document.lineCount) - 1, 0)],
      get viewColumn() { return tab.group.viewColumn; },
      options: {},
      // sidePreviewJump.test.ts and the scroll sync of scroll-sync-suite.ts: a reveal moves the
      // visible lines and VS Code reports them.
      revealRange(range: Range, type?: number): void {
        const line = range.start.line;
        const [visible] = editor.visibleRanges;
        if (type === 3) owner.scroll(editor, line - owner.coveredLines());
        else if (line < visible!.start.line || line > visible!.end.line) owner.scroll(editor, line - EDITOR_LINES / 2);
      },
      setDecorations: () => undefined,
      // As VS Code's: only a shown editor applies the edit.
      edit: (build) => {
        if (!tab.isActive) return Promise.resolve(false);
        const change = applyEditorEdit(document, build);
        if (change) owner.fake.controls.events.changeTextDocument.fire(change);
        return Promise.resolve(true);
      },
    };
    return editor;
  }

  /**
   * With sticky scroll on (VS Code's default), a line revealed at the top keeps `maxLineCount` lines
   * above it, under the sticky lines (reload-suite.ts: the preview comes back at its place over them).
   */
  private coveredLines(): number {
    const of = (key: string): unknown => this.settingOf(`editor.stickyScroll.${key}`)?.globalValue;
    return of("enabled") === false ? 0 : (of("maxLineCount") as number | undefined) ?? 5;
  }

  private scroll(editor: Editor, line: number): void {
    const last = editor.document.lineCount - 1;
    const top = Math.max(0, Math.min(Math.floor(line), last));
    if (top === editor.visibleRanges[0]!.start.line) return;
    editor.visibleRanges = [new Range(top, 0, Math.min(top + EDITOR_LINES - 1, last), 0)];
    setImmediate(() => {
      this.fake.controls.events.changeVisibleRanges.fire({ textEditor: editor, visibleRanges: editor.visibleRanges });
    });
  }

  private select(editor: Editor, line: number, kind: 1 | 2 | 3): void {
    const at = new Position(line, 0);
    editor.selection = new Selection(at, at);
    editor.selections = [editor.selection];
    const [visible] = editor.visibleRanges;
    if (line < visible!.start.line || line > visible!.end.line) this.scroll(editor, line - EDITOR_LINES / 2);
    this.fake.controls.events.changeSelection.fire({ textEditor: editor, selections: editor.selections, kind });
  }

  // -------------------------------------------------------------------------------------------
  // What the extension hears after a change of the tabs
  // -------------------------------------------------------------------------------------------

  /** Runs one change of the layout, then tells the extension what changed, as VS Code does. */
  private change<T>(apply: () => T): T {
    const tabsBefore = new Set(this.groups.flatMap((group) => group.tabs));
    const groupsBefore = new Set(this.groups);
    const activeBefore = this.active;
    const shownBefore = new Map(this.groups.map((group) => [group, group.activeTab]));
    const result = apply();
    const tabs = this.groups.flatMap((group) => group.tabs);
    const opened = tabs.filter((tab) => !tabsBefore.has(tab));
    const closed = [...tabsBefore].filter((tab) => !tabs.includes(tab));
    const changed = this.groups.filter((group) => groupsBefore.has(group) && shownBefore.get(group) !== group.activeTab)
      .flatMap((group) => (group.activeTab ? [group.activeTab] : []));
    this.settle();
    const { events } = this.fake.controls;
    const groupChange = {
      opened: this.groups.filter((group) => !groupsBefore.has(group)),
      closed: [...groupsBefore].filter((group) => !this.groups.includes(group)),
      changed: activeBefore === this.active ? [] : [this.active],
    };
    if (groupChange.opened.length + groupChange.closed.length + groupChange.changed.length > 0) events.changeTabGroups.fire(groupChange);
    if (opened.length + closed.length + changed.length > 0) events.changeTabs.fire({ opened, closed, changed });
    this.fireEditors();
    return result;
  }

  /** The panels learn their column and visibility; a shown webview loads its page, a hidden one loses it. */
  private settle(): void {
    for (const tab of this.groups.flatMap((group) => group.tabs)) {
      const panel = tab.panel;
      if (!panel) continue;
      panel.viewColumn = tab.group.viewColumn;
      panel.visible = tab.isActive;
      panel.active = tab.isActive && tab.group.isActive;
      // No retainContextWhenHidden: VS Code drops a hidden webview's page and builds it again, from
      // its `html` and its saved state, when the tab shows again (realInput/pendingLink.ts).
      if (!tab.isActive) this.unload(tab);
      else if (!tab.page && tab.html !== panel.webview.html) this.load(tab);
      const seen = `${panel.viewColumn}:${panel.visible}:${panel.active}`;
      const before = this.lastPanelState.get(panel);
      this.lastPanelState.set(panel, seen);
      if (before !== undefined && before !== seen) panel.onViewState.fire({ webviewPanel: panel });
    }
  }

  private fireEditors(): void {
    const window = this.fake.vscode.window as unknown as { activeTextEditor: Editor | undefined; visibleTextEditors: Editor[] };
    const active = this.active.activeTab?.editor;
    const visible = this.groups.flatMap((group) => (group.activeTab?.editor ? [group.activeTab.editor] : []));
    window.activeTextEditor = active;
    window.visibleTextEditors = visible;
    const activeChanged = active !== this.lastActiveEditor;
    const visibleChanged = visible.length !== this.lastVisible.length || visible.some((editor, at) => editor !== this.lastVisible[at]);
    this.lastActiveEditor = active;
    this.lastVisible = visible;
    if (activeChanged) this.fake.controls.events.changeActiveEditor.fire(active);
    if (visibleChanged) this.fake.controls.events.changeVisibleEditors.fire(visible);
  }

  // -------------------------------------------------------------------------------------------
  // Webview pages
  // -------------------------------------------------------------------------------------------

  private queue(tab: Tab, step: () => Promise<void>): Promise<boolean> {
    const panel = tab.panel;
    const done = tab.queue.then(step);
    tab.queue = done.catch((error: unknown) => {
      if (!this.closed && !panel?.disposed && tab.isActive) {
        this.errors.push(`window: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
    return done.then(() => true, () => false);
  }

  private load(tab: Tab): void {
    const html = tab.panel!.webview.html;
    if (!html || this.closed) return;
    tab.html = html;
    const address = this.server.addPage(html);
    void this.queue(tab, async () => {
      tab.page ??= await this.newPage(tab);
      await tab.page.goto(address);
    });
  }

  private async newPage(tab: Tab): Promise<Page> {
    const page = await this.context.newPage();
    await page.exposeFunction("__walkPost", (message: unknown) => { tab.panel?.fromPage.fire(message); });
    await page.exposeFunction("__walkState", (state: string) => { tab.state = state; });
    // A press in a webview gives its group the focus (realInput/previewWindow.ts `scenarioPreviewGroupLock`).
    await page.exposeFunction("__walkFocus", () => {
      if (tab.group.tabs.includes(tab) && !tab.group.isActive) this.change(() => this.activate(tab.group));
    });
    await page.addInitScript((seed) => {
      const bench = window as unknown as { __walkPost(message: unknown): void; __walkState(state: string): void; __walkFocus(): void };
      if (seed !== undefined && sessionStorage.getItem("walk-state") === null) sessionStorage.setItem("walk-state", seed);
      Object.assign(window, {
        acquireVsCodeApi: () => ({
          postMessage: (message: unknown) => { bench.__walkPost(message); },
          getState: () => JSON.parse(sessionStorage.getItem("walk-state") ?? "null") ?? undefined,
          setState: (state: unknown) => {
            const text = JSON.stringify(state);
            sessionStorage.setItem("walk-state", text);
            bench.__walkState(text);
            return state;
          },
        }),
      });
      window.addEventListener("pointerdown", () => bench.__walkFocus(), true);
    }, tab.state);
    return page;
  }

  private unload(tab: Tab): void {
    if (!tab.page && tab.html === undefined) return;
    tab.html = undefined;
    tab.queue = tab.queue.then(async () => {
      const page = tab.page;
      tab.page = undefined;
      await page?.close();
    }).catch(() => undefined);
  }

  // -------------------------------------------------------------------------------------------
  // The extension's life
  // -------------------------------------------------------------------------------------------

  /** Starts the extension, as VS Code activates it. */
  public async start(): Promise<void> {
    currentVscode = this.fake.vscode;
    hookVscode();
    const memento = (values: Map<string, unknown>) => ({
      get: <T>(key: string, fallback?: T): T | undefined => (values.has(key) ? JSON.parse(values.get(key) as string) as T : fallback),
      update: (key: string, value: unknown) => {
        if (value === undefined) values.delete(key);
        else values.set(key, JSON.stringify(value));
        return Promise.resolve();
      },
      keys: () => [...values.keys()],
      setKeysForSync: () => undefined,
    });
    this.subscriptions = [];
    this.extension = loadExtension();
    await this.extension.activate({
      ...this.fake.controls.context(),
      subscriptions: this.subscriptions,
      workspaceState: memento(this.memento),
      globalState: memento(this.globalMemento),
    });
  }

  private async stop(): Promise<void> {
    await this.extension.deactivate();
    for (const subscription of this.subscriptions.splice(0).reverse()) subscription.dispose();
    for (const emitter of Object.values(this.fake.controls.events)) emitter.dispose();
    this.fake.controls.commands.clear();
  }

  /**
   * "Developer: Reload Window" (reload-suite.ts, serializer.test.ts, reloadPair.ts): the extension
   * stops and starts again with the same stored state, the tabs and the group locks come back, each
   * side preview panel goes to the serializer with its page's saved state and each shown Studio tab
   * to the custom editor provider.
   */
  public async reload(): Promise<void> {
    const tabs = this.groups.flatMap((group) => group.tabs);
    for (const tab of tabs) {
      await tab.queue;
      this.unload(tab);
      await tab.queue;
    }
    await this.stop();
    for (const tab of tabs) tab.panel = undefined;
    this.watchers.length = 0;
    this.problems.clear();
    this.lastPanelState.clear();
    await this.start();
    for (const tab of this.groups.flatMap((group) => group.tabs)) {
      if (tab.kind === "studio" && tab.isActive) this.resolve(tab);
      else if (tab.kind === "preview") {
        const panel = this.newPanel(PREVIEW_VIEW, tab.label, tab, {});
        panel.visible = tab.isActive;
        panel.active = tab.isActive && tab.group.isActive;
        await this.serializer!.deserializeWebviewPanel(panel, JSON.parse(tab.state ?? "null") ?? undefined);
      }
    }
    this.settle();
    this.fireEditors();
  }

  /** Closes the window; answers what went wrong in its host. */
  public async shutDown(): Promise<readonly string[]> {
    if (this.closed) return [];
    await this.stop();
    this.closed = true;
    for (const tab of this.groups.flatMap((group) => group.tabs)) {
      await tab.queue;
      await tab.page?.close().catch(() => undefined);
    }
    return [...this.errors, ...[...missingMembers].map((member) => `missing vscode member ${member}`)];
  }

  // -------------------------------------------------------------------------------------------
  // What the reader does
  // -------------------------------------------------------------------------------------------

  public pathOf(file: string): string {
    return path.resolve(this.folder, file);
  }

  /** A click on a file in the Explorer: it opens in the editor its association names. */
  public openFile(file: string): Tab {
    return this.open(this.pathOf(file), {});
  }

  /** "Open With" on a file of the Explorer, in the active group. */
  public openWith(file: string, viewType: "text" | "studio"): Tab {
    return this.open(this.pathOf(file), { viewType: viewType === "studio" ? STUDIO_VIEW : "default" });
  }

  /** A click on a search result: the file opens and its line (1-based) is selected. */
  public openSearchResult(file: string, line: number): Tab {
    const at = new Position(line - 1, 0);
    return this.open(this.pathOf(file), { selection: new Range(at, at) });
  }

  /** "View: Split Editor Right" (sourceStudioPair.test.ts): a copy of the active tab in a new group, which gets the focus. */
  public splitRight(): Tab {
    const source = this.active.activeTab!;
    return this.change(() => {
      const group = this.newGroup(this.groups.indexOf(this.active) + 1);
      const copy = this.newTab(source.kind, source.file, group);
      if (source.kind === "text") {
        copy.editor = this.newEditor(copy);
        copy.editor.selection = source.editor!.selection;
        copy.editor.selections = source.editor!.selections;
        copy.editor.visibleRanges = source.editor!.visibleRanges;
      }
      this.place(group, copy);
      this.activate(group);
      if (source.kind === "studio") this.resolve(copy);
      return copy;
    });
  }

  /** A click on a tab: it shows and its group gets the focus. */
  public focus(tab: Tab): void {
    this.change(() => {
      tab.group.activeTab = tab;
      this.activate(tab.group);
      if (tab.kind === "studio" && !tab.panel) this.resolve(tab);
    });
  }

  /** A click on the cross of a tab (sourceStudioPair.test.ts closes tabs). */
  public closeTab(tab: Tab): void {
    this.change(() => this.remove(tab));
  }

  /** "View: Close All Editors in Group": the group goes, locked or not (sourceStudioPair.test.ts closes a group). */
  public closeGroup(group: Group): void {
    this.change(() => {
      group.locked = false;
      // The active tab goes last: no other tab of a closing group is ever shown.
      for (const tab of [...group.tabs].sort((left, right) => Number(left.isActive) - Number(right.isActive))) this.remove(tab);
      this.dropIfEmpty(group);
    });
  }

  /** A command of the command palette. */
  public async run(command: string): Promise<void> {
    const registered = this.fake.controls.commands.get(command);
    assert.ok(registered, `the extension registers ${command}`);
    await registered();
  }

  /** The text editor shown for a file. */
  public editor(file: string): Editor {
    const target = this.pathOf(file);
    const tab = this.groups.flatMap((group) => (group.activeTab ? [group.activeTab] : []))
      .find((candidate) => candidate.kind === "text" && candidate.file === target);
    assert.ok(tab?.editor, `a text editor shows ${file}`);
    return tab.editor;
  }

  /** Places the cursor on a line (1-based) with the keyboard. */
  public moveCursor(file: string, line: number): void {
    this.select(this.editor(file), line - 1, 1);
  }

  /** Scrolls the text editor of a file so that `line` (1-based) is its first line. */
  public scrollEditor(file: string, line: number): void {
    this.scroll(this.editor(file), line - 1);
  }

  /** Types `text` at the cursor of the text editor of a file (lifecycle-sync.acceptance.ts, WORK-003 S1). */
  public type(file: string, text: string): void {
    const editor = this.editor(file);
    const offset = editor.document.offsetAt(editor.selection.active);
    this.fake.controls.events.changeTextDocument.fire(editor.document.editRange(offset, 0, text));
    this.typed.push({ editor, offset, length: text.length });
    const at = editor.document.positionAt(offset + text.length);
    editor.selection = new Selection(at, at);
    editor.selections = [editor.selection];
    this.fake.controls.events.changeSelection.fire({ textEditor: editor, selections: editor.selections, kind: 1 });
  }

  /** Selects the first `text` of the text editor of a file and presses Delete. */
  public deleteText(file: string, text: string): void {
    const editor = this.editor(file);
    const offset = editor.document.getText().indexOf(text);
    assert.ok(offset >= 0, `${file} holds ${text}`);
    this.fake.controls.events.changeTextDocument.fire(editor.document.editRange(offset, text.length, ""));
    const at = editor.document.positionAt(offset);
    editor.selection = new Selection(at, at);
    editor.selections = [editor.selection];
    this.fake.controls.events.changeSelection.fire({ textEditor: editor, selections: editor.selections, kind: 1 });
  }

  /**
   * "Undo" in the text editor of a file: the last text typed in it goes, and VS Code announces the
   * change with its undo reason (updateGlow.test.ts: an undo of the typing glows).
   */
  public undo(file: string): void {
    const editor = this.editor(file);
    const at = this.typed.map((entry) => entry.editor).lastIndexOf(editor);
    assert.ok(at >= 0, `something was typed in ${file}`);
    const { offset, length } = this.typed.splice(at, 1)[0]!;
    this.fake.controls.events.changeTextDocument.fire(editor.document.editRange(offset, length, "", 1));
    const position = editor.document.positionAt(offset);
    editor.selection = new Selection(position, position);
    editor.selections = [editor.selection];
    this.fake.controls.events.changeSelection.fire({ textEditor: editor, selections: editor.selections });
  }

  /** The text of a file as the window holds it, saved or not. */
  public textOf(file: string): string {
    return this.documentOf(this.pathOf(file)).getText();
  }

  /** The reader changes a setting (`section.key`) in the settings editor (sourceStudioPair.test.ts). */
  public setSetting(key: string, value: unknown): void {
    const values = this.fake.controls.configuration.values;
    values.set(key, { ...values.get(key), globalValue: value });
    this.fake.controls.events.changeConfiguration.fire({
      affectsConfiguration: (section: string) => key === section || key.startsWith(`${section}.`),
    });
  }

  /** A setting stored before the extension starts. */
  public seedSetting(key: string, value: { globalValue?: unknown; workspaceValue?: unknown }): void {
    this.fake.controls.configuration.values.set(key, { ...value });
  }

  /** The value stored for a setting, by scope. */
  public settingOf(key: string): { globalValue?: unknown; workspaceValue?: unknown } | undefined {
    return this.fake.controls.configuration.values.get(key);
  }

  /** The notifications the window showed. */
  public get messages(): ReadonlyArray<{ kind: string; text: string }> {
    return this.fake.controls.shownMessages;
  }

  private tell(file: string, event: "created" | "changed" | "deleted"): void {
    for (const watcher of this.watchers) {
      if (watcher.disposed) continue;
      const name = watcher.base === undefined ? file : path.relative(watcher.base, file);
      if (watcher.base !== undefined && !liesIn([watcher.base], file)) continue;
      if (globMatcher(watcher.pattern)(name.split(path.sep).join("/"))) watcher[event].fire(Uri.file(file));
    }
  }

  /**
   * An edit that moves no editor: `text` goes in before `line` (1-based) of the document, as a
   * WorkspaceEdit puts it. The text editors keep their visible line numbers
   * (lifecycle-sync.acceptance.ts, WORK-005 S2).
   */
  public insert(file: string, line: number, text: string): void {
    const document = this.documentOf(this.pathOf(file));
    const change = document.editRange(document.offsetAt(new Position(line - 1, 0)), 0, text);
    this.fake.controls.events.changeTextDocument.fire(change);
  }

  /**
   * A file is created or changed on disk: the watchers report it, and an open document that is not
   * dirty takes the new text (lifecycle.test.ts, incomingChanges.test.ts).
   */
  public writeFile(file: string, text: string): void {
    const target = this.pathOf(file);
    const existed = fs.existsSync(target);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text, "utf8");
    const document = this.fake.vscode.workspace.textDocuments.find((candidate) => candidate.uri.fsPath === target);
    if (document && !document.isDirty && document.getText() !== text) {
      const change = document.replaceText(text);
      document.isDirty = false;
      this.fake.controls.events.changeTextDocument.fire(change);
    }
    this.tell(target, existed ? "changed" : "created");
  }

  /** A file is deleted in the Explorer; its tabs stay (lifecycle-sync.acceptance.ts, WORK-004 S2). */
  public deleteFile(file: string): void {
    const target = this.pathOf(file);
    fs.rmSync(target);
    this.tell(target, "deleted");
  }

  /**
   * The reader renames a file in the Explorer: it moves on disk and VS Code reports the rename
   * (commentAnchors.test.ts renames in the Explorer). The walk closes the tabs of the file first: no
   * real-window test shows what a tab of a renamed file becomes.
   */
  public renameFile(from: string, to: string): void {
    const source = this.pathOf(from);
    const target = this.pathOf(to);
    assert.ok(!this.groups.some((group) => group.tabs.some((tab) => tab.file === source)), `no tab shows ${from}`);
    assert.ok(!fs.existsSync(target), `${to} does not exist yet`);
    fs.renameSync(source, target);
    const documents = this.fake.vscode.workspace.textDocuments;
    const held = documents.findIndex((document) => document.uri.fsPath === source);
    if (held >= 0) documents.splice(held, 1);
    this.tell(source, "deleted");
    this.tell(target, "created");
    this.fake.controls.events.renameFiles.fire({ files: [{ oldUri: Uri.file(source), newUri: Uri.file(target) }] });
  }

  /**
   * The writer commits every file of the workspace folder, in a real Git repository made there by the
   * first commit. From then on the window has the built-in Git extension (`vscode.git`, API
   * version 1), whose every answer is what `git` says about that repository
   * (realWindowGaps.ts `scenarioIncomingChanges`).
   */
  public commit(message: string): void {
    const git = (...args: string[]): string => execFileSync("git", ["-C", this.folder, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (!this.gitExtension) {
      git("init", "--quiet");
      git("config", "user.name", "Walk Writer");
      git("config", "user.email", "walk@example.invalid");
      git("config", "core.autocrlf", "false");
      git("config", "commit.gpgsign", "false");
      this.gitExtension = this.builtInGit(git);
    }
    git("add", "--all");
    git("commit", "--quiet", "--no-verify", "--message", message);
  }

  private builtInGit(git: (...args: string[]) => string): object {
    const never = new Emitter<void>();
    const inRepository = (file: string): string => path.relative(this.folder, file).split(path.sep).join("/");
    const repository = {
      show: (ref: string, file: string) => Promise.resolve().then(() => git("show", `${ref}:${inRepository(file)}`)),
      getConfig: (key: string) => Promise.resolve().then(() => git("config", "--get", key).trim()),
      state: {
        get HEAD() { return { commit: git("rev-parse", "HEAD").trim() }; },
        onDidChange: never.event,
      },
    };
    return {
      isActive: true,
      activate: () => Promise.resolve(),
      exports: { getAPI: () => ({ getRepository: (uri: Uri) => (liesIn([this.folder], uri.fsPath) ? repository : null) }) },
    };
  }

  /** "Remove Folder from Workspace" on the second folder (workspaceDisposal.test.ts). */
  public removeFolder(): () => void {
    const workspace = this.fake.vscode.workspace as unknown as { workspaceFolders: Array<{ uri: Uri }> };
    const removed = workspace.workspaceFolders.find((folder) => folder.uri.fsPath === this.folder)!;
    workspace.workspaceFolders = workspace.workspaceFolders.filter((folder) => folder !== removed);
    this.fake.controls.events.changeWorkspaceFolders.fire({ added: [], removed: [removed] });
    return () => {
      workspace.workspaceFolders = [...workspace.workspaceFolders, removed];
      this.fake.controls.events.changeWorkspaceFolders.fire({ added: [removed], removed: [] });
    };
  }

  /** The file watchers the extension holds now, by the folder they watch. */
  public liveWatchers(): Array<{ base: string | undefined; pattern: string }> {
    return this.watchers.filter((watcher) => !watcher.disposed).map(({ base, pattern }) => ({ base, pattern }));
  }

  // -------------------------------------------------------------------------------------------
  // What the reader sees in a webview
  // -------------------------------------------------------------------------------------------

  /** The tabs of one kind, over every group. */
  public tabs(kind: TabKind): Tab[] {
    return this.groups.flatMap((group) => group.tabs).filter((tab) => tab.kind === kind);
  }

  /** The page of a shown webview tab, once it shows its document. */
  public async page(tab: Tab): Promise<Page> {
    await until(`the page of the tab ${tab.label}`, () => tab.page !== undefined && tab.isActive);
    await tab.queue;
    const page = tab.page!;
    await page.locator("#sphinx-myst-preview-content").waitFor({ timeout: TIMEOUT_MS });
    return page;
  }
}

/**
 * Opens a window on a fresh workspace and starts the extension in it, or returns undefined after the
 * test was skipped for the lack of Chromium (STUDIO_REQUIRE_CHROMIUM=1: it fails instead). The
 * window closes when the test ends, and the test fails then on an error of its host.
 */
export async function openWindow(t: TestContext, setup: WindowSetup): Promise<VsWindow | undefined> {
  if (!fs.existsSync(path.join(BUNDLE, "preview.js"))) {
    throw new Error("out/bundle/ is not built: run `npm run compile` and `npm run bundle`.");
  }
  const browser = await fileBrowser(t);
  if (!browser) return undefined;
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "studio-window-")));
  for (const folder of ["notes", "workspace"]) fs.mkdirSync(path.join(root, folder));
  for (const [name, content] of Object.entries(setup.files)) {
    const file = path.resolve(root, "workspace", name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  let window: VsWindow | undefined;
  const server = await openPageServer({
    // As a webview: a file is served when it lies below a local resource root of an open panel.
    allowed: (file) => window !== undefined && liesIn(window.groups.flatMap((group) => group.tabs)
      .flatMap((tab) => ((tab.panel?.webview.options.localResourceRoots as Uri[] | undefined) ?? []).map((uri) => uri.fsPath)), file),
    read: (file) => fs.promises.readFile(file),
  });
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  missingMembers.clear();
  window = new VsWindow(server, context, root);
  for (const [key, value] of Object.entries(setup.settings ?? {})) window.seedSetting(key, value);
  const opened = window;
  running.push(async () => {
    const errors = await opened.shutDown();
    await closePages(browser);
    await server.close();
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    return errors;
  });
  await opened.start();
  return opened;
}
