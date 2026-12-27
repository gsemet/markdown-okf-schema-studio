/**
 * The settings a repository must not set (CR 605), through the session factory and the preview
 * manager: a real session is created, renders its document and shows the page, on a host with the
 * `SettingScopes` port (a repository value is ignored and named) and on a host without it (the
 * values are the host application's own: the JAR starts, an outside link resolves, no status line).
 * The relative `jarPath` status line shows with and without a diagram.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import type { HostDocument } from "../../src/host-api/documentStore";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import type { SettingLevels } from "../../src/host-api/settingScopes";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { fakeRunner } from "../core/render/plantUmlFakes";
import { recordingLogger } from "./memoryPorts";
import { nodeHostPorts } from "./nodeHostPorts";
import { pageText } from "../../src/core/preview/pageParts";

const USE_JAR = "markdownOkfSchemaStudio.plantuml.useJar";
const JAR_PATH = "markdownOkfSchemaStudio.plantuml.jarPath";
const OUTSIDE = "markdownOkfSchemaStudio.frontmatter.allowOutsideWorkspaceLinks";
const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });

const DIAGRAM = "```plantuml\n@startuml\nAlice -> Bob: hello\n@enduml\n```\n";
const LINK = `okf-link:${encodeURIComponent(JSON.stringify({ fieldPath: "see" }))}`;

let sandbox = "";
let ws = "";
let outside = "";
let jar = "";

beforeEach(() => {
  sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "restricted-session-")));
  ws = path.join(sandbox, "ws");
  outside = path.join(sandbox, "outside");
  jar = path.join(sandbox, "plantuml.jar");
  fs.mkdirSync(path.join(ws, "_schema"), { recursive: true });
  fs.mkdirSync(outside);
  fs.writeFileSync(jar, "");
  fs.writeFileSync(path.join(outside, "target.md"), "# Target\n");
  fs.writeFileSync(path.join(ws, "_schema", "note.schema.yaml"), [
    "type: object",
    "properties:",
    "  type: { const: note }",
    "  see: { type: string, x-okf-link: { resolution: document-relative, syntax: plain } }",
    "required: [type]",
    "",
  ].join("\n"));
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

interface FixtureOptions {
  /** The values the host answers. */
  settings: Record<string, unknown>;
  /** The levels the `SettingScopes` port answers; absent: the host has no port. */
  levels?: Record<string, SettingLevels>;
  /** The Markdown after the frontmatter. */
  body?: string;
}

/** A session on a host whose settings are `options`, rendered and shown. */
async function shownSession(options: FixtureOptions) {
  const store = createMemoryDocumentStore();
  const text = `---\ntype: note\nsee: ../outside/target.md\n---\n# Doc\n\n${options.body ?? "Plain text.\n"}`;
  const file = path.join(ws, "doc.md");
  fs.writeFileSync(file, text);
  const document: HostDocument = store.add("file:///ws/doc.md", text, file);
  const runner = fakeRunner();
  const errors: string[] = [];
  const levels = options.levels;
  const host = {
    ...nodeHostPorts,
    files: createNodeFileSystem(),
    schemaFiles: nodeSchemaFiles,
    documents: store,
    settings: {
      section: (section: string) => ({
        get: <T>(key: string, fallback: T): T => (options.settings[`${section}.${key}`] ?? fallback) as T,
      }),
      onDidChange: noEvent,
    },
    ...(levels === undefined
      ? {}
      : { settingScopes: { inspect: (section: string, key: string) => levels[`${section}.${key}`] ?? {}, write: () => Promise.resolve() } }),
    processes: runner,
    capabilities: { processes: true, editorPairing: false },
    theme: { kind: "light" },
    diagnostics: { create: () => ({ set: () => undefined, delete: () => undefined, dispose: () => undefined }) },
    logger: recordingLogger(errors),
    workspace: { trusted: true, folders: () => [{ path: ws }] },
    watcher: { watch: () => ({ onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => undefined }) },
    ui: { setPreviewEditing: () => undefined },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const panel = {
    visible: true,
    active: false,
    html: "",
    title: "",
    cspSource: "csp",
    assets: fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (name) => `webview://${name}` }),
    bundleRoot: path.join(sandbox, "bundle"),
    column: 1,
    setResourceRoots: () => undefined,
    postMessage: () => Promise.resolve(true),
    onDidReceiveMessage: noEvent,
    onDidChangeLayout: noEvent,
    onDidDispose: noEvent,
    onDidChangeViewState: noEvent,
    dispose: () => undefined,
  };
  const session: PreviewSession = manager.createSession(panel as never, document, { path: ws } as never);
  await manager.requestDocument(session, document);
  await manager.rendering.pendingShow(session);
  assert.deepEqual(errors, []);
  assert.equal(session.status, "success", session.webview.html);
  return { manager, session, runner, cleanup: () => manager.disposeAll(false) };
}

