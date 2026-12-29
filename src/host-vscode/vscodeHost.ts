/**
 * The VS Code host: every port of `src/host-api/` on the VS Code API. The extension reaches VS
 * Code through this adapter for documents and edits, files, settings, trust and folders, the
 * clipboard and notifications, Git, diagnostics, watchers, navigation, text editors, the color
 * theme and webview assets. Each
 * port reads the VS Code API when it is called, never at creation, so the adapter can be created
 * when the extension module loads.
 */

import * as vscode from "vscode";

import { createHeadBaseline, type GitExtensionLike } from "./headBaseline";
import type { AssetResolver } from "../host-api/assetResolver";
import type { DiagnosticEntry, DiagnosticSeverity, Diagnostics } from "../host-api/diagnostics";
import type { TextRange } from "../host-api/documentStore";
import { isFileNotFound, type FileKind, type FileSystem } from "../host-api/fileSystem";
import type { HostUi } from "../host-api/hostUi";
import { describeError, fireAndForget, type Logger } from "../host-api/logger";
import type { HostServices } from "../host-api/index";
import type { ColorTheme } from "../host-api/colorTheme";
import type { Navigation } from "../host-api/navigation";
import type { Settings } from "../host-api/settings";
import type { SettingScope, SettingScopes } from "../host-api/settingScopes";
import type { PairedEditor, TextEditors } from "../host-api/textEditors";
import type { VcsInfo } from "../host-api/vcsInfo";
import type { FileWatcher, Watcher } from "../host-api/watcher";
import type { WorkspaceFolderInfo, WorkspaceInfo } from "../host-api/workspaceInfo";
import { nodeRenderQueues } from "../node-services/build/buildQueue";
import { nodeLinkedTargetWatcher } from "../node-services/linkedTargetWatch";
import { nodeHostPaths } from "../node-services/paths";
import { createNodeFileSystem } from "../node-services/nodeFileSystem";
import { createNodeProcessRunner } from "../node-services/processRunner";
import { createWorkerRenderer } from "../node-services/renderWorker";
import { nodeSchemaFiles } from "../node-services/schemaFiles";
import { lastKeystrokeAt } from "./keystrokes";
import { createVscodeDocumentStore, type VscodeDocumentStore } from "./documents";
import { StudioSelections } from "./studioSelections";
import { StudioLines } from "./studioTabs";
import { createWorkspaceSettingsFiles, settingsFilesAffect, type WorkspaceSettingsFiles } from "./workspaceSettingsFiles";

/** The VS Code host's ports, with the VS Code-only parts of its document store and its assets. */
export interface VscodeHost extends HostServices {
  readonly documents: VscodeDocumentStore;
  /**
   * The asset resolver of one webview: workspace files and the extension bundle as webview URIs.
   * Without `extensionUri` the page gets no bundle URLs.
   */
  assets(webview: Pick<vscode.Webview, "asWebviewUri" | "cspSource">, extensionUri: vscode.Uri | undefined): AssetResolver;
  /** The port's view of a VS Code text editor. */
  editorOf(editor: vscode.TextEditor): PairedEditor;
  /** The Git user name is read again at its next use: the settings changed, or a preview opens. */
  forgetGitUserNames(): void;
}

/** A VS Code range from a host-neutral one. */
 function toVscodeRange(range: TextRange): vscode.Range {
  return new vscode.Range(range.start.line, range.start.character, range.end.line, range.end.character);
}

function kindOf(type: vscode.FileType): FileKind {
  if (type & vscode.FileType.Directory) return "directory";
  return type & vscode.FileType.File ? "file" : "other";
}

/** A folder of the window that only a file system provider of VS Code can serve. */
function virtualWorkspace(): boolean {
  return (vscode.workspace.workspaceFolders ?? []).some((folder) => folder.uri.scheme !== "file");
}

/**
 * A read by Node, with `workspace.fs` for what Node cannot read. "Not found" is final, unless the
 * window has a virtual folder (or `askAnyway` says so): asking twice for each missing file would
 * lose what reading through Node gains. When both fail, a missing file stays "not found" and any
 * other failure does not.
 */
async function nodeFirst<T>(
  fromNode: () => Promise<T>,
  fromVscode: () => Promise<T>,
  askAnyway: () => Promise<boolean> = async () => false,
): Promise<T> {
  try {
    return await fromNode();
  } catch (nodeError) {
    if (isFileNotFound(nodeError) && !virtualWorkspace() && !await askAnyway()) throw nodeError;
    try {
      return await fromVscode();
    } catch (vscodeError) {
      throw isFileNotFound(nodeError) ? vscodeError : nodeError;
    }
  }
}

