/**
 * The shared part of the page tests that run in Chromium on the real preview: the built page of a
 * Markdown text, the browser, a tab on the page and the wait for two frames. It owns the temporary
 * folders it makes and removes them when the importing test file ends. Skipped, with a message, when
 * no Chromium can start here, unless STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs those tests
 * with it, see `just ci-visual 1`).
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { chromium, type Browser, type Frame, type Page } from "playwright-core";

import type { FrontmatterResult } from "../../src/core/frontmatter/okfFrontmatter";
import { pageText } from "../../src/core/preview/pageParts";
import { renderPreviewDocument, type PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml, type PreviewWebviewResult } from "../../src/session/webview";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { writePageFile } from "./pageWait";
import { pageRuntimeScript } from "./runtimeHarness";

export const TIMEOUT_MS = 30_000;

const roots: string[] = [];
const builtRecords = new Map<string, PreviewWebviewResult>();
const builtDiagnostics = new Map<string, PreviewDiagnostic[]>();

/** What the host records of the page `buildPage` built at `pagePath` (its chunks and properties table, for a delta). */
export function recordOfPage(pagePath: string): PreviewWebviewResult {
  const record = builtRecords.get(pagePath);
  if (!record) throw new Error(`No page was built at ${pagePath}.`);
  return record;
}
/** The diagnostics the render of the page `buildPage` built at `pagePath` reported. */
export function diagnosticsOfPage(pagePath: string): readonly PreviewDiagnostic[] {
  return builtDiagnostics.get(pagePath) ?? [];
}
let kept: Browser | undefined;
after(async () => {
  await kept?.close();
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

/**
 * The one Chromium of the importing test file, launched on first use and closed when the file ends, or
 * undefined after the test was skipped. For a test that opens pages of several documents: closing a
 * browser takes seconds on a busy machine, and no test's limit is for that. Give it back with
 * {@link closePages}. A browser that crashed or lost its connection is replaced.
 */
export async function fileBrowser(t: TestContext): Promise<Browser | undefined> {
  if (!kept?.isConnected()) kept = await launch(t);
  return kept;
}

/** Closes every page of the browser: the next test starts from no page, cookie or storage. */
export const closePages = async (browser: Browser): Promise<void> => {
  await Promise.all(browser.contexts().map((context) => context.close()));
};

/**
 * The path of the built preview page of a Markdown text, with the properties table when given.
 * `beside` names an earlier page of this function: the new one renders the same document, in the
 * same folder, with another text. `zoneMarginViewports` is the margin of the page's measured zone (absent:
 * so wide that the zone covers the whole page, which the tests written before the zone expect; 1 is the
 * shipped value). `host` adds to what the page is told at boot, and gives the base URL the built
 * diagram engines of `out/bundle` are loaded from: the test serves it. Without one no diagram is drawn.
 */
export async function buildPage(
  markdown: string, properties?: FrontmatterResult, beside?: string, files: Readonly<Record<string, string>> = {},
  zoneMarginViewports?: number, host?: { context?: Readonly<Record<string, unknown>>; engines?: string },
): Promise<string> {
  const root = beside ? path.dirname(beside) : fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "chromium-page-")));
  if (!beside) roots.push(root);
  const documentPath = path.join(root, "doc.md");
  fs.mkdirSync(path.join(root, "out", "bundle"), { recursive: true });
  // Files the document includes, beside it.
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), text);
  fs.writeFileSync(path.join(root, "out", "bundle", "preview.js"), pageRuntimeScript(zoneMarginViewports));
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: root,
    requestId: 1,
    isWorkspaceTrusted: () => true,
  });
  const assets = fakeAssetResolver({
    cspSource: host?.engines ? `file: ${host.engines}` : "file:", url: (filePath) => pathToFileURL(filePath).href, extensionRoot: root,
  });
  const engine = (segments: string[]): string | undefined => host?.engines && `${host.engines}/${segments.join("/")}`;
  const bundle = {
    ...assets,
    bundleUri: (...segments: string[]) => (segments[0] === "preview.js" ? assets.bundleUri(...segments) : engine(segments)),
  };
  const built = await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, root, bundle, {
    activeSourceFile: documentPath,
    documentId: pathToFileURL(documentPath).toString(),
    revision: 1,
    requestId: 1,
    previewThemeMode: "current" as const,
    commentsEnabled: true,
    ...host?.context,
  }, root, properties ? { result: properties, tableEnabled: true } : undefined, 800, [], "builtin", false,
    rendered.htmlChunks ? { chunks: rendered.htmlChunks, blankRunsHtml: rendered.blankRunsHtml ?? "" } : undefined);
  const pagePath = path.join(root, beside ? "next.html" : "page.html");
  writePageFile(pagePath, pageText(built));
  builtRecords.set(pagePath, built);
  builtDiagnostics.set(pagePath, rendered.diagnostics);
  return pagePath;
}

/**
 * A browser, or undefined after the test was skipped for the lack of one. `args` are extra Chromium
 * command-line flags (for example `--disable-smooth-scrolling`).
 */
export async function launch(t: TestContext, args: string[] = []): Promise<Browser | undefined> {
  try {
    return await chromium.launch(args.length > 0 ? { args } : {});
  } catch (error) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${
        error instanceof Error ? error.message : String(error)}`);
    }
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
}

/** A new tab on the built preview, once its page script is ready. */
export async function openPage(
  browser: Browser,
  pagePath: string,
  /** Runs on the new tab before the page loads, for a script added with `addInitScript`. */
  beforeLoad?: (page: Page) => Promise<void>,
): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.addInitScript(() => {
    const posted: unknown[] = [];
    Object.assign(window, {
      __posted: posted,
      acquireVsCodeApi: () => ({
        getState: () => ({}), setState: () => undefined, postMessage: (message: unknown) => { posted.push(message); },
      }),
    });
  });
  await beforeLoad?.(page);
  await page.goto(pathToFileURL(pagePath).href);
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((message) => message.type === "previewReady"), undefined, { timeout: TIMEOUT_MS });
  await drawn(page);
  return page;
}

/**
 * Waits for the load hint of the toolbar to be over: its rows unroll and then roll up, at once on a
 * press, and what a test drags on moves with them.
 */
export const hintOver = (shown: Page | Pick<Frame, "waitForFunction">): Promise<unknown> => shown.waitForFunction(() =>
  !document.querySelector("[data-sphinx-preview-toolbar-hint], [data-sphinx-preview-toolbar-animating]"),
  undefined, { timeout: TIMEOUT_MS });

/**
 * Lets the page draw twice: what waits for a frame has run, and so has the layout pass of a height
 * change. A scroll that comes before that pass is taken back by it, and the page reports nothing.
 */
export const drawn = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
}));
