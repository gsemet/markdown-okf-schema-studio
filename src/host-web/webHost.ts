/**
 * `createWebHost`: the complete {@link HostServices} of the web host. The files are the
 * application's, mapped under {@link WEB_ROOT} ({@link WebFiles}); the documents live in memory with
 * their own undo ({@link WebDocumentStore}); what the page asks of the reader (notices, questions,
 * the file picker) is shown inside the page (`webUi.ts`); a followed link goes to the application
 * (`onOpen`). There is no editor, no process, no watcher, no repository and no workspace trust to
 * give, and no setting but the application's list of hidden comments: each such port is present and
 * answers "nothing". No host API, no Node built-ins.
 */

import { PREVIEW_CONFIGURATION_SECTION } from "../core/configuration/previewConfiguration";
import { BuildQueue } from "../core/render/buildQueue";
import type { HostCapabilities } from "../host-api/capabilities";
import type { ColorTheme } from "../host-api/colorTheme";
import type { DocumentStore } from "../host-api/documentStore";
import { EventSource, type HostEvent } from "../host-api/events";
import type { FileWatcher } from "../host-api/watcher";
import type { HostUi } from "../host-api/hostUi";
import type { HostServices } from "../host-api/index";
import type { Logger } from "../host-api/logger";
import type { PreviewRenderer } from "../host-api/previewRenderer";
import { normalizePosixPath } from "../host-memory/memoryFileSystem";
import type { OpenTarget } from "./types";
import { appPathOf, internalPathOf, WEB_ROOT, type WebFiles } from "./webFiles";

/** What the web host has: no save, no process, no watch, no paired editor, no workspace trust. */
export const WEB_CAPABILITIES: HostCapabilities = {
  undo: true,
  save: false,
  processes: false,
  watch: false,
  editorPairing: false,
  trust: false,
};

/** What `createWebHost` is made of. */
export interface WebHostOptions {
  documents: DocumentStore;
  files: WebFiles;
  ui: HostUi;
  /** The theme the page follows; the owner changes `kind` when the application's theme changes. */
  theme: ColorTheme;
  /** The author of a new comment; none (or empty): the session's own "Anonymous". */
  userName?: string;
  /** The prefixes of the hidden comments (`preview.hiddenComments`); the owner replaces `list`. */
  hiddenComments?: { list: readonly string[] };
  /** The internal folder of the document: what a link or a glob without a folder is searched in. */
  documentFolder: string;
  /** A followed link: a file below the root, or an address outside it. */
  onOpen(target: OpenTarget): void;
  /** Where the source renders run; none: in this window. */
  renderer?: PreviewRenderer;
  logger?: Logger;
}

const never = <T>(): HostEvent<T> => new EventSource<T>().event;

/** The console as a `Logger`. */
const consoleLogger: Logger = {
  error: (message, error) => console.error(message, error),
  warn: (message) => console.warn(message),
  info: (message) => console.info(message),
};

// @implements_req SwRS-MDOKFSTUDIO-EMBED-013
// @implements_req SwRS-MDOKFSTUDIO-EMBED-023
// @implements_req SwRS-MDOKFSTUDIO-EMBED-008
/** Creates the host services of one web Studio. */
export function createWebHost(options: WebHostOptions): HostServices {
  const { files, documents } = options;
  const folder = { id: documents.idOf(WEB_ROOT), path: WEB_ROOT, name: "project" };
  const userName = options.userName?.trim() || undefined;

  return {
    capabilities: WEB_CAPABILITIES,
    documents,
    files,
    // No `schemaFiles`: the files only answer asynchronously, so the session preloads the schema folder.
    paths: {
      canonicalPath: (path) => {
        const appPath = appPathOf(path);
        return appPath === undefined ? normalizePosixPath(path) : internalPathOf(appPath);
      },
      sourceExists: (path) => files.seen(path),
      userName: () => userName,
    },
    renderQueues: {
      create: (queueOptions) => new BuildQueue({ canonicalize: normalizePosixPath, ...queueOptions }),
    },
    linkedTargets: {
      // The application's files do not tell when they change: `refresh()` is the way to read them again.
      watch: () => {
        let open = true;
        return {
          state: () => ({ status: open ? "watching" : "closed", events: 0 }),
          dispose: () => { open = false; },
        };
      },
    },
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-011
    settings: {
      section: (name) => ({
        get: <T>(key: string, defaultValue: T): T =>
          name === PREVIEW_CONFIGURATION_SECTION && key === "hiddenComments" && options.hiddenComments
            ? options.hiddenComments.list as unknown as T
            : defaultValue,
      }),
      onDidChange: never(),
    },
    workspace: {
      trusted: true,
      onDidGrantTrust: never(),
      folders: () => [folder],
      folderOf: (path) => (appPathOf(path) === undefined ? undefined : folder),
      findFiles: (search) => files.findFiles(search, options.documentFolder),
    },
    ui: options.ui,
    vcs: {
      headText: () => Promise.resolve(undefined),
      userName: () => Promise.resolve(undefined),
      watchHead: () => undefined,
    },
    diagnostics: {
      create: () => ({ set: () => undefined, has: () => false, delete: () => undefined, dispose: () => undefined }),
    },
    logger: options.logger ?? consoleLogger,
    watcher: {
      watch: (): FileWatcher => ({
        onDidCreate: never(),
        onDidChange: never(),
        onDidDelete: never(),
        dispose: () => undefined,
      }),
    },
    processes: {
      environment: {},
      platform: "web",
      run: () => Promise.reject(new Error("The web Studio runs no process.")),
    },
    navigation: {
      showDocument(documentId, selection, showOptions) {
        const appPath = appPathOf(documents.pathOf(documentId));
        if (appPath === undefined || appPath === "") return Promise.resolve();
        const line = showOptions?.line ?? (selection ? selection.start.line + 1 : undefined);
        options.onOpen({ file: appPath, ...(line !== undefined ? { line } : {}) });
        return Promise.resolve<"other">("other");
      },
      openExternal(url) {
        options.onOpen({ url });
        return Promise.resolve(true);
      },
    },
    editors: { active: () => undefined, visible: () => [] },
    theme: options.theme,
    ...(options.renderer ? { previewRenderer: options.renderer } : {}),
  };
}
