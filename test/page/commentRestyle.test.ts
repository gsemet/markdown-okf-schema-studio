/**
 * Requirement test of what one comment creation costs in style work (issue 547): on the generated
 * large review document (`perf547Document`), saving one comment with edit mode off restyles at most
 * 100 elements. The page is the real preview (render pipeline, stylesheet, page runtime) in
 * Chromium: the words are selected, the Comment button opens the box, the text is typed, and the
 * test plays the host's part after Save with the host's own planners: the thread is written into the
 * Markdown text, the result is sent, then the content patch of the written text, then the threads.
 * A Chromium trace counts the elements of every style pass from the click on Save until the new
 * highlight is drawn. A second case opens the document as git tracks it: the host posts no incoming
 * changes for the committed text, then those of the written text after the save, which is when the
 * page first sees them. Skipped, with a message, when no Chromium can start here, unless
 * STUDIO_REQUIRE_CHROMIUM=1 (the `visual` CI job runs it with it, see `just ci-visual 1`).
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";

import { chromium, type Browser, type Page } from "playwright-core";

import { reanchorThreads } from "../../src/core/comments/anchoring";
import type { CommentThread } from "../../src/core/comments/commentModel";
import { markerText, serializeThreadBlock, type CommentSelection } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { planReply } from "../../src/core/comments/inFileThreads";
import { classifyCreate } from "../../src/core/comments/threadCreateChange";
import { classifyThreadChange } from "../../src/core/comments/threadOnlyChange";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { incomingChangeRanges } from "../../src/core/frontmatter/frontmatterChanges";
import { lineHunks } from "../../src/core/mapping/lineDiff";
import { planContentPatch } from "../../src/core/preview/contentPatch";
import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { PERF547_FILE, PERF547_SHAPE, perf547Document } from "../probe/perf547Document";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { pageRuntimeScript } from "./runtimeHarness";
import { waitForWidthMode, watchPage, withPageState, writePageFile } from "./pageWait";
import { pageText } from "../../src/core/preview/pageParts";

/** The most elements one comment creation may restyle. */
const RESTYLE_LIMIT = 100;
/** About the preview of the real-window measure. */
const VIEWPORT = { width: 670, height: 800 };
const NEW_THREAD = "t_0000000f";
const TIMEOUT_MS = 30_000;

/** The error of the last Chromium launch that failed, kept for the message of a required Chromium. */
let launchError: unknown;

interface HostPage {
  readonly browser: Browser;
  readonly page: Page;
  readonly markdown: string;
  /** The threads of the comments file as the host places them in a text of the document. */
  threads(text: string): Array<CommentThread & { orphaned: boolean }>;
  /** The content patch of the page's text turned into `text` (render 2), as the host plans it. */
  contentPatch(text: string): Promise<string>;
  /** Posts a message of the host to the page, with the identity of the given render. */
  send(message: Record<string, unknown>, render?: number): Promise<void>;
}

