/**
 * The host side of the edit of a text of a diagram kept in a `.mmd` file, from the preview
 * (`session/features/diagramTextEdits.ts`): what is written in the file, byte for byte, every refusal
 * with both files left as they were, and the threads of the document that follow. The controller runs
 * on the real router with the in-memory file system and document store and a stub preview.
 */

import * as assert from "node:assert/strict";
import * as nodePath from "node:path";
import { test } from "node:test";

import type { DiagramElement } from "../../src/core/comments/diagramSource";
import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readDiagram } from "../../src/core/comments/readDiagram";
import { READ_ONLY_FILE } from "../../src/core/edits/readOnlyReasons";
import type { PageToHostMessage } from "../../src/core/protocol/pageToHost";
import { createMessageRouter } from "../../src/core/protocol/router";
import { STALE_REQUEST } from "../../src/core/protocol/staleRequest";
import { MAX_INCLUDED_FILE_BYTES } from "../../src/core/security/resource-policy";
import type { HostDocument } from "../../src/host-api/documentStore";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { createMemoryFileSystem, type MemoryFileSystem } from "../../src/host-memory/memoryFileSystem";
import { DiagramTextEditController } from "../../src/session/features/diagramTextEdits";
import type { PageMessageRouter } from "../../src/session/pageMessages";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";

/** A path of the test as this platform writes it, which is how the controller writes paths. */
const native = (posix: string): string => nodePath.resolve(posix);

const BOM = "\uFEFF";
const DOC = native("/ws/docs/doc.md");
const FILE = native("/ws/docs/flow.mmd");
const CHART = "flowchart LR\n  A[Stored] -->|sends| B\n  B --> C\n";
const DIRECTIVE = "# T\n\n```{mermaid} flow.mmd\n```\n";

const UNWRITABLE = "This text cannot be written without changing the diagram. Nothing was changed.";
const NOT_APPLIED = "VS Code could not apply the diagram edit.";
const UNSAVED = "Save or revert the changes of flow.mmd before editing its text here.";

/** The element `wanted` of `chart`: a box by its id, or the `rank`th arrow. */
function element(chart: string, wanted: string, rank = 1): DiagramElement {
  const found = readDiagram(chart.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n"))!.elements.filter((one) =>
    wanted === "arrow" ? one.element === "arrow" : one.id === wanted)[rank - 1];
  assert.ok(found, wanted);
  return found;
}

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

interface Options {
  /** The document the preview shows. */
  source?: string;
  /** The path of the diagram file as the document writes it, and where the file is. */
  written?: string;
  path?: string;
  chart?: string;
  restrictedReads?: boolean;
  /** A host that saves no file. */
  noSave?: boolean;
  /** The store refuses every edit, or the edits of the document named. */
  refuses?: string;
  /** The store accepts an edit of the file named and changes nothing, as VS Code does with a read-only file. */
  readOnly?: string;
  /** The save of the file fails. */
  saveFails?: boolean;
  /** Other paths of the document the page drew a file for, each with the chart. */
  alsoWritten?: string[];
  /** What happens while the file is saved. */
  duringSave?: (preview: { edits: { active: unknown } }, document: HostDocument) => unknown;
}

/** The in-memory file system, which holds POSIX paths, asked with the paths of this platform. */
function nativeFileSystem(): MemoryFileSystem {
  const memory = createMemoryFileSystem();
  const posix = (path: string): string => path.replace(/^[A-Za-z]:/u, "").replaceAll("\\", "/");
  return {
    ...memory,
    addFile: (path, text) => memory.addFile(posix(path), text),
    readFile: (path) => memory.readFile(posix(path)),
    stat: (path) => memory.stat(posix(path)),
    fileExists: (path) => memory.fileExists(posix(path)),
    realpath: async (path) => native(await memory.realpath(posix(path))),
  };
}

