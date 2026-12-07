import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { withCleanup } from "../shared/finallyCleanup";

/** The lines written with `console.error` during the test. */
function errorLog(context: TestContext): string[] {
  const lines: string[] = [];
  context.mock.method(console, "error", (...parts: unknown[]) => { lines.push(parts.join(" ")); });
  return lines;
}

/** A cleanup that rejects after a short wait, as a real `waitFor` that times out; counts its runs. */
function timingOut(): { cleanup: () => Promise<void>; runs: () => number } {
  let runs = 0;
  return {
    async cleanup() {
      runs += 1;
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
      throw new Error("Timed out waiting for the editor to close.\nCall log:\n  - waiting");
    },
    runs: () => runs,
  };
}

test("a passing body and a passing cleanup return the body's value", async (context) => {
  const log = errorLog(context);
  const order: string[] = [];
  const value = await withCleanup(
    async () => { order.push("body"); return 42; },
    async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
      order.push("cleanup");
    },
    "leave edit mode",
  );
  order.push("returned");
  assert.equal(value, 42);
  assert.deepEqual(order, ["body", "cleanup", "returned"], "the cleanup runs once and is awaited");
  assert.deepEqual(log, []);
});

test("a failing body with a passing cleanup throws the body's own error", async (context) => {
  const log = errorLog(context);
  const first = new Error("the option stays selected");
  let runs = 0;
  await assert.rejects(
    withCleanup(async () => { throw first; }, async () => { runs += 1; }, "leave edit mode"),
    (error) => error === first,
  );
  assert.equal(runs, 1);
  assert.deepEqual(log, []);
});

test("a failing body keeps its error when the cleanup fails too, and the cleanup's error is logged", async (context) => {
  const log = errorLog(context);
  const first = new Error("the option stays selected");
  const { cleanup, runs } = timingOut();
  await assert.rejects(
    withCleanup(async () => { throw first; }, cleanup, "leave edit mode"),
    (error) => error === first,
  );
  assert.equal(runs(), 1);
  assert.deepEqual(log, [
    'cleanup "leave edit mode" failed after an earlier error: '
    + "Error: Timed out waiting for the editor to close. Call log: - waiting",
  ]);
});

test("a plain try/finally reports the cleanup's error in place of the first one", async () => {
  const { cleanup } = timingOut();
  await assert.rejects(async () => {
    try {
      throw new Error("the option stays selected");
    } finally {
      await cleanup();
    }
  }, /Timed out waiting for the editor to close/u);
});

test("a failing cleanup after a passing body fails with the cleanup's error", async (context) => {
  const log = errorLog(context);
  const { cleanup, runs } = timingOut();
  await assert.rejects(
    withCleanup(async () => 42, cleanup, "leave edit mode"),
    /Timed out waiting for the editor to close/u,
  );
  assert.equal(runs(), 1);
  assert.deepEqual(log, [], "the thrown error is not logged a second time");
});

test("a synchronous throw of the body or the cleanup counts as a rejection", async (context) => {
  const log = errorLog(context);
  const first = new Error("thrown by the body");
  const second = new Error("thrown by the cleanup");
  let runs = 0;
  const throwingCleanup = (): Promise<void> => {
    runs += 1;
    throw second;
  };
  await assert.rejects(
    withCleanup(() => { throw first; }, throwingCleanup, "put the viewport back"),
    (error) => error === first,
  );
  assert.equal(runs, 1);
  assert.deepEqual(log, ['cleanup "put the viewport back" failed after an earlier error: Error: thrown by the cleanup']);
  await assert.rejects(withCleanup(async () => 42, throwingCleanup, "put the viewport back"), (error) => error === second);
  assert.equal(runs, 2);
});

test("nested cleanups all run, and the first error is the one thrown", async (context) => {
  const log = errorLog(context);
  const first = new Error("leaving edit mode failed");
  const ran: string[] = [];
  await assert.rejects(
    withCleanup(
      () => withCleanup(async () => { ran.push("body"); }, async () => { ran.push("inner"); throw first; }, "inner"),
      async () => { ran.push("outer"); throw new Error("restoring the theme failed"); },
      "outer",
    ),
    (error) => error === first,
  );
  assert.deepEqual(ran, ["body", "inner", "outer"]);
  assert.deepEqual(log, ['cleanup "outer" failed after an earlier error: Error: restoring the theme failed']);
});
