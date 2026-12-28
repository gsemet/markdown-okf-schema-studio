/**
 * A session on a host without `SchemaFiles` whose files answer late, as those of a remote server do:
 * the schema folder is preloaded through the `FileSystem` port before each analysis.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { analyzeFrontmatter, type FrontmatterResult, type SchemaFiles } from "../../src/core/frontmatter/okfFrontmatter";
import { noSchemaFiles } from "../../src/core/frontmatter/schemaFiles";
import { resetSchemaRegistryForTests } from "../../src/core/frontmatter/schemaRegistry";
import { resetRenderHooksForTests, setRenderOverrideForTests } from "../../src/core/render/renderPipeline";
import type { FileSystem } from "../../src/host-api/fileSystem";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryHostPorts } from "../../src/host-memory/memoryHostPorts";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { PreviewManager } from "../../src/session/previewManager";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { createPlatformMemoryFileSystem, type PlatformMemoryFileSystem } from "../shared/memoryHostPaths";

const ROOT = path.resolve("/ws");
const DOCUMENT = path.join(ROOT, "docs", "a.md");
// The document says `note`: the file is chosen whatever the case of its stem.
const SCHEMA = path.join(ROOT, "_schema", "Note.schema.yaml");
const STATUS = path.join(ROOT, "_schema", "defs", "status.json");
const OUTSIDE = path.join(ROOT, "outside.schema.json");

const TEXT = "---\ntype: note\nstatus: wrong\n---\n# A\n";
const schemaText = (required: string, statusRef = "defs/status"): string =>
  `type: object\nrequired: [${required}]\nproperties:\n  status:\n    $ref: "${statusRef}"\n`;
const STATUS_TEXT = "{ \"type\": \"string\", \"enum\": [\"draft\", \"done\"] }\n";

beforeEach(() => resetSchemaRegistryForTests());
afterEach(() => resetRenderHooksForTests());

const noEvent = (): { dispose(): void } => ({ dispose: () => undefined });
const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1));

/** The files of `memory`, every answer late and every call recorded; `withoutTimes` gives no `mtimeMs`. */
function delayed(memory: PlatformMemoryFileSystem, calls: string[], withoutTimes: boolean): FileSystem {
  const answer = async <T>(call: string, target: string, run: () => Promise<T>): Promise<T> => {
    calls.push(`${call} ${target}`);
    await later();
    return run();
  };
  return {
    stat: (file) => answer("stat", file, async () => {
      const { kind, size, mtimeMs } = await memory.stat(file);
      return withoutTimes || mtimeMs === undefined ? { kind, size } : { kind, size, mtimeMs };
    }),
    readFile: (file) => answer("readFile", file, () => memory.readFile(file)),
    readFilePrefix: (file, maxBytes) => answer("readFilePrefix", file, () => memory.readFilePrefix(file, maxBytes)),
    writeFile: (file, data) => answer("writeFile", file, () => memory.writeFile(file, data)),
    readDirectory: (directory) => answer("readDirectory", directory, () => memory.readDirectory(directory)),
    rename: (from, to, options) => answer("rename", from, () => memory.rename(from, to, options)),
    delete: (file) => answer("delete", file, () => memory.delete(file)),
    isSymbolicLink: (file) => answer("isSymbolicLink", file, () => memory.isSymbolicLink(file)),
    realpath: (file) => answer("realpath", file, () => memory.realpath(file)),
  };
}

interface Options {
  schemaFiles?: SchemaFiles;
  withoutTimes?: boolean;
  statusRef?: string;
}

