/**
 * Requirement tests of the PlantUML controller and its host gates: the include request gate, the
 * answer of an include request, the clearing of the include watch on a document switch, the include
 * bases a shown render adds, and the application of the host's diagrams. The controller runs against
 * recording fakes of the manager.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import type { PageToHostMessage } from "../../src/core/protocol/pageToHost";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { PlantUmlIncludeWatch } from "../../src/core/render/plantUmlIncludes";
import { renderPreviewDocument, type RenderResult, type RenderStage } from "../../src/core/render/renderPipeline";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { PageMessageDispatcher } from "../../src/session/pageMessages";
import { analysingFrontmatter } from "./analysingFrontmatter";
import type { FrontmatterController } from "../../src/session/features/frontmatter";
import { PlantUmlController } from "../../src/session/features/plantUml";
import { HostRequestController } from "../../src/session/features/hostRequests";
import { RenderingController } from "../../src/session/features/rendering";
import { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { createMemoryLogger } from "../../src/host-memory/memoryLogger";

const DOCUMENT = "file:///notes/doc.md";

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S4
test("an include request is handled for the current document even one render behind, and dropped otherwise", () => {
  const handled: string[] = [];
  const session = {
    disposed: false,
    restrictedReads: false,
    documentUri: DOCUMENT,
    stage: { activeDocumentIdentity: DOCUMENT, activeDocumentRevision: 4, requestId: 9 },
    edits: { active: undefined },
    page: {},
    scroll: {},
  } as unknown as PreviewSession;
  const manager = {
    live: new Set<unknown>([session]),
    matchesCurrent: PreviewManager.prototype.matchesCurrent,
    has: () => true,
  };
  const router = {
    dispatch: (message: PageToHostMessage) => {
      handled.push(message.type);
      return { handled: true, result: undefined };
    },
  };
  const dispatcher = new PageMessageDispatcher(manager as unknown as PreviewManager, router as never);
  const include = (documentId: string, revision: number, requestId: number): Record<string, unknown> => ({
    type: "previewPlantUmlInclude", documentId, revision, requestId, path: "a.puml", from: null, editId: "e1",
  });

  dispatcher.handle(session, include(DOCUMENT, 2, 3));
  assert.deepEqual(handled, ["previewPlantUmlInclude"], "a page behind by several renders is still answered");

  assert.equal(dispatcher.handle(session, include("file:///other.md", 4, 9)), undefined);
  assert.deepEqual(handled, ["previewPlantUmlInclude"]);

  (session as unknown as { disposed: boolean }).disposed = true;
  assert.equal(dispatcher.handle(session, include(DOCUMENT, 4, 9)), undefined);
  assert.deepEqual(handled, ["previewPlantUmlInclude"]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S6
test("an include request is answered once with the request's edit id: the file, or a refusal", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-include-"));
  try {
    const documentPath = path.join(root, "doc.md");
    fs.writeFileSync(path.join(root, "part.puml"), "@startuml\nA -> B\n@enduml\n");
    const posted: Array<Record<string, unknown>> = [];
    const preview = {
      workspaceRoot: root,
      dependencyWatch: { sync: () => undefined },
      plantUml: { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() },
      plantUmlEngineSettings: { useJar: false },
      postToPage: (message: Record<string, unknown>) => {
        posted.push(message);
        return Promise.resolve(true);
      },
    } as unknown as PreviewSession;
    const requests = Object.assign(Object.create(HostRequestController.prototype) as HostRequestController, {
      manager: { host: { logger: createMemoryLogger(), capabilities: { processes: true } } },
    });
    const manager = {
      host: { logger: createMemoryLogger(), capabilities: { processes: true }, workspace: { trusted: true }, files: createNodeFileSystem() },
      activePathOf: () => documentPath,
      canonicalPath: (value: string) => value,
      requests,
    };
    let handler: ((message: unknown, preview: PreviewSession) => unknown) | undefined;
    new PlantUmlController(manager as never).register({
      on: (type: string, callback: typeof handler) => {
        assert.equal(type, "previewPlantUmlInclude");
        handler = callback;
      },
    } as never);
    const request = (name: string, editId: string): Record<string, unknown> => ({
      type: "previewPlantUmlInclude", documentId: DOCUMENT, revision: 4, requestId: 9, path: name, from: null, editId,
    });

    await handler!(request("part.puml", "edit-1"), preview);
    assert.equal(posted.length, 1);
    assert.equal(posted[0]!.type, "previewPlantUmlIncludeResult");
    assert.equal(posted[0]!.editId, "edit-1");
    assert.equal(posted[0]!.ok, true);
    assert.equal(posted[0]!.id, path.join(fs.realpathSync(root), "part.puml"));
    assert.equal(posted[0]!.text, "@startuml\nA -> B\n@enduml\n");

    await handler!(request("../../etc/passwd", "edit-2"), preview);
    assert.equal(posted.length, 2);
    assert.equal(posted[1]!.editId, "edit-2");
    assert.equal(posted[1]!.ok, false);
    assert.equal(typeof posted[1]!.reason, "string");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S8
test("the include watch is emptied when the preview follows another document", () => {
  const includeWatch = new PlantUmlIncludeWatch();
  includeWatch.remember("/notes/included.puml");
  const session = {
    documentUri: "file:///notes/one.md",
    restrictedReads: false,
    workspaceRoot: "/notes",
    dependencyWatch: { sync: () => undefined },
    plantUml: { includeWatch, issuedIds: new PlantUmlIncludeWatch() },
    edits: { lock: { forgetPage: () => undefined }, watchedPageEditorId: "x" },
    queue: { cancel: () => undefined, clearLastGood: () => undefined },
    states: new Map(),
    state: undefined,
    panel: { title: "" },
  } as unknown as PreviewSession;
  const manager = {
    host: { capabilities: { processes: false }, workspace: { folderOf: () => ({ path: "/notes" }), trusted: true } },
    pathOf: () => "/notes/two.md",
    diagnostics: { clear: () => undefined },
    // The switch forgets the line marker of the old document (CR 456).
    scroll: { forgetLinesOutside: () => undefined },
    previewTitle: () => "Preview two",
    rendering: { showPending: () => undefined, refreshPreviewDocument: () => Promise.resolve() },
  };
  const switchDocument = (PreviewManager.prototype as unknown as {
    switchDocument(session: PreviewSession, document: unknown): void;
  }).switchDocument;

  session.plantUml.issuedIds.remember("/notes/issued.puml");
  new PlantUmlController(manager as never)
    .rememberRenderBases(session, { plantUmlBases: ["/notes/flow.puml"] } as unknown as RenderStage);
  assert.equal(session.plantUml.issuedIds.size, 2);

  switchDocument.call(manager, session, { id: "file:///notes/two.md", path: "/notes/two.md" });

  assert.equal(session.documentUri, "file:///notes/two.md");
  assert.equal(includeWatch.size, 0);
  assert.equal(includeWatch.has("/notes/included.puml"), false);
  assert.equal(session.plantUml.issuedIds.size, 0, "the issued ids and the render bases are forgotten");
});

/** A real render of `text` as `documentPath`, with the bundled PlantUML engine. */
function renderDocument(root: string, documentPath: string, text: string): Promise<RenderResult> {
  return renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => text },
    workspaceRoot: root,
    requestId: 9,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
}

