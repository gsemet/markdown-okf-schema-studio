/**
 * What a page inside an application reports to its host (CR 596): the keys it did not handle, the
 * images that did not load, and the new address the host sends back. And the editing keys of a text
 * box, which such a page applies itself while a VS Code page leaves them to VS Code's key bindings.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { HIDDEN_CONTROLS } from "../../src/core/protocol/studioMode";
import { installHostHandBack, isEmbeddedPage } from "../../src/page/features/hostHandBack";
import type { PageRuntime } from "../../src/page/features/pageRuntime";
import { FakeDocument, type FakeElement } from "./fakeDom";
import { createRuntimeHarness, type RuntimeElement, type RuntimeHarness } from "./runtimeHarness";
import { openBlockEditorWithSource, openTableCellEditorForTab, stubExecCommand, typeKey } from "./runtimeTestSupport";

type Handler = (message: unknown) => void;

function handBackPage(context: Record<string, unknown>) {
  const document = new FakeDocument();
  const posted: Array<Record<string, unknown>> = [];
  const handlers = new Map<string, Handler>();
  const rt = {
    document,
    context: { documentId: "file:///a.md", revision: 3, requestId: 9, ...context },
    host: { postMessage: (message: Record<string, unknown>) => posted.push(message) },
    hostMessages: { on: (type: string, handler: Handler) => handlers.set(type, handler) },
  } as unknown as PageRuntime;
  installHostHandBack(rt);
  return { document, posted, handlers, rt };
}

const EMBEDDED = { hiddenControls: ["export"] };
const key = (init: Record<string, unknown>): Record<string, unknown> => ({
  key: "a", code: "KeyA", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false, isComposing: false,
  target: null, ...init,
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S6
test("a key nothing consumed goes to the host with its key, code and modifiers", () => {
  const page = handBackPage(EMBEDDED);
  page.document.dispatch("keydown", key({ key: "z", code: "KeyZ", ctrlKey: true }));
  page.document.dispatch("keydown", key({ key: "Escape", code: "Escape" }));
  assert.deepEqual(page.posted, [
    { type: "previewKeyDown", documentId: "file:///a.md", revision: 3, requestId: 9, key: "z", code: "KeyZ", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false },
    { type: "previewKeyDown", documentId: "file:///a.md", revision: 3, requestId: 9, key: "Escape", code: "Escape", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false },
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S6
test("a consumed key, a modifier alone and a composition key are not handed back", () => {
  const page = handBackPage(EMBEDDED);
  for (const init of [{ defaultPrevented: true }, { key: "Shift" }, { key: "Control", ctrlKey: true }, { key: "Meta" }, { isComposing: true }, { key: "" }]) {
    page.document.dispatch("keydown", key(init));
  }
  assert.deepEqual(page.posted, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S6
test("typing in a text box is not handed back, except the save key", () => {
  const page = handBackPage(EMBEDDED);
  const box = page.document.createElement("textarea");
  for (const init of [{ key: "a" }, { key: "z", ctrlKey: true }, { key: "Escape" }]) {
    page.document.dispatch("keydown", key({ ...init, target: box }));
  }
  assert.equal(page.posted.length, 0);
  page.document.dispatch("keydown", key({ key: "S", metaKey: true, target: box }));
  assert.deepEqual(page.posted.map((message) => [message.key, message.metaKey]), [["S", true]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S6
test("a page whose host sets no mode and hides nothing (VS Code) reports no key and no image", () => {
  const page = handBackPage({});
  assert.equal(isEmbeddedPage({} as never), false);
  assert.equal(isEmbeddedPage({ hiddenControls: [] } as never), false);
  assert.equal(isEmbeddedPage({ studioMode: "readonly" } as never), true);
  const image = page.document.createElement("img");
  image.setAttribute("src", "https://a.test/x.png");
  page.document.dispatch("keydown", key({ key: "s", ctrlKey: true }));
  page.document.dispatch("error", { target: image });
  assert.deepEqual(page.posted, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S7
test("an image or media element that fails to load is reported once by its address", () => {
  const page = handBackPage(EMBEDDED);
  const image = page.document.createElement("img");
  image.setAttribute("src", "https://a.test/x.png?sig=1");
  const video = page.document.createElement("video");
  video.setAttribute("src", "https://a.test/v.mp4");
  const script = page.document.createElement("script");
  script.setAttribute("src", "https://a.test/s.js");
  const blank = page.document.createElement("img");
  for (const target of [image, image, video, script, blank]) page.document.dispatch("error", { target });
  assert.deepEqual(page.posted.map((message) => [message.type, message.src]), [
    ["previewAssetFailed", "https://a.test/x.png?sig=1"],
    ["previewAssetFailed", "https://a.test/v.mp4"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-022#S7
test("a new address replaces the address of the elements that failed, and of them only", () => {
  const page = handBackPage(EMBEDDED);
  const make = (tag: string, src: string): FakeElement => {
    const element = page.document.createElement(tag);
    element.setAttribute("src", src);
    page.document.body.appendChild(element);
    return element;
  };
  const failed = make("img", "https://a.test/old.png");
  const other = make("img", "https://a.test/other.png");
  const video = make("video", "https://a.test/old.png");
  page.handlers.get("previewAssetUrl")!({ type: "previewAssetUrl", src: "https://a.test/old.png", url: "https://a.test/new.png" });
  assert.equal(failed.getAttribute("src"), "https://a.test/new.png");
  assert.equal(video.getAttribute("src"), "https://a.test/new.png");
  assert.equal(other.getAttribute("src"), "https://a.test/other.png");
});

/** Each text box of EDIT-003, how it is opened, and what it holds once the second line is deleted. */
const TEXT_BOXES: ReadonlyArray<readonly [string, (harness: RuntimeHarness) => RuntimeElement, string]> = [
  ["block text box", openBlockEditorWithSource, "one\nthree"],
  // A cell holds one line of Markdown: its editor turns a line break into a space.
  ["table-cell text box", (harness) => openTableCellEditorForTab(harness).input(), "one three"],
];

