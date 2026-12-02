/**
 * Requirement test of the Excalidraw drawer in a real page: the document goes through the render
 * pipeline and the page builder (Content Security Policy included), the drawer is the shipped
 * bundle (`excalidrawBundleOptions()`), and headless Chromium draws the scenes. Nothing may be
 * fetched, no worker or WebAssembly may start, no policy violation may occur, and the bundled
 * fonts must apply inside the `data:` SVG image. Skipped, with a message, when no Chromium starts.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page, Request } from "playwright-core";

import { openPreviewPage } from "./chartPage";
import { CASCADIA, EXCALIFONT, sampleScene, textOnlyScene } from "./excalidrawScenes";

const SKIP = "no Chromium can start here (run `just dev` to install it)";

const fence = (scene: string): string => `\`\`\`excalidraw\n${scene}\n\`\`\`\n`;

const SPIES = `
  window.__spy = { workers: 0, wasm: 0, fetches: [], xhr: [] };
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
`;

interface Spied {
  readonly requests: Request[];
}

/** Installs the spies of the stop conditions on `page` before it loads. */
async function spyOn(page: Page, spied: Spied): Promise<void> {
  await page.addInitScript(SPIES);
  page.on("request", (request) => spied.requests.push(request));
}

const spy = (page: Page): Promise<{ workers: number; wasm: number; fetches: string[]; xhr: string[] }> =>
  page.evaluate(() => (window as unknown as { __spy: { workers: number; wasm: number; fetches: string[]; xhr: string[] } }).__spy);

const violationsOf = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);

const waitRendered = (page: Page, count: number): Promise<unknown> => page.waitForFunction(
  (expected) => document.querySelectorAll('.myst-excalidraw-diagram[data-render-state="rendered"]').length === expected, count, { timeout: 60_000 });

/** The decoded SVG text of every drawn picture, in document order. */
const drawnSvgs = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>(".myst-excalidraw-diagram > img")]
  .map((image) => decodeURIComponent(image.src.slice(image.src.indexOf(",") + 1))));

const FILE_SCENE = sampleScene([{ text: "From a file", fontFamily: CASCADIA }]);

