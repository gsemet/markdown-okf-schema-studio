/**
 * Real-window check of the comment a reviewer is writing while the document changes (CR 671). A
 * REAL VS Code window opens a document beside its preview; every comment is typed and saved in the
 * webview, and another program writes the file on disk:
 *
 * - elsewhere in the document: Save writes the comment on its passage;
 * - on the commented passage: Save is a conflict, "Select again" moves the text to a new passage;
 * - Refresh while a comment, then a reply, is typed, on a full page load: the text is still there;
 * - the thread of a typed reply is removed: the popover keeps the text, "Select again" takes it;
 * - the comments file is read-only: a delete is refused with that reason.
 *
 * The log holds the changes VS Code reported for the reload of an outside write.
 *
 * `STUDIO_COMMENT_DRAFT_SHOTS=<folder>` also writes `refused-box.png`, `box-again.png` and
 * `thread-gone.png`, in the dark theme, cropped to the preview.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Page } from "playwright-core";
import * as vscode from "vscode";

import { getActivePreviewForTests } from "./extensionApi";
import {
  closeAllEditors,
  connectWorkbench,
  createFixture,
  findCurrentFrame,
  htmlAssignmentCount,
  openSidePreview,
  setViewport,
  waitFor,
  withCurrentFrame,
} from "./realInput/harness";

const TEXT = "# Notes\n\nThe first paragraph.\n\nThe second paragraph.\n\nThe third paragraph.\n\nThe last paragraph.\n";

const BOX = "[data-okf-comment-compose]";
const INPUT = "[data-okf-comment-compose-input]";
const SAVE = "[data-okf-comment-compose-save]";
const POPOVER = "[data-okf-comment-popover]";
const REPLY = "[data-okf-comment-reply-input]";
const SELECT_AGAIN = "[data-okf-comment-select-again]";
const ALERT = "[data-okf-comment-error]";

const CHANGED = "This passage changed while you were writing. Your text is kept.";
const REMOVED = "This thread was removed. Your reply was not sent.";
const READ_ONLY = "Could not delete the thread: the comments file is read-only";

const highlightOf = (id: string): string => `mark[data-okf-comment-thread="${id}"]`;

interface Window {
  page: Page;
  document: vscode.TextDocument;
  file: string;
  shots: string | undefined;
}

/** The preview shows the current text of `document`. */
async function settled(document: vscode.TextDocument): Promise<void> {
  await waitFor("the preview to show the current document", () => {
    const now = getActivePreviewForTests();
    return now?.documentUri === document.uri.toString() && now.phase === "ready" && now.webviewReady
      && now.documentVersion === document.version && now.shownRequestId === now.requestId;
  }, 30_000);
}

const count = (page: Page, selector: string): Promise<number> =>
  withCurrentFrame(page, (frame) => frame.locator(selector).count());

const click = (page: Page, selector: string): Promise<void> =>
  withCurrentFrame(page, (frame) => frame.locator(selector).first().click());

const textOf = (page: Page, selector: string): Promise<string> =>
  withCurrentFrame(page, async (frame) => (await frame.locator(selector).first().textContent()) ?? "");

async function shows(page: Page, what: string, selector: string, wanted = 1): Promise<void> {
  await waitFor(what, async () => await count(page, selector) === wanted, 30_000);
}

async function holds(page: Page, selector: string, value: string): Promise<void> {
  await waitFor(`${selector} to hold "${value}"`, () => withCurrentFrame(page, async (frame) =>
    await frame.locator(selector).count() === 1 && await frame.locator(selector).inputValue() === value), 30_000);
}

/** Selects `word` in the paragraph that holds it, as a drag does. */
async function select(page: Page, word: string): Promise<void> {
  await withCurrentFrame(page, (frame) => frame.locator("p", { hasText: word }).first().evaluate((paragraph, wanted) => {
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = (node.textContent ?? "").indexOf(wanted);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + wanted.length);
      const selection = getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    throw new Error(`no text node holds ${wanted}`);
  }, word));
}

/** Selects `word`, opens the box with the Comment button and types `body`. */
async function writeComment(page: Page, word: string, body: string): Promise<void> {
  await select(page, word);
  await click(page, "[data-okf-comment-create]");
  await shows(page, "the comment box", BOX);
  if (body !== "") await page.keyboard.type(body);
}

