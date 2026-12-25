/**
 * The page an edit gives is the page a load gives (CR 614), in Chromium on the real preview: for each
 * document of the corpus and each edit, the page that took the patch of the edit (a delta of the
 * changed block range, or the whole content) holds what a page freshly loaded with the new text
 * holds, with edit mode off and on: the content, the comment highlights, the diagnostics and the edit
 * handles. The caches of the renderer stay warm across the edits, as in a session; the loaded page is
 * rendered with them cleared. Undoing the edit gives back the page of the first text. Each case names
 * the path its edit takes (a delta or the whole content) and fails on the other one.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test, type TestContext } from "node:test";

import type { Browser, Page } from "playwright-core";

import { planContentPatch } from "../../src/core/preview/contentPatch";
import { planContentPatchDelta } from "../../src/core/preview/contentPatchDelta";
import { formatStatusDiagnostic } from "../../src/core/preview/previewStatus";
import type { PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { clearIncrementalRenderCache } from "../../src/core/render/incrementalRender";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import type { PreviewWebviewResult } from "../../src/session/webview";
import {
  buildPage, diagnosticsOfPage, drawn, launch, openPage, recordOfPage, TIMEOUT_MS,
} from "./chromiumPage";
import {
  assertTestsSomething, corpusDocuments, differenceOf, expectedPath, inShard, pathOfEdit, propertiesOf, shippedDocuments, stateOf, textOf,
  type EqualityDocument, type EqualityEdit, type PageState, type RenderPath,
} from "./editEqualityCorpus";
import { send } from "./threadChangeHelpers";
import { testSteps } from "../shared/testSteps";

/** A built page: its text, record, HTML and the diagnostics of its render. */
interface Built {
  readonly path: string;
  readonly text: string;
  readonly record: PreviewWebviewResult;
  readonly html: string;
  readonly diagnostics: string;
}

async function built(text: string, files: Record<string, string>, frontmatter: string, beside?: string): Promise<Built> {
  const pagePath = await buildPage(text, propertiesOf(frontmatter) as never, beside, files);
  return {
    path: pagePath, text, record: recordOfPage(pagePath), html: fs.readFileSync(pagePath, "utf8"),
    diagnostics: JSON.stringify(diagnosticsOfPage(pagePath)),
  };
}

/** What the host sends to turn the page of `from` into the page of `to`: the path it takes, and the fields of the message. */
function planned(from: Built, to: Built): { path: RenderPath | "reload"; fields: Record<string, unknown> } {
  const full = planContentPatch(from.html, to.html);
  if (!full) return { path: "reload", fields: {} };
  const delta = planContentPatchDelta(from.record, to.record);
  return delta
    ? { path: "incremental", fields: { contentHtml: "", delta } }
    : { path: "full", fields: { contentHtml: full.contentHtml } };
}

/** The identity a page answers to: the one it reported, then the one of the last patch it took. */
const identities = new WeakMap<Page, { documentId: string; revision: number; requestId: number }>();

async function identityOfPage(page: Page): Promise<{ documentId: string; revision: number; requestId: number }> {
  const known = identities.get(page);
  if (known) return known;
  const ready = await page.evaluate(() => {
    const message = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted.find((entry) => entry.type === "previewReady")!;
    return { documentId: message.documentId as string, revision: message.revision as number, requestId: message.requestId as number };
  });
  identities.set(page, ready);
  return ready;
}

/** Posts the comment threads of `text`, as the host does after a render. */
async function postThreads(page: Page, text: string): Promise<void> {
  await send(page, { type: "previewComments", ...await identityOfPage(page), threads: await postedDocumentThreads(text) });
  await drawn(page);
}

/** Applies a patch the way the host sends it, then the threads of the new text. */
async function takePatch(page: Page, fields: Record<string, unknown>, to: Built, diagnostics: readonly PreviewDiagnostic[]): Promise<void> {
  const identity = await identityOfPage(page);
  const next = { revision: identity.revision + 1, requestId: identity.requestId + 1 };
  await send(page, {
    type: "previewContentPatch", ...identity, next, status: "success", label: "ok",
    diagnostics: diagnostics.map((entry) => formatStatusDiagnostic(entry)), ...fields,
  });
  identities.set(page, { documentId: identity.documentId, ...next });
  await drawn(page);
  await postThreads(page, to.text);
}

