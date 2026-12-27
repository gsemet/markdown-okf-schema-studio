/**
 * Acceptance of the diagram use cases of the installed package: a drawing that cannot be drawn says
 * why, and an installation that lacks a drawing engine says so. The built VSIX is installed with VS
 * Code's own `--install-extension` into the window's extensions folder, and each walk ends by
 * deleting its own engine file from that installed copy. Only the public `vscode` API, the workbench
 * through its debugging port and the installed files are used: nothing here loads the repository's
 * extension bundle.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { chromium, type Browser, type Frame, type Page } from "playwright-core";
import * as vscode from "vscode";

import type { WindowKind } from "../../shared/acceptanceCampaign";
import { readFailures, readPictures, type Failure } from "../../shared/diagramPictures";
import { comparablePath } from "../../shared/pathIdentity";
import { webviewFrames } from "../../shared/webviewFrames";
import { step } from "../stepWatchdog";

export const windowKind: WindowKind = "vsix";

const EXTENSION_ID = "GaetanSemet.markdown-okf-schema-studio";
const OPEN_PREVIEW = "markdown-okf-schema-studio.openPreview";
const PREVIEW_PANEL = "markdown-okf-schema-studio.preview";
const CONTENT = "#sphinx-myst-preview-content";
const EXCALIDRAW = ".myst-excalidraw-diagram";
const DRAWIO = ".myst-drawio-diagram";
const REPOSITORY_ROOT = path.resolve(__dirname, "../../../..");
const FIXTURES = path.join(REPOSITORY_ROOT, "test", "integration", "fixtures", "acceptance", "diagrams");
const TIMEOUT_MS = 60_000;

/** The folder of the installed VSIX, which this window runs: never a folder of the checkout. */
function installedStudio(): string {
  const installed = process.env.STUDIO_ACCEPTANCE_EXTENSION;
  assert.ok(installed, "STUDIO_ACCEPTANCE_EXTENSION is not set: the launcher installed no VSIX");
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension, `the window has no extension ${EXTENSION_ID}`);
  assert.equal(comparablePath(fs.realpathSync(extension.extensionPath)), comparablePath(fs.realpathSync(installed)),
    "the window runs another folder than the installed VSIX");
  return fs.realpathSync(installed);
}

/** Makes the installation lack one drawing engine: its file leaves the installed copy. */
function removeEngine(name: string): void {
  const file = path.join(installedStudio(), "out", "bundle", name);
  const fromCheckout = path.relative(fs.realpathSync(REPOSITORY_ROOT), file);
  assert.ok(fromCheckout.startsWith("..") || path.isAbsolute(fromCheckout), `not an installed copy: ${file}`);
  fs.rmSync(file);
  console.log(`deleted ${file}`);
}

