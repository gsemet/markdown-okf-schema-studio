/**
 * The shared part of the Chromium tests of the embeddable Studio: a test page served over
 * `http://127.0.0.1` by a local server (a real origin, so `localStorage` works), which loads the web
 * host bundle `out/embed/host/` built at the head under test (`npm run bundle` then `npm run
 * bundle:web-host`, which `npm run test:breakout` runs) and creates a `createStudio` instance over
 * in-memory files with latency, in the sandboxed frame the host makes. A test starts the instance
 * with {@link startStudio} and reads what the application heard in `window.__app`. The server stops
 * when the importing test file ends. The Chromium itself is launched by `test/page/chromiumPage.ts`.
 */
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { after, type TestContext } from "node:test";

import type { Browser, BrowserContext, Frame, Page } from "playwright-core";

import { launch, TIMEOUT_MS } from "../page/chromiumPage";

const hostFolder = path.resolve(__dirname, "../../../out/embed/host");

/** A one-pixel PNG, the picture the test server answers for `/img/ok.png`. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);

/** What the test page lets a test choose. */
export interface StudioConfig {
  path?: string;
  text: string;
  mode?: "readonly" | "limited" | "readwrite";
  theme?: "light" | "dark";
  userName?: string;
  /** The files of the application, by path relative to the project root. */
  files?: Record<string, string>;
  /** The answers of `files.url(path)` in order; the last one repeats. A path with none has no address. */
  urls?: Record<string, Array<string | null>>;
  /** The delay of every answer of `files`, in milliseconds. */
  latency?: number;
}

