/**
 * What the tests of the hostile inputs share: texts built from syntax pieces, the same on every run,
 * to compare a function with the expression or loop it replaced, and a limit of processor time
 * measured inside the test.
 */

import * as assert from "node:assert/strict";

/** `count` texts of `length` pieces each, drawn from `pieces` by a generator seeded with the number of the text. */
export function seededTexts(pieces: readonly string[], count: number, length: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    let state = index + 1;
    let text = "";
    for (let piece = 0; piece < length; piece += 1) {
      state = (state * 48_271) % 2_147_483_647;
      text += pieces[state % pieces.length]!;
    }
    return text;
  });
}

/**
 * Starts a measure of the work of this thread. The function it returns fails the test when the work
 * since the start used `limit` milliseconds of processor time or more.
 *
 * The limit applies to the processor time of the calling thread (`process.threadCpuUsage()`), not to
 * the time on the wall: a busy machine or a slow disk does not lengthen it. Work done in another
 * thread or process (a worker, a child process, the file reads of the libuv pool) is not counted, so
 * no test of such work may use this measure.
 *
 * Under the Stryker adapter of `just mutation-core` (it alone sets `STUDIO_NT_OUT`) no limit applies:
 * the instrumented code is several times slower, which would fail the dry run and count mutants as
 * killed. A mutant that hangs is still stopped by Stryker's own timeout.
 */
function measureWork(limit: number, what: string | undefined): () => void {
  if (process.env.STUDIO_NT_OUT !== undefined) return () => {};
  const wall = performance.now();
  const before = process.threadCpuUsage();
  return () => {
    const { user, system } = process.threadCpuUsage(before);
    const used = Math.round((user + system) / 1000);
    const elapsed = Math.round(performance.now() - wall);
    assert.ok(used < limit, `${what === undefined ? "" : `${what} `}took ${used} ms of processor time `
      + `(${elapsed} ms elapsed), the limit is ${limit} ms of processor time`);
  };
}

/**
 * What `run` returns; the test fails when it used `limit` milliseconds of processor time or more
 * (see `measureWork`: the work of other threads and processes is not counted). `what` names the
 * input in the failure message.
 */
export function within<Result>(limit: number, run: () => Result, what?: string): Result {
  const check = measureWork(limit, what);
  const result = run();
  check();
  return result;
}

/** `within` for a `run` that answers later; it counts all this thread does until the answer. */
export async function withinAsync<Result>(limit: number, run: () => Result | Promise<Result>, what?: string): Promise<Result> {
  const check = measureWork(limit, what);
  const result = await run();
  check();
  return result;
}