/**
 * Files read by Node: the extension host runs on the machine of the files, and a read through
 * `workspace.fs` is one request to the window each. `workspace.fs`, which honours VS Code's file
 * system providers, reads what Node cannot, and writes and deletes. `realpath` has no VS Code API,
 * so it is Node's; so is a replacing `rename` (see it).
 */
function createVscodeFileSystem(): FileSystem {
  const node = createNodeFileSystem();
  return {
    get homeFolder() {
      return node.homeFolder;
    },
    get caseInsensitivePaths() {
      return node.caseInsensitivePaths;
    },
    stat: (path) => nodeFirst(
      () => node.stat(path),
      async () => {
        const stat = await vscode.workspace.fs.stat(vscode.Uri.file(path));
        return { kind: kindOf(stat.type), size: stat.size, mtimeMs: stat.mtime };
      },
      // Node follows a link, so a broken one is "not found"; `workspace.fs` gives the link itself.
      () => node.isSymbolicLink(path).catch(() => false),
    ),
    readFile: (path) => nodeFirst(
      () => node.readFile(path),
      async () => vscode.workspace.fs.readFile(vscode.Uri.file(path)),
    ),
    // `workspace.fs` has no ranged read; the extension host runs on the machine of the files, so the
    // prefix is read by Node, which opens the file and reads only the range. A path Node cannot open
    // (a virtual file system) is read whole through `workspace.fs` and cut to `maxBytes`.
    async readFilePrefix(path, maxBytes) {
      try {
        return await node.readFilePrefix(path, maxBytes);
      } catch (nodeError) {
        try {
          const whole = await vscode.workspace.fs.readFile(vscode.Uri.file(path));
          return whole.subarray(0, maxBytes);
        } catch {
          throw nodeError;
        }
      }
    },
    async writeFile(path, data) {
      await vscode.workspace.fs.writeFile(vscode.Uri.file(path), data);
    },
    readDirectory: (path) => nodeFirst(
      async () => {
        const entries = await node.readDirectory(path);
        // macOS can store a name decomposed; `workspace.fs` gives it composed, and so does this.
        if (process.platform !== "darwin") return entries;
        return entries.map(([name, kind]): [string, FileKind] => [name.normalize("NFC"), kind]);
      },
      async () => {
        const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(path));
        return entries.map(([name, type]): [string, FileKind] => [name, kindOf(type)]);
      },
    ),
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
    /**
     * A replacing rename goes through Node: VS Code's `workspace.fs.rename` with `overwrite` deletes
     * the target first and renames after, so a reader (a watcher, another process) could find the
     * file missing. Node's `fs.rename` replaces the target in one step, which the write through a
     * temporary file relies on. A rename that must not replace keeps going through VS Code.
     */
    async rename(from, to, options) {
      if (options?.overwrite === true) {
        await node.rename(from, to, { overwrite: true });
        return;
      }
      await vscode.workspace.fs.rename(vscode.Uri.file(from), vscode.Uri.file(to), { overwrite: false });
    },
    async delete(path) {
      await vscode.workspace.fs.delete(vscode.Uri.file(path), { recursive: false, useTrash: false });
    },
    isSymbolicLink: (path) => node.isSymbolicLink(path),
    realpath: (path) => node.realpath(path),
  };
}

function folderInfo(folder: vscode.WorkspaceFolder): WorkspaceFolderInfo {
  return { id: folder.uri.toString(), path: folder.uri.fsPath, name: folder.name };
}

function createVscodeWorkspaceInfo(): WorkspaceInfo {
  return {
    get trusted() {
      return vscode.workspace.isTrusted;
    },
    onDidGrantTrust: (listener) => vscode.workspace.onDidGrantWorkspaceTrust(() => listener()),
    folders: () => (vscode.workspace.workspaceFolders ?? []).map(folderInfo),
    folderOf(path) {
      const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(path));
      return folder ? folderInfo(folder) : undefined;
    },
    async findFiles(search) {
      const cancellation = search.signal ? new vscode.CancellationTokenSource() : undefined;
      const cancel = (): void => cancellation?.cancel();
      if (search.signal?.aborted) cancel();
      search.signal?.addEventListener("abort", cancel, { once: true });
      try {
        const uris = await vscode.workspace.findFiles(
          new vscode.RelativePattern(vscode.Uri.file(search.base), search.pattern),
          search.exclude,
          search.maxResults,
          cancellation?.token,
        );
        return uris.map((uri) => uri.fsPath);
      } finally {
        search.signal?.removeEventListener("abort", cancel);
        cancellation?.dispose();
      }
    },
  };
}