/**
 * Another program writes the file: waits for VS Code to reload the document and for the preview to
 * show it. Returns the change events VS Code reported for the reload.
 */
async function writeOutside(window: Window, from: string, to: string): Promise<object[]> {
  const { document, file } = window;
  const changes: object[] = [];
  const recording = vscode.workspace.onDidChangeTextDocument((event) => {
    if (event.document !== document || event.contentChanges.length === 0) return;
    changes.push({
      reason: event.reason ?? null,
      dirty: event.document.isDirty,
      changes: event.contentChanges.map((change) => ({
        from: [change.range.start.line, change.range.start.character],
        to: [change.range.end.line, change.range.end.character],
        replaced: change.rangeLength,
        inserted: change.text.length,
      })),
    });
  });
  try {
    const now = fs.readFileSync(file, "utf8");
    assert.ok(now.includes(from), `the file holds "${from}"`);
    fs.writeFileSync(file, now.replace(from, () => to));
    await waitFor("VS Code to reload the document", () => document.getText() === fs.readFileSync(file, "utf8"), 30_000);
    await settled(document);
  } finally {
    recording.dispose();
  }
  return changes;
}

const threadOf = (document: vscode.TextDocument, body: string): string | undefined =>
  [...document.getText().matchAll(/<!-- COMMENT:([A-Za-z0-9_-]+):thread[^\n]*\n([\s\S]*?)-->/gu)]
    .find((block) => block[2]!.includes(body))?.[1];

/** The thread of `body` is in the document, on `word`; the document is then saved. */
async function written(window: Window, word: string, body: string): Promise<string> {
  const { page, document } = window;
  await waitFor(`the comment "${body}" to be written`, () => threadOf(document, body) !== undefined, 30_000);
  const id = threadOf(document, body)!;
  assert.ok(document.getText().includes(`<!-- COMMENT:${id}:start -->${word}<!-- COMMENT:${id}:end -->`),
    `the markers surround "${word}": ${document.getText()}`);
  await shows(page, "the box to close", BOX, 0);
  await settled(document);
  assert.equal(await document.save(), true);
  return id;
}

