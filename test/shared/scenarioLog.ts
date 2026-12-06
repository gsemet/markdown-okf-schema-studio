/**
 * One log line per real-input scenario, like the visual job's `passed: <group>/<id>`: the integration
 * log then says which scenario passed or failed, and how long it took, instead of staying silent
 * until the step ends. No vscode: unit-testable with an injected clock and log.
 */

export interface ScenarioLogOptions {
  readonly log?: (line: string) => void;
  readonly now?: () => number;
}

/**
 * Runs one scenario. Prints `passed: <group>/<name> (<ms> ms)` when it ends and
 * `failed: <group>/<name>: <message>` when it throws, then rethrows the error unchanged.
 */
export async function loggedScenario<T>(
  group: string,
  name: string,
  scenario: () => Promise<T>,
  options: ScenarioLogOptions = {},
): Promise<T> {
  const log = options.log ?? ((line: string) => console.log(line));
  const now = options.now ?? Date.now;
  const startedAt = now();
  try {
    const result = await scenario();
    log(`passed: ${group}/${name} (${now() - startedAt} ms)`);
    return result;
  } catch (error) {
    log(`failed: ${group}/${name}: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}
