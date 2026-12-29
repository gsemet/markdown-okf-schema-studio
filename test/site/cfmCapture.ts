/**
 * The Studio's own rendering of each example of the Collaborative Flavored Markdown (CFM) specification, taken
 * in a real Chromium: the whole Studio runs on the web host `out/embed/host/` (built by `npm run bundle` then
 * `npm run bundle:web-host`) on a page served over `http://127.0.0.1`, over the files of the version's folder.
 * A fresh browser context per example gives the Cream theme (nothing is stored). The picture is taken once the
 * page is ready: its diagrams have all finished (drawn, or failed, which stops the capture), never after a delay.
 * No `node:test` here: the site build and the tests share this module.
 * @implements_req SwRS-MDOKFSTUDIO-DELIV-040
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { errors, type Browser, type Frame, type Page } from "playwright-core";

import { CFM_ROOT, exampleDocument, readDisplayExpectations, type CfmDisplayExpectation, type CfmExample } from "./cfmSource";
import { contentType, startHostServer } from "../host-web/hostServer";

export const CAPTURE_TIMEOUT_MS = 30_000;
/** The width of the Studio on a capture: a page of a few paragraphs, at the size of a reading column. */
export const CAPTURE_WIDTH = 720;

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>CFM example</title></head>
<body style="margin:0;background:#ffffff">
<div id="studio" style="width:${CAPTURE_WIDTH}px;height:1400px"></div>
<script type="module">
import { createStudio } from "/host/index.js";
// A missing file or folder answers 204, never 404: the page looks for files that are not there (conf.py), and a 404 is an error in its console.
const get = async (url) => { const response = await fetch(url); return response.status === 200 ? response : null; };
window.__start = async (config) => {
  window.__studio = await createStudio(document.getElementById("studio"), {
    path: "example.md",
    text: config.text,
    mode: config.mode,
    theme: "light",
    userName: "Ada",
    files: {
      async read(file) { const r = await get("/read/" + file.split("/").map(encodeURIComponent).join("/")); return r ? r.text() : null; },
      async list(dir) { const r = await get("/list?dir=" + encodeURIComponent(dir)); return r ? r.json() : []; },
      async url(file) { return location.origin + "/project/" + file.split("/").map(encodeURIComponent).join("/"); },
      async find(pattern, limit) { const r = await get("/find?pattern=" + encodeURIComponent(pattern) + "&limit=" + limit); return r ? r.json() : []; },
    },
    onChange: () => {},
    onOpen: () => {},
  });
};
window.__ready = true;
</script>
</body></html>`;

/** The files of `root` as POSIX paths below it. */
function walk(root: string, folder = ""): string[] {
  const here = path.join(root, folder);
  return fs.readdirSync(here, { withFileTypes: true }).flatMap((entry) => {
    const relative = folder === "" ? entry.name : `${folder}/${entry.name}`;
    return entry.isDirectory() ? walk(root, relative) : [relative];
  });
}

/** A glob with `*`, `**` and `?`, the forms the Studio's file picker sends. */
function globToRegExp(pattern: string): RegExp {
  const source = pattern.replace(/[.+^${}()|[\]\\]/gu, "\\$&").replace(/\*\*\/?/gu, "\u0000").replace(/\*/gu, "[^/]*").replace(/\?/gu, "[^/]").replace(/\u0000/gu, "(?:.*/)?");
  return new RegExp(`^${source}$`, "iu");
}

/** Inside `base`, the file at `relative`, or undefined when it is not a file of `base`. */
function fileUnder(base: string, relative: string): Buffer | undefined {
  const full = path.resolve(base, relative);
  if (!full.startsWith(`${path.resolve(base)}${path.sep}`) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return undefined;
  return fs.readFileSync(full);
}

/** A local server for the capture page, the web host and the files of one version of the specification. */
export async function startCaptureServer(version: string): Promise<{ origin: string; stop(): Promise<void> }> {
  const project = path.join(CFM_ROOT, version);
  return startHostServer((url, response) => {
    const send = (body: Buffer | string | undefined, type: string): boolean => {
      if (body === undefined) response.writeHead(404).end();
      else response.writeHead(200, { "content-type": type }).end(body);
      return true;
    };
    if (url.pathname === "/") return send(PAGE, "text/html");
    if (url.pathname.startsWith("/project/")) {
      const name = decodeURIComponent(url.pathname.slice("/project/".length));
      return send(fileUnder(project, name), contentType(name));
    }
    if (url.pathname.startsWith("/read/")) {
      const body = fileUnder(project, decodeURIComponent(url.pathname.slice("/read/".length)));
      if (body === undefined) response.writeHead(204).end();
      else response.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end(body);
      return true;
    }
    if (url.pathname === "/list") {
      const dir = url.searchParams.get("dir") ?? "";
      const here = path.resolve(project, dir);
      if (!here.startsWith(path.resolve(project)) || !fs.existsSync(here)) { response.writeHead(204).end(); return true; }
      return send(JSON.stringify(fs.readdirSync(here, { withFileTypes: true }).map((entry) => ({ name: entry.name, type: entry.isDirectory() ? "directory" : "file" }))), "application/json");
    }
    if (url.pathname === "/find") {
      const matcher = globToRegExp(url.searchParams.get("pattern") ?? "*");
      const limit = Number(url.searchParams.get("limit") ?? "50");
      return send(JSON.stringify(walk(project).filter((file) => matcher.test(file)).slice(0, limit)), "application/json");
    }
    return false;
  });
}

/** What the display test of an example found wrong on the page: the first problem fails, naming the example. */
function fail(example: CfmExample, what: string): never {
  throw new Error(`example ${example.number}: ${what}`);
}

/** Waits for the frame to hold a finished page: the content is there, every diagram is drawn, every picture has loaded. */
export async function waitUntilShown(frame: Frame, example: CfmExample): Promise<void> {
  await frame.waitForSelector("#sphinx-myst-preview-content", { timeout: CAPTURE_TIMEOUT_MS });
  const state = await frame.waitForFunction(() => {
    const diagrams = [...document.querySelectorAll(".myst-diagram")];
    const states = diagrams.map((diagram) => diagram.getAttribute("data-render-state"));
    if (states.some((value) => value === "error" || value === "unavailable")) return `diagram:${states.join(",")}`;
    const images = [...document.querySelectorAll("img")] as HTMLImageElement[];
    if (!images.every((image) => image.complete)) return "";
    const broken = images.find((image) => image.naturalWidth === 0);
    if (broken) return `image:${broken.getAttribute("src") ?? ""}`;
    return states.every((value) => value === "rendered") ? "ok" : "";
  }, undefined, { timeout: CAPTURE_TIMEOUT_MS }).then((handle) => handle.jsonValue());
  if (state.startsWith("diagram:")) fail(example, `a diagram could not be drawn (states: ${state.slice("diagram:".length)})`);
  if (state.startsWith("image:")) fail(example, `an image is broken (it has no width once loaded): ${state.slice("image:".length)}`);
  await frame.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

/**
 * The two console messages the Studio's own page raises on every web host page or diagram, which no example is the
 * subject of: the sandboxed frame forbids `unload` handlers, and a diagram engine sets an inline style under the
 * frame's nonce-only style policy (the diagram is drawn nonetheless; only the Diagrams examples and those that hold
 * a Mermaid or PlantUML diagram may raise it).
 * Reported as open points of the change, not as the example's fault. Anything else fails the example.
 */
function isHostNoise(example: CfmExample, text: string): boolean {
  return text.includes("Permissions policy violation: unload is not allowed")
    || ((example.module === "Diagrams" || /```(?:mermaid|plantuml)/u.test(example.markdown)) && text.includes("Applying inline style violates the following Content Security Policy directive 'style-src"));
}

