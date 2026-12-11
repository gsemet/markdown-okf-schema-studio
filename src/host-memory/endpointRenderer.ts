/**
 * The `PreviewRenderer` port over a render worker the host starts: the source render runs in the
 * worker (`serveSourceRenders`), which asks this side for every file it reads. One render at a time;
 * an aborted one stops its worker at once and the next gets a fresh one, as with the Node worker.
 */

import type { FileSystem } from "../core/files/fileSystem";
import { RenderCanceledError, type SourceRenderInput, type SourceRenderOutput, type SourceRenderer } from "../core/render/renderPipeline";
import type { FromRenderWorker, RenderWorkerEndpoint, ToRenderWorker } from "../core/render/renderWorkerProtocol";
import type { PreviewRenderer } from "../host-api/previewRenderer";

/** A started render worker, seen from the host. */
export interface RenderWorker extends RenderWorkerEndpoint<FromRenderWorker, ToRenderWorker> {
  /** Reports a worker that failed to start or stopped on its own. */
  onError(listener: (message: string) => void): void;
  terminate(): void;
}

interface Job {
  id: number;
  input: SourceRenderInput;
  resolve: (output: SourceRenderOutput) => void;
  reject: (error: unknown) => void;
  detach: () => void;
  /** Sent to the worker: only a ready one gets a render, so an abort before that keeps it. */
  posted: boolean;
}

interface Slot {
  worker: RenderWorker;
  ready: boolean;
  job?: Job;
}

/** A renderer whose workers `startWorker` makes and whose renders read from `files`. */
export function createEndpointRenderer(files: FileSystem, startWorker: () => RenderWorker): PreviewRenderer {
  const queue: Job[] = [];
  let current: Slot | undefined;
  let nextId = 1;
  let disposed = false;

  const post = (slot: Slot, job: Job): void => {
    job.posted = true;
    slot.worker.postMessage({
      type: "render",
      id: job.id,
      input: job.input,
      homeFolder: files.homeFolder,
      caseInsensitivePaths: files.caseInsensitivePaths,
    });
  };

  const answerQuery = async (slot: Slot, query: Extract<FromRenderWorker, { type: "file" }>): Promise<void> => {
    let answer: ToRenderWorker;
    try {
      answer = { type: "fileResult", request: query.request, value: await files[query.method](query.path) };
    } catch (error) {
      const { name, message, code } = error as { name?: string; message?: string; code?: string };
      answer = { type: "fileError", request: query.request, error: { name: name ?? "Error", message: message ?? String(error), code } };
    }
    // A worker stopped meanwhile gets nothing.
    if (slot === current) slot.worker.postMessage(answer);
  };

  const stop = (): void => {
    const slot = current;
    current = undefined;
    slot?.worker.terminate();
  };

  const start = (): Slot => {
    const slot: Slot = { worker: startWorker(), ready: false };
    current = slot;
    slot.worker.onMessage((message) => {
      if (slot !== current) return;
      if (message.type === "file") {
        void answerQuery(slot, message);
        return;
      }
      if (message.type === "ready") {
        slot.ready = true;
        if (slot.job) post(slot, slot.job);
        return;
      }
      const job = slot.job;
      if (!job || job.id !== message.id) return;
      slot.job = undefined;
      job.detach();
      if (message.type === "done") job.resolve(message.output);
      else job.reject(new Error(message.message));
      next();
    });
    slot.worker.onError((reason) => {
      if (slot !== current) return;
      const job = slot.job;
      stop();
      job?.detach();
      job?.reject(new Error(`The render worker stopped: ${reason}`));
      next();
    });
    return slot;
  };

  const next = (): void => {
    if (disposed || current?.job) return;
    const job = queue.shift();
    if (!job) return;
    const slot = current ?? start();
    slot.job = job;
    if (slot.ready) post(slot, job);
  };

  const abort = (job: Job): void => {
    const queued = queue.indexOf(job);
    if (queued >= 0) {
      queue.splice(queued, 1);
    } else if (current?.job !== job) {
      return;
    } else if (job.posted) {
      // The render is stale: stop its worker now, and start the one the newer render will use.
      stop();
      start();
    } else {
      current.job = undefined;
    }
    job.reject(new RenderCanceledError());
    next();
  };

  const render: SourceRenderer = (input, signal) => {
    if (disposed || signal?.aborted) return Promise.reject(new RenderCanceledError());
    return new Promise((resolve, reject) => {
      const onAbort = (): void => abort(job);
      const job: Job = {
        id: nextId++,
        input,
        resolve,
        reject,
        detach: () => signal?.removeEventListener("abort", onAbort),
        posted: false,
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      queue.push(job);
      next();
    });
  };

  return {
    render,
    warm: () => {
      if (!disposed && !current) start();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      const jobs = [...(current?.job ? [current.job] : []), ...queue.splice(0)];
      stop();
      for (const job of jobs) {
        job.detach();
        job.reject(new RenderCanceledError());
      }
    },
  };
}
