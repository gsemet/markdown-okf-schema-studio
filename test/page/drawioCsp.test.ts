/**
 * Step 0 of the draw.io kind, as a requirement test: the shipped drawer bundle (the prologue, the two
 * vendored viewer files and the drawer, built by `scripts/drawio-bundle.mjs`) runs in a real page
 * under the page's real Content Security Policy, next to the page runtime. Nothing may be requested,
 * no worker, WebAssembly or string code may run, no script, link or style element may be added, the
 * drawing must be inert, the bundle must stay within its size, and the theme of the drawing must
 * show in pixels. Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page, Request } from "playwright-core";

import { builtDrawioDrawer, builtExcalidrawDrawer, openPreviewPage, type ChartPage } from "./chartPage";
import {
  COMPRESSED_FILE, EMPTY_PAGE_FILE, HOSTILE_FILE, LABELS_FILE, MATH_FILE, PAGES_FILE, REMOTE_IMAGE_FILE, STYLED_LABELS_FILE,
  THEME_AUTO_FILE, THEME_NONE_FILE, THEME_SIMPLE_FILE, TWO_BOXES, file, model, page as pageOf, stencilStyle, vertex,
} from "./drawioScenes";
import { colourAt, countPixels, inkBox, luminance, readPng, sameColour } from "./pngPixels";

const SKIP = "no Chromium can start here (run `just dev` to install it)";
const MAX_BUNDLE_BYTES = 10 * 1024 * 1024;
const CREAM = "#f5efe0";
const DARK = "#1f1f1f";

/** Spies that run before the page, on the things the policy and the design forbid. */
const SPIES = `
  window.__spy = { workers: 0, wasm: 0, fetches: [], xhr: [], evals: 0, functions: 0, serviceWorkers: 0, added: [] };
  const OriginalWorker = window.Worker;
  window.Worker = function (...args) { window.__spy.workers += 1; return new OriginalWorker(...args); };
  for (const name of ["instantiate", "compile", "instantiateStreaming", "compileStreaming"]) {
    const original = WebAssembly[name];
    WebAssembly[name] = function (...args) { window.__spy.wasm += 1; return original.apply(this, args); };
  }
  const OriginalModule = WebAssembly.Module;
  WebAssembly.Module = function (...args) { window.__spy.wasm += 1; return new OriginalModule(...args); };
  const originalFetch = window.fetch;
  window.fetch = function (input, ...rest) { window.__spy.fetches.push(String(input && input.url || input)); return originalFetch.call(this, input, ...rest); };
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) { window.__spy.xhr.push(String(url)); return originalOpen.call(this, method, url, ...rest); };
  // Counted only while the bundle loads or draws: the test's own evaluations run through eval too.
  const originalEval = window.eval;
  window.eval = function (...args) { if (window.__counting) window.__spy.evals += 1; return originalEval.apply(this, args); };
  window.Function = new Proxy(window.Function, {
    construct(target, args, newTarget) { if (window.__counting) window.__spy.functions += 1; return Reflect.construct(target, args, newTarget); },
    apply(target, self, args) { if (window.__counting) window.__spy.functions += 1; return Reflect.apply(target, self, args); },
  });
  if (navigator.serviceWorker) {
    const originalRegister = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = (...args) => { window.__spy.serviceWorkers += 1; return originalRegister(...args); };
  }
  window.__observer = new MutationObserver((records) => {
    for (const record of records) for (const node of record.addedNodes) {
      const names = ["SCRIPT", "LINK", "STYLE"];
      if (names.includes(node.nodeName) && node.id !== "drawio-bundle" && node.id !== "excalidraw-bundle") window.__spy.added.push(node.nodeName + " " + (node.src || node.href || ""));
      if (node.querySelectorAll) for (const inner of node.querySelectorAll("script, link, style")) window.__spy.added.push(inner.nodeName + " " + (inner.src || inner.href || ""));
    }
  });
  window.__observer.observe(document, { childList: true, subtree: true });
`;

