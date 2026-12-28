/**
 * Requirement tests of the palette's host requests: the bounded citation scan (`bibScan.ts`) and the
 * refusals and answers of the host request controller (`features/hostRequests.ts`). Each test
 * asserts the behaviour of the current code through the controller's registered handlers.
 */

import * as assert from "node:assert/strict";
import { mock, test } from "node:test";

import type { FileSystem } from "../../src/host-api/fileSystem";
import type { PickedFile } from "../../src/host-api/hostUi";
import { HostRequestController } from "../../src/session/features/hostRequests";
import { MAX_BIB_BYTES, scanBibKeys, SCAN_TIMEOUT_MS } from "../../src/session/bibScan";
import type { PageMessageRouter } from "../../src/session/pageMessages";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { CITATIONS_NEED_TRUST } from "../../src/session/features/hostRequests";

const DOC = "/ws/docs/chapter.md";
const STALE = "The preview is out of date. Try again once it has refreshed.";
const NOT_A_FILE = "The preview is out of date, or the document is not a file.";

interface FakeFile { size: number; text?: string; unreadable?: boolean }

/** A file system over `{ path: FakeFile }` that records the files that were read. */
function bibFiles(entries: Record<string, FakeFile>, onRead?: (path: string) => void): { files: FileSystem; read: string[] } {
  const read: string[] = [];
  const files = {
    stat: (path: string) => Promise.resolve({ kind: "file" as const, size: entries[path].size }),
    readFile: (path: string) => {
      read.push(path);
      onRead?.(path);
      if (entries[path].unreadable) return Promise.reject(new Error("EACCES"));
      return Promise.resolve(new TextEncoder().encode(entries[path].text ?? ""));
    },
  } as unknown as FileSystem;
  return { files, read };
}