const DOCUMENT = [
  "# Drawings",
  "",
  "A fence:",
  "",
  fence(sampleScene([{ text: "Hello Studio", fontFamily: EXCALIFONT }, { text: "code font", fontFamily: CASCADIA }])),
  "A file:",
  "",
  "```{excalidraw} drawings/a.excalidraw",
  "```",
  "",
].join("\n");

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S2
test("an Excalidraw fence and file are drawn under the page's policy with nothing fetched and no worker or WebAssembly", async (t) => {
  const spied: Spied = { requests: [] };
  const opened = await openPreviewPage(DOCUMENT, { "drawings/a.excalidraw": FILE_SCENE }, "light", "cream", "excalidraw", {
    pageRuntime: true,
    beforeLoad: (page) => spyOn(page, spied),
  });
  if (!opened) {
    t.skip(SKIP);
    return;
  }
  try {
    const { page, csp, problems } = opened;
    assert.match(csp, /script-src [^;]*'nonce-/u);
    assert.doesNotMatch(csp, /unsafe-eval|unsafe-inline|wasm-unsafe-eval/u, "the policy keeps no eval and no WebAssembly");
    assert.match(csp, /worker-src 'none'/u);
    assert.match(csp, /connect-src 'none'/u);

    await waitRendered(page, 2);
    const svgs = await drawnSvgs(page);
    assert.equal(svgs.length, 2);
    for (const svg of svgs) {
      assert.match(svg, /^<svg /u, "a complete SVG document");
      assert.match(svg, /<style class="style-fonts">@font-face/u, "the fonts are written into the style element");
      assert.match(svg, /src:url\(data:font\/woff2;base64,/u, "every font file is a data: URL");
      assert.doesNotMatch(svg.replace(/ xmlns(?::\w+)?="[^"]*"/gu, "").replace(/<!--[\s\S]*?-->/gu, ""), /https?:|esm\.sh|url\((?!data:|#)/u, "no reference outside the picture");
    }
    assert.match(svgs[0]!, /font-family:"Excalifont"/u);
    assert.match(svgs[0]!, /font-family:"Cascadia"/u);
    assert.doesNotMatch(svgs[0]!, /font-family:"Nunito"|font-family:"Virgil"/u, "only the families the scene uses are embedded");
    assert.match(svgs[1]!, /font-family:"Cascadia"/u);
    assert.doesNotMatch(svgs[1]!, /font-family:"Excalifont"/u);

    assert.deepEqual(await violationsOf(page), [], "no Content Security Policy violation");
    assert.deepEqual(problems, [], "no console error and no uncaught exception");
    const seen = await spy(page);
    assert.equal(seen.workers, 0, "no Worker started");
    assert.equal(seen.wasm, 0, "no WebAssembly module compiled or instantiated");
    assert.deepEqual(seen.fetches, [], "no fetch");
    assert.deepEqual(seen.xhr, [], "no XMLHttpRequest");
    const outside = spied.requests
      .filter((request) => !request.url().startsWith("data:"))
      .filter((request) => !/\.(?:html|js|css)$/u.test(new URL(request.url()).pathname))
      .map((request) => `${request.resourceType()} ${request.url()}`);
    assert.deepEqual(outside, [], "the page requested nothing but its own document and scripts");

    // The control: the page really refuses a Worker and eval, and the spies see the attempts.
    await page.evaluate(() => { setTimeout("window.__evalRan = true", 0); }); // nosemgrep: js-string-timer -- the control of this test: the page's Content Security Policy refuses eval
    await page.waitForFunction(() => (window as unknown as { __violations: string[] }).__violations.length > 0, undefined, { timeout: 5_000 });
    assert.match((await violationsOf(page))[0]!, /^script-src/u);
  } finally {
    await opened.close();
  }
});

/** The pixels of `svg` shown as an image of the page, as PNG bytes. */
async function pixelsOf(page: Page, svg: string): Promise<Buffer> {
  const handle = await page.evaluateHandle((text) => {
    const image = document.createElement("img");
    image.id = "pixel-probe";
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    document.body.append(image);
    return image.decode().then(() => image);
  }, svg);
  const element = handle.asElement()!;
  const bytes = await element.screenshot();
  await element.evaluate((node) => node.remove());
  return bytes;
}

const withoutFonts = (svg: string): string => svg.replace(/(<style class="style-fonts">)[\s\S]*?(<\/style>)/u, "$1$2");

// @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
test("the bundled fonts apply inside the data: SVG image: the same scene without its font rules looks different", async (t) => {
  const document = [fence(textOnlyScene(EXCALIFONT)), fence(textOnlyScene(CASCADIA))].join("\n");
  const opened = await openPreviewPage(document, {}, "light", "cream", "excalidraw", { pageRuntime: true });
  if (!opened) {
    t.skip(SKIP);
    return;
  }
  try {
    const { page } = opened;
    await waitRendered(page, 2);
    const [excalifont, cascadia] = await drawnSvgs(page);
    assert.match(excalifont!, /font-family:"Excalifont"/u);
    assert.match(cascadia!, /font-family:"Cascadia"/u);
    const shownExcalifont = await pixelsOf(page, excalifont!);
    const shownCascadia = await pixelsOf(page, cascadia!);
    assert.notDeepEqual(shownExcalifont, await pixelsOf(page, withoutFonts(excalifont!)), "Excalifont is drawn from its bundled file");
    assert.notDeepEqual(shownCascadia, await pixelsOf(page, withoutFonts(cascadia!)), "Cascadia is drawn from its bundled file");
    assert.notDeepEqual(shownExcalifont, shownCascadia, "the two families look different");
    assert.deepEqual(await violationsOf(page), [], "no Content Security Policy violation");
  } finally {
    await opened.close();
  }
});