interface Spy {
  readonly workers: number; readonly wasm: number; readonly fetches: string[]; readonly xhr: string[];
  readonly evals: number; readonly functions: number; readonly serviceWorkers: number; readonly added: string[];
}

interface Opened {
  readonly opened: ChartPage;
  readonly requests: Request[];
  readonly bundleBytes: number;
  /** Milliseconds the page took to run the bundle's script. */
  readonly loadMs: number;
  /** The window names the bundle added, and those it overwrote. */
  readonly addedNames: string[];
  readonly overwritten: string[];
}

const DOCUMENT = "# Draw.io\n\nA page with the page runtime and a chart runtime, and nothing to draw.\n";

/**
 * Opens the page of the preview (with the page runtime), loads the Excalidraw drawer next to it,
 * records the window, then loads the draw.io bundle as the page does: a script carrying the nonce.
 */
async function openWithDrawio(): Promise<Opened | undefined> {
  const requests: Request[] = [];
  const opened = await openPreviewPage(DOCUMENT, {}, "light", "cream", "vega", {
    pageRuntime: true,
    beforeLoad: async (page) => {
      await page.addInitScript(SPIES);
      page.on("request", (request) => requests.push(request));
    },
  });
  if (!opened) return undefined;
  try {
    const { page } = opened;
    const nonce = await page.evaluate(() => document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce ?? "");
    assert.notEqual(nonce, "", "the page has a nonce");
    const excalidraw = await builtExcalidrawDrawer();
    await page.evaluate(({ text, nonce: value }) => {
      const script = document.createElement("script");
      script.id = "excalidraw-bundle";
      script.nonce = value;
      script.textContent = text;
      document.head.append(script);
    }, { text: excalidraw, nonce });
    await page.evaluate(() => {
      // The page runtime takes the drawers over and keeps none: this keeps a copy for the test.
      const list = ((window as unknown as { studioDiagramDrawers?: unknown[] }).studioDiagramDrawers ??= []);
      const push = list.push;
      list.push = function (...drawers: unknown[]): number {
        ((window as unknown as { __drawers?: unknown[] }).__drawers ??= []).push(...drawers);
        return push.apply(this, drawers);
      };
      const before = new Map<string, unknown>();
      for (const name of Object.getOwnPropertyNames(window)) {
        try { before.set(name, (window as unknown as Record<string, unknown>)[name]); } catch { before.set(name, undefined); }
      }
      (window as unknown as { __before: Map<string, unknown> }).__before = before;
      (window as unknown as { __spy: { added: string[] } }).__spy.added.length = 0;
    });
    const bundle = await builtDrawioDrawer();
    const loadMs = await page.evaluate(({ text, nonce: value }) => {
      (window as unknown as { __counting: boolean }).__counting = true;
      const started = performance.now();
      const script = document.createElement("script");
      script.id = "drawio-bundle";
      script.nonce = value;
      script.textContent = text;
      document.head.append(script);
      const elapsed = performance.now() - started;
      (window as unknown as { __counting: boolean }).__counting = false;
      return elapsed;
    }, { text: bundle.toString("utf8"), nonce });
    const names = await page.evaluate(() => {
      const before = (window as unknown as { __before: Map<string, unknown> }).__before;
      const added: string[] = [];
      const overwritten: string[] = [];
      for (const name of Object.getOwnPropertyNames(window)) {
        if (!before.has(name)) { added.push(name); continue; }
        let now: unknown;
        try { now = (window as unknown as Record<string, unknown>)[name]; } catch { continue; }
        if (now !== before.get(name) && !(Number.isNaN(now) && Number.isNaN(before.get(name)))) overwritten.push(name);
      }
      return { added, overwritten };
    });
    return { opened, requests, bundleBytes: bundle.length, loadMs, addedNames: names.added, overwritten: names.overwritten };
  } catch (error) {
    await opened.close();
    throw error;
  }
}

