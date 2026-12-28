/**
 * The render worker of the web host (CR 596): one worker shared by every Studio of the realm,
 * started with the first instance, stopped when the last is disposed or when the render in flight
 * is aborted, and never stopped by the disposal of another instance.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { FromRenderWorker, ToRenderWorker } from "../../src/core/render/renderWorkerProtocol";
import { serveSourceRenders } from "../../src/core/render/renderWorkerProtocol";
import type { RenderWorker } from "../../src/host-memory/endpointRenderer";
import { createSharedRenderWorkers } from "../../src/host-web/webWorker";
import { settle, startStudio, until } from "./harness";

/** A worker the test drives by hand. */
class HandWorker implements RenderWorker {
  readonly posted: ToRenderWorker[] = [];
  terminated = false;
  private readonly messages: Array<(message: FromRenderWorker) => void> = [];
  private readonly errors: Array<(message: string) => void> = [];
  postMessage(message: ToRenderWorker): void {
    this.posted.push(message);
  }
  onMessage(listener: (message: FromRenderWorker) => void): void {
    this.messages.push(listener);
  }
  onError(listener: (message: string) => void): void {
    this.errors.push(listener);
  }
  terminate(): void {
    this.terminated = true;
  }
  emit(message: FromRenderWorker): void {
    this.messages.forEach((listener) => listener(message));
  }
  fail(reason: string): void {
    this.errors.forEach((listener) => listener(reason));
  }
}

/** The worker script's real side, served in this process: renders really run. */
class InProcessWorker implements RenderWorker {
  terminated = false;
  private readonly toWorker: Array<(message: ToRenderWorker) => void> = [];
  private readonly toHost: Array<(message: FromRenderWorker) => void> = [];
  constructor() {
    serveSourceRenders({
      postMessage: (message) => { setImmediate(() => { if (!this.terminated) this.toHost.forEach((listener) => listener(message)); }); },
      onMessage: (listener) => { this.toWorker.push(listener); },
    });
  }
  postMessage(message: ToRenderWorker): void {
    setImmediate(() => { if (!this.terminated) this.toWorker.forEach((listener) => listener(message)); });
  }
  onMessage(listener: (message: FromRenderWorker) => void): void {
    this.toHost.push(listener);
  }
  onError(): void {}
  terminate(): void {
    this.terminated = true;
  }
}

const render = (id: number): ToRenderWorker => ({ type: "render", id, input: {} as never });

