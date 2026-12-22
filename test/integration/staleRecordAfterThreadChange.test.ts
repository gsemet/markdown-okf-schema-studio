/**
 * A block's line stays right after a comment change and a patch (CR-654), played in a real window with
 * the real Studio: a comment created or deleted is taken by the page in place (no render), and the edit
 * after it must leave every block with the lines a freshly loaded preview gives it. A stale record of the
 * blocks the page keeps for the patch would leave a block at a wrong `data-line`, and an edit of that
 * block would then write at the wrong line.
 *
 * The document is long (120 sections: more than 16,384 characters and 120 lines, so it is rendered by
 * chunks), the comment is on a passage in the middle so the blocks below it change line, and blank runs
 * sit above and below it. Each sequence ends with the patched page compared with a preview freshly
 * opened on the same text, on every element that carries a line, a block or a tab identifier, and
 * records the path the patch took (a delta, or the whole content) from the messages the page received.
 * The sequences are played with edit mode off and on (blank-line blocks and insertion bars).
 */
import * as assert from "node:assert/strict";
import * as vscode from "vscode";
import type { Frame, Page } from "playwright-core";

import { documentOf, sections } from "../core/render/incrementalCorpus";
import {
  closeAllEditors,
  connectWorkbench,
  createFixture,
  htmlAssignmentCount,
  openSidePreview,
  setEditMode,
  setViewport,
  waitFor,
  waitForRender,
  withCurrentFrame,
} from "./realInput/harness";
import { disposeActivePreviewForTests, getActivePreviewForTests, sendPreviewMessageForTests } from "./extensionApi";

/** The sections that are followed by two more blank lines: a blank run (three blank lines in a row). */
const BLANK_RUN_AFTER = new Set([9, 39, 99]);

/**
 * The section 30 holds a plain paragraph after its own, in place of its code block: the thread block that
 * a comment on the paragraph writes then stands between two plain paragraphs, and the page takes the
 * deletion of that thread in place too (next to a code block it renders the text instead).
 */
const BASE = documentOf(sections(120).map((part, index) => {
  const plain = index === 29 ? part.replace(/```ts[\s\S]*?```\n/u, "A paragraph after the commented one.\n") : part;
  return BLANK_RUN_AFTER.has(index) ? `${plain}\n\n` : plain;
}));

/** The text with a block above and a block below the shifted ones changed. */
const edited = (text: string, last: number): string => text
  .replace("Body paragraph 3 with", "Body paragraph 3 edited with")
  .replace(`Body paragraph ${last} with`, `Body paragraph ${last} edited with`);

/** What the page received from the host: the content patches (by delta, or whole) and the thread changes. */
type Heard = "delta" | "full" | "thread" | "source";

async function listen(page: Page): Promise<void> {
  await withCurrentFrame(page, (frame) => frame.evaluate(() => {
    const scope = window as unknown as { __staleSeen?: string[]; __staleAlive?: boolean };
    if (scope.__staleSeen !== undefined) return;
    const seen: string[] = [];
    scope.__staleSeen = seen;
    scope.__staleAlive = true;
    window.addEventListener("message", (event) => {
      const data = event.data as { type?: string; delta?: unknown } | null;
      if (data?.type === "previewContentPatch") seen.push(data.delta !== undefined ? "delta" : "full");
      if (data?.type === "previewThreadChange") seen.push("thread");
      if (data?.type === "previewSourceText") seen.push("source");
    });
  }));
}

const heardBy = (page: Page): Promise<Heard[] | undefined> =>
  withCurrentFrame(page, (frame) => frame.evaluate(() => {
    const scope = window as unknown as { __staleSeen?: string[]; __staleAlive?: boolean };
    return scope.__staleAlive === true ? [...scope.__staleSeen!] as Heard[] : undefined;
  }));

/** Waits until the page has heard `count` thread changes and the host knows it took the last one, or `count` content patches. */
async function heardCount(page: Page, kind: "thread" | "patch", count: number): Promise<Heard[]> {
  let heard: Heard[] | undefined;
  await waitFor(`the page to hear ${count} ${kind} message(s)`, async () => {
    heard = await heardBy(page);
    assert.ok(heard, "the page kept its document: its listener is alive (the frame did not load a new document)");
    if (kind === "patch") return heard.filter((one) => one === "delta" || one === "full").length >= count;
    // The host posts the source text once the page answered that it applied the thread change: the host
    // takes a change that comes before that answer for another change, and renders it.
    const at = heard.flatMap((one, index) => one === "thread" ? [index] : [])[count - 1];
    return at !== undefined && heard.slice(at).includes("source");
  }, 20_000).catch((error: unknown) => {
    const preview = getActivePreviewForTests();
    throw new Error(`${String(error)} Heard: ${JSON.stringify(heard)}; thread change fallbacks: ${preview?.threadChangeFallbacks}, content patches: ${preview?.contentPatches}.`);
  });
  return heard!;
}

