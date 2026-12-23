import * as path from "../path/hostPath";

import type { FileKind, FileSystem } from "../files/fileSystem";

/** What the glob asks of the file system: a directory listing, and whether an entry is a symbolic link. */
export type GlobFiles = Pick<FileSystem, "readDirectory" | "isSymbolicLink">;

const DOCUMENT_EXTENSIONS = new Set([".md", ".markdown", ".myst"]);
const SKIPPED_DIRECTORIES = new Set(["node_modules", ".git", "_build", "out"]);
export const MAX_GLOB_MATCHES = 200;
const MAX_GLOB_DIRECTORIES = 400;
const MAX_GLOB_DEPTH = 8;

/** Whether one code point of a name is accepted. */
type Accepts = (char: string) => boolean;

/** One place of a glob: what it reads to stay there or to go on, and the places it reaches reading nothing. */
interface GlobStep {
  stay?: Accepts;
  pass?: Accepts;
  skips?: readonly number[];
}

const notSlash: Accepts = (char) => char !== "/";
const notLineEnd: Accepts = (char) => !/[\n\r\u2028\u2029]/u.test(char);
const slash: Accepts = (char) => char === "/";

function inClass(set: string): Accepts {
  let one: RegExp | undefined;
  return (char) => (one ??= new RegExp(`^${set}$`, "u")).test(char);
}

/** Adds to `places` those reached from them by reading nothing; all of those lie further on. */
function skipAhead(places: Uint8Array, steps: readonly GlobStep[]): void {
  steps.forEach((step, at) => {
    if (places[at]) for (const skip of step.skips ?? []) places[at + skip] = 1;
  });
}

/** Reads `name` once, keeping every place of the glob it can be at: no backtracking. */
function matchSteps(steps: readonly GlobStep[], name: string): boolean {
  let places = new Uint8Array(steps.length + 1);
  let next = new Uint8Array(steps.length + 1);
  places[0] = 1;
  skipAhead(places, steps);
  for (const char of name) {
    next.fill(0);
    let alive = false;
    for (let at = 0; at < steps.length; at += 1) {
      if (!places[at]) continue;
      const { stay, pass } = steps[at]!;
      if (stay?.(char)) { next[at] = 1; alive = true; }
      if (pass?.(char)) { next[at + 1] = 1; alive = true; }
    }
    if (!alive) return false;
    skipAhead(next, steps);
    [places, next] = [next, places];
  }
  return places[steps.length] === 1;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
/**
 * Compiles a Sphinx-style document glob (`*`, `**`, `**` followed by `/`, `?`, `[abc]`, `[!abc]`)
 * into a test of a whole name, in time proportional to pattern length x name length. A glob with a
 * class that starts with `]` matches nothing. An invalid class throws a `SyntaxError`.
 */
export function globMatcher(pattern: string): (name: string) => boolean {
  // The same glob as an anchored expression: built to refuse what is not valid, never run.
  let expression = "";
  const steps: GlobStep[] = [];
  for (let index = 0; index < pattern.length; index += 1) {
    const char = String.fromCodePoint(pattern.codePointAt(index)!);
    if (char === "*") {
      if (pattern[index + 1] === "*") {
        index += 1;
        if (pattern[index + 1] === "/") {
          index += 1;
          expression += "(?:.*/)?";
          steps.push({ skips: [1, 2] }, { stay: notLineEnd, pass: slash });
        } else {
          expression += ".*";
          steps.push({ stay: notLineEnd, skips: [1] });
        }
      } else {
        expression += "[^/]*";
        steps.push({ stay: notSlash, skips: [1] });
      }
    } else if (char === "?") {
      expression += "[^/]";
      steps.push({ pass: notSlash });
    } else if (char === "[" && pattern[index + 1] === "]") {
      return () => false;
    } else {
      const close = char === "[" ? pattern.indexOf("]", index + 2) : -1;
      if (close === -1) {
        expression += char.replace(/[.+^${}()|[\\]/gu, "\\$&");
        steps.push({ pass: (read) => read === char });
        index += char.length - 1;
      } else {
        const set = `[${pattern.slice(index + 1, close).replace(/^!/u, "^").replace(/\\/gu, "\\\\")}]`;
        expression += set;
        steps.push({ pass: inClass(set) });
        index = close;
      }
    }
  }
  new RegExp(`^${expression}$`, "u");
  return (name) => matchSteps(steps, name);
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
/**
 * Lists the Markdown documents below `baseDirectory` whose path (without extension) matches the
 * glob, as sorted posix requests relative to it, extension included. Bounded in matches,
 * directories and depth; `allow` vets each candidate request (the resource policy).
 */
export async function listGlobDocuments(
  files: GlobFiles,
  pattern: string,
  baseDirectory: string,
  allow: (request: string) => boolean | Promise<boolean>,
  excludePath?: string,
): Promise<string[]> {
  const normalized = pattern.replace(/\\/gu, "/").replace(/^\.\//u, "");
  if (normalized.startsWith("/") || normalized.split("/").includes("..")) return [];
  const segments = normalized.split("/");
  const fixed: string[] = [];
  for (const segment of segments.slice(0, -1)) {
    if (/[*?[]/u.test(segment)) break;
    fixed.push(segment);
  }
  const wanted = globMatcher(normalized);
  const recursive = normalized.includes("**");
  const depthLimit = recursive ? MAX_GLOB_DEPTH : segments.length - fixed.length;
  const matches: string[] = [];
  let directories = 0;

  // A symbolic link is never listed nor walked (the listing reports the kind of its target).
  const isLink = (request: string): Promise<boolean> =>
    files.isSymbolicLink(path.join(baseDirectory, request)).catch(() => true);

  const walk = async (relative: string, depth: number): Promise<void> => {
    if (depth > depthLimit || directories >= MAX_GLOB_DIRECTORIES || matches.length >= MAX_GLOB_MATCHES) return;
    directories += 1;
    let entries: Array<[string, FileKind]>;
    try {
      entries = await files.readDirectory(path.join(baseDirectory, relative));
    } catch {
      return;
    }
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    for (const [name, kind] of entries) {
      if (matches.length >= MAX_GLOB_MATCHES) return;
      const request = relative ? `${relative}/${name}` : name;
      if (kind === "directory") {
        if (!name.startsWith(".") && !SKIPPED_DIRECTORIES.has(name) && !(await isLink(request))) {
          await walk(request, depth + 1);
        }
        continue;
      }
      const extension = path.extname(name).toLowerCase();
      if (kind !== "file" || !DOCUMENT_EXTENSIONS.has(extension) || name.startsWith(".")) continue;
      const docname = request.slice(0, request.length - extension.length);
      if (!wanted(docname) && !wanted(request)) continue;
      if (excludePath && path.resolve(baseDirectory, request) === path.resolve(excludePath)) continue;
      if (await isLink(request)) continue;
      if (await allow(request)) matches.push(request);
    }
  };

  await walk(fixed.join("/"), 1);
  return matches.sort();
}
