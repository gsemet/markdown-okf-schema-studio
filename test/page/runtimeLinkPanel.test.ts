import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import {
  linkButton,
  linkField,
  linkPanelOf,
  openBlockEditorWithSource,
  openCompensatedEditor,
  paletteButton,
  paletteOf,
  shiftKey,
  stubExecCommand,
  trackFocus,
} from "./runtimeTestSupport";

/** The link panel of the edition palette (features/editorChrome.ts; modules/linkPanel.ts). */

const linkModifier = new WeakMap<RuntimeHarness, Record<string, boolean>>();

function openLinkPanel(harness: RuntimeHarness, textarea: RuntimeElement, selection: [number, number], value = "say foo now") {
  textarea.value = value;
  textarea.setSelectionRange(selection[0], selection[1]);
  const key = linkModifier.get(harness) ?? { ctrlKey: true };
  let prevented = false;
  let stopped = false;
  textarea.dispatch("keydown", {
    key: "k",
    code: "KeyK",
    ...key,
    preventDefault: () => { prevented = true; },
    stopPropagation: () => { stopped = true; },
  });
  return { prevented, stopped };
}

function linkHarness(platform?: string) {
  const harness = createRuntimeHarness(platform === undefined ? {} : { platform });
  const focus = trackFocus(harness);
  const textarea = openBlockEditorWithSource(harness);
  const calls = stubExecCommand(harness, textarea);
  linkModifier.set(harness, platform === undefined ? { ctrlKey: true } : { metaKey: true });
  return { harness, textarea, calls, focus };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
test("T22: Ctrl+K opens the link panel under the palette with the selection as the text", () => {
  const { harness, textarea, focus } = linkHarness();
  const result = openLinkPanel(harness, textarea, [4, 7]);
  assert.equal(result.prevented, true);
  assert.equal(result.stopped, true);
  const panel = linkPanelOf(harness);
  assert.ok(panel, "the panel opens");
  assert.equal(panel.getAttribute("aria-label"), "Insert link");
  const frame = textarea.parentElement!;
  assert.equal(panel.parentElement, frame);
  assert.equal(frame.childElements.indexOf(panel), frame.childElements.indexOf(paletteOf(harness)!) + 1);
  assert.equal(linkField(harness, "text").value, "foo");
  assert.equal(linkField(harness, "url").value, "");
  assert.equal(focus.last(), linkField(harness, "url"), "focus goes to the first empty field");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-088#S4
test("T22: Cmd+K on macOS opens the panel and Ctrl+K there does not", () => {
  const mac = linkHarness("MacIntel");
  assert.equal(openLinkPanel(mac.harness, mac.textarea, [4, 7]).prevented, true);
  assert.ok(linkPanelOf(mac.harness));
  const other = linkHarness("MacIntel");
  linkModifier.set(other.harness, { ctrlKey: true });
  assert.equal(openLinkPanel(other.harness, other.textarea, [4, 7]).prevented, false);
  assert.equal(linkPanelOf(other.harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
test("T22: a selected URL fills the URL field and focus goes to the empty text", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 23], "see https://example.org ok");
  assert.equal(linkField(harness, "url").value, "https://example.org");
  assert.equal(linkField(harness, "text").value, "");
  assert.equal(focus.last(), linkField(harness, "text"));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
test("T22: with no selection both fields are empty and the text takes the focus", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 4]);
  assert.equal(linkField(harness, "text").value, "");
  assert.equal(linkField(harness, "url").value, "");
  assert.equal(focus.last(), linkField(harness, "text"));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S7
test("T22: the Link button opens the same panel and keeps the focus rule", () => {
  const { harness, textarea, focus } = linkHarness();
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  const button = paletteButton(harness, "link");
  assert.equal(button.getAttribute("title"), "Link (Ctrl+K)");
  assert.equal(button.getAttribute("aria-label"), "Link");
  button.dispatch("click", { preventDefault: () => undefined });
  assert.ok(linkPanelOf(harness));
  const frame = textarea.parentElement!;
  assert.equal(linkPanelOf(harness)!.getAttribute("aria-label"), "Insert link");
  assert.equal(frame.childElements.indexOf(linkPanelOf(harness)!), frame.childElements.indexOf(paletteOf(harness)!) + 1);
  assert.equal(textarea.value, "say foo now", "opening the panel changes no text");
  assert.equal(linkField(harness, "text").value, "foo");
  // A second click on the button leaves a single panel and focuses its first empty field again.
  linkField(harness, "text").focus();
  button.dispatch("click", { preventDefault: () => undefined });
  assert.equal(focus.last(), linkField(harness, "url"), "the first empty field takes the focus");
  assert.equal(harness.createdElements.filter((e) => e.getAttribute("role") === "dialog" && !e.removed).length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S2
test("T22: the panel has labelled fields, Insert and Cancel in the tab order", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  assert.equal(linkPanelOf(harness)!.getAttribute("role"), "dialog");
  assert.equal(linkPanelOf(harness)!.getAttribute("aria-label"), "Insert link");
  for (const name of ["text", "url"] as const) assert.equal(linkField(harness, name).getAttribute("type"), "text");
  assert.equal(linkField(harness, "text").getAttribute("aria-label"), "Text");
  assert.equal(linkField(harness, "url").getAttribute("aria-label"), "URL");
  assert.equal(linkButton(harness, "insert").textContent, "Insert");
  assert.equal(linkButton(harness, "cancel").textContent, "Cancel");
  const order = linkPanelOf(harness)!.childElements.flatMap((child) => [child, ...child.childElements])
    .filter((e) => e.tagName === "INPUT" || e.tagName === "BUTTON");
  assert.deepEqual(order.map((e) => e.getAttribute("data-link-field") ?? e.getAttribute("data-link-action")),
    ["text", "url", "insert", "cancel"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S1
test("T22: Enter in the URL field inserts [text](url) as one undo step and returns to the text box", () => {
  const { harness, textarea, calls, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkField(harness, "url").value = "https://x.org";
  const before = harness.messages.length;
  let prevented = false;
  linkField(harness, "url").dispatch("keydown", { key: "Enter", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(textarea.value, "say [foo](https://x.org) now");
  assert.equal(textarea.selectionStart, 24, "caret after the link");
  assert.equal(textarea.selectionEnd, 24);
  assert.equal(calls.length, 1, "one native step");
  assert.equal(focus.last(), textarea);
  assert.equal(linkPanelOf(harness), undefined, "the panel closes");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.length, before, "no save yet");
  harness.flushTimers();
  assert.equal(harness.messages.filter((m) => m.type === "previewEditSave" && m.final === true).length, 0);
  assert.equal(harness.messages.filter((m) => m.type === "previewEditSave").length, 1, "one autosave");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-090#S1
test("T22: Enter in the Text field and the Insert button also insert", () => {
  const viaText = linkHarness();
  openLinkPanel(viaText.harness, viaText.textarea, [4, 7]);
  linkField(viaText.harness, "text").value = "bar";
  linkField(viaText.harness, "url").value = "u";
  linkField(viaText.harness, "text").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(viaText.textarea.value, "say [bar](u) now");

  const viaButton = linkHarness();
  openLinkPanel(viaButton.harness, viaButton.textarea, [4, 7]);
  linkField(viaButton.harness, "url").value = "u";
  linkButton(viaButton.harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(viaButton.textarea.value, "say [foo](u) now");
  assert.equal(linkPanelOf(viaButton.harness), undefined);
});

test("T22: an empty URL inserts [text]() with the caret inside the parentheses", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkField(harness, "text").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(textarea.value, "say [foo]() now");
  assert.equal(textarea.selectionStart, 10);
  assert.equal(textarea.selectionEnd, 10);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S5
test("T22: an IME composition Enter does not insert", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkField(harness, "url").dispatch("keydown", { key: "Enter", isComposing: true, preventDefault: () => undefined });
  assert.equal(textarea.value, "say foo now");
  assert.ok(linkPanelOf(harness));
  // The composition has ended: the next Enter inserts.
  linkField(harness, "url").value = "u";
  linkField(harness, "url").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(textarea.value, "say [foo](u) now");
  assert.equal(linkPanelOf(harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S3
test("T22: a selection inside an existing link prefills both fields and replaces that link", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [8, 8], "a [label](https://old.org) b");
  assert.equal(focus.last(), linkField(harness, "text"), "both fields are filled: the focus is in Text");
  assert.equal(linkField(harness, "text").value, "label");
  assert.equal(linkField(harness, "url").value, "https://old.org");
  linkField(harness, "url").value = "https://new.org";
  linkField(harness, "url").dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  assert.equal(textarea.value, "a [label](https://new.org) b");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T22: Escape in the panel returns to the text box without any change and keeps the editor", () => {
  const { harness, textarea, calls, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkField(harness, "url").value = "typed";
  textarea.setSelectionRange(0, 0);
  let prevented = false;
  let stopped = false;
  linkField(harness, "url").dispatch("keydown", {
    key: "Escape",
    preventDefault: () => { prevented = true; },
    stopPropagation: () => { stopped = true; },
  });
  assert.equal(prevented, true);
  assert.equal(stopped, true, "the editor does not see this Escape");
  assert.equal(textarea.value, "say foo now");
  assert.deepEqual(textarea.selectionRange, [4, 7], "the selection is restored");
  assert.equal(calls.length, 0);
  assert.equal(focus.last(), textarea);
  assert.equal(linkPanelOf(harness), undefined);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.some((m) => m.type === "previewEditSave" || m.type === "previewEditCancel"), false);
  harness.flushTimers();
  assert.equal(harness.messages.some((m) => m.type === "previewEditSave"), false, "nothing changed, nothing saved");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T22: Cancel behaves like Escape", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkButton(harness, "cancel").dispatch("click", { preventDefault: () => undefined });
  assert.equal(linkPanelOf(harness), undefined);
  assert.equal(focus.last(), textarea);
  assert.deepEqual(textarea.selectionRange, [4, 7]);
  assert.equal(textarea.value, "say foo now");
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.some((m) => m.type === "previewEditSave" || m.type === "previewEditCancel"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S4
test("T22: Tab cycles Text, URL, Insert, Cancel and back, and Shift+Tab goes the other way", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 4]);
  const text = linkField(harness, "text");
  const url = linkField(harness, "url");
  const insert = linkButton(harness, "insert");
  const cancel = linkButton(harness, "cancel");
  let prevented = false;
  cancel.dispatch("keydown", { key: "Tab", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(focus.last(), text, "Tab on Cancel wraps to Text");
  prevented = false;
  text.dispatch("keydown", { key: "Tab", shiftKey: true, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(focus.last(), cancel, "Shift+Tab on Text wraps to Cancel");
  prevented = false;
  for (const [stop, shiftKey] of [[text, false], [url, false], [url, true], [insert, false], [insert, true], [cancel, true]] as const) {
    stop.dispatch("keydown", { key: "Tab", shiftKey, preventDefault: () => { prevented = true; } });
  }
  assert.equal(prevented, false, "the browser moves between the inner stops");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S3
test("T22: a press on the panel's padding or buttons keeps the focus, a press on a field focuses it", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  const press = (target: RuntimeElement | undefined): boolean => {
    let prevented = false;
    linkPanelOf(harness)!.dispatch("mousedown", { target, preventDefault: () => { prevented = true; } });
    return prevented;
  };
  assert.equal(press(undefined), true, "padding");
  assert.equal(press(linkButton(harness, "insert")), true, "button");
  assert.equal(press(linkField(harness, "url")), false, "the field needs its default so it takes the focus");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S5
test("T22: moving the focus from the text box into the panel does not save", () => {
  const { harness, textarea } = linkHarness();
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  openLinkPanel(harness, textarea, [4, 7]);
  const before = harness.messages.length;
  textarea.dispatch("blur", { relatedTarget: linkField(harness, "url") });
  textarea.dispatch("blur", { relatedTarget: paletteButton(harness, "bold") });
  assert.equal(harness.messages.length, before);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
test("T22: the text box blur with no target or a target outside the frame still saves", () => {
  for (const outside of ["none", "null", "body"]) {
    const harness = createRuntimeHarness();
    const relatedTarget = outside === "none" ? undefined : outside === "null" ? null : harness.body;
    const textarea = openBlockEditorWithSource(harness);
    textarea.value = "Second paragraph. changed";
    textarea.dispatch("blur", { relatedTarget });
    const saves = harness.messages.filter((m) => m.type === "previewEditSave");
    assert.equal(saves.length, 1, outside);
    assert.equal(saves[0].final, true);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S1
test("T22: focus leaving the panel for outside the frame runs the final save once", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  textarea.value = "say foo now!";
  const before = harness.messages.length;
  linkField(harness, "url").dispatch("blur", { relatedTarget: null });
  const saves = harness.messages.slice(before).filter((m) => m.type === "previewEditSave");
  assert.equal(saves.length, 1);
  assert.equal(saves[0].final, true);
  assert.equal(saves[0].editedText, "say foo now!\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-011#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S4
test("T22: focus moving between the panel fields or back to the text box does not save", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  const before = harness.messages.length;
  linkField(harness, "url").dispatch("blur", { relatedTarget: linkField(harness, "text") });
  linkField(harness, "text").dispatch("blur", { relatedTarget: linkButton(harness, "insert") });
  linkButton(harness, "insert").dispatch("blur", { relatedTarget: textarea });
  assert.equal(harness.messages.length, before);
});

test("T22: closing the panel never produces a blur save, whatever blur the browser fires", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  const url = linkField(harness, "url");
  url.value = "u";
  const before = harness.messages.length;
  url.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
  url.dispatch("blur", { relatedTarget: null });
  textarea.dispatch("blur", { relatedTarget: null });
  // The textarea blur above is a real focus loss and saves once; the panel added no second save.
  const saves = harness.messages.slice(before).filter((m) => m.type === "previewEditSave");
  assert.equal(saves.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S5
test("closing the link panel by Insert, Cancel, Escape or typing posts no save of its own and keeps the text", () => {
  for (const path of ["insert", "cancel", "escape", "typing"] as const) {
    const { harness, textarea } = linkHarness();
    openLinkPanel(harness, textarea, [4, 7]);
    const url = linkField(harness, "url");
    url.value = "u";
    const before = harness.messages.length;
    if (path === "typing") textarea.dispatch("input");
    else if (path === "escape") url.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
    else linkButton(harness, path).dispatch("click", { preventDefault: () => undefined });
    assert.equal(linkPanelOf(harness), undefined, path);
    url.dispatch("blur", { relatedTarget: null });
    assert.equal(harness.messages.slice(before).some((message) => message.final === true), false, path);
    assert.equal(textarea.value, path === "insert" ? "say [foo](u) now" : "say foo now", path);
    assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true", path);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S7
test("T22: the panel is removed with the editor", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  const panel = linkPanelOf(harness)!;
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null);
  assert.equal(panel.removed, true);
  // Closed by Cancel first: closing the editor afterwards leaves nothing of the panel.
  const cancelled = linkHarness();
  openLinkPanel(cancelled.harness, cancelled.textarea, [4, 7]);
  linkButton(cancelled.harness, "cancel").dispatch("click", { preventDefault: () => undefined });
  cancelled.textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  assert.equal(cancelled.harness.mappings[1].getAttribute("data-sphinx-preview-editing"), null);
  assert.equal(linkPanelOf(cancelled.harness), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-079#S5
test("T22: opening and closing the panel keep the edited text in place", () => {
  const harness = createRuntimeHarness();
  const textarea = openCompensatedEditor(harness);
  stubExecCommand(harness, textarea);
  textarea.value = "say foo now";
  textarea.setSelectionRange(4, 7);
  assert.equal(harness.windowState.scrollY, 244);
  harness.windowState.panelHeight = 30;
  paletteButton(harness, "link").dispatch("click", { preventDefault: () => undefined });
  harness.flushFrames();
  assert.equal(harness.windowState.scrollY, 274, "the page scrolled by the panel height");
  linkButton(harness, "cancel").dispatch("click", { preventDefault: () => undefined });
  harness.flushFrames();
  assert.equal(harness.windowState.scrollY, 244, "closing the panel scrolls back");
  paletteButton(harness, "link").dispatch("click", { preventDefault: () => undefined });
  harness.flushFrames();
  assert.equal(harness.windowState.scrollY, 274);
  // Escape in the text box closes the editor and the panel with it; the page returns to 200.
  textarea.dispatch("keydown", { key: "Escape", preventDefault: () => undefined });
  harness.flushFrames();
  assert.equal(linkPanelOf(harness), undefined);
  assert.equal(harness.windowState.scrollY, 200);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T22: typing in the text box closes the panel and a later Insert cannot corrupt the text", () => {
  const { harness, textarea, calls } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  const url = linkField(harness, "url");
  const insert = linkButton(harness, "insert");
  url.value = "https://x.org";
  textarea.value = "NEW say foo now";
  textarea.setSelectionRange(8, 8);
  textarea.dispatch("input");
  assert.equal(linkPanelOf(harness), undefined, "the panel closed on input");
  assert.deepEqual(textarea.selectionRange, [8, 8], "the caret of the text box was not restored over");
  insert.dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "NEW say foo now");
  assert.equal(calls.length, 0);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.some((m) => m.type === "previewEditCancel"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-078#S3
test("T22: a mousedown in the text box closes the panel without touching the selection", () => {
  const { harness, textarea } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  textarea.setSelectionRange(1, 1);
  textarea.dispatch("mousedown", {});
  assert.equal(linkPanelOf(harness), undefined);
  assert.deepEqual(textarea.selectionRange, [1, 1]);
  assert.equal(harness.mappings[1].getAttribute("data-sphinx-preview-editing"), "true");
  assert.equal(harness.messages.some((m) => m.type === "previewEditSave" || m.type === "previewEditCancel"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S6
test("T22: Insert on a text that changed without an input event aborts without editing", () => {
  const { harness, textarea, calls } = linkHarness();
  openLinkPanel(harness, textarea, [4, 7]);
  linkField(harness, "url").value = "u";
  textarea.value = "other text";
  linkButton(harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(textarea.value, "other text");
  assert.equal(calls.length, 0);
  assert.equal(linkPanelOf(harness), undefined);
  // With the same text as at the opening, Insert writes the link.
  const same = linkHarness();
  openLinkPanel(same.harness, same.textarea, [4, 7]);
  linkField(same.harness, "url").value = "u";
  same.textarea.value = "say foo now";
  linkButton(same.harness, "insert").dispatch("click", { preventDefault: () => undefined });
  assert.equal(same.textarea.value, "say [foo](u) now");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-089#S4
test("T22: Cmd/Ctrl+K inside a panel field is consumed and moves to the URL field", () => {
  const { harness, textarea, focus } = linkHarness();
  openLinkPanel(harness, textarea, [4, 4]);
  let prevented = false;
  let stopped = false;
  linkField(harness, "text").dispatch("keydown", {
    key: "k",
    ctrlKey: true,
    preventDefault: () => { prevented = true; },
    stopPropagation: () => { stopped = true; },
  });
  assert.equal(prevented && stopped, true);
  assert.equal(focus.last(), linkField(harness, "url"));
  assert.ok(linkPanelOf(harness), "the panel stays open");
  for (const [modifiers, consumed] of [[{ metaKey: true }, true], [{ ctrlKey: true, shiftKey: true }, false]] as const) {
    linkField(harness, "text").focus();
    prevented = false;
    stopped = false;
    linkField(harness, "text").dispatch("keydown", {
      key: "k",
      ...modifiers,
      preventDefault: () => { prevented = true; },
      stopPropagation: () => { stopped = true; },
    });
    assert.equal(prevented, consumed);
    assert.equal(stopped, consumed);
    assert.equal(focus.last(), linkField(harness, consumed ? "url" : "text"));
  }
});
