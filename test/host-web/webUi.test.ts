/**
 * The UI port of the web host (CR 596): notices, questions and the file picker are messages to the
 * page, settled by its answers; the picker lists below the root only; the clipboard is the browser's.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { PageIdentity } from "../../src/core/protocol/envelope";
import type { PageToHostMessage } from "../../src/core/protocol/pageToHost";
import { EventSource } from "../../src/host-api/events";
import { createWebFiles } from "../../src/host-web/webFiles";
import { createWebUi } from "../../src/host-web/webUi";
import { fakeApp, settle, type FakeApp } from "./harness";

const IDENTITY: PageIdentity = { documentId: "file:///project/a.md", revision: 4, requestId: 2 };

function fixture(options: { app?: FakeApp; page?: boolean; deliver?: boolean; clipboard?: { read?: () => Promise<string>; write?: (text: string) => Promise<void> } } = {}) {
  const app = options.app ?? fakeApp();
  const answers = new EventSource<PageToHostMessage>();
  const posted: Array<Record<string, any>> = [];
  const ui = createWebUi({
    files: createWebFiles(app.files),
    identity: () => (options.page === false ? undefined : IDENTITY),
    post: (message) => { posted.push(message as Record<string, any>); return Promise.resolve(options.deliver !== false); },
    answers: answers.event,
    clipboard: { readText: options.clipboard?.read ?? (() => Promise.resolve("pasted")), writeText: options.clipboard?.write ?? (() => Promise.resolve()) },
  });
  const answer = (type: string, fields: Record<string, unknown>): void => answers.fire({ type, ...IDENTITY, ...fields } as unknown as PageToHostMessage);
  return { app, ui, posted, answer };
}

const lastOf = (posted: Array<Record<string, any>>, type: string): Record<string, any> => posted.filter((message) => message.type === type).pop()!;

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("a notice with actions is posted with a fresh id and resolves with the action that carries it", async () => {
  const { ui, posted, answer } = fixture();
  const first = ui.showWarning("Changed.", "Reload", "Keep");
  const second = ui.showWarning("Again.", "Reload");
  await settle(3);
  assert.deepEqual(posted.map((message) => [message.type, message.severity, message.message, message.actions, message.documentId, message.revision, message.requestId]), [
    ["previewNotice", "warning", "Changed.", ["Reload", "Keep"], IDENTITY.documentId, 4, 2],
    ["previewNotice", "warning", "Again.", ["Reload"], IDENTITY.documentId, 4, 2],
  ]);
  const [one, two] = posted.map((message) => message.noticeId as string);
  assert.notEqual(one, two);
  answer("previewNoticeAnswer", { noticeId: two, action: "Reload" });
  answer("previewNoticeAnswer", { noticeId: one });
  assert.equal(await second, "Reload");
  assert.equal(await first, undefined, "a notice closed with no action resolves with none");
  answer("previewNoticeAnswer", { noticeId: one, action: "Keep" });
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("a notice without actions resolves at once; with no page, or a page that did not get it, nothing waits", async () => {
  const shown = fixture();
  assert.equal(await shown.ui.showInformation("Hello"), undefined);
  assert.equal(await shown.ui.showError("Oops"), undefined);
  await settle(3);
  assert.deepEqual(shown.posted.map((message) => [message.severity, message.actions]), [["information", undefined], ["error", undefined]]);
  const none = fixture({ page: false });
  assert.equal(await none.ui.showWarning("Lost", "Reload"), undefined);
  assert.equal(await none.ui.confirm({ message: "Sure?", confirmLabel: "Yes" }), false);
  assert.equal(await none.ui.pickFile({ defaultDirectory: "/project", filters: {}, openLabel: "Open" }), undefined);
  assert.equal(none.posted.length, 0);
  const undelivered = fixture({ deliver: false });
  assert.equal(await undelivered.ui.showWarning("Lost", "Reload"), undefined);
  assert.equal(await undelivered.ui.confirm({ message: "Sure?", confirmLabel: "Yes" }), false);
  assert.equal(await undelivered.ui.pickFile({ defaultDirectory: "/project", filters: {}, openLabel: "Open" }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("a question is posted with its label and detail and resolves with the answer that carries its id", async () => {
  const { ui, posted, answer } = fixture();
  const yes = ui.confirm({ message: "Replace?", detail: "Two blocks.", confirmLabel: "Replace" });
  const no = ui.confirm({ message: "Delete?", confirmLabel: "Delete" });
  await settle(3);
  const [first, second] = posted;
  assert.deepEqual([first!.type, first!.message, first!.confirmLabel], ["previewConfirm", "Replace?\nTwo blocks.", "Replace"]);
  assert.equal(second!.message, "Delete?");
  answer("previewConfirmAnswer", { confirmId: second!.confirmId, confirmed: false });
  answer("previewConfirmAnswer", { confirmId: first!.confirmId, confirmed: true });
  assert.equal(await yes, true);
  assert.equal(await no, false);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("the picker opens in the folder asked, or the root, lists folders first below the root, and resolves with the chosen file", async () => {
  const app = fakeApp({ "docs/b.md": "", "docs/a.md": "", "docs/z.png": "", "docs/sub/c.md": "", "docs/n.comments.json": "", "top.md": "" });
  const { ui, posted, answer } = fixture({ app });
  const picked = ui.pickFile({ defaultDirectory: "/project/docs", filters: { Markdown: ["md"] }, openLabel: "Open" });
  await settle(3);
  const listing = lastOf(posted, "previewPickerListing");
  assert.equal(listing.folder, "docs");
  assert.equal(listing.canSearch, false);
  assert.deepEqual(listing.entries, [
    { name: "sub", path: "docs/sub", kind: "folder" },
    { name: "a.md", path: "docs/a.md", kind: "file" },
    { name: "b.md", path: "docs/b.md", kind: "file" },
  ]);
  answer("previewPickerBrowse", { pickerId: listing.pickerId, folder: "docs/sub" });
  await settle(3);
  assert.deepEqual(lastOf(posted, "previewPickerListing").entries, [{ name: "c.md", path: "docs/sub/c.md", kind: "file" }]);
  answer("previewPickerChoice", { pickerId: listing.pickerId, path: "docs/sub/c.md" });
  assert.deepEqual(await picked, { path: "/project/docs/sub/c.md", local: true });
  const outside = ui.pickFile({ defaultDirectory: "/etc", filters: {}, openLabel: "Open" });
  await settle(3);
  assert.equal(lastOf(posted, "previewPickerListing").folder, "", "a folder outside the root is the root");
  answer("previewPickerChoice", { pickerId: lastOf(posted, "previewPickerListing").pickerId });
  assert.equal(await outside, undefined, "a choice with no path cancels");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("the picker lists nothing outside the root, and a choice outside the root, of a comment file or the wrong kind cancels", async () => {
  const app = fakeApp({ "a.md": "", "b.png": "" });
  const { ui, posted, answer } = fixture({ app });
  const picked = ui.pickFile({ defaultDirectory: "/project", filters: { Markdown: [".md"] }, openLabel: "Open" });
  await settle(3);
  const id = lastOf(posted, "previewPickerListing").pickerId as string;
  const before = app.calls.list.length;
  for (const folder of ["..", "/etc", "a/../..", "x.comments.json"]) {
    answer("previewPickerBrowse", { pickerId: id, folder });
    await settle(3);
    const message = lastOf(posted, "previewPickerListing");
    assert.deepEqual([message.folder, message.entries, typeof message.error], [folder, [], "string"], folder);
  }
  assert.equal(app.calls.list.length, before, "the application was not asked for them");
  for (const path of ["../x.md", "/etc/x.md", "b.png", "x.comments.json", ""]) {
    answer("previewPickerChoice", { pickerId: id, path });
    // The first refused choice ends the pick: the next ones find no picker.
    if (path === "../x.md") assert.equal(await picked, undefined, "a refused choice cancels");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("a search goes through the application's find when it has one, with a glob made of the typed name", async () => {
  const app = fakeApp({}, { find: (pattern) => pattern.includes("rea") ? ["docs/readme.md", "docs/read.png", "other/read[me].md"] : [] });
  const { ui, posted, answer } = fixture({ app });
  void ui.pickFile({ defaultDirectory: "/project", filters: { Markdown: ["md"] }, openLabel: "Open" });
  await settle(3);
  const first = lastOf(posted, "previewPickerListing");
  assert.equal(first.canSearch, true);
  answer("previewPickerBrowse", { pickerId: first.pickerId, folder: "", query: "r*e{a}" });
  await settle(3);
  const found = lastOf(posted, "previewPickerListing");
  assert.equal(found.query, "r*e{a}");
  assert.deepEqual(app.calls.find, [{ pattern: "**/*rea*", limit: 200 }], "the glob characters of the query are dropped");
  assert.deepEqual(found.entries.map((entry: { path: string }) => entry.path), ["docs/readme.md", "other/read[me].md"], "only the files of the filter");
  ui.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("a picker listing past its bound is truncated and says so", async () => {
  const many: Record<string, string> = {};
  for (let index = 0; index < 1100; index += 1) many[`f${String(index).padStart(4, "0")}.md`] = "";
  const { ui, posted } = fixture({ app: fakeApp(many) });
  void ui.pickFile({ defaultDirectory: "/project", filters: {}, openLabel: "Open" });
  await settle(3);
  const listing = lastOf(posted, "previewPickerListing");
  assert.equal(listing.entries.length, 1000);
  assert.equal(listing.truncated, true);
  ui.dispose();
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S8
test("disposing settles every waiting notice, question and pick, and later answers are ignored", async () => {
  const { ui, posted, answer } = fixture();
  const notice = ui.showWarning("W", "Go");
  const question = ui.confirm({ message: "Q", confirmLabel: "Yes" });
  const pick = ui.pickFile({ defaultDirectory: "/project", filters: {}, openLabel: "Open" });
  await settle(3);
  ui.dispose();
  assert.equal(await notice, undefined);
  assert.equal(await question, false);
  assert.equal(await pick, undefined);
  answer("previewConfirmAnswer", { confirmId: lastOf(posted, "previewConfirm").confirmId, confirmed: true });
  assert.equal(await ui.pickSaveFile({ defaultPath: "/project/a.html", filters: {}, saveLabel: "Save" } as never), undefined);
  await ui.showProblems();
  assert.equal(ui.setPreviewEditing(true), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S1
test("copy writes to the clipboard and paste reads from it", async () => {
  const written: string[] = [];
  const { ui } = fixture({ clipboard: { write: (text) => { written.push(text); return Promise.resolve(); }, read: () => Promise.resolve("from the clipboard") } });
  await ui.writeClipboard("# copied");
  assert.deepEqual(written, ["# copied"]);
  assert.equal(await ui.readClipboard(), "from the clipboard");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S2
test("a clipboard that refuses rejects the copy and the paste, and the browser's is used when none is given", async () => {
  const { ui } = fixture({ clipboard: { write: () => Promise.reject(new Error("denied")), read: () => Promise.reject(new Error("denied")) } });
  await assert.rejects(async () => ui.writeClipboard("x"), /denied/u);
  await assert.rejects(async () => ui.readClipboard(), /denied/u);
  const holder = globalThis as { navigator?: unknown };
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const browser: string[] = [];
  try {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: (text: string) => { browser.push(text); return Promise.resolve(); }, readText: () => Promise.resolve("b") } } });
    const own = createWebUi({ files: createWebFiles(fakeApp().files), identity: () => undefined, post: () => Promise.resolve(false), answers: new EventSource<PageToHostMessage>().event });
    await own.writeClipboard("w");
    assert.deepEqual(browser, ["w"]);
    assert.equal(await own.readClipboard(), "b");
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
    await assert.rejects(async () => own.writeClipboard("w"), /not available/u);
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete holder.navigator;
  }
});
