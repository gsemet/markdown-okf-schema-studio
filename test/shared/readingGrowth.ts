/**
 * How the time of a reading grows with its input, for the readings that must cost no more than their
 * input is long. Time, not characters counted: a pattern that goes back over its input reads more
 * than what it matches says.
 */
import * as assert from "node:assert/strict";

/* Under this a reading passes whatever its growth: a short time is mostly noise. */
const SHORT_MS = 100;
const LARGEST = 65536;

/** Milliseconds of the fastest of three readings. */
function took(read: () => void): number {
  return Math.min(...[0, 1, 2].map(() => {
    const from = process.hrtime.bigint();
    read();
    return Number(process.hrtime.bigint() - from) / 1e6;
  }));
}

/**
 * Reads inputs of size 16, 32, and on to {@link LARGEST}: once a reading is long enough to time, twice
 * the size takes less than three times as long. A linear reading takes twice as long, a quadratic one
 * four times, on a slow machine as on a fast one; the first size that fails ends the test.
 */
export function assertLinearTime<T>(make: (size: number) => T, read: (input: T) => unknown): void {
  let before = 0;
  for (let size = 16; size <= LARGEST; size *= 2) {
    const input = make(size);
    const ms = took(() => void read(input));
    assert.ok(ms < SHORT_MS || ms < before * 3, `${ms.toFixed(0)} ms at size ${size}, ${before.toFixed(0)} ms at half of it`);
    before = ms;
  }
}
