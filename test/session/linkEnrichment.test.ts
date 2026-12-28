/**
 * The link enrichment of the properties table (`src/session/features/frontmatter.ts`): a failed
 * resolution leaves no pending link, a click on a pending link catches the table up, and a page
 * reloaded from its stale first-paint html (a hidden Studio tab shown again) gets the resolved table.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { test, type TestContext } from "node:test";

import { renderPropertiesTable, replacePropertiesTableHtml } from "../../src/core/frontmatter/propertiesTable";
import { planContentPatchDelta } from "../../src/core/preview/contentPatchDelta";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../src/node-services/schemaFiles";
import { createPreviewNavigator } from "../../src/session/previewNavigator";
import { fixture } from "./blockFixture";

/** Waits, with no wall-clock-only delay, until `condition` holds (polls through the immediate queue; the timeout only guards a hang). */
async function until(condition: () => boolean, what: string, timeoutMs = 10_000): Promise<void> {
  // setTimeout is mocked in these tests: poll through the immediate queue instead.
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

/** Lets the promise chains that follow an event already awaited finish: a fixed number of event-loop turns, no clock. */
async function quiet(): Promise<void> {
  for (let turn = 0; turn < 50; turn++) await new Promise<void>((resolve) => setImmediate(resolve));
}

/** Wraps the link resolution of the manager to count its calls and its settled calls (resolved or rejected). */
function track(manager: { frontmatter: { analyzeWithLinks: (...args: never[]) => unknown } }): { calls: () => number; settled: () => number } {
  const original = manager.frontmatter.analyzeWithLinks.bind(manager.frontmatter) as (...args: unknown[]) => Promise<unknown>;
  let calls = 0;
  let settled = 0;
  manager.frontmatter.analyzeWithLinks = ((...args: unknown[]) => {
    calls++;
    return original(...args).finally(() => { settled++; });
  }) as never;
  return { calls: () => calls, settled: () => settled };
}

const SCHEMA = [
  "type: object",
  "properties:",
  "  type: { const: note }",
  "  see: { type: string, x-okf-link: { resolution: filename-stem, syntax: plain } }",
  "required: [type]",
].join("\n");
const TEXT = "---\ntype: note\nsee: target\n---\n\n# Source\n";

function write(root: string, relative: string, content: string): void {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** A Studio page over a real document with one filename-stem link, its first paint pending and the page ready. */
async function pendingPage(context: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-link-enrichment-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  write(root, "index.md", "# Bundle\n");
  write(root, "_schema/note.schema.yaml", SCHEMA);
  write(root, "target.md", "# Target\n");
  write(root, "notes/source.md", TEXT);
  const source = path.join(root, "notes/source.md");
  const run = fixture();
  Object.assign(run.manager.host, {
    files: createNodeFileSystem(),
    schemaFiles: nodeSchemaFiles,
    logger: { error: () => undefined, warn: () => undefined, info: () => undefined },
  });
  Object.assign(run.manager, { navigator: createPreviewNavigator(createNodeFileSystem()) });
  Object.assign(run.manager.scroll, { markEditorSelectionInPreview: () => undefined, postPageLiveState: () => undefined });
  const { manager, preview } = run;
  const document = run.store.add(pathToFileURL(source).href, TEXT, source);
  Object.assign(preview, {
    document,
    documentUri: document.id,
    workspaceRoot: root,
    sessionRoots: [root],
    navigationRoots: [root],
    states: new Map(),
    frontmatterConfiguration: { bundleRoot: root, strictAdditionalProperties: false, propertiesTable: true },
    rootSources: { bundleRoot: "user", projectRoot: "user" },
    settingsDiagnostics: [],
  });
  preview.stage = {
    activeDocumentIdentity: document.id,
    activeDocumentPath: source,
    activeDocumentRevision: document.revision,
    requestId: 1,
  } as never;
  const firstPaint = manager.frontmatter.analyze(preview, source, TEXT);
  const html = replacePropertiesTableHtml(
    '<html><body><main id="sphinx-myst-preview-content"></main></body></html>',
    renderPropertiesTable(firstPaint, true),
  );
  preview.webview = { html } as never;
  manager.frontmatter.setState(preview, firstPaint, document.id, document.revision, false);
  manager.rendering.assignWebviewHtml(preview, html);
  const ready = async (): Promise<void> => {
    await manager.handlePageMessage(preview, {
      type: "previewReady",
      documentId: document.id,
      revision: document.revision,
      requestId: 1,
      blockEditOpen: false,
    });
    await quiet();
  };
  await ready();
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const enrich = async (): Promise<void> => {
    manager.frontmatter.scheduleLinkEnrichment(preview, document.id, document.revision);
    context.mock.timers.tick(150);
    await quiet();
  };
  return { ...run, document, source, html, ready, enrich, tables: () => run.of("previewPropertiesTable") };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S9
test("the first paint of the properties table holds a pending link a click can activate", async (context) => {
  const run = await pendingPage(context);
  assert.match(run.html, /<a href="#" role="link" tabindex="0" class="okf-frontmatter-link okf-link-pending"[^>]*data-sphinx-preview-navigation="okf-link:[^"]+"[^>]*data-okf-link-status="pending" aria-busy="true"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S10
test("a failed link resolution leaves no pending link: each is unavailable with the error", async (context) => {
  const run = await pendingPage(context);
  run.manager.frontmatter.analyzeWithLinks = () => Promise.reject(new Error("disk gone"));
  await run.enrich();
  await until(() => run.tables().length >= 1, "the unavailable table");
  await quiet();
  const [table, ...others] = run.tables();
  assert.equal(others.length, 0);
  const markup = String(table?.markup);
  assert.doesNotMatch(markup, /okf-link-pending|aria-busy|okf-link-spinner/u);
  assert.match(markup, /data-okf-link-status="unavailable" data-okf-link-code="W15"/u);
  assert.match(markup, /⚠<\/span> Link unavailable/u);
  assert.match(markup, /The linked files could not be resolved: disk gone/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S10
test("a failed link resolution never overwrites the table of a newer revision", async (context) => {
  const run = await pendingPage(context);
  let reject!: (error: Error) => void;
  run.manager.frontmatter.analyzeWithLinks = () => new Promise((_resolve, fail) => { reject = fail; });
  const calls = track(run.manager);
  await run.enrich();
  await until(() => calls.calls() >= 1, "the resolution to start");
  Object.defineProperty(run.document, "revision", { value: run.document.revision + 1 });
  reject(new Error("late"));
  await until(() => calls.settled() >= 1, "the resolution to fail");
  await quiet();
  assert.deepEqual(run.tables(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-017#S6
test("a click on a pending link schedules the enrichment of the current revision", async (context) => {
  const run = await pendingPage(context);
  const scheduled: Array<[string, number]> = [];
  run.manager.frontmatter.scheduleLinkEnrichment = ((_preview: unknown, uri: string, revision: number) => {
    scheduled.push([uri, revision]);
  }) as never;
  const request = `okf-link:${encodeURIComponent(JSON.stringify({ fieldPath: "see" }))}`;
  const navigation = await run.manager.links.resolve(run.preview, request);
  assert.equal(navigation.kind, "local");
  assert.deepEqual(scheduled, [[run.document.id, run.document.revision]]);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S11
test("a page reloaded from its first-paint html gets the resolved table again", async (context) => {
  const run = await pendingPage(context);
  await run.enrich();
  await until(() => run.tables().length >= 1, "the resolved table");
  assert.equal(run.tables().length, 1);
  assert.match(String(run.tables()[0]?.markup), /data-okf-link-status="valid"/u);
  assert.equal(run.preview.panel.html, run.html, "the panel html still holds the first paint");
  // The Studio tab is hidden, its page discarded, then shown: the page loads panel.html and reports ready.
  await run.ready();
  await until(() => run.tables().length >= 2, "the resolved table posted again");
  assert.equal(run.tables().length, 2, "the resolved table is posted again");
  assert.equal(run.tables()[1]?.markup, run.tables()[0]?.markup);
  assert.ok(Number(run.tables()[1]?.seq) > Number(run.tables()[0]?.seq));
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S11
test("a page that reports ready before any table was patched gets no table", async (context) => {
  const run = await pendingPage(context);
  await run.ready();
  assert.deepEqual(run.tables(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S8
test("an enrichment that finished for a document the preview left is dropped, nothing is patched", async (context) => {
  const run = await pendingPage(context);
  let release!: () => void;
  const original = run.manager.frontmatter.analyzeWithLinks.bind(run.manager.frontmatter);
  const gate = new Promise<void>((resolve) => { release = resolve; });
  run.manager.frontmatter.analyzeWithLinks = (async (...args: Parameters<typeof original>) => {
    await gate;
    return original(...args);
  }) as never;
  const calls = track(run.manager);
  await run.enrich();
  await until(() => calls.calls() >= 1, "the resolution to start");
  const other = run.store.add("file:///w/other.md", "# Other\n", "/w/other.md");
  Object.assign(run.preview, { document: other, documentUri: other.id });
  release();
  await until(() => calls.settled() >= 1, "the resolution to finish");
  await quiet();
  assert.deepEqual(run.tables(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S8
test("a move to another document and back drops the stale enrichment and the new render resolves the table once", async (context) => {
  const run = await pendingPage(context);
  const { manager, preview, document } = run;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const original = manager.frontmatter.analyzeWithLinks.bind(manager.frontmatter);
  manager.frontmatter.analyzeWithLinks = (async (...args: Parameters<typeof original>) => {
    await gate;
    return original(...args);
  }) as never;
  const calls = track(manager);
  const first = { stage: preview.stage!, resolvePlantUml: () => new Promise(() => undefined) } as never;
  manager.plantUml.scheduleDeferredWork(preview, first);
  context.mock.timers.tick(150);
  await until(() => calls.calls() >= 1, "the first resolution to start");
  // Away to another document and back: every switch renders, so a render of the same document follows.
  const other = run.store.add("file:///w/other.md", "# Other\n", "/w/other.md");
  Object.assign(preview, { document: other, documentUri: other.id });
  Object.assign(preview, { document, documentUri: document.id });
  preview.stage = { ...preview.stage!, requestId: 2 } as never;
  preview.page.readyRequestId = 2;
  manager.plantUml.scheduleDeferredWork(preview, { stage: preview.stage, resolvePlantUml: () => new Promise(() => undefined) } as never);
  release();
  await until(() => calls.settled() >= 1, "the stale resolution to finish");
  await quiet();
  assert.deepEqual(run.tables(), [], "the stale result patches nothing");
  context.mock.timers.tick(150);
  await until(() => run.tables().length >= 1, "the table of the render that followed");
  await quiet();
  assert.equal(run.tables().length, 1, "the render that followed resolved the table, once");
  assert.match(String(run.tables()[0]?.markup), /data-okf-link-status="valid"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-015#S8
test("a disposed preview resolves and patches nothing", async (context) => {
  const run = await pendingPage(context);
  run.manager.frontmatter.scheduleLinkEnrichment(run.preview, run.document.id, run.document.revision);
  (run.preview as { disposed: boolean }).disposed = true;
  context.mock.timers.tick(150);
  await quiet();
  assert.deepEqual(run.tables(), []);
});

/** The recorded page of a chunked render: three chunks after the properties table, as the page builder records it. */
function chunkedRecord(html: string, table: string) {
  const chunk = (key: string, startLine: number, blockOffset: number) =>
    ({ key, topElementCount: 1, blockCount: 1, startLine, blockOffset, html: `<p>${key}</p>` });
  return {
    html,
    propertiesTableHtml: table,
    sanitizedChunks: [chunk("a", 1, 0), chunk("b", 5, 1), chunk("c", 9, 2)],
  };
}

// @tests_req SwRS-MDOKFSTUDIO-FM-002#S4
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("O-4: the host's record keeps the table the page shows after a refresh, so a later delta cannot leave a stale table", async (context) => {
  const run = await pendingPage(context);
  const pending = /<section[^>]*data-okf-properties[\s\S]*?<\/section>/u.exec(run.html)?.[0];
  assert.ok(pending, "the first paint holds a properties section");
  run.preview.webview = chunkedRecord(run.html, pending) as never;
  await run.enrich();
  await until(() => run.tables().length >= 1, "the resolved table");
  const shown = String(run.tables()[0]?.markup);
  assert.notEqual(shown, pending, "the refresh changed the table");
  const record = run.preview.webview;
  assert.equal(record.propertiesTableHtml, shown, "the record holds the table the page now shows");
  // A later render of the same frontmatter text, one chunk edited: it carries the first-paint table.
  const next = chunkedRecord(run.html, pending);
  next.sanitizedChunks[1] = { ...next.sanitizedChunks[1]!, key: "b2" };
  assert.equal(planContentPatchDelta(record, next), undefined, "a table that differs from the page's sends the whole content");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-011#S2
test("a table that changes while the page is not ready loads the whole document instead of patching", async (context) => {
  const run = await pendingPage(context);
  // The page has not reported ready for the current render.
  run.preview.page.readyRequestId = 0;
  await run.enrich();
  await until(() => String(run.preview.panel.html).includes('data-okf-link-status="valid"'), "the reloaded document");
  assert.deepEqual(run.tables(), [], "no table is patched into a page that is not ready");
  assert.match(String(run.preview.panel.html), /<main id="sphinx-myst-preview-content">/u);
});
