/**
 * Records the connections of the extension host and of the worker threads it starts, and tells by
 * its origin whether a connection is one of an extension folder: the walk of "no data leaves the
 * machine" in VS Code, where VS Code and other extensions share the process.
 *
 * In the main thread a connection is the folder's when the stack that opens it holds a file of the
 * folder, or runs in an asynchronous context such a file started (`fetch` connects later, from a
 * stack of Node only). A worker thread is the folder's when its script is in the folder.
 *
 * The same file is preloaded (`--require`) in every worker thread started while recording: there it
 * records the thread's connections and reports them on a broadcast channel.
 */
import * as asyncHooks from "node:async_hooks";
import * as path from "node:path";
import threads = require("node:worker_threads");

import { deepStack, recordConnections, type Connection } from "./connectionRecorder";

const CHANNEL = "studio-test-connections";

type Report = { readonly thread: number } & Partial<Connection>;

export interface HostConnection extends Connection {
  /** 0 for the main thread. */
  readonly thread: number;
  /** Whether the connection is one of the folder's code. */
  readonly ofFolder: boolean;
}

export interface HostWorker {
  readonly thread: number;
  readonly script: string;
  readonly ofFolder: boolean;
  /** Whether the thread has said it records its connections. */
  recording: boolean;
}

export interface HostConnectionRecorder {
  readonly connections: HostConnection[];
  readonly workers: HostWorker[];
  stop(): void;
}

if (!threads.isMainThread) {
  const channel = new threads.BroadcastChannel(CHANNEL);
  channel.unref();
  recordConnections(({ target, stack }) => {
    channel.postMessage({ thread: threads.threadId, target, stack } satisfies Report);
  });
  channel.postMessage({ thread: threads.threadId } satisfies Report);
}

/** Starts recording in this thread and in the worker threads it starts; `stop` puts all back. */
export function recordHostConnections(folder: string): HostConnectionRecorder {
  // The folder's own name, which a stack holds whatever the form of its paths.
  const name = path.basename(folder).toLowerCase();
  const names = (text: string): boolean => text.toLowerCase().includes(name);
  const connections: HostConnection[] = [];
  const workers: HostWorker[] = [];

  const contexts = new Set<number>();
  const inFolderContext = (stack: () => string): boolean =>
    contexts.has(asyncHooks.executionAsyncId()) || names(stack());
  const hook = asyncHooks.createHook({
    init(asyncId) {
      if (inFolderContext(deepStack)) contexts.add(asyncId);
    },
  }).enable();

  const main = recordConnections(({ target, stack }) => {
    connections.push({ target, stack, thread: 0, ofFolder: inFolderContext(() => stack) });
  });

  const channel = new threads.BroadcastChannel(CHANNEL);
  channel.unref();
  channel.onmessage = (event: unknown) => {
    const { thread, target, stack } = (event as { data: Report }).data;
    const worker = workers.find((candidate) => candidate.thread === thread);
    if (target === undefined) {
      if (worker) worker.recording = true;
      return;
    }
    connections.push({ target, stack: stack ?? "", thread, ofFolder: worker?.ofFolder ?? false });
  };

  const exports = require("node:worker_threads") as { Worker: typeof threads.Worker };
  const Original = exports.Worker;
  exports.Worker = class extends Original {
    constructor(script: string | URL, options: threads.WorkerOptions = {}) {
      super(script, { ...options, execArgv: [...options.execArgv ?? [], "--require", __filename] });
      const file = options.eval ? "(evaluated code)" : String(script);
      workers.push({ thread: this.threadId, script: file, ofFolder: !options.eval && names(file), recording: false });
    }
  };

  return {
    connections,
    workers,
    stop: () => {
      exports.Worker = Original;
      channel.close();
      main.stop();
      hook.disable();
      contexts.clear();
    },
  };
}
