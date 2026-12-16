/**
 * A comment action that only changes its thread shows on the page without a render (CR 602). The real
 * `PreviewManager` runs over an in-memory document store and the change event of the store, as the
 * web host wires it; the page is a stub panel whose posts are recorded and that answers by hand. What
 * is checked: nothing renders, one message goes to the shown render, the host's records (the stage,
 * the preview's document) are true for the new text, the page's next request is not stale, and every
 * way the update can fail renders the current text as before.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, mock, test, type TestContext } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { serializeSidecar } from "../../src/core/comments/commentModel";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import * as renderer from "../../src/core/render/mystRenderer";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { diagnosticsStay, shiftedDiagnostics } from "../../src/session/features/threadChanges";
import { PreviewManager } from "../../src/session/previewManager";
import { PreviewSession } from "../../src/session/previewSession";
import { nodeHostPorts } from "./nodeHostPorts";

const DATE = "2026-12-03T13:00:00.000Z";
const BLOCK = serializeThreadBlock("t_1", false, [{ id: "c_1", author: "Ada", createdAt: DATE, body: "first" }], "\n");
const TEXT = [
  "# Title", "", `A ${markerText("t_1", "start")}passage${markerText("t_1", "end")} here.`, "", BLOCK, "", "After the thread.", "",
].join("\n");

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "okf-thread-change-")));
const FILE = path.join(root, "a.md");
fs.writeFileSync(FILE, TEXT);
after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const settle = async (): Promise<void> => {
  for (let index = 0; index < 30; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

const notFound = (): Error => Object.assign(new Error("not found"), { code: "ENOENT" });

/** A `conf.py` that enables some MyST extensions: the shown page is rendered with them. */
let CONF = 'extensions = ["myst_parser"]\nmyst_enable_extensions = ["colon_fence"]\n';

/** What the Problems panel holds, by document: the sink the host's diagnostics collection is faked with. */
const problems = new Map<string, readonly { range: { start: { line: number } }; message: string }[]>();