/** An example opened in the Studio page: the page, its frame, what the page complained about, and how to close it. */
export interface OpenedExample {
  page: Page;
  frame: Frame;
  /** The errors, warnings and failed requests the page raised since it opened. */
  complaints: string[];
  close(): Promise<void>;
}

/** Opens the Studio on the text of an example in a fresh context, and returns the page and the frame, once shown. */
export async function openExample(browser: Browser, origin: string, example: CfmExample): Promise<OpenedExample> {
  const context = await browser.newContext({ viewport: { width: CAPTURE_WIDTH, height: 1400 }, deviceScaleFactor: 1, timezoneId: "UTC", locale: "en-US" });
  const page = await context.newPage();
  const complaints: string[] = [];
  page.on("console", (message) => { if ((message.type() === "error" || message.type() === "warning") && !isHostNoise(example, message.text())) complaints.push(`console ${message.type()}: ${message.text()}`); });
  page.on("pageerror", (error) => complaints.push(`page error: ${error.message}`));
  page.on("requestfailed", (request) => complaints.push(`request failed: ${request.url()}`));
  page.on("response", (response) => { if (response.status() >= 400) complaints.push(`HTTP ${response.status()}: ${response.url()}`); });
  try {
    await page.goto(`${origin}/`);
    await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, undefined, { timeout: CAPTURE_TIMEOUT_MS });
    await page.evaluate((config) => (window as unknown as { __start(value: unknown): Promise<void> }).__start(config), { text: exampleDocument(example), mode: "limited" });
    const handle = await page.waitForSelector("#studio iframe", { timeout: CAPTURE_TIMEOUT_MS });
    const frame = await handle.contentFrame();
    if (!frame) fail(example, "the Studio frame has no content");
    await waitUntilShown(frame, example);
    return { page, frame, complaints, close: () => context.close() };
  } catch (error) {
    await context.close();
    if (error instanceof Error && error.message.startsWith(`example ${example.number}:`)) throw error;
    throw new Error(`example ${example.number}: the page is not ready: ${error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error)}`);
  }
}

