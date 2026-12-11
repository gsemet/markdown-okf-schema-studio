/**
 * `node:path` for the browser build of core and session: scripts/tsconfig.browser.json and
 * scripts/check-browser-build.mjs map `node:path` here, so only the browser build uses it (the one
 * importer is `hostPath.ts`). The default flavour is posix and the working directory is `/`, since a
 * page has none; `posix` and `win32` give the results of Node's, and test/core/path/browserPath.test.ts
 * compares them on a table of cases.
 *
 * Adapted from `lib/path.js` of Node.js, Copyright Node.js contributors, MIT licence.
 */

interface ParsedPath {
  root: string;
  dir: string;
  base: string;
  ext: string;
  name: string;
}

interface PathFlavour {
  readonly sep: string;
  basename(path: string, suffix?: string): string;
  dirname(path: string): string;
  extname(path: string): string;
  isAbsolute(path: string): boolean;
  join(...paths: string[]): string;
  parse(path: string): ParsedPath;
  relative(from: string, to: string): string;
  resolve(...paths: string[]): string;
}

type IsSeparator = (character: string | undefined) => boolean;

const isPosixSeparator: IsSeparator = (character) => character === "/";
const isWin32Separator: IsSeparator = (character) => character === "/" || character === "\\";
const isDriveLetter = (character: string | undefined): boolean => character !== undefined && /^[A-Za-z]$/u.test(character);
const hasDrive = (path: string): boolean => isDriveLetter(path[0]) && path[1] === ":";

/** Joins the segments with `.` and `..` applied; `..` stays only above the start of a relative path. */
function normalizeSegments(segments: readonly string[], allowAboveRoot: boolean, separator: string): string {
  const kept: string[] = [];
  for (const segment of segments) {
    if (segment === "" || segment === ".") continue;
    if (segment !== "..") kept.push(segment);
    else if (kept.length > 0 && kept[kept.length - 1] !== "..") kept.pop();
    else if (allowAboveRoot) kept.push("..");
  }
  return kept.join(separator);
}

/** The last component of `path` from `from`, as both `extname` and `parse` of Node read it. */
function scanLastComponent(path: string, from: number, firstStartPart: number, isSeparator: IsSeparator): {
  startPart: number;
  startDot: number;
  end: number;
  hasExtension: boolean;
} {
  let startDot = -1;
  let startPart = firstStartPart;
  let end = -1;
  let matchedSlash = true;
  // 0: only dots so far; 1: two dots; -1: another character before the dot.
  let preDotState = 0;
  for (let index = path.length - 1; index >= from; index -= 1) {
    const character = path[index];
    if (isSeparator(character)) {
      if (!matchedSlash) {
        startPart = index + 1;
        break;
      }
      continue;
    }
    if (end === -1) {
      matchedSlash = false;
      end = index + 1;
    }
    if (character === ".") {
      if (startDot === -1) startDot = index;
      else if (preDotState !== 1) preDotState = 1;
    } else if (startDot !== -1) {
      preDotState = -1;
    }
  }
  const hasExtension = !(startDot === -1 || end === -1 || preDotState === 0
    || (preDotState === 1 && startDot === end - 1 && startDot === startPart + 1));
  return { startPart, startDot, end, hasExtension };
}

function extensionOf(path: string, from: number, isSeparator: IsSeparator): string {
  const { startDot, end, hasExtension } = scanLastComponent(path, from, from, isSeparator);
  return hasExtension ? path.slice(startDot, end) : "";
}

function basenameOf(path: string, suffix: string | undefined, from: number, isSeparator: IsSeparator): string {
  let start = from;
  let end = -1;
  let matchedSlash = true;
  if (suffix !== undefined && suffix.length > 0 && suffix.length <= path.length) {
    if (suffix === path) return "";
    let suffixIndex = suffix.length - 1;
    let firstNonSlashEnd = -1;
    for (let index = path.length - 1; index >= start; index -= 1) {
      const character = path[index];
      if (isSeparator(character)) {
        if (!matchedSlash) {
          start = index + 1;
          break;
        }
        continue;
      }
      if (firstNonSlashEnd === -1) {
        matchedSlash = false;
        firstNonSlashEnd = index + 1;
      }
      if (suffixIndex < 0) continue;
      if (character === suffix[suffixIndex]) {
        suffixIndex -= 1;
        if (suffixIndex === -1) end = index;
      } else {
        suffixIndex = -1;
        end = firstNonSlashEnd;
      }
    }
    if (start === end) end = firstNonSlashEnd;
    else if (end === -1) end = path.length;
    return path.slice(start, end);
  }
  for (let index = path.length - 1; index >= start; index -= 1) {
    if (isSeparator(path[index])) {
      if (!matchedSlash) {
        start = index + 1;
        break;
      }
    } else if (end === -1) {
      matchedSlash = false;
      end = index + 1;
    }
  }
  return end === -1 ? "" : path.slice(start, end);
}

