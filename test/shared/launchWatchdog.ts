/**
 * Launcher side of the hang watchdog (hangWatchdog.ts). It watches one VS Code launch from the
 * parent Node process, where timers still fire when the extension host or the renderer is frozen:
 * no heartbeat change for HEARTBEAT_STALE_MS after the first one, or a launch past its deadline,
 * means a hang; a launch whose root process is gone while the launch is still pending is lost (no
 * deadline to wait for). It then writes a dump (hangDump.ts) while the launch directories still exist,
 * SIGKILLs the VS Code process tree and fails the launch with the last heartbeat step.
 *
 * No vscode: unit-testable against any child process.
 */
import * as fs from "node:fs";

import { HANG_DUMP_ROOT, listProcesses, processTree, writeHangDump, type ProcessEntry } from "./hangDump";
import {
  HEARTBEAT_STALE_MS,
  launchDeadlineMs,
  readHeartbeat,
  WATCHDOG_POLL_MS,
  watchdogVerdict,
  type Heartbeat,
} from "./hangWatchdog";

export interface LaunchWatchdogOptions {
  /** Names the launch in errors and in the dump folder (for example the suite file). */
  readonly name: string;
  /** Put in front of the step in the dump folder name, to tell launches of one suite apart. */
  readonly dumpLabel?: string;
  /** Heartbeat file the extension host writes; undefined = deadline only (no host suite). */
  readonly heartbeatFile?: string;
  /** The launch's user-data directory: its logs go in the dump, its processes are matched by it. */
  readonly userDataDirectory?: string;
  readonly cdpPort?: number | string;
  /** Pid of the spawned VS Code, when the launcher spawned it itself. */
  readonly rootPid?: () => number | undefined;
  /**
   * Whether a pid is alive (default: `process.kill(pid, 0)`). A launch whose root process is gone on
   * two consecutive polls while the launch is still pending is lost: it fails at once, without
   * waiting for its deadline. The second poll is the grace for a launch that ends by killing its own
   * window and settles within a poll.
   */
  readonly processAlive?: (pid: number) => boolean;
  /**
   * The step a launch without a heartbeat is at (the reload campaign records it). Named in every
   * failure line, instead of "no heartbeat was ever written".
   */
  readonly progress?: () => string | undefined;
  /** Command-line markers of the launch's processes (default: the user-data directory). */
  readonly processMatchers?: readonly string[];
  readonly staleMs?: number;
  readonly deadlineMs?: number;
  /**
   * False when the deadline is the end of a time budget, not a sign of a hang: a launch it ends is
   * killed with no dump, which would run past the budget (up to DUMP_TOTAL_TIMEOUT_MS). Default: true.
   */
  readonly dumpOnDeadline?: boolean;
  readonly pollMs?: number;
  readonly dumpRoot?: string;
  /** Off in unit tests (no CDP, no root-window capture). */
  readonly screenshots?: boolean;
  /** Process list of the dump and the kill (default: the machine's own), for unit tests with made-up pids. */
  readonly listProcesses?: () => Promise<ProcessEntry[]>;
  readonly log?: (line: string) => void;
}

/** Kills (SIGKILL) the processes of a launch; returns the pids it signalled. */
export async function killProcessTree(rootPids: readonly number[], matchers: readonly string[],
  list: () => Promise<ProcessEntry[]> = listProcesses): Promise<number[]> {
  let processes: ProcessEntry[];
  try {
    processes = await list();
  } catch {
    processes = [];
  }
  const pids = new Set(processTree(processes, rootPids, matchers).map((entry) => entry.pid));
  for (const pid of rootPids) pids.add(pid);
  pids.delete(process.pid);
  const killed: number[] = [];
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGKILL");
      killed.push(pid);
    } catch {
      // Already gone.
    }
  }
  return killed;
}

/** Whether a process exists (a pid we may not signal still exists). */
export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Where a launch was when the watchdog fired: its last heartbeat, else the step it recorded. */
export function describeProgress(heartbeat: Heartbeat | undefined, step: string | undefined): string {
  if (heartbeat !== undefined) {
    return `last heartbeat step: ${heartbeat.step}, marker: ${heartbeat.marker} (suite ${heartbeat.suite}, host pid ${heartbeat.pid})`;
  }
  return step === undefined
    ? "no heartbeat was ever written (the suite did not start)"
    : `no heartbeat (this launch writes none); last campaign step: ${step}`;
}

