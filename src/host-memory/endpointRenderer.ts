/**
 * The `PreviewRenderer` port over a render worker the host starts: the source render and the comment
 * jobs run in the worker (`serveSourceRenders`), which asks this side for every file it reads. One at
 * a time: a person's comment action first, then a render, then a listing of the threads. An aborted
 * render stops its worker at once and the next gets a fresh one, as with the Node worker; an aborted
 * comment job never stops it.
 */

import { type CommentJobRunner, jobRank } from "../core/comments/commentJobs";
import type { FileSystem } from "../core/files/fileSystem";
import { RenderCanceledError, type SourceRenderOutput, type SourceRenderer } from "../core/render/renderPipeline";
import {
  errorFacts,
  errorOf,
  type FromRenderWorker,
  type RenderWorkerEndpoint,
  type ToRenderWorker,
  type WorkerWork,
} from "../core/render/renderWorkerProtocol";
import type { PreviewRenderer } from "../host-api/previewRenderer";

/** A started render worker, seen from the host. */
export interface RenderWorker extends RenderWorkerEndpoint<FromRenderWorker, ToRenderWorker> {
  /** Reports a worker that failed to start or stopped on its own. */
  onError(listener: (message: string) => void): void;
  terminate(): void;
}

interface Job {
  id: number;
  work: WorkerWork;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  detach: () => void;
  /** Sent to the worker: only a ready one gets a job, so an abort before that keeps it. */
  posted: boolean;
}

interface Slot {
  worker: RenderWorker;
  ready: boolean;
  job?: Job;
}

const rankOf = ({ work }: Job): number => jobRank(work.type === "comment" ? work.priority : undefined);

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** A renderer whose workers `startWorker` makes and whose work reads from `files`. */
export function createEndpointRenderer(files: FileSystem, startWorker: () => RenderWorker): PreviewRenderer {
  const queue: Job[] = [];
  let current: Slot | undefined;
  let nextId = 1;
  let disposed = false;

  const post = (slot: Slot, job: Job): void => {
    job.posted = true;
    slot.worker.postMessage({
      ...job.work,
      id: job.id,
      homeFolder: files.homeFolder,
      caseInsensitivePaths: files.caseInsensitivePaths,
    });
  };

  const answerQuery = async (slot: Slot, query: Extract<FromRenderWorker, { type: "file" }>): Promise<void> => {
    let answer: ToRenderWorker;
    try {
      answer = { type: "fileResult", request: query.request, value: await files[query.method](query.path) };
    } catch (error) {
      answer = { type: "fileError", request: query.request, error: errorFacts(error) };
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
      else if (message.type === "commentDone") job.resolve(message.result);
      else job.reject(job.work.type === "render" ? new Error(message.message) : errorOf({ name: "Error", ...message }));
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
    if (queue.length === 0) return;
    // The first of the lowest rank.
    const turn = queue.reduce((best, job, index) => (rankOf(job) < rankOf(queue[best]!) ? index : best), 0);
    const [job] = queue.splice(turn, 1) as [Job];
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
    } else if (!job.posted) {
      current.job = undefined;
    } else if (job.work.type === "render") {
      // The render is stale: stop its worker now, and start the one the newer render will use.
      stop();
      start();
    }
    // A comment job in the worker ends there: the worker is never stopped for it, and stays busy until it answers.
    job.reject(new RenderCanceledError());
    next();
  };

  const submit = (work: WorkerWork, signal: AbortSignal | undefined): Promise<unknown> => {
    if (disposed || signal?.aborted) return Promise.reject(new RenderCanceledError());
    return new Promise((resolve, reject) => {
      const onAbort = (): void => abort(job);
      const job: Job = {
        id: nextId++,
        work,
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

  const render: SourceRenderer = (input, signal) => submit({ type: "render", input }, signal) as Promise<SourceRenderOutput>;
  const comments = ((job, priority, signal) => submit({ type: "comment", job, priority }, signal)) as CommentJobRunner;

  return {
    render,
    comments,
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
