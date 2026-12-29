import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { threadId } from "node:worker_threads";

import { type CommentJob, runCommentJob } from "../../src/core/comments/commentJobs";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { wholeRenderedHtml } from "../../src/core/render/chunkedContent";
import { loadEngine } from "../../src/core/render/mystEngine";
import { renderSinglePass } from "../../src/core/render/mystRenderer";
import {
  blankRunsMarker,
  RenderCanceledError,
  renderPreviewSource,
  type SourceRenderInput,
} from "../../src/core/render/renderPipeline";
import { createWorkerRenderer } from "../../src/node-services/renderWorker";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { createFakeVscode } from "../host/fakeVscode";
import { documentOf, sections } from "../core/render/incrementalCorpus";

type RendererOptions = NonNullable<Parameters<typeof createWorkerRenderer>[0]>;

function workspace(context: { after: (fn: () => void) => void }): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "render-worker-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function input(root: string, text: string): SourceRenderInput {
  return { text, documentPath: path.join(root, "doc.md"), workspaceRoot: root, restrictedReads: false };
}

/** A MyST document that takes a few hundred milliseconds to render. */
function largeDocument(sections: number): string {
  const out: string[] = ["# Large document", ""];
  for (let index = 0; index < sections; index += 1) {
    out.push(`## Section ${index}`, "", `Paragraph ${index} with *emphasis*, **strong** and \`code\`.`, "");
    out.push(":::{note}", `Note ${index} with a [link](https://example.com/${index}).`, ":::", "");
    out.push("```python", `print(${index})`, "```", "");
  }
  return out.join("\n");
}