/** What the page of a test keeps of the application's side. */
export interface AppState {
  changes: string[];
  opens: unknown[];
  keys: Array<{ key: string; ctrl: boolean; meta: boolean; shift: boolean; alt: boolean; trusted: boolean }>;
  urlCalls: string[];
  /** What the application heard, in order: `change`, `open` and `key:<key>`. */
  events: string[];
}

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>Embedded Studio</title></head>
<body style="margin:0">
<div id="studio" style="width:960px;height:640px"></div>
<script type="module">
import { createStudio } from "/host/index.js";
const container = document.getElementById("studio");
const app = { changes: [], opens: [], keys: [], urlCalls: [], events: [], studio: undefined };
window.__app = app;
container.addEventListener("keydown", (event) => {
  app.events.push("key:" + event.key);
  app.keys.push({ key: event.key, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey, alt: event.altKey, trusted: event.isTrusted });
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
window.__start = async (config) => {
  const files = config.files ?? {};
  const urls = config.urls ?? {};
  const latency = config.latency ?? 0;
  app.studio = await createStudio(container, {
    path: config.path ?? "doc.md",
    text: config.text,
    mode: config.mode,
    theme: config.theme ?? "light",
    userName: config.userName,
    files: {
      async read(file) { await sleep(latency); return Object.hasOwn(files, file) ? files[file] : null; },
      async list(dir) {
        await sleep(latency);
        const prefix = dir === "" ? "" : dir + "/";
        const seen = new Map();
        for (const file of Object.keys(files)) {
          if (!file.startsWith(prefix)) continue;
          const rest = file.slice(prefix.length);
          const slash = rest.indexOf("/");
          seen.set(slash < 0 ? rest : rest.slice(0, slash), slash < 0 ? "file" : "directory");
        }
        return [...seen].map(([name, type]) => ({ name, type }));
      },
      async url(file) {
        await sleep(latency);
        app.urlCalls.push(file);
        const answers = urls[file];
        if (!answers) return null;
        const index = Math.min(app.urlCalls.filter((call) => call === file).length - 1, answers.length - 1);
        return answers[index];
      },
    },
    onChange: (text) => { app.events.push("change"); app.changes.push(text); },
    onOpen: (target) => { app.events.push("open"); app.opens.push(target); },
  });
};
window.__ready = true;
</script>
</body></html>`;

const TYPES: Record<string, string> = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json" };

/**
 * A browser for a test of the embedded Studio, or undefined after the test was skipped: for the lack of
 * a Chromium (see `launch`) or of the built web host, which only `npm run test:breakout` builds (a
 * `just check` unit run has none, so these tests wait for the visual job; with
 * `STUDIO_REQUIRE_CHROMIUM=1` a missing bundle is a failure, never a skip).
 */
export async function launchHost(t: TestContext, args: string[] = []): Promise<Browser | undefined> {
  if (!fs.existsSync(path.join(hostFolder, "index.js")) && process.env.STUDIO_REQUIRE_CHROMIUM !== "1") {
    t.skip("out/embed/host/ is not built (npm run bundle, then npm run bundle:web-host)");
    return undefined;
  }
  return launch(t, args);
}

/** The built web host, or a failure that says how to build it. */
function hostFile(name: string): Buffer | undefined {
  const file = path.join(hostFolder, name);
  if (!file.startsWith(hostFolder) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return undefined;
  return fs.readFileSync(file);
}

let server: http.Server | undefined;
let origin: string | undefined;

/** The origin of the test server, started on first use and stopped when the test file ends. */
async function serverOrigin(): Promise<string> {
  if (origin) return origin;
  if (!fs.existsSync(path.join(hostFolder, "index.js"))) {
    throw new Error("out/embed/host/ is not built: run `npm run bundle` and `npm run bundle:web-host`");
  }
  server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html" }).end(PAGE);
    } else if (url.pathname.startsWith("/host/")) {
      const body = hostFile(decodeURIComponent(url.pathname.slice("/host/".length)));
      if (body) response.writeHead(200, { "content-type": TYPES[path.extname(url.pathname)] ?? "application/octet-stream" }).end(body);
      else response.writeHead(404).end();
    } else if (url.pathname === "/img/ok.png") {
      response.writeHead(200, { "content-type": "image/png", "access-control-allow-origin": "*" }).end(PIXEL);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return origin;
}

after(() => new Promise<void>((resolve) => {
  if (!server) return resolve();
  server.closeAllConnections();
  server.close(() => resolve());
}));

/** The origin of an image the test server serves (`/img/ok.png`), and one it refuses (`/img/missing.png`). */
export async function imageUrls(): Promise<{ ok: string; missing: string }> {
  const base = await serverOrigin();
  return { ok: `${base}/img/ok.png`, missing: `${base}/img/missing.png` };
}

/**
 * A tab on the test page; `permissions` are the ones granted to its context (the clipboard ones, for a
 * test of it), and `beforeLoad` runs on the tab before it loads the page (an init script, which runs
 * in the Studio frame too).
 */
export async function openHostPage(
  browser: Browser,
  permissions: string[] = [],
  beforeLoad?: (page: Page) => Promise<void>,
): Promise<{ context: BrowserContext; page: Page }> {
  const base = await serverOrigin();
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, permissions });
  const page = await context.newPage();
  if (beforeLoad) await beforeLoad(page);
  await page.goto(`${base}/`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, undefined, { timeout: TIMEOUT_MS });
  return { context, page };
}

/** Creates the Studio on the test page and returns the frame it made, once the page shows the document. */
export async function startStudio(page: Page, config: StudioConfig): Promise<Frame> {
  await page.evaluate((value) => (window as unknown as { __start(config: unknown): Promise<void> }).__start(value), config);
  const frame = await shownFrame(page);
  await frame.waitForSelector("[data-sphinx-preview-content], main, h1, p", { timeout: TIMEOUT_MS });
  return frame;
}

/** The frame of the Studio of `page`. */
export async function shownFrame(page: Page): Promise<Frame> {
  const handle = await page.waitForSelector("#studio iframe", { timeout: TIMEOUT_MS });
  const frame = await handle.contentFrame();
  if (!frame) throw new Error("the Studio frame has no content");
  return frame;
}

/** What the application heard so far. */
export const appState = (page: Page): Promise<AppState> => page.evaluate(() => {
  const { changes, opens, keys, urlCalls, events } = (window as unknown as { __app: AppState }).__app;
  return { changes: [...changes], opens: [...opens], keys: [...keys], urlCalls: [...urlCalls], events: [...events] };
});

/** Waits until the application heard `count` changes, and returns them. */
export async function changesHeard(page: Page, count: number): Promise<string[]> {
  await page.waitForFunction((wanted) => (window as unknown as { __app: AppState }).__app.changes.length >= wanted, count, { timeout: TIMEOUT_MS });
  return (await appState(page)).changes;
}

/** Calls a method of the instance on the test page. */
export const callStudio = (page: Page, method: "setText" | "setMode" | "setTheme" | "refresh" | "dispose", ...args: unknown[]): Promise<unknown> =>
  page.evaluate(({ name, values }) => {
    const studio = (window as unknown as { __app: { studio: Record<string, (...rest: unknown[]) => unknown> } }).__app.studio;
    return Promise.resolve(studio[name]!(...values)).then(() => "done", (error: unknown) => `rejected: ${String(error)}`);
  }, { name: method, values: args });
