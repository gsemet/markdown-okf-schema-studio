/**
 * The path shim of the browser build against Node's own `posix` and `win32`, on a table of cases
 * and on seeded random paths. The working directory is `/` for both: a page has none.
 */
import assert from "node:assert/strict";
import * as nodePath from "node:path";
import { after, before, test } from "node:test";

import * as browserPath from "../../../src/core/path/browserPath";

const originalCwd = process.cwd;
before(() => {
  process.cwd = () => "/";
});
after(() => {
  process.cwd = originalCwd;
});

const COMMON = [
  "", ".", "..", "...", "a", "a/b", "a/b/", "a//b", "a/./b", "a/../b", "../a", "../../a/b", "a/..",
  "a/../..", "/", "//", "///", "/a", "//a", "/a/b/c.md", "/a/b/", "/a//b//", "a/", "a///", "/..",
  "x.md", "x.tar.gz", ".hidden", ".hidden.md", "x.", "..x", "x..", "/a/.b", "a.b/c", "dir/file.", " ",
];
const WINDOWS = [
  "\\", "a\\b", "a\\b\\", "a\\..\\b", "\\a\\b", "C:", "C:\\", "c:/", "C:\\a\\b.md", "c:\\A\\B.md",
  "C:a", "C:..\\a", "Q:relative", "D:\\x", "\\\\server", "\\\\server\\share", "\\\\server\\share\\",
  "\\\\server\\share\\a\\..\\b.md", "//server/share/a", "\\\\server\\other", "\\\\.\\PhysicalDrive0",
  "\\\\?\\C:\\a", "CON", "NUL:", "a:b", "foo:bar\\baz", "C:\\trailing\\\\",
];

/** Drive-relative `C:` paths read the real drive's working directory in Node: use other letters. */
const portable = (value: string): string => value.replace(/^[Cc]:(?![\\/])/u, "Q:");

function seededPaths(count: number): string[] {
  const tokens = ["a", "b", "A", ".", "..", "...", ".h", "x.md", "x.", " ", "/", "/", "\\", "\\", "//", "\\\\", "Q:", "q:", "Z:", ":", "?", "server", "share", "CON", "NUL", "COM1"];
  let seed = 20_26;
  const next = (limit: number): number => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  return Array.from({ length: count }, () => Array.from({ length: next(8) }, () => tokens[next(tokens.length)]).join(""));
}

const table = [...COMMON, ...WINDOWS].map(portable);
const random = seededPaths(4000);
const singles = [...table, ...random];
const pairs: Array<[string, string]> = [
  ...table.flatMap((from) => table.map((to): [string, string] => [from, to])),
  ...random.map((from, index): [string, string] => [from, random[(index * 7 + 3) % random.length] ?? ""]),
];
const SUFFIXES = ["", ".md", "md", "b", ".gz", "x.md", "/", "a/b", "..", "longer-than-the-path.md"];

// Node answers `resolve("")` and `resolve(".")` with the working directory as it is written.
const isWorkingDirectory = (value: string): boolean => value === "" || value === ".";

for (const flavour of ["posix", "win32"] as const) {
  const shim = browserPath[flavour];
  const node = nodePath[flavour];
  const same = (actual: unknown, expected: unknown, call: string): void => {
    assert.deepStrictEqual(actual, expected, `${flavour}.${call}`);
  };

  test(`${flavour}: sep and the one-path functions match node:path`, () => {
    assert.equal(shim.sep, node.sep);
    for (const value of singles) {
      const shown = JSON.stringify(value);
      same(shim.dirname(value), node.dirname(value), `dirname(${shown})`);
      same(shim.basename(value), node.basename(value), `basename(${shown})`);
      same(shim.extname(value), node.extname(value), `extname(${shown})`);
      same(shim.isAbsolute(value), node.isAbsolute(value), `isAbsolute(${shown})`);
      same(shim.parse(value), node.parse(value), `parse(${shown})`);
      same(shim.join(value), node.join(value), `join(${shown})`);
      if (!isWorkingDirectory(value)) same(shim.resolve(value), node.resolve(value), `resolve(${shown})`);
      for (const suffix of SUFFIXES) {
        same(shim.basename(value, suffix), node.basename(value, suffix), `basename(${shown}, ${JSON.stringify(suffix)})`);
      }
    }
  });

  test(`${flavour}: join, resolve and relative of two paths match node:path`, () => {
    for (const [from, to] of pairs) {
      const shown = `${JSON.stringify(from)}, ${JSON.stringify(to)}`;
      same(shim.join(from, to), node.join(from, to), `join(${shown})`);
      same(shim.join(from, "", to, "c"), node.join(from, "", to, "c"), `join(${shown}, "c")`);
      if (!isWorkingDirectory(from) || !isWorkingDirectory(to)) {
        same(shim.resolve(from, to), node.resolve(from, to), `resolve(${shown})`);
      }
      if (!isWorkingDirectory(from) && !isWorkingDirectory(to)) {
        same(shim.relative(from, to), node.relative(from, to), `relative(${shown})`);
      }
    }
  });
}

test("the default flavour of the shim is posix", () => {
  const { posix } = browserPath;
  assert.equal(browserPath.sep, "/");
  for (const name of ["basename", "dirname", "extname", "isAbsolute", "join", "parse", "relative", "resolve"] as const) {
    assert.equal(browserPath[name], posix[name], name);
  }
  assert.equal(browserPath.resolve("a/b"), "/a/b");
});
