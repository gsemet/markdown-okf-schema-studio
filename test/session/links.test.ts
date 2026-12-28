/**
 * The links controller (`src/session/features/links.ts`): a frontmatter link reads the marker
 * identity from the same text snapshot as the link analysis, even when the document changes while
 * the target is validated.
 */

import * as assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { LinkController } from "../../src/session/features/links";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S1
// @tests_req SwRS-MDOKFSTUDIO-FM-017#S4
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-059#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-059#S6
test("a frontmatter link finds its marker with the identity of the text it was analysed from", async () => {
  const root = path.join(os.tmpdir(), "okf-links-snapshot");
  const documentPath = path.join(root, "doc.md");
  const targetPath = path.join(root, "target.md");
  let text = "---\nid: alpha\nsee: target.md\n---\n# Doc\n";
  const document = {
    id: "file:///doc.md",
    path: documentPath,
    revision: 3,
    eol: "\n" as const,
    isDirty: false,
    lineCount: 5,
    getText: () => text,
    lineText: (index: number) => text.split("\n")[index] ?? "",
  };
  const link = {
    fieldPath: "see",
    status: "valid",
    resolvedPath: targetPath,
    normalizedTarget: "target.md",
    resolution: "document-relative",
    basenameMarker: "@ref",
    idMarker: "id",
  };
  const analysedTexts: string[] = [];
  let validations = 0;
  const manager = {
    host: {
      documents: { open: () => Promise.resolve(document), idOf: (filePath: string) => `file://${filePath}` },
      files: { readFilePrefix: () => Promise.resolve(Buffer.from("# Target\n@ref alpha\n@ref beta\n")) },
      schemaFiles: nodeSchemaFiles,
    },
    navigator: {
      validateResolvedPreviewNavigation: async (candidate: string, suffix: string) => {
        validations += 1;
        // The document changes while the target is validated.
        text = "---\nid: beta\nsee: target.md\n---\n# Doc\n";
        return { kind: "local" as const, path: candidate, suffix };
      },
    },
    pathOf: (candidate: { path: string }) => candidate.path,
    frontmatter: {
      analyzeLink: (_preview: unknown, _filePath: string, source: string) => {
        analysedTexts.push(source);
        return Promise.resolve(link);
      },
      scheduleLinkEnrichment: () => undefined,
      invalidateLinks: () => undefined,
      setState: () => undefined,
    },
  } as unknown as PreviewManager;
  const preview = {
    stage: { activeDocumentPath: documentPath, activeDocumentIdentity: document.id, requestId: 1 },
    document,
    documentUri: document.id,
    workspaceRoot: root,
    sessionRoots: [root],
    navigationRoots: [root],
    restrictedReads: false,
    frontmatter: {},
    frontmatterConfiguration: { allowOutsideWorkspaceLinks: false },
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
  } as unknown as PreviewSession;

  const request = `okf-link:${encodeURIComponent(JSON.stringify({ fieldPath: "see" }))}`;
  const navigation = await new LinkController(manager).resolve(preview, request);

  assert.equal(validations, 1);
  assert.deepEqual(analysedTexts, ["---\nid: alpha\nsee: target.md\n---\n# Doc\n"]);
  assert.deepEqual(navigation, { kind: "local", path: targetPath, suffix: "", markerLine: 2 });
});

