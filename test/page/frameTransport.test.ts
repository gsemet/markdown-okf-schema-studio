/**
 * The transport of a page in a frame (`src/page/frameTransport.ts`), against a fake window: the
 * envelope it posts to its parent, the senders it takes a message from, and the saved state.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { FRAME_CHANNEL, PAGE_STATE_ATTRIBUTE } from "../../src/core/protocol/framePage";
import { createFrameTransport, createPageTransport, type FrameWindow, readPageState } from "../../src/page/frameTransport";

interface FakeFrame {
  readonly window: FrameWindow;
  /** What the parent received. */
  readonly posted: Array<[message: unknown, targetOrigin: string]>;
  /** Fires a `message` event on the frame's window. */
  dispatch(source: unknown, data: unknown): void;
  readonly parent: unknown;
}

function fakeFrame(options: { framed?: boolean } = {}): FakeFrame {
  const posted: Array<[unknown, string]> = [];
  const listeners: Array<(event: unknown) => void> = [];
  const window: Record<string, unknown> = {
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      assert.equal(type, "message");
      listeners.push(listener);
    },
  };
  const parent = { postMessage: (message: unknown, targetOrigin: string) => posted.push([message, targetOrigin]) };
  window["parent"] = options.framed === false ? Object.assign(window, parent) : parent;
  return {
    window: window as unknown as FrameWindow,
    posted,
    parent: window["parent"],
    dispatch: (source, data) => listeners.forEach((listener) => listener({ source, data })),
  };
}

const stateDocument = (text: string | null): Pick<Document, "querySelector"> => ({
  querySelector: ((selector: string) => {
    assert.equal(selector, `script[${PAGE_STATE_ATTRIBUTE}]`);
    return text === null ? null : { textContent: text };
  }) as Document["querySelector"],
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S1
test("a framed page posts its messages and its saved state to its parent in an envelope", () => {
  const frame = fakeFrame();
  const transport = createFrameTransport(frame.window, { zoom: 1 });
  assert.deepEqual(transport.getState(), { zoom: 1 }, "the state the host wrote into the page");

  transport.postMessage({ type: "previewReady" });
  transport.setState({ zoom: 2 });

  assert.deepEqual(transport.getState(), { zoom: 2 });
  assert.deepEqual(frame.posted, [
    [{ channel: FRAME_CHANNEL, kind: "message", payload: { type: "previewReady" } }, "*"],
    [{ channel: FRAME_CHANNEL, kind: "state", payload: { zoom: 2 } }, "*"],
  ]);
  assert.equal(FRAME_CHANNEL, "studio-page");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S2
test("a framed page takes the messages of its parent frame only", () => {
  const frame = fakeFrame();
  const received: unknown[] = [];
  createFrameTransport(frame.window, undefined).onMessage((data) => received.push(data));

  for (const source of [{ name: "another frame" }, frame.window, null, undefined]) {
    frame.dispatch(source, { type: "forged" });
  }
  assert.deepEqual(received, [], "no other sender is heard");

  frame.dispatch(frame.parent, { type: "themeChanged" });
  assert.deepEqual(received, [{ type: "themeChanged" }], "the parent's message, unwrapped");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S2
test("a page that has no parent frame takes no message, not even its own", () => {
  const frame = fakeFrame({ framed: false });
  const received: unknown[] = [];
  createFrameTransport(frame.window, undefined).onMessage((data) => received.push(data));

  frame.dispatch(frame.window, { type: "forged" });

  assert.deepEqual(received, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S3
test("the saved state of a page is the JSON object of its state element, else there is none", () => {
  assert.deepEqual(readPageState(stateDocument('{"zoom":2}')), { zoom: 2 });
  for (const text of [null, "", "{", "null", "3", '"text"', "[1]"]) {
    assert.equal(readPageState(stateDocument(text)), undefined, String(text));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S4
test("the page takes the webview transport where the webview API exists, else the frame one", () => {
  const scope = globalThis as unknown as { acquireVsCodeApi?: () => unknown };
  assert.equal(scope.acquireVsCodeApi, undefined);

  const framed = fakeFrame();
  const transport = createPageTransport(framed.window, stateDocument('{"zoom":3}'));
  assert.deepEqual(transport.getState(), { zoom: 3 });
  transport.postMessage("hello");
  assert.deepEqual(framed.posted.map(([message]) => message), [{ channel: FRAME_CHANNEL, kind: "message", payload: "hello" }]);

  const webview: unknown[] = [];
  scope.acquireVsCodeApi = () => ({ postMessage: (message: unknown) => webview.push(message), getState: () => "kept" });
  try {
    const other = fakeFrame();
    const vsCode = createPageTransport(other.window, stateDocument('{"zoom":3}'));
    vsCode.postMessage("hello");
    assert.equal(vsCode.getState(), "kept");
    assert.deepEqual(webview, ["hello"]);
    assert.deepEqual(other.posted, [], "nothing goes to the parent frame in a webview");
  } finally {
    delete scope.acquireVsCodeApi;
  }
});
