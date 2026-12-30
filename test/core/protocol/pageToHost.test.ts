import * as assert from "node:assert/strict";
import { test } from "node:test";

import { isBoundedString, isOneOf, isSourceLine } from "../../../src/core/protocol/envelope";
import {
  createMessageChecker as createPreviewMessageChecker,
  isPageToHostMessage as isRegisteredPreviewMessage,
} from "../../../src/core/protocol/pageToHost";

const check = createPreviewMessageChecker({ sample: (m) => m.text === "ok" });
const valid = { type: "sample", documentId: "doc", revision: 3, requestId: 7, text: "ok" };

test("accepts a valid registered message", () => {
  assert.equal(check(valid), true);
});

test("rejects missing or non-integer ids and oversize documentId", () => {
  assert.equal(check({ ...valid, documentId: undefined }), false);
  assert.equal(check({ ...valid, documentId: 1 }), false);
  assert.equal(check({ ...valid, documentId: "x".repeat(4097) }), false);
  assert.equal(check({ ...valid, documentId: "x".repeat(4096) }), true);
  assert.equal(check({ ...valid, revision: 1.5 }), false);
  assert.equal(check({ ...valid, revision: "3" }), false);
  assert.equal(check({ ...valid, requestId: undefined }), false);
  assert.equal(check({ ...valid, requestId: Number.NaN }), false);
  assert.equal(check({ ...valid, requestId: 2 ** 53 }), false);
});

test("rejects non-objects, unregistered and prototype-key types", () => {
  assert.equal(check(null), false);
  assert.equal(check("sample"), false);
  assert.equal(check({ ...valid, type: "other" }), false);
  for (const type of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
    assert.equal(check({ ...valid, type }), false, type);
  }
});

test("rejects a message the validator refuses", () => {
  assert.equal(check({ ...valid, text: "no" }), false);
});

test("the shipped registry rejects an unregistered type", () => {
  assert.equal(isRegisteredPreviewMessage(valid), false);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-018#S3
test("previewCopyText needs an edit id and a string; the 1 MB limit is the host's to answer", () => {
  const copy = { type: "previewCopyText", documentId: "doc", revision: 1, requestId: 1, editId: "e", text: "code", userGesture: true };
  assert.equal(isRegisteredPreviewMessage(copy), true);
  assert.equal(isRegisteredPreviewMessage({ ...copy, userGesture: undefined }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, userGesture: "yes" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, text: "" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...copy, text: "x".repeat(1_000_001) }), true);
  assert.equal(isRegisteredPreviewMessage({ ...copy, text: "x".repeat(20_000_001) }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, text: 5 }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, text: undefined }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, editId: undefined }), false);
  assert.equal(isRegisteredPreviewMessage({ ...copy, editId: "" }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-065#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-065#S2
test("previewExportHtml needs an edit id, a user gesture flag and a snapshot of the page shape", () => {
  const snapshot = { contentHtml: "<main></main>", rootAttributes: {}, tokens: {}, mathStyles: "", shownTabs: [0] };
  const request = { type: "previewExportHtml", documentId: "doc", revision: 1, requestId: 1, editId: "e", snapshot, userGesture: true };
  assert.equal(isRegisteredPreviewMessage(request), true);
  assert.equal(isRegisteredPreviewMessage({ ...request, userGesture: false }), true);
  assert.equal(isRegisteredPreviewMessage({ ...request, userGesture: "yes" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, editId: "" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, snapshot: undefined }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, snapshot: { ...snapshot, contentHtml: 4 } }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, snapshot: { ...snapshot, shownTabs: ["a"] } }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, snapshot: { ...snapshot, tokens: { a: 1 } } }), false);
  assert.equal(isRegisteredPreviewMessage({ ...request, snapshot: { ...snapshot, contentHtml: "x".repeat(50_000_001) } }), false);
});

