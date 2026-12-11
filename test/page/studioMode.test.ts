/**
 * The page of a Studio that is not read-write (CR 596): no Edit button, no edit mode, no shortcut,
 * and the controls the host hides. The VS Code page, which names none of this, is unchanged.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createRuntimeHarness, RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { openBlockEditorWithSource } from "./runtimeTestSupport";

const IDENTITY = { documentId: "file:///active.md", revision: 7, requestId: 11 };
const editKey = () => ({
  key: "e", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false,
  target: undefined, preventDefault() { this.defaultPrevented = true; },
});
const editModeReports = (harness: ReturnType<typeof createRuntimeHarness>) =>
  harness.messages.filter((message) => message.type === "previewEditModeChanged");

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S5
test("the page of a read-write Studio shows the Edit button and enters edit mode, as in VS Code", () => {
  for (const options of [{}, { studioMode: "readwrite" as const }]) {
    const harness = createRuntimeHarness(options);
    assert.equal(harness.editModeButton.getAttribute("hidden"), null);
    harness.editModeButton.dispatch("click");
    assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "on");
    assert.equal(editModeReports(harness).length, 1);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S6
test("a limited or read-only page hides the Edit button and ignores its click and the E key", () => {
  for (const studioMode of ["limited", "readonly"] as const) {
    const harness = createRuntimeHarness({ studioMode });
    assert.notEqual(harness.editModeButton.getAttribute("hidden"), null, studioMode + ": hidden");
    harness.editModeButton.dispatch("click");
    harness.dispatchDocument("keydown", editKey());
    assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "off", studioMode);
    assert.deepEqual(editModeReports(harness), [], studioMode + ": no report to the host");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S6
test("a saved edit mode is not restored in a mode that has none", () => {
  const harness = createRuntimeHarness({ studioMode: "limited", savedState: { editMode: true } });
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "off");
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S4
test("previewMode takes the page out of edit mode and shows the Edit button again in read-write", () => {
  const harness = createRuntimeHarness();
  harness.editModeButton.dispatch("click");
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "on");
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "limited" });
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "off");
  assert.notEqual(harness.editModeButton.getAttribute("hidden"), null);
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "readwrite" });
  assert.equal(harness.editModeButton.getAttribute("hidden"), null);
  harness.editModeButton.dispatch("click");
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "on");
  // A mode that is not one of the three changes nothing.
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "admin" });
  assert.equal(harness.documentElement.getAttribute("data-sphinx-preview-edit-mode"), "on");
});

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S1
test("the toolbar buttons a host hides are hidden and the others are not", () => {
  const harness = createRuntimeHarness({ hiddenControls: ["export", "anchor", "diff", "side-by-side"] });
  for (const button of [harness.exportButton, harness.anchorButton, harness.diffButton, harness.sideBySideButton]) {
    assert.notEqual(button.getAttribute("hidden"), null);
  }
  assert.equal(harness.editModeButton.getAttribute("hidden"), null);
  assert.equal(harness.themeButton.getAttribute("hidden"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S2
test("a page whose context names no hidden control hides nothing", () => {
  const harness = createRuntimeHarness();
  for (const button of [harness.exportButton, harness.anchorButton, harness.diffButton, harness.sideBySideButton, harness.editModeButton]) {
    assert.equal(button.getAttribute("hidden"), null);
  }
  const malformed = createRuntimeHarness({ hiddenControls: ["unknown"] as never });
  assert.equal(malformed.exportButton.getAttribute("hidden"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S4
test("a page whose host hides the image paste leaves an image paste to the browser, and keeps it otherwise", () => {
  const image = () => {
    let prevented = false;
    const file = { type: "image/png", size: 8, dataUrl: "data:image/png;base64,aGVsbG8=" };
    return {
      event: {
        clipboardData: {
          getData: () => "",
          items: [{ kind: "file", type: "image/png", getAsFile: () => file }],
        },
        preventDefault: () => { prevented = true; },
      },
      wasPrevented: () => prevented,
    };
  };
  const shown = createRuntimeHarness();
  const withImage = image();
  openBlockEditorWithSource(shown).dispatch("paste", withImage.event);
  assert.equal(withImage.wasPrevented(), true, "the page takes the image paste");
  assert.equal(shown.messages.at(-1)?.type, "previewPasteImage");

  const hidden = createRuntimeHarness({ hiddenControls: ["paste-image"] });
  const textarea = openBlockEditorWithSource(hidden);
  const before = hidden.messages.length;
  const withoutImage = image();
  textarea.dispatch("paste", withoutImage.event);
  assert.equal(withoutImage.wasPrevented(), false, "the page does not take it");
  assert.equal(hidden.messages.slice(before).some((message) => message.type === "previewPasteImage"), false);
});

const noop = (): void => undefined;
const press = (target: RuntimeElement) => {
  const event = { target, defaultPrevented: false, stopImmediatePropagation: noop, preventDefault() { this.defaultPrevented = true; } };
  return event;
};
const toggles = (harness: RuntimeHarness): number =>
  harness.messages.filter((message) => message.type === "previewCheckboxToggle").length;
const commentControl = (harness: RuntimeHarness, attribute: string, tagName = "button"): RuntimeElement => {
  const control = new RuntimeElement({ [attribute]: "true" }, harness.windowState, 0, 10, tagName);
  harness.commentControls.push(control);
  return control;
};
const COMMENT_ATTRIBUTES = [
  "data-okf-comment-create", "data-okf-comment-reply-send", "data-okf-comment-resolve", "data-okf-comment-delete",
  "data-okf-comment-delete-yes", "data-okf-comment-retarget", "data-okf-thread-reply", "data-okf-thread-delete",
];

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("a read-only page shows the task checkbox and the radio options unavailable and toggles nothing", () => {
  const harness = createRuntimeHarness({ studioMode: "readonly", radioGroup: ["x", " ", " "] });
  assert.equal(harness.checkbox.getAttribute("aria-disabled"), "true");
  assert.equal(harness.checkbox.getAttribute("disabled"), "true", "the box itself is disabled");
  for (const radio of harness.radios) assert.equal(radio.getAttribute("aria-disabled"), "true");
  assert.equal(harness.radios[0].getAttribute("disabled"), null, "a radio option is a div: aria-disabled only");
  const box = press(harness.checkbox);
  harness.checkbox.checked = true;
  harness.dispatchDocument("click", box);
  assert.equal(box.defaultPrevented, true, "the browser undoes the click");
  const option = press(harness.radios[2]);
  harness.dispatchDocument("click", option);
  assert.equal(option.defaultPrevented, true);
  assert.equal(toggles(harness), 0, "nothing is asked of the host");
  assert.equal(harness.radios[0].getAttribute("aria-checked"), "true", "the selected option is unchanged");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("a read-only page shows the comment controls unavailable when the mode arrives", () => {
  const harness = createRuntimeHarness({ studioMode: "readonly" });
  const controls = COMMENT_ATTRIBUTES.map((attribute) => commentControl(harness, attribute));
  const reply = commentControl(harness, "data-okf-comment-reply-input", "textarea");
  const free = createRuntimeHarness({ studioMode: "readonly" });
  assert.equal(free.commentControls.length, 0);
  // The controls are built after the page started: the mode message marks them.
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "readonly" });
  for (const control of [...controls, reply]) {
    assert.equal(control.getAttribute("aria-disabled"), "true", control.tagName);
    assert.equal(control.getAttribute("disabled"), "true");
    assert.ok((control.getAttribute("title") ?? "").length > 0, "it says why");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("a limited page and a read-write page leave every write control available", () => {
  for (const studioMode of ["limited", "readwrite"] as const) {
    const harness = createRuntimeHarness({ studioMode, radioGroup: ["x", " "] });
    const comment = commentControl(harness, "data-okf-comment-create");
    harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: studioMode });
    for (const control of [harness.checkbox, ...harness.radios, comment]) {
      assert.equal(control.getAttribute("aria-disabled"), null, studioMode);
      assert.equal(control.getAttribute("disabled"), null, studioMode);
    }
    harness.checkbox.checked = true;
    harness.dispatchDocument("click", press(harness.checkbox));
    assert.equal(toggles(harness), 1, studioMode + ": the toggle is asked of the host");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-098#S5
test("the controls come back when the mode changes from read-only, and keep what they had of their own", () => {
  const harness = createRuntimeHarness({ studioMode: "readonly" });
  const own = commentControl(harness, "data-okf-comment-resolve");
  own.setAttribute("title", "Reopen the thread");
  own.setAttribute("disabled", "true");
  const plain = commentControl(harness, "data-okf-comment-delete");
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "readonly" });
  assert.equal(own.getAttribute("title"), "Reopen the thread", "a title it had is kept");
  assert.equal(plain.getAttribute("aria-disabled"), "true");
  harness.dispatchMessage({ type: "previewMode", ...IDENTITY, mode: "limited" });
  for (const control of [harness.checkbox, plain]) {
    assert.equal(control.getAttribute("aria-disabled"), null);
    assert.equal(control.getAttribute("disabled"), null);
  }
  assert.equal(plain.getAttribute("title"), null, "the title the Studio added is taken back");
  assert.equal(own.getAttribute("disabled"), "true", "a control that was disabled stays disabled");
  assert.equal(own.getAttribute("title"), "Reopen the thread");
  harness.checkbox.checked = true;
  harness.dispatchDocument("click", press(harness.checkbox));
  assert.equal(toggles(harness), 1, "the checkbox works again");
});