function createVscodeSettings(files: WorkspaceSettingsFiles): Settings {
  return {
    section: (name, resource) => vscode.workspace.getConfiguration(name, resource === undefined ? undefined : vscode.Uri.parse(resource)),
    onDidChange: (listener) => {
      const configuration = vscode.workspace.onDidChangeConfiguration((event) => listener({
        affects: (section) => event.affectsConfiguration(section),
      }));
      // A workspace or folder settings file changed: VS Code reports nothing for a value it drops.
      const settingsFiles = files.onDidChange(() => listener({ affects: settingsFilesAffect }));
      return new vscode.Disposable(() => {
        configuration.dispose();
        settingsFiles.dispose();
      });
    },
  };
}

/** The only settings the extension writes: its own (the retired ones it removes), and the editor association it restores. */
function isWritableSetting(section: string, key: string): boolean {
  return (section === "workbench" && key === "editorAssociations")
    || section === "markdownOkfSchemaStudio" || section.startsWith("markdownOkfSchemaStudio.");
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-046
/** The one place that writes a setting (VS Code `ConfigurationTarget`); every other key is refused. */
export function createVscodeSettingScopes(files: WorkspaceSettingsFiles = createWorkspaceSettingsFiles()): SettingScopes {
  const target = (scope: SettingScope): vscode.ConfigurationTarget =>
    scope === "user" ? vscode.ConfigurationTarget.Global : vscode.ConfigurationTarget.Workspace;
  return {
    // The workspace and folder levels come from their files: VS Code drops a value a `machine` setting
    // holds there, which is the one the session must tell the user about.
    inspect(section, key, resource) {
      const inspected = vscode.workspace.getConfiguration(section).inspect(key);
      const fromFiles = files.levels(section, key, resource);
      return {
        user: inspected?.globalValue,
        workspace: inspected?.workspaceValue ?? fromFiles.workspace,
        workspaceFolder: inspected?.workspaceFolderValue ?? fromFiles.workspaceFolder,
      };
    },
    write(section, key, value, scope) {
      if (!isWritableSetting(section, key)) {
        return Promise.reject(new Error(`The extension never writes the setting ${section}.${key}.`));
      }
      return Promise.resolve(vscode.workspace.getConfiguration(section).update(key, value, target(scope)));
    },
  };
}

function createVscodeUi(logger: Logger): HostUi {
  return {
    showInformation: (message) => vscode.window.showInformationMessage(message),
    showWarning: (message, ...actions) => vscode.window.showWarningMessage(message, ...actions),
    showError: (message) => vscode.window.showErrorMessage(message),
    pickFile: (options) => Promise.resolve(vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: true,
      canSelectFolders: false,
      defaultUri: vscode.Uri.file(options.defaultDirectory),
      filters: options.filters,
      openLabel: options.openLabel,
    })).then((picked) => {
      const file = picked?.[0];
      return file ? { path: file.fsPath, local: file.scheme === "file" } : undefined;
    }),
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-065
    pickSaveFile: (options) => Promise.resolve(vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(options.defaultPath),
      filters: options.filters,
      saveLabel: options.saveLabel,
    })).then((picked) => picked?.fsPath),
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-066
    confirm: (options) => Promise.resolve(vscode.window.showWarningMessage(
      options.message,
      { modal: true, ...(options.detail === undefined ? {} : { detail: options.detail }) },
      options.confirmLabel,
    )).then((choice) => choice === options.confirmLabel),
    showProblems: () => vscode.commands.executeCommand<void>("workbench.actions.view.problems"),
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-003
    setPreviewEditing: (editing) => {
      fireAndForget(
        logger,
        vscode.commands.executeCommand("setContext", "markdownOkfSchemaStudio.previewEditing", editing),
        "Setting the previewEditing context",
      );
    },
    readClipboard: () => vscode.env.clipboard.readText(),
    writeClipboard: (text) => vscode.env.clipboard.writeText(text),
  };
}

