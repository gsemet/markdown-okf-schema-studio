/**
 * CR-728: the comment actions with the render worker. Each runs twice, in the worker and in the host:
 * the page is told the same, the document is written the same, and with the worker the host parses no
 * whole document. An edit made while a plan runs is planned again, and a listing for an old text or a
 * closed preview ends without a word.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, test, type TestContext } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { type CommentJob, type CommentJobRunner, runCommentJob } from "../../src/core/comments/commentJobs";
import { serializeSidecar } from "../../src/core/comments/commentModel";
import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { readFlowchart } from "../../src/core/comments/flowchartSource";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { RenderCanceledError } from "../../src/core/render/renderPipeline";
import { serveSourceRenders } from "../../src/core/render/renderWorkerProtocol";
import { loadEngine } from "../../src/core/render/mystEngine";
import * as mystRenderer from "../../src/core/render/mystRenderer";
import type { PreviewRenderer } from "../../src/host-api/previewRenderer";
import { createEndpointRenderer, type RenderWorker } from "../../src/host-memory/endpointRenderer";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { createWorkerRenderer } from "../../src/node-services/renderWorker";
import { BLOCK, DATE, fixture, root, settle, TEXT } from "./threadChangeFixture";

type Fixture = ReturnType<typeof fixture>;
type Options = NonNullable<Parameters<typeof fixture>[0]>;

const worker = createWorkerRenderer();
after(() => worker.dispose());
/** The comment jobs the worker runs now. */
let running = 0;
const renderer: PreviewRenderer = {
  render: worker.render,
  comments: (async (...asked: Parameters<CommentJobRunner>) => {
    running += 1;
    try {
      return await worker.comments!(...asked);
    } finally {
      running -= 1;
    }
  }) as CommentJobRunner,
  warm: () => worker.warm(),
  dispose: () => undefined,
};

fs.writeFileSync(path.join(root, "part.md"), "Included words.\n");
fs.writeFileSync(path.join(root, "a.png"), "png");

const until = async (done: () => boolean): Promise<void> => {
  while (!done()) await new Promise((resolve) => setTimeout(resolve, 2));
};

/** Waits until the session is quiet: an update is posted only when its read is back from the worker. */
async function idle(host: Fixture): Promise<void> {
  for (let quiet = 0, posted = -1; quiet < 5;) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    quiet = running === 0 && host.posted.length === posted ? quiet + 1 : 0;
    posted = host.posted.length;
  }
}

const listings = (host: Fixture) => host.posted.filter((message) => message.type === "previewComments");

/** Asks for the threads and waits for the answer: the page is told nothing when there is nothing new. */
async function listed(host: Fixture): Promise<void> {
  await (host.manager.comments as unknown as { post(preview: unknown): Promise<void> }).post(host.preview);
}

/** Where `words` stand in the line `shown` of the page, at the source line that holds `shown`. */
function selected(text: string, shown: string, words: string) {
  const line = text.split(/\r?\n/u).findIndex((value) => value === shown) + 1;
  const edge = (offset: number) => ({ line, endLine: line, text: shown, offset });
  return { kind: "range", start: edge(shown.indexOf(words)), end: edge(shown.indexOf(words) + words.length) };
}

const lineOf = (text: string, value: string): number => text.split(/\r?\n/u).indexOf(value) + 1;
const block = (line: number, endLine = line) => ({ kind: "block", line, endLine });

/** The fixture of one run: besides the comments file and the `conf.py`, it reads the files on disk, as the worker does. */
function hosted(options: Options, previewRenderer: PreviewRenderer | undefined): Fixture {
  const host = fixture({ ...options, previewRenderer });
  const services = host.manager.host as unknown as { files: ReturnType<typeof createNodeFileSystem> };
  const faked = services.files;
  const real = createNodeFileSystem();
  const of = (file: string) => (/(?:\.comments\.json|conf\.py)$/u.test(file) ? faked : real);
  services.files = { ...faked, stat: (file) => of(file).stat(file), readFile: (file) => of(file).readFile(file) };
  return host;
}

