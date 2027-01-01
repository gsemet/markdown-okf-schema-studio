/**
 * Waits and reads on a preview frame that the webview may replace meanwhile: an error that only says
 * the frame is gone means "not yet", any other error throws.
 *
 * No vscode, no playwright: unit-testable.
 */

/** The errors of a read or an action on a preview frame that the webview replaced meanwhile. */
const REPLACED_FRAME =
  /frame.*detach|execution context was destroyed|cannot find context with specified id|no visible Studio webview frame/iu;

/** Polls until `predicate` is true; a predicate that met a replaced frame is asked again. */
export async function waitFor(
  description: string,
  predicate: () => boolean | Promise<boolean>,
  timeoutMs = 15_000,
  explain?: () => Promise<string>,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lost = "";
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch (error) {
      // The webview may replace its frame while it is read or acted on: try again until the deadline.
      if (!REPLACED_FRAME.test(String(error))) throw error;
      lost = ` Last frame error: ${String(error)}`;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${description}.${lost}${explain ? ` State: ${await explain()}` : ""}`);
}

/**
 * The value of one read or action on a frame, run again when the webview replaced the frame
 * meanwhile. `use` must take a fresh frame at each call. An input already sent may be sent again on
 * the fresh page, and the run can still pass.
 */
export async function onFrameThatStays<T>(use: () => Promise<T>, timeoutMs?: number): Promise<T> {
  let done: { value: T } | undefined;
  await waitFor("a Studio webview frame that stays", async () => {
    done = { value: await use() };
    return true;
  }, timeoutMs);
  return done!.value;
}
