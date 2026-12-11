/**
 * The host side of a render worker, with a worker played by the test: what it is sent, and what a
 * failing worker, render or file query gives.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { SourceRenderInput, SourceRenderOutput } from "../../src/core/render/renderPipeline";
import type { FromRenderWorker, ToRenderWorker } from "../../src/core/render/renderWorkerProtocol";
import type { FileSystem } from "../../src/host-api/fileSystem";
import { createEndpointRenderer, type RenderWorker } from "../../src/host-memory/endpointRenderer";
import { createMemoryFileSystem } from "../../src/host-memory/memoryFileSystem";

interface PlayedWorker {
  readonly sent: ToRenderWorker[];
  terminated: boolean;
  say(message: FromRenderWorker): void;
  fail(reason: string): void;
}

/** The workers of one renderer, each ready as soon as the test says so. */
function playedWorkers(): { start: () => RenderWorker; all: PlayedWorker[] } {
  const all: PlayedWorker[] = [];
  const start = (): RenderWorker => {
    let toHost: (message: FromRenderWorker) => void = () => undefined;
    let failed: (reason: string) => void = () => undefined;
    const played: PlayedWorker = {
      sent: [],
      terminated: false,
      say: (message) => toHost(message),
      fail: (reason) => failed(reason),
    };
    all.push(played);
    return {
      postMessage: (message) => void played.sent.push(message),
      onMessage: (listener) => { toHost = listener; },
      onError: (listener) => { failed = listener; },
      terminate: () => { played.terminated = true; },
    };
  };
  return { start, all };
}

const input = { text: "# A\n", documentPath: "/ws/a.md", workspaceRoot: "/ws" } as SourceRenderInput;
const output = { html: "<h1>A</h1>" } as SourceRenderOutput;
const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** The id of the last render the worker was sent. */
function renderId(worker: PlayedWorker): number {
  const message = worker.sent.at(-1);
  assert.equal(message?.type, "render");
  return (message as Extract<ToRenderWorker, { type: "render" }>).id;
}

test("a render message carries the home folder and the case rule of the host's files", async () => {
  const pool = playedWorkers();
  const files: FileSystem = { ...createMemoryFileSystem(), homeFolder: "/home/reader", caseInsensitivePaths: true };
  const renderer = createEndpointRenderer(files, pool.start);
  const rendered = renderer.render(input);
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });

  assert.deepEqual(worker.sent, [{ type: "render", id: renderId(worker), input, homeFolder: "/home/reader", caseInsensitivePaths: true }]);

  worker.say({ type: "done", id: renderId(worker), output });
  assert.equal(await rendered, output);
  renderer.dispose();
});

test("a worker that stops fails its render, and the next one runs in a fresh worker", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const first = renderer.render(input);
  const second = renderer.render(input);
  pool.all[0]!.say({ type: "ready" });
  pool.all[0]!.fail("out of memory");

  await assert.rejects(first, /The render worker stopped: out of memory/u);
  assert.equal(pool.all[0]!.terminated, true);
  assert.equal(pool.all.length, 2);

  const fresh = pool.all[1]!;
  fresh.say({ type: "ready" });
  fresh.say({ type: "done", id: renderId(fresh), output });
  assert.equal(await second, output);
  renderer.dispose();
});

test("a failed render rejects with the worker's message and keeps the worker", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const first = renderer.render(input);
  const second = renderer.render(input);
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });
  worker.say({ type: "failed", id: renderId(worker), message: "the engine broke" });

  await assert.rejects(first, { message: "the engine broke" });
  worker.say({ type: "done", id: renderId(worker), output });
  assert.equal(await second, output);
  assert.equal(pool.all.length, 1);
  assert.equal(worker.terminated, false);
  renderer.dispose();
});

test("a file query that fails is answered with the error and its code", async () => {
  const pool = playedWorkers();
  const gone = Object.assign(new Error("no such file"), { name: "FileError", code: "ENOENT" });
  const files: FileSystem = { ...createMemoryFileSystem(), stat: () => Promise.reject(gone) };
  const renderer = createEndpointRenderer(files, pool.start);
  const rendered = renderer.render(input);
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });
  worker.say({ type: "file", request: 7, method: "stat", path: "/ws/part.md" });
  await tick();

  assert.deepEqual(worker.sent.at(-1), {
    type: "fileError",
    request: 7,
    error: { name: "FileError", message: "no such file", code: "ENOENT" },
  });
  renderer.dispose();
  await assert.rejects(rendered);
});