/** One line per element that carries a line, a block or a tab identifier, in document order. */
function lineStateOf(page: Page): Promise<string[]> {
  return withCurrentFrame(page, (frame: Frame) => frame.evaluate(() => {
    const root = document.querySelector("#sphinx-myst-preview-content")!;
    const lines: string[] = [];
    const walk = (parent: Element, path: string): void => {
      Array.from(parent.children).forEach((element, index) => {
        const here = `${path}/${index}`;
        const attributes = Array.from(element.attributes)
          .filter((attribute) => /line|block/iu.test(attribute.name)
            || (/^(input|label)$/iu.test(element.tagName) && /^(id|for)$/u.test(attribute.name)))
          .map((attribute) => `${attribute.name}=${attribute.value}`);
        const topLevel = parent === root;
        if (topLevel || attributes.length > 0) {
          lines.push(`${here} <${element.tagName.toLowerCase()}${topLevel ? ` class="${element.getAttribute("class") ?? ""}"` : ""}> ${attributes.join(" ")}`);
        }
        walk(element, here);
      });
    };
    walk(root, "");
    return lines;
  }));
}

/** The first difference between two states, named by the element, or undefined. */
function differenceOf(shown: readonly string[], loaded: readonly string[]): string | undefined {
  for (let at = 0; at < Math.max(shown.length, loaded.length); at += 1) {
    if (shown[at] !== loaded[at]) return `#${at}: the patched page has "${shown[at]}", a loaded page has "${loaded[at]}" (${shown.length} and ${loaded.length} elements)`;
  }
  return undefined;
}

/** The state of the page once it stops changing (a patch may still be settling when its message was heard). */
async function settledState(page: Page): Promise<string[]> {
  let last = await lineStateOf(page);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
    const now = await lineStateOf(page);
    if (differenceOf(now, last) === undefined) return now;
    last = now;
  }
  return last;
}

const lineOf = (text: string, needle: string): number => text.split("\n").findIndex((line) => line.includes(needle)) + 1;

/** A create message for the passage "enough words" of the paragraph 30, inside its line. */
function selectionOf(document: vscode.TextDocument) {
  const text = "Body paragraph 30 with a link 30 and enough words so chunked rendering activates cleanly.";
  const line = lineOf(document.getText(), "Body paragraph 30 with");
  assert.ok(line > 0, "the document holds the passage to comment");
  return {
    kind: "range",
    start: { line, endLine: line, text, offset: text.indexOf("enough words") },
    end: { line, endLine: line, text, offset: text.indexOf("enough words") + "enough words".length },
  };
}

async function settled(document: vscode.TextDocument): Promise<void> {
  await waitFor("the preview to show the current document", () => {
    const now = getActivePreviewForTests();
    return now?.documentUri === document.uri.toString() && now.phase === "ready"
      && now.documentVersion === document.version && now.shownRequestId === now.requestId;
  }, 20_000);
}

/** Sends one comment message once the preview is current. */
async function act(document: vscode.TextDocument, type: string, fields: Record<string, unknown>): Promise<void> {
  await settled(document);
  const now = getActivePreviewForTests()!;
  await sendPreviewMessageForTests({ type, documentId: now.documentUri, revision: now.documentVersion, requestId: now.requestId, ...fields });
  const outcome = getActivePreviewForTests()!.comments.result!;
  assert.equal(outcome.ok, true, `${type}: ${outcome.reason ?? ""}`);
}

async function replaceWith(document: vscode.TextDocument, text: string): Promise<void> {
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), text);
  assert.equal(await vscode.workspace.applyEdit(edit), true);
}

async function previewReady(document: vscode.TextDocument): Promise<void> {
  await waitFor("the preview to be ready", () => {
    const preview = getActivePreviewForTests();
    return preview?.documentUri === document.uri.toString() && preview.phase === "ready" && preview.webviewReady
      && preview.documentVersion === document.version;
  }, 30_000);
}

interface Sequence {
  name: string;
  editMode: boolean;
  /** What the reader does after the comment, and the text it leaves: the text of the edit. */
  after: "revert" | "delete";
  /** The last paragraph the edit changes: 110 (a delta when the host's record still has the cuts of the text) or 118 (the last chunk too). */
  last: 110 | 118;
  /** The path the edit takes, which the chunk cuts decide: a delta, or the whole content. */
  path: "delta" | "full";
}