const roots: string[] = [];
after(() => {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

async function openPage(edit?: (markdown: string) => string): Promise<HostPage | undefined> {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "comment-restyle-")));
  roots.push(root);
  const workspace = path.join(root, "workspace");
  const files = perf547Document();
  for (const [relative, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(workspace, relative)), { recursive: true });
    fs.writeFileSync(path.join(workspace, relative), content);
  }
  const documentPath = path.join(workspace, PERF547_FILE);
  const markdown = edit ? edit(files[PERF547_FILE]!) : files[PERF547_FILE]!;
  fs.mkdirSync(path.join(root, "out", "bundle"), { recursive: true });
  fs.writeFileSync(path.join(root, "out", "bundle", "preview.js"), pageRuntimeScript());
  const assets = fakeAssetResolver({ cspSource: "file:", url: (filePath) => pathToFileURL(filePath).href, extensionRoot: root });
  const bundle = { ...assets, bundleUri: (...segments: string[]) => (segments[0] === "preview.js" ? assets.bundleUri(...segments) : undefined) };
  const identity = { documentId: pathToFileURL(documentPath).toString(), revision: 1, requestId: 1 };
  const build = async (text: string, revision: number): Promise<string> => {
    const rendered = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: revision, getText: () => text },
      workspaceRoot: workspace,
      requestId: revision,
      isWorkspaceTrusted: () => true,
      plantUmlEngine: "builtin",
    });
    return pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, bundle, {
      activeSourceFile: documentPath,
      documentId: identity.documentId,
      revision,
      requestId: revision,
      previewThemeMode: "current" as const,
      commentsEnabled: true,
      initialViewPreferences: { zoom: 100, widthMode: "auto" as const, toc: false, incomingChanges: true, comments: true, toolbarCollapsed: true },
    }, workspace, undefined, VIEWPORT.width, [], "builtin"));
  };
  const html = await build(markdown, 1);
  const pagePath = path.join(root, "page.html");
  writePageFile(pagePath, html);
  const sidecar = JSON.parse(files[PERF547_FILE.replace(/\.md$/u, ".comments.json")]!) as { threads: CommentThread[] };
  const threads = (text: string) => reanchorThreads(text, sidecar.threads).threads.map((thread) => ({ ...thread, orphaned: false }));

  let browser: Browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    launchError = error;
    return undefined;
  }
  try {
    const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    watchPage(page);
    await page.addInitScript(() => {
      const posted: unknown[] = [];
      Object.assign(window, {
        __posted: posted,
        acquireVsCodeApi: () => ({
          getState: () => ({}), setState: () => undefined, postMessage: (message: unknown) => { posted.push(message); },
        }),
      });
    });
    await page.goto(pathToFileURL(pagePath).href);
    await waitForWidthMode(page, "auto", TIMEOUT_MS);
    await withPageState(page, page.waitForFunction(() => [...document.images].every((image) => image.complete), undefined, { timeout: TIMEOUT_MS }));
    return {
      browser,
      page,
      markdown,
      threads,
      contentPatch: async (text) => {
        const patch = planContentPatch(html, await build(text, 2));
        assert.ok(patch, "the new text renders as a content patch");
        return patch.contentHtml;
      },
      send: (message, render = 1) => page.evaluate((data) => { window.dispatchEvent(new MessageEvent("message", { data })); },
        { ...identity, revision: render, requestId: render, ...message }),
    };
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  }
}

/**
 * Waits until the page is at rest: for ten frames in a row, no change of the DOM and no running
 * transition or animation. Work left over from before must not be counted, and work that is part of
 * the creation must be.
 */
const atRest = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((resolve) => {
  let still = 0;
  const observer = new MutationObserver(() => { still = 0; });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  const frame = (): void => {
    if (document.getAnimations().some((animation) => animation.playState === "running")) still = 0;
    still += 1;
    if (still <= 10) {
      requestAnimationFrame(frame);
      return;
    }
    observer.disconnect();
    resolve();
  };
  requestAnimationFrame(frame);
}));

interface TraceEvent {
  name: string;
  pid: number;
  tid: number;
  ts: number;
  args?: { elementCount?: number; endData?: { elementCount?: number } };
}

/** The element counts of the style passes of the page's main thread between the two marks. */
function restyledBetween(buffer: Buffer, startMark: string, endMark: string): number[] {
  const events = (JSON.parse(buffer.toString("utf8")) as { traceEvents: TraceEvent[] }).traceEvents;
  const start = events.find((event) => event.name === startMark);
  const end = events.find((event) => event.name === endMark);
  assert.ok(start && end, `the trace holds the marks ${startMark} and ${endMark} (${events.length} events)`);
  return events
    .filter((event) => event.name === "UpdateLayoutTree" && event.pid === start.pid && event.tid === start.tid
      && event.ts >= start.ts && event.ts <= end.ts)
    .flatMap((event) => event.args?.elementCount ?? event.args?.endData?.elementCount ?? []);
}

/** Marks the bars and the table handles of the page, and counts them: those a later patch keeps are these elements. */
const tagEditElements = (page: Page): Promise<{ bars: number; handles: number }> => page.evaluate(() => {
  const all = [...document.querySelectorAll(".sphinx-preview-insert-point, [data-okf-row-handle], [data-okf-col-handle]")];
  all.forEach((element) => { (element as unknown as { __before: boolean }).__before = true; });
  return {
    bars: document.querySelectorAll(".sphinx-preview-insert-point").length,
    handles: document.querySelectorAll("[data-okf-row-handle], [data-okf-col-handle]").length,
  };
});

