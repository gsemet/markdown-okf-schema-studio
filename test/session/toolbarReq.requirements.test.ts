/**
 * Requirement tests of the toolbar-navigation scope at host level: links, Back / Next, view
 * preferences, link discovery and scroll sync. A real `PreviewManager` runs over a small fake host;
 * messages go through `handlePageMessage`, so the gates, the validators and the handlers are the
 * production ones.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { HostDocument } from "../../src/host-api/documentStore";
import type { HostServices } from "../../src/host-api/index";
import { nodeHostPorts } from "./nodeHostPorts";
import type { PanelGroups, PreviewPanel } from "../../src/host-api/previewPanel";
import type { PairedEditor } from "../../src/host-api/textEditors";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { PENDING_LINE_WINDOW_MS } from "../../src/core/navigation/pendingLine";
import { PreviewManager } from "../../src/session/previewManager";
import { createPreviewNavigator } from "../../src/session/previewNavigator";
import { PreviewSession } from "../../src/session/previewSession";
import { needsSymlinks } from "../shared/symlinks";

const files = createNodeFileSystem();

interface Fixture {
  readonly root: string;
  readonly manager: PreviewManager;
  readonly preview: PreviewSession;
  readonly posted: Array<Record<string, any>>;
  readonly shown: Array<{ id: string; selection: unknown }>;
  readonly warnings: string[];
  readonly searches: string[];
  readonly state: { requestId: number; open: (id: string) => Promise<HostDocument>; editors: PairedEditor[]; applying: Set<string> };
  /** The identity of the render the page shows. */
  identity(): { documentId: string; revision: number; requestId: number };
  send(type: string, extra?: Record<string, unknown>): PromiseLike<void> | undefined;
  cleanup(): void;
}

function fileDocument(filePath: string, text = ""): HostDocument {
  const lines = text.split("\n");
  return {
    id: pathToFileURL(filePath).toString(),
    path: filePath,
    revision: 1,
    eol: "\n",
    isDirty: false,
    lineCount: lines.length,
    getText: () => text,
    lineText: (index: number) => lines[index] ?? "",
  };
}

