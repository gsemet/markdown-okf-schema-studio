/**
 * The render worker of the web host: the text of the worker script (the `render-worker` asset of the
 * build) started from a `blob:` URL. One worker is shared by every Studio of the window's JavaScript
 * realm: the first instance starts it, each instance's renderer works through a lease on it, and it
 * stops when the last instance is disposed or when a render is aborted (the next render starts a
 * fresh one). The renders and comment jobs of several instances run one after the other, a person's
 * comment action first and a listing of the threads last, so a file query of the worker always
 * belongs to the one in flight; disposing one instance never stops what another uses.
 */

import { jobRank } from "../core/comments/commentJobs";
import type { RenderWorker } from "../host-memory/endpointRenderer";
import type { FromRenderWorker, ToRenderWorker } from "../core/render/renderWorkerProtocol";

/** Starts a worker from `text`; `terminate()` stops it and frees its URL. */
function startBlobWorker(text: string): RenderWorker {
  const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  const worker = new Worker(url);
  const failures: Array<(message: string) => void> = [];
  worker.addEventListener("error", (event) => {
    for (const listener of failures) listener(event.message || "The render worker stopped.");
  });
  return {
    postMessage: (message: ToRenderWorker) => worker.postMessage(message),
    onMessage: (listener: (message: FromRenderWorker) => void) => {
      worker.addEventListener("message", (event) => listener(event.data as FromRenderWorker));
    },
    onError: (listener) => { failures.push(listener); },
    terminate: () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    },
  };
}

/** What one instance holds on the shared worker. */
export interface SharedRenderWorker {
  /** A worker handle for the instance's renderer (its `startWorker`); stopping it stops the shared worker only for an abort of the render in flight. */
  start(): RenderWorker;
  /** The instance is disposed: the shared worker stops when no instance holds it any more. */
  release(): void;
}

/** The shared workers of a realm, one per script text. */
export interface SharedRenderWorkers {
  /** Counts one more instance on the worker of `text`, and starts it when none runs. */
  acquire(text: string): SharedRenderWorker;
  /** How many instances hold a worker of `text`, and whether its worker runs (for tests). */
  state(text: string): { instances: number; running: boolean };
}

type WorkMessage = Extract<ToRenderWorker, { type: "render" | "comment" }>;

const rankOf = (message: WorkMessage): number => jobRank(message.type === "comment" ? message.priority : undefined);

interface Lease {
  messages: Array<(message: FromRenderWorker) => void>;
  errors: Array<(message: string) => void>;
  dead: boolean;
}

interface Shared {
  instances: number;
  worker?: RenderWorker;
  ready: boolean;
  /** The lease whose render or comment job is in flight, and its id. */
  owner?: Lease;
  ownerId?: number;
  queue: Array<{ lease: Lease; message: WorkMessage }>;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-016
/** Shared workers started by `startActual`; the web Studio uses `sharedBlobWorkers`. */
export function createSharedRenderWorkers(startActual: (text: string) => RenderWorker): SharedRenderWorkers {
  const all = new Map<string, Shared>();

  const dropWorker = (shared: Shared): void => {
    const { worker } = shared;
    shared.worker = undefined;
    shared.ready = false;
    worker?.terminate();
  };

  const ensureWorker = (text: string, shared: Shared): void => {
    if (shared.worker) return;
    const worker = startActual(text);
    shared.worker = worker;
    shared.ready = false;
    worker.onMessage((message) => {
      if (shared.worker !== worker) return;
      if (message.type === "ready") {
        shared.ready = true;
        pump(text, shared);
      } else if (message.type === "file") {
        shared.owner?.messages.forEach((listener) => listener(message));
      } else if (shared.owner && shared.ownerId === message.id) {
        const lease = shared.owner;
        shared.owner = undefined;
        shared.ownerId = undefined;
        lease.messages.forEach((listener) => listener(message));
        pump(text, shared);
      }
    });
    worker.onError((reason) => {
      if (shared.worker !== worker) return;
      // The render in flight, or else the oldest one waiting for the worker, learns it stopped.
      const lease = shared.owner ?? shared.queue.shift()?.lease;
      shared.owner = undefined;
      shared.ownerId = undefined;
      dropWorker(shared);
      lease?.errors.forEach((listener) => listener(reason));
    });
  };

  /** Posts the waiting work whose turn it is when the worker is ready and runs none. */
  const pump = (text: string, shared: Shared): void => {
    if (shared.owner || shared.queue.length === 0 || shared.instances === 0) return;
    ensureWorker(text, shared);
    if (!shared.ready || !shared.worker) return;
    // The first of the lowest rank, whichever instance asked it.
    const turn = shared.queue.reduce((best, job, index) => (rankOf(job.message) < rankOf(shared.queue[best]!.message) ? index : best), 0);
    const [job] = shared.queue.splice(turn, 1) as [{ lease: Lease; message: WorkMessage }];
    shared.owner = job.lease;
    shared.ownerId = job.message.id;
    shared.worker.postMessage(job.message);
  };

  const lease = (text: string, shared: Shared): RenderWorker => {
    const mine: Lease = { messages: [], errors: [], dead: false };
    ensureWorker(text, shared);
    // The renderer waits for `ready` before it posts a render; the shared queue holds the render until the worker is.
    queueMicrotask(() => {
      if (!mine.dead) mine.messages.forEach((listener) => listener({ type: "ready" }));
    });
    return {
      postMessage(message) {
        if (mine.dead || shared.instances === 0) return;
        if (message.type === "render" || message.type === "comment") {
          shared.queue.push({ lease: mine, message });
          pump(text, shared);
        } else if (shared.owner === mine) {
          shared.worker?.postMessage(message);
        }
      },
      onMessage: (listener) => { mine.messages.push(listener); },
      onError: (listener) => { mine.errors.push(listener); },
      terminate() {
        if (mine.dead) return;
        mine.dead = true;
        shared.queue = shared.queue.filter((job) => job.lease !== mine);
        if (shared.owner !== mine) return;
        // An abort of the render in flight: the worker is stale; the next render starts a fresh one.
        shared.owner = undefined;
        shared.ownerId = undefined;
        dropWorker(shared);
        pump(text, shared);
      },
    };
  };

  return {
    acquire(text) {
      let shared = all.get(text);
      if (!shared) {
        shared = { instances: 0, ready: false, queue: [] };
        all.set(text, shared);
      }
      const held = shared;
      held.instances += 1;
      ensureWorker(text, held);
      let released = false;
      return {
        start: () => lease(text, held),
        release() {
          if (released) return;
          released = true;
          held.instances -= 1;
          if (held.instances > 0) return;
          held.queue = [];
          held.owner = undefined;
          held.ownerId = undefined;
          dropWorker(held);
          all.delete(text);
        },
      };
    },
    state(text) {
      const shared = all.get(text);
      return { instances: shared?.instances ?? 0, running: shared?.worker !== undefined };
    },
  };
}

/** The workers of this window's realm: blob workers. */
export const sharedBlobWorkers: SharedRenderWorkers = createSharedRenderWorkers(startBlobWorker);
