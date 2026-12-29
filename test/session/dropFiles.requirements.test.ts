/**
 * Host side of the files dropped from the Explorer (CR 146): the real `PreviewManager` over an
 * in-memory document store, a scripted file system and workspace; every message goes through
 * `handlePageMessage`, like a page message.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { TextEdit } from "../../src/core/edits/textEdit";
import type { HostServices } from "../../src/host-api/index";
import type { PanelGroups } from "../../src/host-api/previewPanel";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { PreviewManager } from "../../src/session/previewManager";
import { PreviewSession } from "../../src/session/previewSession";

const MARKDOWN = "# Title\n\nFirst paragraph.\n\nSecond paragraph.\n";
const FILES: Record<string, string> = {
  "/w/notes/The Guide.md": "---\ntitle: x\n---\n\n```\n# not this\n```\n\n## Getting *started*\n",
  "/w/notes/plain.md": "No heading.\n",
  "/w/img/logo.png": "png",
  "/outside/other.md": "# Other\n",
  "/w/notes/deep.md": " ".repeat(65_536) + "\n# Too deep\n",
  "/w/notes/guide.markdown": "# Markdown ext\n",
  "/w/notes/page.mdx": "# Mdx ext\n",
};

async function settle(): Promise<void> {
  for (let index = 0; index < 20; index += 1) await new Promise<void>((resolve) => setImmediate(resolve));
}

/** `links` maps a path to the real path it leads to; `folders` are the workspace folders. */
function fixture(options: {
  restrictedReads?: boolean;
  reject?: boolean;
  readOnly?: boolean;
  standalone?: boolean;
  untitled?: boolean;
  text?: string;
  links?: Record<string, string>;
  folders?: string[];
} = {}) {
  const store = createMemoryDocumentStore();
  const lookups: string[] = [];
  const documentFile = options.standalone ? "/lone/doc/a.md" : "/w/doc/a.md";
  const document = options.untitled
    ? store.add("untitled:Untitled-1", options.text ?? MARKDOWN)
    : store.add(`file://${documentFile}`, options.text ?? MARKDOWN, documentFile);
  const applyCalls: Array<readonly TextEdit[]> = [];
  const reads: string[] = [];
  const documents = Object.assign(Object.create(store) as object, {
    applyEdits: (target: typeof document, edits: readonly TextEdit[], applyOptions?: never) => {
      applyCalls.push(edits);
      // A read-only file: VS Code accepts the edit and changes nothing.
      if (options.readOnly) return Promise.resolve(true);
      return Promise.resolve(store.applyEdits(target, edits, applyOptions));
    },
  });
  const host = {
    files: {
      readFile: (file: string) => (reads.push(file), file) && file in FILES
        ? Promise.resolve(new TextEncoder().encode(FILES[file]))
        : Promise.reject(new Error("missing")),
    },
    documents,
    paths: { canonicalPath: (file: string) => (lookups.push(file), options.links?.[file] ?? file) },
    workspace: {
      folderOf: (file: string) => (file.startsWith("/w/") ? { path: "/w" } : undefined),
      folders: () => (options.folders ?? ["/w"]).map((folder) => ({ path: folder })),
    },
    ui: { showWarning: () => Promise.resolve(undefined) },
  } as unknown as HostServices;
  const groups: PanelGroups = { lockNewPanelGroup: () => Promise.resolve(false), release: () => undefined };
  const manager = new PreviewManager(host, groups);
  const posted: Array<Record<string, unknown>> = [];
  const preview = new PreviewSession({
    panel: { postMessage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); } },
    followsActiveEditor: false,
    document,
    documentUri: document.id,
    workspaceRoot: "/w",
    sessionRoots: [],
    navigationRoots: [],
    workspaceFolder: undefined,
    restrictedReads: options.restrictedReads === true,
    webview: {},
    states: {},
    state: undefined,
    status: "success",
    configuration: {},
    plantUmlConfiguration: {},
    plantUmlEngineSettings: {},
    frontmatterConfiguration: {},
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
  } as never);
  const revision = document.revision;
  preview.stage = { activeDocumentIdentity: document.id, activeDocumentRevision: revision, requestId: 1 } as never;
  preview.page.readyRequestId = 1;
  (manager as unknown as { live: Set<PreviewSession> }).live.add(preview);
  manager.rendering.refreshPreviewDocument = () => Promise.resolve() as never;
  const send = async (uris: string[], insertAfterLine = 3, at = revision): Promise<void> => {
    await manager.handlePageMessage(preview, {
      type: "previewDropFiles", documentId: document.id, revision: at, requestId: 1, insertAfterLine, uris, dropId: 4,
    });
    await settle();
  };
  const results = (): Array<Record<string, unknown>> => posted.filter((entry) => entry.type === "previewBlocksResult");
  return { document, applyCalls, reads, lookups, send, results };
}

const REFUSED = [{ ok: false, reason: "Only files inside a workspace folder can be dropped." }];

