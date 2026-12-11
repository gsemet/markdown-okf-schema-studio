/**
 * The messages a Studio host and its page exchange besides the VS Code ones (CR 596): the mode, a
 * notice, a confirmation, a file picker, a key the page does not handle and an image that did not
 * load. Each has a validator on the receiving side; what it refuses is never routed.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import type { PageIdentity } from "../../../src/core/protocol/envelope";
import { createHostMessageFilter } from "../../../src/core/protocol/hostToPage";
import { isPageToHostMessage } from "../../../src/core/protocol/pageToHost";
import { HIDDEN_CONTROL_BUTTONS, HIDDEN_CONTROLS, isHiddenControlList, isStudioMode, STUDIO_MODES } from "../../../src/core/protocol/studioMode";

const filter = createHostMessageFilter();
const page: PageIdentity = { documentId: "file:///doc.md", revision: 7, requestId: 11 };
const hostMessage = (type: string, extra: Record<string, unknown>): Record<string, unknown> => ({ type, ...page, ...extra });
const pageMessage = (type: string, extra: Record<string, unknown>): Record<string, unknown> => ({ type, ...page, ...extra });

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S4
test("previewMode names one of the three modes and survives a render change", () => {
  for (const mode of STUDIO_MODES) assert.equal(filter.accepts(hostMessage("previewMode", { mode }), page), true, mode);
  for (const mode of ["", "admin", undefined, 1, null, "READWRITE"]) {
    assert.equal(filter.accepts(hostMessage("previewMode", { mode }), page), false, String(mode));
  }
  assert.equal(filter.accepts(hostMessage("previewMode", { mode: "limited" }), { ...page, revision: 8 }), true,
    "the mode belongs to the document: a newer render still takes it");
  assert.equal(isStudioMode("limited"), true);
  assert.equal(isStudioMode("Limited"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-099#S1
test("a notice, a confirmation and a picker listing of the host pass their rule", () => {
  assert.equal(filter.accepts(hostMessage("previewNotice", { noticeId: "n", severity: "error", message: "Failed." }), page), true);
  assert.equal(filter.accepts(hostMessage("previewNotice", {
    noticeId: "n", severity: "warning", message: "Failed.", actions: ["Retry", "Copy text"],
  }), page), true);
  assert.equal(filter.accepts(hostMessage("previewConfirm", { confirmId: "c", message: "Discard?", confirmLabel: "Discard" }), page), true);
  assert.equal(filter.accepts(hostMessage("previewPickerListing", {
    pickerId: "p", folder: "", entries: [{ name: "docs", path: "docs", kind: "folder" }],
  }), page), true);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-099#S2
test("a malformed notice, confirmation or picker listing of the host is refused", () => {
  const notice = { noticeId: "n", severity: "error", message: "Failed." };
  for (const patch of [
    { noticeId: "" }, { noticeId: undefined }, { noticeId: "x".repeat(101) }, { severity: "fatal" }, { message: 5 },
    { message: "x".repeat(4001) }, { actions: "Retry" }, { actions: [""] }, { actions: [5] },
    { actions: Array(9).fill("Retry") }, { actions: ["x".repeat(101)] },
  ]) {
    assert.equal(filter.accepts(hostMessage("previewNotice", { ...notice, ...patch }), page), false, JSON.stringify(patch).slice(0, 50));
  }
  const confirm = { confirmId: "c", message: "Discard?", confirmLabel: "Discard" };
  for (const patch of [{ confirmId: "" }, { message: undefined }, { confirmLabel: "" }, { confirmLabel: 5 }]) {
    assert.equal(filter.accepts(hostMessage("previewConfirm", { ...confirm, ...patch }), page), false, JSON.stringify(patch));
  }
  const entry = { name: "a.png", path: "a.png", kind: "file" };
  const listing = { pickerId: "p", folder: "", entries: [entry] };
  for (const patch of [
    { pickerId: "" }, { folder: 1 }, { entries: "a.png" }, { entries: [null] }, { entries: [{ ...entry, kind: "link" }] },
    { entries: [{ ...entry, path: undefined }] }, { entries: Array(5001).fill(entry) }, { truncated: "yes" },
    { canSearch: 1 }, { query: 5 }, { error: 5 },
  ]) {
    assert.equal(filter.accepts(hostMessage("previewPickerListing", { ...listing, ...patch }), page), false, JSON.stringify(patch).slice(0, 50));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-099#S1
test("a new address for an image passes only as an http, https or data address", () => {
  const ok = { src: "https://a.test/old.png", url: "https://a.test/new.png" };
  assert.equal(filter.accepts(hostMessage("previewAssetUrl", ok), page), true);
  assert.equal(filter.accepts(hostMessage("previewAssetUrl", { ...ok, url: "data:image/png;base64,AA" }), page), true);
  for (const patch of [{ url: "javascript:alert(1)" }, { url: "file:///etc/passwd" }, { url: "" }, { src: "" }, { url: 5 }, { src: undefined }]) {
    assert.equal(filter.accepts(hostMessage("previewAssetUrl", { ...ok, ...patch }), page), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-099#S3
test("the answers of the page to a notice, a confirmation and a picker, and its key and image reports, pass", () => {
  for (const message of [
    pageMessage("previewNoticeAnswer", { noticeId: "n" }),
    pageMessage("previewNoticeAnswer", { noticeId: "n", action: "Retry" }),
    pageMessage("previewConfirmAnswer", { confirmId: "c", confirmed: false }),
    pageMessage("previewPickerBrowse", { pickerId: "p", folder: "docs" }),
    pageMessage("previewPickerBrowse", { pickerId: "p", folder: "", query: "logo" }),
    pageMessage("previewPickerChoice", { pickerId: "p" }),
    pageMessage("previewPickerChoice", { pickerId: "p", path: "docs/a.png" }),
    pageMessage("previewKeyDown", { key: "s", code: "KeyS", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    pageMessage("previewAssetFailed", { src: "images/a.png" }),
  ]) {
    assert.equal(isPageToHostMessage(message), true, String(message.type));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-099#S4
test("a malformed answer, key report or image report of the page is refused", () => {
  const keys = { key: "s", code: "KeyS", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false };
  const refused: Array<[string, Record<string, unknown>]> = [
    ["previewNoticeAnswer", {}], ["previewNoticeAnswer", { noticeId: "" }], ["previewNoticeAnswer", { noticeId: "n", action: 5 }],
    ["previewNoticeAnswer", { noticeId: "n", action: "x".repeat(101) }],
    ["previewConfirmAnswer", { confirmId: "c" }], ["previewConfirmAnswer", { confirmId: "c", confirmed: "yes" }],
    ["previewConfirmAnswer", { confirmed: true }],
    ["previewPickerBrowse", { pickerId: "p" }], ["previewPickerBrowse", { pickerId: "p", folder: "x".repeat(4097) }],
    ["previewPickerBrowse", { folder: "" }], ["previewPickerBrowse", { pickerId: "p", folder: "", query: 5 }],
    ["previewPickerChoice", {}], ["previewPickerChoice", { pickerId: "p", path: "" }],
    ["previewPickerChoice", { pickerId: "p", path: 5 }],
    ["previewKeyDown", { ...keys, key: "" }], ["previewKeyDown", { ...keys, key: "x".repeat(51) }],
    ["previewKeyDown", { ...keys, code: undefined }], ["previewKeyDown", { ...keys, ctrlKey: 1 }],
    ["previewKeyDown", { ...keys, altKey: undefined }],
    ["previewAssetFailed", {}], ["previewAssetFailed", { src: "" }], ["previewAssetFailed", { src: "x".repeat(4097) }],
    ["previewAssetFailed", { src: 5 }],
  ];
  for (const [type, extra] of refused) {
    assert.equal(isPageToHostMessage(pageMessage(type, extra)), false, type + " " + JSON.stringify(extra).slice(0, 50));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S3
test("the hidden controls are a list of known, distinct names", () => {
  assert.equal(isHiddenControlList([]), true);
  assert.equal(isHiddenControlList([...HIDDEN_CONTROLS]), true);
  for (const value of [undefined, "export", [1], ["unknown"], ["export", "export"], [...HIDDEN_CONTROLS, "export"]]) {
    assert.equal(isHiddenControlList(value), false, JSON.stringify(value));
  }
});

/** The TypeScript files under `folder` of the repository. */
function sourcesUnder(folder: string): string[] {
  const root = path.resolve(__dirname, "../../../..", folder);
  return fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S3
test("open-as-text names an entry the page does not have: it is reserved for a host with no text editor", () => {
  // The page has no entry that puts a text editor in the place of the Studio (the VS Code host offers
  // it from its own commands), so there is no button to hide and nothing in the page that reads the name.
  assert.equal(HIDDEN_CONTROL_BUTTONS["open-as-text"], undefined);
  assert.ok(HIDDEN_CONTROLS.includes("open-as-text"), "a host may still name it, so that no such entry ever shows");
  const reading = sourcesUnder("src/page").filter((file) => /open-as-text/u.test(fs.readFileSync(file, "utf8")));
  assert.deepEqual(reading, []);
});
