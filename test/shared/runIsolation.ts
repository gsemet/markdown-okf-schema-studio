/**
 * Everything that must be unique per real-window run so that several runs can use the same
 * checkout at the same time: instance id, VS Code user-data and extensions directories, CDP port
 * and evidence folder (the folder name comes from `EvidenceStore`, which uses `instanceId`).
 * No vscode, no playwright: unit-testable.
 */
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";

/** Sortable, unique per run: `20261023T031500Z-a1b2c3d4`. */
export function newInstanceId(now: Date = new Date(), random: Buffer = randomBytes(4)): string {
  const stamp = now.toISOString().replace(/[-:]/gu, "").replace(/\.\d+Z$/u, "Z");
  return `${stamp}-${random.toString("hex")}`;
}

/** Instance id from the environment (`STUDIO_E2E_INSTANCE`, set by the runner) or a new one. */
export function instanceIdFromEnvironment(environment: NodeJS.ProcessEnv = process.env): string {
  const value = environment.STUDIO_E2E_INSTANCE;
  return value !== undefined && /^[A-Za-z0-9_-]{6,64}$/u.test(value) ? value : newInstanceId();
}

/** A loopback TCP port nobody listens on right now. */
export function freePort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

export interface RunDirectories {
  readonly instanceId: string;
  readonly userDataDirectory: string;
  readonly extensionsDirectory: string;
  dispose(): void;
}

/** Short, still unique tag of an instance for folder names (VS Code sockets live in the user-data dir). */
export function instanceTag(instanceId: string): string {
  return instanceId.slice(-8);
}

/**
 * Parent of the per-launch directories. Short on purpose: VS Code puts Unix sockets below the
 * user-data directory and macOS limits a socket path to about 100 characters, which the long
 * default temporary directory (`/var/folders/...`) would exceed.
 */
export function shortTemporaryRoot(): string {
  return process.platform === "win32" ? os.tmpdir() : "/tmp";
}

/**
 * The folder where the suites write the fixtures that must lie inside a trusted window's workspace:
 * the temporary root itself, except on Windows, a folder of its own below it. The Windows temporary
 * folder is private to the user and never emptied: opened as a workspace folder, its files (more
 * than a million on a development machine) leave the extension host unresponsive.
 */
export function fixtureRoot(temporaryRoot: string = shortTemporaryRoot(),
  platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? path.win32.join(temporaryRoot, "studio-fixtures") : temporaryRoot;
}

/**
 * The `.code-workspace` of a trusted window: the checkout under test, then the fixture folder. A
 * fixture is inside the workspace only when that folder and the fixture come from the same root,
 * drive letter included, so the launcher and the suites both take it from `fixtureRoot`.
 */
export function trustedWorkspaceDefinition(workspaceRoot: string, temporaryRoot: string,
  platform: NodeJS.Platform = process.platform) {
  return {
    folders: [{ path: workspaceRoot }, { path: fixtureRoot(temporaryRoot, platform) }],
    settings: {
      "editor.scrollBeyondLastLine": false,
      "editor.minimap.enabled": false,
      "workbench.startupEditor": "none",
    },
  };
}

/** The longest cache folder under which Windows can still open the files of a VS Code build. */
const WINDOWS_VSCODE_CACHE_LIMIT = 80;

/**
 * Where the downloaded VS Code is kept: undefined keeps `@vscode/test-electron`'s `.vscode-test` in
 * the checkout. Windows refuses a path of 260 characters or more and VS Code's TextMate worker lies
 * 171 characters below the cache folder, so under a long checkout path (a worktree) VS Code cannot
 * load it ("Failed to fetch dynamically imported module"): the cache then goes to the local
 * application data folder (`%LOCALAPPDATA%`, else its usual place in the home folder), shared by
 * every such checkout, and never to the temporary folder, which cleaners empty.
 */
export function vscodeCachePath(checkout: string, platform: NodeJS.Platform = process.platform,
  localData: string = process.env.LOCALAPPDATA ?? path.win32.join(os.homedir(), "AppData", "Local")): string | undefined {
  if (platform !== "win32" || path.win32.join(checkout, ".vscode-test").length <= WINDOWS_VSCODE_CACHE_LIMIT) return undefined;
  return path.win32.join(localData, "studio-vscode-test");
}

/**
 * Fresh user-data and extensions directories for one VS Code launch, named after the instance so a
 * leftover is attributable. `dispose` removes both.
 */
export function createRunDirectories(instanceId: string, parent: string = shortTemporaryRoot()): RunDirectories {
  const userDataDirectory = fs.mkdtempSync(path.join(parent, `studio-${instanceTag(instanceId)}-d-`));
  const extensionsDirectory = fs.mkdtempSync(path.join(parent, `studio-${instanceTag(instanceId)}-x-`));
  return {
    instanceId,
    userDataDirectory,
    extensionsDirectory,
    dispose(): void {
      fs.rmSync(userDataDirectory, { recursive: true, force: true });
      fs.rmSync(extensionsDirectory, { recursive: true, force: true });
    },
  };
}
