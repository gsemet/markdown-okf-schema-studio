/**
 * How the time of a reading grows with its input, for the readings that must cost no more than their
 * input is long. Time, not characters counted: a pattern that goes back over its input reads more
 * than what it matches says.
 */
import * as assert from "node:assert/strict";

/* Under this a reading passes whatever its growth: a short time is mostly noise. */
const SHORT_MS = 100;
const LARGEST = 65536;
/* How many times longer four times the size may take: a linear reading takes 4, a quadratic one 16. */
const MOST = 9;
/* How often the two sizes of a step that fails are timed again before the test fails. */
const AGAIN = 8;

interface Sized<T> {
  input: T;
  /** Milliseconds of the fastest reading of it so far. */
  ms: number;
}

function time<T>(sized: Sized<T>, read: (input: T) => unknown): void {
  const from = process.hrtime.bigint();
  read(sized.input);
  sized.ms = Math.min(sized.ms, Number(process.hrtime.bigint() - from) / 1e6);
}

/**
 * Reads inputs of size 16, 32, and on to {@link LARGEST}: once a reading is long enough to time, four
 * times the size takes less than {@link MOST} times as long, on a slow machine as on a fast one. Load
 * on the machine slows a reading and never speeds it, so a step that fails is timed again, both sizes
 * in turn, each keeping its fastest reading; the first size that still fails ends the test.
 */
export function assertLinearTime<T>(make: (size: number) => T, read: (input: T) => unknown): void {
  let half: Sized<T> | undefined;
  let quarter: Sized<T> | undefined;
  for (let size = 16; size <= LARGEST; size *= 2) {
    const full: Sized<T> = { input: make(size), ms: Infinity };
    for (let turn = 0; turn < 3; turn += 1) time(full, read);
    const tooLong = (): boolean => full.ms >= SHORT_MS && full.ms >= (quarter?.ms ?? 0) * MOST;
    for (let turn = 0; turn < AGAIN && tooLong(); turn += 1) {
      if (quarter) time(quarter, read);
      time(full, read);
    }
    assert.ok(!tooLong(), `${full.ms.toFixed(0)} ms at size ${size}, ${(quarter?.ms ?? 0).toFixed(0)} ms at a quarter of it`);
    quarter = half;
    half = full;
  }
}