const flow = "flowchart LR\n  A[Request] --> B[Review]";
const element = (text: string) => diagramTargetOf(readFlowchart(flow)!.elements.find((one) => one.text === text)!, 1);

const onText = "# Title\n\nAlpha beta gamma delta.\n";
const onCode = "# Title\n\n```js\nx();\n```\n\nAfter the code.\n";
const onPicture = "# Title\n\nLook at ![A](a.png) here.\n";
const onDiagram = `# Title\n\n\`\`\`mermaid\n${flow}\n\`\`\`\n\nAfter the diagram.\n`;
fs.writeFileSync(path.join(root, "flow.mmd"), `${flow}\n`);
const onDiagramFile = "# Title\n\n```{mermaid} flow.mmd\n```\n\nAfter the diagram.\n";
const frontMatter = `---\ntitle: T\n---\n\n${onText}`;
const included = `# Title\n\n\`\`\`{include} part.md\n\`\`\`\n\nAlpha beta gamma delta.\n`;
const noted = "# Title\n\n:::{note}\nAlpha beta gamma delta.\n:::\n";
const crlf = (text: string): string => text.replace(/\n/gu, "\r\n");

const sidecar = serializeSidecar({
  document: "a.md",
  threads: [{
    id: "t_side", resolved: false, createdAt: DATE,
    anchor: { line: lineOf(TEXT, "After the thread."), endLine: lineOf(TEXT, "After the thread."), quote: "After the thread", prefix: "", suffix: "." },
    comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
  }],
});

/** The new thread the last change told the page of. */
const added = (host: Fixture): string => host.changes().at(-1)!.update.add[0]!.id;

/** The page takes the last change. */
async function applied(host: Fixture): Promise<void> {
  await idle(host);
  await host.answer("previewThreadChangeApplied", host.changes().at(-1)!.newRevision);
  await idle(host);
}

interface Case {
  text: string;
  options?: Options;
  prepare?: (host: Fixture) => void;
  act: (host: Fixture) => Promise<unknown>;
}

const create = (selection: object, target?: object) => (host: Fixture) =>
  Promise.resolve(host.request("previewCommentCreate", { selection, body: "why?", ...(target ? { target } : {}) }));
const reply = (threadId: string) => (host: Fixture) =>
  Promise.resolve(host.request("previewCommentReply", { threadId, body: "second" }));
const picture = { kind: "image", image: 1, src: "https://page.test/a.png", line: 3, endLine: 3, width: 16, height: 9, frames: [{ x: 1, y: 1, width: 4, height: 4 }] };
const withPicture = (host: Fixture): void => {
  (host.preview.webview as unknown as { resources: Map<string, string> }).resources = new Map([[picture.src, path.join(root, "a.png")]]);
};

const overlapping = [
  "# Title", "",
  `A ${markerText("t_1", "start")}one ${markerText("t_2", "start")}two${markerText("t_1", "end")} three${markerText("t_2", "end")}.`, "",
  `An ${markerText("t_3", "start")}open one.`, "",
  BLOCK, "",
  serializeThreadBlock("t_2", false, [{ id: "c_2", author: "Ada", createdAt: DATE, body: "second" }], "\n"), "",
  serializeThreadBlock("t_3", false, [{ id: "c_3", author: "Ada", createdAt: DATE, body: "third" }], "\n"), "",
].join("\n");

const boxThenAnother = (text: string, lines: [number, number]): Case => ({
  text,
  act: async (host) => {
    await create(block(...lines), element("[Review]"))(host);
    await idle(host);
    const threadId = added(host);
    await applied(host);
    await host.request("previewCommentRetarget", { threadId, target: element("[Request]") });
  },
});

