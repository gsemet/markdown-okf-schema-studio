/**
 * The shared part of the tests of the standalone page in a real sandboxed frame (Chromium): the page
 * the builder writes for a resolver in inline mode, filled by `assembleStandalonePage` with the asset
 * modules `esbuild.mjs` builds, in an `iframe sandbox="allow-scripts"` with a `srcdoc` (an opaque
 * origin) of a host page served over http that sends a content policy. The asset modules are built in
 * a temporary folder, so a test never reads a stale `out/embed/`. The temporary folders are removed
 * when the importing test file ends.
 */
import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before } from "node:test";

import type { Browser, Frame, Page } from "playwright-core";

import type { PageAssetName, PageAssets } from "../../src/core/preview/standalonePage";
import { FRAME_CHANNEL } from "../../src/core/protocol/framePage";
import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { TIMEOUT_MS } from "./chromiumPage";
import { TWO_BOXES } from "./drawioScenes";
import { sampleScene } from "./excalidrawScenes";
import { countPixels, luminance, readPng, type Colour } from "./pngPixels";
import { pageText } from "../../src/core/preview/pageParts";

const repositoryRoot = path.resolve(__dirname, "../../..");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "studio-standalone-frame-"));
after(() => fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5 }));

export const ENGINES = ["mermaid", "plantuml", "vega", "excalidraw", "drawio"] as const;
export type Engine = (typeof ENGINES)[number];
const NAMES = ["runtime", "styles", "katex", ...ENGINES] as const;

/** The asset modules `esbuild.mjs` builds, in a temporary folder that links to the sources. */
function buildAssets(): { assets: Record<string, string>; sizes: Array<{ name: string; bytes: number }> } {
  const directory = path.join(temporary, "build");
  fs.mkdirSync(directory);
  fs.symlinkSync(path.join(repositoryRoot, "src"), path.join(directory, "src"), "junction");
  execFileSync(process.execPath, [path.join(repositoryRoot, "esbuild.mjs")], { cwd: directory, stdio: "pipe", maxBuffer: 1 << 28 });
  fs.unlinkSync(path.join(directory, "src"));
  const assets: Record<string, string> = {};
  const sizes: Array<{ name: string; bytes: number }> = [];
  for (const name of [...NAMES, "render-worker"]) {
    const module = fs.readFileSync(path.join(directory, "out", "embed", "page", `${name}.js`), "utf8");
    const prefix = "export default ";
    assert.ok(module.startsWith(`${prefix}"`) && module.trimEnd().endsWith('";'), `${name}: the module is one default export of a string`);
    assets[name] = JSON.parse(module.slice(prefix.length, module.trimEnd().length - 1)) as string;
    sizes.push({ name, bytes: Buffer.byteLength(assets[name]!) });
  }
  return { assets, sizes };
}

let built: ReturnType<typeof buildAssets> | undefined;
/** The text of each asset module, and its size. */
export const builtAssets = (): ReturnType<typeof buildAssets> => (built ??= buildAssets());
export const assetTexts = (): Record<string, string> => builtAssets().assets;
// Built before the importing file's first test: the build takes minutes on a busy machine, and no test's limit is for it.
before(() => {
  builtAssets();
});
/** The assets a host provides, except the `omit`ted ones. */
export const lookup = (omit: readonly string[] = []): PageAssets => (name: PageAssetName) => (omit.includes(name) ? undefined : assetTexts()[name]);

export const fence = (language: string, body: string): string => `\`\`\`${language}\n${body}\n\`\`\`\n`;
export const FILLER = Array.from({ length: 80 }, (_, index) => `Line ${index} of the filler text that makes the page scroll.`).join("\n\n");
export const FENCES: Record<Engine, string> = {
  mermaid: fence("mermaid", "flowchart LR\n  A[Start] --> B[End]"),
  plantuml: fence("plantuml", "@startuml\nAlice -> Bob: Hello\n@enduml"),
  vega: fence("vega-lite", JSON.stringify({
    width: 200, height: 100, data: { values: [{ a: "A", b: 28 }, { a: "B", b: 55 }] }, mark: "bar",
    encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } },
  })),
  excalidraw: fence("excalidraw", sampleScene()),
  drawio: fence("drawio", TWO_BOXES),
};
/** A document of a title, a formula, a link and the figures of `engines`. */
export const documentOf = (engines: readonly Engine[]): string =>
  ["# Standalone", "", "A formula $a^2 + b^2$ and a [link](https://example.com/).", "", ...engines.map((engine) => FENCES[engine]), FILLER].join("\n");

