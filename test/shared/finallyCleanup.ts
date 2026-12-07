/**
 * A `try`/`finally` that keeps the first error. A cleanup that clicks and waits (put edit mode
 * back, close an editor) can time out on the broken state a failure left, and a plain `finally`
 * then reports that timeout instead of the failure.
 */

/**
 * Runs `body`, then `cleanup` exactly once, whether the body passed or failed. Returns the body's
 * value. When the body failed, its error is thrown unchanged and an error of the cleanup is only
 * logged, on one line naming `label`. When the body passed, an error of the cleanup is thrown: the
 * next scenarios would start in the wrong state.
 */
export async function withCleanup<T>(
  body: () => Promise<T>,
  cleanup: () => Promise<unknown>,
  label: string,
): Promise<T> {
  let value: T;
  try {
    value = await body();
  } catch (error) {
    try {
      await cleanup();
    } catch (cleanupError) {
      const oneLine = String(cleanupError).replace(/\s*[\r\n]+\s*/gu, " ");
      console.error(`cleanup "${label}" failed after an earlier error: ${oneLine}`);
    }
    throw error;
  }
  await cleanup();
  return value;
}
