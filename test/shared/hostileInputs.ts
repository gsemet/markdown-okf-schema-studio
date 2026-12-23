/**
 * What the tests of the hostile inputs share: texts built from syntax pieces, the same on every run,
 * to compare a function with the expression or loop it replaced, and a time limit measured inside
 * the test.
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

/** What `run` returns; the test fails when it took `limit` milliseconds or more. */
export function within<Result>(limit: number, run: () => Result): Result {
  const started = Date.now();
  const result = run();
  const took = Date.now() - started;
  assert.ok(took < limit, `took ${took} ms, the limit is ${limit} ms`);
  return result;
}