/** The index of the separator that ends the folder of `path`, looking back to `from`; -1 without one. */
function folderEnd(path: string, from: number, isSeparator: IsSeparator): number {
  let matchedSlash = true;
  for (let index = path.length - 1; index >= from; index -= 1) {
    if (!isSeparator(path[index])) matchedSlash = false;
    else if (!matchedSlash) return index;
  }
  return -1;
}

// ---- posix ------------------------------------------------------------------------------------

function posixResolve(...paths: string[]): string {
  let resolved = "";
  let absolute = false;
  for (let index = paths.length - 1; index >= 0 && !absolute; index -= 1) {
    const path = paths[index];
    if (path === undefined || path.length === 0) continue;
    resolved = `${path}/${resolved}`;
    absolute = path.startsWith("/");
  }
  // The working directory is the root, so every result is absolute.
  return `/${normalizeSegments(resolved.split("/"), false, "/")}`;
}

function posixNormalize(path: string): string {
  if (path.length === 0) return ".";
  const absolute = path.startsWith("/");
  const trailing = path.endsWith("/");
  const tail = normalizeSegments(path.split("/"), !absolute, "/");
  if (tail.length === 0) return absolute ? "/" : trailing ? "./" : ".";
  return `${absolute ? "/" : ""}${tail}${trailing ? "/" : ""}`;
}

function posixJoin(...paths: string[]): string {
  const parts = paths.filter((path) => path.length > 0);
  return parts.length === 0 ? "." : posixNormalize(parts.join("/"));
}

function posixRelative(from: string, to: string): string {
  const fromParts = posixResolve(from).split("/").filter(Boolean);
  const toParts = posixResolve(to).split("/").filter(Boolean);
  let common = 0;
  while (common < fromParts.length && common < toParts.length && fromParts[common] === toParts[common]) common += 1;
  return [...fromParts.slice(common).map(() => ".."), ...toParts.slice(common)].join("/");
}

function posixDirname(path: string): string {
  if (path.length === 0) return ".";
  const rooted = path.startsWith("/");
  const end = folderEnd(path, 1, isPosixSeparator);
  if (end === -1) return rooted ? "/" : ".";
  return rooted && end === 1 ? "//" : path.slice(0, end);
}

function posixParse(path: string): ParsedPath {
  const parsed = { root: "", dir: "", base: "", ext: "", name: "" };
  if (path.length === 0) return parsed;
  const absolute = path.startsWith("/");
  if (absolute) parsed.root = "/";
  const { startPart, startDot, end, hasExtension } = scanLastComponent(path, absolute ? 1 : 0, 0, isPosixSeparator);
  if (end !== -1) {
    const start = startPart === 0 && absolute ? 1 : startPart;
    parsed.base = path.slice(start, end);
    parsed.name = hasExtension ? path.slice(start, startDot) : parsed.base;
    parsed.ext = hasExtension ? path.slice(startDot, end) : "";
  }
  parsed.dir = startPart > 0 ? path.slice(0, startPart - 1) : parsed.root;
  return parsed;
}

export const posix: PathFlavour = {
  sep: "/",
  basename: (path, suffix) => basenameOf(path, suffix, 0, isPosixSeparator),
  dirname: posixDirname,
  extname: (path) => extensionOf(path, 0, isPosixSeparator),
  isAbsolute: (path) => path.startsWith("/"),
  join: posixJoin,
  parse: posixParse,
  relative: posixRelative,
  resolve: posixResolve,
};