/** Draws `source` with the drawer the bundle registered. */
const draw = (page: Page, source: string, dark = false, options: Record<string, string> = {}): Promise<string> =>
  page.evaluate(({ text, isDark, drawOptions }) => {
    const drawers = (window as unknown as { __drawers?: Array<{ kind: string; draw(source: string, options: unknown): Promise<string> }> }).__drawers ?? [];
    const drawer = drawers.find((candidate) => candidate.kind === "drawio");
    if (!drawer) throw new Error("no drawio drawer registered");
    const counting = window as unknown as { __counting: boolean };
    counting.__counting = true;
    return drawer.draw(text, { dark: isDark, options: drawOptions }).finally(() => { counting.__counting = false; });
  }, { text: source, isDark: dark, drawOptions: options });

/** The first line of the error a draw rejects with, undefined when it draws. */
const drawError = async (page: Page, source: string, options: Record<string, string> = {}): Promise<string | undefined> => {
  try {
    await draw(page, source, false, options);
    return undefined;
  } catch (error) {
    return (error as Error).message.split(/\r?\n/u)[0]!.replace(/^page\.evaluate: Error: /u, "");
  }
};

const spyOf = (page: Page): Promise<Spy> => page.evaluate(() => (window as unknown as { __spy: Spy }).__spy);
const violationsOf = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);

/** The `d` attribute of every path of an SVG text, joined: the outline of the drawn shapes. */
const outlines = (svg: string): string => [...svg.matchAll(/ d="([^"]*)"/gu)].map((match) => match[1]).join("|");

const PAGE_NAMES = ["Overview", "Flow", "Network"];

