/**
 * The render worker: the {@link PreviewRenderer} port on Node's `worker_threads`. The source render
 * of a preview (MyST to HTML, `renderPreviewSource`) and the comment jobs (`runCommentJob`, which
 * parse the whole document) run in a worker thread, plain data in and out, so a long render never blocks the extension host, and an aborted render stops at
 * once: its worker is terminated and the next render gets a fresh one. A thread gets a render only
 * once it is ready; a render aborted before that never stops the starting thread.
 *
 * The same file is the worker's entry: the esbuild bundle emits it as `out/bundle/renderWorker.js`
 * next to `extension.js`, and the compiled tests load `out/src/node-services/renderWorker.js`.
 * When a worker cannot start (the file is missing, the thread fails before it is ready), the
 * renderer falls back to the in-process work for good. The thread does one thing at a time: waiting
 * work takes its turn by rank (a person's comment action, then a render, then a listing of the
 * threads), and an aborted comment job never stops the thread. A worker that dies during a render
 * or a comment job fails it (rendering the same input on the host could take the host down with it); after
 * three such deaths in a row the renderer falls back as well.
 */

import * as path from "node:path";
import { isMainThread, parentPort, threadId, Worker, workerData } from "node:worker_threads";

import {
  type CommentJob,
  type CommentJobRunner,
  jobRank,
  runCommentJob,
} from "../core/comments/commentJobs";
import {
  RenderCanceledError,
  renderPreviewSource,
  type SourceRenderer,
  type SourceRenderInput,
  type SourceRenderOutput,
} from "../core/render/renderPipeline";
import { preloadMystEngine } from "../core/render/mystEngine";
import { errorFacts, errorOf, type WorkerWork } from "../core/render/renderWorkerProtocol";
import type { PreviewRenderer } from "../host-api/previewRenderer";
import { createNodeFileSystem } from "./nodeFileSystem";

/** Marks the threads this module starts (`workerData.role`). */
const WORKER_ROLE = "markdown-okf-schema-studio.render-worker";
/**
 * Workers rendering at the same time; more renders wait for a free one. One: a second thread would
 * start cold (thread and engine load) and cost more than waiting for the warm one.
 */
const DEFAULT_MAX_WORKERS = 1;
/** An idle worker is stopped after this long (ms). */
const DEFAULT_IDLE_MS = 300_000;
/** Deaths during a render, in a row, after which the renderer stays in-process. */
const MAX_CONSECUTIVE_CRASHES = 3;

type ToWorker = WorkerWork & { id: number };
type FromWorker =
  | { type: "ready" }
  /** `output`: the render, or the result of the comment job. */
  | { type: "done"; id: number; output: unknown; threadId: number }
  | { type: "failed"; id: number; message: string; name?: string; code?: string };

// ----- worker side -----

function serveRenders(): void {
  const port = parentPort;
  if (!port) return;
  port.on("message", (message: ToWorker) => {
    if (message?.type !== "render" && message?.type !== "comment") return;
    const work: Promise<unknown> = message.type === "render"
      ? renderPreviewSource(message.input, createNodeFileSystem())
      : runCommentJob(message.job, createNodeFileSystem());
    work.then(
      (output) => port.postMessage({ type: "done", id: message.id, output, threadId } satisfies FromWorker),
      (error: unknown) => port.postMessage({ type: "failed", id: message.id, ...errorFacts(error) } satisfies FromWorker),
    );
  });
  // Load the engine while the thread waits for its first render.
  preloadMystEngine();
  port.postMessage({ type: "ready" } satisfies FromWorker);
}

if (!isMainThread && (workerData as { role?: unknown } | null)?.role === WORKER_ROLE) {
  serveRenders();
}

// ----- host side -----

let workersEnabled = true;

/**
 * Test hook: `false` makes every renderer render in-process, for the unit harnesses that drive the
 * extension host on a mocked clock and expect a render to end within a few event-loop turns.
 */
export function setRenderWorkersEnabledForTests(enabled: boolean): void {
  workersEnabled = enabled;
}

/** Options of {@link createWorkerRenderer}; the defaults suit the extension. */
export interface WorkerRendererOptions {
  /** The worker's script; default: `renderWorker.js` next to this module. */
  scriptPath?: string;
  maxWorkers?: number;
  idleMs?: number;
  /** The render used when no worker can run; default: `renderPreviewSource`. */
  fallback?: SourceRenderer;
}

/** What the renderer did so far (for tests and diagnostics). */
export interface WorkerRendererStats {
  /** Workers started. */
  started: number;
  /** Workers stopped because their render was aborted. */
  aborted: number;
  /** Renders a worker finished. */
  workerRenders: number;
  /** Renders made in-process because no worker could run. */
  fallbackRenders: number;
  /** Comment jobs a worker finished. */
  workerComments: number;
  /** Comment jobs run in-process because no worker could run. */
  fallbackComments: number;
  /** The thread id of the worker that made the last worker render or comment job. */
  lastThreadId?: number;
  /** Why the renderer stays in-process, once it does. */
  disabledReason?: string;
}