function pool(): { workers: ReturnType<typeof createSharedRenderWorkers>; started: HandWorker[] } {
  const started: HandWorker[] = [];
  const workers = createSharedRenderWorkers(() => {
    const worker = new HandWorker();
    started.push(worker);
    return worker;
  });
  return { workers, started };
}

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S1
test("the first instance starts the one worker; the other instances share it", () => {
  const { workers, started } = pool();
  assert.deepEqual(workers.state("script"), { instances: 0, running: false });
  const first = workers.acquire("script");
  assert.equal(started.length, 1, "started at the first instance");
  const second = workers.acquire("script");
  assert.equal(started.length, 1, "the second instance starts none");
  assert.deepEqual(workers.state("script"), { instances: 2, running: true });
  first.release();
  second.release();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S3
test("disposing one instance never stops the worker another uses; the last one stops it", () => {
  const { workers, started } = pool();
  const first = workers.acquire("script");
  const second = workers.acquire("script");
  first.release();
  first.release();
  assert.equal(started[0]!.terminated, false, "the other instance still holds it");
  assert.deepEqual(workers.state("script"), { instances: 1, running: true });
  second.release();
  assert.equal(started[0]!.terminated, true, "the last release stops it");
  assert.deepEqual(workers.state("script"), { instances: 0, running: false });
  // A new instance after that starts a fresh worker.
  const third = workers.acquire("script");
  assert.equal(started.length, 2);
  third.release();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S2
test("renders of two instances run one after the other on the shared worker, each answered to its own instance", () => {
  const { workers, started } = pool();
  const first = workers.acquire("script");
  const second = workers.acquire("script");
  const worker = started[0]!;
  const one = first.start();
  const two = second.start();
  const heard: string[] = [];
  one.onMessage((message) => heard.push(`one:${message.type}`));
  two.onMessage((message) => heard.push(`two:${message.type}`));
  worker.emit({ type: "ready" });
  // Both instances number their renders from 1.
  one.postMessage(render(1));
  two.postMessage(render(1));
  assert.deepEqual(worker.posted.map((message) => message.type), ["render"], "only one render is in flight");
  worker.emit({ type: "file", request: 7, method: "readFile", path: "/project/a.md" });
  assert.ok(heard.includes("one:file") && !heard.includes("two:file"), "a file query belongs to the render in flight");
  one.postMessage({ type: "fileResult", request: 7, value: "text" });
  two.postMessage({ type: "fileResult", request: 7, value: "wrong" });
  assert.deepEqual(worker.posted.filter((message) => message.type === "fileResult").length, 1, "only the owner answers a query");
  worker.emit({ type: "failed", id: 9, message: "another id" });
  assert.ok(!heard.includes("one:failed"), "an answer of another render is dropped");
  worker.emit({ type: "failed", id: 1, message: "stop" });
  assert.ok(heard.includes("one:failed") && !heard.includes("two:failed"));
  assert.equal(worker.posted.filter((message) => message.type === "render").length, 2, "the second render follows");
  worker.emit({ type: "failed", id: 1, message: "stop" });
  assert.ok(heard.includes("two:failed"));
  assert.equal(worker.terminated, false);
  first.release();
  second.release();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S4
test("an abort of the render in flight stops the worker and the next render starts a fresh one; another instance keeps its place", () => {
  const { workers, started } = pool();
  const first = workers.acquire("script");
  const second = workers.acquire("script");
  const one = first.start();
  const two = second.start();
  started[0]!.emit({ type: "ready" });
  one.postMessage(render(1));
  two.postMessage(render(1));
  one.terminate();
  assert.equal(started[0]!.terminated, true, "the aborted render's worker is stale");
  assert.equal(started.length, 2, "the render waiting starts a fresh worker");
  started[1]!.emit({ type: "ready" });
  assert.deepEqual(started[1]!.posted.map((message) => message.type), ["render"], "the other instance's render ran on it");
  // Aborting a render that is only waiting stops nothing.
  const three = first.start();
  started[1]!.emit({ type: "ready" });
  three.postMessage(render(2));
  three.terminate();
  assert.equal(started[1]!.terminated, false);
  first.release();
  second.release();
  assert.equal(started[1]!.terminated, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S5
test("a worker that stops on its own fails the render in flight only", () => {
  const { workers, started } = pool();
  const first = workers.acquire("script");
  const second = workers.acquire("script");
  const one = first.start();
  const two = second.start();
  const failures: string[] = [];
  one.onError((reason) => failures.push(`one:${reason}`));
  two.onError((reason) => failures.push(`two:${reason}`));
  started[0]!.emit({ type: "ready" });
  one.postMessage(render(1));
  started[0]!.fail("boom");
  assert.deepEqual(failures, ["one:boom"]);
  assert.equal(started[0]!.terminated, true);
  first.release();
  second.release();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S3
test("two Studios share one worker: both render through it, disposing one leaves the other rendering, the last disposal stops it", async () => {
  const actual: InProcessWorker[] = [];
  const workers = createSharedRenderWorkers(() => {
    const worker = new InProcessWorker();
    actual.push(worker);
    return worker;
  });
  const assets = (name: string): Promise<string | undefined> => Promise.resolve(name === "render-worker" ? "worker script" : `/* ${name} */`);
  const first = await startStudio({ text: "# First\n\nOne.\n", path: "one.md", workers, assets });
  const second = await startStudio({ text: "# Second\n\nTwo.\n", path: "two.md", workers, assets });
  assert.equal(actual.length, 1, "one worker for both instances");
  assert.deepEqual(workers.state("worker script"), { instances: 2, running: true });
  await until(first.frame, () => first.frame.html.includes("First"), "the render of the first document");
  await until(second.frame, () => second.frame.html.includes("Second"), "the render of the second document");
  assert.match(first.frame.html, /First/u);
  assert.match(second.frame.html, /Second/u);

  await first.studio.dispose();
  assert.equal(actual[0]!.terminated, false, "disposing one instance leaves the worker to the other");
  second.frame.posted.length = 0;
  second.studio.setText("# Second\n\nChanged words.\n");
  await until(second.frame, () => second.frame.posted.some((message) => JSON.stringify(message).includes("Changed words")), "the render of the new text");
  assert.ok(second.frame.posted.some((message) => JSON.stringify(message).includes("Changed words")), "the other instance still renders");
  assert.equal(actual.length, 1, "no worker was started again");

  await second.studio.dispose();
  assert.equal(actual[0]!.terminated, true, "the last disposal stops the worker");
  assert.deepEqual(workers.state("worker script"), { instances: 0, running: false });
  await settle();
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("comment jobs of two instances share the worker: each answered to its own, a comment action before a listing", () => {
  const { workers, started } = pool();
  const first = workers.acquire("script");
  const second = workers.acquire("script");
  const worker = started[0]!;
  const one = first.start();
  const two = second.start();
  const heard: string[] = [];
  one.onMessage((message) => heard.push(`one:${message.type}`));
  two.onMessage((message) => heard.push(`two:${message.type}`));
  worker.emit({ type: "ready" });
  const comment = (id: number, priority: "action" | "listing"): ToRenderWorker => ({ type: "comment", id, job: { kind: "read", source: priority }, priority });
  one.postMessage(render(1));
  two.postMessage(comment(1, "listing"));
  one.postMessage(comment(2, "action"));
  worker.emit({ type: "failed", id: 1, message: "stop" });
  assert.deepEqual(worker.posted.map((message) => message.type === "comment" ? message.id : message.type), ["render", 2], "the action goes first");
  worker.emit({ type: "commentDone", id: 2, result: { seen: [], threads: [] } });
  assert.ok(heard.includes("one:commentDone") && !heard.includes("two:commentDone"));
  worker.emit({ type: "commentDone", id: 1, result: { seen: [], threads: [] } });
  assert.ok(heard.includes("two:commentDone"));
  first.release();
  second.release();
});
