/**
 * Acceptance of the trust-security use cases of the installed package: the built VSIX, installed
 * with VS Code's own `--install-extension` into the window's extensions folder. Only the public
 * `vscode` API, the workbench through its debugging port and the installed files are used: nothing
 * here loads the repository's extension bundle.
 */
import * as assert from "node:assert/strict";
import { once } from "node:events";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import * as vm from "node:vm";
import threads = require("node:worker_threads");
import { chromium, type Browser, type Frame, type Page, type Request } from "playwright-core";
import * as vscode from "vscode";

import { ACCEPTANCE_REPORT_ROOT } from "../../reportPaths";
import type { WindowKind } from "../../shared/acceptanceCampaign";
import { recordHostConnections } from "../../shared/hostConnectionRecorder";
import { comparablePath } from "../../shared/pathIdentity";
import { readStudioTexts } from "../../shared/studioTexts";
import { webviewFrames } from "../../shared/webviewFrames";
import { step } from "../stepWatchdog";

export const windowKind: WindowKind = "vsix";

const EXTENSION_ID = "GaetanSemet.markdown-okf-schema-studio";
const OPEN_PREVIEW = "markdown-okf-schema-studio.openPreview";
const REFRESH_PREVIEW = "markdown-okf-schema-studio.refreshPreview";
const PREVIEW_PANEL = "markdown-okf-schema-studio.preview";
const CONTENT = "#sphinx-myst-preview-content";
const FIXTURES = path.resolve(__dirname, "../../../../test/integration/fixtures/acceptance/trust-security");
const TIMEOUT_MS = 60_000;

interface ManifestTexts {
  readonly displayName: string;
  readonly description: string;
  readonly icon: string;
  readonly capabilities: { readonly untrustedWorkspaces: { readonly description: string } };
  readonly contributes: {
    readonly commands: readonly { readonly command: string; readonly title: string; readonly category?: string }[];
    readonly configuration: readonly {
      readonly title: string;
      readonly properties: Readonly<Record<string, {
        readonly description?: string;
        readonly markdownDescription?: string;
        readonly enumDescriptions?: readonly string[];
        readonly markdownEnumDescriptions?: readonly string[];
      }>>;
    }[];
    readonly customEditors: readonly { readonly displayName: string }[];
  };
}

/** The extension of this window: the installed VSIX, never the repository. */
// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S1
function installedStudio(): vscode.Extension<unknown> {
  const installed = process.env.STUDIO_ACCEPTANCE_EXTENSION;
  assert.ok(installed, "STUDIO_ACCEPTANCE_EXTENSION is not set: the launcher installed no VSIX");
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension, `the window has no extension ${EXTENSION_ID}`);
  assert.equal(comparablePath(fs.realpathSync(extension.extensionPath)), comparablePath(fs.realpathSync(installed)),
    "the window runs another folder than the installed VSIX");
  return extension;
}

/** The texts of the manifest that VS Code shows to a reader. */
function visibleTexts(manifest: ManifestTexts): string[] {
  const { commands, configuration, customEditors } = manifest.contributes;
  const settings = configuration.flatMap((category) => [
    category.title,
    ...Object.values(category.properties).flatMap((property) => [
      property.description,
      property.markdownDescription,
      ...property.enumDescriptions ?? [],
      ...property.markdownEnumDescriptions ?? [],
    ]),
  ]);
  return [
    manifest.displayName,
    manifest.description,
    manifest.capabilities.untrustedWorkspaces.description,
    ...commands.flatMap((command) => [command.title, command.category]),
    ...settings,
    ...customEditors.map((editor) => editor.displayName),
  ].filter((text): text is string => typeof text === "string");
}