/** The element that marks a thread in the page: its highlight, its frame or its badge. */
const markOf = (id: string): string => `[data-okf-comment-thread="${id}"], [data-okf-comment-badge="${id}"]`;
/** The highlight of a thread on the element the stated result names. */
const targetOf = (id: string, on: string): string => `${on}[data-okf-comment-thread="${id}"]`;
/** The frames of an image thread. */
const framesOf = (id: string): string => `[data-okf-comment-frame="true"][data-okf-comment-thread="${id}"]`;
/** The highlight of a thread over the element of a drawn diagram: its badge beside the diagram is none. */
const elementOf = (id: string): string => `[data-okf-comment-element][data-okf-comment-thread="${id}"]`;

/**
 * Waits for the highlights, targets and frames of the stated threads: the page gets its threads in a later message
 * than its content, so a shown page may not hold them yet. What is still missing after the bound is for the checks
 * of {@link checkDisplayed} to name.
 */
async function waitForThreads(frame: Frame, threads: CfmDisplayExpectation["threads"]): Promise<void> {
  const wanted = threads.map((thread) => ({
    marks: [markOf(thread.id), ...(thread.on === undefined ? [] : [targetOf(thread.id, thread.on)]), ...(thread.element ? [elementOf(thread.id)] : [])],
    framed: framesOf(thread.id),
    frames: thread.frames,
  }));
  await frame.waitForFunction((list) => list.every(({ marks, framed, frames }) =>
    marks.every((mark) => document.querySelector(mark) !== null)
    && (frames === undefined || document.querySelectorAll(framed).length === frames)),
  wanted, { timeout: CAPTURE_TIMEOUT_MS }).catch((error: unknown) => {
    if (!(error instanceof errors.TimeoutError)) throw error;
  });
}

/**
 * Checks what the page shows for an example against its stated result, and opens its first thread so that the
 * highlight and the messages are in the picture. Fails, naming the example, when a thread has no highlight or
 * does not open, an image thread draws another number of frames than stated, the Cream theme is not the one
 * shown, or the page shows a warning or an error that is not the example's subject.
 */
