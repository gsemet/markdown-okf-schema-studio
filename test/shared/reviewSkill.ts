/**
 * The agent's side of the review skill, for the walks of use case REVIEW-008: the commands are read
 * from the shipped `skills/review/SKILL.md` and run as that file writes them, so a command the skill
 * no longer gives fails the walk.
 */
import { type ChildProcessWithoutNullStreams, spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

/** The commands of the skill, as SKILL.md writes them. */
export interface ReviewSkill {
  readonly folder: string;
  /** The wait of an agent whose host wakes it on each line, and the wait of one without. */
  readonly streamWait: string;
  readonly oneShotWait: string;
  readonly list: string;
  readonly reply: string;
  /** The option of the first start of a review. */
  readonly firstStart: string;
  /** The scripts the skill lets the agent run without asking the writer. */
  readonly ownScripts: readonly string[];
}

/** What a walk fills into a command. */
export interface Filled {
  file: string;
  thread?: string;
  body?: string;
}

export function readReviewSkill(folder: string): ReviewSkill {
  const text = fs.readFileSync(path.join(folder, "SKILL.md"), "utf8").replace(/\s+/gu, " ");
  const found = (what: string, pattern: RegExp): string[] => {
    const match = pattern.exec(text);
    if (!match) throw new Error(`the review skill no longer gives ${what}`);
    return match.slice(1);
  };
  return {
    folder,
    streamWait: found("the command of the stream wait", /\*\*stream wait\*\*\. Start `(uv run [^`]*)`/u)[0]!,
    oneShotWait: found("the command of the one-shot wait", /\*\*one-shot wait\*\*\. Run `(uv run [^`]*)`/u)[0]!,
    list: found("the command that lists the threads", /`(uv run [^`]*comment\.py list [^`]*)`/u)[0]!,
    reply: found("the command that replies", /```bash (uv run [^`]*comment\.py reply [^`]*?) ```/u)[0]!,
    firstStart: found("the option of the first start", /Add `([^`]+)` on the first start of the review only/u)[0]!,
    ownScripts: found("the commands that need no question", /skill's own commands \(`([^`]+)`, `([^`]+)`\)/u),
  };
}

/** The words of `command` with its places filled; `added` are the options only a test needs. */
function words(skill: ReviewSkill, command: string, filled: Filled, added: readonly string[]): string[] {
  const parts = command.replace("<skill folder>", "SKILL_FOLDER").match(/"[^"]*"|\S+/gu) ?? [];
  const values = parts.map((part) => {
    if (part.startsWith("SKILL_FOLDER/")) {
      const script = part.slice("SKILL_FOLDER/".length);
      if (!skill.ownScripts.includes(path.posix.basename(script))) {
        throw new Error(`the skill asks before it runs ${script}`);
      }
      return path.join(skill.folder, ...script.split("/"));
    }
    if (part === "FILE" || part === "FILE...") return filled.file;
    if (part === "THREAD_ID" && filled.thread !== undefined) return filled.thread;
    if (part.startsWith("\"") && filled.body !== undefined) return filled.body;
    return part;
  });
  return [...values, ...added];
}

export interface SkillResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export interface SkillRun {
  readonly done: Promise<SkillResult>;
  readonly stdout: () => string;
  readonly running: () => boolean;
  /** Ends the processes this run started: `uv` leaves its script running when it alone is ended. */
  readonly stop: () => void;
}

/** Starts a command of the skill in the writer's folder, as the agent's shell would. */
export function startSkillCommand(
  skill: ReviewSkill, command: string, filled: Filled, cwd: string, added: readonly string[] = [],
): SkillRun {
  const [program, ...args] = words(skill, command, filled, added);
  console.log(`review skill: ${command}${added.length > 0 ? `  [test adds: ${added.filter((word) =>
    !path.isAbsolute(word)).join(" ")}]` : ""}`);
  // A group of its own, outside Windows, so that stop() reaches the script too.
  const child: ChildProcessWithoutNullStreams = spawn(program!, args, { cwd, detached: process.platform !== "win32" });
  let stdout = "";
  let stderr = "";
  let running = true;
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
  const done = new Promise<SkillResult>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => {
      running = false;
      resolve({ code, stdout, stderr });
    });
  });
  const stop = (): void => {
    if (!running || child.pid === undefined) return;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
    else process.kill(-child.pid, "SIGTERM");
  };
  return { done, stdout: () => stdout, running: () => running, stop };
}

/** True once a watcher has recorded what it starts from, so that a save after this is a change. */
export const watcherStarted = (stateFolder: string): boolean =>
  fs.existsSync(stateFolder) && fs.readdirSync(stateFolder).some((name) => !name.startsWith(".tmp-"));
