/** The growth check of `test/shared/readingGrowth.ts`, on a clock the test drives. */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { assertLinearTime } from "../shared/readingGrowth";

/**
 * A core a reading of size `size`, costing `size * msPerUnit(size)`, shares with two others: after
 * each slice it runs, it waits for theirs. A reading that fits in what is left of its slice never
 * waits.
 */
function sharedCore(msPerUnit: (size: number) => number): { read: (size: number) => void; now: () => number } {
  const SLICE = 20;
  let clock = 0;
  let used = 0;
  const read = (size: number): void => {
    let left = size * msPerUnit(size);
    while (left > 0) {
      const run = Math.min(left, SLICE - used);
      clock += run;
      used += run;
      left -= run;
      if (used >= SLICE) {
        clock += 2 * SLICE;
        used = 0;
      }
    }
  };
  return { read, now: () => clock };
}

test("a linear reading passes on a core it shares with others", () => {
  const { read, now } = sharedCore(() => 0.002);
  assertLinearTime((size) => size, read, now);
});

test("a quadratic reading fails on a core it shares with others", () => {
  const { read, now } = sharedCore((size) => size * 2e-7);
  assert.throws(() => assertLinearTime((size) => size, read, now), /ms at size \d+, \d+ ms for 4 readings/u);
});

test("one slowed timing of the quarter does not let a quadratic reading pass its step", () => {
  let clock = 0;
  let largest = 0;
  let slowed = false;
  /* 105 ms at size 1024, the first step long enough to judge. */
  const read = (size: number): void => {
    largest = Math.max(largest, size);
    clock += size * size * 1e-4;
    if (!slowed && size === 256 && largest === 1024) {
      slowed = true;
      clock += 1000;
    }
  };
  assert.throws(() => assertLinearTime((size) => size, read, () => clock), /ms at size 1024,/u);
  assert.ok(slowed, "a timing of the quarter was slowed");
});
