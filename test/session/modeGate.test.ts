/**
 * The mode gate of the session (CR 596): what each Studio mode lets a page change. The real
 * `PreviewManager` runs over an in-memory document store whose edits are counted; the page is a
 * stub panel whose posts are recorded. The classification table is checked against the protocol's
 * own registry, so a new page message type that nobody classified fails here.
 */

import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { FLUSH_WAIT_MS } from "../../src/core/preview/flushWait";
import { PAGE_TO_HOST_VALIDATORS, type PageToHostType } from "../../src/core/protocol/pageToHost";
import { STUDIO_MODES, type StudioMode } from "../../src/core/protocol/studioMode";
import { modeAllows, PAGE_MESSAGE_MODE_CLASSES } from "../../src/session/modeGate";
import { PAGE_MESSAGE_GATES } from "../../src/session/pageMessages";
import { PreviewManager } from "../../src/session/previewManager";
import { PreviewSession } from "../../src/session/previewSession";
import { MODE_FLUSH_FAILED } from "../../src/session/studioController";
import { nodeHostPorts } from "./nodeHostPorts";

const MARKDOWN = "# Title\n\n- [ ] task\n\nSecond paragraph.\n";
const settle = async (): Promise<void> => {
  for (let index = 0; index < 20; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

function fixture(
  mode: StudioMode,
  options: { pagePosts?: boolean; onPost?: (message: Record<string, any>) => void; markdown?: string } = {},
) {
  const store = createMemoryDocumentStore();
  const document = store.add("file:///w/a.md", options.markdown ?? MARKDOWN, "/w/a.md");
  const edits: string[] = [];
  const originalApply = store.applyEdits.bind(store);
  store.applyEdits = (target, changes, applyOptions) => {
    edits.push(target.getText());
    return originalApply(target, changes, applyOptions);
  };
  const host = {
    ...nodeHostPorts,
    files: {},
    documents: store,
    ui: { setPreviewEditing: () => undefined, showWarning: () => Promise.resolve(undefined) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const posted: Array<Record<string, any>> = [];
  const panel = {
    active: true,
    postMessage: (message: Record<string, unknown>) => {
      posted.push(message);
      options.onPost?.(message);
      return Promise.resolve(options.pagePosts ?? true);
    },
  };
  const preview = new PreviewSession({
    panel, followsActiveEditor: false, document, documentUri: document.id, workspaceRoot: "/w",
    sessionRoots: [], navigationRoots: [], workspaceFolder: undefined, restrictedReads: false, webview: {},
    states: {}, state: undefined, status: "success", configuration: { showComments: true }, plantUmlConfiguration: {},
    plantUmlEngineSettings: {}, frontmatterConfiguration: {},
    rootSources: { bundleRoot: "user", projectRoot: "user" }, settingsDiagnostics: [], mode,
  } as never);
  const revision = document.revision;
  const path = options.markdown === undefined ? undefined : "/w/a.md";
  preview.stage = { activeDocumentIdentity: document.id, activeDocumentRevision: revision, requestId: 1, activeDocumentPath: path } as never;
  preview.page.readyRequestId = 1;
  (manager as unknown as { live: Set<PreviewSession> }).live.add(preview);
  manager.rendering.refreshPreviewDocument = () => Promise.resolve() as never;
  const send = (type: string, extra: Record<string, unknown> = {}): PromiseLike<void> | undefined =>
    manager.handlePageMessage(preview, { type, documentId: document.id, revision, requestId: 1, ...extra });
  return { manager, preview, posted, send, document, store, edits };
}

const EDIT_SAVE = { editId: "e1", line: 5, endLine: 5, originalText: "Second paragraph.\n", editedText: "Changed.\n", final: true };
const TOGGLE = { editId: "t1", line: 3, endLine: 3, column: 2, checked: true };
const FRONTMATTER = { editId: "f1", fieldName: "status", fieldValue: "ready" };

// The page messages that change the document in edit mode only: written out here, apart from the
// table under test, so a wrong class in that table is a failure and not a copy.
const EDIT_ONLY: readonly PageToHostType[] = [
  "previewEditOpen", "previewEditSave", "previewEditCancel", "previewFrontmatterSave", "previewFindReplace",
  "previewLabelRename", "previewBlockMove", "previewBlocksCopy", "previewBlocksCut", "previewBlocksDelete",
  "previewBlocksPaste", "previewBlankRunDelete", "previewDropFiles", "previewListTargets",
  "previewListCitations", "previewPickDocument", "previewPickImage", "previewPasteImage", "previewPasteHtml",
];
const READING_WRITES: readonly PageToHostType[] = [
  "previewCheckboxToggle", "previewCommentCreate", "previewCommentReply", "previewCommentResolve",
  "previewCommentDelete", "previewCommentRetarget", "previewThreadReply", "previewThreadDelete",
  "previewDiagramTextEdit",
];

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S1
test("every page message type is classified, and the classes are the ones the mode policy names", () => {
  const types = Object.keys(PAGE_TO_HOST_VALIDATORS) as PageToHostType[];
  assert.deepEqual(Object.keys(PAGE_MESSAGE_MODE_CLASSES).sort(), [...types].sort(), "one class per validator");
  assert.deepEqual(Object.keys(PAGE_MESSAGE_GATES).sort(), [...types].sort(), "one gate per validator");
  for (const type of types) {
    const expected = EDIT_ONLY.includes(type) ? "edit"
      : READING_WRITES.includes(type) ? "reading-write"
        : type === "previewEditModeChanged" ? "edit-entry" : "read";
    assert.equal(PAGE_MESSAGE_MODE_CLASSES[type], expected, type);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S2
// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S3
test("the mode table: read-write allows every message, limited the reading writes, read-only only reads", () => {
  const base = { documentId: "d", revision: 1, requestId: 1 };
  for (const type of Object.keys(PAGE_TO_HOST_VALIDATORS) as PageToHostType[]) {
    // An edit-mode report with no flag is a leave: a read.
    const message = { ...base, type } as never;
    assert.equal(modeAllows("readwrite", message), true, `readwrite ${type}`);
    const edit = EDIT_ONLY.includes(type);
    const write = READING_WRITES.includes(type);
    assert.equal(modeAllows("limited", message), !edit, `limited ${type}`);
    assert.equal(modeAllows("readonly", message), !edit && !write, `readonly ${type}`);
  }
  // Leaving edit mode is a read in every mode; entering it is an edit.
  for (const mode of STUDIO_MODES.filter((name) => name !== "readwrite")) {
    assert.equal(modeAllows(mode, { type: "previewEditModeChanged", editMode: true } as never), false, mode);
    assert.equal(modeAllows(mode, { type: "previewEditModeChanged", editMode: false } as never), true, mode);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S1
test("a read-write session applies an edit and a checkbox toggle", async () => {
  const f = fixture("readwrite");
  await f.send("previewEditSave", EDIT_SAVE);
  await settle();
  assert.match(f.document.getText(), /Changed\./);
  const toggled = fixture("readwrite");
  await toggled.send("previewCheckboxToggle", TOGGLE);
  assert.match(toggled.document.getText(), /- \[x\] task/);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S2
test("a limited session refuses every edit message, applies nothing and answers the page", async () => {
  const f = fixture("limited");
  await f.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  await f.send("previewEditSave", EDIT_SAVE);
  await f.send("previewEditCancel", { editId: "e1" });
  await f.send("previewFrontmatterSave", FRONTMATTER);
  await f.send("previewBlockMove", { line: 5, endLine: 5, neighbourLine: 3, neighbourEndLine: 3, direction: "up" });
  await settle();
  assert.equal(f.document.getText(), MARKDOWN, "the document is untouched");
  assert.deepEqual(f.edits, [], "no edit reached the document store");
  const answers = f.posted.map((message) => message.type);
  assert.deepEqual(answers, ["previewEditSource", "previewEditSource", "previewFrontmatterResult", "previewBlockMoveResult"]);
  const block = f.posted.find((message) => message.type === "previewBlockMoveResult");
  assert.equal(block?.ok, false);
  assert.ok(typeof block?.reason === "string" && block.reason.length > 0);
  const frontmatter = f.posted.find((message) => message.type === "previewFrontmatterResult");
  assert.ok(frontmatter, "the frontmatter editor is answered");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S3
test("a limited session still applies a checkbox toggle: reading mode keeps its writes", async () => {
  const f = fixture("limited");
  await f.send("previewCheckboxToggle", TOGGLE);
  assert.match(f.document.getText(), /- \[x\] task/);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-021#S4
test("a read-only session refuses the checkbox toggle and the edits, and still takes a refresh", async () => {
  const f = fixture("readonly");
  await f.send("previewCheckboxToggle", TOGGLE);
  await f.send("previewEditSave", EDIT_SAVE);
  await settle();
  assert.equal(f.document.getText(), MARKDOWN);
  assert.deepEqual(f.edits, []);
  const toggled = f.posted.find((message) => message.type === "previewCheckboxResult");
  assert.ok(toggled, "the toggle is answered, so the box never stays busy: " + JSON.stringify(f.posted));
  assert.ok(typeof toggled.error === "string" && toggled.error.length > 0);
  f.posted.length = 0;
  await f.send("previewScroll", { sourceLine: 1, scrollTop: 0 });
  assert.deepEqual(f.posted, [], "a read is not refused");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S1
test("a report that edit mode is on is answered with the mode in a limited session", async () => {
  const f = fixture("limited");
  await f.send("previewEditModeChanged", { editMode: true });
  await settle();
  assert.deepEqual(f.posted.map((message) => [message.type, message.mode]), [["previewMode", "limited"]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S2
test("the stored edit mode is neither read nor written outside read-write, and is in read-write", async () => {
  const updates: Array<[string, unknown]> = [];
  const store = {
    get: () => true,
    keys: (): string[] => [],
    update: (key: string, value: unknown) => { updates.push([key, value]); return Promise.resolve(); },
  };
  for (const mode of ["limited", "readonly"] as const) {
    const f = fixture(mode);
    f.manager.choices.load(store as never);
    await f.send("previewEditModeChanged", { editMode: true });
    await f.send("previewEditModeChanged", { editMode: false });
    assert.deepEqual(updates, [], mode + " writes nothing");
    assert.equal(f.manager.choices.storedEditMode(mode), undefined, mode + " reads nothing");
  }
  const writable = fixture("readwrite");
  writable.manager.choices.load(store as never);
  await writable.send("previewEditModeChanged", { editMode: true });
  assert.deepEqual(updates, [["markdownOkfSchemaStudio.editMode", true]]);
  assert.equal(writable.manager.choices.storedEditMode("readwrite"), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S3
test("a mode change flushes the page, tells it the mode, and keeps the mode when the flush fails", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let answer: ((message: Record<string, any>) => void) | undefined;
  const f = fixture("readwrite", { onPost: (message) => answer?.(message) });
  answer = (message) => {
    if (message.type === "previewFlushEdit") {
      void f.send("previewEditFlushed", { flushId: message.flushId, flushed: true });
    }
  };
  const change = f.manager.studio.setMode(f.preview, "limited");
  await settle();
  assert.equal(f.posted.at(-1)?.type, "previewSaveCommand", "the page is asked to write its typed text first");
  assert.equal(f.preview.mode, "readwrite", "the mode holds until the flush ends");
  await f.send("previewSaveRequest");
  await settle();
  t.mock.timers.tick(10);
  await settle();
  await change;
  assert.equal(f.preview.mode, "limited");
  assert.deepEqual(f.posted.map((message) => message.type), ["previewSaveCommand", "previewFlushEdit", "previewMode"]);
  assert.equal(f.posted.at(-1)?.mode, "limited");

  const silent = fixture("readwrite");
  const refused = silent.manager.studio.setMode(silent.preview, "readonly");
  const outcome = assert.rejects(refused, { message: MODE_FLUSH_FAILED });
  await settle();
  for (let waited = 0; waited <= FLUSH_WAIT_MS + 100; waited += 50) {
    t.mock.timers.tick(50);
    await settle();
  }
  await outcome;
  assert.equal(silent.preview.mode, "readwrite", "a flush that did not finish changes no mode");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S4
// @tests_req SwRS-MDOKFSTUDIO-EMBED-006#S1
test("leaving read-write with an open editor: the typed text is saved, the editor is closed, then the mode applies", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  // The page of the real sequence: it answers the save command with an autosave and the save request,
  // the flush with a final save and its answer; a final save it sends once the mode changed is its own.
  const typed = "Typed in the editor.\n";
  let editorOpen = true;
  const refused: string[] = [];
  let page: ReturnType<typeof fixture> | undefined;
  const postFinal = (): void => {
    if (!editorOpen) return;
    editorOpen = false;
    void page!.send("previewEditSave", { ...EDIT_SAVE, editedText: typed, final: true });
  };
  page = fixture("readwrite", {
    onPost: (message) => {
      if (message.type === "previewSaveCommand") {
        void page!.send("previewEditSave", { ...EDIT_SAVE, editedText: typed, final: false });
        void page!.send("previewSaveRequest");
      } else if (message.type === "previewFlushEdit") {
        postFinal();
        void page!.send("previewEditFlushed", { flushId: message.flushId, flushed: true });
      } else if (message.type === "previewMode" && message.mode !== "readwrite") {
        postFinal();
      } else if (message.type === "previewEditSource" && message.error) {
        refused.push(String(message.error));
      }
    },
  });
  await page.send("previewEditOpen", { editId: "e1", line: 5, endLine: 5 });
  assert.equal(page.preview.edits.lock.pageEditorOpen, true, "the host knows the open editor");
  page.posted.length = 0;
  const change = page.manager.studio.setMode(page.preview, "readonly");
  await settle();
  for (let waited = 0; waited < 300; waited += 50) {
    t.mock.timers.tick(50);
    await settle();
  }
  await change;
  assert.equal(page.preview.mode, "readonly");
  assert.equal(page.document.getText(), MARKDOWN.replace("Second paragraph.\n", typed), "the final text is in the document");
  assert.equal(page.preview.edits.active, undefined, "the editor is released");
  assert.deepEqual(refused, [], "no save of the page was refused");
  assert.equal(page.posted.at(-1)?.type, "previewMode");
  assert.equal(page.posted.at(-1)?.mode, "readonly");
  assert.equal(editorOpen, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-006#S1
test("the flush of a session is true when its page answers, and acts on that session only", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const f = fixture("readwrite");
  const other = fixture("readwrite");
  const flushed = f.manager.edits.flushSession(f.preview);
  await settle();
  assert.deepEqual(f.posted.map((message) => message.type), ["previewSaveCommand"]);
  assert.deepEqual(other.posted, [], "no other session is asked");
  await f.send("previewSaveRequest");
  await settle();
  t.mock.timers.tick(10);
  await settle();
  assert.equal(await flushed, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-006#S2
test("a page that never answers makes the flush false after the bound, and the session still works", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const f = fixture("readwrite");
  const flushed = f.manager.edits.flushSession(f.preview);
  await settle();
  for (let waited = 0; waited <= FLUSH_WAIT_MS + 100; waited += 50) {
    t.mock.timers.tick(50);
    await settle();
  }
  assert.equal(await flushed, false);
  assert.equal(f.preview.edits.saveWaiters.length, 0, "the waiter is gone");
  await f.send("previewEditSave", EDIT_SAVE);
  await settle();
  assert.match(f.document.getText(), /Changed\./, "the session still applies an edit");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-006#S3
test("a session with no page up has nothing to flush", async () => {
  const f = fixture("readwrite");
  f.preview.page.readyRequestId = undefined;
  assert.equal(await f.manager.edits.flushSession(f.preview), true);
  assert.deepEqual(f.posted, []);
  const unreachable = fixture("readwrite", { pagePosts: false });
  assert.equal(await unreachable.manager.edits.flushSession(unreachable.preview), true);
  assert.equal(unreachable.preview.edits.saveWaiters.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S3
test("the VS Code host registers no handler for the Studio answers: a page's notice, picker or key report is ignored", async () => {
  const f = fixture("readwrite");
  for (const [type, extra] of [
    ["previewNoticeAnswer", { noticeId: "n" }], ["previewConfirmAnswer", { confirmId: "c", confirmed: true }],
    ["previewPickerBrowse", { pickerId: "p", folder: "" }], ["previewPickerChoice", { pickerId: "p" }],
    ["previewKeyDown", { key: "s", code: "KeyS", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }],
    ["previewAssetFailed", { src: "a.png" }],
  ] as const) {
    await f.send(type, extra);
  }
  await settle();
  assert.deepEqual(f.posted, [], "nothing is answered");
  assert.equal(f.document.getText(), MARKDOWN);
});

const TEXT_THREAD = "Alpha <!-- COMMENT:t_1:start -->beta gamma<!-- COMMENT:t_1:end --> delta.\n\n"
  + "<!-- COMMENT:t_1:thread\n<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-09T09:29:45.615Z\">\nwhy?\n</comment>\n-->\n";
const LINE = "Alpha beta gamma delta.";
const TEXT_MOVE = {
  threadId: "t_1",
  target: {
    kind: "text",
    selection: {
      kind: "range",
      start: { line: 1, endLine: 1, text: LINE, offset: LINE.indexOf("gamma") },
      end: { line: 1, endLine: 1, text: LINE, offset: LINE.indexOf("delta") + 5 },
    },
  },
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S4
test("a limited session moves the edges of a text thread, a read-only one refuses and leaves the document as it is", async () => {
  const limited = fixture("limited", { markdown: TEXT_THREAD });
  await limited.send("previewCommentRetarget", TEXT_MOVE);
  await settle();
  assert.match(limited.document.getText(), /^Alpha beta <!-- COMMENT:t_1:start -->gamma delta<!-- COMMENT:t_1:end -->\./u);
  const readOnly = fixture("readonly", { markdown: TEXT_THREAD });
  await readOnly.send("previewCommentRetarget", TEXT_MOVE);
  await settle();
  assert.equal(readOnly.document.getText(), TEXT_THREAD, "the document is untouched");
  assert.deepEqual(readOnly.edits, [], "no edit reached the document store");
  const answer = readOnly.posted.find((message) => message.type === "previewCommentResult");
  assert.equal(answer?.ok, false, "the page is answered, so the highlight goes back");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
test("a create or a reply the mode refuses is answered with the comment box that sent it", async () => {
  const readOnly = fixture("readonly");
  const selection = { kind: "block", line: 5, endLine: 5 };
  await readOnly.send("previewCommentCreate", { selection, body: "why?", boxId: "b1" });
  await readOnly.send("previewCommentReply", { threadId: "t_00000001", body: "because", boxId: "b2" });
  await settle();
  const answers = readOnly.posted.filter((message) => message.type === "previewCommentResult");
  assert.deepEqual(answers.map((answer) => [answer.kind, answer.ok, answer.boxId]), [["create", false, "b1"], ["reply", false, "b2"]]);
  assert.deepEqual(readOnly.edits, []);
});