function setup(options: Options = {}) {
  const { source = DIRECTIVE, written = "flow.mmd", path = FILE, chart = CHART } = options;
  const files = nativeFileSystem();
  files.addFile(DOC, source);
  files.addFile(path, chart);
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  const marked = new Set<string>();
  // As VS Code: a document holds no byte order mark, and its save writes back the one the file had.
  const store = createMemoryDocumentStore({
    load: async (id) => {
      const at = store.pathOf(id);
      const text = decoder.decode(await files.readFile(at));
      if (text.startsWith(BOM)) marked.add(at);
      return text.replace(/^\uFEFF/u, "");
    },
    write: (document) => {
      files.addFile(document.path!, (marked.has(document.path!) ? BOM : "") + document.getText());
      return Promise.resolve();
    },
  });
  const document = store.add(store.idOf(DOC), source, DOC);
  const revision = document.revision;
  const posted: Array<Record<string, unknown>> = [];
  const pending: unknown[] = [];
  const warnings: string[] = [];
  const diagramFiles = Object.fromEntries([written, ...options.alsoWritten ?? []].map((one) => [one, chart]));
  const stage = { activeDocumentRevision: revision, activeDocumentPath: DOC, diagramFiles };
  const preview = {
    document,
    documentUri: document.id,
    workspaceRoot: native("/ws"),
    restrictedReads: options.restrictedReads === true,
    stage,
    edits: { active: undefined as unknown },
  };
  const named = (one: HostDocument): string => nodePath.basename(one.path!);
  const documents = {
    ...store,
    applyEdits: (...args: Parameters<typeof store.applyEdits>) => {
      if (options.refuses === named(args[0])) return Promise.resolve(false);
      if (options.readOnly === named(args[0])) return Promise.resolve(true);
      return store.applyEdits(...args);
    },
    save: async (one: HostDocument) => {
      await options.duringSave?.(preview, document);
      return options.saveFails ? false : store.save(one);
    },
  };
  const manager = {
    host: {
      capabilities: { save: options.noSave !== true },
      documents,
      files,
      paths: { canonicalPath: (one: string) => one },
      ui: { showWarning: (message: string) => { warnings.push(message); return Promise.resolve(); } },
      logger: { error: () => undefined },
    },
    edits: { trackPendingSave: (_preview: unknown, work: unknown) => { pending.push(work); return work; } },
    requests: {
      postHostResult: (_preview: unknown, _message: unknown, result: Record<string, unknown>) => { posted.push(result); },
    },
  } as unknown as PreviewManager;
  const router: PageMessageRouter = createMessageRouter();
  new DiagramTextEditController(manager).register(router);
  /** Asks for `text` on `wanted`, of the diagram in the block of the lines `line` to `endLine`. */
  const ask = async (wanted: DiagramElement, text: string, line = 3, endLine = 4): Promise<void> => {
    router.dispatch({
      type: "previewDiagramTextEdit", documentId: document.id, revision, requestId: 9, editId: "diagram-1",
      line, endLine, target: diagramTargetOf(wanted, 1), text,
    } as unknown as PageToHostMessage, preview as unknown as PreviewSession);
    await Promise.all(pending);
  };
  const onDisk = (at = path): Promise<Uint8Array> => Promise.resolve(files.readFile(at));
  return { files, store, document, preview, posted, warnings, ask, onDisk };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S2
test("CR 765 C2: the file changes by the label alone and is saved at once, in each form a document names it in", async () => {
  const forms: Array<[source: string, endLine: number]> = [
    [DIRECTIVE, 4],
    ["# T\n\n![Flow](flow.mmd)\n", 3],
    ["# T\n\n```{figure} flow.mmd\nThe flow.\n```\n", 5],
    ["# T\n\n:::{image} flow.mmd\n:::\n", 4],
  ];
  const charts = [
    CHART,
    CHART.replace(/\n/gu, "\r\n"),
    `${BOM}${CHART}`,
    `---\r\ntitle: Flow\r\n---\r\n%%{init: {'theme':'neutral'}}%%\r\n%% kept [Stored]\r\nflowchart LR\r\n  A[Stored] --> B\r\n%% Stored\r\n`,
    `${BOM}---\r\ntitle: Flow\r\n---\r\nflowchart LR\r\n  A[Stored] --> B\r\n`,
  ];
  for (const [source, endLine] of forms) {
    for (const chart of charts) {
      const t = setup({ source, chart });
      const drawn = chart.replace(/\r\n/gu, "\n");
      await t.ask(element(drawn, "A"), "New text", 3, endLine);
      const why = `${JSON.stringify(source)} ${JSON.stringify(chart)}`;
      assert.deepEqual(t.posted, [{ ok: true }], why);
      assert.deepEqual(await t.onDisk(), bytes(chart.replace("A[Stored]", "A[New text]")), why);
      assert.equal(t.document.getText(), source, why);
      assert.deepEqual(t.store.applied.map(({ id, options }) => [t.store.pathOf(id), options]),
        [[FILE, { ownUndoStep: true }]], why);
      assert.equal(t.store.get(t.store.idOf(FILE))!.isDirty, false, "saved");
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S2
test("CR 765 C2: an arrow label of a file with a byte order mark, and a box on its first line", async () => {
  const chart = `${BOM}${CHART}`;
  const t = setup({ chart });
  await t.ask(element(chart, "arrow"), "gives");
  assert.deepEqual(t.posted, [{ ok: true }]);
  assert.deepEqual(await t.onDisk(), bytes(chart.replace("|sends|", "|gives|")));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S2
test("CR 765 C2: an unchanged text writes nothing", async () => {
  const t = setup();
  await t.ask(element(CHART, "A"), "Stored");
  assert.deepEqual(t.posted, [{ ok: true, unchanged: true }]);
  assert.deepEqual(t.store.applied, []);
});

/** A document with a thread on the box `A` of the diagram of the file, named as `written`. */
function commented(written = "./flow.mmd"): string {
  const id = "t_9c8d7e60";
  const comment = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-30T10:00:00.000Z", body: "Why?" };
  return [
    "# T", "", markerText(id, "start"), "", `\`\`\`{mermaid} ${written}`, "```", "", markerText(id, "end"), "",
    serializeThreadBlock(id, false, [comment], "\n", diagramTargetOf(element(CHART, "A"), 1)), "",
  ].join("\n");
}

const askCommented = async (t: ReturnType<typeof setup>): Promise<void> => {
  const line = t.document.getText().split("\n").indexOf("```{mermaid} ./flow.mmd") + 1;
  await t.ask(element(CHART, "A"), "New text", line, line + 1);
};

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S3
test("CR 765: the threads on the element follow in the document, as an undo step of their own", async () => {
  const t = setup({ source: commented(), written: "./flow.mmd" });
  await askCommented(t);
  assert.deepEqual(t.posted, [{ ok: true }]);
  assert.deepEqual(t.store.applied.map(({ id, options }) => [t.store.pathOf(id), options]),
    [[FILE, { ownUndoStep: true }], [DOC, { ownUndoStep: true }]]);
  const threads = (await readThreadSource(t.document.getText())).threads;
  assert.deepEqual(threads.map((thread) => [thread.reason, thread.target?.kind === "diagram" && thread.target.text]),
    [[undefined, "[New text]"]]);
  assert.equal(t.document.isDirty, true, "the document is not saved");
  assert.deepEqual(t.warnings, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S3
test("CR 765: threads that cannot be updated leave the new text in the file, and a message says so", async () => {
  const cases: Array<[Options, string]> = [
    [{ refuses: "doc.md" }, NOT_APPLIED],
    [{ readOnly: "doc.md" }, READ_ONLY_FILE],
  ];
  for (const [options, reason] of cases) {
    const source = commented();
    const t = setup({ ...options, source, written: "./flow.mmd" });
    await askCommented(t);
    assert.deepEqual(t.posted, [{ ok: true }], reason);
    assert.deepEqual(await t.onDisk(), bytes(CHART.replace("A[Stored]", "A[New text]")), reason);
    assert.equal(t.document.getText(), source, reason);
    assert.deepEqual(t.warnings,
      [`The text of flow.mmd was changed, but the comments of doc.md could not be updated: ${reason}`]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S3
test("CR 765: a thread on the file under another path of the document follows, one on another file does not", async () => {
  for (const [spelling, follows] of [["../docs/flow.mmd", true], ["./../docs/./flow.mmd", true], ["../other/flow.mmd", false]] as const) {
    const source = `${commented(spelling)}\n\`\`\`{mermaid} flow.mmd\n\`\`\`\n`;
    const t = setup({ source, alsoWritten: [spelling] });
    t.files.addFile(native("/ws/other/flow.mmd"), CHART);
    const line = source.split("\n").indexOf("```{mermaid} flow.mmd") + 1;
    await t.ask(element(CHART, "A"), "New text", line, line + 1);
    assert.deepEqual(t.posted, [{ ok: true }], spelling);
    const threads = (await readThreadSource(t.document.getText())).threads;
    assert.deepEqual(threads.map((thread) => thread.target?.kind === "diagram" && thread.target.text),
      [follows ? "[New text]" : "[Stored]"], spelling);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S3
test("CR 765: a block editor opened or a document changed while the file is saved leaves the threads, and a message says so",
  async () => {
    const cases: Array<[Options["duringSave"], reason: string, added: string]> = [
      [(preview) => { preview.edits.active = { editId: "e1" }; }, "a Markdown edit of a block is open.", ""],
      [(_preview, document) => changing(document), "the document changed meanwhile.", "\n"],
    ];
    let changing: (document: HostDocument) => unknown = () => undefined;
    for (const [duringSave, reason, added] of cases) {
      const source = commented();
      const t = setup({ source, written: "./flow.mmd", duringSave });
      changing = (document) => t.store.applyEdits(document, [{ start: 0, end: 0, text: "\n" }]);
      await askCommented(t);
      assert.deepEqual(t.posted, [{ ok: true }], reason);
      assert.deepEqual(await t.onDisk(), bytes(CHART.replace("A[Stored]", "A[New text]")), reason);
      assert.equal(t.document.getText(), added + source, reason);
      assert.deepEqual(t.warnings,
        [`The text of flow.mmd was changed, but the comments of doc.md could not be updated: ${reason}`]);
    }
  });

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S4
test("CR 765 C3: each refusal answers its reason and leaves both files byte for byte", async () => {
  type Change = (t: ReturnType<typeof setup>) => unknown;
  const TWO_ARROWS = "flowchart TD\n  a & b -->|x| c\n";
  const box = element(CHART, "A");
  const unlabelled = element(CHART, "arrow", 2);
  const elsewhere = element("flowchart LR\n  C --> A[Stored]\n", "A");
  const outside: Change = (t) => t.files.addFile(FILE, `${CHART}%% more\n`);
  const edit: Change = async (t) => {
    const file = await t.store.open(t.store.idOf(FILE));
    await t.store.applyEdits(file, [{ start: 0, end: 0, text: "%% unsaved\n" }]);
  };
  const cases: Array<[what: string, options: Options, wanted: DiagramElement, text: string, reason: string, before?: Change]> = [
    ["an empty text", {}, box, "  ", "The text cannot be empty."],
    ["two lines", {}, box, "two\nlines", UNWRITABLE],
    ["an arrow without a label", {}, unlabelled, "New", UNWRITABLE],
    ["one label of two arrows", { chart: TWO_ARROWS }, element(TWO_ARROWS, "arrow"), "New", UNWRITABLE],
    ["an element that is not at those positions", {}, elsewhere, "New", STALE_REQUEST],
    ["a file changed on disk since the drawing", {}, box, "New", STALE_REQUEST, outside],
    ["a file with unsaved changes", {}, box, "New", UNSAVED, edit],
    ["an open Markdown edit", {}, box, "New", "Save or cancel the open Markdown edit before editing a diagram text.",
      (t) => { t.preview.edits.active = { editId: "e1" }; }],
    ["a document changed since the drawing", {}, box, "New", STALE_REQUEST,
      (t) => t.store.applyEdits(t.document, [{ start: 0, end: 0, text: "\n" }])],
    ["a refused write", { refuses: "flow.mmd" }, box, "New", NOT_APPLIED],
    ["a read-only file", { readOnly: "flow.mmd" }, box, "New", READ_ONLY_FILE],
    ["a file the page drew nothing of", { written: "other.mmd" }, box, "New", STALE_REQUEST],
    ["a file that is gone", { source: "# T\n\n```{mermaid} missing.mmd\n```\n", written: "missing.mmd" }, box, "New", STALE_REQUEST],
    ["a host that saves no file", { noSave: true }, box, "New", STALE_REQUEST],
    ["a byte that is not UTF-8", { chart: `${CHART}%% \uFFFD\n` }, box, "New", STALE_REQUEST],
    ["a file that is no .mmd file", { source: "# T\n\n```{mermaid} flow.txt\n```\n", written: "flow.txt", path: "/ws/docs/flow.txt" },
      box, "New", STALE_REQUEST],
  ];
  for (const [what, options, wanted, text, reason, before] of cases) {
    const t = setup(options);
    await before?.(t);
    const document = t.document.getText();
    const file = await t.onDisk();
    const applied = t.store.applied.length;
    await t.ask(wanted, text);
    assert.deepEqual(t.posted, [{ ok: false, reason }], what);
    assert.equal(t.document.getText(), document, what);
    assert.deepEqual(await t.onDisk(), file, what);
    assert.equal(t.store.applied.length, applied, what);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S4
test("CR 765 C3: a file changed while the edit was planned is refused", async () => {
  const t = setup();
  const file = await t.store.open(t.store.idOf(FILE));
  const asked = t.ask(element(CHART, "A"), "New");
  // The file changes while the edit is planned: its open document holds another text by then.
  await t.store.applyEdits(file, [{ start: 0, end: 0, text: "%% typed\n" }]);
  await asked;
  assert.equal(t.posted[0]!.ok, false);
  assert.ok([STALE_REQUEST, UNSAVED].includes(t.posted[0]!.reason as string));
  assert.deepEqual(await t.onDisk(), bytes(CHART));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S4
test("CR 765 C3: a save that fails says where the new text is", async () => {
  const t = setup({ saveFails: true });
  await t.ask(element(CHART, "A"), "New");
  assert.deepEqual(t.posted,
    [{ ok: false, reason: "VS Code could not save flow.mmd: the new text is in its unsaved changes." }]);
  assert.deepEqual(await t.onDisk(), bytes(CHART));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S5
test("CR 765 C4: a file outside the include rules is never written, with restricted reads on and off", async () => {
  const big = `${CHART}%% ${"x".repeat(MAX_INCLUDED_FILE_BYTES)}\n`;
  const cases: Array<[what: string, written: string, path: string, restricted: boolean, chart?: string]> = [
    ["outside the workspace", "../../other/flow.mmd", "/other/flow.mmd", false],
    ["outside the workspace, restricted", "../../other/flow.mmd", "/other/flow.mmd", true],
    ["a hidden folder, restricted", ".kept/flow.mmd", "/ws/docs/.kept/flow.mmd", true],
    ["past the size limit", "flow.mmd", FILE, false, big],
    ["past the size limit, restricted", "flow.mmd", FILE, true, big],
  ];
  for (const [what, written, path, restrictedReads, chart = CHART] of cases) {
    const t = setup({ source: `# T\n\n\`\`\`{mermaid} ${written}\n\`\`\`\n`, written, path, restrictedReads, chart });
    await t.ask(element(CHART, "A"), "New");
    assert.deepEqual(t.posted, [{ ok: false, reason: STALE_REQUEST }], what);
    assert.deepEqual(t.store.applied, [], what);
    assert.deepEqual(await t.onDisk(), bytes(chart), what);
  }
  // The same rules let a file of the document folder through.
  for (const restrictedReads of [false, true]) {
    const t = setup({ restrictedReads });
    await t.ask(element(CHART, "A"), "New");
    assert.deepEqual(t.posted, [{ ok: true }], String(restrictedReads));
  }
});