// ---- win32 ------------------------------------------------------------------------------------

const RESERVED_NAMES = new Set(["CON", "PRN", "AUX", "NUL", ...["1", "2", "3", "4", "5", "6", "7", "8", "9", "¹", "²", "³"].flatMap((digit) => [`COM${digit}`, `LPT${digit}`])]);

// With no colon (-1) the last character is dropped, as in Node.
const isReservedName = (path: string, colonIndex: number): boolean => RESERVED_NAMES.has(path.slice(0, colonIndex).toUpperCase());

/** Where the separators or the other characters starting at `from` end. */
function skip(path: string, from: number, separators: boolean): number {
  let index = from;
  while (index < path.length && isWin32Separator(path[index]) === separators) index += 1;
  return index;
}

/** `\\server\share` at the start of a path that begins with two separators. */
function uncRoot(path: string): { server: string; share: string; end: number } | undefined {
  const serverEnd = skip(path, 2, false);
  if (serverEnd >= path.length || serverEnd === 2) return undefined;
  const shareStart = skip(path, serverEnd, true);
  if (shareStart >= path.length) return undefined;
  const end = skip(path, shareStart, false);
  return { server: path.slice(2, serverEnd), share: path.slice(shareStart, end), end };
}

/** The device (drive or UNC root), where the rest starts, and whether the path is absolute. */
function win32Root(path: string): { device: string; rootEnd: number; absolute: boolean } {
  if (isWin32Separator(path[0])) {
    if (!isWin32Separator(path[1])) return { device: "", rootEnd: 1, absolute: true };
    const unc = uncRoot(path);
    if (unc === undefined) return { device: "", rootEnd: 0, absolute: true };
    return unc.server === "." || unc.server === "?"
      ? { device: `\\\\${unc.server}`, rootEnd: 4, absolute: true }
      : { device: `\\\\${unc.server}\\${unc.share}`, rootEnd: unc.end, absolute: true };
  }
  if (!hasDrive(path)) return { device: "", rootEnd: 0, absolute: false };
  const absolute = isWin32Separator(path[2]);
  return { device: path.slice(0, 2), rootEnd: absolute ? 3 : 2, absolute };
}

function win32Resolve(...paths: string[]): string {
  let device = "";
  let tail = "";
  let absolute = false;
  for (let index = paths.length - 1; index >= -1; index -= 1) {
    // Past the arguments comes the working directory: the root of the current or named drive.
    const path = index >= 0 ? paths[index] ?? "" : "/";
    if (path.length === 0) continue;
    const root = win32Root(path);
    if (root.device) {
      if (!device) device = root.device;
      else if (root.device.toLowerCase() !== device.toLowerCase()) continue;
    }
    if (absolute) {
      if (device) break;
    } else {
      tail = `${path.slice(root.rootEnd)}\\${tail}`;
      absolute = root.absolute;
      if (absolute && device) break;
    }
  }
  const normalized = normalizeSegments(tail.split(/[\\/]/u), !absolute, "\\");
  return absolute ? `${device}\\${normalized}` : `${device}${normalized}` || ".";
}

