/**
 * The `ProcessRunner` port: runs an external program (PlantUML on Java, Sphinx through `uv`).
 * Optional: a host that cannot start processes says so in its capabilities, and the features that
 * need one report it instead of failing.
 */

/** How to run a program. */
export interface ProcessOptions {
  /** Working directory (a file system path). */
  cwd?: string;
  /** Environment variables for the program: on top of the host's environment unless `inheritEnvironment` is false. */
  env?: Record<string, string>;
  /**
   * False: the program gets `env` only and inherits nothing from the host's environment (the caller
   * lists every variable the program needs, `PATH` included). Absent or true: `env` is added to the
   * host's own environment.
   */
  inheritEnvironment?: boolean;
  /** Text written to the program's standard input, which is then closed. */
  input?: string;
  /** Stops the program after this many milliseconds. */
  timeoutMs?: number;
  /** Stops the program when aborted. */
  signal?: AbortSignal;
  /**
   * Largest standard output, in bytes. The program is stopped as soon as it writes more, and the
   * result has `outputExceeded` set (its `stdout` then holds only what was read before).
   */
  maxStdoutBytes?: number;
  /**
   * Largest standard error kept, in characters. The rest is dropped (the program keeps running)
   * and the result has `stderrTruncated` set.
   */
  maxStderrChars?: number;
}

/** How a program ended. */
export interface ProcessResult {
  /** The exit code; null when the program was stopped by a signal. */
  exitCode: number | null;
  /** The name of the signal that ended the program (`SIGTERM`), when the host reports it. */
  signal?: string;
  /** True when the program was stopped by the timeout or the abort signal. */
  stopped: boolean;
  stdout: string;
  stderr: string;
  /** True when the program was stopped for writing more than `maxStdoutBytes`. */
  outputExceeded?: boolean;
  /** True when `stderr` was cut at `maxStderrChars`. */
  stderrTruncated?: boolean;
}

/** Starts programs. */
export interface ProcessRunner {
  /** The environment of the machine the programs run on; its `PATH` and `JAVA_HOME` find them. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** That machine's platform, as Node names it (`win32`, `linux`, `darwin`). */
  readonly platform: string;
  /** Runs `command` with `args` and resolves when it ended; rejects when it could not be started. */
  run(command: string, args: readonly string[], options?: ProcessOptions): Promise<ProcessResult>;
}