const CASES: Record<string, Case> = {
  "a comment on a passage": { text: onText, act: create(selected(onText, "Alpha beta gamma delta.", "beta gamma")) },
  "a comment on a passage, CRLF": { text: crlf(onText), act: create(selected(onText, "Alpha beta gamma delta.", "beta gamma")) },
  "a comment on a whole block": { text: onText, act: create(block(3)) },
  "a comment on a passage after front matter": { text: frontMatter, act: create(selected(frontMatter, "Alpha beta gamma delta.", "gamma")) },
  "a comment after an included file": { text: included, act: create(selected(included, "Alpha beta gamma delta.", "gamma")) },
  "a comment under a conf.py with extensions": { text: noted, options: { conf: true }, act: create(block(lineOf(noted, "Alpha beta gamma delta."))) },
  "a comment in an untrusted workspace": {
    text: included, prepare: (host) => { (host.preview as unknown as { restrictedReads: boolean }).restrictedReads = true; },
    act: create(selected(included, "Alpha beta gamma delta.", "gamma")),
  },
  "a comment on code, then other code": {
    text: onCode,
    act: async (host) => {
      await create(block(3, 5), codeTargetAt("x();", 1, 0, 1))(host);
      await idle(host);
      const threadId = added(host);
      await applied(host);
      await host.request("previewCommentRetarget", { threadId, target: codeTargetAt("x();", 1, 1, 3) });
    },
  },
  "a comment on a picture, then another frame": {
    text: onPicture, prepare: withPicture,
    act: async (host) => {
      await create(block(3), picture)(host);
      await idle(host);
      const threadId = added(host);
      await applied(host);
      await host.request("previewCommentRetarget", { threadId, target: { ...picture, frames: [{ x: 2, y: 2, width: 5, height: 5 }] } });
    },
  },
  "a comment on a diagram box, then another box": boxThenAnother(onDiagram, [3, 6]),
  "a comment on a box of a diagram file, then another box": boxThenAnother(onDiagramFile, [3, 4]),
  "a refused retarget": {
    text: onCode,
    act: async (host) => {
      await create(block(3, 5), codeTargetAt("x();", 1, 0, 1))(host);
      await idle(host);
      const threadId = added(host);
      await applied(host);
      await host.request("previewCommentRetarget", { threadId, target: element("[Request]") });
    },
  },
  "other ends for a thread on text": {
    text: TEXT,
    act: (host) => {
      const line = lineOf(TEXT, "After the thread.") - BLOCK.split("\n").length - 3;
      const edge = (offset: number) => ({ line, endLine: line, text: "A passage here.", offset });
      return Promise.resolve(host.request("previewCommentRetarget", {
        threadId: "t_1", target: { kind: "text", selection: { kind: "range", start: edge(10), end: edge(14) } },
      }));
    },
  },
  "a reply": { text: TEXT, act: reply("t_1") },
  "a reply, CRLF": { text: crlf(TEXT), act: reply("t_1") },
  "resolve then reopen": {
    text: TEXT,
    act: async (host) => {
      await host.request("previewCommentResolve", { threadId: "t_1", resolved: true });
      await applied(host);
      await host.request("previewCommentResolve", { threadId: "t_1", resolved: false });
    },
  },
  "a delete": { text: TEXT, act: (host) => Promise.resolve(host.request("previewCommentDelete", { threadId: "t_1" })) },
  "a move from the comments file": { text: TEXT, options: { sidecar }, act: reply("t_side") },
  "a listing of invalid and overlapping threads": { text: overlapping, act: () => Promise.resolve() },
};

/** Ids and times are new in every run: they are named by their order of appearance. */
function named(value: string, run: string): string {
  const ids = new Map<string, string>();
  return value
    .split(`Run ${run}.`).join("Run.")
    .replace(/\b[tc]_[0-9a-f]{8}\b/gu, (id) => ids.get(id) ?? ids.set(id, `id${ids.size}`).get(id)!)
    .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/gu, "DATE");
}