const inlineAssets: AssetResolver = { cspSource: "", resourceUri: () => "", bundleUri: () => undefined, inlineBundles: true };

/** The identifiers every host message of the page carries. */
export const IDENTITY = { documentId: "file:///doc.md", revision: 1, requestId: 1 } as const;

/** What the host says of the page it builds: its theme kind (VS Code numbering) and the theme mode. */
export interface PageOptions {
  readonly themeKind?: number;
  readonly previewThemeMode?: "current" | "dark" | "white" | "cream";
}

/** The page the builder writes for the document, and its nonce. */
export async function builtPage(markdown: string, options: PageOptions = {}): Promise<{ html: string; nonce: string }> {
  const workspace = path.join(temporary, "workspace");
  fs.mkdirSync(workspace, { recursive: true });
  const documentPath = path.join(workspace, "doc.md");
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: workspace,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    plantUmlEngine: "builtin",
  });
  const context = {
    ...IDENTITY,
    activeSourceFile: documentPath,
    ...(options.themeKind === undefined ? {} : { themeKind: options.themeKind }),
    ...(options.previewThemeMode === undefined ? {} : { previewThemeMode: options.previewThemeMode }),
  };
  const page = await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, inlineAssets, context, workspace, undefined, undefined, [], "builtin");
  return { html: pageText(page), nonce: page.nonce };
}

/** The policy of a host page that embeds the frame: what the embedding host allows its frames. */
const HOST_POLICY = "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; font-src 'self' data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'";

const escapeAttribute = (text: string): string => text.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;");

/** What the sibling frame does when its parent asks: post a message to the page's frame, which is not its parent. */
const SIBLING = `<script>window.addEventListener("message", (event) => { parent.frames[0].postMessage(event.data, "*"); });</script>`;

/**
 * The host page: the frame, a script that records what the frame posts and posts what a test asks,
 * and, with `sibling`, a second frame of the same page that posts to the first one when asked.
 */
const hostPage = (srcdoc: string, sibling: boolean): string => `<!doctype html><html><head><meta charset="utf-8"><title>host</title></head><body>
<iframe id="frame" sandbox="allow-scripts" style="width:900px;height:700px;border:0" srcdoc="${escapeAttribute(srcdoc)}"></iframe>
${sibling ? `<iframe id="sibling" sandbox="allow-scripts" style="width:10px;height:10px;border:0" srcdoc="${escapeAttribute(SIBLING)}"></iframe>` : ""}
<script>
window.received = [];
window.addEventListener("message", (event) => {
  window.received.push({ fromFrame: event.source === document.getElementById("frame").contentWindow, data: event.data });
});
window.send = (message) => document.getElementById("frame").contentWindow.postMessage(message, "*");
window.sendFromSibling = (message) => document.getElementById("sibling").contentWindow.postMessage(message, "*");
</script></body></html>`;

interface Host {
  readonly url: string;
  /** The paths the server was asked for. */
  readonly requests: string[];
  close(): Promise<void>;
}

async function startHost(html: string): Promise<Host> {
  const requests: string[] = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url ?? "");
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": HOST_POLICY });
    response.end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/**
 * What a page of the VS Code webview logs as well, and which the standalone page does not add. The
 * style attributes and elements Mermaid and PlantUML set while they draw are policy violations (the
 * policy of both has the same `style-src`, which lists no `'unsafe-inline'`): a test of one of those
 * two engines allows them, no other test does. The one `unload` listener of the link checker
 * (`src/page/modules/linkNavigation.ts`) is not a policy of the page but a permissions policy of the
 * frame: Chromium refuses the listener in a frame, whatever the page draws.
 */
