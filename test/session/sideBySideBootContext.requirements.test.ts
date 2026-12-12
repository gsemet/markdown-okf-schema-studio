/**
 * CR 579: the preview panel's side-by-side choice reaches the page in its boot context. `showPreview`
 * (the render show of the rendering controller) asks the incoming changes controller for the choice of
 * the panel and hands it to the page as `initialSideBySide`, for every document the panel shows.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { PlantUmlIncludeWatch } from "../../src/core/render/plantUmlIncludes";
import { renderPreviewDocument, type RenderResult } from "../../src/core/render/renderPipeline";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { analysingFrontmatter } from "./analysingFrontmatter";
import type { FrontmatterController } from "../../src/session/features/frontmatter";
import { IncomingChangesController } from "../../src/session/features/incomingChanges";
import type { ToolbarState } from "../../src/session/features/pageLoadState";
import { RenderingController } from "../../src/session/features/rendering";
import type { PreviewSession } from "../../src/session/previewSession";

/** The incoming changes controller, whose posting (the debounced schedule) is not what these tests are about. */
function incomingController(): IncomingChangesController {
  return Object.assign(new IncomingChangesController({} as never), { schedule: () => undefined });
}

function render(root: string, name: string, text: string): Promise<RenderResult> {
  return renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(root, name) }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: root,
    requestId: 9,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
}

/** A session of the panel `panel`, a controller that records the toolbar state of each page it builds. */
function showFixture(root: string, incoming: IncomingChangesController, panel: object = {}) {
  const preview = {
    disposed: false,
    documentUri: "",
    restrictedReads: false,
    workspaceRoot: root,
    dependencyWatch: { sync: () => undefined },
    plantUml: { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() },
    configuration: { incrementalUpdates: false },
    frontmatterConfiguration: {},
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
    frontmatter: {},
    sessionRoots: [],
    page: { resourceRoots: [] },
    probe: { renderedStages: 0 },
    webview: { html: "", nonce: "" },
    incoming: { sideBySide: false, sideBySideAdopted: false },
    panel: Object.assign(panel, {
      assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file: string) => `webview://${file}` }),
      setResourceRoots: () => undefined,
    }),
  } as unknown as PreviewSession;
  const manager = {
    has: () => true,
    host: { schemaFiles: nodeSchemaFiles, files: createNodeFileSystem(), documents: { idOf: () => undefined } },
    scroll: { initialAnchorLine: () => undefined, takePendingPin: () => undefined, visibleEditorFor: () => undefined, inSourceStudioPair: () => false },
    choices: { initialPaletteMode: () => "auto" },
    view: { carriedViewOf: () => undefined },
    previewTitle: () => "doc",
    frontmatter: undefined as unknown as FrontmatterController,
    diagnostics: { publish: () => undefined },
    incoming,
    studio: { bootFields: () => ({}) },
    comments: { schedule: () => undefined },
    plantUml: { rememberRenderBases: () => undefined, scheduleDeferredWork: () => undefined },
  };
  manager.frontmatter = analysingFrontmatter(manager);
  const toolbars: Array<ToolbarState | undefined> = [];
  const controller = Object.assign(new RenderingController(manager as never), {
    runtimeContext: (...args: unknown[]) => {
      toolbars.push(args[5] as ToolbarState | undefined);
      return { documentId: preview.documentUri, revision: 1, requestId: 9, activeSourceFile: "" };
    },
    clearPendingOverlay: () => undefined,
    assignWebviewHtml: () => undefined,
  });
  const show = async (name: string): Promise<boolean | undefined> => {
    const result = await render(root, name, `# ${name}\n\nText of ${name}.\n`);
    (preview as { documentUri: string }).documentUri = result.stage.activeDocumentIdentity;
    await controller.updatePreview(preview, result);
    result.stage.dispose();
    return toolbars[toolbars.length - 1]?.initialSideBySide;
  };
  return { preview, show, toolbars };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S4
test("CR579: showPreview hands the panel's side-by-side choice to the page, on and off, and a move to another document keeps it", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sbs-boot-")));
  try {
    const incoming = incomingController();
    const { preview, show } = showFixture(root, incoming);
    assert.equal(await show("a.md"), false, "a new panel loads its first page off");

    incoming.setSideBySide(preview, true);
    assert.equal(await show("a.md"), true, "the same document reloaded keeps it on");
    assert.equal(await show("b.md"), true, "a move to another document keeps it on");
    assert.equal(await show("a.md"), true, "and the move back too");

    incoming.setSideBySide(preview, false);
    assert.equal(await show("b.md"), false, "turned off, a move to another document keeps it off");
    assert.equal(await show("a.md"), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-008#S3
test("CR579: a new session of the same panel boots on, another panel boots off", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sbs-boot-")));
  try {
    const incoming = incomingController();
    const panel = {};
    const first = showFixture(root, incoming, panel);
    await first.show("a.md");
    incoming.setSideBySide(first.preview, true);
    // A switch to a document of another root recreates the session; the panel is the same.
    const second = showFixture(root, incoming, panel);
    assert.equal(await second.show("b.md"), true);
    const other = showFixture(root, incoming);
    assert.equal(await other.show("b.md"), false, "the choice is not shared between two panels");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