function workspaceOf(found: string[][]): never {
  let call = 0;
  return {
    folderOf: () => ({ id: "ws", path: "/ws", name: "ws" }),
    findFiles: () => Promise.resolve(found[Math.min(call++, found.length - 1)]),
  } as never;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
test("the scan skips files that do not fit in 2 MiB, marks the list truncated and skips an unreadable file", async () => {
  const big = MAX_BIB_BYTES - 10;
  const { files, read } = bibFiles({
    "/ws/docs/a.bib": { size: big, text: "@book{alpha,\n  title = {Alpha}\n}\n" },
    "/ws/docs/b.bib": { size: 1024 * 1024, text: "@book{beta,\n}\n" },
    "/ws/docs/c.bib": { size: 5, unreadable: true },
    "/ws/docs/d.bib": { size: 5, text: "@book{delta,\n}\n" },
  });
  const result = await scanBibKeys(DOC, {
    files,
    workspace: workspaceOf([["/ws/docs/a.bib", "/ws/docs/b.bib", "/ws/docs/c.bib", "/ws/docs/d.bib"], []]),
  });
  assert.deepEqual(result.items.map((item) => item.key), ["alpha", "delta"], "b.bib does not fit, c.bib is unreadable");
  assert.equal(result.truncated, true);
  assert.equal(result.files, 2);
  assert.deepEqual(read, ["/ws/docs/a.bib", "/ws/docs/c.bib", "/ws/docs/d.bib"], "the oversized file is never read");

  const small = bibFiles({ "/ws/docs/a.bib": { size: 10, text: "@book{alpha,\n}\n" } });
  const fits = await scanBibKeys(DOC, { files: small.files, workspace: workspaceOf([["/ws/docs/a.bib"], []]) });
  assert.equal(fits.truncated, false, "files within the cap do not truncate");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S2
test("the scan reads the document's own folder before the rest of its workspace folder", async () => {
  const near = "/ws/docs/near.bib";
  const far = "/ws/other/far.bib";
  const { files, read } = bibFiles({
    [near]: { size: 5, text: "@book{close,\n}\n" },
    [far]: { size: 5, text: "@book{away,\n}\n" },
  });
  const searches: string[][] = [];
  const workspace = {
    folderOf: () => ({ id: "ws", path: "/ws", name: "ws" }),
    findFiles: (query: { base: string; pattern: string; exclude: string }) => {
      searches.push([query.pattern, query.exclude]);
      return Promise.resolve(query.base === "/ws/docs" ? [near] : [far, near]);
    },
  } as never;
  const result = await scanBibKeys(DOC, { files, workspace });
  assert.deepEqual(read, [near, far], "the file next to the document is read first, once");
  assert.deepEqual(result.items.map((item) => item.key), ["away", "close"]);
  const skipped = "{**/node_modules/**,**/.git/**,**/_build/**,**/.venv/**,**/venv/**,**/out/**,**/dist/**}";
  assert.deepEqual(searches, [["**/*.bib", skipped], ["**/*.bib", skipped]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S3
test("exactly 20 bibliography files are a complete list, a 21st marks it truncated", async () => {
  const names = Array.from({ length: 21 }, (_, index) => `/ws/docs/f${index}.bib`);
  const entries = Object.fromEntries(names.map((name, index) => [name, { size: 5, text: `@book{k${index},\n}\n` }]));
  const { files } = bibFiles(entries);
  const requested: number[] = [];
  const workspace = (list: string[]): never => ({
    folderOf: () => ({ id: "ws", path: "/ws", name: "ws" }),
    findFiles: (query: { maxResults: number }) => {
      requested.push(query.maxResults);
      return Promise.resolve(list.slice(0, query.maxResults));
    },
  }) as never;
  const exact = await scanBibKeys(DOC, { files, workspace: workspace(names.slice(0, 20)) });
  assert.equal(exact.files, 20);
  assert.equal(exact.truncated, false, "nothing was cut");
  const more = await scanBibKeys(DOC, { files, workspace: workspace(names) });
  assert.equal(more.files, 20);
  assert.equal(more.truncated, true);
  assert.ok(requested.every((count) => count === 21), "the search asks for one file more than it keeps");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S3
test("a scan still running after 5 seconds stops reading and marks the list truncated; a fast scan clears the timer", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    assert.equal(SCAN_TIMEOUT_MS, 5000);
    const entries = {
      "/ws/docs/a.bib": { size: 10, text: "@book{alpha,\n}\n" },
      "/ws/docs/b.bib": { size: 10, text: "@book{beta,\n}\n" },
    };
    // The time limit is reached while the first file is read.
    const slow = bibFiles(entries, () => mock.timers.tick(SCAN_TIMEOUT_MS));
    const result = await scanBibKeys(DOC, {
      files: slow.files,
      workspace: workspaceOf([["/ws/docs/a.bib", "/ws/docs/b.bib"], []]),
    });
    assert.deepEqual(slow.read, ["/ws/docs/a.bib"], "no file is read after the limit");
    assert.equal(result.truncated, true);
    assert.deepEqual(result.items.map((item) => item.key), ["alpha"], "the list holds the keys read so far");

    // A search that is still running is told to stop.
    let signal: AbortSignal | undefined;
    await scanBibKeys(DOC, { files: bibFiles(entries).files, workspace: {
      folderOf: () => undefined,
      findFiles: (query: { signal: AbortSignal }) => {
        signal = query.signal;
        assert.equal(signal.aborted, false);
        mock.timers.tick(SCAN_TIMEOUT_MS);
        return Promise.resolve([]);
      },
    } as never });
    assert.equal(signal!.aborted, true, "the search is cancelled");

    const fast = bibFiles(entries);
    const clear = mock.method(globalThis, "clearTimeout");
    const done = await scanBibKeys(DOC, { files: fast.files, workspace: workspaceOf([["/ws/docs/a.bib", "/ws/docs/b.bib"], []]) });
    assert.equal(done.truncated, false);
    assert.equal(clear.mock.callCount(), 1, "the timer is cleared when the scan ends in time");
    clear.mock.restore();
  } finally {
    mock.timers.reset();
  }
});

interface Setup {
  answers: Array<Record<string, unknown>>;
  preview: { restrictedReads: boolean; document: unknown; stage: unknown; documentUri: string; edits: { active?: unknown } };
  dialogs: number;
  /** The options of the last file dialog. */
  dialog: unknown;
  writes: number;
  scans: string[];
  ask(type: string, extra?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

interface SetupOptions {
  restrictedReads?: boolean;
  documentPath?: string | undefined;
  revision?: number;
  stageRevision?: number;
  documentId?: string;
  workspaceFolder?: string | undefined;
  picked?: PickedFile | undefined;
  canonical?: (value: string) => string;
  text?: string;
  bibFailure?: unknown;
  /** The `.bib` files the workspace holds, by path. */
  bib?: Record<string, string>;
  pickFailure?: unknown;
  /** Which paths lie in a workspace folder (every one without it). */
  inWorkspace?: (path: string) => boolean;
  /** The block editor the host holds open, on this render revision (the default message revision). */
  editorOpenOn?: number;
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** A controller whose handlers are called directly, over fakes that count dialogs, writes and reads. */
function setup(options: SetupOptions = {}): Setup {
  const documentPath = "documentPath" in options ? options.documentPath : DOC;
  const state = { dialogs: 0, dialog: undefined as unknown, writes: 0, scans: [] as string[] };
  const bib = options.bib ?? {};
  const files = {
    stat: (path: string) => {
      state.scans.push(`stat ${path}`);
      return path in bib ? Promise.resolve({ kind: "file", size: bib[path].length }) : Promise.reject(new Error("unexpected stat"));
    },
    readFile: (path: string) => {
      state.scans.push(`read ${path}`);
      return path in bib ? Promise.resolve(new TextEncoder().encode(bib[path])) : Promise.reject(new Error("unexpected read"));
    },
    writeFile: () => { state.writes += 1; return Promise.resolve(); },
    rename: () => { state.writes += 1; return Promise.resolve(); },
    delete: () => Promise.resolve(),
    readDirectory: () => Promise.resolve([]),
  } as unknown as FileSystem;
  const folder = "workspaceFolder" in options ? options.workspaceFolder : "/ws";
  const manager = {
    host: {
      files,
      workspace: {
        folderOf: (path: string) => (folder === undefined || options.inWorkspace?.(path) === false
          ? undefined : { id: "ws", path: folder, name: "ws" }),
        findFiles: (search: { base: string }) => {
          state.scans.push(`find ${search.base}`);
          if (options.bibFailure) return Promise.reject(options.bibFailure);
          return Promise.resolve(Object.keys(bib));
        },
      },
      ui: {
        pickFile: (dialog: unknown) => {
          state.dialogs += 1;
          state.dialog = dialog;
          return "pickFailure" in options ? Promise.reject(options.pickFailure) : Promise.resolve(options.picked);
        },
        writeClipboard: () => Promise.resolve(),
      },
    },
    canonicalPath: options.canonical ?? ((value: string) => value),
  } as unknown as PreviewManager;
  const handlers = new Map<string, (message: unknown, preview: PreviewSession) => unknown>();
  const router = { on: (type: string, handler: never) => handlers.set(type, handler) } as unknown as PageMessageRouter;
  new HostRequestController(manager).register(router);
  const answers: Array<Record<string, unknown>> = [];
  const revision = options.revision ?? 3;
  const document = {
    id: options.documentId ?? "file:///ws/docs/chapter.md",
    path: documentPath,
    revision,
    getText: () => options.text ?? "(intro)=\n# Intro\n\n(next)=\n## Next\n",
  };
  const preview = {
    restrictedReads: options.restrictedReads ?? false,
    workspaceFolder: folder === undefined ? undefined : { id: "ws", path: folder, name: "ws" },
    document,
    stage: { activeDocumentRevision: options.stageRevision ?? revision },
    edits: {
      active: options.editorOpenOn === undefined
        ? undefined
        : { documentId: "file:///ws/docs/chapter.md", revision: options.editorOpenOn },
    },
    documentUri: "file:///ws/docs/chapter.md",
    postToPage: (message: Record<string, unknown>) => { answers.push(message); return Promise.resolve(true); },
  };
  let count = 0;
  return Object.assign(state, {
    answers,
    preview,
    async ask(type: string, extra: Record<string, unknown> = {}) {
      count += 1;
      const editId = `req-${count}`;
      await handlers.get(type)!({ type, documentId: preview.documentUri, revision: 3, requestId: count, editId, ...extra }, preview as unknown as PreviewSession);
      const answer = answers.find((message) => message.editId === editId);
      assert.ok(answer, `no answer to ${type}`);
      assert.equal(answer.type, `${type}Result`);
      return answer;
    },
  }) as Setup;
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-107#S5
test("a label request for a stale preview is answered with the out-of-date error, a current one with the labels", async () => {
  const stale = setup({ stageRevision: 2 });
  assert.deepEqual(await stale.ask("previewListTargets"), {
    type: "previewListTargetsResult", documentId: "file:///ws/docs/chapter.md", revision: 3, requestId: 1, editId: "req-1",
    ok: false, reason: STALE,
  });
  const current = await setup().ask("previewListTargets");
  assert.equal(current.ok, true);
  assert.deepEqual((current.items as Array<{ value: string }>).map((item) => item.value), ["intro", "next"]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S2
test("the label list is answered in a preview with restricted reads, the citation list is refused", async () => {
  const restrictedReads = setup({ restrictedReads: true });
  const labels = await restrictedReads.ask("previewListTargets");
  assert.equal(labels.ok, true);
  assert.equal((labels.items as unknown[]).length, 2);
  const citations = await restrictedReads.ask("previewListCitations");
  assert.equal(citations.ok, false);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S4
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
test("the citation list needs a trusted workspace folder: refused with its reason in a restricted-reads preview, no file read", async () => {
  const restrictedReads = setup({ restrictedReads: true });
  const answer = await restrictedReads.ask("previewListCitations");
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, CITATIONS_NEED_TRUST);
  assert.equal(answer.reason,
    "Listing citations searches the workspace for .bib files, which needs a trusted workspace folder that holds this file.");
  assert.deepEqual(restrictedReads.scans, []);
  const writable = await setup().ask("previewListCitations");
  assert.equal(writable.ok, true);
  assert.deepEqual(writable.items, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-016#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-107#S5
test("every answer carries the result type and the identity of its request, with the payload or the reason", async () => {
  const preview = setup({ picked: { path: "/ws/docs/other.md", local: true } as PickedFile });
  const identity = (type: string, count: number) =>
    ({ type, documentId: "file:///ws/docs/chapter.md", revision: 3, requestId: count, editId: `req-${count}` });
  const targets = await preview.ask("previewListTargets");
  assert.deepEqual(targets, {
    ...identity("previewListTargetsResult", 1), ok: true, truncated: false,
    items: [{ value: "intro", label: "intro", detail: "Intro" }, { value: "next", label: "next", detail: "Next" }],
  });
  assert.deepEqual(await preview.ask("previewPickDocument"),
    { ...identity("previewPickDocumentResult", 2), ok: true, path: "other" });
  assert.deepEqual(await preview.ask("previewPasteHtml", { html: "<b>x</b>" }),
    { ...identity("previewPasteHtmlResult", 3), ok: true, markdown: "**x**" });
  assert.deepEqual(await preview.ask("previewPasteImage", { mime: "image/svg+xml", dataBase64: "AA==" }),
    { ...identity("previewPasteImageResult", 4), ok: false, reason: "That clipboard image type is not supported." });
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
test("a citation request for a stale preview is answered with the out-of-date error and reads no file", async () => {
  const stale = setup({ stageRevision: 2 });
  const answer = await stale.ask("previewListCitations");
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, STALE);
  assert.deepEqual(stale.scans, []);
  assert.equal((await setup().ask("previewListCitations")).ok, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
test("a citation answer holds the keys as items with their titles", async () => {
  const preview = setup({ bib: { "/ws/docs/refs.bib": "@book{zed,\n  title = {Zed title}\n}\n@misc{bare,}\n" } });
  assert.deepEqual(await preview.ask("previewListCitations"), {
    type: "previewListCitationsResult", documentId: "file:///ws/docs/chapter.md", revision: 3, requestId: 1, editId: "req-1",
    ok: true, truncated: false,
    items: [{ value: "bare", label: "bare" }, { value: "zed", label: "zed", detail: "Zed title" }],
  });
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
test("a citation scan that throws is answered with ok false and the message of the error", async () => {
  const answer = await setup({ bibFailure: new Error("search backend down") }).ask("previewListCitations");
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, "search backend down");
  const thrown = await setup({ bibFailure: "no search service" }).ask("previewListCitations");
  assert.deepEqual({ ok: thrown.ok, reason: thrown.reason }, { ok: false, reason: "no search service" });
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S3
test("the document picker opens in a restricted-reads preview and in a writable one", async () => {
  for (const options of [{ restrictedReads: true }, {}]) {
    const preview = setup(options);
    assert.deepEqual(
      { ok: (await preview.ask("previewPickDocument")).ok, dialogs: preview.dialogs },
      { ok: true, dialogs: 1 },
    );
  }
  const preview = setup({ picked: { path: "/ws/docs/guide/setup.md", local: true } as PickedFile });
  const answer = await preview.ask("previewPickDocument");
  assert.deepEqual({ ok: answer.ok, path: answer.path }, { ok: true, path: "guide/setup" });
  assert.deepEqual(preview.dialog,
    { defaultDirectory: "/ws/docs", filters: { Markdown: ["md", "markdown"] }, openLabel: "Link document" });
  const cancelled = await setup().ask("previewPickDocument");
  assert.deepEqual({ ok: cancelled.ok, cancelled: cancelled.cancelled, path: cancelled.path },
    { ok: true, cancelled: true, path: undefined });
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-109#S3
test("the image picker of a standalone file accepts an image of the document folder and refuses one elsewhere", async () => {
  const picked = (path: string): { picked: PickedFile } => ({ picked: { path, local: true } as PickedFile });
  const inside = setup({ restrictedReads: true, workspaceFolder: undefined, ...picked("/ws/docs/pic.png") });
  assert.equal((await inside.ask("previewPickImage")).ok, true);
  const outside = setup({ restrictedReads: true, workspaceFolder: undefined, ...picked("/elsewhere/pic.png") });
  const refusal = await outside.ask("previewPickImage");
  assert.equal(refusal.ok, false);
  assert.equal(refusal.reason, "The image must be inside the folder of the document.");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S4
test("the document picker refuses a file name no role can hold and says why a dialog failed", async () => {
  const refused = (path: string) => setup({ picked: { path, local: true } as PickedFile }).ask("previewPickDocument");
  for (const name of ["x`y", "a<b", "a>b", "a\nb"]) {
    const answer = await refused(`/ws/docs/${name}.md`);
    assert.deepEqual({ ok: answer.ok, reason: answer.reason }, { ok: false, reason: "That file name cannot be written in a {doc} link." }, name);
  }
  const drive = setup({ documentPath: "C:\\ws\\docs\\chapter.md", picked: { path: "D:\\other\\page.md", local: true } as PickedFile });
  assert.equal((await drive.ask("previewPickDocument")).reason, "That file name cannot be written in a {doc} link.");
  for (const [failure, reason] of [[new Error("dialog broke"), "dialog broke"], ["no display", "no display"]]) {
    const answer = await setup({ pickFailure: failure }).ask("previewPickDocument");
    assert.deepEqual({ ok: answer.ok, reason: answer.reason }, { ok: false, reason });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S4
test("the document picker does not open for a stale preview or a document that is not a file", async () => {
  const stale = setup({ stageRevision: 2 });
  assert.equal((await stale.ask("previewPickDocument")).reason, NOT_A_FILE);
  assert.equal(stale.dialogs, 0);
  const untitled = setup({ documentPath: undefined });
  assert.equal((await untitled.ask("previewPickDocument")).reason, NOT_A_FILE);
  assert.equal(untitled.dialogs, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
test("the image picker does not open for a stale preview or an unsaved document", async () => {
  const stale = setup({ stageRevision: 2 });
  const refusal = await stale.ask("previewPickImage");
  assert.equal(refusal.ok, false);
  assert.equal(refusal.reason, NOT_A_FILE);
  assert.equal(stale.dialogs, 0);
  const untitled = setup({ documentPath: undefined });
  assert.equal((await untitled.ask("previewPickImage")).reason, NOT_A_FILE);
  assert.equal(untitled.dialogs, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S4
// @tests_req SwRS-MDOKFSTUDIO-TRUST-013#S5
test("while the block editor is open, palette requests are answered after its autosave moved the document", async () => {
  // The editor opened on render 3 and saved: the document is at revision 4, the preview still shows render 3.
  const open = () => setup({ revision: 4, stageRevision: 3, editorOpenOn: 3, picked: { path: "/ws/docs/a.md", local: true } as PickedFile });
  assert.equal((await open().ask("previewListTargets")).ok, true);
  assert.equal((await open().ask("previewListCitations")).ok, true);
  assert.equal((await open().ask("previewPickDocument")).ok, true);
  const image = setup({ revision: 4, stageRevision: 3, editorOpenOn: 3, picked: { path: "/ws/docs/pic.png", local: true } as PickedFile });
  assert.equal((await image.ask("previewPickImage")).ok, true);
  assert.equal(image.dialogs, 1);
  // Without an open editor the same state is still refused.
  assert.equal((await setup({ revision: 4, stageRevision: 3 }).ask("previewListTargets")).reason, STALE);
  // An editor opened on another render does not unlock the request.
  assert.equal((await setup({ revision: 4, stageRevision: 3, editorOpenOn: 2 }).ask("previewListTargets")).reason, STALE);
});

const paste = { mime: "image/png", dataBase64: PNG.toString("base64") };

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S5
test("an image paste is refused for an unsaved document or one that is not the previewed document", async () => {
  const unsaved = setup({ documentPath: undefined });
  const answer = await unsaved.ask("previewPasteImage", paste);
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, "Save the document before pasting an image.");
  assert.equal(unsaved.writes, 0);
  const other = setup({ documentId: "file:///ws/docs/other.md" });
  assert.equal((await other.ask("previewPasteImage", paste)).reason, "Save the document before pasting an image.");
  assert.equal(other.writes, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S5
test("an image paste is refused for a folder outside the workspace, links resolved, and accepted inside it", async () => {
  const outside = setup({ workspaceFolder: "/elsewhere" });
  const answer = await outside.ask("previewPasteImage", paste);
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, "The image must be saved inside a workspace folder.");
  assert.equal(outside.writes, 0);
  // A link inside the workspace whose target is outside: the canonical paths are compared.
  const linked = setup({ canonical: (value) => (value === "/ws/docs" ? "/outside/docs" : value) });
  assert.equal((await linked.ask("previewPasteImage", paste)).reason, "The image must be saved inside a workspace folder.");
  assert.equal(linked.writes, 0);
  const inside = setup();
  assert.equal((await inside.ask("previewPasteImage", paste)).ok, true);
  assert.ok(inside.writes > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S5
// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
test("an image paste is saved next to a standalone file and in Restricted Mode", async () => {
  const standalone = setup({ restrictedReads: true, workspaceFolder: undefined });
  assert.equal((await standalone.ask("previewPasteImage", paste)).ok, true);
  assert.ok(standalone.writes > 0, "the image file is written in the folder of the document");
  const restricted = setup({ restrictedReads: true });
  assert.equal((await restricted.ask("previewPasteImage", paste)).ok, true);
  assert.ok(restricted.writes > 0);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S5
test("an image paste is refused for a saved file that is not a Markdown file and accepted for a .md file", async () => {
  const text = setup({ documentPath: "/ws/docs/notes.txt" });
  const answer = await text.ask("previewPasteImage", paste);
  assert.equal(answer.ok, false);
  assert.equal(answer.reason, "Pasting an image needs a Markdown file.");
  assert.equal(text.writes, 0);
  const markdown = setup();
  assert.equal((await markdown.ask("previewPasteImage", paste)).ok, true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S5
test("an image paste checks the type, the size and the first bytes, in that order, and writes nothing", async () => {
  const limit = 10 * 1024 * 1024;
  const sized = (length: number, head: Buffer = PNG) => {
    const bytes = Buffer.alloc(length);
    head.copy(bytes);
    return bytes.toString("base64");
  };
  const unsupported = "That clipboard image type is not supported.";
  const large = "The image is larger than 10 MB.";
  const mismatch = "The clipboard data is not a png, jpeg, gif or webp image.";
  const cases = [
    [{ mime: "image/svg+xml", dataBase64: sized(limit + 1) }, unsupported],
    [{ mime: "image/png", dataBase64: "not base64!" }, unsupported],
    [{ mime: "image/png", dataBase64: sized(limit + 1, Buffer.from("plain text")) }, large],
    [{ mime: "image/png", dataBase64: Buffer.from("plain text").toString("base64") }, mismatch],
    [{ mime: "image/jpeg", dataBase64: PNG.toString("base64") }, mismatch],
  ] as const;
  for (const [message, reason] of cases) {
    const preview = setup();
    const answer = await preview.ask("previewPasteImage", message);
    assert.deepEqual({ ok: answer.ok, reason: answer.reason }, { ok: false, reason });
    assert.equal(preview.writes, 0, reason);
  }
  assert.equal((await setup().ask("previewPasteImage", { mime: "image/png", dataBase64: sized(limit) })).ok, true, "10 MiB fits");
  // The document is checked before its folder, and its folder before the bytes.
  const bad = { mime: "text/html", dataBase64: "AA==" };
  const text = setup({ documentPath: "/ws/docs/notes.txt", workspaceFolder: "/elsewhere" });
  assert.equal((await text.ask("previewPasteImage", bad)).reason, "Pasting an image needs a Markdown file.");
  const outside = setup({ workspaceFolder: "/elsewhere" });
  assert.equal((await outside.ask("previewPasteImage", bad)).reason, "The image must be saved inside a workspace folder.");
  assert.equal((await setup({ documentPath: "/ws/docs/NOTES.MD" }).ask("previewPasteImage", paste)).ok, true, "any case");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-109#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-109#S2
test("the image dialog opens in the folder of the document and answers the path, or that it was cancelled", async () => {
  const preview = setup({ picked: { path: "/ws/docs/my pics/a (1).png", local: true } as PickedFile });
  const answer = await preview.ask("previewPickImage");
  assert.deepEqual({ ok: answer.ok, path: answer.path }, { ok: true, path: "my pics/a (1).png" });
  assert.deepEqual(preview.dialog,
    { defaultDirectory: "/ws/docs", filters: { Images: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }, openLabel: "Insert image" });
  assert.deepEqual([preview.writes, preview.scans], [0, []], "nothing is read or written");
  assert.deepEqual(await setup().ask("previewPickImage"), {
    type: "previewPickImageResult", documentId: "file:///ws/docs/chapter.md", revision: 3, requestId: 1, editId: "req-1",
    ok: true, cancelled: true,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-109#S3
test("a picked file that cannot be referenced, a stale document and a failed dialog are refused with their reason", async () => {
  const refused = async (options: SetupOptions) => {
    const preview = setup(options);
    const answer = await preview.ask("previewPickImage");
    assert.equal(answer.ok, false, JSON.stringify(answer));
    return [answer.reason, preview.dialogs];
  };
  const pick = (path: string, local = true) => ({ picked: { path, local } as PickedFile });
  assert.deepEqual(await refused({ ...pick("/elsewhere/p.png"), inWorkspace: (value) => value.startsWith("/ws/") }),
    ["The image must be inside a workspace folder.", 1]);
  const notAnImage = ["Pick a png, jpeg, gif, webp or svg image.", 1];
  assert.deepEqual(await refused(pick("/ws/docs/notes.txt")), notAnImage);
  assert.deepEqual(await refused(pick("/ws/docs/p.png", false)), notAnImage);
  const unusable = ["That image cannot be referenced from this document (another drive, or an unusual name).", 1];
  for (const path of ["/ws/docs/a<b.png", "/ws/docs/a>b.png", "/ws/docs/a\nb.png", "/ws/docs/a\rb.png"]) {
    assert.deepEqual(await refused(pick(path)), unusable, JSON.stringify(path));
  }
  assert.deepEqual(await refused({ documentPath: "C:\\ws\\chapter.md", ...pick("D:\\p.png") }), unusable);
  assert.deepEqual(await refused({ stageRevision: 2 }), [NOT_A_FILE, 0]);
  assert.deepEqual(await refused({ documentPath: undefined }), [NOT_A_FILE, 0]);
  assert.deepEqual(await refused({ pickFailure: new Error("dialog broke") }), ["dialog broke", 1]);
  assert.deepEqual(await refused({ pickFailure: "no window" }), ["no window", 1]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S2
test("rich text is converted in any preview, without reading or writing a file, and a failed conversion says why", async () => {
  for (const options of [{ restrictedReads: true }, {}]) {
    const preview = setup(options);
    const answer = await preview.ask("previewPasteHtml", { html: "<h2>Pasted title</h2>" });
    assert.deepEqual({ ok: answer.ok, markdown: answer.markdown }, { ok: true, markdown: "## Pasted title" });
    assert.deepEqual([preview.writes, preview.scans, preview.dialogs], [0, [], 0]);
  }
  for (const [failure, reason] of [[new Error("cannot convert"), "cannot convert"], ["no parser", "no parser"]]) {
    const broken = { toString: () => { throw failure; } };
    const answer = await setup().ask("previewPasteHtml", { html: broken });
    assert.deepEqual({ ok: answer.ok, reason: answer.reason }, { ok: false, reason });
  }
});