/** What is left of the elements {@link tagEditElements} marked, and what the page holds now. */
const keptEditElements = (page: Page) => page.evaluate(() => ({
  bars: [...document.querySelectorAll(".sphinx-preview-insert-point")]
    .filter((element) => (element as unknown as { __before?: boolean }).__before).length,
  handles: [...document.querySelectorAll("[data-okf-row-handle], [data-okf-col-handle]")]
    .filter((element) => (element as unknown as { __before?: boolean }).__before).length,
  handlesNow: document.querySelectorAll("[data-okf-row-handle], [data-okf-col-handle]").length,
  layers: document.querySelectorAll("[data-okf-row-handle-layer]").length,
}));

/** The incoming changes the host posts for a text of a git-tracked document whose HEAD is `base`. */
const incomingChanges = (base: string, text: string): Record<string, unknown> => ({
  type: "previewIncomingChanges",
  enabled: true,
  ranges: incomingChangeRanges(base, text),
  removed: lineHunks(base, text).filter((hunk) => hunk.end < hunk.start),
});

/** The document with an in-file thread on a few words of its first plain paragraph, a few lines from the top. */
function withThread(markdown: string): string {
  const lines = markdown.split("\n");
  const index = lines.findIndex((line, at) => at > 2 && line.length > 60 && /^[A-Za-z]/u.test(line) && !/[`*_|<>[\]$]/u.test(line)
    && lines[at - 1] === "" && lines[at + 1] === "");
  assert.ok(index > 0, "the document has a plain paragraph");
  const line = lines[index]!;
  const from = line.indexOf(" ") + 1;
  const to = line.indexOf(" ", from + 12);
  lines[index] = `${line.slice(0, from)}${markerText("t_00000a", "start")}${line.slice(from, to)}${markerText("t_00000a", "end")}${line.slice(to)}`;
  const block = serializeThreadBlock("t_00000a", false,
    [{ id: "c_00000a", author: "Ada", createdAt: "2026-11-26T10:00:00.000Z", body: "A thread of the document." }], "\n");
  lines.splice(index + 1, 0, "", ...block.split("\n"));
  return lines.join("\n");
}

/**
 * Saves one comment on the large document and checks the elements restyled; `git`: the document is
 * git-tracked; `editMode`: edit mode is on for the whole save (the count is then only printed, and the
 * bars and the table handles of the blocks the patch kept must be the same elements afterwards).
 */
async function saveOneComment(
  t: { diagnostic(message: string): void; skip(message: string): void }, git: boolean, editMode = false,
): Promise<void> {
  const opened = await openPage();
  if (!opened) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${
        launchError instanceof Error ? launchError.message : String(launchError)}`);
    }
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  const { browser, page, markdown, threads, send } = opened;
  try {
    const highlights = (): Promise<number> => page.evaluate(() => document.querySelectorAll("mark[data-okf-comment-thread]").length);
    await send({ type: "previewComments", threads: threads(markdown) });
    await page.waitForFunction((wanted) => document.querySelectorAll("mark[data-okf-comment-thread]").length >= wanted,
      PERF547_SHAPE.threads, { timeout: TIMEOUT_MS });
    await atRest(page);
    assert.equal(await highlights(), PERF547_SHAPE.threads, "every thread of the document is a highlight");

    // A few words of the last text node of a paragraph that no thread marks.
    await page.evaluate(() => {
      const paragraph = [...document.querySelectorAll("#sphinx-myst-preview-content p")]
        .filter((candidate) => !candidate.closest("table, blockquote, li, [data-okf-properties]")
          && (candidate.textContent ?? "").length > 200)[1]!;
      const text = [...paragraph.childNodes].filter((node) => node.nodeType === 3 && node.textContent!.trim() !== "").pop()!;
      paragraph.scrollIntoView({ block: "center", behavior: "instant" });
      const range = document.createRange();
      range.setStart(text, 10);
      range.setEnd(text, 29);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
    if (editMode) {
      await page.evaluate(() => (document.querySelector("[data-sphinx-preview-edit-toggle]") as HTMLElement).click());
      await page.waitForFunction(() => document.querySelector("[data-okf-row-handle]") !== null, undefined, { timeout: TIMEOUT_MS });
      await atRest(page);
    }
    await page.click("[data-okf-comment-create]", { timeout: TIMEOUT_MS });
    await page.fill("[data-okf-comment-compose-input]", "Lorem ipsum review comment.");
    await atRest(page);
    // The bars and the handles that exist before the save: the ones the patch keeps are these elements.
    const handles = editMode ? await tagEditElements(page) : undefined;

    await browser.startTracing(page, {
      categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing"],
    });
    let trace: Buffer;
    try {
      await page.evaluate(() => { performance.mark("restyle:start"); });
      await page.click("[data-okf-comment-compose-save]");
      const posted = await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
        .find((message) => message.type === "previewCommentCreate"), undefined, { timeout: TIMEOUT_MS });
      const created = await posted.jsonValue() as unknown as { selection: CommentSelection; body: string };
      assert.equal(created.selection.kind, "range", "the words are selected in one paragraph");
      // What the host does with the message: the thread written into the text, rendered again.
      const createdAt = "2026-11-26T10:00:00.000Z";
      const planned = await planNewThread(markdown, created.selection, {
        id: NEW_THREAD, resolved: false, comments: [{ id: "c_0000000f", author: "Ada", createdAt, body: created.body }],
      });
      assert.ok("edits" in planned, "the comment is placed in the text");
      const written = applyTextEdits(markdown, planned.edits);
      assert.ok(planned.rendered, "the placement check rendered the text");
      const update = classifyCreate({ before: markdown, edits: planned.edits, rendered: planned.rendered });
      assert.ok(update, "the new thread is a thread-only change");
      await send({ type: "previewCommentResult", ok: true, kind: "create", threadId: NEW_THREAD });
      await send({
        type: "previewThreadChange", newRevision: 2, update,
        threads: [...await postedDocumentThreads(written), ...threads(written)],
      });
      await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
        .some((message) => message.type === "previewThreadChangeApplied"), undefined, { timeout: TIMEOUT_MS });
      await atRest(page);
      // A thread-only change keeps the render it came with (request 1) and moves the revision to 2.
      if (git) await send({ ...incomingChanges(markdown, written), requestId: 1 }, 2);
      await page.waitForFunction((id) => document.querySelector(`mark[data-okf-comment-thread="${id}"]`) !== null
        && document.querySelector("[data-okf-comment-compose]") === null, NEW_THREAD, { timeout: TIMEOUT_MS });
      await atRest(page);
      await page.evaluate(() => { performance.mark("restyle:end"); });
    } finally {
      trace = await browser.stopTracing();
    }
    assert.equal(await highlights(), PERF547_SHAPE.threads + 1, "the new comment is a highlight");
    if (git) {
      assert.ok(await page.evaluate(() => document.documentElement.getAttribute("data-okf-incoming-changes") === "true"
        && document.querySelector("[data-sphinx-preview-changed]") !== null), "the written lines are marked as incoming changes");
    }
    const passes = restyledBetween(trace, "restyle:start", "restyle:end");
    const total = passes.reduce((sum, count) => sum + count, 0);
    const elements = await page.evaluate(() => document.getElementsByTagName("*").length);
    t.diagnostic(`restyled ${total} elements in ${passes.length} style passes (largest ${Math.max(0, ...passes)}); `
      + `the page has ${elements} elements${editMode ? " (edit mode on)" : ""}`);
    assert.ok(total > 0, "the trace counts the style passes of the creation");
    if (handles) {
      const after = await keptEditElements(page);
      t.diagnostic(`edit mode on: ${after.bars} of ${handles.bars} bars and ${after.handles} of ${handles.handles} table handles `
        + "are the same elements after the save");
      assert.ok(handles.handles > 0, "the document has tables with handles in edit mode");
      assert.equal(after.handles, handles.handles, "every table handle is the same element after the save");
      assert.equal(after.handlesNow, handles.handles, "no table handle was added");
      assert.equal(after.layers, 1, "one handle layer");
      // The bar of the changed paragraph and those of its two neighbours are made again.
      assert.ok(after.bars >= handles.bars - 3, `${after.bars} of ${handles.bars} bars are kept`);
      return;
    }
    assert.ok(total <= RESTYLE_LIMIT,
      `one comment creation restyled ${total} elements, more than ${RESTYLE_LIMIT} (passes: ${passes.join(", ")})`);
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-043#S1
test("saving one comment on a large document restyles at most 100 elements with edit mode off", { timeout: 180_000 }, async (t) => {
  await saveOneComment(t, false);
});

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S1
test("saving one comment on a large document with edit mode on keeps the bars and the table handles and prints the restyle count", { timeout: 180_000 }, async (t) => {
  await saveOneComment(t, false, true);
});

/**
 * A live update that is a content patch (a block committed, a keystroke in the source editor): one
 * paragraph of the large document gets a few words more, with edit mode on. The comment save above is
 * written in place and posts no patch, so this is the pass that rebuilt the bars and the table handles.
 */
async function patchOneParagraph(t: { diagnostic(message: string): void; skip(message: string): void }, editMode: boolean): Promise<void> {
  const opened = await openPage();
  if (!opened) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${
        launchError instanceof Error ? launchError.message : String(launchError)}`);
    }
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  const { browser, page, markdown, contentPatch, send } = opened;
  try {
    const lines = markdown.split("\n");
    const index = lines.findIndex((line, at) => at > 2 && line.length > 60 && /^[A-Za-z]/u.test(line) && !/[`*_|<>[\]$]/u.test(line)
      && lines[at - 1] === "" && lines[at + 1] === "");
    assert.ok(index > 0, "the document has a plain paragraph");
    lines[index] += " Some more words at the end.";
    const contentHtml = await contentPatch(lines.join("\n"));
    // The load hint of the toolbar unrolls its rows and rolls them up again about a second after the
    // page opens (a key press ends it): that is the page's own work, not the patch's.
    await page.keyboard.press("Shift");
    await page.waitForFunction(() => document.documentElement.getAttribute("data-sphinx-preview-toolbar-hint") === null
      && document.querySelector("[data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating]") === null,
    undefined, { timeout: TIMEOUT_MS });
    if (editMode) {
      await page.evaluate(() => (document.querySelector("[data-sphinx-preview-edit-toggle]") as HTMLElement).click());
      await page.waitForFunction(() => document.querySelector("[data-okf-row-handle]") !== null, undefined, { timeout: TIMEOUT_MS });
    }
    await atRest(page);
    const before = await tagEditElements(page);

    await browser.startTracing(page, {
      categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing"],
    });
    let trace: Buffer;
    try {
      await page.evaluate(() => { performance.mark("restyle:start"); });
      await send({
        type: "previewContentPatch", next: { revision: 2, requestId: 2 }, contentHtml, status: "success", label: "ok", diagnostics: [],
      });
      await page.waitForFunction(() => document.getElementById("sphinx-myst-preview-content")!
        .textContent!.includes("Some more words at the end."), undefined, { timeout: TIMEOUT_MS });
      await atRest(page);
      await page.evaluate(() => { performance.mark("restyle:end"); });
    } finally {
      trace = await browser.stopTracing();
    }
    const passes = restyledBetween(trace, "restyle:start", "restyle:end");
    const total = passes.reduce((sum, count) => sum + count, 0);
    const elements = await page.evaluate(() => document.getElementsByTagName("*").length);
    const after = await keptEditElements(page);
    t.diagnostic(`restyled ${total} elements in ${passes.length} style passes (largest ${Math.max(0, ...passes)}); `
      + `the page has ${elements} elements (edit mode ${editMode ? "on" : "off"}, content patch)`);
    assert.ok(total > 0, "the trace counts the style passes of the patch");
    if (!editMode) return;
    t.diagnostic(`edit mode on: ${after.bars} of ${before.bars} bars and ${after.handles} of ${before.handles} table handles `
      + "are the same elements after the patch");
    assert.ok(before.handles > 0, "the document has tables with handles in edit mode");
    assert.equal(after.handles, before.handles, "every table handle is the same element after the patch");
    assert.equal(after.handlesNow, before.handles, "no table handle was added");
    assert.equal(after.layers, 1, "one handle layer");
    assert.ok(after.bars >= before.bars - 3, `${after.bars} of ${before.bars} bars are kept`);
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-TABLE-027#S1
test("a content patch of one paragraph on a large document with edit mode on keeps the bars and the table handles and prints the restyle count", { timeout: 180_000 }, async (t) => {
  await patchOneParagraph(t, true);
});

test("a content patch of one paragraph on a large document with edit mode off prints the restyle count, the floor of the one above", { timeout: 180_000 }, async (t) => {
  await patchOneParagraph(t, false);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-043#S1
test("saving one comment on a large git-tracked document restyles at most 100 elements with edit mode off", { timeout: 180_000 }, async (t) => {
  await saveOneComment(t, true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-043#S1
test("replying to a thread of a large document restyles at most 100 elements and renumbers the lines below", { timeout: 180_000 }, async (t) => {
  const opened = await openPage(withThread);
  if (!opened) {
    if (process.env.STUDIO_REQUIRE_CHROMIUM === "1") {
      throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${
        launchError instanceof Error ? launchError.message : String(launchError)}`);
    }
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  const { browser, page, markdown, threads, send } = opened;
  try {
    const wanted = PERF547_SHAPE.threads + 1;
    await send({ type: "previewComments", threads: [...await postedDocumentThreads(markdown), ...threads(markdown)] });
    await page.waitForFunction((count) => document.querySelectorAll("mark[data-okf-comment-thread]").length >= count,
      wanted, { timeout: TIMEOUT_MS });
    // The load hint of the toolbar unrolls its rows and rolls them up again about a second after the
    // page opens (a key press ends it): that is the page's own work, not the reply's.
    await page.keyboard.press("Shift");
    await page.waitForFunction(() => document.documentElement.getAttribute("data-sphinx-preview-toolbar-hint") === null
      && document.querySelector("[data-sphinx-preview-toolbar-more][data-sphinx-preview-toolbar-animating]") === null,
    undefined, { timeout: TIMEOUT_MS });
    await atRest(page);
    const lineOfLast = (): Promise<string | null> => page.evaluate(() => {
      const all = [...document.querySelectorAll("#sphinx-myst-preview-content [data-line]")];
      return all[all.length - 1]!.getAttribute("data-line");
    });
    const lastBefore = Number(await lineOfLast());

    const { threads: written } = await readThreadSource(markdown);
    const reply = { id: "c_00000b", author: "Ada", createdAt: "2026-11-26T10:05:00.000Z", body: "A reply of\nthree lines\nin all." };
    const edits = planReply(markdown, written[0]!, reply);
    assert.ok(Array.isArray(edits), "the reply is planned");
    const update = classifyThreadChange({ before: markdown, edits, thread: written[0]!, kind: "reply" });
    assert.ok(update, "the reply is a thread-only change");
    const text = applyTextEdits(markdown, edits);

    await browser.startTracing(page, {
      categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing"],
    });
    let trace: Buffer;
    try {
      await page.evaluate(() => { performance.mark("restyle:start"); });
      await send({
        type: "previewThreadChange", newRevision: 2, update,
        threads: [...await postedDocumentThreads(text), ...threads(text)],
      });
      await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
        .some((message) => message.type === "previewThreadChangeApplied"), undefined, { timeout: TIMEOUT_MS });
      await atRest(page);
      await page.evaluate(() => { performance.mark("restyle:end"); });
    } finally {
      trace = await browser.stopTracing();
    }
    assert.equal(await page.evaluate(() => document.querySelectorAll("mark[data-okf-comment-thread]").length), wanted);
    const delta = text.split("\n").length - markdown.split("\n").length;
    assert.ok(delta > 0);
    assert.equal(Number(await lineOfLast()), lastBefore + delta, "the lines below the reply are renumbered");
    const passes = restyledBetween(trace, "restyle:start", "restyle:end");
    const total = passes.reduce((sum, count) => sum + count, 0);
    t.diagnostic(`restyled ${total} elements in ${passes.length} style passes (largest ${Math.max(0, ...passes)})`);
    assert.ok(total >= 1 && total <= RESTYLE_LIMIT,
      `one reply restyled ${total} elements, more than ${RESTYLE_LIMIT} (passes: ${passes.join(", ")})`);
  } finally {
    await browser.close();
  }
});
