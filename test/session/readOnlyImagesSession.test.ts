/**
 * Restricted Mode, the session wiring (CR 238): the rendering controller gives the page policy and
 * the webview the workspace folder next to the document folder, so an image of the workspace
 * folder outside the document folder is shown. Runs `updatePreview` on a stub manager.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { analysingFrontmatter } from "./analysingFrontmatter";
import { RenderingController } from "../../src/session/features/rendering";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";

let sandbox = "";

beforeEach(() => {
  sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "readonly-session-")));
  fs.mkdirSync(path.join(sandbox, "ws", "docs", "guide"), { recursive: true });
  fs.mkdirSync(path.join(sandbox, "ws", "images"), { recursive: true });
  fs.writeFileSync(path.join(sandbox, "ws", "images", "x.png"), "png");
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

/** A value that answers every property and call with itself: the collaborators the test ignores. */
function ignored(): any {
  const target = function ignoredTarget() { return undefined; };
  return new Proxy(target, {
    get: (t, key) => (key === Symbol.toPrimitive ? () => "" : key === "then" ? undefined
      : Object.prototype.hasOwnProperty.call(t, key) ? (t as any)[key] : ignored()),
    apply: () => ignored(),
  });
}

async function show(options: { renderedHtml?: string } = {}): Promise<{
  html: string;
  roots: readonly string[];
  toolbar: unknown;
  /** The diagnostics on the record of the page. */
  diagnostics: ReadonlyArray<{ code?: string; message?: string; value?: string }>;
}> {
  const ws = path.join(sandbox, "ws");
  const guide = path.join(ws, "docs", "guide");
  const text = "![x](../../images/x.png)\n";
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: {
      uri: { scheme: "file", fsPath: path.join(guide, "doc.md") },
      languageId: "markdown",
      version: 1,
      getText: () => text,
    },
    workspaceRoot: guide,
    restrictedReads: true,
    requestId: 1,
    isWorkspaceTrusted: () => false,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
    ...(options.renderedHtml === undefined ? {} : {
      renderSource: async () => ({ html: options.renderedHtml!, diagnostics: [], dependencies: [], plantUmlBases: [], renderMs: 0 }),
    }),
  });
  const identity = result.stage.activeDocumentIdentity;
  let roots: readonly string[] = [];
  let toolbar: unknown;
  const manager: any = ignored();
  manager.has = () => true;
  manager.host = { schemaFiles: nodeSchemaFiles, files: createNodeFileSystem(), documents: { idOf: () => undefined } };
  manager.scroll = { initialAnchorLine: () => undefined, takePendingPin: () => undefined, visibleEditorFor: () => undefined, inSourceStudioPair: () => false };
  manager.choices = { editMode: false, initialPaletteMode: () => "auto", refreshThreadAuthor: () => undefined };
  manager.previewTitle = () => "doc";
  manager.frontmatter = analysingFrontmatter(manager);
  const preview: any = {
    disposed: false,
    documentUri: identity,
    restrictedReads: true,
    workspaceRoot: guide,
    workspaceFolder: { path: ws },
    state: undefined,
    configuration: { incrementalUpdates: false, maxContentWidth: undefined },
    frontmatterConfiguration: {},
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
    frontmatter: { result: undefined },
    dependencyWatch: { sync: () => undefined },
    sessionRoots: [],
    page: { resourceRoots: [] },
    probe: { renderedStages: 0 },
    overlay: {},
    webview: { html: "", nonce: "" },
    panel: {
      assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file) => `webview://${file}` }),
      bundleRoot: undefined,
      setResourceRoots: (next: readonly string[]) => { roots = next; },
    },
  };
  const controller: any = new RenderingController(manager);
  controller.runtimeContext = (...args: unknown[]) => (toolbar = args[5], { documentId: identity, revision: 1, requestId: 1, activeSourceFile: result.stage.activeDocumentPath });
  controller.assignWebviewHtml = () => undefined;
  controller.clearPendingOverlay = () => undefined;
  await controller.updatePreview(preview, result);
  const html: string = preview.webview.html;
  preview.stage?.dispose();
  return { html, roots, toolbar, diagnostics: preview.webview.diagnostics };
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-010#S5
test("the record of the page holds the removal of an iframe and of an image that leaves the roots", async () => {
  // The page HTML is given as rendered: the MyST pass drops raw HTML of this kind before it.
  const renderedHtml = '<iframe src="https://example.test/"></iframe><p><img src="../../../../outside.png" alt="x"></p>';
  const { diagnostics } = await show({ renderedHtml });
  const iframe = diagnostics.find((entry) => entry.code === "blocked-active-element");
  assert.equal(iframe?.message, "Removed <iframe> from preview output.", JSON.stringify(diagnostics));
  const image = diagnostics.find((entry) => entry.code === "blocked-resource");
  assert.equal(image?.message, "Removed a resource outside staged output.", JSON.stringify(diagnostics));
  assert.equal(image?.value, "../../../../outside.png");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-017#S1
test("Restricted Mode: an image of the workspace folder outside the document folder is shown and its folder is a webview root", async () => {
  const { html, roots } = await show();
  assert.ok(html.includes(`src="webview://${path.join(sandbox, "ws", "images", "x.png")}"`), html);
  assert.deepEqual(roots, [path.join(sandbox, "ws", "docs", "guide"), path.join(sandbox, "ws")]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S2
test("Restricted Mode: the page boots with the Comment button and the reply box on", async () => {
  const { toolbar } = await show();
  assert.equal((toolbar as { commentsEnabled?: boolean }).commentsEnabled, true);
});