test("field helpers respect their boundaries", () => {
  assert.equal(isBoundedString("abc", 3), true);
  assert.equal(isBoundedString("abcd", 3), false);
  assert.equal(isBoundedString(3, 3), false);
  assert.equal(isSourceLine(1), true);
  assert.equal(isSourceLine(0), false);
  assert.equal(isSourceLine(1.5), false);
  assert.equal(isSourceLine("1"), false);
  assert.equal(isOneOf("a", ["a", "b"] as const), true);
  assert.equal(isOneOf("c", ["a", "b"] as const), false);
  assert.equal(isOneOf(1, ["a", "b"] as const), false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S5
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S7
test("previewViewPreferenceChanged validates the value per preference", () => {
  const base = { type: "previewViewPreferenceChanged", documentId: "doc", revision: 1, requestId: 1 };
  const ok = (preference: unknown, value: unknown): boolean =>
    isRegisteredPreviewMessage({ ...base, preference, value });
  assert.equal(ok("zoom", 70), true);
  assert.equal(ok("zoom", 130), true);
  assert.equal(ok("zoom", 200), true);
  assert.equal(ok("zoom", 60), false);
  assert.equal(ok("zoom", 210), false);
  assert.equal(ok("zoom", 1.2), false);
  assert.equal(ok("zoom", "100"), false);
  assert.equal(ok("zoom", Number.NaN), false);
  assert.equal(ok("widthMode", "margin"), true);
  assert.equal(ok("widthMode", "auto"), true);
  assert.equal(ok("widthMode", "full"), true);
  assert.equal(ok("widthMode", "wide"), false);
  assert.equal(ok("toc", true), true);
  assert.equal(ok("toc", "yes"), false);
  assert.equal(ok("incomingChanges", false), true);
  assert.equal(ok("incomingChanges", 0), false);
  assert.equal(ok("comments", false), true);
  assert.equal(ok("comments", "no"), false);
  assert.equal(ok("toolbarCollapsed", true), true);
  assert.equal(ok("toolbarCollapsed", "yes"), false);
  assert.equal(ok("other", true), false);
  assert.equal(ok(undefined, true), false);
  assert.equal(ok("__proto__", true), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-053#S10
test("previewLink refuses a request that is not a string", () => {
  const base = { type: "previewLink", documentId: "doc", revision: 1, requestId: 1 };
  assert.equal(isRegisteredPreviewMessage({ ...base, request: "other.md" }), true);
  for (const request of [5, true, null, ["other.md"]]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, request }), false, JSON.stringify(request));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-054#S11
test("previewLinkDiscover accepts no request and as many and as long requests as the limits allow", () => {
  const base = { type: "previewLinkDiscover", documentId: "doc", revision: 1, requestId: 1 };
  assert.equal(isRegisteredPreviewMessage({ ...base, requests: Array.from({ length: 64 }, () => "x".repeat(4096)) }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, requests: [] }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-051#S8
test("previewHistoryGo accepts only back or forward", () => {
  const base = { type: "previewHistoryGo", documentId: "doc", revision: 1, requestId: 1 };
  assert.equal(isRegisteredPreviewMessage({ ...base, direction: "back" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, direction: "forward" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, direction: "up" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-072#S10
// @tests_req SwRS-MDOKFSTUDIO-WORK-027#S12
test("previewPaletteModeChanged accepts only strict, gfm, myst or full", () => {
  const base = { type: "previewPaletteModeChanged", documentId: "doc", revision: 1, requestId: 1 };
  for (const mode of ["strict", "gfm", "myst", "full"]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, mode }), true, mode);
  }
  assert.equal(isRegisteredPreviewMessage({ ...base, mode: "html" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, mode: "" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, mode: true }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-011#S5
// @tests_req SwRS-MDOKFSTUDIO-MYST-011#S6
// @tests_req SwRS-MDOKFSTUDIO-MYST-012#S6
test("previewLabelRename validates the line and both label names", () => {
  const rename = {
    type: "previewLabelRename", documentId: "doc", revision: 1, requestId: 1, editId: "e",
    line: 3, oldName: "old", newName: "new.name:1",
  };
  assert.equal(isRegisteredPreviewMessage(rename), true);
  assert.equal(isRegisteredPreviewMessage({ ...rename, newName: "x".repeat(100) }), true);
  // The edit id is optional: the validator does not check it.
  assert.equal(isRegisteredPreviewMessage({ ...rename, editId: undefined }), true);
  for (const patch of [
    { newName: "x".repeat(101) }, { newName: "" }, { newName: "a b" }, { newName: "a)=" },
    { oldName: "a b" }, { oldName: undefined }, { newName: 4 },
    { line: 0 }, { line: 1.5 }, { line: "3" }, { line: undefined },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...rename, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S9
test("previewDiagramTextEdit validates the lines, the element and a bounded text", () => {
  const target = {
    kind: "diagram", diagram: 1, element: "box", id: "A", text: "Alpha",
    start: { line: 1, column: 3 }, end: { line: 1, column: 8 },
  };
  const edit = {
    type: "previewDiagramTextEdit", documentId: "doc", revision: 1, requestId: 1, editId: "diagram-1",
    line: 3, endLine: 7, target, text: "New",
  };
  assert.equal(isRegisteredPreviewMessage(edit), true);
  // An empty text reaches the host, which answers why it is refused.
  assert.equal(isRegisteredPreviewMessage({ ...edit, text: "" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...edit, text: "x".repeat(2000) }), true);
  for (const patch of [
    { text: "x".repeat(2001) }, { text: undefined }, { text: 4 }, { editId: "" }, { editId: undefined },
    { line: 0 }, { endLine: 2 }, { endLine: undefined }, { target: undefined }, { target: { ...target, kind: "code" } },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...edit, ...patch }), false, JSON.stringify(patch).slice(0, 80));
  }
});

test("T30: the list and pick messages carry an edit id and no other payload", () => {
  for (const type of [
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-107#S5
    "previewListTargets",
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-108#S6
    "previewListCitations",
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-102#S4
    "previewPickDocument",
    // @tests_req SwRS-MDOKFSTUDIO-EDIT-109#S4
    "previewPickImage",
  ]) {
    const base = { type, documentId: "doc", revision: 1, requestId: 1, editId: "host-1" };
    assert.equal(isRegisteredPreviewMessage(base), true, type);
    assert.equal(isRegisteredPreviewMessage({ ...base, editId: "" }), false, type);
    assert.equal(isRegisteredPreviewMessage({ ...base, editId: "x".repeat(101) }), false, type);
    assert.equal(isRegisteredPreviewMessage({ ...base, editId: undefined }), false, type);
    assert.equal(isRegisteredPreviewMessage({ ...base, editId: 4 }), false, type);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S6
test("previewEditModeChanged, previewEditOpen, previewEditSave and previewEditCancel refuse a malformed message", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  assert.equal(isRegisteredPreviewMessage({ ...base, type: "previewEditModeChanged", editMode: true }), true);
  for (const editMode of ["yes", undefined, 1, null]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, type: "previewEditModeChanged", editMode }), false, String(editMode));
  }
  const open = { ...base, type: "previewEditOpen", editId: "e1", line: 3, endLine: 5 };
  const save = { ...base, type: "previewEditSave", editId: "e1", line: 3, endLine: 5, originalText: "a", editedText: "b" };
  const cancel = { ...open, type: "previewEditCancel" };
  assert.equal(isRegisteredPreviewMessage(open), true);
  assert.equal(isRegisteredPreviewMessage(save), true);
  assert.equal(isRegisteredPreviewMessage(cancel), true);
  // The range and the edit id are checked on all three messages.
  for (const message of [open, save, cancel]) {
    for (const patch of [{ line: 0 }, { endLine: 2 }, { endLine: undefined }, { editId: "" }, { editId: undefined }, { editId: 7 }]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, `${message.type} ${JSON.stringify(patch)}`);
    }
  }
  // The insert point is an integer of at least 0 on all three; 0 is accepted.
  for (const message of [open, save, cancel]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, insertAfterLine: 0 }), true, message.type);
    assert.equal(isRegisteredPreviewMessage({ ...message, insertAfterLine: -1 }), false, message.type);
  }
  // An open or a cancel carries no save or pin field.
  for (const message of [open, cancel]) {
    for (const patch of [{ final: true }, { pinLine: 3, pinViewportTop: 10 }]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, `${message.type} ${JSON.stringify(patch)}`);
    }
  }
  // A save: the texts are strings, final is a boolean, flush is only true, a pin comes only with a final save.
  for (const patch of [{ originalText: undefined }, { editedText: 4 }, { final: "yes" }, { flush: false }, { pinLine: 3, pinViewportTop: 10 },
    { final: true, pinLine: 3, pinViewportTop: 200000 }]) {
    assert.equal(isRegisteredPreviewMessage({ ...save, ...patch }), false, JSON.stringify(patch));
  }
  assert.equal(isRegisteredPreviewMessage({ ...save, flush: true }), true);
  // Only the three edit messages take an insert point.
  assert.equal(isRegisteredPreviewMessage({ ...base, type: "previewScroll", line: 2 }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, type: "previewScroll", line: 2, insertAfterLine: 0 }), false);
  assert.equal(isRegisteredPreviewMessage({ ...save, final: true }), true);
  assert.equal(isRegisteredPreviewMessage({ ...save, final: true, pinLine: 3, pinViewportTop: 10 }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S7
test("previewBlockMove validates both ranges, the direction and the optional pin", () => {
  const move = {
    type: "previewBlockMove", documentId: "doc", revision: 1, requestId: 1,
    line: 5, endLine: 6, neighbourLine: 1, neighbourEndLine: 3, direction: "up", pinViewportTop: 120.5,
  };
  assert.equal(isRegisteredPreviewMessage(move), true);
  assert.equal(isRegisteredPreviewMessage({ ...move, direction: "down", pinViewportTop: undefined }), true);
  for (const patch of [
    { direction: "left" }, { direction: undefined }, { line: 0 }, { endLine: 1.5 }, { neighbourLine: "1" },
    { neighbourEndLine: undefined }, { line: undefined }, { pinViewportTop: Number.NaN },
    { pinViewportTop: 200000 }, { pinViewportTop: "10" },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...move, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S9
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S10
test("T40: the block clipboard messages validate their lines and the optional pin", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  for (const type of ["previewBlocksCopy", "previewBlocksCut"]) {
    const message = { ...base, type, line: 5, endLine: 8, pinViewportTop: 10 };
    assert.equal(isRegisteredPreviewMessage(message), true, type);
    assert.equal(isRegisteredPreviewMessage({ ...message, pinViewportTop: undefined }), true, type);
    for (const patch of [{ line: 0 }, { endLine: 1.5 }, { line: undefined }, { endLine: "8" }]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, `${type} ${JSON.stringify(patch)}`);
    }
  }
  assert.equal(isRegisteredPreviewMessage({ ...base, type: "previewBlocksCut", line: 1, endLine: 1, pinViewportTop: Number.NaN }), false);
  const paste = { ...base, type: "previewBlocksPaste", insertAfterLine: 0, pinLine: 4, pinViewportTop: 99 };
  assert.equal(isRegisteredPreviewMessage(paste), true);
  assert.equal(isRegisteredPreviewMessage({ ...paste, pinLine: undefined, pinViewportTop: undefined }), true);
  for (const patch of [{ insertAfterLine: -1 }, { insertAfterLine: 1.5 }, { insertAfterLine: undefined },
    { pinLine: 0 }, { pinViewportTop: 200000 }]) {
    assert.equal(isRegisteredPreviewMessage({ ...paste, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-110#S7
test("T38: previewPasteImage caps the size and accepts plain base64 of an allowed type only", () => {
  const base = {
    type: "previewPasteImage", documentId: "doc", revision: 1, requestId: 1,
    editId: "host-1", mime: "image/png", dataBase64: "aGVsbG8=",
  };
  assert.equal(isRegisteredPreviewMessage(base), true);
  for (const mime of ["image/jpeg", "image/gif", "image/webp"]) assert.equal(isRegisteredPreviewMessage({ ...base, mime }), true, mime);
  assert.equal(isRegisteredPreviewMessage({ ...base, mime: "image/jpeg" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, dataBase64: "A".repeat(14_000_000) }), true);
  for (const patch of [
    { dataBase64: "A".repeat(14_000_004) }, { dataBase64: "" }, { dataBase64: "data:image/png;base64,AAAA" },
    { dataBase64: "AA AA" }, { dataBase64: "AAA" }, { dataBase64: 5 }, { dataBase64: undefined },
    { mime: "image/svg+xml" }, { mime: "text/html" }, { mime: undefined }, { editId: "" }, { editId: undefined },
    { editId: "x".repeat(101) },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-112#S5
test("T1: previewPasteHtml accepts a bounded non-empty HTML string with an edit id", () => {
  const base = { type: "previewPasteHtml", documentId: "doc", revision: 1, requestId: 1, editId: "host-1", html: "<b>x</b>" };
  assert.equal(isRegisteredPreviewMessage(base), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, html: "x".repeat(1_000_000) }), true);
  const refused = [{ html: "" }, { html: 5 }, { html: undefined }, { html: "x".repeat(1_000_001) }];
  for (const patch of [...refused, { editId: "" }, { editId: "x".repeat(101) }, { editId: 5 }, { editId: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, ...patch }), false, JSON.stringify(patch).slice(0, 40));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-013#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S9
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S11
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S9
test("T43: previewCommentCreate and previewCommentReply validate selection, id and body limits", () => {
  const edge = { line: 3, endLine: 3, text: "a word here", offset: 2 };
  const selection = { kind: "range", start: edge, end: { ...edge, offset: 6 } };
  const block = { kind: "block", line: 3, endLine: 4 };
  const create = { type: "previewCommentCreate", documentId: "doc", revision: 1, requestId: 1, selection, body: "Q" };
  const long = "x".repeat(200_000);
  for (const patch of [{}, { selection: block }, { body: "   " }, { body: "x".repeat(10_000) },
    { selection: { ...selection, end: { ...edge, text: long, offset: 200_000 } } }]) {
    assert.equal(isRegisteredPreviewMessage({ ...create, ...patch }), true, JSON.stringify(patch).slice(0, 60));
  }
  const ends = (patch: object) => [
    { selection: { ...selection, start: { ...edge, ...patch } } },
    { selection: { ...selection, end: { ...edge, ...patch } } },
  ];
  for (const patch of [
    { body: "" }, { body: "x".repeat(10_001) }, { body: 5 }, { body: undefined },
    { selection: undefined }, { selection: null }, { selection: { ...selection, kind: "other" } },
    { selection: { kind: "range", start: edge } }, { selection: { ...block, line: 0 } },
    { selection: { ...block, endLine: 2 } }, { selection: { ...block, endLine: "4" } },
    ...ends({ line: 0 }), ...ends({ endLine: 2 }), ...ends({ text: 1 }), ...ends({ text: `${long}x` }),
    ...ends({ offset: -1 }), ...ends({ offset: 12 }), ...ends({ offset: 1.5 }),
    { selection: { ...selection, end: { ...edge, line: 1, endLine: 2 } } },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...create, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
  const reply = { type: "previewCommentReply", documentId: "doc", revision: 1, requestId: 1, threadId: "t_0a0b0c0d", body: "Because" };
  assert.equal(isRegisteredPreviewMessage(reply), true);
  for (const body of ["   ", "x", "x".repeat(10_000)]) {
    assert.equal(isRegisteredPreviewMessage({ ...reply, body }), true, body.slice(0, 60));
  }
  for (const patch of [{ body: "" }, { body: "x".repeat(10_001) }, { threadId: "" }, { threadId: 3 },
    { threadId: "t".repeat(10_001) }, { threadId: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...reply, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("CR 671: a comment box is opened, closed and located by its id, and a create or a reply names it", () => {
  const envelope = { documentId: "doc", revision: 1, requestId: 1 };
  const selection = { kind: "block", line: 3, endLine: 4 };
  const code = { kind: "code", block: 1, start: { line: 1, column: 1 }, end: { line: 1, column: 4 }, text: "let" };
  const picture = { kind: "image", image: 1, line: 3, endLine: 3, src: "a.png", width: 9, height: 9, frames: [{ x: 1, y: 1, width: 2, height: 2 }] };
  const accepted = (message: object): boolean => isRegisteredPreviewMessage({ ...envelope, ...message });
  const create = { type: "previewCommentCreate", selection, body: "Q" };
  const reply = { type: "previewCommentReply", threadId: "t_0a0b0c0d", body: "A" };
  const locate = { type: "previewCommentBoxLocate", boxId: "b1" };
  for (const message of [
    { type: "previewCommentBoxOpen", boxId: "b1" }, { type: "previewCommentBoxClose", boxId: "b".repeat(100) },
    locate, { ...locate, selection }, { ...locate, selection, target: code }, { ...locate, selection, target: picture },
    { ...create, boxId: "b1" }, { ...reply, boxId: "b1" },
  ]) {
    assert.equal(accepted(message), true, JSON.stringify(message));
  }
  for (const boxId of ["", "b".repeat(101), 1, null]) {
    for (const type of ["previewCommentBoxOpen", "previewCommentBoxClose", "previewCommentBoxLocate"]) {
      assert.equal(accepted({ type, boxId }), false, `${type} ${String(boxId)}`);
    }
    assert.equal(accepted({ ...create, boxId }), false, `create ${String(boxId)}`);
    assert.equal(accepted({ ...reply, boxId }), false, `reply ${String(boxId)}`);
  }
  assert.equal(accepted({ type: "previewCommentBoxOpen" }), false, "an open names its box");
  for (const patch of [{ selection: { kind: "block", line: 0, endLine: 1 } }, { selection, target: { kind: "code" } }, { target: code }]) {
    assert.equal(accepted({ ...locate, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S10
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-017#S11
test("T44: previewCommentResolve and previewCommentDelete validate the thread id and the flag", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1, threadId: "t_0a0b0c0d" };
  const resolve = { type: "previewCommentResolve", ...base, resolved: true };
  assert.equal(isRegisteredPreviewMessage(resolve), true);
  assert.equal(isRegisteredPreviewMessage({ ...resolve, resolved: false }), true);
  for (const patch of [{ resolved: "yes" }, { resolved: undefined }, { resolved: 1 }, { threadId: "" },
    { threadId: 3 }, { threadId: undefined }, { threadId: "t".repeat(10_001) }]) {
    assert.equal(isRegisteredPreviewMessage({ ...resolve, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
  const remove = { type: "previewCommentDelete", ...base };
  assert.equal(isRegisteredPreviewMessage(remove), true);
  for (const patch of [{ threadId: "" }, { threadId: 3 }, { threadId: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...remove, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S13
test("CR 589: previewCommentRetarget validates the thread id and the code target", () => {
  const target = { kind: "code", block: 1, start: { line: 1, column: 1 }, end: { line: 2, column: 6 }, text: "a\nanswer" };
  const message = { type: "previewCommentRetarget", documentId: "doc", revision: 1, requestId: 1, threadId: "t_0a0b0c0d", target };
  // A render older than the current one is well formed: the host checks the text, not the revision.
  for (const patch of [{}, { revision: 0 }, { target: { ...target, text: "x".repeat(10_000) } }]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), true, JSON.stringify(patch).slice(0, 60));
  }
  const bad = (patch: object) => ({ target: { ...target, ...patch } });
  for (const patch of [
    { threadId: "" }, { threadId: 3 }, { threadId: undefined }, { threadId: "t".repeat(10_001) },
    { target: undefined }, { target: null }, bad({ kind: "text" }), bad({ block: 0 }), bad({ block: 1.5 }),
    bad({ start: { line: 0, column: 1 } }), bad({ start: "1:1" }), bad({ end: { line: 2, column: 0 } }),
    bad({ end: { line: 1, column: 0 } }), bad({ start: { line: 3, column: 1 } }),
    bad({ start: { line: 2, column: 7 } }), bad({ text: "" }), bad({ text: "x".repeat(10_001) }), bad({ text: 5 }),
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S1
test("CR 629: previewCommentRetarget validates the new passage of a thread on text", () => {
  const edge = { line: 3, endLine: 3, text: "alpha", offset: 2 };
  const selection = { kind: "range", start: edge, end: { ...edge, offset: 4 } };
  const message = { type: "previewCommentRetarget", documentId: "doc", revision: 1, requestId: 1, threadId: "t_0a0b0c0d", target: { kind: "text", selection } };
  assert.equal(isRegisteredPreviewMessage(message), true);
  for (const target of [
    { kind: "text" }, { kind: "text", selection: { kind: "block", line: 3, endLine: 3 } },
    { kind: "text", selection: { ...selection, end: { ...edge, line: 1, endLine: 1 } } },
    { kind: "text", selection: { ...selection, start: { ...edge, offset: 9 } } },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, target }), false, JSON.stringify(target).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S13
test("CR 591: previewCommentRetarget validates a picture target", () => {
  const frame = { x: 1.25, y: 0, width: 20, height: 10.5 };
  const target = { kind: "image", image: 1, src: "https://page.test/a.png", width: 200, height: 100, frames: [frame] };
  const message = { type: "previewCommentRetarget", documentId: "doc", revision: 1, requestId: 1, threadId: "t_0a0b0c0d", target };
  const aim = (patch: object) => ({ target: { ...target, ...patch } });
  const framed = (patch: object) => aim({ frames: [{ ...frame, ...patch }] });
  for (const patch of [
    {}, { revision: 0 }, aim({ src: undefined, picture: "svg" }), aim({ frames: Array(20).fill(frame) }),
    // A frame the thread already holds may leave a picture replaced by a smaller one.
    framed({ x: 900 }),
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), true, JSON.stringify(patch).slice(0, 60));
  }
  for (const patch of [
    { threadId: undefined }, aim({ image: 0 }), aim({ src: "" }), aim({ src: undefined }), aim({ picture: "svg" }),
    aim({ width: 0 }), aim({ height: 0 }), aim({ width: undefined }), aim({ frames: [] }), aim({ frames: undefined }),
    aim({ frames: Array(21).fill(frame) }), framed({ x: 1.255 }), framed({ x: -1 }), framed({ y: -1 }),
    framed({ width: 0 }), framed({ height: 0 }), framed({ width: "2" }),
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, JSON.stringify(patch).slice(0, 60));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-015#S14
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-063#S2
test("CR 698: a create, a retarget and a locate take a diagram target, and a malformed one drops the message", () => {
  const at = { start: { line: 2, column: 19 }, end: { line: 2, column: 26 } };
  const box = { kind: "diagram", diagram: 1, element: "box", id: "B", text: "[Review]", ...at };
  const arrow = { kind: "diagram", diagram: 2, element: "arrow", from: "B", to: "C", text: "-->|yes|", ...at };
  const subgraph = { kind: "diagram", diagram: 1, element: "subgraph", id: "sg1", text: "Group one", ...at };
  const untitled = { kind: "diagram", diagram: 1, element: "subgraph", text: "Two words", ...at };
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  const selection = { kind: "block", line: 3, endLine: 8 };
  const messages = [
    { type: "previewCommentCreate", ...base, selection, body: "Why?" },
    { type: "previewCommentRetarget", ...base, threadId: "t_0a0b0c0d" },
    { type: "previewCommentBoxLocate", ...base, boxId: "box-1", selection },
  ];
  for (const message of messages) {
    for (const target of [box, arrow, subgraph, untitled]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, target }), true, `${message.type} ${target.element}`);
    }
    for (const patch of [
      { diagram: 0 }, { diagram: 1.5 }, { element: "edge" }, { id: undefined }, { id: "" }, { id: 3 },
      { from: "A" }, { start: undefined }, { start: { line: 0, column: 1 } }, { end: { line: 1, column: 1 } },
      { text: "" }, { text: 5 }, { text: "x".repeat(10_001) },
    ]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, target: { ...box, ...patch } }), false,
        `${message.type} ${JSON.stringify(patch).slice(0, 60)}`);
    }
    for (const target of [{ ...arrow, from: undefined }, { ...arrow, to: undefined }]) {
      assert.equal(isRegisteredPreviewMessage({ ...message, target }), false, `${message.type} arrow`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-FM-036#S1
// @tests_req SwRS-MDOKFSTUDIO-FM-036#S2
// @tests_req SwRS-MDOKFSTUDIO-FM-036#S4
test("previewFrontmatterSave is refused without a field name, an edit id, or a value or a removal", () => {
  const save = {
    type: "previewFrontmatterSave", documentId: "doc", revision: 1, requestId: 1,
    editId: "e1", fieldName: "status", fieldValue: "ready",
  };
  assert.equal(isRegisteredPreviewMessage(save), true);
  assert.equal(isRegisteredPreviewMessage({ ...save, frontmatterAction: "add", afterField: "status", newFieldName: "owner" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...save, fieldValue: undefined, frontmatterAction: "remove" }), true);
  for (const patch of [{ fieldName: "" }, { fieldName: 3 }, { editId: "" }, { editId: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...save, ...patch }), false, JSON.stringify(patch));
  }
  const { fieldValue: _dropped, ...noValue } = save;
  assert.equal(isRegisteredPreviewMessage(noValue), false, "neither a value nor a removal");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S12
test("CR 025: previewEditFlushed validates the flush id and the flag", () => {
  const flushed = {
    type: "previewEditFlushed", documentId: "doc", revision: 1, requestId: 1, flushId: "flush-1", flushed: true,
  };
  assert.equal(isRegisteredPreviewMessage(flushed), true);
  assert.equal(isRegisteredPreviewMessage({ ...flushed, flushed: false }), true);
  assert.equal(isRegisteredPreviewMessage({ ...flushed, flushId: "f".repeat(100) }), true, "100 characters");
  for (const patch of [{ flushId: "" }, { flushId: 3 }, { flushId: undefined }, { flushId: "f".repeat(101) },
    { flushed: "yes" }, { flushed: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...flushed, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("CR 602: the answers to a thread change carry the revision they answer", () => {
  for (const type of ["previewThreadChangeApplied", "previewThreadChangeRefused"]) {
    const answer = { type, documentId: "doc", revision: 1, requestId: 1, newRevision: 2 };
    assert.equal(isRegisteredPreviewMessage(answer), true, type);
    for (const patch of [{ newRevision: "2" }, { newRevision: -1 }, { newRevision: 1.5 }, { newRevision: undefined }]) {
      assert.equal(isRegisteredPreviewMessage({ ...answer, ...patch }), false, `${type} ${JSON.stringify(patch)}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-042#S11
test("STAB-03: previewEditClosed carries the id of the closed editor", () => {
  const closed = { type: "previewEditClosed", documentId: "doc", revision: 1, requestId: 1, editId: "edit-3" };
  assert.equal(isRegisteredPreviewMessage(closed), true);
  assert.equal(isRegisteredPreviewMessage({ ...closed, editId: "e".repeat(100) }), true, "100 characters");
  for (const patch of [{ editId: "" }, { editId: 3 }, { editId: undefined }, { editId: "e".repeat(101) }]) {
    assert.equal(isRegisteredPreviewMessage({ ...closed, ...patch }), false, JSON.stringify(patch));
  }
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-012#S4
  assert.equal(isRegisteredPreviewMessage({ ...closed, detached: true }), true);
  for (const detached of [false, "yes", 1]) {
    assert.equal(isRegisteredPreviewMessage({ ...closed, detached }), false, String(detached));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-034#S8
test("previewEditReopen carries the id of the detached save and whether an editor reopened", () => {
  const reopen = { type: "previewEditReopen", documentId: "doc", revision: 1, requestId: 1, editId: "edit-3", reopened: false };
  assert.equal(isRegisteredPreviewMessage(reopen), true);
  assert.equal(isRegisteredPreviewMessage({ ...reopen, reopened: true }), true);
  for (const patch of [{ editId: "" }, { editId: 3 }, { editId: undefined }, { editId: "e".repeat(101) },
    { reopened: "no" }, { reopened: undefined }]) {
    assert.equal(isRegisteredPreviewMessage({ ...reopen, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-031#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-032#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-032#S5
test("previewThreadReply and previewThreadDelete validate the lines, the edit id and the text", () => {
  const reply = {
    type: "previewThreadReply", documentId: "doc", revision: 1, requestId: 1, editId: "host-1",
    line: 3, endLine: 7, text: "an answer",
  };
  assert.equal(isRegisteredPreviewMessage(reply), true);
  for (const patch of [
    { text: "" }, { text: "   " }, { text: "x".repeat(10001) }, { text: 4 }, { text: undefined },
    { line: 0 }, { endLine: 2 }, { endLine: undefined }, { editId: "" }, { editId: undefined },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...reply, ...patch }), false, JSON.stringify(patch));
  }
  const { text: _text, ...rest } = reply;
  const remove = { ...rest, type: "previewThreadDelete" };
  assert.equal(isRegisteredPreviewMessage(remove), true);
  assert.equal(isRegisteredPreviewMessage({ ...remove, line: 8 }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
test("previewFindReplace validates the edit id and every item of the replacement", () => {
  const item = { line: 3, endLine: 4, find: "studio", occurrence: 1, occurrences: 2, replacement: "atelier" };
  const base = { type: "previewFindReplace", documentId: "doc", revision: 1, requestId: 1, editId: "find-1", items: [item] };
  assert.equal(isRegisteredPreviewMessage(base), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, items: [{ ...item, replacement: "" }] }), true, "an empty replacement deletes");
  for (const patch of [
    { editId: "" }, { editId: undefined }, { items: [] }, { items: undefined }, { items: "x" },
    { items: new Array(5001).fill(item) },
    { items: [{ ...item, find: "" }] }, { items: [{ ...item, find: "x".repeat(2001) }] },
    { items: [{ ...item, replacement: "x".repeat(2001) }] }, { items: [{ ...item, replacement: 4 }] },
    { items: [{ ...item, line: 0 }] }, { items: [{ ...item, endLine: 2 }] },
    { items: [{ ...item, occurrence: 2 }] }, { items: [{ ...item, occurrence: -1 }] }, { items: [null] },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, ...patch }), false, JSON.stringify(patch).slice(0, 80));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-043#S1
test("previewFindReplace takes an optional boolean dry-run flag", () => {
  const item = { line: 3, endLine: 4, find: "studio", occurrence: 1, occurrences: 2, replacement: "atelier" };
  const base = { type: "previewFindReplace", documentId: "doc", revision: 1, requestId: 1, editId: "find-1", items: [item] };
  assert.equal(isRegisteredPreviewMessage({ ...base, dryRun: true }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, dryRun: false }), true);
  for (const dryRun of ["true", 1, null, {}]) {
    assert.equal(isRegisteredPreviewMessage({ ...base, dryRun }), false, JSON.stringify(dryRun));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-011#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-011#S3
test("previewPlantUmlInclude carries a bounded file name, the including file id or null, and an edit id", () => {
  const base = { type: "previewPlantUmlInclude", documentId: "doc", revision: 1, requestId: 1, editId: "plantuml-1", path: "styles/common.puml", from: null };
  assert.equal(isRegisteredPreviewMessage(base), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: "/docs/styles/common.puml" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, path: "x".repeat(4096) }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, path: "x".repeat(4097) }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, path: "  " }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, path: 3 }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: "" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: undefined }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: 1 }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, editId: "" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, editId: undefined }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-011#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-011#S2
test("previewPlantUmlInclude accepts an edit id of 100 characters and a from of 4096; one character more is refused", () => {
  const base = { type: "previewPlantUmlInclude", documentId: "doc", revision: 1, requestId: 1, editId: "plantuml-1", path: "styles/common.puml", from: null };
  assert.equal(isRegisteredPreviewMessage({ ...base, editId: "e".repeat(100) }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, editId: "e".repeat(101) }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: "/" + "f".repeat(4095) }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, from: "/" + "f".repeat(4096) }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-015#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-015#S2
// @tests_req SwRS-MDOKFSTUDIO-MYST-019#S5
test("CR 050: the warning banner messages are registered with a bounded key", () => {
  const envelope = { documentId: "file:///chapter.md", revision: 3, requestId: 7 };
  assert.equal(isRegisteredPreviewMessage({ ...envelope, type: "previewShowProblems" }), true);
  assert.equal(isRegisteredPreviewMessage({ ...envelope, type: "previewWarningBannerClosed", key: "2-0a1b2c3d" }), true);
  for (const key of [undefined, 2, "", "2-0A1B2C3D", "2-0a1b2c3", "x".repeat(40), "2-0a1b2c3d\n"]) {
    assert.equal(isRegisteredPreviewMessage({ ...envelope, type: "previewWarningBannerClosed", key }), false, String(key));
  }
  const accepts = (key: string) => isRegisteredPreviewMessage({ ...envelope, type: "previewWarningBannerClosed", key });
  assert.equal(accepts("abc12-0123abcd"), true);
  assert.equal(accepts("abc120123abcd"), false, "a key without the hyphen");
  assert.equal(accepts(`${"a".repeat(23)}-0123abcd`), true, "32 characters");
  assert.equal(accepts(`${"a".repeat(24)}-0123abcd`), false, "33 characters");
  assert.equal(isRegisteredPreviewMessage({ type: "previewShowProblems" }), false, "the envelope is required");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S4
test("CR147: previewSideBySideChanged carries a boolean and names the current render", () => {
  const base = { type: "previewSideBySideChanged", documentId: "doc", revision: 1, requestId: 1 };
  assert.equal(isRegisteredPreviewMessage({ ...base, on: true }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, on: false }), true);
  assert.equal(isRegisteredPreviewMessage({ ...base, on: "yes" }), false);
  assert.equal(isRegisteredPreviewMessage({ ...base }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-030#S1
test("the save request is registered, needs the envelope and carries nothing else", () => {
  const envelope = { documentId: "file:///chapter.md", revision: 3, requestId: 7 };
  assert.equal(isRegisteredPreviewMessage({ ...envelope, type: "previewSaveRequest" }), true);
  assert.equal(isRegisteredPreviewMessage({ type: "previewSaveRequest" }), false, "the envelope is required");
  assert.equal(isRegisteredPreviewMessage({ ...envelope, documentId: 4, type: "previewSaveRequest" }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-019#S3
// @tests_req SwRS-MDOKFSTUDIO-WORK-019#S9
test("previewScroll and previewReveal accept a source line, an anchor line and a scroll offset within bounds", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  for (const type of ["previewScroll", "previewReveal"]) {
    const ok = (fields: Record<string, unknown>): boolean => isRegisteredPreviewMessage({ ...base, type, ...fields });
    assert.equal(ok({ line: 14 }), true);
    assert.equal(ok({ line: 1, endLine: 3, sourceLine: 2, selectionLine: 2 }), true);
    assert.equal(ok({ line: 14, anchorLine: 14.6, scrollTop: 0 }), true);
    assert.equal(ok({ line: 14, activation: "click", sourceFile: "/notes/a.md" }), true, "activation and sourceFile are for the host to compare");
    assert.equal(ok({ line: 0 }), false);
    assert.equal(ok({ line: 1.5 }), false);
    assert.equal(ok({ line: 2 ** 53 }), false);
    assert.equal(ok({ line: 3, anchorLine: 0.5 }), false);
    assert.equal(ok({ line: 3, scrollTop: -1 }), false);
    assert.equal(ok({ line: 3, scrollTop: Number.POSITIVE_INFINITY }), false);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-021#S4
test("the frontmatter state and the press marker of a page state are reported fields the host checks itself", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  for (const type of ["previewState", "previewReady", "previewRefresh", "previewScroll"]) {
    assert.equal(isRegisteredPreviewMessage({ type, ...base, frontmatterCollapsed: true, viewToggle: "frontmatter" }), true, type);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, frontmatterCollapsed: "yes", viewToggle: "other" }), true,
      `${type}: a wrong type does not drop the message; the host ignores the field`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S5
test("CR-600: the receipt and the failure of a content patch carry the identifiers and no other field", () => {
  const base = { documentId: "doc", revision: 4, requestId: 9 };
  for (const type of ["previewContentPatchReceived", "previewContentPatchFailed"]) {
    assert.equal(isRegisteredPreviewMessage({ type, ...base }), true, type);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, documentId: "x".repeat(4096) }), true, `${type}: a long id`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, documentId: undefined }), false, `${type}: no document`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, revision: 1.5 }), false, `${type}: a fractional revision`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, requestId: "9" }), false, `${type}: a string request`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, blockEditOpen: true }), false, `${type}: blockEditOpen is for previewReady`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, sourceLine: 0 }), false, `${type}: a malformed optional field`);
    assert.equal(isRegisteredPreviewMessage({ type, ...base, pinLine: 3, pinViewportTop: 1 }), false, `${type}: a pin`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-008#S8
test("previewRefresh carries the reading state as optional fields and refuses the fields of other types", () => {
  const base = { type: "previewRefresh", documentId: "doc", revision: 1, requestId: 1 };
  const ok = (fields: Record<string, unknown>): boolean => isRegisteredPreviewMessage({ ...base, ...fields });
  assert.equal(ok({}), true);
  assert.equal(ok({
    sourceLine: 120, scrollTop: 900, anchorLine: 120.5, openDisclosures: [1, 3], descriptionsCollapsed: true,
    previewThemeMode: "dark", anchorToEditor: true, editMode: false, request: "r1",
  }), true);
  assert.equal(ok({ sourceLine: 0 }), false);
  assert.equal(ok({ scrollTop: -5 }), false);
  assert.equal(ok({ previewThemeMode: "sepia" }), false);
  assert.equal(ok({ editMode: "yes" }), false);
  assert.equal(ok({ pinLine: 3, pinViewportTop: 10 }), false, "a pin belongs to the edit saves");
  assert.equal(ok({ blockEditOpen: true }), false, "blockEditOpen belongs to previewReady");
  assert.equal(ok({ final: true }), false);
  assert.equal(ok({ column: 1 }), false);
  assert.equal(ok({ fieldValueFormat: "yaml" }), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
test("CR-476: a blank line in a block edit or a paste is one line (endLine equals line) and the insertion point above it", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  const run = { line: 4, endLine: 4 };
  for (const type of ["previewEditOpen", "previewEditSave", "previewEditCancel"]) {
    const edit = {
      ...base, type, editId: "e1", line: 4, endLine: 4, insertAfterLine: 3, replaceBlankRun: run,
      originalText: "", editedText: "x",
    };
    assert.equal(isRegisteredPreviewMessage(edit), true, type);
    for (const patch of [
      { replaceBlankRun: { line: 4, endLine: 6 } }, { replaceBlankRun: { line: 4, endLine: 3 } },
      { replaceBlankRun: { line: 0, endLine: 0 } }, { replaceBlankRun: { line: 5, endLine: 4 } },
      { replaceBlankRun: { line: 4 } }, { replaceBlankRun: "4-6" }, { insertAfterLine: 4 },
      { insertAfterLine: undefined },
    ]) {
      assert.equal(isRegisteredPreviewMessage({ ...edit, ...patch }), false, `${type} ${JSON.stringify(patch)}`);
    }
  }
  const paste = { ...base, type: "previewBlocksPaste", insertAfterLine: 3, replaceBlankRun: run };
  assert.equal(isRegisteredPreviewMessage(paste), true);
  for (const patch of [{ replaceBlankRun: { line: 4, endLine: 6 } }, { insertAfterLine: 4 }, { replaceBlankRun: 5 }]) {
    assert.equal(isRegisteredPreviewMessage({ ...paste, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S5
test("CR-448: the item line of a blank run inside a list is a source line above the run", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  const withItem = (itemLine: unknown) => ({ line: 4, endLine: 4, itemLine });
  for (const type of ["previewEditOpen", "previewEditSave", "previewEditCancel"]) {
    const edit = {
      ...base, type, editId: "e1", line: 4, endLine: 4, insertAfterLine: 3, replaceBlankRun: withItem(1),
      originalText: "", editedText: "x",
    };
    assert.equal(isRegisteredPreviewMessage(edit), true, type);
    assert.equal(isRegisteredPreviewMessage({ ...edit, replaceBlankRun: withItem(3) }), true, `${type} just above`);
    for (const itemLine of [4, 5, 0, -1, 1.5, "1", null, Number.NaN]) {
      assert.equal(isRegisteredPreviewMessage({ ...edit, replaceBlankRun: withItem(itemLine) }), false, `${type} ${String(itemLine)}`);
    }
  }
  const paste = { ...base, type: "previewBlocksPaste", insertAfterLine: 3, replaceBlankRun: withItem(2) };
  assert.equal(isRegisteredPreviewMessage(paste), true);
  assert.equal(isRegisteredPreviewMessage({ ...paste, replaceBlankRun: withItem(4) }), false);
  assert.equal(isRegisteredPreviewMessage({ ...paste, replaceBlankRun: withItem(2.5) }), false);
  const frontmatter = { ...base, type: "previewFrontmatterSave", editId: "e1", fieldName: "status", fieldValue: "ready" };
  assert.equal(isRegisteredPreviewMessage(frontmatter), true);
  assert.equal(isRegisteredPreviewMessage({ ...frontmatter, replaceBlankRun: withItem(1) }), false, "a type that takes no run");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-052#S1
test("CR-476: previewBlankRunDelete validates one line (endLine equals line) and the optional pin", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1, type: "previewBlankRunDelete" };
  const message = { ...base, line: 4, endLine: 4, pinViewportTop: 10 };
  assert.equal(isRegisteredPreviewMessage(message), true);
  assert.equal(isRegisteredPreviewMessage({ ...message, pinViewportTop: undefined }), true);
  for (const patch of [
    { line: 0, endLine: 0 }, { endLine: 6 }, { endLine: 3 }, { endLine: 1.5 }, { line: undefined }, { endLine: "4" },
    { pinViewportTop: 200000 },
  ]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, ...patch }), false, JSON.stringify(patch));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S7
test("CR-462: the container line of a blank run is a source line above the run, never with an item line", () => {
  const base = { documentId: "doc", revision: 1, requestId: 1 };
  const withContainer = (containerLine: unknown, itemLine?: unknown) => ({ line: 4, endLine: 4, containerLine, itemLine });
  for (const type of ["previewEditOpen", "previewEditSave", "previewEditCancel"]) {
    const edit = {
      ...base, type, editId: "e1", line: 4, endLine: 4, insertAfterLine: 3, replaceBlankRun: withContainer(1),
      originalText: "", editedText: "x",
    };
    assert.equal(isRegisteredPreviewMessage(edit), true, type);
    assert.equal(isRegisteredPreviewMessage({ ...edit, replaceBlankRun: withContainer(3) }), true, `${type} just above`);
    for (const containerLine of [4, 5, 0, -1, 1.5, "1", null, Number.NaN]) {
      assert.equal(isRegisteredPreviewMessage({ ...edit, replaceBlankRun: withContainer(containerLine) }), false, `${type} ${String(containerLine)}`);
    }
    assert.equal(isRegisteredPreviewMessage({ ...edit, replaceBlankRun: withContainer(1, 2) }), false, `${type} with an item line`);
  }
  const paste = { ...base, type: "previewBlocksPaste", insertAfterLine: 3, replaceBlankRun: withContainer(2) };
  assert.equal(isRegisteredPreviewMessage(paste), true);
  assert.equal(isRegisteredPreviewMessage({ ...paste, replaceBlankRun: withContainer(4) }), false);
  const frontmatter = { ...base, type: "previewFrontmatterSave", editId: "e1", fieldName: "status", fieldValue: "ready" };
  assert.equal(isRegisteredPreviewMessage({ ...frontmatter, replaceBlankRun: withContainer(1) }), false, "a type that takes no run");
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S10
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-061#S11
test("the anchor mode message takes a boolean and nothing else", () => {
  const message = { type: "previewAnchorModeChanged", documentId: "doc", revision: 1, requestId: 1 };
  for (const anchorToEditor of [true, false]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, anchorToEditor }), true, String(anchorToEditor));
  }
  for (const anchorToEditor of ["true", 1]) {
    assert.equal(isRegisteredPreviewMessage({ ...message, anchorToEditor }), false, String(anchorToEditor));
  }
  assert.equal(isRegisteredPreviewMessage(message), false, "missing");
});