async function loaded(browser: Browser, source: Built): Promise<Page> {
  const page = await openPage(browser, source.path);
  await postThreads(page, source.text);
  return page;
}

async function editModeOn(...pages: Page[]): Promise<void> {
  for (const page of pages) {
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
  }
}

/** The state of a page without the diagnostics list, which a load of the built page has no way to fill. */
const withoutDiagnostics = (state: PageState): PageState => ({ ...state, diagnostics: [] });

function same(label: string, patched: PageState, fresh: PageState): void {
  const difference = differenceOf(withoutDiagnostics(patched), withoutDiagnostics(fresh));
  assert.equal(difference, undefined, `${label}: the patched page is not the loaded page: ${difference}`);
}

async function runCase(browser: Browser, document: EqualityDocument, edit: EqualityEdit, step: (name: string) => void): Promise<void> {
  const prepared = edit.prepare ? edit.prepare(document.text) : document.text;
  const edited = edit.apply(prepared);
  step("render the text");
  const before = await built(textOf(prepared), prepared.files, prepared.frontmatter);
  step("render the edited text");
  const warm = await built(textOf(edited), edited.files, edited.frontmatter, before.path);
  const forward = planned(before, warm);
  const backward = planned(warm, before);
  const expected: RenderPath = document.base === undefined
    ? pathOfEdit(before.text, warm.text)
    : expectedPath(document.base, edit);
  assert.equal(forward.path, expected, `the edit takes the ${forward.path} path, expected the ${expected} one`);
  assert.equal(backward.path, document.base === undefined ? pathOfEdit(warm.text, before.text) : expected, "the undo takes the path of the edit");

  // The page a load gives, rendered with cold caches.
  clearIncrementalRenderCache();
  step("render the edited text with cold caches");
  const cold = await built(warm.text, edited.files, edited.frontmatter, before.path);
  assert.equal(warm.diagnostics, cold.diagnostics, "the diagnostics of the warm render are the cold ones");

  step("open the page to patch");
  const patched = await openPage(browser, before.path);
  await postThreads(patched, before.text);
  step("open the page of the text");
  const original = await loaded(browser, before);
  step("open the page of the edited text");
  const fresh = await loaded(browser, cold);
  try {
    step("read the first page");
    const start = await stateOf(original);
    if (document.shows?.highlights) assert.ok(start.highlights.length > 0, "the base page shows comment highlights");
    if (document.shows?.diagnostics) assert.ok(diagnosticsOfPage(before.path).length > 0, "the base render reports diagnostics");
    step("take the patch");
    await takePatch(patched, forward.fields, warm, diagnosticsOfPage(warm.path));
    step("compare, edit mode off");
    const lines = diagnosticsOfPage(cold.path).map((entry) => formatStatusDiagnostic(entry).text);
    assert.deepEqual((await stateOf(patched)).diagnostics, lines, "the patched page lists the diagnostics of the new text");
    same("edit mode off", await stateOf(patched), await stateOf(fresh));
    step("turn edit mode on");
    await editModeOn(patched, fresh, original);
    step("compare, edit mode on");
    same("edit mode on", await stateOf(patched), await stateOf(fresh));

    step("take the patch of the undo");
    await takePatch(patched, backward.fields, before, diagnosticsOfPage(before.path));
    step("compare, after undo");
    same("after undo", await stateOf(patched), await stateOf(original));
  } finally {
    step("close the pages");
    await Promise.all([patched.close(), original.close(), fresh.close()]);
  }
}

async function runDocument(t: TestContext, document: EqualityDocument): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    for (const edit of document.edits) {
      await t.test(edit.name, { timeout: 4 * TIMEOUT_MS }, (subtest) => runCase(browser, document, edit, testSteps(subtest)));
    }
  } finally {
    await browser.close();
  }
}

const documents = inShard([...corpusDocuments(), ...shippedDocuments()]);

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
for (const document of documents) {
  test(`an edited page is the loaded page: ${document.name}`, { timeout: 60 * TIMEOUT_MS }, async (t) => {
    assertTestsSomething(document);
    if (document.base !== undefined) {
      assert.equal(pathOfEdit(textOf(document.text), textOf(document.text)), document.base, "the base document takes the path the case states");
    }
    await runDocument(t, document);
  });
}
