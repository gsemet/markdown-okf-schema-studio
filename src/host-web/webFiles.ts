/**
 * The `FileSystem` port of the web host over the application's `files` (`StudioFiles`): the
 * application's POSIX paths, relative to its project root, are mapped to the internal absolute paths
 * the session works with (below {@link WEB_ROOT}) and back. Nothing outside the root is ever asked, no
 * `.comments.json` file is ever asked, nothing is ever written, and every answer is cached until
 * `refresh()`. No host API, no Node built-ins.
 */

import { globMatcher } from "../core/render/documentGlob";
import type { FileKind, FileStat, FileSystem } from "../host-api/fileSystem";
import type { FileSearch } from "../host-api/workspaceInfo";
import type { StudioFileEntry, StudioFiles } from "./types";

/** The internal folder the application's project root maps to. */
export const WEB_ROOT = "/project";
const ROOT_SEGMENTS = WEB_ROOT.split("/").filter((segment) => segment !== "");
const COMMENTS_SUFFIX = ".comments.json";

// @implements_req SwRS-MDOKFSTUDIO-EMBED-023
/**
 * The application's path of an internal path: POSIX, relative to the project root, `""` for the root
 * itself; undefined when the path leaves the root. `.` and `..` segments are resolved first. A
 * backslash is read as a separator and a drive letter dropped, so a path a Windows `node:path` made
 * of `/project/x` (the unit tests) maps like the browser's POSIX one.
 */
export function appPathOf(internal: string): string | undefined {
  const stack: string[] = [];
  for (const segment of internal.replace(/\\/gu, "/").replace(/^[A-Za-z]:(?=\/)/u, "").split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (stack.length === 0) return undefined;
      stack.pop();
    } else {
      stack.push(segment);
    }
  }
  if (stack.length < ROOT_SEGMENTS.length || ROOT_SEGMENTS.some((segment, index) => stack[index] !== segment)) return undefined;
  return stack.slice(ROOT_SEGMENTS.length).join("/");
}

/** The internal path of an application's path (`""` is the root). */
export function internalPathOf(appPath: string): string {
  return appPath === "" ? WEB_ROOT : `${WEB_ROOT}/${appPath}`;
}