const oneShape = (name: string, style: string, width = 120, height = 60): string => file(pageOf(name, model(vertex("u", "Shape", style, 40, 40, width, height))));

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S1
test("step 0: the draw.io viewer draws the fixtures under the page's policy, requests nothing and runs nothing", async (t) => {
  const loaded = await openWithDrawio();
  if (!loaded) {
    t.skip(SKIP);
    return;
  }
  try {
    const { opened, requests } = loaded;
    const { page, csp, problems } = opened;
    assert.match(csp, /script-src [^;]*'nonce-/u);
    assert.doesNotMatch(csp, /unsafe-eval|unsafe-inline|wasm-unsafe-eval/u, "the policy keeps no eval and no WebAssembly");
    assert.match(csp, /worker-src 'none'/u);
    assert.match(csp, /connect-src 'none'/u);

    // Check 5: the size (the facts of checks 5 and 6 and the load time are printed below).
    assert.ok(loaded.bundleBytes <= MAX_BUNDLE_BYTES, `the bundle is ${loaded.bundleBytes} bytes, at most ${MAX_BUNDLE_BYTES}`);

    // Check 2: a drawing for each page, the stencil shapes from the bundled stencils.
    const started = Date.now();
    const pages: string[] = [];
    for (const name of PAGE_NAMES) pages.push(await draw(page, PAGES_FILE, false, { page: name }));
    const firstDrawMs = Date.now() - started;
    for (const svg of pages) assert.match(svg, /^<svg /u, "a complete SVG document");
    assert.notEqual(pages[0], pages[1]);
    assert.notEqual(pages[1], pages[2]);
    const flowStencil = await draw(page, oneShape("F", stencilStyle("flowchart.decision")));
    const flowUnknown = await draw(page, oneShape("F", stencilStyle("flowchart.not_a_shape_of_the_set")));
    assert.notEqual(outlines(flowStencil), outlines(flowUnknown), "the Flowchart stencil is drawn, not the fallback rectangle");
    const ciscoKnown = await draw(page, oneShape("N", "shape=mxgraph.cisco.routers.router;html=1;", 78, 53));
    const ciscoUnknown = await draw(page, oneShape("N", "shape=mxgraph.cisco.routers.no_such_router;html=1;", 78, 53));
    assert.notEqual(outlines(ciscoKnown), outlines(ciscoUnknown), "the Cisco stencil is drawn");
    const awsKnown = await draw(page, oneShape("N", "shape=mxgraph.aws4.lambda_function;html=1;", 78, 78));
    const awsUnknown = await draw(page, oneShape("N", "shape=mxgraph.aws4.no_such_function;html=1;", 78, 78));
    assert.notEqual(outlines(awsKnown), outlines(awsUnknown), "the AWS stencil is drawn");
    const compressed = await draw(page, COMPRESSED_FILE);
    assert.match(compressed, /^<svg /u);
    assert.equal(outlines(compressed), outlines(await draw(page, file(pageOf("Compressed", TWO_BOXES)))), "the compressed page is the page");

    // Check 3: inert content.
    const hostile = await draw(page, HOSTILE_FILE);
    assert.equal(await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss), undefined, "no hostile label ran");
    assert.doesNotMatch(hostile, /<script/iu, "no script element in the drawing");
    assert.doesNotMatch(hostile, /\son[a-z]+\s*=/iu, "no on* attribute in the drawing");
    assert.doesNotMatch(hostile, /javascript:/iu, "no javascript: URL in the drawing");

    // Check 4: degraded, not failed.
    const math = await draw(page, MATH_FILE);
    assert.match(math, /\$\$x\^2\$\$/u, "the math label draws as its LaTeX text");
    const labels = await draw(page, LABELS_FILE);
    assert.match(labels, /^<svg /u);
    assert.match(labels, /Bold/u);
    assert.match(labels, /Web font/u);
    const styled = await draw(page, STYLED_LABELS_FILE);
    assert.match(styled, /color: rgb\(204, 0, 0\)/u, "the inline style of a label survives");
    assert.match(styled, /font-size: 20px/u, "the inline style survives next to an event attribute");
    assert.match(styled, /Red text/u);
    assert.doesNotMatch(styled, /example\.org|onclick/u, "no remote label image and no event attribute in the drawing");
    assert.equal(await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss), undefined, "no label event ran");
    const images = await draw(page, REMOTE_IMAGE_FILE);
    assert.match(images, /data:image\/png/u, "the data: image draws");
    assert.doesNotMatch(images, /example\.org/u, "the remote image is absent");

    // Check 1: nothing requested, nothing run, nothing added.
    assert.deepEqual(await violationsOf(page), [], "no Content Security Policy violation");
    assert.deepEqual(problems, [], "no console error and no uncaught exception");
    const seen = await spyOf(page);
    assert.equal(seen.workers, 0, "no Worker started");
    assert.equal(seen.wasm, 0, "no WebAssembly module compiled or instantiated");
    assert.deepEqual(seen.fetches, [], "no fetch");
    assert.deepEqual(seen.xhr, [], "no XMLHttpRequest");
    assert.equal(seen.evals, 0, "no eval call");
    assert.equal(seen.functions, 0, "no Function call");
    assert.equal(seen.serviceWorkers, 0, "no service worker registered");
    assert.deepEqual(seen.added, [], "no script, link or style element added to the page document");
    const outside = requests
      .filter((request) => !request.url().startsWith("data:"))
      .filter((request) => !/\.(?:html|js|css)$/u.test(new URL(request.url()).pathname))
      .map((request) => `${request.resourceType()} ${request.url()}`);
    assert.deepEqual(outside, [], "the page requested nothing but its own document and scripts");
    assert.deepEqual(requests.filter((request) => /^https?:/u.test(request.url())).map((request) => request.url()), [], "no request to the network");

    // The control: this page really refuses code built from a string, and the detector sees it.
    await page.evaluate(() => { setTimeout("window.__evalRan = true", 0); }); // nosemgrep: js-string-timer -- the control of this test: the page's Content Security Policy refuses it
    await page.waitForFunction(() => (window as unknown as { __violations: string[] }).__violations.length > 0, undefined, { timeout: 5_000 });
    assert.equal(await page.evaluate(() => (window as unknown as { __evalRan?: boolean }).__evalRan), undefined);
    assert.match((await violationsOf(page))[0]!, /^script-src/u);

    // The measured facts, for the report.
    process.stderr.write(`drawio step 0 facts: bundle ${loaded.bundleBytes} bytes, script load ${loaded.loadMs.toFixed(0)} ms, three pages drawn in ${firstDrawMs} ms, window names added: ${loaded.addedNames.length}${process.env["DRAWIO_FACTS_NAMES"] ? `: ${loaded.addedNames.join(", ")}` : ""}\n`);
  } finally {
    await loaded.opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-139#S1
test("step 0: the names the bundle adds to the window overwrite none the page runtime or another bundle defined", async (t) => {
  const loaded = await openWithDrawio();
  if (!loaded) {
    t.skip(SKIP);
    return;
  }
  try {
    assert.deepEqual(loaded.overwritten, [], "no earlier name changed");
    assert.equal(loaded.addedNames.includes("studioDiagramDrawers"), false, "the drawer list existed before (the page runtime made it)");
    assert.deepEqual(loaded.opened.problems, []);
  } finally {
    await loaded.opened.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
test("step 0: a page that is not there, a file that is not draw.io and an empty page are errors with their reason", async (t) => {
  const loaded = await openWithDrawio();
  if (!loaded) {
    t.skip(SKIP);
    return;
  }
  try {
    const { page } = loaded.opened;
    assert.equal(await drawError(page, PAGES_FILE, { page: "Missing" }), 'The draw.io file has no page "Missing". Its pages: Overview, Flow, Network.');
    assert.deepEqual(await violationsOf(page), [], "a missing page");
    assert.match(await draw(page, PAGES_FILE, false, { page: "2" }), /^<svg /u, "a 1-based number picks the page");
    assert.deepEqual(await violationsOf(page), [], "a page picked by number");
    assert.equal(await drawError(page, "<svg/>"), "Not a draw.io file: the root element is svg.");
    assert.match((await drawError(page, "<mxfile><diagram"))!, /^Not a draw\.io file: /u);
    assert.deepEqual(await violationsOf(page), [], "not a draw.io file");
    assert.match((await drawError(page, EMPTY_PAGE_FILE))!, /is empty/u);
    assert.deepEqual(await violationsOf(page), [], "an empty page");
  } finally {
    await loaded.opened.close();
  }
});

/** The pixels of `svg` shown as an image of the page on `background`, as PNG bytes. */
async function pixelsOf(page: Page, svg: string, background: string): Promise<Buffer> {
  const handle = await page.evaluateHandle(({ text, colour }) => {
    document.body.style.background = colour;
    const image = document.createElement("img");
    image.id = "pixel-probe";
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    image.style.display = "block";
    image.style.margin = "0";
    document.body.prepend(image);
    return image.decode().then(() => image);
  }, { text: svg, colour: background });
  const element = handle.asElement()!;
  const bytes = await element.screenshot();
  await element.evaluate((node) => node.remove());
  return bytes;
}

const hex = (value: string): { red: number; green: number; blue: number } => ({
  red: parseInt(value.slice(1, 3), 16), green: parseInt(value.slice(3, 5), 16), blue: parseInt(value.slice(5, 7), 16),
});

/**
 * Check 8: the theme route. The default box (left) has a default fill, stroke and text: in the dark
 * look of `auto` and `simple` they must be light strokes and text on a dark fill; `none` keeps the
 * author's black on a white panel.
 */
// @tests_req SwRS-MDOKFSTUDIO-DIAG-140#S1
test("step 0: the adaptive colours of a drawing show in pixels, dark and light (route A, color-scheme on the SVG)", async (t) => {
  const loaded = await openWithDrawio();
  if (!loaded) {
    t.skip(SKIP);
    return;
  }
  try {
    const { page } = loaded.opened;
    const darkBackground = hex(DARK);
    const facts: string[] = [];
    for (const [name, source] of [["auto", THEME_AUTO_FILE], ["simple", THEME_SIMPLE_FILE]] as const) {
      const darkSvg = await draw(page, source, true);
      const lightSvg = await draw(page, source, false);
      assert.notEqual(darkSvg, lightSvg, `${name}: the dark and the light drawings differ`);
      const onDark = readPng(await pixelsOf(page, darkSvg, DARK));
      const onCream = readPng(await pixelsOf(page, lightSvg, CREAM));
      const darkBox = inkBox(onDark, darkBackground)!;
      assert.ok(darkBox, `${name}: the dark drawing shows ink on the dark page`);
      const left = { ...darkBox, right: darkBox.left + Math.floor((darkBox.right - darkBox.left) / 3) };
      const lightInk = countPixels(onDark, (colour) => luminance(colour) > 0.5, left);
      const darkInk = countPixels(onDark, (colour) => luminance(colour) < 0.05, left);
      const total = (left.right - left.left + 1) * (left.bottom - left.top + 1);
      assert.ok(lightInk > 30, `${name}: light strokes and text in the dark look (${lightInk} light pixels)`);
      assert.ok(lightInk < total / 2, `${name}: the default fill is not white in the dark look (${lightInk} of ${total} pixels are light)`);
      assert.ok(darkInk > total / 4, `${name}: the default fill is dark in the dark look (${darkInk} of ${total})`);
      const creamBox = inkBox(onCream, hex(CREAM))!;
      const creamLeft = { ...creamBox, right: creamBox.left + Math.floor((creamBox.right - creamBox.left) / 3) };
      assert.ok(countPixels(onCream, (colour) => luminance(colour) < 0.2, creamLeft) > 30, `${name}: dark strokes and text in the light look`);
      facts.push(`${name}: dark look ${lightInk} light / ${darkInk} dark of ${total}`);
    }

    // The explicit colours stay the author's in both looks (the blue fill).
    const explicit = readPng(await pixelsOf(page, await draw(page, THEME_AUTO_FILE, true), DARK));
    const blueish = countPixels(explicit, (colour) => colour.blue > colour.red + 20 && luminance(colour) > 0.01);
    assert.ok(blueish > 200, `the explicit blue fill is drawn in the dark look (${blueish} pixels)`);

    // `none`: the author's colours on the light panel, which covers the picture.
    const noneDark = await draw(page, THEME_NONE_FILE, true);
    const noneLight = await draw(page, THEME_NONE_FILE, false);
    const panel = /<rect [^>]*fill="#ffffff"[^>]*>/u.exec(noneDark);
    assert.ok(panel, "a light panel in the dark look of a drawing without adaptive colours");
    assert.notEqual(noneLight, noneDark, "the light look has no panel");
    const viewBox = /viewBox="([^"]*)"/u.exec(noneDark)![1]!.split(/\s+/u).map(Number);
    const panelBox = ["x", "y", "width", "height"].map((attribute) => Number(new RegExp(` ${attribute}="([^"]*)"`, "u").exec(panel[0])![1]));
    assert.deepEqual(panelBox, viewBox, "the panel covers the whole viewBox");
    const shown = readPng(await pixelsOf(page, noneDark, DARK));
    assert.ok(sameColour(colourAt(shown, 1, 1), hex("#ffffff"), 4), "the corner of the picture is the white panel on the dark page");
    const ink = inkBox(shown, hex("#ffffff"), 40)!;
    const scale = shown.width / viewBox[2]!;
    const margin = ink.left / scale;
    assert.ok(Math.abs(margin - 8) <= 3, `the margin of the panel around the drawing is the getSvg border (8), measured ${margin.toFixed(1)}`);
    assert.ok(countPixels(shown, (colour) => luminance(colour) < 0.1) > 30, "the author's dark strokes and text on the panel");
    process.stderr.write(`drawio step 0 theme route A facts: ${facts.join("; ")}; none: margin ${margin.toFixed(1)}\n`);
  } finally {
    await loaded.opened.close();
  }
});
