/**
 * The browser render worker in Chromium: the built script runs in a real `blob:` Worker, the
 * in-memory host in the page answers its file requests, and an aborted render terminates it.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import { build, type BuildOptions } from "esbuild";

import { launch, TIMEOUT_MS } from "./chromiumPage";

const root = path.resolve(__dirname, "../../..");
const OUTPUT = ".artifacts/browser-build/chromium";
const { browserBundleOptions, buildBrowserBundles } = require(path.join(root, "scripts", "check-browser-build.mjs")) as {
  browserBundleOptions(): BuildOptions;
  buildBrowserBundles(outdir: string): Promise<void>;
};

/** The host side in the page: the endpoint renderer over a `blob:` Worker of the given script. */
const HOST = `
import { createEndpointRenderer } from "./src/host-memory/endpointRenderer";
import { createMemoryFileSystem } from "./src/host-memory/memoryFileSystem";

window.createRenderer = (workerScript, texts) => {
  const files = createMemoryFileSystem();
  for (const [file, text] of Object.entries(texts)) files.addFile(file, text);
  const url = URL.createObjectURL(new Blob([workerScript], { type: "text/javascript" }));
  return createEndpointRenderer(files, () => {
    const worker = new Worker(url);
    return {
      postMessage: (message) => worker.postMessage(message),
      onMessage: (listener) => { worker.onmessage = (event) => listener(event.data); },
      onError: (listener) => { worker.onerror = (event) => listener(event.message); },
      terminate: () => worker.terminate(),
    };
  });
};
`;

const DOCUMENT = "# Title\n\nInline math $x^2$.\n\n```{include} part.md\n```\n";
const FILES = { "/ws/docs/a.md": DOCUMENT, "/ws/docs/part.md": "Included *text*.\n" };
const INPUT = { text: DOCUMENT, documentPath: "/ws/docs/a.md", workspaceRoot: "/ws", restrictedReads: false };

interface Renderer {
  render(input: typeof INPUT, signal?: AbortSignal): Promise<{ html: string }>;
  dispose(): void;
}

/** Waits until `actual` gives `expected`: Chromium reports a worker's start and end by event. */
async function becomes(actual: () => number, expected: number): Promise<void> {
  const end = Date.now() + TIMEOUT_MS;
  while (actual() !== expected && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(actual(), expected);
}

test("a blob: worker renders the document and an aborted render terminates it", { timeout: 4 * TIMEOUT_MS }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    await buildBrowserBundles(OUTPUT);
    const workerScript = fs.readFileSync(path.join(root, OUTPUT, "renderWorker.js"), "utf8");
    const host = await build({ ...browserBundleOptions(), stdin: { contents: HOST, resolveDir: root, loader: "js" }, write: false });
    const page = await browser.newPage();
    let started = 0;
    let closed = 0;
    page.on("worker", (worker) => {
      started += 1;
      worker.on("close", () => { closed += 1; });
    });
    await page.setContent("<!doctype html><title>render worker</title>");
    await page.addScriptTag({ content: host.outputFiles![0].text });

    const first = await page.evaluate(async ({ script, files, input }) => {
      const scope = window as unknown as { createRenderer(script: string, files: Record<string, string>): Renderer; renderer: Renderer };
      scope.renderer = scope.createRenderer(script, files);
      return (await scope.renderer.render(input)).html;
    }, { script: workerScript, files: FILES, input: INPUT });
    assert.match(first, /Title/u);
    assert.match(first, /<em>text<\/em>/u);
    await becomes(() => started, 1);
    assert.equal(closed, 0);

    const aborted = await page.evaluate(async (input) => {
      const { renderer } = window as unknown as { renderer: Renderer };
      const controller = new AbortController();
      const render = renderer.render(input, controller.signal);
      controller.abort();
      return render.then(() => "rendered", (error: Error) => error.name);
    }, INPUT);
    assert.equal(aborted, "RenderCanceledError");
    await becomes(() => closed, 1);

    const again = await page.evaluate(async (input) => {
      const { renderer } = window as unknown as { renderer: Renderer };
      const html = (await renderer.render(input)).html;
      renderer.dispose();
      return html;
    }, INPUT);
    assert.equal(again, first);
    await becomes(() => closed, 2);
    assert.equal(started, 2);
  } finally {
    await browser.close();
  }
});