/** A manager over a temporary folder with `active.md`; the preview has restricted reads when asked. */
function fixture(options: {
  restrictedReads?: boolean;
  followsActiveEditor?: boolean;
  activeText?: string;
} = {}): Fixture {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "toolbar-req-")));
  const activePath = path.join(root, "active.md");
  fs.writeFileSync(activePath, options.activeText ?? "# Active\n\n## Part\n");
  const posted: Array<Record<string, any>> = [];
  const shown: Array<{ id: string; selection: unknown }> = [];
  const warnings: string[] = [];
  const searches: string[] = [];
  const state = {
    requestId: 1,
    open: (id: string): Promise<HostDocument> => {
      const target = fileURLToPath(id);
      return Promise.resolve(fileDocument(target, fs.existsSync(target) ? fs.readFileSync(target, "utf8") : ""));
    },
    editors: [] as PairedEditor[],
    /** Documents the page itself is editing (`isApplying`). */
    applying: new Set<string>(),
  };
  const host = {
    ...nodeHostPorts,
    capabilities: { editorPairing: true },
    files,
    documents: {
      idOf: (filePath: string) => pathToFileURL(filePath).toString(),
      open: (id: string) => state.open(id),
      isApplying: (id: string) => state.applying.has(id),
    },
    navigation: {
      showDocument: (id: string, selection?: unknown) => {
        shown.push({ id, selection });
        return Promise.resolve();
      },
      openExternal: () => Promise.resolve(true),
    },
    settings: {
      section: () => ({
        get: (_key: string, fallback: unknown) => fallback,
      }),
    },
    ui: { showWarning: (message: string) => { warnings.push(message); return Promise.resolve(); } },
    workspace: {
      findFiles: (search: { pattern: string }) => {
        searches.push(search.pattern);
        return Promise.resolve([] as string[]);
      },
    },
    editors: { visible: () => state.editors },
    theme: { kind: "dark" },
    // The page-ready path starts work this fixture does not serve (the review comments): it only needs a logger.
    logger: { error: () => undefined },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const panel = { postMessage: (message: Record<string, any>) => { posted.push(message); return Promise.resolve(true); } };
  const document = fileDocument(activePath, options.activeText ?? "# Active\n\n## Part\n");
  const restrictedReads = options.restrictedReads ?? false;
  const preview = new PreviewSession({
    panel: panel as unknown as PreviewPanel,
    followsActiveEditor: options.followsActiveEditor ?? true,
    document,
    documentUri: document.id,
    workspaceRoot: root,
    sessionRoots: restrictedReads ? [] : [root],
    navigationRoots: [root],
    workspaceFolder: undefined,
    restrictedReads,
    webview: { html: "", diagnostics: [], nonce: "" },
    states: new Map() as never,
    state: undefined,
    status: "ready" as never,
    configuration: {
      scrollPreviewWithEditor: false,
      scrollEditorWithPreview: false,
      markEditorSelection: false,
    } as never,
    plantUmlConfiguration: {} as never,
    plantUmlEngineSettings: {} as never,
    frontmatterConfiguration: { allowOutsideWorkspaceLinks: false } as never,
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
  });
  preview.stage = {
    activeDocumentPath: activePath,
    activeDocumentIdentity: document.id,
    activeDocumentRevision: 1,
    requestId: 1,
  } as never;
  (manager as unknown as { live: Set<PreviewSession> }).live.add(preview);
  // The boot context needs a full render; the discovery answer only needs the identity of the page.
  manager.rendering.runtimeContext = ((stage: { activeDocumentIdentity: string; activeDocumentRevision: number; requestId: number }) => ({
    documentId: stage.activeDocumentIdentity,
    revision: stage.activeDocumentRevision,
    requestId: stage.requestId,
  })) as never;
  const identity = () => ({
    documentId: preview.stage!.activeDocumentIdentity,
    revision: preview.stage!.activeDocumentRevision,
    requestId: preview.stage!.requestId,
  });
  return {
    root, manager, preview, posted, shown, warnings, searches, state, identity,
    send: (type, extra = {}) => manager.handlePageMessage(preview, { type, ...identity(), ...extra }),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

async function until(condition: () => boolean, what: string): Promise<void> {
  for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.ok(condition(), what);
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

function editorOf(preview: PreviewSession, init: { first?: number; cursor: number }): PairedEditor {
  return {
    document: { id: preview.documentUri } as HostDocument,
    fsPath: preview.stage!.activeDocumentPath,
    firstVisibleLine: init.first,
    isLineVisible: () => true,
    selectionLine: init.cursor,
    column: 1,
    revealLine: () => undefined,
  };
}

/** Makes the preview show another document, as a switch of the panel does. */
function showOther(preview: PreviewSession, id: string): void {
  (preview as { documentUri: string }).documentUri = id;
  preview.stage = { ...preview.stage!, activeDocumentIdentity: id } as never;
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S2
test("a preview with restricted reads stores a view preference like any other", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    assert.equal(f.manager.choices.viewPreferences.toc, false);
    await f.send("previewViewPreferenceChanged", { preference: "toc", value: true });
    assert.equal(f.manager.choices.viewPreferences.toc, true);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-033#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-035#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-035#S4
test("only the incoming-change preference schedules the update of the marks at once", async () => {
  const f = fixture();
  try {
    const scheduled: Array<[PreviewSession, number]> = [];
    f.manager.incoming.schedule = ((preview: PreviewSession, delay: number) => {
      scheduled.push([preview, delay]);
    }) as never;
    await f.send("previewViewPreferenceChanged", { preference: "toc", value: true });
    assert.equal(scheduled.length, 0);
    await f.send("previewViewPreferenceChanged", { preference: "incomingChanges", value: false });
    assert.deepEqual(scheduled, [[f.preview, 0]]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-053#S6
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-053#S7
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-053#S8
test("a link message without a request records the page state and follows nothing", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n");
    let resolved = 0;
    const resolve = f.manager.navigator.resolvePreviewNavigation;
    f.manager.navigator.resolvePreviewNavigation = ((...args: Parameters<typeof resolve>) => {
      resolved += 1;
      return resolve(...args);
    }) as typeof resolve;
    await f.send("previewLink", { sourceLine: 3 });
    assert.equal(resolved, 0);
    assert.equal(f.shown.length, 0);
    assert.equal(f.preview.state?.sourceLine, 3, "the scroll state is recorded");
    await f.send("previewLink", { request: "other.md" });
    assert.equal(resolved, 1);
    assert.equal(f.shown.length, 1);
  } finally {
    f.cleanup();
  }
});

test("a preview with restricted reads follows a link to a sibling Markdown file", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    fs.writeFileSync(path.join(f.root, "sibling.md"), "# Sibling\n");
    await f.send("previewLink", { request: "sibling.md" });
    assert.deepEqual(f.shown.map((entry) => path.basename(new URL(entry.id).pathname)), ["sibling.md"]);
    assert.deepEqual(f.warnings, []);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-033#S6
test("following a link applies the pending saves before the link is resolved", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n");
    const order: string[] = [];
    f.preview.edits.pendingSaves.add("save-1" as never);
    setTimeout(() => {
      order.push("saved");
      f.preview.edits.pendingSaves.clear();
    }, 25);
    const resolve = f.manager.navigator.resolvePreviewNavigation;
    f.manager.navigator.resolvePreviewNavigation = ((...args: Parameters<typeof resolve>) => {
      order.push("resolved");
      return resolve(...args);
    }) as typeof resolve;
    await f.send("previewLink", { request: "other.md" });
    assert.deepEqual(order, ["saved", "resolved"]);
    assert.equal(f.shown.length, 1);
    // No edit in flight: the link resolves at once.
    order.length = 0;
    await f.send("previewLink", { request: "other.md" });
    assert.deepEqual(order, ["resolved"]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S3
test("a link request of a stale page or a disposed preview is ignored", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n");
    await f.send("previewLink", { request: "other.md", requestId: 0 });
    await f.send("previewLink", { request: "other.md", revision: 0 });
    await f.send("previewLink", { request: "other.md", documentId: "file:///elsewhere.md" });
    assert.equal(f.shown.length, 0);
    assert.equal(f.manager.history.historyOf(f.preview).canBack(), false);
    f.preview.disposed = true;
    await f.send("previewLink", { request: "other.md" });
    assert.equal(f.shown.length, 0);
    assert.deepEqual(f.warnings, []);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-060#S2
test("an anchor with no source line is sent to the page as the value only", async () => {
  const f = fixture();
  try {
    await f.send("previewLink", { request: "#generated-id" });
    const sent = f.posted.filter((message) => message.type === "navigateAnchor");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].value, "#generated-id");
    assert.equal("sourceLine" in sent[0] || "sourceEndLine" in sent[0], false, JSON.stringify(sent[0]));
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-052#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-052#S4
test("a fixed preview that is not a Studio tab records anchor jumps only; a Studio tab records a link only when it opens in a Studio tab", async () => {
  // A fixed preview (one that does not follow the active editor) and is not a Studio tab: a link to
  // another document records nothing (CR 483 narrowed the rule to the fixed preview, since a Studio
  // tab is a fixed preview too but records its moves, SwRS-MDOKFSTUDIO-WORK-048).
  const f = fixture({ followsActiveEditor: false });
  try {
    fs.writeFileSync(path.join(f.root, "second.md"), "# Second\n");
    const history = f.manager.history.historyOf(f.preview);
    await f.send("previewLink", { request: "second.md" });
    assert.equal(f.shown.length, 1, "second.md opens");
    assert.equal(history.canBack(), false);
    assert.equal(history.canForward(), false);
    await f.send("previewLink", { request: "#part" });
    assert.equal(history.canBack(), true, "the anchor jump is recorded");
  } finally {
    f.cleanup();
  }
  // A Studio tab whose link opens as a text editor keeps its history.
  const text = fixture({ followsActiveEditor: false });
  try {
    fs.writeFileSync(path.join(text.root, "second.md"), "# Second\n");
    text.preview.inStudioTab = true;
    text.manager.host.navigation.showDocument = () => Promise.resolve("other");
    const history = text.manager.history.historyOf(text.preview);
    await text.send("previewLink", { request: "second.md" });
    assert.equal(history.canBack(), false, "a link that opens as text records nothing");
  } finally {
    text.cleanup();
  }
  // A Studio tab whose link opens in a Studio tab records it.
  const studio = fixture({ followsActiveEditor: false });
  try {
    fs.writeFileSync(path.join(studio.root, "second.md"), "# Second\n");
    studio.preview.inStudioTab = true;
    studio.manager.host.navigation.showDocument = () => Promise.resolve("studio-existing");
    const history = studio.manager.history.historyOf(studio.preview);
    await studio.send("previewLink", { request: "second.md" });
    assert.equal(history.canBack(), true, "a link that opens in a Studio tab is recorded");
  } finally {
    studio.cleanup();
  }
});

test("a link to a file that is not Markdown opens without a history entry", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "notes.txt"), "text\n");
    fs.writeFileSync(path.join(f.root, "UPPER.MD"), "# Upper\n");
    const history = f.manager.history.historyOf(f.preview);
    await f.send("previewLink", { request: "notes.txt" });
    assert.equal(f.shown.length, 1, "the file opens");
    assert.equal(history.canBack(), false, "the history is unchanged");
    await f.send("previewLink", { request: "UPPER.MD" });
    assert.equal(f.shown.length, 2);
    assert.equal(history.canBack(), true, "the extension is compared in lower case");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-053#S5
test("a file that cannot be opened shows a warning with the path and the reason", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "bin.md"), "# Bin\n");
    fs.writeFileSync(path.join(f.root, "fine.md"), "# Fine\n");
    const host = f.manager.host;
    const show = host.navigation.showDocument;
    host.navigation.showDocument = (id, selection) => {
      if (id.endsWith("bin.md")) return Promise.reject(new Error("is binary"));
      return show(id, selection);
    };
    await f.send("previewLink", { request: "fine.md" });
    assert.deepEqual(f.warnings, []);
    await f.send("previewLink", { request: "bin.md" });
    assert.deepEqual(f.warnings, [
      `Markdown OKF-Schema Studio could not open ${path.join(f.root, "bin.md")}: is binary`,
    ]);
  } finally {
    f.cleanup();
  }
});

test("a link whose resolution fails shows a warning and records nothing", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n");
    const resolve = f.manager.navigator.resolvePreviewNavigation;
    f.manager.navigator.resolvePreviewNavigation = () => Promise.reject(new Error("boom"));
    await f.send("previewLink", { request: "other.md" });
    assert.deepEqual(f.warnings, ["Preview link resolution failed: Error: boom"]);
    assert.equal(f.shown.length, 0);
    assert.equal(f.manager.history.historyOf(f.preview).canBack(), false);
    f.manager.navigator.resolvePreviewNavigation = resolve;
    await f.send("previewLink", { request: "other.md" });
    assert.equal(f.warnings.length, 1, "a resolvable link shows no such warning");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-052#S9
test("each preview panel has its own history that outlives a session", () => {
  const first = fixture();
  const second = fixture();
  try {
    const history = first.manager.history.historyOf(first.preview);
    assert.equal(first.manager.history.historyOf(first.preview), history);
    first.manager.history.recordNavigation(first.preview, { uri: "file:///a.md", line: 1 });
    assert.equal(history.canBack(), true);
    const other = first.manager.history.historyOf(second.preview);
    assert.notEqual(other, history);
    assert.equal(other.canBack(), false);
    assert.equal(other.canForward(), false);
    // A session recreated for the same panel (a switch to another root) finds the same history.
    const again = Object.create(first.preview, {}) as PreviewSession;
    assert.equal(first.manager.history.historyOf(again), history);
  } finally {
    first.cleanup();
    second.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S7
test("Back with nowhere to go only posts the history state again", async () => {
  const f = fixture();
  try {
    await f.send("previewHistoryGo", { direction: "back" });
    const states = f.posted.filter((message) => message.type === "previewHistoryState");
    assert.equal(states.length, 1);
    assert.equal(states[0].canBack, false);
    assert.equal(f.posted.length, 1, "nothing else is posted");
    assert.equal(f.shown.length, 0);
    // With a previous place the move happens.
    const other = path.join(f.root, "other.md");
    fs.writeFileSync(other, "# Other\n");
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: pathToFileURL(other).toString(), line: 1 });
    history.push({ uri: f.preview.documentUri, line: 1 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-052#S6
test("Back to a stored line past the end of the document selects its last line", async () => {
  const f = fixture();
  try {
    const other = path.join(f.root, "other.md");
    fs.writeFileSync(other, "# Other\n\nlast");
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: pathToFileURL(other).toString(), line: 40 });
    history.push({ uri: f.preview.documentUri, line: 1 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1);
    assert.equal((f.shown[0]!.selection as { start: { line: number } }).start.line, 2);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S6
test("a move to a document that cannot be opened warns and leaves the history as it was", async () => {
  const f = fixture();
  try {
    const gone = pathToFileURL(path.join(f.root, "gone.md")).toString();
    const history = f.manager.history.historyOf(f.preview);
    for (const [direction, button] of [["back", "canBack"], ["forward", "canForward"]] as const) {
      history.push({ uri: gone, line: 1 });
      history.push({ uri: f.preview.documentUri, line: 1 });
      if (direction === "forward") {
        history.push({ uri: gone, line: 1 });
        history.back();
      }
      const before = history.snapshot();
      f.state.open = () => Promise.reject(new Error("the file is gone"));
      await f.send("previewHistoryGo", { direction });
      assert.equal(f.warnings.at(-1), `Markdown OKF-Schema Studio could not go ${direction}: the file is gone`);
      assert.deepEqual(history.snapshot(), before, direction);
      assert.equal(f.posted.filter((message) => message.type === "previewHistoryState").at(-1)?.[button], true);
    }
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S7
test("a previewHistoryGo that names another render is refused by the render gate", async () => {
  const f = fixture();
  try {
    const other = path.join(f.root, "other.md");
    fs.writeFileSync(other, "# Other\n");
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: pathToFileURL(other).toString(), line: 1 });
    history.push({ uri: f.preview.documentUri, line: 1 });
    for (const stale of [{ revision: 0 }, { requestId: 0 }, { documentId: "file:///elsewhere.md" }]) {
      await f.send("previewHistoryGo", { direction: "back", ...stale });
    }
    assert.deepEqual(f.posted, [], "no state is posted for another render");
    assert.equal(f.shown.length, 0, "no document is opened");
    assert.equal(history.snapshot().index, 1, "the history does not move");
    // The same move from the current render is accepted.
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1);
    assert.equal(history.snapshot().index, 0);
  } finally {
    f.cleanup();
  }
});

test("a Back or Next that cannot open its document shows a warning", async () => {
  const f = fixture();
  try {
    const a = pathToFileURL(path.join(f.root, "a.md")).toString();
    const b = pathToFileURL(path.join(f.root, "b.md")).toString();
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: a, line: 1 });
    history.push({ uri: b, line: 1 });
    f.state.open = () => Promise.reject(new Error("deleted"));
    showOther(f.preview, b);
    await f.send("previewHistoryGo", { direction: "back" });
    assert.deepEqual(f.warnings, ["Markdown OKF-Schema Studio could not go back: deleted"]);
    // The document did not change, so the history position did not move either.
    assert.equal(history.snapshot().index, 1);
    assert.equal(history.canBack(), true);
    assert.equal(history.canForward(), false);
    const afterBack = f.posted.filter((message) => message.type === "previewHistoryState").at(-1)!;
    assert.equal(afterBack.canBack, true);
    assert.equal(afterBack.canForward, false);
    history.back();
    showOther(f.preview, a);
    await f.send("previewHistoryGo", { direction: "forward" });
    assert.equal(f.warnings[1], "Markdown OKF-Schema Studio could not go forward: deleted");
    assert.equal(history.snapshot().index, 0);
    assert.equal(history.canForward(), true);
  } finally {
    f.cleanup();
  }
});

test("Back and Next work in a preview with restricted reads", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    const other = path.join(f.root, "other.md");
    fs.writeFileSync(other, "# Other\n");
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: pathToFileURL(other).toString(), line: 1 });
    history.push({ uri: f.preview.documentUri, line: 1 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.deepEqual(f.shown.map((entry) => entry.id), [pathToFileURL(other).toString()]);
  } finally {
    f.cleanup();
  }
});

test("a preview with restricted reads answers the link discovery", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    fs.writeFileSync(path.join(f.root, "sibling.md"), "# Sibling\n");
    await f.send("previewLinkDiscover", { requests: ["sibling.md"] });
    await until(() => f.posted.some((message) => message.type === "previewLinkTargets"), "an answer");
    const answer = f.posted.find((message) => message.type === "previewLinkTargets")!;
    assert.equal(answer.targets[0].kind, "local");
    // Changed for CR-606: the tooltip shows the path relative to the root, never an absolute one.
    assert.equal(answer.targets[0].path, "sibling.md");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-054#S7
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-055#S1
test("the host answers a discovery with one target per request, in order", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "here.md"), "# Here\n");
    const requests = ["gone.md", "here.md", "javascript:alert(1)"];
    await f.send("previewLinkDiscover", { requests });
    await until(() => f.posted.some((message) => message.type === "previewLinkTargets"), "an answer");
    const targets = f.posted.find((message) => message.type === "previewLinkTargets")!.targets as Array<Record<string, string>>;
    assert.deepEqual(targets.map((target) => target.request), requests);
    assert.deepEqual(targets.map((target) => target.kind), ["blocked", "local", "blocked"]);
    // Changed for CR-606: relative to the root, no absolute prefix.
    assert.equal(targets[1].path, "here.md");
    assert.equal(JSON.stringify(targets).includes(f.root.split(path.sep).join("/")), false);
    assert.equal(JSON.stringify(targets).includes(JSON.stringify(f.root).slice(1, -1)), false);
    assert.equal(targets[0].reason, "File not found: gone.md");
    assert.equal(targets[2].reason, "The navigation scheme is not allowed in the preview.");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-055#S1
test("a standalone document (no workspace folder) gets relative targets and relative File not found reasons", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    fs.mkdirSync(path.join(f.root, "sub"));
    fs.writeFileSync(path.join(f.root, "sub", "inner.md"), "# Inner\n");
    const requests = ["sub/inner.md", "sub/absent.md", "absent.md"];
    await f.send("previewLinkDiscover", { requests });
    await until(() => f.posted.some((message) => message.type === "previewLinkTargets"), "an answer");
    const targets = f.posted.find((message) => message.type === "previewLinkTargets")!.targets as Array<Record<string, string>>;
    assert.equal(targets[0].kind, "local");
    assert.equal(targets[0].path, "sub/inner.md");
    assert.equal(targets[1].reason, "File not found: sub/absent.md");
    assert.equal(targets[2].reason, "File not found: absent.md");
    const text = JSON.stringify(targets);
    assert.equal(text.includes(f.root.split(path.sep).join("/")), false, "no absolute prefix");
    assert.equal(text.includes(JSON.stringify(f.root).slice(1, -1)), false, "no absolute prefix, escaped");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-054#S8
test("a discovery of another render gets no answer", async () => {
  const f = fixture();
  try {
    fs.writeFileSync(path.join(f.root, "here.md"), "# Here\n");
    await f.send("previewLinkDiscover", { requests: ["here.md"], requestId: 0 });
    await f.send("previewLinkDiscover", { requests: ["here.md"], revision: 0 });
    await f.send("previewLinkDiscover", { requests: ["here.md"], documentId: "file:///elsewhere.md" });
    await settle();
    assert.equal(f.posted.length, 0, "another request id, revision or document is dropped");
    // A discovery in flight when a new render is shown.
    const resolve = f.manager.navigator.resolvePreviewNavigation;
    let release!: () => void;
    const gate = new Promise<void>((done) => { release = done; });
    let finished = false;
    f.manager.navigator.resolvePreviewNavigation = (async (...args: Parameters<typeof resolve>) => {
      await gate;
      const result = await resolve(...args);
      finished = true;
      return result;
    }) as typeof resolve;
    await f.send("previewLinkDiscover", { requests: ["here.md"] });
    f.preview.stage = { ...f.preview.stage!, requestId: 2 } as never;
    release();
    await until(() => finished, "the resolution ended");
    await settle();
    assert.equal(f.posted.some((message) => message.type === "previewLinkTargets"), false);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-054#S9
test("a failed discovery shows a warning and sends no answer", async () => {
  const f = fixture();
  try {
    f.manager.navigator.resolvePreviewNavigation = () => Promise.reject(new Error("boom"));
    await f.send("previewLinkDiscover", { requests: ["here.md"] });
    await until(() => f.warnings.length === 1, "a warning");
    assert.equal(f.warnings[0], "Preview link discovery failed: Error: boom");
    assert.equal(f.posted.some((message) => message.type === "previewLinkTargets"), false);
    // A preview closed meanwhile shows no warning.
    f.manager.navigator.resolvePreviewNavigation = async () => {
      f.preview.disposed = true;
      throw new Error("late");
    };
    f.preview.disposed = false;
    await f.send("previewLinkDiscover", { requests: ["here.md"] });
    await settle();
    assert.equal(f.warnings.length, 1);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-058#S7
test("one search per wikilink name runs at a time", async () => {
  const f = fixture();
  try {
    let release!: () => void;
    const gate = new Promise<string[]>((done) => { release = () => done([]); });
    f.manager.host.workspace.findFiles = (search) => {
      f.searches.push(search.pattern);
      return gate;
    };
    // Each request reads the disk before it asks for the search, in no fixed order or time: the
    // search is held until both have asked.
    let asked = 0;
    let bothAsked!: () => void;
    const bothSearching = new Promise<void>((done) => { bothAsked = done; });
    const resolveNavigation = f.manager.navigator.resolvePreviewNavigation;
    f.manager.navigator.resolvePreviewNavigation = (request, source, root, discover, ...rest) =>
      resolveNavigation(request, source, root, (name) => {
        const found = discover(name);
        asked += 1;
        if (asked === 2) bothAsked();
        return found;
      }, ...rest);
    const both = Promise.all([
      f.manager.links.resolve(f.preview, "wiki:Note"),
      f.manager.links.resolve(f.preview, "wiki:Note"),
    ]);
    await bothSearching;
    assert.equal(f.searches.length, 1, "two requests share one search");
    release();
    await both;
    f.manager.host.workspace.findFiles = (search) => {
      f.searches.push(search.pattern);
      return Promise.resolve([]);
    };
    await f.manager.links.resolve(f.preview, "wiki:Note");
    assert.equal(f.searches.length, 2, "a request after the search ended runs a new one");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-004#S7
test("in a preview with restricted reads only the document's folder is allowed", async () => {
  const f = fixture({ restrictedReads: true });
  try {
    fs.mkdirSync(path.join(f.root, "below"));
    fs.writeFileSync(path.join(f.root, "below", "inner.md"), "# Inner\n");
    const inside = await f.manager.links.resolve(f.preview, "below/inner.md");
    assert.equal(inside.kind, "local");
    const outside = await f.manager.links.resolve(f.preview, "../other.md");
    assert.deepEqual(outside, {
      kind: "blocked",
      reason: "The navigation target is outside the standalone document directory.",
    });
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-057#S3
test("a symbolic link out of the workspace is blocked", needsSymlinks, async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "toolbar-req-sym-")));
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "toolbar-req-out-")));
  try {
    const { validatePreviewNavigation } = createPreviewNavigator(files);
    fs.writeFileSync(path.join(outside, "secret.md"), "# Secret\n");
    fs.writeFileSync(path.join(root, "real.md"), "# Real\n");
    fs.symlinkSync(path.join(outside, "secret.md"), path.join(root, "out.md"));
    fs.symlinkSync(path.join(root, "real.md"), path.join(root, "in.md"));
    const active = path.join(root, "active.md");
    assert.deepEqual(await validatePreviewNavigation("out.md", active, root), {
      kind: "blocked",
      reason: "The navigation target escapes the workspace.",
    });
    assert.deepEqual(await validatePreviewNavigation("in.md", active, root), {
      kind: "local",
      path: path.join(root, "real.md"),
      suffix: "",
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("a target that is missing or not a regular file is blocked", async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "toolbar-req-kind-")));
  try {
    const { validatePreviewNavigation } = createPreviewNavigator(files);
    fs.mkdirSync(path.join(root, "folder"));
    const active = path.join(root, "active.md");
    assert.deepEqual(await validatePreviewNavigation("missing.md", active, root), {
      kind: "blocked",
      reason: "The navigation target is unavailable.",
    });
    assert.deepEqual(await validatePreviewNavigation("folder", active, root), {
      kind: "blocked",
      reason: "The navigation target is not a regular file.",
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-062#S4
test("the host sends the editor's cursor line and no scroll line", () => {
  const f = fixture();
  try {
    f.preview.configuration = { ...f.preview.configuration, markEditorSelection: true } as never;
    f.state.editors = [editorOf(f.preview, { first: 0, cursor: 11 })];
    f.manager.scroll.markEditorSelectionInPreview(f.preview);
    assert.equal(f.posted.length, 1);
    assert.equal(f.posted[0].type, "sourceScroll");
    assert.equal(f.posted[0].selectionLine, 12);
    assert.equal("line" in f.posted[0], false, "the page does not scroll");
    f.preview.configuration = { ...f.preview.configuration, markEditorSelection: false } as never;
    f.manager.scroll.markEditorSelectionInPreview(f.preview);
    f.preview.configuration = { ...f.preview.configuration, markEditorSelection: true } as never;
    f.state.editors = [];
    f.manager.scroll.markEditorSelectionInPreview(f.preview);
    assert.equal(f.posted.length, 1, "nothing is posted with the setting off or without an editor");
  } finally {
    f.cleanup();
  }
});

test("the host sends the first visible line and the cursor line when the editor scrolls", () => {
  const f = fixture();
  try {
    const editor = editorOf(f.preview, { first: 19, cursor: 4 });
    f.state.editors = [editor];
    f.manager.scroll.syncEditorToPreview(editor);
    assert.equal(f.posted.length, 0, "neither the mark nor the following is on");
    f.preview.configuration = { ...f.preview.configuration, markEditorSelection: true } as never;
    f.manager.scroll.syncEditorToPreview(editor);
    assert.equal(f.posted.length, 1);
    assert.equal(f.posted[0].type, "sourceScroll");
    assert.equal(f.posted[0].line, 20);
    assert.equal(f.posted[0].selectionLine, 5);
    // A cursor move alone posts nothing: the host registers no selection listener.
    const sources = ["src/host-vscode/activation.ts", "src/host-vscode/vscodeHost.ts"]
      .map((file) => fs.readFileSync(path.join(process.cwd(), file), "utf8")).join("\n");
    assert.doesNotMatch(sources, /onDidChangeTextEditorSelection/u);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-077#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-132#S1
test("the page does not follow the editor's scroll caused by an edit the preview applied (CR 134)", () => {
  const f = fixture();
  try {
    f.preview.configuration = { ...f.preview.configuration, markEditorSelection: true } as never;
    const editor = editorOf(f.preview, { first: 21, cursor: 30 });
    f.state.editors = [editor];
    // The edit is being applied, then settled a moment ago: the editor revealed its end (a large paste).
    f.preview.scroll.ownEditUntil = Infinity;
    f.manager.scroll.syncEditorToPreview(editor);
    f.preview.scroll.ownEditUntil = Date.now() + 500;
    f.manager.scroll.syncEditorToPreview(editor);
    assert.equal(f.posted.length, 0, "the page stays where the writer is");
    assert.equal(f.preview.scroll.anchor, undefined, "the editor does not take the anchor");
    // Later, a scroll of the editor by the reader reaches the page again.
    f.preview.scroll.ownEditUntil = Date.now() - 1;
    f.manager.scroll.syncEditorToPreview(editor);
    assert.equal(f.posted.length, 1);
    assert.equal(f.posted[0].line, 22);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S6
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S7
test("turning the anchor mode on aligns the preview with the text editor", async () => {
  const f = fixture();
  try {
    f.state.editors = [editorOf(f.preview, { first: 6, cursor: 2 })];
    await f.send("previewAnchorModeChanged", { anchorToEditor: false });
    assert.equal(f.posted.filter((message) => message.type === "sourceScroll").length, 0);
    await f.send("previewAnchorModeChanged", { anchorToEditor: true });
    const scrolls = f.posted.filter((message) => message.type === "sourceScroll");
    assert.equal(scrolls.length, 1);
    assert.equal(scrolls[0].line, 7);
    assert.equal(f.preview.configuration.scrollPreviewWithEditor, true, "the page follows the editor now");
    await f.send("previewAnchorModeChanged", { anchorToEditor: false });
    assert.equal(f.posted.filter((message) => message.type === "sourceScroll").length, 1, "turning it off posts no scroll");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("a link to a Markdown file always opens a text editor at the target line, from a Studio tab or the side preview", async () => {
  const tab = fixture({ followsActiveEditor: false });
  const side = fixture({ followsActiveEditor: true });
  try {
    for (const f of [tab, side]) {
      fs.writeFileSync(path.join(f.root, "second.md"), ["# Second", "", "## Part", "", "Text", ""].join("\n"));
      await f.send("previewLink", { request: "second.md#part" });
      assert.equal(f.shown.length, 1, "one text editor opens");
      assert.equal(f.shown[0].id, pathToFileURL(path.join(f.root, "second.md")).toString());
      assert.equal((f.shown[0].selection as { start: { line: number } }).start.line, 2);
    }
  } finally {
    tab.cleanup();
    side.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("Back to another Markdown document always opens a text editor at the stored line; a move inside the document stays a source scroll", async () => {
  const f = fixture({ followsActiveEditor: false });
  try {
    const other = path.join(f.root, "other.md");
    fs.writeFileSync(other, ["# Other", "", "line 3", "", "line 5", ""].join("\n"));
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: pathToFileURL(other).toString(), line: 5 });
    history.push({ uri: f.preview.documentUri, line: 1 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1);
    assert.equal(f.shown[0].id, pathToFileURL(other).toString());
    assert.equal((f.shown[0].selection as { start: { line: number } }).start.line, 4);

    history.push({ uri: f.preview.documentUri, line: 3 });
    history.push({ uri: f.preview.documentUri, line: 9 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1, "a move inside the document opens nothing");
    assert.ok(f.posted.some((message) => message.type === "sourceScroll" && message.line === 3));
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-036#S1
test("a requested line waits for the page to be ready, is posted once and becomes the anchor", () => {
  const f = fixture({ followsActiveEditor: false });
  try {
    f.preview.page.readyRequestId = undefined;
    f.manager.scroll.requestRevealLine(f.preview, 42);
    f.manager.scroll.requestRevealLine(f.preview, 0);
    assert.equal(f.posted.filter((message) => message.type === "previewRevealLine").length, 0, "not before ready");
    f.manager.scroll.postPendingRevealLine(f.preview);
    f.manager.scroll.postPendingRevealLine(f.preview);
    const posted = f.posted.filter((message) => message.type === "previewRevealLine");
    assert.equal(posted.length, 1, "posted once");
    assert.equal(posted[0].line, 42);
    assert.equal(posted[0].requestId, f.preview.stage!.requestId);
    assert.deepEqual(f.preview.scroll.anchor, { line: 42, owner: "preview", documentId: f.preview.documentUri });
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-036#S1
test("a requested line is posted at once when the page is already ready", () => {
  const f = fixture({ followsActiveEditor: false });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    f.manager.scroll.requestRevealLine(f.preview, 7);
    assert.deepEqual(f.posted.filter((message) => message.type === "previewRevealLine").map((message) => message.line), [7]);
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
  } finally {
    f.cleanup();
  }
});

const revealsOf = (f: Fixture): Array<Record<string, any>> => f.posted.filter((message) => message.type === "previewRevealLine");

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
test("a jump into the shown document is posted to the following side preview, and a Studio tab is left alone", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    f.manager.events.onEditorJumped(f.preview.documentUri, 12);
    assert.deepEqual(revealsOf(f).map((message) => message.line), [12]);
  } finally {
    f.cleanup();
  }
  const studio = fixture({ followsActiveEditor: false });
  try {
    studio.preview.page.readyRequestId = studio.preview.stage!.requestId;
    studio.manager.events.onEditorJumped(studio.preview.documentUri, 12);
    assert.equal(revealsOf(studio).length, 0, "a Studio tab never marks a jump");
    assert.equal(studio.preview.scroll.pendingRevealLine, undefined);
  } finally {
    studio.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
test("a jump that arrives before the switch of document waits for the page of that document", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    const other = pathToFileURL(path.join(f.root, "other.md")).toString();
    f.manager.events.onEditorJumped(other, 5);
    assert.equal(revealsOf(f).length, 0, "the page shows another document");
    assert.equal(f.preview.scroll.pendingRevealLine?.documentId, other);
    showOther(f.preview, other);
    f.manager.scroll.postPendingRevealLine(f.preview);
    assert.deepEqual(revealsOf(f).map((message) => message.line), [5]);
    assert.equal(f.preview.scroll.markedLine?.documentId, other);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S2
test("the switch of document drops a line requested for another document and the old marker", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.scroll.markedLine = { line: 3, documentId: f.preview.documentUri };
    f.manager.scroll.requestRevealLine(f.preview, 8, { documentId: "file:///elsewhere.md" });
    f.manager.scroll.forgetLinesOutside(f.preview, "file:///next.md");
    assert.equal(f.preview.scroll.markedLine, undefined);
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
    f.manager.scroll.requestRevealLine(f.preview, 8, { documentId: "file:///next.md" });
    f.manager.scroll.forgetLinesOutside(f.preview, "file:///next.md");
    const stays = f.preview.scroll.pendingRevealLine as { line: number } | undefined;
    assert.equal(stays?.line, 8, "a line for the new document stays");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
test("a line past the window is dropped and a hidden page waits for its ready", () => {
  const f = fixture({ followsActiveEditor: true });
  const realNow = Date.now;
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    (f.preview.panel as { visible?: boolean }).visible = false;
    f.manager.events.onEditorJumped(f.preview.documentUri, 4);
    assert.equal(revealsOf(f).length, 0, "hidden");
    assert.equal(f.preview.scroll.pendingRevealLine?.line, 4, "kept for the next ready");
    (f.preview.panel as { visible?: boolean }).visible = true;
    f.manager.scroll.postPendingRevealLine(f.preview);
    assert.deepEqual(revealsOf(f).map((message) => message.line), [4]);

    f.preview.page.readyRequestId = undefined;
    f.manager.scroll.requestRevealLine(f.preview, 6);
    const at = Date.now();
    Date.now = () => at + PENDING_LINE_WINDOW_MS + 1;
    f.manager.scroll.postPendingRevealLine(f.preview);
    assert.equal(revealsOf(f).length, 1, "too old");
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
  } finally {
    Date.now = realNow;
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-039#S1
test("with scroll sync on a jump asks to scroll only if off screen and keeps the anchor; off, it takes the anchor", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    (f.preview.configuration as { scrollPreviewWithEditor: boolean }).scrollPreviewWithEditor = true;
    f.manager.events.onEditorJumped(f.preview.documentUri, 12);
    assert.equal(revealsOf(f)[0].scroll, "if-off-screen");
    assert.equal(f.preview.scroll.anchor, undefined, "the editor leads");
    (f.preview.configuration as { scrollPreviewWithEditor: boolean }).scrollPreviewWithEditor = false;
    f.manager.events.onEditorJumped(f.preview.documentUri, 20);
    assert.equal(revealsOf(f)[1].scroll, undefined, "reading-line is the default and is not sent");
    assert.deepEqual(f.preview.scroll.anchor, { line: 20, owner: "preview", documentId: f.preview.documentUri });
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S1
test("the marker is cleared for its own document only, once", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    f.manager.events.onEditorJumped(f.preview.documentUri, 3);
    assert.equal(f.preview.scroll.markedLine?.line, 3);
    const clears = (): number => f.posted.filter((message) => message.type === "previewLineMarkerClear").length;
    f.manager.scroll.clearLineMarker(f.preview, "file:///other.md");
    assert.equal(clears(), 0, "another document");
    assert.equal(f.preview.scroll.markedLine?.line, 3);
    f.manager.scroll.clearLineMarker(f.preview, f.preview.documentUri);
    assert.equal(clears(), 1);
    assert.equal(f.preview.scroll.markedLine, undefined);
    f.manager.scroll.clearLineMarker(f.preview, f.preview.documentUri);
    assert.equal(clears(), 1, "nothing marked, nothing posted");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("a link with a fragment, followed in the following side preview, asks for the marker of its target line", async () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n\n## Part\n");
    await f.send("previewLink", { request: "other.md#part" });
    assert.equal(f.shown.length, 1);
    assert.equal(f.preview.scroll.pendingRevealLine?.documentId, f.shown[0]!.id);
    assert.equal(f.preview.scroll.pendingRevealLine?.line, 3);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S2
// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S2
test("a link followed from a Studio tab asks for no marker", async () => {
  const f = fixture({ followsActiveEditor: false });
  try {
    fs.writeFileSync(path.join(f.root, "other.md"), "# Other\n\n## Part\n");
    await f.send("previewLink", { request: "other.md#part" });
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
  } finally {
    f.cleanup();
  }
});

const clearsOf = (f: Fixture): number => f.posted.filter((message) => message.type === "previewLineMarkerClear").length;

function markedFixture(): Fixture {
  const f = fixture({ followsActiveEditor: true });
  f.preview.page.readyRequestId = f.preview.stage!.requestId;
  f.manager.events.onEditorJumped(f.preview.documentUri, 3);
  assert.equal(f.preview.scroll.markedLine?.line, 3);
  return f;
}

const editOf = (f: Fixture, documentId = f.preview.documentUri): never => ({
  document: { ...f.preview.document!, id: documentId, revision: 2 },
  changes: [{ start: 0, length: 0, text: "x" }],
  reason: undefined,
}) as never;

// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S1
test("a text-editor edit of the marked document clears the marker once", () => {
  const f = markedFixture();
  try {
    f.manager.events.onDocumentChanged(editOf(f));
    assert.equal(clearsOf(f), 1);
    assert.equal(f.preview.scroll.markedLine, undefined);
    f.manager.events.onDocumentChanged(editOf(f));
    assert.equal(clearsOf(f), 1, "nothing marked any more");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S2
test("an edit the page applied only forgets the marker, and a scroll keeps it", () => {
  const f = markedFixture();
  try {
    f.manager.events.onVisibleRangesChanged(editorOf(f.preview, { first: 2, cursor: 6 }));
    f.manager.events.onVisibleEditorsChanged();
    assert.equal(clearsOf(f), 0, "a scroll or a cursor move");
    assert.equal(f.preview.scroll.markedLine?.line, 3);
    f.state.applying.add(f.preview.documentUri);
    f.manager.events.onDocumentChanged(editOf(f));
    assert.equal(clearsOf(f), 0, "the page cleared it itself");
    assert.equal(f.preview.scroll.markedLine, undefined);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-040#S2
test("an edit of another document keeps the marker", () => {
  const f = markedFixture();
  try {
    f.manager.events.onDocumentChanged(editOf(f, "file:///elsewhere.md"));
    assert.equal(clearsOf(f), 0);
    assert.equal(f.preview.scroll.markedLine?.line, 3);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("Back or Next to another document from the following side preview requests the target line", async () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    const a = path.join(f.root, "a.md");
    fs.writeFileSync(a, "# A\n\ntext\n\nmore\n");
    const aId = pathToFileURL(a).toString();
    const activeId = f.preview.documentUri;
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: aId, line: 4 });
    history.push({ uri: activeId, line: 2 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 1);
    const back = f.preview.scroll.pendingRevealLine;
    assert.deepEqual({ line: back?.line, documentId: back?.documentId }, { line: 4, documentId: aId });
    f.preview.scroll.pendingRevealLine = undefined;
    showOther(f.preview, aId);
    await f.send("previewHistoryGo", { direction: "forward" });
    const next = f.preview.scroll.pendingRevealLine as { line: number; documentId: string } | undefined;
    assert.deepEqual({ line: next?.line, documentId: next?.documentId }, { line: 2, documentId: activeId });
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("Back or Next from a Studio tab, or inside the same document, requests no line", async () => {
  const studio = fixture({ followsActiveEditor: false });
  try {
    const a = path.join(studio.root, "a.md");
    fs.writeFileSync(a, "# A\n\ntext\n");
    const history = studio.manager.history.historyOf(studio.preview);
    history.push({ uri: pathToFileURL(a).toString(), line: 2 });
    history.push({ uri: studio.preview.documentUri, line: 1 });
    await studio.send("previewHistoryGo", { direction: "back" });
    assert.equal(studio.shown.length, 1);
    assert.equal(studio.preview.scroll.pendingRevealLine, undefined);
  } finally {
    studio.cleanup();
  }
  const f = fixture({ followsActiveEditor: true });
  try {
    const history = f.manager.history.historyOf(f.preview);
    history.push({ uri: f.preview.documentUri, line: 1 });
    history.push({ uri: f.preview.documentUri, line: 3 });
    await f.send("previewHistoryGo", { direction: "back" });
    assert.equal(f.shown.length, 0, "no other document is opened");
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
    await f.send("previewLink", { request: "#part" });
    assert.equal(f.preview.scroll.pendingRevealLine, undefined, "a plain anchor marks nothing");
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-042#S1
test("a path link to the same file with a fragment marks the target line; a plain anchor does not", async () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    await f.send("previewLink", { request: "active.md#part" });
    assert.equal(f.preview.scroll.pendingRevealLine?.documentId, f.preview.documentUri);
    assert.equal(f.preview.scroll.pendingRevealLine?.line, 3);
    f.preview.scroll.pendingRevealLine = undefined;
    await f.send("previewLink", { request: "#part" });
    assert.equal(f.preview.scroll.pendingRevealLine, undefined);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-038#S2
test("a jump before the switch is posted at the page ready of the switched render, not before", async () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    f.preview.page.readyRequestId = f.preview.stage!.requestId;
    const other = pathToFileURL(path.join(f.root, "other.md")).toString();
    f.manager.events.onEditorJumped(other, 5);
    // The switch: another document, a new render whose page is not ready yet.
    showOther(f.preview, other);
    f.preview.stage = { ...f.preview.stage!, requestId: 2 } as never;
    f.manager.scroll.forgetLinesOutside(f.preview, other);
    assert.equal(revealsOf(f).length, 0, "the render is not ready");
    await f.send("previewReady", { blockEditOpen: false });
    const posted = revealsOf(f);
    assert.deepEqual(posted.map((message) => [message.line, message.requestId, message.documentId]), [[5, 2, other]]);
  } finally {
    f.cleanup();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-039#S1
test("with scroll sync on, the first render after the switch anchors on the editor's first visible line and the jump leaves the anchor alone", () => {
  const f = fixture({ followsActiveEditor: true });
  try {
    (f.preview.configuration as { scrollPreviewWithEditor: boolean }).scrollPreviewWithEditor = true;
    const other = pathToFileURL(path.join(f.root, "other.md")).toString();
    f.manager.events.onEditorJumped(other, 5);
    showOther(f.preview, other);
    f.preview.stage = { ...f.preview.stage!, requestId: 2 } as never;
    f.state.editors = [{ ...editorOf(f.preview, { first: 6, cursor: 4 }), document: { id: other } as HostDocument }];
    assert.equal(f.manager.scroll.initialAnchorLine(f.preview), 7, "the editor's first visible line, 1-based");
    f.preview.page.readyRequestId = 2;
    f.manager.scroll.postPendingRevealLine(f.preview);
    const posted = revealsOf(f);
    assert.equal(posted.length, 1);
    assert.equal(posted[0].scroll, "if-off-screen");
    assert.equal(f.preview.scroll.anchor, undefined, "the post does not change the anchor");
    assert.equal(f.manager.scroll.initialAnchorLine(f.preview), 7);
  } finally {
    f.cleanup();
  }
});