async function waitFor<T>(description: () => string, read: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const found = await read();
    if (found !== undefined) return found;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${description()}.`);
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }
}

function tabs(): { label: string; viewType: string | undefined }[] {
  return vscode.window.tabGroups.all.flatMap((group) => group.tabs.map((tab) => ({
    label: tab.label,
    viewType: tab.input instanceof vscode.TabInputWebview ? tab.input.viewType : undefined,
  })));
}

/**
 * Opens a fixture document in an editor and its preview with the command, as a user does. `check`
 * gets the label of the preview tab; VS Code prefixes the view type of a panel.
 */
async function withPreview(name: string, check: (label: string) => Promise<void>): Promise<void> {
  const workspace = vscode.workspace.workspaceFolders?.[0];
  assert.ok(workspace, "the window opens no workspace folder");
  const file = path.join(workspace.uri.fsPath, name);
  fs.copyFileSync(path.join(FIXTURES, name), file);
  try {
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(file)));
    await vscode.commands.executeCommand(OPEN_PREVIEW);
    const label = await waitFor(() => `a preview tab of ${name}. Tabs: ${JSON.stringify(tabs())}`,
      async () => tabs().find((tab) => tab.viewType?.endsWith(PREVIEW_PANEL) && tab.label.includes(name))?.label);
    await check(label);
  } finally {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    fs.rmSync(file, { force: true });
  }
}

/** The webview frame that shows every one of `selectors`. */
async function studioFrame(page: Page, selectors: readonly string[]): Promise<Frame> {
  return waitFor(() => `a preview that shows ${selectors.join(", ")}`, async () => {
    for (const frame of webviewFrames(page.frames())) {
      try {
        const counts = await Promise.all(selectors.map((selector) => frame.locator(selector).count()));
        if (counts.every((count) => count > 0)) return frame;
      } catch (error) {
        if (!/detach|context was destroyed|cannot find context/iu.test(String(error))) throw error;
      }
    }
    return undefined;
  });
}

/** What a webview of VS Code reads from the disk: never a remote server. */
function isLocalRequest(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return protocol === "vscode-webview:" || protocol === "data:" || protocol === "blob:"
    || (protocol === "https:" && hostname.endsWith(".vscode-resource.vscode-cdn.net"));
}

async function listening(t: http.Server[]): Promise<number> {
  const server = http.createServer((_request, response) => { response.end("probe"); });
  t.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (server.address() as AddressInfo).port;
}

/**
 * Path "no data leaves the machine": from before the Studio is active until a document with code,
 * maths and diagrams is shown, the Studio opens no connection, and its page requests nothing but
 * VS Code's local resource addresses.
 */
// @accepts_req StRS-MDOKFSTUDIO-TRUST-007#S1
async function opensNoConnection(page: Page): Promise<void> {
  const studio = installedStudio();
  assert.equal(studio.isActive, false, "the Studio is active before the recording starts");
  const folder = path.basename(studio.extensionPath).toLowerCase();
  const recorder = recordHostConnections(studio.extensionPath);
  const requests: string[] = [];
  const note = (request: Request): void => {
    let from: string;
    try {
      from = request.frame().url();
    } catch {
      return; // a service worker's request has no frame
    }
    // Every frame but the workbench's own: the webviews.
    if (!from.startsWith("vscode-file:")) requests.push(request.url());
  };
  page.context().on("request", note);
  const servers: http.Server[] = [];
  try {
    await withPreview("offline.md", async () => {
      await studioFrame(page, [
        `${CONTENT} pre`,
        `${CONTENT} .katex`,
        `${CONTENT} .myst-mermaid-diagram img.myst-mermaid-image`,
        `${CONTENT} .myst-plantuml-diagram img.myst-plantuml-image`,
      ]);
      await new Promise<void>((resolve) => setTimeout(resolve, 2_000)); // late connections and requests
    });
    const opened = [...recorder.connections];
    console.log(`connections while the document was shown: ${JSON.stringify(opened.map(
      ({ target, thread, ofFolder }) => ({ target, thread, ofStudio: ofFolder })))}`);
    console.log(`requests of the page: ${requests.length}`);
    const workers = recorder.workers.filter((worker) => worker.ofFolder);
    assert.ok(workers.length > 0, "the Studio started no worker thread");
    assert.deepEqual(workers.filter((worker) => !worker.recording), [], "a worker of the Studio was not recorded");
    assert.deepEqual(opened.filter((connection) => connection.ofFolder), [], "the Studio opened a connection");
    assert.ok(requests.some((url) => url.toLowerCase().includes(folder)), "no request of the Studio's page was seen");
    assert.deepEqual(requests.filter((url) => !isLocalRequest(url)), [], "the page requested a remote address");

    // The recorder is shown to work: a later connection of code of the installed folder, one of this
    // test, which is not the Studio's, and one of a worker thread.
    const [ofFolder, ofTest, ofWorker] = [await listening(servers), await listening(servers), await listening(servers)];
    const probe = new vm.Script("(url) => fetch(url).then((response) => response.text())",
      { filename: path.join(studio.extensionPath, "probe.js") }).runInThisContext() as (url: string) => Promise<string>;
    await probe(`http://127.0.0.1:${ofFolder}/`);
    await new Promise<void>((resolve, reject) => {
      http.get(`http://127.0.0.1:${ofTest}/`, (response) => response.resume().on("end", resolve)).on("error", reject);
    });
    const worker = new threads.Worker(
      "require('node:http').get(require('node:worker_threads').workerData, (response) => response.resume())",
      { eval: true, workerData: `http://127.0.0.1:${ofWorker}/` });
    const thread = worker.threadId;
    await once(worker, "exit");
    const to = (port: number) => recorder.connections.find((entry) => entry.target.endsWith(`:${port}`));
    const found = await waitFor(() => `the three deliberate connections: ${JSON.stringify(recorder.connections)}`,
      async () => (to(ofFolder) && to(ofTest) && to(ofWorker)
        ? { folder: to(ofFolder), test: to(ofTest), worker: to(ofWorker) } : undefined));
    assert.equal(found.folder?.ofFolder, true, "a connection of the Studio's folder was not told to be its own");
    assert.equal(found.test?.ofFolder, false, "a connection of this test was told to be the Studio's");
    assert.equal(found.worker?.thread, thread, "the connection of the worker thread was not recorded in it");
  } finally {
    page.context().off("request", note);
    recorder.stop();
    for (const server of servers) {
      server.closeAllConnections();
      server.close();
    }
  }
}

