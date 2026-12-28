/**
 * The host side of a render worker, with a worker played by the test: what it is sent, and what a
 * failing worker, render or file query gives.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { type CommentJob, runCommentJob } from "../../src/core/comments/commentJobs";
import { serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { RenderCanceledError, type SourceRenderInput, type SourceRenderOutput } from "../../src/core/render/renderPipeline";
import { type FromRenderWorker, serveSourceRenders, type ToRenderWorker } from "../../src/core/render/renderWorkerProtocol";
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

const read = (source: string): CommentJob & { kind: "read" } => ({ kind: "read", source });
const answer = { seen: [], threads: [] };

/** The work of the last message the worker was sent: the text of a render or of a comment job. */
function sentText(worker: PlayedWorker): string {
  const message = worker.sent.at(-1) as Extract<ToRenderWorker, { id: number }>;
  return message.type === "render" ? message.input.text : (message.job as { source: string }).source;
}

/** Answers the work the worker runs. */
function finish(worker: PlayedWorker): void {
  const message = worker.sent.at(-1) as Extract<ToRenderWorker, { id: number }>;
  if (message.type === "render") worker.say({ type: "done", id: message.id, output });
  else worker.say({ type: "commentDone", id: message.id, result: answer });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("waiting work takes its turn: a comment action, then a render, then a listing of the threads", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const jobs: Promise<unknown>[] = [renderer.render(input)];
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });
  jobs.push(renderer.comments!(read("listing"), "listing"));
  jobs.push(renderer.render({ ...input, text: "render" }));
  jobs.push(renderer.comments!(read("action"), "action"));
  const order: string[] = [];
  for (let index = 0; index < jobs.length; index += 1) {
    order.push(sentText(worker));
    finish(worker);
  }
  await Promise.all(jobs);
  assert.deepEqual(order, ["# A\n", "action", "render", "listing"]);
  renderer.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("an aborted render stops the worker and the comment job that waits runs on a new one; an aborted comment job stops none", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const stale = new AbortController();
  const render = renderer.render(input, stale.signal);
  pool.all[0]!.say({ type: "ready" });
  const controller = new AbortController();
  const comment = renderer.comments!(read("comment"), "action", controller.signal);
  stale.abort();
  await assert.rejects(render, RenderCanceledError);
  assert.equal(pool.all[0]!.terminated, true);
  const fresh = pool.all[1]!;
  fresh.say({ type: "ready" });
  assert.equal(sentText(fresh), "comment");
  const next = renderer.render({ ...input, text: "next" });
  controller.abort();
  await assert.rejects(comment, RenderCanceledError);
  assert.equal(fresh.terminated, false);
  assert.equal(sentText(fresh), "comment", "the worker is busy until it answers");
  finish(fresh);
  assert.equal(sentText(fresh), "next");
  finish(fresh);
  assert.equal(await next, output);
  assert.equal(pool.all.length, 2);
  renderer.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("a comment job given up while it waits is never posted to the worker, and the work after it runs", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const rendered = renderer.render(input);
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });
  const controller = new AbortController();
  const dropped = renderer.comments!(read("dropped"), "listing", controller.signal);
  const later = renderer.comments!(read("later"), "listing");
  controller.abort();
  await assert.rejects(dropped, RenderCanceledError);
  const posted = [sentText(worker)];
  finish(worker);
  posted.push(sentText(worker));
  finish(worker);
  // Checked before the answers are awaited: a job left in the queue would take the turn of the later one.
  assert.deepEqual(posted, ["# A\n", "later"]);
  assert.equal(await rendered, output);
  assert.equal(await later, answer);
  assert.equal(worker.sent.length, 2);
  assert.equal(worker.terminated, false);
  renderer.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("a comment job fails with the worker's error, or with a worker that stops, and ends with the renderer", async () => {
  const pool = playedWorkers();
  const renderer = createEndpointRenderer(createMemoryFileSystem(), pool.start);
  const failed = renderer.comments!(read("a"), "action");
  const dead = renderer.comments!(read("b"), "action");
  const worker = pool.all[0]!;
  worker.say({ type: "ready" });
  const { id } = worker.sent.at(-1) as Extract<ToRenderWorker, { id: number }>;
  worker.say({ type: "failed", id, name: "FileError", message: "no such file", code: "ENOENT" });
  await assert.rejects(failed, { name: "FileError", message: "no such file", code: "ENOENT" });
  worker.fail("out of memory");
  await assert.rejects(dead, /The render worker stopped: out of memory/u);
  const waiting = renderer.comments!(read("c"), "listing");
  renderer.dispose();
  await assert.rejects(waiting, RenderCanceledError);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("a comment job runs in the worker with the files of the host, and answers as the host does", async () => {
  const files = createMemoryFileSystem();
  files.addDirectory("/ws");
  const asked: string[] = [];
  const counted: FileSystem = { ...files, realpath: (path) => { asked.push(path); return files.realpath(path); } };
  let jobs = 0;
  const renderer = createEndpointRenderer(counted, () => {
    let toWorker: (message: ToRenderWorker) => void = () => undefined;
    let toHost: (message: FromRenderWorker) => void = () => undefined;
    serveSourceRenders({
      postMessage: (message) => {
        if (message.type === "commentDone") jobs += 1;
        setImmediate(() => toHost(structuredClone(message)));
      },
      onMessage: (listener) => { toWorker = listener; },
    });
    return {
      postMessage: (message) => { setImmediate(() => toWorker(structuredClone(message))); },
      onMessage: (listener) => { toHost = listener; },
      onError: () => undefined,
      terminate: () => undefined,
    };
  });
  const source = `\`\`\`{include} part.md\n\`\`\`\n\nAlpha beta gamma.\n\n${serializeThreadBlock(
    "t_1", false, [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "first" }], "\n")}\n`;
  const create: CommentJob & { kind: "create" } = {
    kind: "create",
    source,
    passage: { selection: { kind: "block", line: 4, endLine: 4 } },
    thread: { id: "t_0000000a", resolved: false, comments: [{ id: "c_0000000a", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }] },
    held: { stale: false },
    view: { render: { documentPath: "/ws/a.md", workspaceRoot: "/ws", restrictedReads: false }, documentPath: "/ws/a.md", resources: new Map() },
  };
  const fromWorker = await renderer.comments!(create, "action");
  assert.equal(jobs, 1);
  assert.ok(asked.length > 0, "the host answered the worker's questions about its files");
  assert.ok("edits" in fromWorker, JSON.stringify(fromWorker));
  assert.deepEqual(fromWorker, await runCommentJob(create, files));
  renderer.dispose();
});