/** True for a path an application may be given or may answer with: relative, POSIX, no `.` or `..`. */
export function isAppPath(path: string): boolean {
  if (path === "") return true;
  if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/** True for the sidecar file of comments, which the web host never reads. */
function isCommentsFile(appPath: string): boolean {
  return appPath.endsWith(COMMENTS_SUFFIX);
}

/** True for a name the application may list: one path segment, not a sidecar of comments. */
function isListedName(name: string): boolean {
  return typeof name === "string" && isAppPath(name) && name !== "" && !name.includes("/") && !isCommentsFile(name);
}

function notFound(path: string): Error {
  return Object.assign(new Error(`ENOENT: no such file or directory, '${path}'`), { code: "ENOENT" });
}

function readOnly(): Error {
  return Object.assign(new Error("The Studio writes no file."), { code: "EROFS" });
}

function parentOf(appPath: string): string {
  const index = appPath.lastIndexOf("/");
  return index < 0 ? "" : appPath.slice(0, index);
}

function nameOf(appPath: string): string {
  return appPath.slice(appPath.lastIndexOf("/") + 1);
}

/** The globs of an exclude expression (`{a,b}` is a list of two). */
function excludeMatchers(exclude: string | undefined): Array<(name: string) => boolean> {
  if (exclude === undefined) return [];
  const body = /^\{(.*)\}$/u.exec(exclude)?.[1] ?? exclude;
  return body.split(",").filter((glob) => glob !== "").map((glob) => globMatcher(glob));
}

/** The files port of the web host and what the rest of the host needs from it. */
export interface WebFiles extends FileSystem {
  /** Forgets every cached answer and moves the refresh generation on (`stat`'s `mtimeMs`). */
  refresh(): void;
  /** The refresh generation: 0 at the start, one more after each `refresh()`. */
  generation(): number;
  /** Records a file the instance knows exists (the shown document), for {@link WebFiles.seen}. */
  pin(internalPath: string): void;
  /** True when the path is pinned, or a `read` or `list` of this instance has seen it as a file. */
  seen(internalPath: string): boolean;
  /** The entries of a folder, by the application's path (`""` is the root); cached. */
  entries(appPath: string): Promise<StudioFileEntry[]>;
  /** The application's search; undefined when it gave none. Results leaving the root are dropped. */
  search(pattern: string, limit: number): Promise<string[]> | undefined;
  /** True when the application gave a `find`. */
  readonly canSearch: boolean;
  /**
   * The address of an image or media file as the page may load it; null when there is none. `fresh`
   * asks the application again instead of answering from the cache (an address that expired).
   */
  assetUrl(internalPath: string, fresh?: boolean): Promise<string | null>;
  /** The internal file paths matching `search`, for the workspace port. */
  findFiles(search: FileSearch, documentFolder: string): Promise<string[]>;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-002
// @implements_req SwRS-MDOKFSTUDIO-EMBED-008
// @implements_req SwRS-MDOKFSTUDIO-EMBED-011
/** Creates the files port over the application's `files`. */
export function createWebFiles(files: StudioFiles): WebFiles {
  let generation = 0;
  let reads = new Map<string, Promise<string | null>>();
  let lists = new Map<string, Promise<StudioFileEntry[]>>();
  let urls = new Map<string, Promise<string | null>>();
  let known = new Set<string>();
  const pinned = new Set<string>();

  const readText = (appPath: string): Promise<string | null> => {
    if (isCommentsFile(appPath)) return Promise.resolve(null);
    let read = reads.get(appPath);
    if (!read) {
      read = Promise.resolve().then(() => files.read(appPath)).then((text) => {
        if (typeof text !== "string") return null;
        known.add(appPath);
        return text;
      });
      reads.set(appPath, read);
      // A failure is not remembered: the next ask goes to the application again.
      read.catch(() => { if (reads.get(appPath) === read) reads.delete(appPath); });
    }
    return read;
  };

  const entries = (appPath: string): Promise<StudioFileEntry[]> => {
    let list = lists.get(appPath);
    if (!list) {
      list = Promise.resolve().then(() => files.list(appPath)).then((answer) => {
        const kept = (Array.isArray(answer) ? answer : []).filter((entry) => entry && isListedName(entry.name)
          && (entry.type === "file" || entry.type === "directory"));
        for (const entry of kept) if (entry.type === "file") known.add(appPath === "" ? entry.name : `${appPath}/${entry.name}`);
        return kept;
      });
      lists.set(appPath, list);
      list.catch(() => { if (lists.get(appPath) === list) lists.delete(appPath); });
    }
    return list;
  };

  const listedKind = async (appPath: string): Promise<"file" | "directory" | undefined> => {
    if (appPath === "") return "directory";
    try {
      return (await entries(parentOf(appPath))).find((entry) => entry.name === nameOf(appPath))?.type;
    } catch {
      return undefined;
    }
  };

  const insideRoot = (internal: string): string => {
    const appPath = appPathOf(internal);
    if (appPath === undefined || isCommentsFile(appPath)) throw notFound(internal);
    return appPath;
  };

  const directoryStat = (): FileStat => ({ kind: "directory", size: 0, mtimeMs: generation });
  const binaryMedia = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|mp4|webm|mp3|wav|ogg|woff2)$/iu;

  const port: WebFiles = {
    async stat(internal) {
      const appPath = insideRoot(internal);
      if (appPath === "") return directoryStat();
      if (binaryMedia.test(appPath)) {
        const kind = await listedKind(appPath);
        if (kind === "file") return { kind: "file", size: 0, mtimeMs: generation };
        if (kind === "directory") return directoryStat();
      }
      let text: string | null;
      try {
        text = await readText(appPath);
      } catch (error) {
        // A folder or binary asset (such as a PNG or GIF image) the application cannot read as text:
        // recognize its kind when its parent lists it.
        const kind = await listedKind(appPath);
        if (kind === "directory") return directoryStat();
        if (kind === "file") return { kind: "file", size: 0, mtimeMs: generation };
        throw error;
      }
      if (text === null) {
        const kind = await listedKind(appPath);
        if (kind === "directory") return directoryStat();
        if (kind === "file") return { kind: "file", size: 0, mtimeMs: generation };
        throw notFound(internal);
      }
      return { kind: "file", size: new TextEncoder().encode(text).length, mtimeMs: generation };
    },
    async readFile(internal) {
      const text = await readText(insideRoot(internal));
      if (text === null) throw notFound(internal);
      return new TextEncoder().encode(text);
    },
    async readFilePrefix(internal, maxBytes) {
      const text = await readText(insideRoot(internal));
      if (text === null) throw notFound(internal);
      return new TextEncoder().encode(text).subarray(0, maxBytes);
    },
    writeFile: () => Promise.reject(readOnly()),
    rename: () => Promise.reject(readOnly()),
    delete: () => Promise.reject(readOnly()),
    async readDirectory(internal) {
      const listed = await entries(insideRoot(internal));
      return listed.map((entry): [string, FileKind] => [entry.name, entry.type === "directory" ? "directory" : "file"]);
    },
    isSymbolicLink: () => Promise.resolve(false),
    realpath(internal) {
      try {
        return Promise.resolve(internalPathOf(insideRoot(internal)));
      } catch (error) {
        return Promise.reject(error);
      }
    },
    refresh() {
      generation += 1;
      reads = new Map();
      lists = new Map();
      urls = new Map();
      known = new Set();
    },
    generation: () => generation,
    pin: (internal) => { pinned.add(internalPathOf(appPathOf(internal) ?? "")); },
    seen(internal) {
      const appPath = appPathOf(internal);
      return appPath !== undefined && appPath !== "" && (pinned.has(internalPathOf(appPath)) || known.has(appPath));
    },
    entries,
    search: (pattern, limit) => files.find
      ? Promise.resolve().then(() => files.find!(pattern, limit)).then((found) =>
        (Array.isArray(found) ? found : []).filter((path) => typeof path === "string" && isAppPath(path) && path !== "" && !isCommentsFile(path)).slice(0, limit))
      : undefined,
    canSearch: files.find !== undefined,
    assetUrl(internal, fresh = false) {
      const appPath = appPathOf(internal);
      if (appPath === undefined || appPath === "" || isCommentsFile(appPath)) return Promise.resolve(null);
      let url = fresh ? undefined : urls.get(appPath);
      if (!url) {
        url = Promise.resolve().then(() => files.url(appPath)).then(
          (answer) => (typeof answer === "string" && /^(https?:|data:)/iu.test(answer) ? answer : null),
          () => null,
        );
        urls.set(appPath, url);
      }
      return url;
    },
    async findFiles(search, documentFolder) {
      const baseApp = appPathOf(search.base);
      if (baseApp === undefined) return [];
      const limit = Math.max(0, search.maxResults ?? 200);
      const excluded = excludeMatchers(search.exclude);
      const wanted = (relative: string): boolean => !excluded.some((matches) => matches(relative));
      const withinBase = (appPath: string): string | undefined => {
        if (baseApp === "") return appPath;
        return appPath.startsWith(`${baseApp}/`) ? appPath.slice(baseApp.length + 1) : undefined;
      };
      const found = port.search(baseApp === "" ? search.pattern : `${baseApp}/${search.pattern}`, limit);
      const matches: string[] = [];
      if (found) {
        for (const appPath of await found) {
          const relative = withinBase(appPath);
          if (relative !== undefined && wanted(relative)) matches.push(appPath);
        }
      } else {
        // No search of the application: the folder of the document only, through one `list`.
        const folder = appPathOf(documentFolder);
        const pattern = globMatcher(search.pattern);
        if (folder !== undefined) {
          for (const entry of await entries(folder)) {
            if (entry.type !== "file") continue;
            const appPath = folder === "" ? entry.name : `${folder}/${entry.name}`;
            const relative = withinBase(appPath);
            if (relative !== undefined && pattern(relative) && wanted(relative)) matches.push(appPath);
          }
        }
      }
      if (search.signal?.aborted) return [];
      return matches.slice(0, limit).map((appPath) => {
        known.add(appPath);
        return internalPathOf(appPath);
      });
    },
  };
  return port;
}