/** What one run of a case tells the page and leaves in the files. */
async function run({ text, options, prepare, act }: Case, previewRenderer: PreviewRenderer | undefined, mark: string) {
  // Each run has its own text, so that no thread read of the other run is at hand.
  const end = text.includes("\r\n") ? "\r\n" : "\n";
  const own = `${text}${end}Run ${mark}.${end}`;
  const host = hosted({ ...options, text: own }, previewRenderer);
  prepare?.(host);
  await listed(host);
  await act(host);
  await idle(host);
  await listed(host);
  const results = host.results().map((result) => [result.ok, result.reason]);
  return {
    results,
    seen: named(JSON.stringify({ posted: host.posted, document: host.document.getText(), sidecar: host.sidecar.text }), mark),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
for (const [name, value] of Object.entries(CASES)) {
  test(`CR-728: ${name}: the worker and the host answer the same`, async () => {
    const inWorker = await run(value, renderer, "W");
    const inHost = await run(value, undefined, "H");
    assert.deepEqual(inWorker.results, inHost.results);
    assert.equal(inWorker.seen, inHost.seen);
    const refused = name === "a refused retarget";
    assert.equal(inHost.results.some(([ok]) => !ok), refused, JSON.stringify(inHost.results));
  });
}

/** A web worker in this thread: its messages are copied and delivered later, as between two threads. */
const webRenderer = createEndpointRenderer(createNodeFileSystem(), () => {
  let toHost: Parameters<RenderWorker["onMessage"]>[0] = () => undefined;
  let toWorker: Parameters<Parameters<typeof serveSourceRenders>[0]["onMessage"]>[0] = () => undefined;
  serveSourceRenders({
    postMessage: (message) => { const sent = structuredClone(message); setImmediate(() => toHost(sent)); },
    onMessage: (listener) => { toWorker = listener; },
  });
  return {
    postMessage: (message) => { const sent = structuredClone(message); setImmediate(() => toWorker(sent)); },
    onMessage: (listener) => { toHost = listener; },
    onError: () => undefined,
    terminate: () => undefined,
  };
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S4
test("CR-732: a comment on a diagram file with a web worker whose host answers the file queries: the same answer", async () => {
  const value = CASES["a comment on a box of a diagram file, then another box"]!;
  const inWorker = await run(value, webRenderer, "B");
  const inHost = await run(value, undefined, "I");
  assert.deepEqual(inWorker.results, [[true, undefined], [true, undefined]]);
  assert.equal(inWorker.seen, inHost.seen);
  assert.match(inHost.seen, /"name":"B"/u, "the element is found in the file");
});

/** Opens a comment box on a passage of `text`, edits the document, then asks where the passage is. */
async function placeBox(host: Fixture, text: string) {
  const selection = selected(text, "Alpha beta gamma delta.", "beta");
  await host.request("previewCommentBoxOpen", { boxId: "box-1" });
  await host.store.applyEdits(host.document, [{ start: 0, end: 0, text: "New words.\n\n" }]);
  Object.assign(host.preview.stage!, { sourceText: host.document.getText(), activeDocumentRevision: host.document.revision });
  await host.request("previewCommentBoxLocate", { boxId: "box-1", selection });
  const answer = host.posted.find((message) => message.type === "previewCommentBoxLocateResult")!;
  assert.equal(answer.conflict, undefined);
  return answer;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: a comment box asks where its passage is after the document changed: the same answer", async () => {
  const answers: string[] = [];
  for (const [previewRenderer, mark] of [[renderer, "W"], [undefined, "H"]] as const) {
    const text = `${onText}\nRun ${mark}.\n`;
    answers.push(named(JSON.stringify(await placeBox(hosted({ text }, previewRenderer), text)), mark));
  }
  assert.equal(answers[0], answers[1]);
});

/** Counts the whole-document parses and the MyST renders of this thread. */
async function counting(t: TestContext): Promise<() => number> {
  const engine = await loadEngine();
  const parse = engine.mystParse;
  let parses = 0;
  engine.mystParse = (...args) => { parses += 1; return parse(...args); };
  t.after(() => { engine.mystParse = parse; });
  const renders = t.mock.method(mystRenderer, "renderMyst");
  return () => parses + renders.mock.callCount();
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: with the worker no comment action parses or renders on the host thread", async (t) => {
  const count = await counting(t);
  for (const [name, value] of Object.entries(CASES)) {
    const end = value.text.includes("\r\n") ? "\r\n" : "\n";
    // The text of the fixtures is its own, and the code of a case builds its target before the count.
    const host = hosted({ ...value.options, text: `${value.text}${end}Counted: ${name}.${end}` }, renderer);
    value.prepare?.(host);
    const before = count();
    await listed(host);
    await value.act(host);
    await idle(host);
    await listed(host);
    assert.equal(count() - before, 0, name);
  }
  const boxText = `${onText}\nCounted: a comment box.\n`;
  const boxHost = hosted({ text: boxText }, renderer);
  const beforeBox = count();
  assert.ok((await placeBox(boxHost, boxText)).place, "the passage is placed");
  await idle(boxHost);
  assert.equal(count() - beforeBox, 0, "placing the comment box");
  // The count does see the work when the host does it.
  const host = hosted({ text: `${onText}\nCounted in the host.\n` }, undefined);
  const before = count();
  await create(block(3))(host);
  assert.ok(count() > before);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: the marker repair on a save of a text just listed, with nothing to repair, parses nothing on the host", async (t) => {
  const count = await counting(t);
  const host = hosted({ text: `${TEXT}\nRepair on save.\n` }, renderer);
  await listed(host);
  assert.deepEqual(await host.manager.events.onDocumentWillSave(host.document), []);
  assert.equal(count(), 0);
  // With a thread on an element of a diagram file: the repair reads no diagram file.
  const wrappedFile = `${markerText("t_9", "start")}\n\n\`\`\`{mermaid} flow.mmd\n\`\`\`\n\n${markerText("t_9", "end")}`;
  const onFile = [wrappedFile, "", serializeThreadBlock("t_9", false, [{ id: "c_9", author: "Ada", createdAt: DATE, body: "why" }], "\n", element("[Review]")), ""].join("\n");
  const filed = hosted({ text: onFile }, renderer);
  await listed(filed);
  assert.equal(listings(filed).length, 1);
  assert.deepEqual(await filed.manager.events.onDocumentWillSave(filed.document), []);
  assert.equal(count(), 0);
});

/** A renderer whose comment jobs `run` answers; it renders nothing. */
function scripted(run: (job: CommentJob, signal: AbortSignal | undefined) => Promise<unknown>): PreviewRenderer {
  return {
    render: () => Promise.reject(new Error("no render here")),
    comments: ((job: CommentJob, _priority: unknown, signal?: AbortSignal) => run(job, signal)) as CommentJobRunner,
    warm: () => undefined,
    dispose: () => undefined,
  };
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: a document changed while a comment is planned is planned again, on the new text", async () => {
  const planned: string[] = [];
  let host: Fixture | undefined;
  const editing = scripted(async (job) => {
    if (job.kind === "create") {
      planned.push(job.source);
      if (planned.length === 1) await host!.store.applyEdits(host!.document, [{ start: 0, end: 0, text: "Typed meanwhile.\n\n" }]);
    }
    return runCommentJob(job, createNodeFileSystem());
  });
  host = hosted({ text: `${onText}\nEdited during a plan.\n` }, editing);
  await create(block(3))(host);
  assert.equal(planned.length, 2);
  assert.ok(planned[1]!.startsWith("Typed meanwhile."));
  assert.deepEqual(host.results().map((result) => result.ok), [false], "the passage cannot be told for sure");
  assert.equal(host.document.getText(), planned[1], "nothing written on the old place");
});

/** A renderer that holds every job until it is answered, and ends the ones given up. */
function held() {
  const jobs: Array<{ job: CommentJob; signal: AbortSignal | undefined; answer: () => Promise<void> }> = [];
  const previewRenderer = scripted((job, signal) => new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(new RenderCanceledError()));
    jobs.push({ job, signal, answer: async () => resolve(await runCommentJob(job, createNodeFileSystem())) });
  }));
  return { jobs, previewRenderer };
}