/**
 * Runs `launch` under the watchdog. Resolves or rejects as the launch does, unless the watchdog
 * fires first: then the launch is dumped and killed, and this rejects with the reason.
 */
export async function watchLaunch<T>(options: LaunchWatchdogOptions, launch: Promise<T>): Promise<T> {
  const staleMs = options.staleMs ?? HEARTBEAT_STALE_MS;
  const deadlineMs = options.deadlineMs ?? launchDeadlineMs();
  const pollMs = options.pollMs ?? WATCHDOG_POLL_MS;
  const log = options.log ?? ((line: string) => console.error(line));
  const startedAt = Date.now();
  let lastHeartbeat: Heartbeat | undefined;
  let lastHeartbeatAt: number | undefined;
  let timer: NodeJS.Timeout | undefined;
  let firing = false;
  let lostPolls = 0;
  const alive = options.processAlive ?? isProcessAlive;
  launch.catch(() => undefined); // the launch fails once the watchdog kills it: the watchdog reports why
  const fired = new Promise<never>((_, reject) => {
    const poll = async (): Promise<void> => {
      if (firing) return;
      if (options.heartbeatFile !== undefined) {
        const heartbeat = readHeartbeat(options.heartbeatFile);
        if (heartbeat !== undefined && heartbeat.time !== lastHeartbeat?.time) {
          lastHeartbeat = heartbeat;
          lastHeartbeatAt = Date.now();
        }
      }
      const watched = options.rootPid?.();
      lostPolls = watched !== undefined && !alive(watched) ? lostPolls + 1 : 0;
      const lost = lostPolls >= 2 ? watched : undefined;
      const verdict = watchdogVerdict({ now: Date.now(), startedAt, lastHeartbeatAt, staleMs, deadlineMs });
      if (verdict === undefined && lost === undefined) return;
      firing = true;
      clearInterval(timer);
      const where = describeProgress(lastHeartbeat, options.progress?.());
      const reason = lost !== undefined
        ? `LAUNCH LOST: ${options.name}: the VS Code process ${lost} exited while the launch was still running; ${where}`
        : verdict?.kind === "stale"
          ? `LAUNCH HANG: ${options.name}: no extension host heartbeat for ${Math.round(verdict.silentMs / 1000)} s `
            + `(frozen extension host or renderer); ${where}`
          : `LAUNCH TIMEOUT: ${options.name} exceeded its ${deadlineMs} ms deadline (STUDIO_LAUNCH_TIMEOUT_MS); ${where}`;
      log(reason);
      // Read when firing: a launcher that spawns VS Code itself knows its directories only then.
      const matchers = options.processMatchers ?? (options.userDataDirectory ? [options.userDataDirectory] : []);
      // A root process that is gone is not signalled: its pid may belong to another process by now.
      const rootPid = lost === undefined ? options.rootPid?.() : undefined;
      const rootPids = rootPid === undefined ? [] : [rootPid];
      const takeDump = async (): Promise<string> => {
        if (lost === undefined && verdict?.kind === "deadline" && options.dumpOnDeadline === false) {
          return "none (the deadline was the end of a time budget)";
        }
        try {
          return await writeHangDump({
            root: options.dumpRoot ?? HANG_DUMP_ROOT,
            // The label goes first: the folder name is cut, and the same step runs in several launches.
            step: [options.dumpLabel, lastHeartbeat?.step ?? options.progress?.() ?? options.name].filter(Boolean).join("-"),
            reason,
            userDataDirectory: options.userDataDirectory,
            heartbeatFile: options.heartbeatFile,
            cdpPort: options.cdpPort,
            rootPids,
            processMatchers: matchers,
            screenshots: options.screenshots,
            listProcesses: options.listProcesses,
          });
        } catch (error) {
          return `no dump (${String(error)})`;
        }
      };
      const dump = await takeDump();
      const killed = await killProcessTree(rootPids, matchers, options.listProcesses);
      reject(new Error(`${reason}; dump: ${dump}; killed VS Code processes: ${killed.join(", ") || "none found"}`));
    };
    timer = setInterval(() => void poll(), pollMs);
  });
  try {
    return await Promise.race([launch, fired]);
  } finally {
    clearInterval(timer);
  }
}

/** Removes a heartbeat file left by an earlier launch, so it cannot count as this one's. */
export function resetHeartbeat(file: string): void {
  fs.rmSync(file, { force: true });
}