const SEQUENCES: Sequence[] = [
  { name: "1: a comment, then an edit that brings the blocks back to their former lines", editMode: false, after: "revert", last: 110, path: "delta" },
  { name: "2: a comment, then the same edit with the last chunk changed too (the whole content)", editMode: false, after: "revert", last: 118, path: "full" },
  { name: "3: a comment deleted, then an edit that brings the thread and the blocks back", editMode: false, after: "delete", last: 110, path: "full" },
  { name: "4a: sequence 1 with edit mode on, blank lines and insertion bars", editMode: true, after: "revert", last: 110, path: "delta" },
  { name: "4b: sequence 3 with edit mode on, blank lines and insertion bars", editMode: true, after: "delete", last: 110, path: "full" },
  { name: "4c: sequence 2 with edit mode on, blank lines and insertion bars", editMode: true, after: "revert", last: 118, path: "full" },
];

async function play(page: Page, sequence: Sequence, report: string[]): Promise<void> {
  const fixture = createFixture("stale-record", { "doc.md": BASE });
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.comments");
  const originalAuthor = settings.inspect<string>("authorName")?.globalValue;
  try {
    await settings.update("authorName", "Ada Reviewer", vscode.ConfigurationTarget.Global);
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(fixture.path("doc.md")));
    try {
      await openSidePreview(document);
      await previewReady(document);
      if (sequence.editMode) await setEditMode(page, true);
      await listen(page);
      const assignments = htmlAssignmentCount();

      await act(document, "previewCommentCreate", { selection: selectionOf(document), body: "A note." });
      await heardCount(page, "thread", 1);
      const withThread = document.getText();
      assert.notEqual(withThread, BASE, "the comment was written into the document");

      let after: string;
      if (sequence.after === "delete") {
        const id = /<!-- COMMENT:([A-Za-z0-9_-]+):thread/u.exec(withThread)![1]!;
        await act(document, "previewCommentDelete", { threadId: id });
        await heardCount(page, "thread", 2);
        assert.equal(document.getText(), BASE, "deleting the only thread gives the text back");
        after = edited(withThread, sequence.last);
      } else {
        after = edited(BASE, sequence.last);
      }
      assert.equal(getActivePreviewForTests()!.threadChangeFallbacks, 0, "the page took every thread change in place");

      const before = (await heardBy(page))!.filter((one) => one === "delta" || one === "full").length;
      await replaceWith(document, after);
      await waitForRender(document);
      const heard = await heardCount(page, "patch", before + 1);
      const path = heard.filter((one) => one === "delta" || one === "full").at(-1)!;
      assert.equal(path, sequence.path, `${sequence.name}: the edit takes the ${sequence.path} path`);
      assert.equal(getActivePreviewForTests()!.threadChangeFallbacks, 0, "no thread change fell back to a document load");
      assert.equal(htmlAssignmentCount(), assignments, "the frame never loaded a new document");
      const shown = await settledState(page);

      // A block below the comment says the line it has in the text.
      const line = lineOf(after, "Body paragraph 60 with");
      const says = await withCurrentFrame(page, (frame) => frame.locator("p:has-text('Body paragraph 60 with')").first().getAttribute("data-line"));
      assert.equal(says, String(line), `${sequence.name}: the block says the line it has in the text`);

      // A preview opened on the same text now: what the patched page must equal.
      disposeActivePreviewForTests();
      await openSidePreview(document);
      await previewReady(document);
      if (sequence.editMode) await setEditMode(page, true);
      const loaded = await settledState(page);
      const difference = differenceOf(shown, loaded);
      report.push(`${sequence.name}: path ${path}, ${shown.length} elements compared, ${difference === undefined ? "equal to a loaded page" : "DIFFERENT"}`);
      assert.equal(difference, undefined, `${sequence.name} (path ${path}): the patched page is not the loaded page: ${difference}`);
    } finally {
      if (sequence.editMode) await setEditMode(page, false);
      await closeAllEditors();
    }
  } finally {
    await settings.update("authorName", originalAuthor, vscode.ConfigurationTarget.Global);
    fixture.dispose();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S16
/**
 * The sequences of CR-654 in the trusted window: for each, the patched page holds the line attributes,
 * block attributes and tab identifiers of a page freshly loaded on the same text.
 */
export async function run(): Promise<void> {
  assert.equal(vscode.workspace.isTrusted, true);
  const { browser, page } = await connectWorkbench();
  try {
    await setViewport(page, { width: 1400, height: 900 });
    const report: string[] = [];
    try {
      for (const sequence of SEQUENCES) await play(page, sequence, report);
    } finally {
      console.log(`stale-record-after-thread-change:\n${report.join("\n")}`);
    }
  } finally {
    await browser.close();
  }
}