async function shoot(window: Window, name: string, selector: string): Promise<void> {
  if (window.shots === undefined) return;
  fs.mkdirSync(window.shots, { recursive: true });
  const clip = await withCurrentFrame(window.page, async (frame) => {
    const shown = await frame.locator(selector).first().boundingBox();
    const preview = await (await frame.frameElement()).boundingBox();
    if (!shown || !preview) throw new Error(`no box for ${selector}`);
    const x = Math.max(preview.x, shown.x - 120);
    const y = Math.max(preview.y, shown.y - 140);
    return {
      x, y,
      width: Math.min(preview.x + preview.width, shown.x + shown.width + 120) - x,
      height: Math.min(preview.y + preview.height, shown.y + shown.height + 60) - y,
    };
  });
  await window.page.screenshot({ path: path.join(window.shots, `${name}.png`), clip });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S1
/** The reported sequence: another program writes elsewhere while the comment is typed. */
async function outsideWriteThenSave(window: Window): Promise<void> {
  const { page, document } = window;
  await writeComment(page, "second", "Is this right?");
  const changes = await writeOutside(window, "The first paragraph.", "The first paragraph, rewritten by an agent.");
  console.log(`CHANGE EVENTS of the outside write: ${JSON.stringify(changes)}`);
  assert.ok(changes.length > 0, "VS Code reports the reload as a change of the document");
  await holds(page, INPUT, "Is this right?");
  await click(page, SAVE);
  await written(window, "second", "Is this right?");
  assert.ok(document.getText().includes("rewritten by an agent."), "the outside write is kept");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S1
/** The passage itself changes: a conflict, then the same text on a passage selected again. */
async function conflictThenSelectAgain(window: Window): Promise<void> {
  const { page, document } = window;
  await writeComment(page, "third", "About the third");
  const changes = await writeOutside(window, "The third paragraph.", "The 3rd paragraph, changed.");
  console.log(`CHANGE EVENTS of the write on the commented passage: ${JSON.stringify(changes)}`);
  const before = document.getText();
  await click(page, SAVE);
  await shows(page, "Select again", `${BOX} ${SELECT_AGAIN}`);
  assert.equal(await textOf(page, `${BOX} ${ALERT}`), CHANGED);
  assert.equal(await count(page, SAVE), 0, "Select again takes the place of Save");
  await holds(page, INPUT, "About the third");
  assert.equal(document.getText(), before, "a conflict writes nothing");
  await shoot(window, "refused-box", BOX);
  await click(page, `${BOX} ${SELECT_AGAIN}`);
  await shows(page, "the box to fold", BOX, 0);
  await writeComment(page, "changed", "");
  await holds(page, INPUT, "About the third");
  await shoot(window, "box-again", BOX);
  await click(page, SAVE);
  await written(window, "changed", "About the third");
}

/** Refresh reloads the whole page (incremental updates off). */
async function reloadPage(window: Window, press: () => Thenable<unknown>): Promise<void> {
  const before = htmlAssignmentCount();
  await press();
  await waitFor("the page to be loaded again", () => htmlAssignmentCount() > before, 30_000);
  await settled(window.document);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
/** Refresh while a comment, then a reply, is typed: the box and the popover open again with the text. */
async function refreshKeepsText(window: Window, threadId: string): Promise<void> {
  const { page, document } = window;
  const settings = vscode.workspace.getConfiguration("markdownOkfSchemaStudio.preview");
  const original = settings.inspect<boolean>("incrementalUpdates")?.globalValue;
  try {
    await settings.update("incrementalUpdates", false, vscode.ConfigurationTarget.Global);
    await settled(document);
    await writeComment(page, "last", "Typed before Refresh");
    await reloadPage(window, () => vscode.commands.executeCommand("markdown-okf-schema-studio.refreshPreview"));
    await shows(page, "the box after the reload", BOX);
    await holds(page, INPUT, "Typed before Refresh");
    await click(page, SAVE);
    await written(window, "last", "Typed before Refresh");

    await click(page, highlightOf(threadId));
    await shows(page, "the popover", POPOVER);
    await click(page, `${POPOVER} ${REPLY}`);
    await page.keyboard.type("Reply typed before Refresh");
    await reloadPage(window, () => click(page, "[data-sphinx-preview-refresh]"));
    await shows(page, "the popover after the reload", POPOVER);
    await holds(page, `${POPOVER} ${REPLY}`, "Reply typed before Refresh");
    await click(page, `${POPOVER} [data-okf-comment-reply-send]`);
    await waitFor("the reply to be written", () => threadOf(document, "Reply typed before Refresh") === threadId, 30_000);
    await settled(document);
    assert.equal(await document.save(), true);
  } finally {
    await settings.update("incrementalUpdates", original, vscode.ConfigurationTarget.Global);
    await settled(document);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S3
/** The thread of a typed reply is removed by another program. */
async function threadGone(window: Window, threadId: string): Promise<void> {
  const { page, document } = window;
  if (await count(page, POPOVER) === 0) await click(page, highlightOf(threadId));
  await shows(page, "the popover", POPOVER);
  await click(page, `${POPOVER} ${REPLY}`);
  await page.keyboard.type("A reply to a thread that goes");
  const text = fs.readFileSync(window.file, "utf8");
  const without = text
    .replace(new RegExp(`<!-- COMMENT:${threadId}:thread[\\s\\S]*?-->\\r?\\n?`, "u"), "")
    .replace(new RegExp(`<!-- COMMENT:${threadId}:(?:start|end) -->`, "gu"), "");
  await writeOutside(window, text, without);
  await shows(page, "Select again in the popover", `${POPOVER} ${SELECT_AGAIN}`);
  assert.equal(await textOf(page, `${POPOVER} ${ALERT}`), REMOVED);
  await holds(page, `${POPOVER} ${REPLY}`, "A reply to a thread that goes");
  await shoot(window, "thread-gone", POPOVER);
  await click(page, `${POPOVER} ${SELECT_AGAIN}`);
  await shows(page, "the popover to close", POPOVER, 0);
  await writeComment(page, "first", "");
  await holds(page, INPUT, "A reply to a thread that goes");
  await click(page, SAVE);
  await written(window, "first", "A reply to a thread that goes");
  assert.equal(threadOf(document, "Is this right?"), undefined);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-048#S9
/** A comments file that may not be written: the delete of its thread says so. */
async function readOnlyCommentsFile(window: Window): Promise<void> {
  const { page, document, file } = window;
  const sidecar = path.join(path.dirname(file), "notes.comments.json");
  const folder = path.dirname(file);
  const id = "t_000000d1";
  const line = document.getText().split(/\r?\n/u).findIndex((entry) => entry.startsWith("The second")) + 1;
  const written = `${JSON.stringify({ version: 1, document: "notes.md", threads: [{
    id,
    anchor: { line, endLine: line, quote: "paragraph", prefix: "The second ", suffix: "." },
    resolved: false,
    createdAt: "2026-01-02T03:04:05.000Z",
    comments: [{ id: "c_000000d1", author: "Lin", createdAt: "2026-01-02T03:04:05.000Z", body: "From the file" }],
  }] }, null, 2)}\n`;
  fs.writeFileSync(sidecar, written);
  await waitFor("the thread of the comments file", () =>
    getActivePreviewForTests()?.comments.last?.some((thread) => thread.id === id) === true, 30_000);
  try {
    fs.chmodSync(sidecar, 0o444);
    fs.chmodSync(folder, 0o555);
    // A write goes through a temporary file renamed onto the comments file: it must really fail here.
    const probe = path.join(folder, "probe.tmp");
    assert.throws(() => {
      fs.writeFileSync(probe, written);
      fs.renameSync(probe, sidecar);
    }, "the comments file can still be replaced");
    fs.rmSync(probe, { force: true });
    await click(page, highlightOf(id));
    await shows(page, "the popover of the file thread", POPOVER);
    await click(page, `${POPOVER} [data-okf-comment-delete]`);
    await click(page, `${POPOVER} [data-okf-comment-delete-yes]`);
    await waitFor("the delete to be refused", () => {
      const result = getActivePreviewForTests()?.comments.result;
      return result?.kind === "delete" && !result.ok;
    }, 30_000);
    assert.equal(getActivePreviewForTests()?.comments.result?.reason, "the comments file is read-only");
    await waitFor("the warning of VS Code", async () =>
      await page.locator(".notification-list-item-message", { hasText: READ_ONLY }).count() > 0, 30_000);
    assert.equal(fs.readFileSync(sidecar, "utf8"), written);
  } finally {
    fs.chmodSync(folder, 0o755);
    fs.chmodSync(sidecar, 0o644);
  }
}

async function scenarioCommentDraft(page: Page): Promise<void> {
  const workbench = vscode.workspace.getConfiguration("workbench");
  const originalTheme = workbench.inspect<string>("colorTheme")?.globalValue;
  const shots = process.env.STUDIO_COMMENT_DRAFT_SHOTS;
  const fixture = createFixture("realinput-comment-draft", { "notes.md": TEXT });
  try {
    await workbench.update("colorTheme", "Default Dark Modern", vscode.ConfigurationTarget.Global);
    const file = fixture.path("notes.md");
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    try {
      await openSidePreview(document);
      await settled(document);
      await waitFor("the dark theme in the webview", async () => {
        const frame = await findCurrentFrame(page);
        return frame !== undefined
          && await frame.locator("body").evaluate((body) => body.classList.contains("vscode-dark"));
      });
      const window: Window = { page, document, file, shots };
      await outsideWriteThenSave(window);
      const threadId = threadOf(document, "Is this right?")!;
      await conflictThenSelectAgain(window);
      await refreshKeepsText(window, threadId);
      await threadGone(window, threadId);
      await readOnlyCommentsFile(window);
    } finally {
      await closeAllEditors();
    }
  } finally {
    fixture.dispose();
    await workbench.update("colorTheme", originalTheme, vscode.ConfigurationTarget.Global);
  }
}

/** Suite entry: the scenario in the window the trusted suite runs in. */
export async function run(): Promise<void> {
  const { browser, page } = await connectWorkbench();
  try {
    await setViewport(page, { width: 1400, height: 900 });
    await scenarioCommentDraft(page);
  } finally {
    await browser.close();
  }
}
