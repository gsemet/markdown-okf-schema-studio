/**
 * The host's own messages inside the page (CR 596): a notice with actions, the modal question, the
 * file picker with its search field, and the keys that reach them. The page answers with the host's
 * own ids, whatever the reader does, Cancel and Escape included.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { installHostDialogs } from "../../src/page/features/hostDialogs";
import type { PageRuntime } from "../../src/page/features/pageRuntime";
import { FakeDocument, type FakeElement } from "./fakeDom";

type Handler = (message: unknown) => void;

function dialogsPage() {
  const document = new FakeDocument();
  const posted: Array<Record<string, unknown>> = [];
  const handlers = new Map<string, Handler>();
  const rt = {
    document,
    context: { documentId: "file:///a.md", revision: 3, requestId: 9 },
    host: { postMessage: (message: Record<string, unknown>) => posted.push(message) },
    hostMessages: { on: (type: string, handler: Handler) => handlers.set(type, handler) },
  } as unknown as PageRuntime;
  const dialogs = installHostDialogs(rt);
  return { document, posted, dialogs, send: (type: string, message: Record<string, unknown>) => handlers.get(type)!({ type, ...message }) };
}

const notices = (document: FakeDocument): FakeElement[] => document.body.withAttribute("data-studio-notice");
const dialog = (document: FakeDocument): FakeElement | undefined => document.body.withAttribute("data-studio-dialog")[0];

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("a notice with actions answers with the chosen label, and with nothing when it is closed", () => {
  const page = dialogsPage();
  page.send("previewNotice", { noticeId: "n1", severity: "warning", message: "Careful.", actions: ["Copy text", "Retry"] });
  const [notice] = notices(page.document);
  assert.equal(notice!.getAttribute("role"), "alert");
  assert.equal(notice!.getAttribute("data-severity"), "warning");
  assert.deepEqual(notice!.buttonLabels(), ["Copy text", "Retry", "\u00d7"]);
  assert.deepEqual(page.dialogs.openNotices(), ["n1"]);
  notice!.button("Retry").click();
  assert.deepEqual(page.posted, [{
    type: "previewNoticeAnswer", noticeId: "n1", action: "Retry", documentId: "file:///a.md", revision: 3, requestId: 9,
  }]);
  assert.equal(notices(page.document).length, 0);

  page.send("previewNotice", { noticeId: "n2", severity: "information", message: "Done." });
  const status = notices(page.document)[0]!;
  assert.equal(status.getAttribute("role"), "status");
  status.button("\u00d7").click();
  assert.equal(page.posted[1]!.action, undefined, "closed: no action");
  assert.equal(page.posted[1]!.noticeId, "n2");
  assert.deepEqual(page.dialogs.openNotices(), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("a notice is closed with Escape, and a notice shown again under the same id replaces the first", () => {
  const page = dialogsPage();
  page.send("previewNotice", { noticeId: "n1", severity: "error", message: "First." });
  page.send("previewNotice", { noticeId: "n1", severity: "error", message: "Second." });
  assert.equal(notices(page.document).length, 1);
  assert.equal(notices(page.document)[0]!.withAttribute("data-studio-notice-text")[0]!.textContent, "Second.");
  notices(page.document)[0]!.fire("keydown", { key: "Escape" });
  assert.equal(page.posted.length, 1);
  assert.equal(page.posted[0]!.noticeId, "n1");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("the modal question answers true on its confirm button and false on Cancel and on Escape", () => {
  for (const [how, expected] of [["confirm", true], ["cancel", false], ["escape", false]] as const) {
    const page = dialogsPage();
    page.send("previewConfirm", { confirmId: "c1", message: "Discard the draft?", confirmLabel: "Discard" });
    const box = dialog(page.document)!;
    assert.equal(box.getAttribute("role"), "dialog");
    assert.equal(box.getAttribute("aria-modal"), "true");
    assert.equal(page.document.activeElement, box.button("Discard"), "the confirm button has the focus");
    assert.equal(page.dialogs.openDialog(), "c1");
    if (how === "confirm") box.button("Discard").click();
    else if (how === "cancel") box.button("Cancel").click();
    else box.fire("keydown", { key: "Escape" });
    assert.deepEqual(page.posted, [{
      type: "previewConfirmAnswer", confirmId: "c1", confirmed: expected, documentId: "file:///a.md", revision: 3, requestId: 9,
    }], how);
    assert.equal(dialog(page.document), undefined, "the dialog is gone");
    assert.equal(page.dialogs.openDialog(), undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("Tab stays inside the dialog", () => {
  const page = dialogsPage();
  page.send("previewConfirm", { confirmId: "c1", message: "Sure?", confirmLabel: "Yes" });
  const box = dialog(page.document)!;
  let prevented = 0;
  box.button("Yes").focus();
  box.fire("keydown", { key: "Tab", shiftKey: false, preventDefault: () => { prevented += 1; } });
  assert.equal(page.document.activeElement, box.button("Cancel"), "after the last, the first");
  assert.equal(prevented, 1);
  box.fire("keydown", { key: "Tab", shiftKey: true, preventDefault: () => { prevented += 1; } });
  assert.equal(page.document.activeElement, box.button("Yes"), "before the first, the last");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("a new question while one is open cancels the first", () => {
  const page = dialogsPage();
  page.send("previewConfirm", { confirmId: "c1", message: "One?", confirmLabel: "Yes" });
  page.send("previewConfirm", { confirmId: "c2", message: "Two?", confirmLabel: "Yes" });
  assert.deepEqual(page.posted.map((message) => [message.confirmId, message.confirmed]), [["c1", false]]);
  assert.equal(page.dialogs.openDialog(), "c2");
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("the picker lists a folder, browses into it, goes up, searches when it can, and picks a file", () => {
  const page = dialogsPage();
  const entries = [
    { name: "img", path: "docs/img", kind: "folder" },
    { name: "a.png", path: "docs/a.png", kind: "file" },
  ];
  page.send("previewPickerListing", { pickerId: "p1", folder: "docs", entries, canSearch: true });
  let box = dialog(page.document)!;
  assert.equal(page.dialogs.openDialog(), "p1");
  assert.deepEqual(box.buttonLabels(), ["..", "img/", "a.png", "Cancel"]);
  assert.equal(box.withAttribute("data-studio-picker-search").length, 1, "a search field: the host can search");

  box.button("img/").click();
  box.button("..").click();
  const search = box.withAttribute("data-studio-picker-search")[0]!;
  search.value = "  logo ";
  search.fire("keydown", { key: "Enter" });
  assert.deepEqual(page.posted.map(({ type, pickerId, folder, query }) => ({ type, pickerId, folder, query })), [
    { type: "previewPickerBrowse", pickerId: "p1", folder: "docs/img", query: undefined },
    { type: "previewPickerBrowse", pickerId: "p1", folder: "", query: undefined },
    { type: "previewPickerBrowse", pickerId: "p1", folder: "docs", query: "logo" },
  ]);

  // The host answers with the found files: the same picker is shown again, as a search result.
  page.send("previewPickerListing", { pickerId: "p1", folder: "docs", query: "logo", entries: [entries[1]], canSearch: true });
  box = dialog(page.document)!;
  assert.equal(page.document.body.withAttribute("data-studio-dialog").length, 1, "one dialog, not two");
  assert.deepEqual(box.buttonLabels(), ["a.png", "Cancel"], "no way up from a search");
  box.button("a.png").click();
  const choice = page.posted.at(-1)!;
  assert.deepEqual([choice.type, choice.pickerId, choice.path], ["previewPickerChoice", "p1", "docs/a.png"]);
  assert.equal(dialog(page.document), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("the picker has no search field when the host cannot search, shows an error and a truncation note, and Cancel and Escape end it", () => {
  const page = dialogsPage();
  page.send("previewPickerListing", {
    pickerId: "p1", folder: "", entries: [], truncated: true, error: "The folder could not be read.",
  });
  const box = dialog(page.document)!;
  assert.equal(box.withAttribute("data-studio-picker-search").length, 0);
  assert.equal(box.withAttribute("data-studio-picker-error")[0]!.textContent, "The folder could not be read.");
  assert.equal(box.withAttribute("data-studio-picker-truncated").length, 1);
  box.button("Cancel").click();
  assert.equal(page.posted.at(-1)!.type, "previewPickerChoice");
  assert.equal(page.posted.at(-1)!.path, undefined, "no path: cancelled");

  page.send("previewPickerListing", { pickerId: "p2", folder: "", entries: [] });
  dialog(page.document)!.fire("keydown", { key: "Escape" });
  assert.deepEqual([page.posted.at(-1)!.pickerId, page.posted.at(-1)!.path], ["p2", undefined]);
  assert.equal(dialog(page.document), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("the focus goes back where it was when a dialog closes", () => {
  const page = dialogsPage();
  const trigger = page.document.createElement("button");
  page.document.body.appendChild(trigger);
  trigger.focus();
  page.send("previewConfirm", { confirmId: "c1", message: "Sure?", confirmLabel: "Yes" });
  assert.notEqual(page.document.activeElement, trigger);
  dialog(page.document)!.button("Cancel").click();
  assert.equal(page.document.activeElement, trigger);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("an answer and Escape give the focus back without scrolling to what takes it", () => {
  for (const how of ["answer", "Escape"]) {
    const page = dialogsPage();
    const trigger = page.document.createElement("button");
    page.document.body.appendChild(trigger);
    trigger.focus();
    const given: unknown[] = [];
    const focus = trigger.focus.bind(trigger);
    trigger.focus = (options?: unknown): void => { given.push(options); focus(); };
    page.send("previewConfirm", { confirmId: "c1", message: "Sure?", confirmLabel: "Yes" });
    if (how === "answer") dialog(page.document)!.button("Yes").click();
    else dialog(page.document)!.fire("keydown", { key: "Escape" });
    assert.equal(page.document.activeElement, trigger, how);
    assert.deepEqual(given, [{ preventScroll: true }], how);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S5
test("the text of a message is set as text, never as markup", () => {
  const page = dialogsPage();
  page.send("previewNotice", { noticeId: "n1", severity: "information", message: "<img src=x onerror=alert(1)>" });
  const text = notices(page.document)[0]!.withAttribute("data-studio-notice-text")[0]!;
  assert.equal(text.textContent, "<img src=x onerror=alert(1)>");
  assert.equal(text.children.length, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-028#S10
// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S9
test("undo and redo keys in the picker search field run one native command and stay in the field", () => {
  const page = dialogsPage();
  const commands: string[] = [];
  (page.document as unknown as { execCommand: (command: string) => boolean }).execCommand = (command) => {
    commands.push(command);
    return true;
  };
  page.send("previewPickerListing", { pickerId: "p1", folder: "", entries: [], canSearch: true });
  const search = dialog(page.document)!.withAttribute("data-studio-picker-search")[0]!;
  const calls = { prevented: 0, stopped: 0 };
  const press = (init: Record<string, unknown>): void => {
    search.fire("keydown", {
      ...init, preventDefault: () => { calls.prevented += 1; }, stopPropagation: () => { calls.stopped += 1; },
    });
  };
  press({ key: "z", ctrlKey: true });
  press({ key: "Z", ctrlKey: true, shiftKey: true });
  assert.deepEqual(commands, ["undo", "redo"]);
  assert.deepEqual(calls, { prevented: 2, stopped: 2 });
  assert.equal(page.posted.length, 0, "no search is sent");
});