/** A {@link PreviewRenderer} with its counters. */
export interface WorkerRenderer extends PreviewRenderer {
  stats(): WorkerRendererStats;
}

interface Job {
  id: number;
  work: WorkerWork;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  detach: () => void;
  /** Sent to the thread: only a ready thread gets a job, so an abort before that keeps it. */
  posted: boolean;
}

interface Handle {
  worker: Worker;
  ready: boolean;
  /** Stopped on purpose (abort, idle, dispose): its exit is not a failure. */
  stopping: boolean;
  job?: Job;
  idleTimer?: NodeJS.Timeout;
}

interface Waiter {
  rank: number;
  start: () => void;
  cancel: () => void;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** Creates the worker-thread renderer. Workers start on the first render, not before. */
export function createWorkerRenderer(options: WorkerRendererOptions = {}): WorkerRenderer {
  const scriptPath = options.scriptPath ?? path.join(__dirname, "renderWorker.js");
  const maxWorkers = Math.max(1, options.maxWorkers ?? DEFAULT_MAX_WORKERS);
  const idleMs = options.idleMs ?? DEFAULT_IDLE_MS;
  const fallback = options.fallback ?? ((input: SourceRenderInput) => renderPreviewSource(input, createNodeFileSystem()));
  const handles = new Set<Handle>();
  const waiters: Waiter[] = [];
  const stats: WorkerRendererStats = {
    started: 0, aborted: 0, workerRenders: 0, fallbackRenders: 0, workerComments: 0, fallbackComments: 0,
  };
  let nextId = 1;
  let crashes = 0;
  let disposed = false;
  let previewVisible = false;

  const inProcess = (work: WorkerWork): Promise<unknown> => {
    if (work.type === "comment") {
      stats.fallbackComments += 1;
      return runCommentJob(work.job, createNodeFileSystem());
    }
    stats.fallbackRenders += 1;
    return fallback(work.input);
  };

  /** Takes the waiting work whose turn it is: the first of the lowest rank. */
  const takeWaiter = (): Waiter | undefined => {
    if (waiters.length === 0) return undefined;
    const turn = waiters.reduce((best, waiter, index) => (waiter.rank < waiters[best]!.rank ? index : best), 0);
    return waiters.splice(turn, 1)[0];
  };

  const stop = (handle: Handle): void => {
    handle.stopping = true;
    if (handle.idleTimer) clearTimeout(handle.idleTimer);
    handles.delete(handle);
    void handle.worker.terminate().catch(() => undefined);
  };

  const disable = (reason: string): void => {
    stats.disabledReason ??= reason;
    for (const handle of [...handles]) {
      if (!handle.job) stop(handle);
    }
    // The work waiting for a worker runs in-process now.
    for (const waiter of waiters.splice(0)) waiter.start();
  };

  /** (Re)starts the idle time of a free worker; none runs while a preview is visible. */
  const startIdleTime = (handle: Handle): void => {
    if (handle.idleTimer) clearTimeout(handle.idleTimer);
    handle.idleTimer = undefined;
    if (previewVisible) return;
    handle.idleTimer = setTimeout(() => stop(handle), idleMs);
    handle.idleTimer.unref();
  };

  const release = (handle: Handle): void => {
    handle.job = undefined;
    const waiter = takeWaiter();
    if (waiter) {
      waiter.start();
      return;
    }
    // At most one idle worker stays: as long as a preview is visible, then for `idleMs`.
    const idle = [...handles].filter((other) => other !== handle && !other.job);
    if (idle.length > 0 || disposed || stats.disabledReason) {
      stop(handle);
      return;
    }
    handle.worker.unref();
    startIdleTime(handle);
  };

  const spawn = (): Handle | undefined => {
    let worker: Worker;
    try {
      worker = new Worker(scriptPath, { workerData: { role: WORKER_ROLE } });
    } catch (error) {
      disable(`the render worker could not start: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
    stats.started += 1;
    const handle: Handle = { worker, ready: false, stopping: false };
    handles.add(handle);
    const failed = (reason: string): void => {
      if (handle.stopping) return;
      handle.stopping = true;
      handles.delete(handle);
      const job = handle.job;
      handle.job = undefined;
      if (!handle.ready) {
        // The thread never came up: no worker will, render in-process from now on.
        disable(`the render worker could not start: ${reason}`);
        if (job) {
          job.detach();
          inProcess(job.work).then(job.resolve, job.reject);
        }
        return;
      }
      if (job) {
        job.detach();
        crashes += 1;
        if (crashes >= MAX_CONSECUTIVE_CRASHES) disable(`the render worker stopped ${crashes} times in a row: ${reason}`);
        job.reject(new Error(`The render worker stopped during the render: ${reason}`));
      }
      void worker.terminate().catch(() => undefined);
      takeWaiter()?.start();
    };
    worker.on("message", (message: FromWorker) => {
      if (message.type === "ready") {
        handle.ready = true;
        if (handle.job) post(handle, handle.job);
        return;
      }
      const job = handle.job;
      if (!job || job.id !== message.id) return;
      job.detach();
      if (message.type === "done") {
        crashes = 0;
        if (job.work.type === "render") stats.workerRenders += 1;
        else stats.workerComments += 1;
        stats.lastThreadId = message.threadId;
        release(handle);
        job.resolve(message.output);
      } else {
        release(handle);
        job.reject(job.work.type === "render" ? new Error(message.message) : errorOf({ name: "Error", ...message }));
      }
    });
    worker.on("error", (error) => failed(error instanceof Error ? error.message : String(error)));
    worker.on("exit", (code) => failed(`exit code ${code}`));
    return handle;
  };

  const post = (handle: Handle, job: Job): void => {
    job.posted = true;
    handle.worker.postMessage({ ...job.work, id: job.id } satisfies ToWorker);
  };

  const run = (handle: Handle, work: WorkerWork, signal: AbortSignal | undefined): Promise<unknown> =>
    new Promise((resolve, reject) => {
      if (handle.idleTimer) {
        clearTimeout(handle.idleTimer);
        handle.idleTimer = undefined;
      }
      handle.worker.ref();
      const onAbort = (): void => {
        if (handle.job !== job) return;
        job.detach();
        reject(new RenderCanceledError());
        if (!job.posted) {
          // The thread is still starting and never got this job: keep it for the next one.
          // Stopping it would only start another cold thread.
          release(handle);
          return;
        }
        // @implements_req SwRS-MDOKFSTUDIO-WORK-004
        // A comment job in the thread ends there: the thread is never stopped for it, and stays busy
        // until it answers.
        if (work.type === "comment") return;
        handle.job = undefined;
        // The render is stale: stop its thread now instead of waiting for a result nobody shows.
        stats.aborted += 1;
        stop(handle);
        const waiter = takeWaiter();
        if (waiter) {
          waiter.start();
        } else if (!disposed && !stats.disabledReason && handles.size < maxWorkers) {
          // A newer render usually follows an abort: start its thread (and engine) now.
          const spare = spawn();
          if (spare) release(spare);
        }
      };
      const job: Job = {
        id: nextId++,
        work,
        resolve,
        reject,
        detach: () => signal?.removeEventListener("abort", onAbort),
        posted: false,
      };
      handle.job = job;
      signal?.addEventListener("abort", onAbort, { once: true });
      if (handle.ready) post(handle, job);
    });

  const acquire = (): Handle | undefined => {
    const idle = [...handles].find((handle) => !handle.job);
    if (idle) return idle;
    return handles.size < maxWorkers ? spawn() : undefined;
  };

  const submit = (work: WorkerWork, signal: AbortSignal | undefined): Promise<unknown> => {
    if (signal?.aborted) return Promise.reject(new RenderCanceledError());
    if (disposed || stats.disabledReason || !workersEnabled) return inProcess(work);
    const handle = acquire();
    if (handle) return run(handle, work, signal);
    if (stats.disabledReason) return inProcess(work);
    // Every worker is busy: wait for one, unless the work is given up first.
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        const index = waiters.indexOf(waiter);
        if (index >= 0) waiters.splice(index, 1);
        reject(new RenderCanceledError());
      };
      const waiter: Waiter = {
        rank: jobRank(work.type === "comment" ? work.priority : undefined),
        start: () => {
          signal?.removeEventListener("abort", onAbort);
          submit(work, signal).then(resolve, reject);
        },
        cancel: () => {
          signal?.removeEventListener("abort", onAbort);
          reject(new RenderCanceledError());
        },
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      waiters.push(waiter);
    });
  };

  const render: SourceRenderer = (input, signal) => submit({ type: "render", input }, signal) as Promise<SourceRenderOutput>;
  const comments = ((job: CommentJob, priority, signal) => submit({ type: "comment", job, priority }, signal)) as CommentJobRunner;

  return {
    render,
    comments,
    warm: () => {
      if (disposed || stats.disabledReason || !workersEnabled || handles.size > 0) return;
      const handle = spawn();
      if (handle) release(handle);
    },
    // @implements_req SwRS-MDOKFSTUDIO-WORK-004
    setAnyPreviewVisible: (visible) => {
      if (visible === previewVisible) return;
      previewVisible = visible;
      for (const handle of handles) {
        if (!handle.job) startIdleTime(handle);
      }
    },
    stats: () => ({ ...stats }),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const waiter of waiters.splice(0)) waiter.cancel();
      for (const handle of [...handles]) {
        const job = handle.job;
        handle.job = undefined;
        stop(handle);
        if (job) {
          job.detach();
          job.reject(new RenderCanceledError());
        }
      }
    },
  };
}
