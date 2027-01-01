import * as assert from "node:assert/strict";
import { test } from "node:test";

import { onFrameThatStays, waitFor } from "../shared/replacedFrame";

/** A call that throws the given errors in turn, then answers `value`. */
function failingFirst<T>(errors: readonly Error[], value: T): { call: () => Promise<T>; calls: () => number } {
  let calls = 0;
  return {
    call: async () => {
      const error = errors[calls];
      calls += 1;
      if (error !== undefined) throw error;
      return value;
    },
    calls: () => calls,
  };
}

test("CR-766: a wait asks again when the webview replaced the frame that was read", async () => {
  const read = failingFirst([
    new Error("locator.getAttribute: Frame was detached"),
    new Error("frame.evaluate: Execution context was destroyed"),
    new Error("Protocol error: Cannot find context with specified id"),
    new Error("no visible Studio webview frame"),
  ], true);
  await waitFor("the page", read.call);
  assert.equal(read.calls(), 5);
});

test("CR-766: any other error of a wait is thrown at once", async () => {
  const other = new Error("locator.click: Timeout 2000ms exceeded.");
  const read = failingFirst([other], true);
  await assert.rejects(waitFor("the page", read.call), (error) => error === other);
  assert.equal(read.calls(), 1);
});

test("CR-766: a wait that times out on replaced frames names the last error and the state", async () => {
  const detached = async (): Promise<boolean> => {
    throw new Error("Frame was detached");
  };
  await assert.rejects(waitFor("the page", detached, 60, async () => "pending"), {
    message: "Timed out waiting for the page. Last frame error: Error: Frame was detached State: pending",
  });
});

test("CR-766: a read on a replaced frame is run again and gives its value", async () => {
  const read = failingFirst([new Error("Frame was detached")], null);
  assert.equal(await onFrameThatStays(read.call), null);
  assert.equal(read.calls(), 2);
});