function win32Normalize(path: string): string {
  const length = path.length;
  if (length === 0) return ".";
  if (length === 1) return path === "/" ? "\\" : path;
  let device: string | undefined;
  let rootEnd = 0;
  let absolute = false;
  if (isWin32Separator(path[0])) {
    absolute = true;
    if (!isWin32Separator(path[1])) {
      rootEnd = 1;
    } else {
      const unc = uncRoot(path);
      if (unc !== undefined && (unc.server === "." || unc.server === "?")) {
        device = `\\\\${unc.server}`;
        rootEnd = 4;
        const reserved = path.slice(4, path.indexOf(":") + 1);
        if (isReservedName(reserved, reserved.length - 1)) {
          device = `\\\\?\\${reserved}`;
          rootEnd = 4 + reserved.length;
        }
      } else if (unc !== undefined) {
        // A UNC root alone has nothing left to normalize.
        if (unc.end === length) return `\\\\${unc.server}\\${unc.share}\\`;
        device = `\\\\${unc.server}\\${unc.share}`;
        rootEnd = unc.end;
      }
    }
  } else {
    const colon = path.indexOf(":");
    if (colon === 1 && isDriveLetter(path[0])) {
      device = path.slice(0, 2);
      rootEnd = 2;
      if (isWin32Separator(path[2])) {
        absolute = true;
        rootEnd = 3;
      }
    } else if (colon > 0 && isReservedName(path, colon)) {
      device = path.slice(0, colon + 1);
      rootEnd = colon + 1;
    }
  }
  let tail = rootEnd < length ? normalizeSegments(path.slice(rootEnd).split(/[\\/]/u), !absolute, "\\") : "";
  if (tail.length === 0 && !absolute) tail = ".";
  if (tail.length > 0 && isWin32Separator(path[length - 1])) tail += "\\";
  if (!absolute && device === undefined && path.includes(":")) {
    // A relative path must not become one Windows reads as absolute (CVE-2024-36139).
    if (hasDrive(tail)) return `.\\${tail}`;
    for (let index = path.indexOf(":"); index !== -1; index = path.indexOf(":", index + 1)) {
      if (index === length - 1 || isWin32Separator(path[index + 1])) return `.\\${tail}`;
    }
  }
  if (isReservedName(path, path.indexOf(":"))) return `.\\${device ?? ""}${tail}`;
  if (device === undefined) return absolute ? `\\${tail}` : tail;
  return absolute ? `${device}\\${tail}` : `${device}${tail}`;
}

function win32Join(...paths: string[]): string {
  const parts = paths.filter((path) => path.length > 0);
  const first = parts[0];
  if (first === undefined) return ".";
  let joined = parts.join("\\");
  // Two leading separators would read as a UNC root, unless the first part really is one.
  const uncIntended = isWin32Separator(first[0]) && isWin32Separator(first[1]) && first.length > 2 && !isWin32Separator(first[2]);
  if (!uncIntended) {
    const leading = skip(joined, 0, true);
    if (leading >= 2) joined = `\\${joined.slice(leading)}`;
  }
  const reserved = joined.split("\\").some((part) => part.includes(":") && isReservedName(part, part.indexOf(":")));
  return reserved ? joined.replaceAll("/", "\\") : win32Normalize(joined);
}

/** The bounds of `path` without its leading separators, nor the trailing ones of a share root. */
function trimmed(path: string): { start: number; end: number } {
  let start = 0;
  while (start < path.length && path[start] === "\\") start += 1;
  let end = path.length;
  while (end - 1 > start && path[end - 1] === "\\") end -= 1;
  return { start, end };
}

function relativeBySegments(fromResolved: string, toResolved: string): string {
  const split = (path: string): string[] => {
    const segments = path.split("\\");
    if (segments[segments.length - 1] === "") segments.pop();
    return segments;
  };
  const fromParts = split(fromResolved);
  const toParts = split(toResolved);
  const length = Math.min(fromParts.length, toParts.length);
  let common = 0;
  while (common < length && fromParts[common]?.toLowerCase() === toParts[common]?.toLowerCase()) common += 1;
  if (common === 0) return toResolved;
  if (common === length) {
    if (toParts.length > length) return toParts.slice(common).join("\\");
    if (fromParts.length > length) return `${"..\\".repeat(fromParts.length - 1 - common)}..`;
    return "";
  }
  return "..\\".repeat(fromParts.length - common) + toParts.slice(common).join("\\");
}

