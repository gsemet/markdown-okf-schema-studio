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
/* How often each size of a step is timed before it is judged. */
const FIRST = 3;
/* How often the two sizes of a step that fails are timed again before the test fails. */
const AGAIN = 8;
/*
 * One timing of the quarter holds four readings of it, so it lasts as long as one reading of the full
 * size when the reading is linear. On a core the test shares, a short timing can fit in a free slice
 * and a long one cannot: compared with each other, a linear reading looks far more than linear.
 */
const PARTS = 4;

/** Milliseconds of `times` readings of `input`, as one timing. */
function timed<T>(input: T, read: (input: T) => unknown, now: () => number, times = 1): number {
  const from = now();
  for (let turn = 0; turn < times; turn += 1) read(input);
  return now() - from;
}

const clock = (): number => Number(process.hrtime.bigint()) / 1e6;

/**
 * Reads inputs of size 16, 32, and on to {@link LARGEST}: once a reading is long enough to time, four
 * times the size takes less than {@link MOST} times as long, on a slow machine as on a fast one. Load
 * on the machine slows a reading and never speeds it, so both sizes are timed as often, in turn, each
 * keeping its fastest timing, and a step that fails is timed again; the first size that still fails
 * ends the test. `now` is the clock in milliseconds.
 */
export function assertLinearTime<T>(
  make: (size: number) => T,
  read: (input: T) => unknown,
  now: () => number = clock,
): void {
  let half: { input: T } | undefined;
  let quarter: { input: T } | undefined;
  for (let size = 16; size <= LARGEST; size *= 2) {
    const input = make(size);
    /* The fastest timings: of the full size, and of PARTS readings of the quarter, 0 with no quarter. */
    let full = Infinity;
    let parts = quarter ? Infinity : 0;
    /* The quarter is timed only for a reading long enough, as often as the full size, in turn with it. */
    const sample = (): void => {
      full = Math.min(full, timed(input, read, now));
      if (quarter && full >= SHORT_MS) parts = Math.min(parts, timed(quarter.input, read, now, PARTS));
    };
    for (let turn = 0; turn < FIRST; turn += 1) sample();
    const tooLong = (): boolean => full >= SHORT_MS && full * PARTS >= parts * MOST;
    for (let turn = 0; turn < AGAIN && tooLong(); turn += 1) sample();
    assert.ok(!tooLong(),
      `${full.toFixed(0)} ms at size ${size}, ${parts.toFixed(0)} ms for ${PARTS} readings at a quarter of it`);
    quarter = half;
    half = { input };
  }
}