/** Waits for the deferred work that follows a render (the host's diagrams) to have run. */
async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 300));
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S3
test("with no port, useJar true starts the JAR, an outside link resolves and no status line shows", async () => {
  const run = await shownSession({
    settings: { [USE_JAR]: true, [JAR_PATH]: jar, [OUTSIDE]: true },
    body: DIAGRAM,
  });
  try {
    await settle();
    assert.equal(run.manager.plantUml.engineFor(run.session), "jar");
    assert.equal(run.runner.calls.length, 1, "the diagram went to the program");
    assert.ok(run.runner.calls[0]!.args.includes("-jar"), "a JAR is started");
    assert.ok(run.runner.calls[0]!.args.includes(jar), "the host's JAR path is the one started");
    assert.deepEqual(run.session.settingsDiagnostics, []);
    assert.ok(!pageText(run.session.webview).includes("user settings"), "no status line names a setting");
    const navigation = await run.manager.links.resolve(run.session, LINK);
    assert.deepEqual(navigation.kind, "local", JSON.stringify(navigation));
    assert.equal((navigation as { path: string }).path, path.join(outside, "target.md"));
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-007#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-007#S2
test("only the boolean true selects the JAR in a trusted workspace: every other value draws in the page and starts nothing", async () => {
  for (const [name, settings, engine, started] of [
    ["unset", { [JAR_PATH]: jar }, "builtin", 0],
    ["true", { [USE_JAR]: true, [JAR_PATH]: jar }, "jar", 1],
    ["the text true", { [USE_JAR]: "true", [JAR_PATH]: jar }, "builtin", 0],
    ["the number 1", { [USE_JAR]: 1, [JAR_PATH]: jar }, "builtin", 0],
  ] as const) {
    const run = await shownSession({ settings, body: DIAGRAM });
    try {
      await settle();
      assert.equal(run.manager.plantUml.engineFor(run.session), engine, name);
      assert.equal(run.runner.calls.length, started, `${name}: programs started`);
    } finally {
      run.cleanup();
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S3
test("with no port and allowOutsideWorkspaceLinks off, the outside link stays blocked", async () => {
  const run = await shownSession({ settings: {} });
  try {
    const navigation = await run.manager.links.resolve(run.session, LINK);
    assert.equal(navigation.kind, "blocked", JSON.stringify(navigation));
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
test("a repository useJar is ignored by the session: the built-in engine draws and the status region names it", async () => {
  const run = await shownSession({
    settings: { [USE_JAR]: true, [JAR_PATH]: jar },
    levels: { [USE_JAR]: { workspace: true }, [JAR_PATH]: { workspaceFolder: jar } },
    body: DIAGRAM,
  });
  try {
    await settle();
    assert.equal(run.manager.plantUml.engineFor(run.session), "builtin");
    assert.deepEqual(run.runner.calls, [], "no program started");
    const html = pageText(run.session.webview);
    assert.ok(html.includes(USE_JAR), "the status region names useJar");
    assert.ok(html.includes(JAR_PATH), "and jarPath");
    assert.ok(html.includes("user settings"));
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-020#S2
test("the status line of a repository setting shows on a preview with no diagram, through the factory", async () => {
  const run = await shownSession({
    settings: { [OUTSIDE]: true },
    levels: { [OUTSIDE]: { workspaceFolder: true } },
  });
  try {
    assert.ok(pageText(run.session.webview).includes(OUTSIDE));
    assert.ok(pageText(run.session.webview).includes("user settings"));
    assert.ok(!pageText(run.session.webview).includes("data-diagram-kind"), "the page has no diagram");
  } finally {
    run.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S12
for (const withScopes of [false, true]) {
  test(`a relative jarPath shows its status line on a page with no diagram (${withScopes ? "with" : "without"} a port)`, async () => {
    const run = await shownSession({
      settings: { [USE_JAR]: true, [JAR_PATH]: "tools/plantuml.jar" },
      ...(withScopes ? { levels: { [USE_JAR]: { user: true }, [JAR_PATH]: { user: "tools/plantuml.jar" } } } : {}),
    });
    try {
      const html = pageText(run.session.webview);
      assert.ok(html.includes("markdownOkfSchemaStudio.plantuml.jarPath must be an absolute path"), html);
      assert.ok(html.includes("tools/plantuml.jar"));
      assert.ok(!html.includes("data-diagram-kind"), "the page has no diagram");
      assert.deepEqual(run.runner.calls, [], "no program started");
    } finally {
      run.cleanup();
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S12
test("a relative jarPath does not show while the JAR engine is off, and an absolute one does not show at all", async () => {
  const off = await shownSession({ settings: { [JAR_PATH]: "tools/plantuml.jar" } });
  try {
    assert.ok(!pageText(off.session.webview).includes("must be an absolute path"));
  } finally {
    off.cleanup();
  }
  const absolute = await shownSession({ settings: { [USE_JAR]: true, [JAR_PATH]: jar } });
  try {
    assert.ok(!pageText(absolute.session.webview).includes("must be an absolute path"));
    assert.deepEqual(absolute.session.settingsDiagnostics, []);
  } finally {
    absolute.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-016#S12
test("a relative jarPath on a page with a diagram: the JAR does not start and the diagram gets the error once in the status", async () => {
  const run = await shownSession({
    settings: { [USE_JAR]: true, [JAR_PATH]: "tools/plantuml.jar" },
    body: DIAGRAM,
  });
  try {
    await settle();
    assert.deepEqual(run.runner.calls, [], "no program started");
    const html = pageText(run.session.webview);
    assert.ok(html.includes("must be an absolute path"), "the diagram or the status region says it");
    const lines = html.match(/tools\/plantuml\.jar" is relative/gu) ?? [];
    // The diagram's own error figure and one status line: the settings line is not repeated.
    assert.ok(lines.length <= 2, `the message shows at most on the diagram and once in the status (${lines.length})`);
  } finally {
    run.cleanup();
  }
});