export async function checkDisplayed(opened: OpenedExample, example: CfmExample, want: CfmDisplayExpectation | undefined): Promise<void> {
  const { frame } = opened;
  const finish = (): void => {
    if (opened.complaints.length > 0) fail(example, `the page raised what is not the example's subject: ${opened.complaints.join("; ")}`);
  };
  if (!want) fail(example, "it has no stated result to check its display against");
  const mode = await frame.getAttribute("[data-sphinx-preview-theme-toggle]", "data-theme-mode", { timeout: CAPTURE_TIMEOUT_MS });
  if (mode !== "cream") fail(example, `the page is not in the Cream theme (theme mode: ${mode})`);
  const status = await frame.getAttribute("[data-sphinx-preview-status]", "data-sphinx-preview-status", { timeout: CAPTURE_TIMEOUT_MS });
  if (status !== "success") fail(example, `the page does not report that it is ready (status: ${status})`);
  const unexpected = await frame.evaluate((allowed) => [
    ...[...document.querySelectorAll("[data-sphinx-preview-diagnostics] li")]
      .filter((item) => !allowed.includes(item.getAttribute("data-sphinx-preview-diagnostic-code") ?? ""))
      .map((item) => `warning: ${item.textContent ?? ""}`),
    ...[...document.querySelectorAll(".myst-unresolved")].map((item) => `unresolved: ${item.textContent ?? ""}`),
  ], want.diagnostics);
  if (unexpected.length > 0) fail(example, `the page shows what is not the example's subject: ${unexpected.join("; ")}`);

  if (want.kind === "thread" && want.threads.length > 0) {
    await waitForThreads(frame, want.threads);
    for (const thread of want.threads) {
      if ((await frame.$$(markOf(thread.id))).length === 0) fail(example, `the thread ${thread.id} has no highlight on the page`);
      // A code block framed whole carries the highlight itself, and a click on it opens the thread.
      if (thread.on !== undefined && (await frame.$$(targetOf(thread.id, thread.on))).length === 0) {
        fail(example, `the thread ${thread.id} is not highlighted on its ${thread.on}, as the stated result says`);
      }
      if (thread.element && (await frame.$$(elementOf(thread.id))).length === 0) {
        fail(example, `the thread ${thread.id} has no highlight over its element of the diagram`);
      }
      if (thread.frames !== undefined) {
        const drawn = (await frame.$$(framesOf(thread.id))).length;
        if (drawn !== thread.frames) fail(example, `the page draws ${drawn} frames for the thread ${thread.id}, the stated result says ${thread.frames}`);
      }
    }
    const first = want.threads[0]!;
    const mark = first.element ? elementOf(first.id) : first.on ? targetOf(first.id, first.on) : markOf(first.id);
    await (await frame.$(mark))!.click();
    const popover = await frame.waitForSelector(`[data-okf-comment-popover="${first.id}"]`, { timeout: 5_000 }).catch(() => undefined);
    if (!popover) fail(example, `the thread ${first.id} does not open when its highlight is clicked`);
    if (first.first !== undefined && !((await popover.textContent()) ?? "").includes(first.first)) fail(example, `the open thread ${first.id} does not show its first message`);
  }
  finish();
}

/** The PNG of one example as the Studio shows it, with its first thread open, once its display has been checked. */
export async function captureExample(browser: Browser, origin: string, example: CfmExample, expectations: ReadonlyMap<number, CfmDisplayExpectation>): Promise<Buffer> {
  const opened = await openExample(browser, origin, example);
  try {
    await checkDisplayed(opened, example, expectations.get(example.number));
    const height = await opened.frame.evaluate(() => Math.ceil(Math.max(0, ...[...document.querySelectorAll("#sphinx-myst-preview-content > *:not([hidden]), [data-okf-comment-popover]")].map((element) => element.getBoundingClientRect().bottom + window.scrollY))));
    return await opened.page.screenshot({ clip: { x: 0, y: 0, width: CAPTURE_WIDTH, height: Math.min(Math.max(height + 24, 60), 1400) } });
  } finally {
    await opened.close();
  }
}

/** The pictures of all examples of a version, by example number; the first example that does not display as stated stops it. */
export async function captureExamples(browser: Browser, version: string, examples: readonly CfmExample[]): Promise<Map<number, Buffer>> {
  const expectations = readDisplayExpectations(version);
  const server = await startCaptureServer(version);
  try {
    const pictures = new Map<number, Buffer>();
    for (const example of examples) pictures.set(example.number, await captureExample(browser, server.origin, example, expectations));
    return pictures;
  } finally {
    await server.stop();
  }
}
