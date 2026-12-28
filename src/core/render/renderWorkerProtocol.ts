/**
 * The source render and the comment jobs in a worker without a file system (a web worker): the
 * messages between the worker and its host, and the worker side. The worker runs
 * `renderPreviewSource` and `runCommentJob`; every file query
 * goes back to the host, which answers it from its own `FileSystem`, so the resource policy decides
 * in the worker as it would on the host side. The Node worker has file access of its own and does
 * not use this (`src/node-services/renderWorker.ts`).
 */

import { type CommentJob, type CommentJobPriority, type CommentJobResult, runCommentJob } from "../comments/commentJobs";
import type { FileSystem } from "../files/fileSystem";
import { preloadMystEngine } from "./mystEngine";
import { renderPreviewSource, type SourceRenderInput, type SourceRenderOutput } from "./renderPipeline";

/** The file queries a render or a comment job makes: the reads of the `FileSystem` port. */
export type WorkerFileMethod = "stat" | "readFile" | "readDirectory" | "realpath" | "isSymbolicLink";

/** An error of the host's `FileSystem` as it crosses; `code` is what `isFileNotFound` reads. */
export interface WorkerFileError {
  name: string;
  message: string;
  code?: string;
}

/** What crosses of a thrown error. */
export function errorFacts(error: unknown): WorkerFileError {
  const { name, message, code } = (error ?? {}) as Partial<WorkerFileError>;
  return { name: name ?? "Error", message: message ?? String(error), ...(code ? { code } : {}) };
}

/** The error of what crossed: its name, its message and its code. */
export function errorOf({ name, message, code }: WorkerFileError): Error {
  return Object.assign(new Error(message), { name, ...(code ? { code } : {}) });
}

/** What a worker is asked to do: a render, or a comment job and its turn among the waiting work. */
export type WorkerWork =
  | { type: "render"; input: SourceRenderInput }
  | { type: "comment"; job: CommentJob; priority: CommentJobPriority };

/** What the host sends: renders, comment jobs, and the answers to the worker's file queries. */
export type ToRenderWorker =
  | (WorkerWork & { id: number; homeFolder?: string; caseInsensitivePaths?: boolean })
  | { type: "fileResult"; request: number; value: unknown }
  | { type: "fileError"; request: number; error: WorkerFileError };

/** What the worker sends: its readiness, the end of a render or of a comment job, and its file queries. */
export type FromRenderWorker =
  | { type: "ready" }
  | { type: "done"; id: number; output: SourceRenderOutput }
  | { type: "commentDone"; id: number; result: CommentJobResult }
  | { type: "failed"; id: number; message: string; name?: string; code?: string }
  | { type: "file"; request: number; method: WorkerFileMethod; path: string };

/** One end of the channel between a render worker and its host. */
export interface RenderWorkerEndpoint<Incoming, Outgoing> {
  postMessage(message: Outgoing): void;
  onMessage(listener: (message: Incoming) => void): void;
}

interface Query {
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

/** The worker side: serves the renders and comment jobs `endpoint` receives, then says it is ready. */
export function serveSourceRenders(endpoint: RenderWorkerEndpoint<ToRenderWorker, FromRenderWorker>): void {
  const queries = new Map<number, Query>();
  let nextRequest = 1;
  const query = <Value>(method: WorkerFileMethod, path: string): Promise<Value> =>
    new Promise((resolve, reject) => {
      const request = nextRequest++;
      queries.set(request, { resolve: resolve as (value: unknown) => void, reject });
      endpoint.postMessage({ type: "file", request, method, path });
    });
  const answered = (request: number): Query | undefined => {
    const waiting = queries.get(request);
    queries.delete(request);
    return waiting;
  };
  const refuseWrite = (): Promise<never> => Promise.reject(new Error("A render never writes a file."));
  const filesOf = (facts: Pick<FileSystem, "homeFolder" | "caseInsensitivePaths">): FileSystem => ({
    homeFolder: facts.homeFolder,
    caseInsensitivePaths: facts.caseInsensitivePaths,
    stat: (path) => query("stat", path),
    readFile: (path) => query("readFile", path),
    // The worker's file channel has no ranged read; no render reads a prefix, so this cuts a full read.
    readFilePrefix: async (path, maxBytes) => (await query<Uint8Array>("readFile", path)).subarray(0, maxBytes),
    readDirectory: (path) => query("readDirectory", path),
    realpath: (path) => query("realpath", path),
    isSymbolicLink: (path) => query("isSymbolicLink", path),
    writeFile: refuseWrite,
    rename: refuseWrite,
    delete: refuseWrite,
  });

  endpoint.onMessage((message) => {
    if (message.type === "render") {
      renderPreviewSource(message.input, filesOf(message)).then(
        (output) => endpoint.postMessage({ type: "done", id: message.id, output }),
        (error: unknown) => endpoint.postMessage({
          type: "failed",
          id: message.id,
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    } else if (message.type === "comment") {
      runCommentJob(message.job, filesOf(message)).then(
        (result) => endpoint.postMessage({ type: "commentDone", id: message.id, result }),
        (error: unknown) => endpoint.postMessage({ type: "failed", id: message.id, ...errorFacts(error) }),
      );
    } else if (message.type === "fileResult") {
      answered(message.request)?.resolve(message.value);
    } else if (message.type === "fileError") {
      answered(message.request)?.reject(errorOf(message.error));
    }
  });
  // Load the engine while the worker waits for its first render.
  preloadMystEngine();
  endpoint.postMessage({ type: "ready" });
}