/** Git through the optional built-in Git extension (no process is spawned). */
function createVscodeVcsInfo(): VcsInfo & { forgetUserNames(): void } {
  const headBaseline = createHeadBaseline<vscode.Uri>(() =>
    vscode.extensions.getExtension("vscode.git") as unknown as GitExtensionLike<vscode.Uri> | undefined);
  return {
    forgetUserNames: () => headBaseline.forgetUserNames(),
    headText: (documentId, currentLength) => headBaseline.read(vscode.Uri.parse(documentId), currentLength),
    userName: (documentId) => headBaseline.userName(vscode.Uri.parse(documentId)),
    watchHead: (documentId, listener) => headBaseline.watch(vscode.Uri.parse(documentId), listener),
  };
}

const SEVERITIES: Readonly<Record<DiagnosticSeverity, vscode.DiagnosticSeverity>> = {
  get error() {
    return vscode.DiagnosticSeverity.Error;
  },
  get warning() {
    return vscode.DiagnosticSeverity.Warning;
  },
  get information() {
    return vscode.DiagnosticSeverity.Information;
  },
  get hint() {
    return vscode.DiagnosticSeverity.Hint;
  },
};

function toDiagnostic(entry: DiagnosticEntry): vscode.Diagnostic {
  const diagnostic = new vscode.Diagnostic(toVscodeRange(entry.range), entry.message, SEVERITIES[entry.severity]);
  if (entry.source !== undefined) diagnostic.source = entry.source;
  if (entry.code !== undefined) diagnostic.code = entry.code;
  return diagnostic;
}

function createVscodeDiagnostics(): Diagnostics {
  return {
    create(name) {
      const collection = vscode.languages.createDiagnosticCollection(name);
      return {
        set: (documentId, entries) => collection.set(vscode.Uri.parse(documentId), entries.map(toDiagnostic)),
        has: (documentId) => collection.has(vscode.Uri.parse(documentId)),
        delete: (documentId) => collection.delete(vscode.Uri.parse(documentId)),
        dispose: () => collection.dispose(),
      };
    },
  };
}

function createVscodeWatcher(): Watcher {
  return {
    watch(base, pattern): FileWatcher {
      const watcher = vscode.workspace.createFileSystemWatcher(base === undefined
        ? pattern
        : new vscode.RelativePattern(vscode.Uri.file(base), pattern));
      return {
        onDidCreate: (listener) => watcher.onDidCreate((uri) => listener(uri.fsPath)),
        onDidChange: (listener) => watcher.onDidChange((uri) => listener(uri.fsPath)),
        onDidDelete: (listener) => watcher.onDidDelete((uri) => listener(uri.fsPath)),
        dispose: () => watcher.dispose(),
      };
    },
  };
}

/** The only schemes handed to the operating system. */
const EXTERNAL_URI_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "mailto", "xmpp"]);

function createVscodeNavigation(selections: StudioSelections, lines: StudioLines): Navigation {
  return {
    async showDocument(documentId, selection, options) {
      const targetUri = vscode.Uri.parse(documentId);
      // The selection is Studio's own: the session marks the line itself (4.5), the jump signal must not mark it twice.
      if (selection) selections.expect(targetUri.toString(), selection.start.line, "marked-by-session");
      const existingGroup = vscode.window.tabGroups.all.find((group) => group.tabs.some((tab) =>
        tab.input instanceof vscode.TabInputText && tab.input.uri.fsPath === targetUri.fsPath));
      const viewColumn = existingGroup?.viewColumn ?? vscode.ViewColumn.One;
      const open = () => vscode.commands.executeCommand("vscode.open", targetUri, {
        viewColumn,
        preview: false,
        ...(selection ? { selection: toVscodeRange(selection) } : {}),
      });
      // @implements_req SwRS-MDOKFSTUDIO-WORK-047
      if (options?.fromStudioTab) {
        return lines.openFromStudioTab(targetUri, options.line ?? 1, viewColumn, open);
      }
      await open();
    },
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-056
    openExternal: async (url) => {
      // Last line of defence: the parsed URI, not the raw string, decides what the OS opens.
      let uri: vscode.Uri;
      try {
        uri = vscode.Uri.parse(url, true);
      } catch {
        return false;
      }
      if (!EXTERNAL_URI_SCHEMES.has(uri.scheme.toLowerCase())) return false;
      return vscode.env.openExternal(uri);
    },
  };
}