export const KNOWN = {
  style: [/Applying inline style violates the following Content Security Policy directive 'style-src /u, /securitypolicyviolation style-src-(attr|elem) inline$/u],
  unload: [/Permissions policy violation: unload is not allowed in this document/u],
} as const;

/**
 * The problems of a page that are not known ones. `style` is true for the tests of Mermaid and
 * PlantUML only, which draw with inline styles as they do in VS Code.
 */
export const unexpected = (problems: readonly string[], style = false): string[] =>
  problems.filter((problem) => ![...KNOWN.unload, ...(style ? KNOWN.style : [])].some((known) => known.test(problem)));

export interface Opened {
  readonly page: Page;
  readonly host: Host;
  /** The frame of the standalone page. */
  frame(): Frame;
  /** What went wrong: requests by URL, policy violations, console errors and page errors. */
  readonly problems: string[];
  /** The envelopes and messages the host page received. */
  received(): Promise<Array<{ fromFrame: boolean; data: any }>>;
  /** Posts a host message to the page from its parent. */
  send(message: unknown): Promise<void>;
  /** Posts a message to the page from a sibling frame of the host page (open it with `sibling`). */
  sendFromSibling(message: unknown): Promise<void>;
  close(): Promise<void>;
}

/** Opens the host page with the frame, and records every request and violation of the tab. */
export async function open(browser: Browser, srcdoc: string, options: { sibling?: boolean } = {}): Promise<Opened> {
  const host = await startHost(hostPage(srcdoc, options.sibling === true));
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  const problems: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`console ${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("request", (request) => {
    if (/^https?:|^file:|^ws:/u.test(request.url()) && request.url() !== host.url) problems.push(`request: ${request.url()}`);
  });
  await page.goto(host.url);
  return {
    page,
    host,
    frame: () => page.mainFrame().childFrames()[0]!,
    problems,
    received: () => page.evaluate(() => (window as unknown as { received: Array<{ fromFrame: boolean; data: any }> }).received),
    send: (message) => page.evaluate((value) => (window as unknown as { send(message: unknown): void }).send(value), message),
    sendFromSibling: (message) => page.evaluate((value) => (window as unknown as { sendFromSibling(message: unknown): void }).sendFromSibling(value), message),
    close: async () => { await page.close(); await host.close(); },
  };
}

/** Waits until the figure of an engine is in `state`. */
export const rendered = (frame: Frame, kind: string, state = "rendered"): Promise<unknown> => frame.waitForFunction(
  ({ wanted, selector }) => document.querySelector(`${selector}[data-render-state="${wanted}"]`) !== null,
  { wanted: state, selector: `.myst-${kind}-diagram` }, { timeout: 90_000 });

/** Waits until the host page has received an envelope that `matches`. */
export async function envelope(opened: Opened, matches: (data: any) => boolean): Promise<any> {
  const end = Date.now() + TIMEOUT_MS;
  for (;;) {
    const found = (await opened.received()).find((entry) => entry.fromFrame && entry.data?.channel === FRAME_CHANNEL && matches(entry.data));
    if (found) return found.data;
    assert.ok(Date.now() < end, "the host page received no such envelope");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

export async function eventually(check: () => Promise<boolean>, what: string): Promise<void> {
  const end = Date.now() + TIMEOUT_MS;
  while (!(await check())) {
    assert.ok(Date.now() < end, what);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** A `#rrggbb` colour as the colour of a pixel. */
export function colourOf(hex: string): Colour {
  return { red: Number.parseInt(hex.slice(1, 3), 16), green: Number.parseInt(hex.slice(3, 5), 16), blue: Number.parseInt(hex.slice(5, 7), 16) };
}

/** How many pixels of the element stand out from `background`: the drawing is there and readable. */
export async function legibleInk(frame: Frame, selector: string, background: Colour): Promise<number> {
  const pixels = readPng(await frame.locator(selector).first().screenshot());
  const backgroundLuminance = luminance(background);
  return countPixels(pixels, (colour) => Math.abs(luminance(colour) - backgroundLuminance) >= 0.25);
}