/** Records the longest gap between ticks of a 5 ms interval: how long the thread was blocked. */
function watchEventLoop(): () => number {
  let last = performance.now();
  let longest = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
  }, 5);
  return () => {
    clearInterval(timer);
    return Math.max(longest, performance.now() - last);
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
test("renders in a worker thread, with the output of the in-process render", async (context) => {
  const root = workspace(context);
  fs.writeFileSync(path.join(root, "part.md"), "Included *text*.\n\n```plantuml\nA -> B\n```\n");
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  const source = input(root, "# Title\n\n```{include} part.md\n```\n\n:::{note}\nBody\n:::\n");
  const { renderMs: workerMs, ...fromWorker } = await renderer.render(source);
  const { renderMs: inProcessMs, ...inProcess } = await renderPreviewSource(source, createNodeFileSystem());
  assert.deepEqual(fromWorker, inProcess);
  assert.equal(typeof workerMs, "number");
  assert.equal(typeof inProcessMs, "number");
  assert.match(fromWorker.html!, /Included/u);
  assert.deepEqual(fromWorker.plantUmlBases, [path.join(fs.realpathSync(root), "part.md")],
    "the include bases cross the worker");
  const stats = renderer.stats();
  assert.equal(stats.workerRenders, 1);
  assert.equal(stats.fallbackRenders, 0);
  assert.notEqual(stats.lastThreadId, threadId);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
test("the host thread stays free while a worker renders", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  const text = largeDocument(1500);
  // Warm the worker (thread start and engine load) so the measure covers the render alone.
  await renderer.render(input(root, "# Warm\n"));
  const stopWorker = watchEventLoop();
  const workerStart = performance.now();
  await renderer.render(input(root, text));
  const workerMs = performance.now() - workerStart;
  const workerBlocked = stopWorker();
  const stopInProcess = watchEventLoop();
  const inProcessStart = performance.now();
  await renderPreviewSource(input(root, text), createNodeFileSystem());
  const inProcessMs = performance.now() - inProcessStart;
  const inProcessBlocked = stopInProcess();
  // In-process, the thread is blocked for most of the render; with the worker, only briefly.
  assert.ok(inProcessBlocked > inProcessMs / 2, `in-process blocked ${inProcessBlocked} ms of ${inProcessMs} ms`);
  assert.ok(workerBlocked < workerMs / 2, `worker render blocked the host ${workerBlocked} ms of ${workerMs} ms`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("an abort stops the render at once, and the next render gets a fresh worker", async (context) => {
  const root = workspace(context);
  // A worker that got the render and never answers it: an abort that rejects did not wait for it.
  const silent = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => silent.dispose());
  await silent.render(input(root, "warm"));
  const received = path.join(root, "received");
  const held = new AbortController();
  const unanswered = silent.render(input(root, `never:${received}`), held.signal);
  while (!fs.existsSync(received)) await new Promise((resolve) => setTimeout(resolve, 5));
  let outcome: unknown = "still waiting";
  unanswered.then(() => { outcome = "answered"; }, (error: unknown) => { outcome = error; });
  held.abort();
  // One turn of the event loop, however long the machine takes over it: nothing from the thread is awaited.
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(outcome instanceof RenderCanceledError, `the abort waits for the render: ${String(outcome)}`);
  assert.equal(silent.stats().aborted, 1);
  // The fresh thread never saw the earlier texts.
  assert.equal((await silent.render(input(root, "after"))).html, "after");
  assert.equal(silent.stats().started, 2);

  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  await renderer.render(input(root, "# Warm\n"));
  const text = largeDocument(3000);
  const controller = new AbortController();
  const render = renderer.render(input(root, text), controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 30));
  controller.abort();
  await assert.rejects(render, RenderCanceledError);
  assert.equal(renderer.stats().aborted, 1);
  assert.equal(renderer.stats().workerRenders, 1);
  const next = await renderer.render(input(root, "# After\n"));
  assert.match(next.html!, /After/u);
  assert.equal(renderer.stats().started, 2);
  assert.equal(renderer.stats().workerRenders, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a render given up before it starts never reaches a worker", async (context) => {
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(renderer.render(input(os.tmpdir(), "# T\n"), controller.signal), RenderCanceledError);
  assert.equal(renderer.stats().started, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a worker that cannot start falls back to the in-process render", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: path.join(root, "missing-worker.js") });
  context.after(() => renderer.dispose());
  const result = await renderer.render(input(root, "# Fallback\n"));
  assert.match(result.html!, /Fallback/u);
  const second = await renderer.render(input(root, "# Again\n"));
  assert.match(second.html!, /Again/u);
  const stats = renderer.stats();
  assert.equal(stats.workerRenders, 0);
  assert.equal(stats.fallbackRenders, 2);
  assert.match(stats.disabledReason ?? "", /could not start/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("disposing the renderer cancels the render in flight", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer();
  const render = renderer.render(input(root, largeDocument(500)));
  renderer.dispose();
  await assert.rejects(render, RenderCanceledError);
  // After disposal, renders run in-process.
  const result = await renderer.render(input(root, "# Late\n"));
  assert.match(result.html!, /Late/u);
  void context;
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("the extension bundle ships the worker next to extension.js, where the renderer looks for it", () => {
  const repositoryRoot = path.resolve(__dirname, "../../..");
  const esbuild = fs.readFileSync(path.join(repositoryRoot, "esbuild.mjs"), "utf8");
  assert.match(esbuild, /entryPoints: \["src\/node-services\/renderWorker\.ts"\],\s*outfile: "out\/bundle\/renderWorker\.js"/u);
  const pageBundle = fs.readFileSync(path.join(repositoryRoot, "scripts/page-bundle.mjs"), "utf8");
  assert.match(pageBundle, /outfile: "out\/bundle\/extension\.js"/u);
  // The renderer resolves `renderWorker.js` beside its own module: out/bundle/ in the VSIX.
  const source = fs.readFileSync(path.join(repositoryRoot, "src/node-services/renderWorker.ts"), "utf8");
  assert.match(source, /path\.join\(__dirname, "renderWorker\.js"\)/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S3
test("warming starts one thread that the first render then uses", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  renderer.warm();
  renderer.warm();
  assert.equal(renderer.stats().started, 1);
  const first = await renderer.render(input(root, "# One\n"));
  const second = await renderer.render(input(root, "# Two\n"));
  assert.match(first.html! + second.html!, /One[\s\S]*Two/u);
  assert.equal(renderer.stats().started, 1);
  assert.equal(renderer.stats().workerRenders, 2);
});

/**
 * Writes a stub worker script: it posts `ready` after `readyMs`, then answers each render with the
 * texts it received so far. A text `die` ends the thread; `slow:<ms>` answers after that delay;
 * `never:<file>` writes that file, to say the render arrived, and is never answered.
 */
function stubWorker(root: string, readyMs = 0): string {
  const scriptPath = path.join(root, `stub-worker-${readyMs}.js`);
  fs.writeFileSync(scriptPath, `
const { parentPort } = require("node:worker_threads");
const received = [];
parentPort.on("message", (message) => {
  if (message.type !== "render" && message.type !== "comment") return;
  const text = message.type === "render" ? message.input.text : message.job.source;
  received.push(text);
  if (text === "die") process.exit(1);
  if (text.startsWith("never:")) return require("node:fs").writeFileSync(text.slice(6), "");
  const delay = text.startsWith("slow:") ? Number(text.slice(5)) : 0;
  setTimeout(() => parentPort.postMessage({
    type: "done",
    id: message.id,
    // A comment job answers with what the thread was asked, as a render does.
    output: { html: received.join(","), diagnostics: [], dependencies: [], plantUmlBases: [], seen: [], threads: [] },
    threadId: 1,
  }), delay);
});
setTimeout(() => parentPort.postMessage({ type: "ready" }), ${readyMs});
`);
  return scriptPath;
}

const inProcessStub = async (source: SourceRenderInput) => ({ html: `in-process:${source.text}`, diagnostics: [], dependencies: [], plantUmlBases: [] });

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a ready worker that dies during a render fails that render; three deaths in a row fall back", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  for (let death = 1; death <= 3; death += 1) {
    await assert.rejects(renderer.render(input(root, "die")), /stopped during the render/u);
    assert.equal(renderer.stats().started, death);
  }
  assert.match(renderer.stats().disabledReason ?? "", /stopped 3 times in a row/u);
  const after = await renderer.render(input(root, "next"));
  assert.equal(after.html, "in-process:next");
  assert.equal(renderer.stats().started, 3);
  assert.equal(renderer.stats().fallbackRenders, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S3
test("a render waits for the busy worker instead of starting a second thread", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  const first = renderer.render(input(root, "slow:150"));
  const second = renderer.render(input(root, "fast"));
  assert.equal(renderer.stats().started, 1);
  assert.equal((await first).html, "slow:150");
  // The same thread rendered both, the second after the first.
  assert.equal((await second).html, "slow:150,fast");
  assert.equal(renderer.stats().started, 1);
  assert.equal(renderer.stats().workerRenders, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a waiting render that is given up never reaches the worker", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  const first = renderer.render(input(root, "slow:150"));
  const controller = new AbortController();
  const waiting = renderer.render(input(root, "stale"), controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 10));
  controller.abort();
  await assert.rejects(waiting, RenderCanceledError);
  assert.equal((await first).html, "slow:150");
  assert.equal((await renderer.render(input(root, "next"))).html, "slow:150,next");
  const stats = renderer.stats();
  assert.equal(stats.started, 1);
  assert.equal(stats.aborted, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S3
test("a render aborted while its thread still starts keeps that thread for the next render", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root, 200), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  const controller = new AbortController();
  const cold = renderer.render(input(root, "cold"), controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 20));
  controller.abort();
  await assert.rejects(cold, RenderCanceledError);
  // The thread was neither stopped nor sent the aborted render.
  assert.equal((await renderer.render(input(root, "next"))).html, "next");
  const stats = renderer.stats();
  assert.equal(stats.started, 1);
  assert.equal(stats.aborted, 0);
  assert.equal(stats.workerRenders, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("an idle worker stops after the idle time, so the next render starts a new thread; within it the thread is reused", async (context) => {
  const root = workspace(context);
  const kept = createWorkerRenderer({ idleMs: 60_000 });
  context.after(() => kept.dispose());
  await kept.render(input(root, "# One\n"));
  await kept.render(input(root, "# Two\n"));
  assert.equal(kept.stats().started, 1, "within the idle time the warm thread serves the next render");

  const renderer = createWorkerRenderer({ idleMs: 40 });
  context.after(() => renderer.dispose());
  await renderer.render(input(root, "# One\n"));
  assert.equal(renderer.stats().started, 1);
  await new Promise<void>((resolve) => setTimeout(resolve, 500));
  await renderer.render(input(root, "# Two\n"));
  assert.equal(renderer.stats().started, 2, "the idle thread was stopped, a new one serves the render");
  assert.equal(renderer.stats().workerRenders, 2);
  assert.equal(renderer.stats().fallbackRenders, 0);
});

/** A job that reads the threads of `source`. */
const read = (source: string): CommentJob & { kind: "read" } => ({ kind: "read", source });
const THREADED = [
  `A ${markerText("t_1", "start")}passage${markerText("t_1", "end")} here.`, "",
  serializeThreadBlock("t_1", false, [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "first" }], "\n"), "",
].join("\n");
/** What the stub thread was asked so far, as a comment job tells it. */
const asked = (result: unknown): string => (result as { html: string }).html;

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("a comment job runs in the worker thread, with the answer of the host", async (context) => {
  const renderer = createWorkerRenderer();
  context.after(() => renderer.dispose());
  const fromWorker = await renderer.comments!(read(THREADED), "action");
  assert.deepEqual(fromWorker, await runCommentJob(read(THREADED), createNodeFileSystem()));
  assert.equal(fromWorker.threads.length, 1);
  const stats = renderer.stats();
  assert.deepEqual([stats.workerComments, stats.fallbackComments, stats.workerRenders], [1, 0, 0]);
  assert.notEqual(stats.lastThreadId, threadId);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("waiting work takes its turn: a comment action, then a render, then a listing of the threads", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  const first = renderer.render(input(root, "slow:150"));
  const listing = renderer.comments!(read("listing"), "listing");
  const second = renderer.render(input(root, "render"));
  const action = renderer.comments!(read("action"), "action");
  await Promise.all([first, second, action]);
  assert.equal(asked(await listing), "slow:150,action,render,listing");
  assert.equal(renderer.stats().started, 1, "one thread does them all");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("an aborted render stops the thread, and the comment job that waits runs on a new one", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  const received = path.join(root, "received");
  const controller = new AbortController();
  const render = renderer.render(input(root, `never:${received}`), controller.signal);
  const waiting = renderer.comments!(read("comment"), "action");
  while (!fs.existsSync(received)) await new Promise((resolve) => setTimeout(resolve, 5));
  controller.abort();
  await assert.rejects(render, RenderCanceledError);
  assert.equal(asked(await waiting), "comment");
  const stats = renderer.stats();
  assert.deepEqual([stats.started, stats.aborted, stats.workerComments], [2, 1, 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("an aborted comment job ends at once and never stops the thread; what waits follows it", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  await renderer.render(input(root, "warm"));
  const controller = new AbortController();
  const running = renderer.comments!(read("slow:200"), "listing", controller.signal);
  const next = renderer.render(input(root, "next"));
  await new Promise((resolve) => setTimeout(resolve, 20));
  controller.abort();
  await assert.rejects(running, RenderCanceledError);
  assert.equal((await next).html, "warm,slow:200,next");
  const stats = renderer.stats();
  assert.deepEqual([stats.started, stats.aborted], [1, 0]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("a thread that dies during a comment job fails it; after three such deaths the host does the work", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  context.after(() => renderer.dispose());
  for (let death = 1; death <= 3; death += 1) {
    await assert.rejects(renderer.comments!(read("die"), "action"), /stopped during the render/u);
    assert.equal(renderer.stats().started, death);
  }
  assert.match(renderer.stats().disabledReason ?? "", /stopped 3 times in a row/u);
  assert.deepEqual(await renderer.comments!(read(THREADED), "action"), await runCommentJob(read(THREADED), createNodeFileSystem()));
  assert.deepEqual([renderer.stats().started, renderer.stats().fallbackComments], [3, 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("with a thread that cannot start, the comment job runs in the host with the same answer", async (context) => {
  const root = workspace(context);
  const failing = path.join(root, "failing-worker.js");
  fs.writeFileSync(failing, "process.exit(1);\n");
  const expected = await runCommentJob(read(THREADED), createNodeFileSystem());
  for (const scriptPath of [path.join(root, "missing-worker.js"), failing]) {
    const renderer = createWorkerRenderer({ scriptPath });
    context.after(() => renderer.dispose());
    assert.deepEqual(await renderer.comments!(read(THREADED), "action"), expected);
    assert.deepEqual([renderer.stats().workerComments, renderer.stats().fallbackComments], [0, 1]);
    assert.match(renderer.stats().disabledReason ?? "", /could not start/u);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("disposing the renderer cancels the comment jobs, the running one and the waiting one", async (context) => {
  const root = workspace(context);
  const renderer = createWorkerRenderer({ scriptPath: stubWorker(root), fallback: inProcessStub });
  const running = renderer.comments!(read("slow:500"), "action");
  const waiting = renderer.comments!(read("waiting"), "listing");
  renderer.dispose();
  await assert.rejects(running, RenderCanceledError);
  await assert.rejects(waiting, RenderCanceledError);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S5
test("the idle thread stays while a preview is visible; its idle time starts when none is", async (context) => {
  const root = workspace(context);
  const pastIdleTime = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 500));
  const renderer = createWorkerRenderer({ idleMs: 40 });
  context.after(() => renderer.dispose());
  renderer.setAnyPreviewVisible?.(true);
  await renderer.render(input(root, "# One\n"));
  await pastIdleTime();
  await renderer.render(input(root, "# Two\n"));
  assert.equal(renderer.stats().started, 1, "a visible preview keeps the thread past the idle time");

  await pastIdleTime();
  renderer.setAnyPreviewVisible?.(false);
  await renderer.render(input(root, "# Three\n"));
  assert.equal(renderer.stats().started, 1, "the idle time starts when the last preview is hidden, not at the last render");

  renderer.setAnyPreviewVisible?.(true);
  await pastIdleTime();
  renderer.setAnyPreviewVisible?.(false);
  await pastIdleTime();
  await renderer.render(input(root, "# Four\n"));
  assert.equal(renderer.stats().started, 2, "with no visible preview the thread stops after the idle time");
  assert.equal(renderer.stats().workerRenders, 4);
  assert.equal(renderer.stats().fallbackRenders, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C5: a chunked output of the worker, and of the in-process fallback, carries the HTML once", async (context) => {
  const root = workspace(context);
  const text = documentOf(sections(120));
  const whole = (await renderSinglePass(text, undefined, await loadEngine())).html + blankRunsMarker(text);
  const worker = createWorkerRenderer();
  context.after(() => worker.dispose());
  const fallback = createWorkerRenderer({ scriptPath: path.join(root, "missing-worker.js") });
  context.after(() => fallback.dispose());
  const outputs = [
    ["worker", await worker.render(input(root, text))],
    ["fallback", await fallback.render(input(root, text))],
    ["in-process", await renderPreviewSource(input(root, text), createNodeFileSystem())],
  ] as const;
  assert.equal(worker.stats().workerRenders, 1);
  assert.equal(fallback.stats().fallbackRenders, 1);
  for (const [name, output] of outputs) {
    assert.ok(output.htmlChunks && output.htmlChunks.length >= 2, `${name}: rendered in chunks`);
    assert.equal(output.html, undefined, `${name}: no second copy of the HTML`);
    assert.equal(wholeRenderedHtml(output), whole, `${name}: the joined chunks are the whole render`);
  }
});

/** The options `vscodeHost.ts` creates the renderer of the extension with, read over a fake `vscode`. */
function optionsOfTheVsCodeHost(context: TestContext): RendererOptions {
  const fake = createFakeVscode({ workspaceRoot: os.tmpdir() });
  const nodeModule = require("node:module") as { _load: (request: string, ...rest: unknown[]) => unknown };
  const originalLoad = nodeModule._load;
  nodeModule._load = function load(request: string, ...rest: unknown[]): unknown {
    return request === "vscode" ? fake.vscode : originalLoad.call(this, request, ...rest);
  };
  context.after(() => { nodeModule._load = originalLoad; });
  const workerModule = require("../../src/node-services/renderWorker") as typeof import("../../src/node-services/renderWorker");
  const spy = context.mock.method(workerModule, "createWorkerRenderer");
  const { createVscodeHost } = require("../../src/host-vscode/vscodeHost") as typeof import("../../src/host-vscode/vscodeHost");
  createVscodeHost().previewRenderer?.dispose();
  const options = spy.mock.calls[0]!.arguments[0] ?? {};
  spy.mock.restore();
  return options;
}

/**
 * A renderer with the options of the extension over a stub thread that is ready after 200 ms, and the
 * renders its in-process fallback was asked. `hang` asks for a render the thread never answers, and
 * proves that it waits for the thread, that an abort then ends it at once and that the next succeeds.
 */
function rendererOfTheHost(context: TestContext, options: RendererOptions = {}) {
  const hostOptions = optionsOfTheVsCodeHost(context);
  const root = workspace(context);
  const inProcess: string[] = [];
  const renderer = createWorkerRenderer({
    ...hostOptions,
    ...options,
    scriptPath: stubWorker(root, 200),
    fallback: async (source) => {
      inProcess.push(source.text);
      // Like a render that hangs in the host: nothing can stop it.
      return new Promise(() => undefined);
    },
  });
  context.after(() => renderer.dispose());
  const hang = async (): Promise<void> => {
    const receivedFile = path.join(root, "received");
    const controller = new AbortController();
    const render = renderer.render(input(root, `never:${receivedFile}`), controller.signal);
    let outcome: unknown;
    render.then((value) => { outcome = value; }, (error: unknown) => { outcome = error; });
    assert.deepEqual(inProcess, [], "a render asked before the thread is ready never runs in the host");
    while (!fs.existsSync(receivedFile)) await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual([outcome], [undefined], "the thread has the render and does not answer");
    controller.abort();
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(outcome instanceof RenderCanceledError, `the abort waits for the render: ${String(outcome)}`);
    assert.equal(renderer.stats().aborted, 1);
    assert.equal((await renderer.render(input(root, "after"))).html, "after");
    assert.deepEqual(inProcess, []);
  };
  return { renderer, root, hang };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a render asked before the worker is ready waits for it, and an abort then rejects it at once", async (context) => {
  const { renderer, hang } = rendererOfTheHost(context);
  await hang();
  assert.equal(renderer.stats().started, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("after an idle stop, a render waits for the new worker and an abort rejects it at once", async (context) => {
  const { renderer, root, hang } = rendererOfTheHost(context, { idleMs: 40 });
  await renderer.render(input(root, "warm"));
  await new Promise((resolve) => setTimeout(resolve, 500));
  await hang();
  assert.equal(renderer.stats().started, 3, "the first thread, the one after the idle stop, the one after the abort");
});