/** One preview of the document on a manager whose host is in memory. */
function fixture(options: Options = {}) {
  const memory = createPlatformMemoryFileSystem();
  memory.addFile(DOCUMENT, TEXT, 1);
  memory.addFile(SCHEMA, schemaText("title", options.statusRef), 1);
  memory.addFile(STATUS, STATUS_TEXT, 1);
  memory.addFile(OUTSIDE, STATUS_TEXT, 1);
  const calls: string[] = [];
  const errors: string[] = [];
  const store = createMemoryDocumentStore();
  const document = store.add(store.idOf(DOCUMENT), TEXT, DOCUMENT);
  const ports = createMemoryHostPorts(memory.memory);
  const host = {
    files: delayed(memory, calls, options.withoutTimes === true),
    ...(options.schemaFiles ? { schemaFiles: options.schemaFiles } : {}),
    documents: store,
    renderQueues: ports.renderQueues,
    linkedTargets: ports.linkedTargets,
    paths: { canonicalPath: (file: string) => path.normalize(file), sourceExists: () => true, userName: () => undefined },
    settings: { section: () => ({ get: <T>(_key: string, fallback: T): T => fallback }) },
    capabilities: { processes: false, editorPairing: false },
    workspace: { trusted: true, folders: () => [{ path: ROOT }], folderOf: () => ({ path: ROOT }) },
    watcher: {
      watch: () => ({ onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => undefined }),
    },
    editors: { visible: () => [] },
    // The marks of the lines that differ from HEAD are posted after a delay, which a loaded machine reaches.
    vcs: { headText: () => Promise.resolve(undefined) },
    theme: { kind: "light" },
    ui: { setPreviewEditing: () => undefined },
    diagnostics: { set: () => undefined, delete: () => undefined, clear: () => undefined },
    logger: { error: (message: string, error?: unknown) => void errors.push(`${message} ${(error as Error)?.stack ?? ""}`), warn: () => undefined, info: () => undefined },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  manager.scroll.restorePreviewState = (() => undefined) as never;
  manager.scroll.visibleEditorFor = (() => undefined) as never;
  manager.scroll.inSourceStudioPair = (() => false) as never;
  manager.diagnostics.publish = (() => undefined) as never;
  manager.rendering.assignWebviewHtml = (() => undefined) as never;
  setRenderOverrideForTests(() => Promise.resolve({ html: "<p>x</p>" }));
  const panel = {
    visible: true,
    active: false,
    html: "",
    title: "",
    cspSource: "csp",
    bundleRoot: undefined,
    column: 1,
    assets: fakeAssetResolver({ cspSource: "csp", url: (file) => `webview://${file}` }),
    setResourceRoots: () => undefined,
    postMessage: () => Promise.resolve(true),
    onDidReceiveMessage: noEvent,
    onDidChangeLayout: noEvent,
    onDidDispose: noEvent,
    onDidChangeViewState: noEvent,
    dispose: () => undefined,
  };
  const session = manager.createSession(panel as never, document, { path: ROOT } as never);
  /** Renders the document and gives the frontmatter analysis the page was shown with. */
  const render = async (): Promise<FrontmatterResult> => {
    await manager.requestDocument(session, document);
    await manager.rendering.pendingShow(session);
    assert.deepEqual(errors, []);
    return session.frontmatter.result!;
  };
  /** An edit of the document, so that the next render is a new one. */
  const edit = async (): Promise<void> => {
    await store.applyEdits(document, [{ start: document.getText().length, end: document.getText().length, text: "\nMore.\n" }]);
  };
  const dispose = (): void => manager.disposeAll(false);
  return { memory, calls, manager, session, render, edit, dispose };
}

const missing = (result: FrontmatterResult): readonly string[] => result.missingRequiredFields;
const statusIssues = (result: FrontmatterResult): string[] =>
  result.fields.find((field) => field.name === "status")?.issues.map((issue) => issue.message) ?? [];

// @tests_req SwRS-MDOKFSTUDIO-FM-006#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-007#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-008#S4
test("the page is validated against a schema preloaded from late files, and a changed schema is seen by its new time", async () => {
  const f = fixture();
  try {
    const first = await f.render();
    assert.equal(first.schemaFound, true);
    assert.deepEqual(missing(first), ["title"]);
    assert.equal(statusIssues(first).length, 1, "the enum comes from the referenced file");

    // The same size: only the modification time tells the two files apart.
    f.memory.addFile(SCHEMA, schemaText("owner"), 2);
    await f.edit();
    assert.deepEqual(missing(await f.render()), ["owner"]);
  } finally {
    f.dispose();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-006#S2
test("without modification times a change of the same size is seen after a refresh, not before", async () => {
  const f = fixture({ withoutTimes: true });
  try {
    assert.deepEqual(missing(await f.render()), ["title"]);
    f.memory.addFile(SCHEMA, schemaText("owner"), 2);
    await f.edit();
    assert.deepEqual(missing(await f.render()), ["title"]);

    f.manager.prepareRefresh(f.session);
    await f.edit();
    assert.deepEqual(missing(await f.render()), ["owner"]);
  } finally {
    f.dispose();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-007#S11
test("a reference to a file outside the schema folder is refused as on a disk, and that file is not read", async () => {
  const f = fixture({ statusRef: "../outside.schema.json" });
  const disk = fs.mkdtempSync(path.join(os.tmpdir(), "preloaded-schemas-"));
  try {
    fs.mkdirSync(path.join(disk, "_schema"));
    fs.writeFileSync(path.join(disk, "_schema", "note.schema.yaml"), schemaText("title", "../outside.schema.json"));
    fs.writeFileSync(path.join(disk, "outside.schema.json"), STATUS_TEXT);
    const onDisk = analyzeFrontmatter({ schemaFiles: nodeSchemaFiles, filePath: path.join(disk, "a.md"), sourceText: TEXT, stopDir: disk, inspectLinks: false, strictAdditionalProperties: false });
    assert.ok(
      onDisk.info.some((entry) => entry.message.includes("leaves the schema folder")),
      `the disk host refuses the reference: ${JSON.stringify(onDisk.info)}`,
    );

    const preloaded = await f.render();

    assert.deepEqual(preloaded.info, onDisk.info);
    assert.deepEqual(statusIssues(preloaded), statusIssues(onDisk));
    assert.ok(f.calls.includes(`stat ${OUTSIDE}`), "the file is known to exist");
    assert.ok(!f.calls.includes(`readFile ${OUTSIDE}`), "its text is not read");
  } finally {
    f.dispose();
    fs.rmSync(disk, { recursive: true, force: true });
  }
});

test("a host that gives noSchemaFiles gets no schema and no file is asked for one", async () => {
  const f = fixture({ schemaFiles: noSchemaFiles });
  try {
    assert.equal((await f.render()).schemaFound, false);
    assert.equal(f.manager.schemaPreload, undefined);
    assert.deepEqual(f.calls.filter((call) => call.includes("_schema")), []);
  } finally {
    f.dispose();
  }
});