/** A VS Code text editor as a {@link PairedEditor}: every read goes to the live editor. */
function pairedEditor(editor: vscode.TextEditor, documents: VscodeDocumentStore): PairedEditor {
  return {
    document: documents.of(editor.document),
    get fsPath() {
      return editor.document.uri.fsPath;
    },
    get firstVisibleLine() {
      return editor.visibleRanges[0]?.start.line;
    },
    isLineVisible: (line) => editor.visibleRanges[0]?.contains(new vscode.Position(line, 0)) ?? false,
    get selectionLine() {
      return editor.selection.active.line;
    },
    get column() {
      return editor.viewColumn;
    },
    revealLine(line, position) {
      const at = new vscode.Position(line, 0);
      editor.revealRange(
        new vscode.Range(at, at),
        position === "top" ? vscode.TextEditorRevealType.AtTop : vscode.TextEditorRevealType.InCenterIfOutsideViewport,
      );
    },
  };
}

function createVscodeEditors(documents: VscodeDocumentStore): TextEditors {
  return {
    active: () => {
      const editor = vscode.window.activeTextEditor;
      return editor ? pairedEditor(editor, documents) : undefined;
    },
    visible: () => vscode.window.visibleTextEditors.map((editor) => pairedEditor(editor, documents)),
    lastKeystrokeAt,
    selectionsOf: (documentId) => vscode.window.visibleTextEditors
      .filter((editor) => editor.document.uri.toString() === documentId)
      .flatMap((editor) => editor.selections.map((selection) => ({
        startLine: selection.start.line,
        endLine: selection.end.line,
      }))),
  };
}

function createVscodeTheme(): ColorTheme {
  return {
    get kind() {
      return vscode.window.activeColorTheme.kind;
    },
  };
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-002
/** The log lines go to one output channel, created when the first line is written. */
function createVscodeLogger(): Logger {
  let channel: vscode.OutputChannel | undefined;
  const write = (level: string, message: string): void => {
    channel ??= vscode.window.createOutputChannel("Markdown OKF-Schema Studio");
    channel.appendLine(`${new Date().toISOString()} [${level}] ${message}`);
  };
  return {
    error: (message, error) => write("error", error === undefined ? message : `${message} ${describeError(error)}`),
    warn: (message) => write("warn", message),
    info: (message) => write("info", message),
  };
}

/** Creates the VS Code host; the selections Studio itself makes are recorded in `selections`. */
export function createVscodeHost(selections = new StudioSelections(), lines = new StudioLines()): VscodeHost {
  const documents = createVscodeDocumentStore();
  const settingsFiles = createWorkspaceSettingsFiles();
  const logger = createVscodeLogger();
  const vcs = createVscodeVcsInfo();
  return {
    capabilities: {
      undo: true,
      save: true,
      processes: true,
      watch: true,
      editorPairing: true,
      trust: true,
    },
    documents,
    files: createVscodeFileSystem(),
    // The extension host runs in Node: the synchronous schema lookup reads the disk directly.
    schemaFiles: nodeSchemaFiles,
    // Likewise the synchronous path checks, the render queue and the direct watches of linked files.
    paths: nodeHostPaths,
    renderQueues: nodeRenderQueues,
    linkedTargets: nodeLinkedTargetWatcher,
    settings: createVscodeSettings(settingsFiles),
    settingScopes: createVscodeSettingScopes(settingsFiles),
    workspace: createVscodeWorkspaceInfo(),
    ui: createVscodeUi(logger),
    vcs,
    forgetGitUserNames: () => vcs.forgetUserNames(),
    diagnostics: createVscodeDiagnostics(),
    logger,
    watcher: createVscodeWatcher(),
    processes: createNodeProcessRunner(),
    navigation: createVscodeNavigation(selections, lines),
    editors: createVscodeEditors(documents),
    theme: createVscodeTheme(),
    // @implements_req SwRS-MDOKFSTUDIO-WORK-004
    // The source renders run in a worker thread: the extension host stays free while one runs.
    previewRenderer: createWorkerRenderer(),
    editorOf: (editor) => pairedEditor(editor, documents),
    assets: (webview, extensionUri) => ({
      get cspSource() {
        return webview.cspSource;
      },
      resourceUri: (path) => webview.asWebviewUri(vscode.Uri.file(path)).toString(),
      bundleUri: (...segments) => extensionUri
        ? webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "out", "bundle", ...segments)).toString()
        : undefined,
    }),
  };
}
