/**
 * End of an integration or acceptance run (`test/integration/run-tests.ts`). Once every launch has
 * ended and the manifest is written, nothing may keep the runner, hence the CI job, alive: a
 * download of VS Code that is aborted and retried (`@vscode/test-electron`) leaves its `tar | gzip`
 * children waiting on an open pipe, and the runner then sat until the step timeout with no VS Code
 * process alive (CR 288, run 43075537311, 7.5 minutes after the manifest said `passed`).
 *
 * The runner names the handles that still held it, so the leak shows in the log, then exits with the
 * run's own exit code. No vscode, no process: the effects are injected, so it is unit-testable.
 */

/** Handles every healthy runner holds at its end: the terminal, and the three standard streams as pipes. */
const USUAL = new Set(["TTYWrap", "Immediate"]);
const STANDARD_PIPES = 3;

export interface RunEnd {
  /** `process.exitCode` of the runner: 0 or undefined is a pass. */
  readonly exitCode: number | string | null | undefined;
  /** `process.getActiveResourcesInfo()`: the handles and requests that keep the event loop alive. */
  readonly activeResources: readonly string[];
  readonly exit: (code: number) => void;
  readonly log: (line: string) => void;
}

/** The handles that are not part of a healthy end, as `name xN`; empty when nothing unusual holds the runner. */
export function unusualHandles(activeResources: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const name of activeResources) counts.set(name, (counts.get(name) ?? 0) + 1);
  const found: string[] = [];
  for (const [name, count] of [...counts].sort(([a], [b]) => a.localeCompare(b))) {
    if (USUAL.has(name)) continue;
    const unusual = name === "PipeWrap" ? count - STANDARD_PIPES : count;
    if (unusual > 0) found.push(`${name} x${count}`);
  }
  return found;
}

/**
 * Logs the unusual handles that remain, if any, then exits with the run's exit code. Call it after
 * the manifest is written and every launch has ended.
 */
export function finishRun(end: RunEnd): void {
  const unusual = unusualHandles(end.activeResources);
  if (unusual.length > 0) {
    end.log(`RUNNER EXIT: every launch has ended but ${unusual.join(", ")} still held the process; exiting now`
      + " (a leftover child of an aborted VS Code download is the usual cause)");
  }
  const code = typeof end.exitCode === "number" ? end.exitCode : Number(end.exitCode ?? 0);
  end.exit(Number.isInteger(code) ? code : 1);
}

/** `finishRun` on the real process. */
export function finishProcess(): void {
  finishRun({
    exitCode: process.exitCode,
    activeResources: process.getActiveResourcesInfo(),
    exit: (code) => process.exit(code),
    log: (line) => console.error(line),
  });
}