/** A renderer of one host whose worker dies when it is sent a comment job; `kinds`: the jobs it got. */
type DyingRenderer = () => { previewRenderer: PreviewRenderer; kinds: () => string[] };

const nodeDying: DyingRenderer = () => {
  const script = path.join(root, "dying-worker.js");
  const log = path.join(root, "dying-worker.log");
  fs.writeFileSync(log, "");
  fs.writeFileSync(script, `
const { parentPort } = require("node:worker_threads");
parentPort.on("message", (message) => {
  require("node:fs").appendFileSync(${JSON.stringify(log)}, message.job.kind + "\\n");
  process.exit(1);
});
parentPort.postMessage({ type: "ready" });
`);
  return {
    previewRenderer: createWorkerRenderer({ scriptPath: script }),
    kinds: () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean),
  };
};

const webDying: DyingRenderer = () => {
  const kinds: string[] = [];
  const previewRenderer = createEndpointRenderer(createNodeFileSystem(), () => {
    let fail: (reason: string) => void = () => undefined;
    return {
      postMessage: (message) => {
        if (message.type !== "comment") return;
        kinds.push(message.job.kind);
        setImmediate(() => fail("out of memory"));
      },
      onMessage: (listener) => { setImmediate(() => listener({ type: "ready" })); },
      onError: (listener) => { fail = listener; },
      terminate: () => undefined,
    };
  });
  return { previewRenderer, kinds: () => kinds };
};

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
for (const [where, dying, stopped] of [
  ["Node", nodeDying, /The render worker stopped during the render: exit code 1/u],
  ["web", webDying, /The render worker stopped: out of memory/u],
] as const) {
  test(`CR-728: a ${where} worker that dies during a comment plan: nothing is written, the failure is shown`, async (context) => {
    const { previewRenderer, kinds } = dying();
    context.after(() => previewRenderer.dispose());
    const text = `${onText}\nDying ${where} worker.\n`;
    const host = hosted({ text }, previewRenderer);
    const warnings: string[] = [];
    const errors: unknown[] = [];
    Object.assign(host.manager.host.ui, { showWarning: (message: string) => { warnings.push(message); return Promise.resolve(undefined); } });
    Object.assign(host.manager.host.logger, { error: (_message: string, error: unknown) => errors.push(error) });
    await create(block(3))(host);
    await settle();
    assert.deepEqual(kinds(), ["create"], "the worker died on the plan");
    assert.equal(errors.length, 1);
    assert.match(String((errors[0] as Error).message), stopped);
    assert.deepEqual(warnings, ["Could not save the comment: an unexpected error occurred"]);
    assert.deepEqual(host.results().map((result) => [result.ok, result.reason]), [[false, "an unexpected error occurred"]]);
    assert.deepEqual(host.changes(), []);
    assert.equal(host.document.getText(), text);
    assert.equal(host.sidecar.text, undefined);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: a waiting listing of a text that is no longer the current one is dropped; the same text joins it", async () => {
  const { jobs, previewRenderer } = held();
  const host = hosted({ text: `${TEXT}\nDropped listing.\n` }, previewRenderer);
  host.manager.comments.schedule(host.preview, 0);
  await until(() => jobs.length === 1);
  host.manager.comments.schedule(host.preview, 0);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(jobs.length, 1, "the same text is asked once");
  await host.store.applyEdits(host.document, [{ start: 0, end: 0, text: "Typed.\n\n" }]);
  host.preview.stage = { ...host.preview.stage!, sourceText: host.document.getText(), activeDocumentRevision: host.document.revision };
  host.manager.comments.schedule(host.preview, 0);
  await until(() => jobs.length === 2);
  assert.equal(jobs[0]!.signal?.aborted, true);
  await jobs[1]!.answer();
  await until(() => listings(host).length === 1);
  await settle();
  assert.equal(listings(host).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S4
test("CR-728: a preview closed with comment jobs waiting says nothing and writes nothing", async () => {
  const { jobs, previewRenderer } = held();
  const errors: unknown[] = [];
  const host = hosted({ text: `${TEXT}\nClosed preview.\n` }, previewRenderer);
  Object.assign(host.manager.host.logger, { error: (...args: unknown[]) => errors.push(args), warn: (...args: unknown[]) => errors.push(args) });
  const text = host.document.getText();
  host.manager.comments.schedule(host.preview, 0);
  await until(() => jobs.length === 1);
  const asked = reply("t_1")(host);
  await until(() => jobs.length === 2);
  // As the manager does when the preview closes.
  host.preview.disposed = true;
  host.manager.comments.clear(host.preview);
  await asked;
  await settle();
  assert.deepEqual(host.posted.filter((message) => message.type !== "previewThreadChange"), []);
  assert.equal(host.document.getText(), text);
  assert.deepEqual(errors, []);
});