/**
 * Path "work without Sphinx knowledge": the tab of the preview the installed Studio opens, the
 * texts of its manifest (name, description, Restricted Mode note, commands, settings) and the
 * Studio's own texts in the preview page speak of the preview, never of the build tool.
 */
// @accepts_req StRS-MDOKFSTUDIO-TRUST-005#S1
async function showsTextsThatSpeakOfThePreview(page: Page): Promise<void> {
  const manifest = installedStudio().packageJSON as ManifestTexts;
  await withPreview("installed.md", async (label) => {
    const frame = await studioFrame(page, [`${CONTENT} > *`]);
    const pageTexts = await frame.evaluate(readStudioTexts);
    assert.ok(pageTexts.length > 0, "the Studio shows no text of its own in the page");
    for (const text of [label, ...visibleTexts(manifest), ...pageTexts]) {
      assert.doesNotMatch(text, /sphinx/iu, `a visible text names the build tool: ${text}`);
    }
    assert.ok(pageTexts.some((text) => /preview/iu.test(text)), `no text speaks of the preview: ${pageTexts.join(" | ")}`);
    const title = (command: string): string =>
      manifest.contributes.commands.find((candidate) => candidate.command === command)?.title ?? "";
    assert.match(title(OPEN_PREVIEW), /preview/iu);
    assert.match(title(REFRESH_PREVIEW), /preview/iu);
    assert.match(manifest.description, /preview/iu);
    assert.ok(manifest.contributes.configuration.some((category) => category.title === "Preview"),
      `no setting category speaks of the preview: ${manifest.contributes.configuration.map((item) => item.title).join(", ")}`);
  });
}

/**
 * Path "see the extension's own icon": the Extensions view, on the installed extensions, lists the
 * Studio under its product name with the icon of the installed package, 256 by 256 pixels.
 */
// @accepts_req StRS-MDOKFSTUDIO-TRUST-005#S2
async function showsItsOwnIcon(page: Page): Promise<void> {
  const extension = installedStudio();
  const { icon, displayName } = extension.packageJSON as ManifestTexts;
  assert.equal(icon, "images/logo.png", "the installed extension declares another icon");
  const png = fs.readFileSync(path.join(extension.extensionPath, icon));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "the icon is not a PNG");

  await vscode.commands.executeCommand("workbench.extensions.search", "@installed");
  try {
    const entry = page.locator(".extensions-viewlet .extension-list-item")
      .filter({ has: page.locator(".name", { hasText: displayName }) });
    await entry.waitFor({ timeout: TIMEOUT_MS });
    assert.equal(await entry.locator(".name").innerText(), displayName, "the entry has another name");
    const picture = await waitFor(() => "the icon of the entry to be decoded", async () =>
      await entry.locator("img.icon").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0
        ? { source: image.src, size: [image.naturalWidth, image.naturalHeight] } : null) ?? undefined);
    const installedIcon = `/${path.basename(extension.extensionPath)}/${icon}`.toLowerCase();
    assert.ok(decodeURIComponent(new URL(picture.source).pathname).toLowerCase().endsWith(installedIcon),
      `the entry shows another picture than the installed icon: ${picture.source}`);
    assert.deepEqual(picture.size, [256, 256], "the icon is not 256 by 256 pixels");
    // The view alone (no title bar, so no folder of the machine), without the publisher's name.
    await page.locator(".part.sidebar").screenshot({
      path: path.join(ACCEPTANCE_REPORT_ROOT, "trust-security", "extensions-view.png"),
      mask: [entry.locator(".publisher")],
    });
  } finally {
    await vscode.commands.executeCommand("workbench.action.closeSidebar");
  }
}

export async function run(): Promise<void> {
  assert.ok(process.env.STUDIO_CDP_PORT, "a real-window suite must expose a loopback CDP port (STUDIO_CDP_PORT)");
  const browser: Browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.STUDIO_CDP_PORT}`);
  try {
    const page = browser.contexts()[0]?.pages().find((candidate) => candidate.url().includes("workbench"));
    assert.ok(page, "the VS Code workbench is attached");
    // First: the Studio must not be active when the recording starts.
    await step("installed-offline", () => opensNoConnection(page));
    await step("installed-visible-texts", () => showsTextsThatSpeakOfThePreview(page));
    await step("installed-icon", () => showsItsOwnIcon(page));
  } finally {
    await browser.close();
  }
}
