/**
 * The steps of a long test, printed when the test does not pass: a test that runs out of its time
 * reports only that, not what it was waiting for.
 */
import type { TestContext } from "node:test";

const perTest = new WeakMap<TestContext, (name: string) => void>();

/**
 * Call the result with the name of each step as it begins. A test that fails, or runs out of its time,
 * then prints every step it reached and how long each took; the last one is the step it was in. Every
 * call with the same context adds to the same list.
 */
export function testSteps(t: TestContext): (name: string) => void {
  const known = perTest.get(t);
  if (known) return known;
  const reached: Array<{ name: string; start: number }> = [];
  // The signal aborts when the test ends, whatever its result. `passed` is in Node.js 24, not in its types.
  t.signal.addEventListener("abort", () => {
    if ((t as TestContext & { readonly passed?: boolean }).passed) return;
    const end = performance.now();
    const took = reached.map(({ name, start }, index) => `${name} ${Math.round((reached[index + 1]?.start ?? end) - start)} ms`);
    console.log(`Steps of "${t.name}", the last one unfinished: ${took.join("; ")}`);
  });
  const step = (name: string): void => { reached.push({ name, start: performance.now() }); };
  perTest.set(t, step);
  return step;
}