/** The drop was answered with the notice of a refusal: no file read, the source unchanged. */
function assertRefused(drop: ReturnType<typeof fixture>): void {
  assert.deepEqual(drop.results().map(({ ok, reason }) => ({ ok, reason })), REFUSED);
  assert.deepEqual(drop.reads, [], "no file is read");
  assert.equal(drop.document.getText(), MARKDOWN);
  assert.equal(drop.applyCalls.length, 0);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a path that leaves the workspace by an encoded .. is refused without a disk access", async () => {
  const drop = fixture();
  await drop.send(["file:///w/..%2Foutside/other.md"]);
  assertRefused(drop);
  assert.deepEqual(drop.lookups, [], "the path is not looked up");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a path inside the workspace whose real path is outside is refused", async () => {
  for (const [dropped, real] of [["/w/notes/out.md", "/outside/other.md"], ["/w/img/out.png", "/outside/logo.png"]]) {
    const drop = fixture({ links: { [dropped]: real } });
    await drop.send([`file://${dropped}`]);
    assertRefused(drop);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a link to another workspace folder and a workspace folder that is a link are accepted, titled from the real path", async () => {
  const cases: Array<{ options: Parameters<typeof fixture>[0]; uri: string; real: string; link: string }> = [
    {
      options: { folders: ["/w", "/w2"], links: { "/w/notes/linked.md": "/w2/target.md" } },
      uri: "file:///w/notes/linked.md",
      real: "/w2/target.md",
      link: "[Target](../notes/linked.md)",
    },
    {
      options: { links: { "/w": "/real/w", "/w/notes/linked.md": "/real/w/notes/linked.md" } },
      uri: "file:///w/notes/linked.md",
      real: "/real/w/notes/linked.md",
      link: "[Target](../notes/linked.md)",
    },
  ];
  for (const { options, uri, real, link } of cases) {
    FILES[real] = "# Target\n";
    try {
      const drop = fixture(options);
      await drop.send([uri]);
      assert.deepEqual(drop.reads, [real]);
      assert.equal(drop.document.getText().includes(link), true, drop.document.getText());
    } finally {
      delete FILES[real];
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a name that starts with .. is inside the workspace, a .. segment is not", async () => {
  FILES["/w/..drafts/note.md"] = "# Draft\n";
  try {
    const drop = fixture();
    await drop.send(["file:///w/..drafts/note.md"]);
    assert.equal(drop.results()[0]!.ok, true, String(drop.results()[0]!.reason));
    assert.equal(drop.document.getText().includes("[Draft](../..drafts/note.md)"), true, drop.document.getText());
  } finally {
    delete FILES["/w/..drafts/note.md"];
  }
  // The real path of a link: beside the root (also under such a name), or the folder above it.
  for (const real of ["/outside.md", "/..drafts/note.md", "/"]) {
    const drop = fixture({ links: { "/w/out.md": real } });
    await drop.send(["file:///w/out.md"]);
    assertRefused(drop);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a drop of a good file and a refused one writes only the good one", async () => {
  const drop = fixture({ links: { "/w/notes/out.md": "/outside/other.md" } });
  await drop.send(["file:///w/notes/out.md", "file:///w/notes/plain.md", "file:////server/share/a.md"]);
  assert.equal(drop.results()[0]!.ok, true);
  assert.deepEqual(drop.reads, ["/w/notes/plain.md"]);
  assert.equal(
    drop.document.getText(),
    "# Title\n\nFirst paragraph.\n\n[plain](../notes/plain.md)\n\nSecond paragraph.\n",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S2
test("dropped files are written as relative links and images after the line, titled by the first heading", async () => {
  const drop = fixture();
  await drop.send(["file:///w/notes/The%20Guide.md", "file:///w/img/logo.png", "file:///w/notes/plain.md"]);
  assert.deepEqual(drop.results().map(({ ok, op, dropId }) => ({ ok, op, dropId })), [{ ok: true, op: "drop", dropId: 4 }]);
  assert.equal(
    drop.document.getText(),
    "# Title\n\nFirst paragraph.\n\n[Getting started](../notes/The%20Guide.md) ![logo](../img/logo.png) [plain](../notes/plain.md)\n\nSecond paragraph.\n",
  );
  assert.equal(drop.applyCalls.length, 1, "one undo step");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("files outside the workspace, other addresses and unreadable files are handled without touching the source", async () => {
  const outside = fixture();
  await outside.send(["file:///outside/other.md", "https://example.com/a.md"]);
  assert.deepEqual(outside.results().map(({ ok, reason }) => ({ ok, reason })), [
    { ok: false, reason: "Only files inside a workspace folder can be dropped." },
  ]);
  assert.equal(outside.document.getText(), MARKDOWN);
  assert.equal(outside.applyCalls.length, 0);

  const mixed = fixture();
  await mixed.send(["file:///outside/other.md", "file:///w/notes/missing.md"]);
  assert.equal(mixed.document.getText().includes("[missing](../notes/missing.md)"), true, "an unreadable file takes its name");
  assert.equal(mixed.document.getText().includes("other"), false, "the outside file is skipped");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a restricted-reads preview takes a drop, and a line past the end of the document refuses it", async () => {
  const restricted = fixture({ restrictedReads: true });
  await restricted.send(["file:///w/img/logo.png"]);
  assert.equal(restricted.results()[0]!.ok, true);
  assert.notEqual(restricted.document.getText(), MARKDOWN);
  const stale = fixture();
  await stale.send(["file:///w/img/logo.png"], 99);
  assert.equal(stale.results()[0]!.ok, false);
  assert.equal(stale.document.getText(), MARKDOWN);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
test("a dropped Markdown file is not read under restricted reads: its link has no title", async () => {
  const restricted = fixture({ restrictedReads: true });
  await restricted.send(["file:///w/notes/The%20Guide.md"]);
  assert.deepEqual(restricted.reads, [], "no file is read");
  assert.equal(restricted.results()[0]!.ok, true);
  assert.equal(restricted.document.getText().includes("[The Guide](../notes/The%20Guide.md)"), true);
  assert.equal(restricted.document.getText().includes("Getting"), false, "the heading is not read");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-001#S1
test("a drop on a file VS Code holds read-only answers the read-only reason", async () => {
  for (const restrictedReads of [false, true]) {
    const drop = fixture({ readOnly: true, restrictedReads });
    await drop.send(["file:///w/img/logo.png"]);
    assert.deepEqual(drop.results().map(({ ok, reason }) => ({ ok, reason })), [
      { ok: false, reason: "This file is read-only in VS Code." },
    ]);
    assert.equal(drop.document.getText(), MARKDOWN);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S4
// @tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1
test("a drop on a standalone file links any file relative to the document, reading none", async () => {
  const drop = fixture({ standalone: true, restrictedReads: true });
  await drop.send(["file:///lone/img/logo.png", "file:///w/notes/The%20Guide.md"]);
  assert.equal(drop.results()[0]!.ok, true);
  assert.deepEqual(drop.reads, [], "no file is read");
  assert.equal(
    drop.document.getText().includes("![logo](../img/logo.png) [The Guide](../../w/notes/The%20Guide.md)"),
    true,
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S3
test("a drop on an unsaved document, from a stale page or next to an included block is refused with a notice", async () => {
  const untitled = fixture({ untitled: true });
  await untitled.send(["file:///w/img/logo.png"]);
  assert.equal(untitled.results()[0]!.ok, false);
  assert.equal(typeof untitled.results()[0]!.reason, "string");
  assert.equal(untitled.document.getText(), MARKDOWN);

  const stale = fixture();
  await stale.send(["file:///w/img/logo.png"], 3, stale.document.revision - 1);
  assert.equal(stale.results()[0]!.ok, false);
  assert.equal(typeof stale.results()[0]!.reason, "string");
  assert.equal(stale.document.getText(), MARKDOWN);

  const text = "# Title\n\n```{include} other.md\n```\n\nAfter.\n";
  const included = fixture({ text });
  await included.send(["file:///w/img/logo.png"], 3);
  assert.equal(included.results()[0]!.ok, false);
  assert.match(String(included.results()[0]!.reason), /included/u);
  assert.equal(included.document.getText(), text);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S4
test("the title is read from md, markdown and mdx files within their first 64 KiB", async () => {
  const drop = fixture();
  await drop.send(["file:///w/notes/guide.markdown", "file:///w/notes/page.mdx", "file:///w/notes/deep.md"]);
  assert.equal(
    drop.document.getText().includes("[Markdown ext](../notes/guide.markdown) [Mdx ext](../notes/page.mdx) [deep](../notes/deep.md)"),
    true,
  );
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-075#S5
test("a refused drop is answered as a drop, with its reason, also when the message never reaches the handler", async () => {
  const picture = "file:///w/img/logo.png";
  const cases: Array<{ options: Parameters<typeof fixture>[0]; uri?: string; line?: number; pageRevision?: number; reason: RegExp }> = [
    { options: {}, uri: "file:///outside/other.md", reason: /^Only files inside a workspace folder can be dropped\.$/u },
    { options: { readOnly: true }, reason: /^This file is read-only in VS Code\.$/u },
    { options: {}, line: 99, reason: /./u },
    // A request from an older render: src/session/pageMessages.ts answers it, not the drop handler.
    { options: {}, pageRevision: -1, reason: /./u },
  ];
  for (const { options, uri, line, pageRevision, reason } of cases) {
    const drop = fixture(options);
    await drop.send([uri ?? picture], line, pageRevision);
    assert.deepEqual(drop.results().map(({ ok, op, dropId }) => ({ ok, op, dropId })), [{ ok: false, op: "drop", dropId: 4 }], String(reason));
    assert.match(String(drop.results()[0]!.reason), reason);
    assert.equal(drop.document.getText(), MARKDOWN);
  }
});