/** A links controller over stubs: one document, one frontmatter link, the calls recorded. */
function harness(options: {
  link?: Record<string, unknown>;
  analyzeLink?: (document: { revision: number }, preview: PreviewSession) => void;
  documentOf?: (document: unknown) => Record<string, unknown>;
} = {}) {
  const root = path.join(os.tmpdir(), "okf-links-pending");
  const documentPath = path.join(root, "doc.md");
  const targetPath = path.join(root, "target.md");
  const text = "---\nid: alpha\nsee: target\n---\n# Doc\n";
  const document = {
    id: "file:///doc.md",
    path: documentPath,
    revision: 3,
    getText: () => text,
  };
  const link = options.link ?? {
    fieldPath: "see",
    status: "valid",
    resolvedPath: targetPath,
    normalizedTarget: "target",
    resolution: "filename-stem",
  };
  const calls = {
    analyzeLink: [] as unknown[],
    analyzeWithLinks: 0,
    setState: [] as unknown[][],
    scheduled: 0,
    warnings: [] as string[],
    shown: [] as string[],
  };
  const manager = {
    host: {
      documents: { open: () => Promise.resolve(document), idOf: (filePath: string) => `file://${filePath}` },
      files: { readFilePrefix: () => Promise.resolve(Buffer.from("")) },
      schemaFiles: nodeSchemaFiles,
      ui: { showWarning: (message: string) => { calls.warnings.push(message); return Promise.resolve(undefined); } },
      navigation: { showDocument: (id: string) => { calls.shown.push(id); return Promise.resolve(undefined); } },
      logger: { error: () => undefined, warn: () => undefined, info: () => undefined },
    },
    navigator: {
      validateResolvedPreviewNavigation: (candidate: string, suffix: string) =>
        Promise.resolve({ kind: "local" as const, path: candidate, suffix }),
    },
    edits: { settleHostEdits: () => Promise.resolve() },
    matchesCurrent: () => true,
    pathOf: (candidate: { path: string }) => candidate.path,
    frontmatter: {
      analyzeLink: (_preview: PreviewSession, _filePath: string, _source: string, identity: unknown) => {
        calls.analyzeLink.push(identity);
        options.analyzeLink?.(document, preview);
        return Promise.resolve(link);
      },
      analyzeWithLinks: () => { calls.analyzeWithLinks += 1; return Promise.reject(new Error("whole analysis")); },
      scheduleLinkEnrichment: () => { calls.scheduled += 1; },
      invalidateLinks: () => undefined,
      setState: (...args: unknown[]) => { calls.setState.push(args); },
    },
  } as unknown as PreviewManager;
  const preview = {
    stage: { activeDocumentPath: documentPath, activeDocumentIdentity: document.id, requestId: 1, activeDocumentRevision: 3 },
    document,
    documentUri: document.id,
    workspaceRoot: root,
    sessionRoots: [root],
    navigationRoots: [root],
    restrictedReads: false,
    frontmatter: {},
    frontmatterConfiguration: { allowOutsideWorkspaceLinks: false },
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
  } as unknown as PreviewSession;
  const controller = new LinkController(manager);
  const request = `okf-link:${encodeURIComponent(JSON.stringify({ fieldPath: "see", arrayIndex: 2 }))}`;
  const click = (): Promise<void> => (controller as unknown as {
    handleLink(target: PreviewSession, value: string): Promise<void>;
  }).handleLink(preview, request);
  return { controller, preview, document, calls, request, click, targetPath };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S7
test("a pending frontmatter link is resolved alone: its identity reaches analyzeLink, nothing is recorded as resolved", async () => {
  const run = harness();
  const navigation = await run.controller.resolve(run.preview, run.request);
  assert.deepEqual(run.calls.analyzeLink, [{ fieldPath: "see", arrayIndex: 2 }]);
  assert.equal(run.calls.analyzeWithLinks, 0);
  assert.deepEqual(run.calls.setState, []);
  assert.equal(run.calls.scheduled, 1, "the rest of the table catches up");
  assert.equal(navigation.kind, "local");
  assert.equal((navigation as { path: string }).path, run.targetPath);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S7
test("an unusable pending frontmatter link is blocked with its reason", async () => {
  const run = harness({ link: { fieldPath: "see", arrayIndex: 2, status: "invalid", message: "filename stem 'x' was not found" } });
  assert.deepEqual(await run.controller.resolve(run.preview, run.request), {
    kind: "blocked",
    reason: "filename stem 'x' was not found",
  });
  await run.click();
  assert.deepEqual(run.calls.warnings, [
    "Markdown OKF-Schema Studio could not follow the link: filename stem 'x' was not found",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S7
test("a followed pending frontmatter link opens its target", async () => {
  const run = harness();
  await run.click();
  assert.deepEqual(run.calls.warnings, []);
  assert.deepEqual(run.calls.shown, [`file://${run.targetPath}`]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S2
test("a link whose marker no line of the target carries still opens the target, at the top", async () => {
  const targetPath = path.join(os.tmpdir(), "okf-links-pending", "target.md");
  const run = harness({ link: {
    fieldPath: "see", arrayIndex: 2, status: "valid", resolvedPath: targetPath, normalizedTarget: "target.md",
    resolution: "document-relative", basenameMarker: "@ref", idMarker: "id",
  } });
  // The target of the harness is an empty file.
  // No line is named: the target opens at its top.
  assert.deepEqual(await run.controller.resolve(run.preview, run.request), { kind: "local", path: targetPath, suffix: "" });
  await run.click();
  assert.deepEqual(run.calls.warnings, []);
  assert.deepEqual(run.calls.shown, [`file://${targetPath}`]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S8
test("a result computed for a revision that changed during the resolution is neither followed nor warned about", async () => {
  const run = harness({
    analyzeLink: (document) => Object.defineProperty(document, "revision", { value: document.revision + 1 }),
  });
  assert.deepEqual(await run.controller.resolve(run.preview, run.request), { kind: "dropped" });
  await run.click();
  assert.deepEqual(run.calls.warnings, []);
  assert.deepEqual(run.calls.shown, []);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S8
test("a result computed for a page the preview left during the resolution is neither followed nor warned about", async () => {
  const run = harness({
    analyzeLink: (_document, preview) => { (preview as { documentUri: string }).documentUri = "file:///other.md"; },
  });
  await run.click();
  assert.deepEqual(run.calls.warnings, []);
  assert.deepEqual(run.calls.shown, []);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S8
test("a click on the page still shown while the preview already switches is followed against the stage's document", async () => {
  const run = harness();
  // The preview already points to the next document; its own document is not loaded yet.
  Object.assign(run.preview, { documentUri: "file:///next.md", document: { ...run.document, id: "file:///doc.md" } });
  await run.click();
  assert.deepEqual(run.calls.warnings, []);
  assert.deepEqual(run.calls.shown, [`file://${run.targetPath}`]);
});
