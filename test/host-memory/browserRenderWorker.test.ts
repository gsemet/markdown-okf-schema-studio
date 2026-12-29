/**
 * The browser render worker, built as the browser check builds it and run with the globals of a web
 * page only (no `process`, `Buffer` or `require`), asking this side for every file it reads.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { before, test } from "node:test";
import * as vm from "node:vm";

import { wholeRenderedHtml } from "../../src/core/render/chunkedContent";
import { loadEngine } from "../../src/core/render/mystEngine";
import { renderSinglePass } from "../../src/core/render/mystRenderer";
import {
  blankRunsMarker,
  RenderCanceledError,
  renderPreviewSource,
  type SourceRenderInput,
} from "../../src/core/render/renderPipeline";
import type { FromRenderWorker, ToRenderWorker } from "../../src/core/render/renderWorkerProtocol";
import type { FileSystem } from "../../src/host-api/fileSystem";
import { createEndpointRenderer, type RenderWorker } from "../../src/host-memory/endpointRenderer";
import { createMemoryFileSystem } from "../../src/host-memory/memoryFileSystem";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import { createPlatformMemoryFileSystem } from "../shared/memoryHostPaths";

const root = path.resolve(__dirname, "../../..");
const OUTPUT = ".artifacts/browser-build/unit";
const { buildBrowserBundles } = require(path.join(root, "scripts", "check-browser-build.mjs")) as {
  buildBrowserBundles(outdir: string): Promise<void>;
};

const TEXT = [
  "# Title",
  "",
  "Inline math $x^2$.",
  "",
  "```{math}",
  "a = b",
  "```",
  "",
  "```python",
  "print(1)",
  "```",
  "",
  "```{note}",
  "A note.",
  "```",
  "",
  "```{include} part.md",
  "```",
  "",
  "| a | b |",
  "| - | - |",
  "| 1 | 2 |",
  "",
].join("\n");
const PART = "Included *text*.\n";

let script = "";
before(async () => {
  await buildBrowserBundles(OUTPUT);
  script = fs.readFileSync(path.join(root, OUTPUT, "renderWorker.js"), "utf8");
});

/** The workers of one renderer: the built script in a context of its own, messages copied across. */
function workers(): { start: () => RenderWorker; started: () => number; terminated: () => number } {
  let started = 0;
  let terminated = 0;
  const start = (): RenderWorker => {
    started += 1;
    let live = true;
    let toHost: (message: FromRenderWorker) => void = () => undefined;
    let failed: (reason: string) => void = () => undefined;
    const listeners: Array<(event: { data: unknown }) => void> = [];
    const self = {
      postMessage: (message: FromRenderWorker) => {
        const copy = structuredClone(message);
        setImmediate(() => { if (live) toHost(copy); });
      },
      addEventListener: (_type: string, listener: (event: { data: unknown }) => void) => void listeners.push(listener),
    };
    const context = vm.createContext({
      self, console, performance, TextDecoder, TextEncoder, URL, URLSearchParams, atob, btoa,
      setTimeout, clearTimeout, queueMicrotask, structuredClone, AbortController, AbortSignal,
    });
    setImmediate(() => {
      try {
        vm.runInContext(script, context);
      } catch (error) {
        failed(String(error));
      }
    });
    return {
      postMessage: (message: ToRenderWorker) => {
        const copy = structuredClone(message);
        setImmediate(() => { if (live) for (const listener of listeners) listener({ data: copy }); });
      },
      onMessage: (listener) => { toHost = listener; },
      onError: (listener) => { failed = listener; },
      terminate: () => { live = false; terminated += 1; },
    };
  };
  return { start, started: () => started, terminated: () => terminated };
}

/** The document and the file it includes, under `at`. */
function addFiles(add: (file: string, text: string) => void, at: (file: string) => string): void {
  add(at("/ws/docs/a.md"), TEXT);
  add(at("/ws/docs/part.md"), PART);
}

const input = (at: (file: string) => string, text = TEXT, restrictedReads = false): SourceRenderInput =>
  ({ text, documentPath: at("/ws/docs/a.md"), workspaceRoot: at("/ws"), restrictedReads });

const browserPaths = (file: string): string => file;

test("the browser worker renders as the in-process render does, with web globals only", async () => {
  const memory = createPlatformMemoryFileSystem();
  addFiles((file, text) => memory.addFile(file, text), (file) => path.resolve(file));
  const expected = await renderPreviewSource(input((file) => path.resolve(file)), memory);
  const files = createMemoryFileSystem();
  addFiles((file, text) => files.addFile(file, text), browserPaths);
  const renderer = createEndpointRenderer(files, workers().start);
  try {
    const actual = await renderer.render(input(browserPaths));

    assert.match(actual.html!, /Included/u);
    assert.match(actual.html!, /class="math-inline"/u);
    assert.equal(actual.html, expected.html);
    assert.deepEqual(actual.diagnostics.map((entry) => entry.message), expected.diagnostics.map((entry) => entry.message));
    assert.deepEqual(actual.dependencies, ["/ws/docs/part.md"]);
  } finally {
    renderer.dispose();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-002#S4
test("the worker refuses the home folder of the host as a root of restricted reads", async () => {
  const files = createMemoryFileSystem();
  addFiles((file, text) => files.addFile(file, text), browserPaths);
  const text = "```{include} part.md\n```\n";
  const render = async (host: FileSystem): Promise<string> => {
    const renderer = createEndpointRenderer(host, workers().start);
    try {
      return (await renderer.render(input(browserPaths, text, true))).html!;
    } finally {
      renderer.dispose();
    }
  };

  assert.match(await render(files), /Included/u);
  // The document folder is the home folder: too broad, so nothing is included from it.
  assert.doesNotMatch(await render({ ...files, homeFolder: "/ws/docs" }), /Included/u);
});

test("an aborted render stops its worker and the next render gets a fresh one", async () => {
  const files = createMemoryFileSystem();
  addFiles((file, text) => files.addFile(file, text), browserPaths);
  const pool = workers();
  const renderer = createEndpointRenderer(files, pool.start);
  try {
    await renderer.render(input(browserPaths));
    const controller = new AbortController();
    const aborted = renderer.render(input(browserPaths), controller.signal);
    controller.abort();

    await assert.rejects(aborted, RenderCanceledError);
    assert.equal(pool.terminated(), 1);
    assert.match((await renderer.render(input(browserPaths))).html!, /Included/u);
    assert.equal(pool.started(), 2);
  } finally {
    renderer.dispose();
  }
  await assert.rejects(renderer.render(input(browserPaths)), RenderCanceledError);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C5: a chunked output of the web worker carries the HTML once", async () => {
  const text = documentOf(sections(120));
  const whole = (await renderSinglePass(text, undefined, await loadEngine())).html + blankRunsMarker(text);
  const renderer = createEndpointRenderer(createMemoryFileSystem(), workers().start);
  try {
    const output = await renderer.render(input(browserPaths, text));
    assert.ok(output.htmlChunks && output.htmlChunks.length >= 2, "rendered in chunks");
    assert.equal(output.html, undefined, "no second copy of the HTML");
    assert.equal(wholeRenderedHtml(output), whole, "the joined chunks are the whole render");
  } finally {
    renderer.dispose();
  }
});