/** A focused text box of three lines, the caret in the second, and the native commands the page runs. */
function focusedBox(context: Parameters<typeof createRuntimeHarness>[0], open: (harness: RuntimeHarness) => RuntimeElement) {
  const harness = createRuntimeHarness(context);
  const box = open(harness);
  (harness.document as unknown as { activeElement?: unknown }).activeElement = box;
  const commands: string[] = [];
  const record = (): void => {
    harness.document.execCommand = (command: string): boolean => { commands.push(command); return true; };
  };
  record();
  box.value = "one\ntwo\nthree";
  box.setSelectionRange(5, 5);
  return { harness, box, commands, record };
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-003#S1
test("in VS Code the editing keys of a text box are only cancelled: VS Code sends the command back", () => {
  for (const [name, open] of TEXT_BOXES) {
    const { box, commands } = focusedBox({}, open);
    for (const [key, init] of [["a", {}], ["K", { shiftKey: true }], ["z", {}], ["Z", { shiftKey: true }], ["y", {}]] as const) {
      assert.equal(typeKey(box, key, { ctrlKey: true, ...init }), true, `${name}: ${key} is cancelled`);
    }
    assert.deepEqual(box.selectionRange, [5, 5], `${name}: the page selects nothing`);
    assert.equal(box.value, "one\ntwo\nthree", `${name}: the page deletes nothing`);
    assert.deepEqual(commands, [], `${name}: the page runs no command, or it would run twice`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-003#S3
test("inside a web application the editing keys of a text box apply at once", () => {
  for (const [platform, primary] of [[undefined, "ctrlKey"], ["MacIntel", "metaKey"]] as const) {
    for (const [name, open, deleted] of TEXT_BOXES) {
      const on = `${name}, ${platform ?? "Linux"}`;
      // What the web host gives a read-write page: it hides controls and names no mode.
      const context = { hiddenControls: HIDDEN_CONTROLS, ...(platform === undefined ? {} : { platform }) };
      const { harness, box, commands, record } = focusedBox(context, open);
      assert.equal(typeKey(box, "a", { [primary]: true }), true);
      assert.deepEqual(box.selectionRange, [0, 13], `${on}: select all`);

      box.setSelectionRange(5, 5);
      stubExecCommand(harness, box);
      assert.equal(typeKey(box, "K", { [primary]: true, shiftKey: true }), true);
      assert.equal(box.value, deleted, `${on}: delete line`);

      record();
      assert.equal(typeKey(box, "z", { [primary]: true }), true);
      assert.equal(typeKey(box, "Z", { [primary]: true, shiftKey: true }), true);
      // Ctrl+Y redoes off macOS only.
      if (platform === undefined) assert.equal(typeKey(box, "y", { ctrlKey: true }), true);
      assert.deepEqual(commands, platform === undefined ? ["undo", "redo", "redo"] : ["undo", "redo"], `${on}: undo and redo`);
    }
  }
});