function writeFiles(root: string, files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S8
// @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S8
test("the includes of a {uml} file and of an included document's fence are served from the bases of the render", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-include-base-")));
  try {
    writeFiles(root, {
      "diagrams/flow.puml": "@startuml\n!include parts/style.iuml\nA -> B\n@enduml\n",
      "diagrams/parts/style.iuml": "!include colors.iuml\nskinparam shadowing false\n",
      "diagrams/parts/colors.iuml": "skinparam ArrowColor red\n",
      "sub/part.md": "```{uml} inner.puml\n```\n\n```plantuml\n!include local.iuml\nA -> B\n```\n",
      "sub/inner.puml": "@startuml\nX -> Y\n@enduml\n",
      "sub/local.iuml": "skinparam monochrome true\n",
    });
    const documentPath = path.join(root, "page.md");
    const result = await renderDocument(root, documentPath,
      "```{uml} diagrams/flow.puml\n```\n\n```{include} sub/part.md\n```\n");
    const posted: Array<Record<string, unknown>> = [];
    const preview = {
      workspaceRoot: root,
      dependencyWatch: { sync: () => undefined },
      plantUml: { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() },
      plantUmlEngineSettings: { useJar: false },
      postToPage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); },
    } as unknown as PreviewSession;
    const requests = Object.assign(Object.create(HostRequestController.prototype) as HostRequestController, {
      manager: { host: { logger: createMemoryLogger(), capabilities: { processes: true } } },
    });
    const manager = {
      host: { logger: createMemoryLogger(), capabilities: { processes: true }, workspace: { trusted: true }, files: createNodeFileSystem() },
      activePathOf: () => documentPath,
      canonicalPath: (value: string) => value,
      requests,
    };
    let handler: ((message: unknown, preview: PreviewSession) => unknown) | undefined;
    const controller = new PlantUmlController(manager as never);
    controller.register({ on: (_type: string, callback: typeof handler) => { handler = callback; } } as never);
    const ask = async (name: string, from: string): Promise<Record<string, unknown>> => {
      await handler!({
        type: "previewPlantUmlInclude", documentId: DOCUMENT, revision: 4, requestId: 9, path: name, from, editId: "e1",
      }, preview);
      return posted.at(-1)!;
    };
    const flow = path.join(root, "diagrams", "flow.puml");
    const part = path.join(root, "sub", "part.md");
    const refusal = "PlantUML file parts/style.iuml could not be read.";

    controller.rememberRenderBases(preview, result.stage);

    const style = await ask("parts/style.iuml", flow);
    assert.equal(style.ok, true, `the {uml} file is a base: ${String(style.reason)}`);
    assert.equal(style.text, "!include colors.iuml\nskinparam shadowing false\n");
    const colors = await ask("colors.iuml", style.id as string);
    assert.equal(colors.ok, true, `a nested include is served: ${String(colors.reason)}`);
    assert.equal(colors.text, "skinparam ArrowColor red\n");
    const local = await ask("local.iuml", part);
    assert.equal(local.ok, true, `the included document is a base: ${String(local.reason)}`);
    assert.equal(local.text, "skinparam monochrome true\n");
    const invented = await ask("parts/style.iuml", path.join(root, "diagrams", "other.puml"));
    assert.deepEqual([invented.ok, invented.reason], [false, refusal], "an invented from is refused");

    for (let index = 0; index < 1024; index += 1) {
      preview.plantUml.issuedIds.remember(path.join(root, `other-${index}.puml`));
    }
    const dropped = await ask("parts/style.iuml", flow);
    assert.deepEqual([dropped.ok, dropped.reason], [false, refusal], "a dropped base is refused");
    controller.rememberRenderBases(preview, result.stage);
    assert.equal((await ask("parts/style.iuml", flow)).ok, true, "a render applied again brings its base back");
    result.stage.dispose();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S8
test("the include of a .puml image link is served from the base the render reported for the link", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-link-base-")));
  try {
    writeFiles(root, {
      "diagrams/flow.puml": "@startuml\n!include parts/style.iuml\nA -> B\n@enduml\n",
      "diagrams/parts/style.iuml": "skinparam shadowing false\n",
    });
    const documentPath = path.join(root, "page.md");
    const result = await renderDocument(root, documentPath, "![flow](diagrams/flow.puml)\n");
    const flow = path.join(root, "diagrams", "flow.puml");
    assert.deepEqual(result.stage.plantUmlBases, [flow], "the link, with no directive, reports its base");
    const posted: Array<Record<string, unknown>> = [];
    const preview = {
      workspaceRoot: root,
      dependencyWatch: { sync: () => undefined },
      plantUml: { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() },
      plantUmlEngineSettings: { useJar: false },
      postToPage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); },
    } as unknown as PreviewSession;
    const requests = Object.assign(Object.create(HostRequestController.prototype) as HostRequestController, {
      manager: { host: { logger: createMemoryLogger(), capabilities: { processes: true } } },
    });
    const manager = {
      host: { logger: createMemoryLogger(), capabilities: { processes: true }, workspace: { trusted: true }, files: createNodeFileSystem() },
      activePathOf: () => documentPath,
      canonicalPath: (value: string) => value,
      requests,
    };
    let handler: ((message: unknown, preview: PreviewSession) => unknown) | undefined;
    const controller = new PlantUmlController(manager as never);
    controller.register({ on: (_type: string, callback: typeof handler) => { handler = callback; } } as never);
    const ask = async (name: string, from: string): Promise<Record<string, unknown>> => {
      await handler!({
        type: "previewPlantUmlInclude", documentId: DOCUMENT, revision: 4, requestId: 9, path: name, from, editId: "e1",
      }, preview);
      return posted.at(-1)!;
    };

    const before = await ask("parts/style.iuml", flow);
    assert.equal(before.ok, false, "no base is accepted before the render's bases are remembered");
    controller.rememberRenderBases(preview, result.stage);
    const style = await ask("parts/style.iuml", flow);
    assert.equal(style.ok, true, `the link's file is a base: ${String(style.reason)}`);
    assert.equal(style.text, "skinparam shadowing false\n");
    const invented = await ask("parts/style.iuml", path.join(root, "diagrams", "other.puml"));
    assert.deepEqual([invented.ok, invented.reason], [false, "PlantUML file parts/style.iuml could not be read."], "an invented from is refused");
    result.stage.dispose();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * A finished render of a `{uml}` file diagram and a `RenderingController` that can show it:
 * `shown` records, for each page given to the webview, whether the render's bases were accepted by
 * then; `duringPageBuild.run` runs once, at the first file lookup of the show (its last wait).
 */
async function showFixture(root: string) {
  writeFiles(root, { "flow.puml": "@startuml\nA -> B\n@enduml\n", "image.png": "png" });
  const documentPath = path.join(root, "doc.md");
  const result = await renderDocument(root, documentPath, "```{uml} flow.puml\n```\n\n![image](image.png)\n");
  const identity = result.stage.activeDocumentIdentity;
  const nodeFiles = createNodeFileSystem();
  const duringPageBuild: { run?: () => void } = {};
  const files = new Proxy(nodeFiles, {
    get: (target, key) => {
      const member = Reflect.get(target, key) as unknown;
      return typeof member !== "function" ? member : (...args: unknown[]): unknown => {
        const run = duringPageBuild.run;
        duringPageBuild.run = undefined;
        run?.();
        return Reflect.apply(member, target, args);
      };
    },
  });
  const preview = {
    disposed: false,
    documentUri: identity,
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
    panel: {
      assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (file) => `webview://${file}` }),
      setResourceRoots: () => undefined,
    },
  } as unknown as PreviewSession;
  const manager = {
    has: () => true,
    host: { schemaFiles: nodeSchemaFiles, files, documents: { idOf: () => undefined } },
    scroll: { initialAnchorLine: () => undefined, takePendingPin: () => undefined, visibleEditorFor: () => undefined, inSourceStudioPair: () => false },
    choices: { initialPaletteMode: () => "auto" },
    view: { carriedViewOf: () => undefined },
    previewTitle: () => "doc",
    frontmatter: undefined as unknown as FrontmatterController,
    diagnostics: { publish: () => undefined },
    incoming: { schedule: () => undefined, sideBySideChoice: () => false },
    studio: { bootFields: () => ({}) },
    comments: { schedule: () => undefined },
    plantUml: Object.assign(new PlantUmlController({} as never), { scheduleDeferredWork: () => undefined }),
  };
  manager.frontmatter = analysingFrontmatter(manager);
  const shown: boolean[] = [];
  const controller = Object.assign(new RenderingController(manager as never), {
    runtimeContext: () => ({ documentId: identity, revision: 1, requestId: 9, activeSourceFile: documentPath }),
    clearPendingOverlay: () => undefined,
    assignWebviewHtml: () => {
      shown.push(result.stage.plantUmlBases.every((base) => preview.plantUml.issuedIds.has(base)));
    },
  });
  return { controller, preview, result, shown, duringPageBuild };
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
test("a show accepts the include bases of its render before it gives the page the content", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-show-base-")));
  try {
    const { controller, preview, result, shown } = await showFixture(root);
    assert.deepEqual(result.stage.plantUmlBases, [path.join(root, "flow.puml")]);

    await controller.updatePreview(preview, result);

    assert.deepEqual(shown, [true], "the page's first include request already names an accepted base");
    result.stage.dispose();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S8
test("a render the preview drops, after a switch during the show, leaves no include base", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-show-switch-")));
  try {
    const { controller, preview, result, shown, duringPageBuild } = await showFixture(root);
    assert.deepEqual(result.stage.plantUmlBases, [path.join(root, "flow.puml")], "the render to drop has a base");
    let acceptedBeforeSwitch: number | undefined;
    duringPageBuild.run = () => {
      acceptedBeforeSwitch = preview.plantUml.issuedIds.size;
      // What a document switch does to the session while the show waits.
      (preview as { documentUri: string }).documentUri = "file:///notes/other.md";
      preview.plantUml.issuedIds.clear();
    };

    await controller.updatePreview(preview, result);

    assert.equal(acceptedBeforeSwitch, 0, "no base is accepted before the page is built");
    assert.deepEqual(shown, [], "the show is dropped");
    assert.equal(preview.plantUml.issuedIds.size, 0, "none of the dropped render's bases is accepted");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function applyFixture(current: boolean): {
  controller: PlantUmlController;
  preview: PreviewSession;
  result: unknown;
  set: Array<{ html: string; diagnostics: Array<Record<string, unknown>> }>;
  rendering: object;
} {
  const set: Array<{ html: string; diagnostics: Array<Record<string, unknown>> }> = [];
  const stage = { activeDocumentIdentity: DOCUMENT, activeDocumentPath: "/notes/doc.md", requestId: 9 };
  const result = { stage, diagnostics: [] };
  const preview = {
    disposed: false,
    documentUri: DOCUMENT,
    stage: current ? stage : { ...stage },
    status: "success",
    shownStatus: undefined,
    settingsDiagnostics: [],
    page: { enrichmentGeneration: 1, readyRequestId: 0 },
    configuration: { incrementalUpdates: false },
    webview: {
      html: '<html><body><figure class="myst-diagram-figure myst-plantuml-figure"><div class="myst-diagram myst-plantuml-diagram" data-diagram-kind="plantuml">A</div></figure></body></html>',
      diagnostics: [],
    },
  } as unknown as PreviewSession;
  const real = new RenderingController({ has: () => true } as never);
  const manager = {
    rendering: {
      isCurrentRender: real.isCurrentRender.bind(real),
      setPanelHtml: (_preview: unknown, html: string, diagnostics: Array<Record<string, unknown>>) => set.push({ html, diagnostics }),
    },
  };
  return { controller: new PlantUmlController(manager as never), preview, result, set, rendering: manager.rendering };
}

const applyOf = (controller: PlantUmlController): (
  preview: PreviewSession, result: unknown, generation: number, plantUml: unknown,
) => void => (controller as unknown as { apply: never }).apply;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-017#S7
test("each failing JAR diagram is also a plantuml-render warning with the document path", () => {
  const { controller, preview, result, set } = applyFixture(true);
  const plantUml = {
    diagrams: [{ status: "error", message: "boom", line: 3 }],
    diagnostics: [
      { message: "boom", severity: "warning", line: 3 },
      { message: "no java", severity: "warning", line: 8 },
    ],
  };

  applyOf(controller).call(controller, preview, result, 1, plantUml);

  assert.equal(set.length, 1);
  assert.deepEqual(set[0]!.diagnostics.map((item) => [item.code, item.file, item.line]), [
    ["plantuml-render", "/notes/doc.md", 3],
    ["plantuml-render", "/notes/doc.md", 8],
  ]);
  assert.match(set[0]!.html, /data-sphinx-preview-diagnostic-code="plantuml-render"/u);

  const ok = applyFixture(true);
  applyOf(ok.controller).call(ok.controller, ok.preview, ok.result, 1, {
    diagrams: [{ status: "rendered", svg: "<svg></svg>" }],
    diagnostics: [],
  });
  assert.equal(ok.set.length, 1);
  assert.deepEqual(ok.set[0]!.diagnostics, []);
  assert.doesNotMatch(ok.set[0]!.html, /plantuml-render/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S6
test("JAR results of a render that is no longer the current one are dropped", () => {
  const plantUml = { diagrams: [{ status: "rendered", svg: "<svg></svg>" }], diagnostics: [] };

  const stale = applyFixture(false);
  applyOf(stale.controller).call(stale.controller, stale.preview, stale.result, 1, plantUml);
  assert.equal(stale.set.length, 0, "a superseded render takes nothing");

  const older = applyFixture(true);
  applyOf(older.controller).call(older.controller, older.preview, older.result, 0, plantUml);
  assert.equal(older.set.length, 0, "a superseded generation takes nothing");

  const current = applyFixture(true);
  applyOf(current.controller).call(current.controller, current.preview, current.result, 1, plantUml);
  assert.equal(current.set.length, 1);
  assert.match(current.set[0]!.html, /myst-plantuml-image/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S5
test("JAR results reach a ready page as a content patch, and otherwise as the whole page", () => {
  // A page with the content container a patch replaces, as the preview builds it.
  const ready = '<!doctype html><html><head></head><body><main id="sphinx-myst-preview-content">'
    + '<div class="myst-diagram myst-plantuml-diagram" data-diagram-kind="plantuml">A</div></main></body></html>';
  const picture = { diagrams: [{ status: "rendered", svg: "<svg></svg>" }], diagnostics: [] as unknown[] };
  const apply = (options: { incremental?: boolean; ready?: number; html?: string; answer?: typeof picture } = {}) => {
    const fixture = applyFixture(true);
    const patches: Array<{ contentHtml: string }> = [];
    Object.assign(fixture.rendering, {
      clearPendingOverlay: () => undefined,
      postContentPatch: (_preview: unknown, _from: unknown, _to: unknown, patch: { contentHtml: string }) => patches.push(patch),
    });
    Object.assign(fixture.preview.configuration, { incrementalUpdates: options.incremental ?? true });
    fixture.preview.page.readyRequestId = options.ready ?? 9;
    fixture.preview.webview.html = options.html ?? ready;
    applyOf(fixture.controller).call(fixture.controller, fixture.preview, fixture.result, 1, options.answer ?? picture);
    return { patches: patches.length, pages: fixture.set.length, patched: patches[0]?.contentHtml ?? "" };
  };
  const outcome = (options: Parameters<typeof apply>[0]) => {
    const { patches, pages } = apply(options);
    return { patches, pages };
  };

  assert.deepEqual(outcome({}), { patches: 1, pages: 0 }, "a ready page takes the diagrams in place");
  assert.match(apply().patched, /myst-plantuml-image/u);
  const tooMany = Array.from({ length: 501 }, (_, line) => ({ message: "boom", severity: "warning", line }));
  assert.deepEqual(outcome({ answer: { ...picture, diagnostics: tooMany } }), { patches: 0, pages: 1 }, "status lines that do not fit a patch");
  assert.deepEqual(outcome({ incremental: false }), { patches: 0, pages: 1 });
  assert.deepEqual(outcome({ ready: 8 }), { patches: 0, pages: 1 }, "a page not ready for the stage");
  const bare = '<html><body><div class="myst-diagram myst-plantuml-diagram">A</div></body></html>';
  assert.deepEqual(outcome({ html: bare }), { patches: 0, pages: 1 }, "no content patch can be planned");
  assert.deepEqual(outcome({ html: "<html><body><p>x</p></body></html>" }), { patches: 0, pages: 0 }, "nothing changes and nothing to say");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S3
test("an include request is refused for the Java engine and for a file id the host never issued", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-include-gate-")));
  try {
    const documentPath = path.join(root, "doc.md");
    fs.writeFileSync(path.join(root, "part.puml"), "@startuml\nA -> B\n@enduml\n");
    fs.writeFileSync(path.join(root, "next.puml"), "@startuml\nB -> C\n@enduml\n");
    const posted: Array<Record<string, unknown>> = [];
    const preview = {
      workspaceRoot: root,
      dependencyWatch: { sync: () => undefined },
      plantUml: { includeWatch: new PlantUmlIncludeWatch(), issuedIds: new PlantUmlIncludeWatch() },
      plantUmlEngineSettings: { useJar: true },
      postToPage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); },
    } as unknown as PreviewSession;
    const requests = Object.assign(Object.create(HostRequestController.prototype) as HostRequestController, {
      manager: { host: { logger: createMemoryLogger(), capabilities: { processes: true } } },
    });
    const manager = {
      host: { logger: createMemoryLogger(), capabilities: { processes: true }, workspace: { trusted: true }, files: createNodeFileSystem() },
      activePathOf: () => documentPath,
      canonicalPath: (value: string) => value,
      requests,
    };
    let handler: ((message: unknown, preview: PreviewSession) => unknown) | undefined;
    new PlantUmlController(manager as never).register({ on: (_type: string, callback: typeof handler) => { handler = callback; } } as never);
    const ask = (name: string, from: string | null, editId: string): Record<string, unknown> => ({
      type: "previewPlantUmlInclude", documentId: DOCUMENT, revision: 4, requestId: 9, path: name, from, editId,
    });

    await handler!(ask("part.puml", null, "e1"), preview);
    assert.equal(posted[0]!.ok, false, "the Java engine reads includes itself: the host serves none");

    (preview as unknown as { plantUmlEngineSettings: { useJar: boolean } }).plantUmlEngineSettings = { useJar: false };
    await handler!(ask("next.puml", path.join(root, "part.puml"), "e2"), preview);
    assert.equal(posted[1]!.ok, false, "a from the host never issued is refused");

    await handler!(ask("part.puml", null, "e3"), preview);
    assert.equal(posted[2]!.ok, true);
    await handler!(ask("next.puml", posted[2]!.id as string, "e4"), preview);
    assert.equal(posted[3]!.ok, true, `a from the host issued is served: ${String(posted[3]!.reason)}`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-012#S2
test("the host remembers the canonical path of a served include and of a missing one, and nothing for a refused one", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "diag-req-watch-"));
  try {
    const real = fs.realpathSync(root);
    const documentPath = path.join(real, "doc.md");
    fs.writeFileSync(path.join(real, "part.puml"), "@startuml\nA -> B\n@enduml\n");
    const includeWatch = new PlantUmlIncludeWatch();
    const preview = {
      workspaceRoot: real,
      dependencyWatch: { sync: () => undefined },
      plantUml: { includeWatch, issuedIds: new PlantUmlIncludeWatch() },
      plantUmlEngineSettings: { useJar: false },
      postToPage: () => Promise.resolve(true),
    } as unknown as PreviewSession;
    const requests = Object.assign(Object.create(HostRequestController.prototype) as HostRequestController, {
      manager: { host: { logger: createMemoryLogger(), capabilities: { processes: true } } },
    });
    const canonicalized: string[] = [];
    const manager = {
      host: { logger: createMemoryLogger(), capabilities: { processes: true }, workspace: { trusted: true }, files: createNodeFileSystem() },
      activePathOf: () => documentPath,
      // The step under test: every watched path goes through the manager's canonical form.
      canonicalPath: (value: string) => {
        canonicalized.push(value);
        return `canonical:${value}`;
      },
      requests,
    };
    let handler: ((message: unknown, preview: PreviewSession) => unknown) | undefined;
    new PlantUmlController(manager as never).register({ on: (_type: string, callback: typeof handler) => { handler = callback; } } as never);
    const request = (name: string, editId: string): Record<string, unknown> => ({
      type: "previewPlantUmlInclude", documentId: DOCUMENT, revision: 4, requestId: 9, path: name, from: null, editId,
    });

    await handler!(request("part.puml", "edit-1"), preview);
    await handler!(request("later.puml", "edit-2"), preview);
    assert.deepEqual(canonicalized, [path.join(real, "part.puml"), path.join(real, "later.puml")]);
    assert.equal(includeWatch.has(`canonical:${path.join(real, "part.puml")}`), true, "the served file, by its canonical path");
    assert.equal(includeWatch.has(`canonical:${path.join(real, "later.puml")}`), true, "the missing candidate, for its creation");
    assert.equal(includeWatch.size, 2);

    await handler!(request("../../outside.puml", "edit-3"), preview);
    assert.equal(includeWatch.size, 2, "nothing is remembered for a file outside the folders");
    assert.equal(canonicalized.length, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