// Node compares the resolved strings, not their segments: from a path with no drive this gives
// results such as `..a`, which the shim repeats.
function win32Relative(from: string, to: string): string {
  if (from === to) return "";
  const fromResolved = win32Resolve(from);
  const toResolved = win32Resolve(to);
  const fromLower = fromResolved.toLowerCase();
  const toLower = toResolved.toLowerCase();
  if (fromLower === toLower) return "";
  // Lower case can be longer (`İ`): indexes then differ between the two spellings.
  if (fromResolved.length !== fromLower.length || toResolved.length !== toLower.length) {
    return relativeBySegments(fromResolved, toResolved);
  }
  const source = trimmed(fromLower);
  const target = trimmed(toLower);
  const fromLength = source.end - source.start;
  const toLength = target.end - target.start;
  const length = Math.min(fromLength, toLength);
  let lastCommonSeparator = -1;
  let index = 0;
  for (; index < length; index += 1) {
    const character = fromLower[source.start + index];
    if (character !== toLower[target.start + index]) break;
    if (character === "\\") lastCommonSeparator = index;
  }
  if (index !== length) {
    if (lastCommonSeparator === -1) return toResolved;
  } else {
    if (toLength > length) {
      if (toLower[target.start + index] === "\\") return toResolved.slice(target.start + index + 1);
      if (index === 2) return toResolved.slice(target.start + index);
    }
    if (fromLength > length) {
      if (fromLower[source.start + index] === "\\") lastCommonSeparator = index;
      else if (index === 2) lastCommonSeparator = 3;
    }
    if (lastCommonSeparator === -1) lastCommonSeparator = 0;
  }
  const up: string[] = [];
  for (let position = source.start + lastCommonSeparator + 1; position <= source.end; position += 1) {
    if (position === source.end || fromLower[position] === "\\") up.push("..");
  }
  let rest = target.start + lastCommonSeparator;
  if (up.length > 0) return `${up.join("\\")}${toResolved.slice(rest, target.end)}`;
  if (toResolved[rest] === "\\") rest += 1;
  return toResolved.slice(rest, target.end);
}

function win32Dirname(path: string): string {
  const length = path.length;
  if (length === 0) return ".";
  let rootEnd = -1;
  let offset = 0;
  if (length === 1) return isWin32Separator(path) ? path : ".";
  if (isWin32Separator(path[0])) {
    rootEnd = offset = 1;
    const unc = isWin32Separator(path[1]) ? uncRoot(path) : undefined;
    if (unc !== undefined) {
      if (unc.end === length) return path;
      // Past the separator after the UNC root: a plain root on top of it.
      rootEnd = offset = unc.end + 1;
    }
  } else if (hasDrive(path)) {
    rootEnd = offset = isWin32Separator(path[2]) ? 3 : 2;
  }
  const end = folderEnd(path, offset, isWin32Separator);
  if (end !== -1) return path.slice(0, end);
  return rootEnd === -1 ? "." : path.slice(0, rootEnd);
}

function win32Parse(path: string): ParsedPath {
  const parsed = { root: "", dir: "", base: "", ext: "", name: "" };
  const length = path.length;
  if (length === 0) return parsed;
  let rootEnd = 0;
  if (length === 1) {
    if (isWin32Separator(path)) parsed.root = parsed.dir = path;
    else parsed.base = parsed.name = path;
    return parsed;
  }
  if (isWin32Separator(path[0])) {
    rootEnd = 1;
    const unc = isWin32Separator(path[1]) ? uncRoot(path) : undefined;
    if (unc !== undefined) rootEnd = unc.end === length ? unc.end : unc.end + 1;
  } else if (hasDrive(path)) {
    const separated = isWin32Separator(path[2]);
    if (length <= 2 || (length === 3 && separated)) {
      parsed.root = parsed.dir = path;
      return parsed;
    }
    rootEnd = separated ? 3 : 2;
  }
  parsed.root = path.slice(0, rootEnd);
  const { startPart, startDot, end, hasExtension } = scanLastComponent(path, rootEnd, rootEnd, isWin32Separator);
  if (end !== -1) {
    parsed.base = path.slice(startPart, end);
    parsed.name = hasExtension ? path.slice(startPart, startDot) : parsed.base;
    parsed.ext = hasExtension ? path.slice(startDot, end) : "";
  }
  parsed.dir = startPart > 0 && startPart !== rootEnd ? path.slice(0, startPart - 1) : parsed.root;
  return parsed;
}

export const win32: PathFlavour = {
  sep: "\\",
  basename: (path, suffix) => basenameOf(path, suffix, hasDrive(path) ? 2 : 0, isWin32Separator),
  dirname: win32Dirname,
  extname: (path) => extensionOf(path, hasDrive(path) ? 2 : 0, isWin32Separator),
  isAbsolute: (path) => isWin32Separator(path[0]) || (hasDrive(path) && isWin32Separator(path[2])),
  join: win32Join,
  parse: win32Parse,
  relative: win32Relative,
  resolve: win32Resolve,
};

export const { sep, basename, dirname, extname, isAbsolute, join, parse, relative, resolve } = posix;