async function waitFor<T>(description: string, read: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const found = await read();
    if (found !== undefined) return found;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${description}.`);
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }
}

/** The webview frame that shows `expected` elements of the content matching `selector`. */
async function studioFrame(page: Page, selector: string, expected: number): Promise<Frame> {
  return waitFor(`a preview that shows ${expected} ${selector}`, async () => {
    for (const frame of webviewFrames(page.frames())) {
      try {
        if (await frame.locator(`${CONTENT} ${selector}`).count() === expected) return frame;
      } catch (error) {
        if (!/detach|context was destroyed|cannot find context/iu.test(String(error))) throw error;
      }
    }
    return undefined;
  });
}

/**
 * Opens fixtures of the diagram walks in the window's workspace: the first one in an editor, with its
 * preview opened by the command, as a user does.
 */
async function withPreview(names: readonly string[], check: () => Promise<void>): Promise<void> {
  const workspace = vscode.workspace.workspaceFolders?.[0];
  assert.ok(workspace, "the window opens no workspace folder");
  const files = names.map((name) => path.join(workspace.uri.fsPath, name));
  for (const [index, name] of names.entries()) fs.copyFileSync(path.join(FIXTURES, name), files[index]!);
  try {
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(files[0]!)));
    await vscode.commands.executeCommand(OPEN_PREVIEW);
    await waitFor(`a preview tab of ${names[0]}`, async () => vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .find((tab) => tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith(PREVIEW_PANEL)
        && tab.label.includes(names[0]!)));
    await check();
  } finally {
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    for (const file of files) fs.rmSync(file, { force: true });
  }
}

const shownSources = (frame: Frame): Promise<string[]> =>
  frame.locator(`${CONTENT} details.myst-diagram-source:visible pre`).allTextContents();

/** The failures of the `expected` diagrams, once each says why it is not drawn. */
async function failed(page: Page, selector: string, expected: number, state: string): Promise<{ frame: Frame; found: Failure[] }> {
  const frame = await studioFrame(page, `${selector}[data-render-state="${state}"]`, expected);
  return { frame, found: await frame.evaluate(readFailures, selector) };
}

/** What an installation without an engine shows: that it is not available, and the source. */
async function saysTheEngineIsMissing(page: Page, document: string, selector: string, engine: string,
  words: RegExp): Promise<void> {
  await withPreview([document], async () => {
    const { frame, found } = await failed(page, selector, 1, "unavailable");
    assert.deepEqual(found[0]!.messages, [`The ${engine} renderer is not available. Its source remains available below.`]);
    assert.equal(found[0]!.images, 0);
    assert.equal((await frame.evaluate(readPictures, selector))[0]!.drawn, false);
    assert.match((await shownSources(frame))[0] ?? "", words);
  });
}

/** Path "see why a scene cannot be drawn": four broken scenes, then an installation without the engine. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-006#S3
async function saysWhyASceneCannotBeDrawn(page: Page): Promise<void> {
  await withPreview(["excalidraw-broken.md"], async () => {
    const { frame, found } = await failed(page, EXCALIDRAW, 4, "error");
    const reasons = [/JSON/u, /no "elements" list/u, /drawing is empty/u, /null/u];
    for (const [index, reason] of reasons.entries()) {
      assert.deepEqual(found[index]!.messages,
        ["Unable to render Excalidraw diagram. Its source remains available below."], `scene ${index + 1}`);
      assert.match(found[index]!.reason, reason, `scene ${index + 1}`);
    }
    assert.equal((await shownSources(frame)).length, 4, "each scene shows its source");
  });
  removeEngine("excalidrawPreview.js");
  await saysTheEngineIsMissing(page, "excalidraw-engine.md", EXCALIDRAW, "Excalidraw", /Write, then review/u);
}

/** Path "see why a draw.io diagram cannot be drawn": broken diagrams, then an installation without the viewer. */
// @accepts_req StRS-MDOKFSTUDIO-DIAG-008#S3
async function saysWhyADrawioDiagramCannotBeDrawn(page: Page): Promise<void> {
  await withPreview(["drawio-broken.md", "pages.drawio"], async () => {
    const { frame, found } = await failed(page, DRAWIO, 3, "error");
    const reasons = [/does not start with an XML element/u, /has no page "Missing"/u, /is empty/u];
    for (const [index, reason] of reasons.entries()) {
      assert.deepEqual(found[index]!.messages,
        ["Unable to render draw.io diagram. Its source remains available below."], `diagram ${index + 1}`);
      assert.match(found[index]!.reason, reason, `diagram ${index + 1}`);
    }
    assert.equal((await shownSources(frame)).length, 3, "each of the three shows its source");
    assert.equal(await frame.locator(`${CONTENT} .myst-diagram-file-message`).textContent(),
      "draw.io file not found: absent.drawio.");
  });
  removeEngine("drawioPreview.js");
  await saysTheEngineIsMissing(page, "drawio-viewer.md", DRAWIO, "draw.io", /FenceStart/u);
}

export async function run(): Promise<void> {
  assert.ok(process.env.STUDIO_CDP_PORT, "a real-window suite must expose a loopback CDP port (STUDIO_CDP_PORT)");
  const browser: Browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.STUDIO_CDP_PORT}`);
  try {
    const page = browser.contexts()[0]?.pages().find((candidate) => candidate.url().includes("workbench"));
    assert.ok(page, "the VS Code workbench is attached");
    await step("installed-diag-006-s3", () => saysWhyASceneCannotBeDrawn(page));
    await step("installed-diag-008-s3", () => saysWhyADrawioDiagramCannotBeDrawn(page));
  } finally {
    await browser.close();
  }
}