function fixture(options: { diagnostics?: unknown[]; dependencies?: string[]; sidecar?: string; conf?: boolean; text?: string; trusted?: boolean } = {}) {
  const text = options.text ?? TEXT;
  const confPath = path.join(root, "conf.py");
  /** The comments file the controller reads and writes: one text, in memory. */
  const sidecar: { path: string; text: string | undefined } = { path: FILE.replace(/\.md$/u, ".comments.json"), text: options.sidecar };
  const files = {
    stat: async (file: string) => {
      if (options.conf && file === confPath) return { kind: "file", size: CONF.length, mtimeMs: 1 };
      if (file !== sidecar.path || sidecar.text === undefined) throw notFound();
      return { kind: "file", size: Buffer.byteLength(sidecar.text) };
    },
    readFile: async (file: string) => {
      if (options.conf && file === confPath) return new TextEncoder().encode(CONF);
      if (file !== sidecar.path || sidecar.text === undefined) throw notFound();
      return new TextEncoder().encode(sidecar.text);
    },
    writeFile: async (file: string, data: Uint8Array) => { sidecar.text = new TextDecoder().decode(data); void file; },
    rename: async (from: string, to: string) => { void from; void to; },
    delete: async () => { sidecar.text = undefined; },
    isSymbolicLink: async () => false,
    realpath: async (file: string) => file,
  };
  const store = createMemoryDocumentStore();
  const document = store.add(store.idOf(FILE), text, FILE);
  const host = {
    ...nodeHostPorts,
    files,
    documents: store,
    capabilities: { editorPairing: false },
    diagnostics: {
      create: () => ({
        set: (id: string, entries: never) => { problems.set(id, entries); },
        has: (id: string) => problems.has(id),
        delete: (id: string) => { problems.delete(id); },
        dispose: () => undefined,
      }),
    },
    ...(options.trusted ? { workspace: { trusted: true } } : {}),
    editors: { active: () => undefined },
    settings: { section: () => ({ get: (_key: string, fallback: unknown) => fallback }) },
    vcs: { userName: async () => "Ada" },
    logger: { error: () => undefined, warn: () => undefined, info: () => undefined },
    watcher: { watch: () => ({ onDidCreate: () => ({ dispose() {} }), onDidChange: () => ({ dispose() {} }), onDidDelete: () => ({ dispose() {} }), dispose() {} }) },
    ui: { setPreviewEditing: () => undefined, showWarning: () => Promise.resolve(undefined) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  store.onDidChange((event) => manager.events.onDocumentChanged(event));
  /** Another preview of the document, with its own page. */
  const show = () => {
    const posted: Array<Record<string, any>> = [];
    const panel = {
      active: true,
      visible: true,
      html: "<html>the record</html>",
      postMessage: (message: Record<string, unknown>) => {
        posted.push(message);
        return Promise.resolve(true);
      },
    };
    const preview = new PreviewSession({
      panel, followsActiveEditor: false, document, documentUri: document.id, workspaceRoot: root,
      sessionRoots: [], navigationRoots: [], workspaceFolder: undefined, restrictedReads: false, webview: { html: "<html><body><main id='sphinx-myst-preview-content'></main></body></html>" },
      states: {}, state: undefined, status: "success", configuration: { incrementalUpdates: true, showComments: true },
      plantUmlConfiguration: {}, plantUmlEngineSettings: {}, frontmatterConfiguration: {},
      rootSources: { bundleRoot: "user", projectRoot: "user" }, settingsDiagnostics: [], mode: "read-write",
    } as never);
    preview.stage = {
      activeDocumentIdentity: document.id, activeDocumentPath: FILE, activeDocumentRevision: document.revision, requestId: 1,
      sourceText: text, dependencies: options.dependencies ?? [],
      // What the shown render used (the pipeline keeps it on the stage), not what the conf.py says now.
      ...(options.conf ? { enabledMystExtensions: ["colon_fence"] } : {}), diagnostics: options.diagnostics ?? [],
    } as never;
    preview.page.readyRequestId = 1;
    preview.queue = { getState: () => ({ phase: "idle" }), cancel: () => undefined, clearLastGood: () => undefined, dispose: () => undefined } as never;
    (manager as unknown as { live: Set<PreviewSession> }).live.add(preview);
    return { preview, posted };
  };
  const { preview, posted } = show();
  const renders: Array<unknown> = [];
  manager.rendering.refreshPreviewDocument = (...args: unknown[]) => { renders.push(args[2]); return Promise.resolve() as never; };
  const sourceTexts: number[] = [];
  manager.view.postSourceText = (_preview: PreviewSession, requestId: number) => { sourceTexts.push(requestId); };
  const request = (type: string, extra: Record<string, unknown>) => manager.handlePageMessage(preview, {
    type, documentId: document.id, revision: preview.stage!.activeDocumentRevision, requestId: 1, ...extra,
  });
  const changes = () => posted.filter((message) => message.type === "previewThreadChange");
  const results = () => posted.filter((message) => message.type === "previewCommentResult");
  const answer = (type: "previewThreadChangeApplied" | "previewThreadChangeRefused", newRevision: number) =>
    manager.handlePageMessage(preview, { type, documentId: document.id, revision: document.revision, requestId: 1, newRevision });
  return { manager, preview, store, document, posted, renders, sourceTexts, request, changes, results, answer, show, sidecar };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("a reply to a thread renders nothing: one message to the shown render, and the records are true", async () => {
  const f = fixture();
  const before = f.document.revision;
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.deepEqual(f.results().map((result) => result.ok), [true], JSON.stringify(f.results()));
  assert.equal(f.renders.length, 0, "no render");
  assert.equal(f.preview.webview.outdated, undefined, "the record is outdated only once the page took the update");
  const [change] = f.changes();
  assert.equal(f.changes().length, 1);
  assert.equal(change!.documentId, f.document.id);
  assert.equal(change!.revision, before, "addressed to the render the page shows");
  assert.equal(change!.requestId, 1);
  assert.equal(change!.newRevision, f.document.revision);
  assert.ok(f.document.revision > before);
  assert.ok(Array.isArray(change!.update.lineMap) && change!.update.lineMap.length > 0, "the lines below the reply moved");
  assert.equal(change!.threads.length, 1);
  assert.equal(change!.threads[0].comments.length, 2, "the threads are those of the new text");
  assert.equal(f.preview.stage!.sourceText, f.document.getText(), "the stage holds the new text");
  assert.equal(f.preview.stage!.activeDocumentRevision, f.document.revision, "and its revision");
  assert.equal(f.preview.document, f.document);
  assert.ok(f.document.getText().includes("second"));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S7
test("the page's confirmation marks the record outdated and the page's next request is not stale", async () => {
  const f = fixture();
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  const [change] = f.changes();
  await f.answer("previewThreadChangeApplied", change!.newRevision);
  await settle();
  assert.equal(f.preview.probe.threadChanges, 1);
  assert.equal(f.preview.probe.threadChangeFallbacks, 0);
  assert.deepEqual(f.preview.webview.outdated, { asked: false });
  assert.deepEqual(f.sourceTexts, [1], "the raw-copy source of the page follows the new text");
  assert.equal(f.renders.length, 0);
  // The page now names the new revision: its next request is current.
  await f.request("previewCommentResolve", { threadId: "t_1", resolved: true });
  await settle();
  assert.deepEqual(f.results().map((result) => result.ok), [true, true], "the second action is not refused as stale");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a refusal of the page renders the current text, and the stage is put back first", async () => {
  const f = fixture();
  await f.request("previewCommentResolve", { threadId: "t_1", resolved: true });
  await settle();
  const [change] = f.changes();
  assert.equal(f.preview.stage!.sourceText, f.document.getText());
  await f.answer("previewThreadChangeRefused", change!.newRevision);
  await settle();
  assert.equal(f.renders.length, 1, "the render of the current text");
  assert.deepEqual(f.renders[0], { immediate: true });
  assert.equal(f.preview.stage!.sourceText, TEXT, "the stage holds what the page shows until the render replaces it");
  assert.equal(f.preview.probe.threadChangeFallbacks, 1);
  assert.equal(f.preview.webview.outdated, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("no confirmation in two seconds renders the current text", async (t) => {
  t.after(() => mock.timers.reset());
  const f = fixture();
  mock.timers.enable({ apis: ["setTimeout"] });
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(f.changes().length, 1);
  assert.equal(f.renders.length, 0);
  mock.timers.tick(1900);
  await settle();
  assert.equal(f.renders.length, 0, "the page may still answer");
  mock.timers.tick(200);
  await settle();
  assert.equal(f.renders.length, 1);
  assert.equal(f.preview.probe.threadChangeFallbacks, 1);
  // A late answer finds nothing waiting.
  await f.answer("previewThreadChangeApplied", f.document.revision);
  await settle();
  assert.equal(f.preview.probe.threadChanges, 0);
  assert.equal(f.preview.webview.outdated, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a change that arrives while the update waits renders as before, and the late answer does nothing", async () => {
  const f = fixture();
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  const [change] = f.changes();
  assert.equal(f.renders.length, 0);
  // The writer types in the editor: not a comment action, so nothing claims it.
  const end = f.document.getText().length;
  await f.store.applyEdits(f.document, [{ start: end, end, text: "More.\n" }]);
  await settle();
  assert.equal(f.renders.length, 1, "the typed change renders");
  await f.answer("previewThreadChangeApplied", change!.newRevision);
  await settle();
  assert.equal(f.preview.probe.threadChanges, 0, "the answer of an update that was overtaken is ignored");
  assert.equal(f.preview.webview.outdated, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a change that is not thread-only, and a preview that cannot take the update, render as before", async () => {
  // A diagnostic on a line the action writes (the header line of the thread block): no proof that a render gives it again.
  const diagnosed = fixture({ diagnostics: [{ message: "a diagnostic", line: TEXT.split("\n").indexOf(BLOCK.split("\n")[0]!) + 1 }] });
  await diagnosed.request("previewCommentResolve", { threadId: "t_1", resolved: true });
  await settle();
  assert.equal(diagnosed.changes().length, 0);
  assert.equal(diagnosed.renders.length, 1);

  // A page that is not ready on the render the host knows.
  const loading = fixture();
  loading.preview.page.readyRequestId = undefined;
  await loading.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(loading.changes().length, 0);
  assert.equal(loading.renders.length, 1);

  // Incremental updates off: the user asked for the full page every time.
  const full = fixture();
  (full.preview.configuration as { incrementalUpdates: boolean }).incrementalUpdates = false;
  await full.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(full.changes().length, 0);
  assert.equal(full.renders.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a record the page took a change away from is rendered before it is loaded again", async () => {
  const f = fixture();
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  await f.answer("previewThreadChangeApplied", f.changes()[0]!.newRevision);
  await settle();
  assert.ok(f.preview.webview.outdated);
  // The webview is created again and loads the record: its ready report names the old revision.
  const stage = f.preview.stage!;
  await f.manager.handlePageMessage(f.preview, {
    type: "previewReady", documentId: stage.activeDocumentIdentity, revision: stage.activeDocumentRevision - 1, requestId: 1,
  });
  await settle();
  assert.equal(f.renders.length, 1, "the current text is rendered");
  assert.equal(f.preview.page.readyRequestId, undefined, "the page is no longer the one the host knew");
  assert.equal(f.preview.webview.outdated?.asked, true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("two previews of the document are both updated, and a typed edit afterwards renders", async () => {
  const f = fixture();
  const other = f.show();
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(f.renders.length, 0);
  for (const posts of [f.posted, other.posted]) {
    const changes = posts.filter((message) => message.type === "previewThreadChange");
    assert.equal(changes.length, 1);
    assert.equal(changes[0]!.newRevision, f.document.revision);
  }
  assert.equal(other.preview.stage!.sourceText, f.document.getText());
  const end = f.document.getText().length;
  await f.store.applyEdits(f.document, [{ start: end, end, text: "More.\n" }]);
  await settle();
  assert.equal(f.renders.length, 2, "the typed change renders in each preview");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
test("a new thread on a paragraph renders nothing: the markers go to the shown render as an addition", async () => {
  const f = fixture();
  const line = TEXT.split("\n").indexOf("After the thread.") + 1;
  await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
  await settle();
  assert.match(f.document.getText(), /A new thread/u, "the thread was written");
  assert.deepEqual(f.results().map((result) => result.ok), [true]);
  assert.equal(f.renders.length, 0, "no render");
  const [change] = f.changes();
  assert.equal(f.changes().length, 1, "one thread update goes to the page");
  const ids = change!.update.add.map((marker: { id: string }) => marker.id);
  const threadId = ids[0] as string;
  assert.match(threadId, /^t_/u);
  assert.deepEqual(ids, [threadId, threadId], "a start and an end marker of the new thread");
  assert.ok(f.document.getText().includes(markerText(threadId, "start")), "the markers are those written in the document");
  assert.deepEqual(change!.update.add.map((marker: { side: string }) => marker.side), ["start", "end"]);
  assert.deepEqual(change!.threads.map((thread: { id: string }) => thread.id).sort(), ["t_1", threadId].sort());
  assert.equal(f.preview.stage!.sourceText, f.document.getText(), "the stage holds the new text");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
test("a new thread on a list block is not thread-only: the current text renders as before", async () => {
  const f = fixture();
  // The list's end line moves in a way no line map says: the check of the placement cannot prove the page.
  const lines = TEXT.split("\n");
  const line = lines.indexOf("After the thread.") + 1;
  await f.store.applyEdits(f.document, [{ start: 0, end: 0, text: "- one\n- two\n\n" }]);
  await settle();
  const before = f.renders.length;
  f.preview.stage!.sourceText = f.document.getText();
  f.preview.stage!.activeDocumentRevision = f.document.revision;
  await f.request("previewCommentCreate", { selection: { kind: "block", line: 1, endLine: 2 }, body: "On the list" });
  await settle();
  assert.deepEqual(f.results().map((result) => result.ok), [true]);
  assert.equal(f.changes().length, 0, "no thread update goes to the page");
  assert.equal(f.renders.length, before + 1, "the current text renders");
  assert.ok(line > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("the page refusing the markers of a new thread renders the current text", async () => {
  const f = fixture();
  const line = TEXT.split("\n").indexOf("After the thread.") + 1;
  await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
  await settle();
  const [change] = f.changes();
  assert.equal(f.renders.length, 0);
  await f.answer("previewThreadChangeRefused", change!.newRevision);
  await settle();
  assert.equal(f.renders.length, 1, "the render of the current text");
  assert.equal(f.preview.probe.threadChangeFallbacks, 1);
  assert.equal(f.preview.stage!.sourceText, TEXT, "the stage holds what the page shows until the render replaces it");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
test("the first reply to a thread of the comments file moves it into the document without a render", async () => {
  const line = TEXT.split("\n").indexOf("After the thread.") + 1;
  const stored = {
    id: "t_side", resolved: false, createdAt: DATE,
    anchor: { line, endLine: line, quote: "After the thread", prefix: "", suffix: "." },
    comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
  };
  const f = fixture({ sidecar: serializeSidecar({ document: "a.md", threads: [stored] }) });
  await f.request("previewCommentReply", { threadId: "t_side", body: "now in the document" });
  await settle();
  assert.deepEqual(f.results().map((result) => result.ok), [true], JSON.stringify(f.results()));
  assert.ok(f.document.getText().includes("COMMENT:t_side:thread"), "the thread is in the document");
  assert.equal(f.renders.length, 0, "no render");
  const [change] = f.changes();
  assert.equal(f.changes().length, 1);
  assert.deepEqual(change!.update.add.map((marker: { id: string }) => marker.id), ["t_side", "t_side"]);
  assert.equal(f.preview.stage!.sourceText, f.document.getText());
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("a stage with included files takes the update, and so does one whose diagnostics stay where they are", async () => {
  const included = fixture({ dependencies: [path.join(root, "included.md")] });
  await included.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(included.renders.length, 0, "no render");
  assert.equal(included.changes().length, 1);
  assert.deepEqual(included.preview.stage!.dependencies, [path.join(root, "included.md")], "the files the render read are still its own");

  // Above the first changed line, or naming no line: nothing of the diagnostic moves.
  const diagnosed = fixture({ diagnostics: [{ message: "a diagnostic", line: 1, code: "myst-diagnostic" }, { message: "no line" }] });
  await diagnosed.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(diagnosed.renders.length, 0, "no render");
  assert.equal(diagnosed.changes().length, 1);
  assert.equal(diagnosed.preview.stage!.diagnostics.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a hidden panel renders the current text", async () => {
  const f = fixture();
  (f.preview.panel as { visible: boolean }).visible = false;
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(f.changes().length, 0);
  assert.equal(f.renders.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("an undo and a redo of a comment action render: no comment action claims them", async () => {
  const f = fixture();
  await f.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  const [change] = f.changes();
  await f.answer("previewThreadChangeApplied", change!.newRevision);
  await settle();
  assert.equal(f.renders.length, 0);
  for (const reason of ["undo", "redo"] as const) {
    f.manager.events.onDocumentChanged({
      document: f.document, changes: [{ start: 0, length: 0, startLine: 1, endLine: 1, text: "" }], reason,
    } as never);
    await settle();
  }
  assert.equal(f.renders.length, 2, "each renders");
  assert.equal(f.changes().length, 1, "and none is told to the page as a thread change");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
test("a page that took content patches and reported the stage ready takes the update; one still patching renders", async () => {
  const settled = fixture();
  settled.preview.page.patchedRequestId = settled.preview.page.readyRequestId;
  await settled.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(settled.renders.length, 0, "no render");
  assert.equal(settled.changes().length, 1);

  const patching = fixture();
  patching.preview.page.patchedRequestId = (patching.preview.page.readyRequestId ?? 0) + 1;
  await patching.request("previewCommentReply", { threadId: "t_1", body: "second" });
  await settle();
  assert.equal(patching.changes().length, 0);
  assert.equal(patching.renders.length, 1, "renders as before");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
test("a diagnostic is kept when it names no line or a line the action does not write, and moves with the text", () => {
  // One line is added at the end of line 3 and none is written: the lines below 3 move by one.
  const claim = { update: { lineMap: [{ from: 4, delta: 1 }] }, written: [{ first: 3, last: 3 }] } as never;
  const at = (line?: number) => ({ diagnostics: [{ message: "m", ...(line === undefined ? {} : { line }) }] } as never);
  assert.equal(diagnosticsStay({ diagnostics: [] }, claim), true);
  assert.equal(diagnosticsStay(at(), claim), true, "no line");
  assert.equal(diagnosticsStay(at(2), claim), true, "above the first changed line");
  assert.equal(diagnosticsStay(at(9), claim), true, "below it");
  assert.equal(diagnosticsStay(at(3), claim), false, "inside the lines the action writes");
  assert.deepEqual(shiftedDiagnostics(at(9), claim)?.map((diagnostic) => diagnostic.line), [10], "moved with the text");
  assert.deepEqual(shiftedDiagnostics(at(2), claim)?.map((diagnostic) => diagnostic.line), [2], "above: where it is");
});

/** The text of a document with one thread on its code block, whose passage a retarget can change. */
async function codeThreadText(): Promise<string> {
  const source = "# Title\n\n```js\nx();\n```\n\nAfter the code.\n";
  const thread = { id: "t_code", resolved: false, comments: [{ id: "c_code", author: "Ada", createdAt: DATE, body: "why?" }], target: codeTargetAt("x();", 1, 0, 1) };
  const placed = await planNewThread(source, { kind: "block", line: 3, endLine: 5 }, thread);
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  return applyTextEdits(source, placed.edits);
}

/**
 * The placement check of a new comment renders the page before and the page after (two calls of the
 * renderer at most, and the chunk cache of the shown render serves the unchanged chunks); no other
 * action renders anything. None of the five actions renders the document again (`refreshPreviewDocument`).
 */
type Action = "create" | "reply" | "resolve" | "reopen" | "delete" | "move" | "retarget";

/** The document with a line after everything an action writes: where a diagnostic "below" stands. */
const LONG = `${TEXT}The last line.\n`;
const LAST_LINE = LONG.split("\n").indexOf("The last line.") + 1;

/** Two diagnostics of the shown render: on the first line (above), and on the last (below). */
const diagnosticsAround = (): unknown[] => [
  { message: "above", line: 1, code: "myst-diagnostic", file: FILE, severity: "warning" },
  { message: "below", line: LAST_LINE, code: "myst-diagnostic", file: FILE, severity: "warning" },
];

async function perform(action: Action, extensions: boolean, t: TestContext, diagnosed = false) {
  const spy = t.mock.method(renderer, "renderMyst");
  const line = TEXT.split("\n").indexOf("After the thread.") + 1;
  const stored = {
    id: "t_side", resolved: false, createdAt: DATE,
    anchor: { line, endLine: line, quote: "After the thread", prefix: "", suffix: "." },
    comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
  };
  const f = fixture({
    conf: extensions,
    ...(diagnosed ? { text: LONG, diagnostics: diagnosticsAround(), trusted: true } : {}),
    ...(action === "move" ? { sidecar: serializeSidecar({ document: "a.md", threads: [stored] }) } : {}),
    ...(action === "retarget" ? { text: await codeThreadText() } : {}),
  });
  // The text of the retarget case was built with a render of its own.
  spy.mock.resetCalls();
  switch (action) {
    case "create": await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" }); break;
    case "reply": await f.request("previewCommentReply", { threadId: "t_1", body: "second" }); break;
    case "resolve": await f.request("previewCommentResolve", { threadId: "t_1", resolved: true }); break;
    case "reopen":
      await f.request("previewCommentResolve", { threadId: "t_1", resolved: true });
      await settle();
      await f.answer("previewThreadChangeApplied", f.changes()[0]!.newRevision);
      await settle();
      await f.request("previewCommentResolve", { threadId: "t_1", resolved: false });
      break;
    case "delete": await f.request("previewCommentDelete", { threadId: "t_1" }); break;
    case "move": await f.request("previewCommentReply", { threadId: "t_side", body: "now in the document" }); break;
    case "retarget": await f.request("previewCommentRetarget", { threadId: "t_code", target: codeTargetAt("x();", 1, 1, 3) }); break;
  }
  await settle();
  return { f, spy };
}

for (const extensions of [false, true]) {
  for (const action of ["create", "reply", "resolve", "reopen", "delete", "move", "retarget"] as const) {
    // The create and the move of a document under a `conf.py` with extensions render the document
    // before this change (the red case); the others are applied in place with and without it.
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
    test(`CR 617: ${action} ${extensions ? "under a conf.py with extensions" : "without a conf.py"} renders the document 0 times and applies in place`, async (t) => {
      const { f, spy } = await perform(action, extensions, t);
      assert.deepEqual(f.results().map((result) => result.ok), action === "reopen" ? [true, true] : [true], JSON.stringify(f.results()));
      assert.equal(f.renders.length, 0, "in place: no render of the document");
      assert.equal(f.preview.probe.threadChangeFallbacks, 0);
      const sent = f.changes();
      assert.equal(sent.length, action === "reopen" ? 2 : 1, "the page is told of the change");
      const [calls, limit] = [spy.mock.callCount(), action === "create" || action === "move" ? 2 : 0];
      assert.ok(calls <= limit, `${calls} renders inside the placement check, at most ${limit}`);
      assert.equal(f.preview.stage!.sourceText, f.document.getText(), "the stage holds the new text");
    });
  }
}

for (const extensions of [false, true]) {
  for (const action of ["create", "reply", "resolve", "reopen", "delete", "move"] as const) {
    // A diagnostic above the action and one below it: both stay in place, the one below moves with the
    // text, and nothing renders. The "below" case rendered the document before this change.
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S5
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
    test(`CR 617: ${action} ${extensions ? "under a conf.py with extensions" : "without a conf.py"}, with a diagnostic above and below, renders the document 0 times`, async (t) => {
      const { f } = await perform(action, extensions, t, true);
      assert.deepEqual(f.results().map((result) => result.ok), action === "reopen" ? [true, true] : [true], JSON.stringify(f.results()));
      assert.equal(f.renders.length, 0, "in place: no render of the document");
      assert.equal(f.preview.probe.threadChangeFallbacks, 0);
      assert.equal(f.changes().length, action === "reopen" ? 2 : 1, "the page is told of the change");
      const lastLine = f.document.getText().split("\n").indexOf("The last line.") + 1;
      assert.deepEqual(f.preview.stage!.diagnostics.map((diagnostic) => diagnostic.line), [1, lastLine],
        "above: where it was; below: the line the text now stands on, the line a render gives it");
      const [change] = f.changes().slice(-1);
      assert.deepEqual(change!.movedDiagnostics, lastLine === LAST_LINE ? undefined : [{
        from: `${FILE}:${LAST_LINE}: below`, text: `${FILE}:${lastLine}: below`,
      }], "the status region of the page follows");
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("CR 617: the Problems panel holds the line a full render gives a diagnostic below the new comment", async () => {
  problems.clear();
  // Two warnings of the extensions check, as the render publishes them to the Problems panel.
  const f = fixture({
    text: LONG, trusted: true,
    diagnostics: [{ message: "above", line: 1, code: "myst-extension" }, { message: "below", line: LAST_LINE, code: "myst-extension" }],
  });
  f.manager.diagnostics.start();
  const line = LONG.split("\n").indexOf("After the thread.") + 1;
  await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
  await settle();
  const [change] = f.changes();
  assert.equal(f.changes().length, 1);
  await f.answer("previewThreadChangeApplied", change!.newRevision);
  await settle();
  const lastLine = f.document.getText().split("\n").indexOf("The last line.") + 1;
  assert.ok(lastLine > LAST_LINE, "the new comment is above the diagnostic: its line moved");
  assert.deepEqual(problems.get(f.document.id)?.map((entry) => entry.range.start.line), [0, lastLine - 1],
    "the lines of the Problems panel (0-based) are the lines of a render of the new text");
  assert.equal(f.renders.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("CR 617: a diagnostic inside the lines the action writes still renders the current text", async () => {
  const lines = LONG.split("\n");
  const markerLine = lines.findIndex((text) => text.includes(markerText("t_1", "start"))) + 1;
  const headerLine = lines.indexOf(BLOCK.split("\n")[0]!) + 1;
  for (const [action, line] of [["delete", markerLine], ["resolve", headerLine]] as const) {
    const f = fixture({ text: LONG, diagnostics: [{ message: "inside", line, code: "myst-diagnostic", file: FILE }] });
    if (action === "delete") await f.request("previewCommentDelete", { threadId: "t_1" });
    else await f.request("previewCommentResolve", { threadId: "t_1", resolved: true });
    await settle();
    assert.equal(f.changes().length, 0, `${action}: nothing is told to the page`);
    assert.equal(f.renders.length, 1, `${action}: the current text renders`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
test("CR 617: the placement check renders with the context of the shown page: a conf.py with extensions and the source path", async (t) => {
  const f = fixture({ conf: true });
  const spy = t.mock.method(renderer, "renderMyst");
  const line = TEXT.split("\n").indexOf("After the thread.") + 1;
  await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
  await settle();
  assert.ok(spy.mock.callCount() >= 1);
  for (const call of spy.mock.calls) {
    const context = call.arguments[1];
    assert.equal(context?.sourcePath, FILE, "the source path of the shown render");
    assert.deepEqual([...context?.enabledMystExtensions ?? []], ["colon_fence"], "the extensions of the conf.py");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
test("CR 617: a conf.py changed after the render does not change what the placement check renders with", async (t) => {
  const original = CONF;
  try {
    const f = fixture({ conf: true });
    assert.deepEqual([...f.preview.stage!.enabledMystExtensions ?? []], ["colon_fence"], "the stage keeps the extensions of the shown render");
    const spy = t.mock.method(renderer, "renderMyst");
    CONF = 'extensions = ["myst_parser"]\nmyst_enable_extensions = ["dollarmath"]\n';
    const line = TEXT.split("\n").indexOf("After the thread.") + 1;
    await f.request("previewCommentCreate", { selection: { kind: "block", line, endLine: line }, body: "A new thread" });
    await settle();
    assert.ok(spy.mock.callCount() >= 1);
    for (const call of spy.mock.calls) {
      assert.deepEqual([...call.arguments[1]?.enabledMystExtensions ?? []], ["colon_fence"], "the extensions the shown page was rendered with");
    }
  } finally {
    CONF = original;
  }
});
