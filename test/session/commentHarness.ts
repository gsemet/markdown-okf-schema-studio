/**
 * The harness of the comments controller tests: stub ports over maps, an in-memory document store
 * and a stub preview.
 */

import * as path from "node:path";

import { serializeSidecar, type CommentThread } from "../../src/core/comments/commentModel";
import { createMemoryDocumentStore, type MemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import type { HostDocument } from "../../src/host-api/documentStore";
import { CommentsController, createCommentsState } from "../../src/session/features/comments";
import { createScrollState } from "../../src/session/features/scrollSync";

/** A path of the in-memory workspace, native like the document paths the host hands out. */
export const w = (name: string): string => path.resolve("/w", name);
export const DOCUMENT = w("a.md");
export const DOCUMENT_ID = `file://${DOCUMENT}`;
export const SIDECAR = w("a.comments.json");

export const thread = (id: string, line: number, quote = "needle"): CommentThread => ({
  id,
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-10-21T10:00:00Z",
  comments: [{ id: `c_${id}`, author: "Ada", createdAt: "2026-10-21T10:00:00Z", body: `body of ${id}` }],
});

export const sidecarOf = (documentName: string, threads: CommentThread[]): string =>
  serializeSidecar({ document: documentName, threads });

function notFound(path: string): Error {
  return Object.assign(new Error(`not found: ${path}`), { code: "ENOENT" });
}

export interface Setup {
  readonly files: Map<string, string>;
  readonly sizes: Map<string, number>;
  readonly directories: Set<string>;
  readonly links: Set<string>;
  readonly warnings: string[];
  /** What the extension log was told: the message and the error. */
  readonly logged: Array<[string, unknown]>;
  readonly renames: Array<[string, string]>;
  readonly writes: string[];
  readonly reads: string[];
  readonly posted: Array<Record<string, any>>;
  /** Open buffers a test describes by hand; the others are in {@link store}. */
  readonly open: Map<string, { path: string; isDirty: boolean; getText(): string }>;
  readonly store: MemoryDocumentStore;
  readonly previews: any[];
  readonly controller: CommentsController;
  /** Live sidecar watchers and live listener subscriptions the stub host handed out. */
  readonly watching: { watchers: number; subscriptions: number };
  readonly hooks: {
    readFile?: (path: string) => Promise<Uint8Array> | undefined;
    /** Makes a write of this path fail, with the returned error or a plain one. */
    failWrite?: (path: string) => boolean | Error;
  };
  preview(extra?: Record<string, unknown>): any;
  /** Opens the document of the preview with this text, saved on disk. */
  openDocument(text: string): HostDocument;
  /** Delivers a page message to its handler. */
  send(type: string, message: Record<string, unknown>, preview: any): Promise<void>;
}

export function setup(): Setup {
  const files = new Map<string, string>();
  const sizes = new Map<string, number>();
  const directories = new Set<string>();
  const links = new Set<string>();
  const warnings: string[] = [];
  const logged: Array<[string, unknown]> = [];
  const renames: Array<[string, string]> = [];
  const writes: string[] = [];
  const reads: string[] = [];
  const posted: Array<Record<string, any>> = [];
  const open = new Map<string, { path: string; isDirty: boolean; getText(): string }>();
  const store = createMemoryDocumentStore();
  const previews: any[] = [];
  const hooks: Setup["hooks"] = {};
  const watching = { watchers: 0, subscriptions: 0 };
  const subscribe = (): { dispose(): void } => {
    watching.subscriptions += 1;
    let live = true;
    return { dispose: () => { if (live) { live = false; watching.subscriptions -= 1; } } };
  };
  const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
  const failWrite = (path: string): void => {
    const failure = hooks.failWrite?.(path);
    if (failure) throw failure === true ? new Error("disk full") : failure;
  };
  const documents = {
    idOf: (path: string) => `file://${path}`,
    get: (id: string) => open.get(id) ?? store.get(id),
    applyEdits: (...args: Parameters<MemoryDocumentStore["applyEdits"]>) => store.applyEdits(...args),
  };
  const host = {
    files: {
      stat: async (path: string) => {
        if (directories.has(path)) return { kind: "directory", size: 0 };
        const text = files.get(path);
        if (text === undefined) throw notFound(path);
        return { kind: "file", size: sizes.get(path) ?? encode(text).length };
      },
      readFile: async (path: string) => {
        reads.push(path);
        const held = hooks.readFile?.(path);
        if (held) return held;
        const text = files.get(path);
        if (text === undefined) throw notFound(path);
        return encode(text);
      },
      writeFile: async (path: string, data: Uint8Array) => {
        failWrite(path);
        // The store writes a temporary file and renames it: the write counts when it lands on its path.
        files.set(path, new TextDecoder().decode(data));
        if (!path.endsWith(".tmp")) writes.push(path);
      },
      rename: async (from: string, to: string) => {
        failWrite(to);
        files.set(to, files.get(from)!);
        files.delete(from);
        if (from.endsWith(".tmp")) writes.push(to);
        else renames.push([from, to]);
      },
      delete: async (path: string) => { files.delete(path); },
      isSymbolicLink: async (path: string) => links.has(path),
      realpath: async (path: string) => path,
    },
    ui: { showWarning: (text: string) => { warnings.push(text); return Promise.resolve(); } },
    logger: {
      error: (message: string, error?: unknown) => { logged.push([message, error]); },
      warn: () => undefined,
      info: () => undefined,
    },
    documents,
    paths: { userName: () => "Os Name" },
    settings: { section: () => ({ get: (_key: string, fallback: unknown) => fallback }) },
    vcs: { userName: async () => "Ada" },
    watcher: {
      watch: () => {
        watching.watchers += 1;
        let live = true;
        return {
          onDidCreate: subscribe, onDidChange: subscribe, onDidDelete: subscribe,
          dispose: () => { if (live) { live = false; watching.watchers -= 1; } },
        };
      },
    },
  };
  const manager: any = { host, sessions: () => new Set(previews), threadChanges: { hold: () => () => undefined } };
  const controller = new CommentsController(manager);
  const handlers = new Map<string, (message: any, preview: any) => Promise<void>>();
  controller.register({ on: (type: string, handler: any) => { handlers.set(type, handler); } } as never);

  const preview = (extra: Record<string, unknown> = {}): any => {
    const value = {
      disposed: false,
      restrictedReads: false,
      workspaceRoot: path.dirname(DOCUMENT),
      configuration: { showComments: true },
      edits: { active: false },
      documentUri: DOCUMENT_ID,
      get document() { return documents.get(this.documentUri); },
      stage: {
        activeDocumentPath: DOCUMENT,
        activeDocumentIdentity: DOCUMENT_ID,
        activeDocumentRevision: 2,
        requestId: 5,
      },
      comments: createCommentsState(),
      scroll: createScrollState(),
      probe: { commentPosts: 0 },
      postToPage: (message: Record<string, unknown>) => {
        posted.push(message);
        return Promise.resolve();
      },
    };
    Object.assign(value, extra);
    previews.push(value);
    return value;
  };
  const openDocument = (text: string): HostDocument => {
    files.set(DOCUMENT, text);
    return store.add(DOCUMENT_ID, text, DOCUMENT);
  };
  const send = (type: string, message: Record<string, unknown>, to: any): Promise<void> =>
    handlers.get(type)!(message, to);
  return {
    files, sizes, directories, links, warnings, logged, renames, writes, reads, posted, open, store, previews, controller, hooks,
    watching, preview, openDocument, send,
  };
}

/** Runs the pending post of the threads of a preview now. */
export const postNow = (s: Setup, preview: unknown): Promise<void> => (s.controller as any).post(preview);

export const threadsOf = (message: Record<string, any>): Array<Record<string, any>> => message.threads;

/** The threads of the last `previewComments` message. */
export const lastThreads = (s: Setup): Array<Record<string, any>> =>
  threadsOf(s.posted.filter((message) => message.type === "previewComments").at(-1)!);

/** `[ok, reason]` of every action result the page was told. */
export const results = (s: Setup): Array<[boolean, string | undefined]> =>
  s.posted.filter((message) => message.type === "previewCommentResult").map((message) => [message.ok, message.reason]);
