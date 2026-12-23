import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { globMatcher, listGlobDocuments, MAX_GLOB_MATCHES } from "../../../src/core/render/documentGlob";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { createPlatformMemoryFileSystem } from "../../shared/memoryHostPaths";

const base = path.resolve("/project/docs");
const allowAll = (): boolean => true;

function tree() {
  const files = createPlatformMemoryFileSystem();
  for (const name of ["b.md", "a.md", "sub/c.markdown", "sub/deep/d.myst", ".hidden.md", "readme.txt", "node_modules/e.md", ".git/f.md", "out/g.md", "_build/h.md", ".dot/i.md"]) {
    files.addFile(path.join(base, name), "# x\n");
  }
  return files;
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
test("a glob lists the documents below the folder, sorted, without hidden files and generated folders", async () => {
  const files = tree();
  assert.deepEqual(await listGlobDocuments(files, "**", base, allowAll), [
    "a.md", "b.md", "sub/c.markdown", "sub/deep/d.myst",
  ]);
  assert.deepEqual(await listGlobDocuments(files, "*", base, allowAll), ["a.md", "b.md"]);
  assert.deepEqual(await listGlobDocuments(files, "sub/*", base, allowAll), ["sub/c.markdown"]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S5
test("a glob leaves out the excluded document, a refused candidate and an absolute or parent pattern", async () => {
  const files = tree();
  assert.deepEqual(await listGlobDocuments(files, "*", base, allowAll, path.join(base, "a.md")), ["b.md"]);
  assert.deepEqual(await listGlobDocuments(files, "*", base, async (request) => request !== "b.md"), ["a.md"]);
  assert.deepEqual(await listGlobDocuments(files, "../*", base, allowAll), []);
  assert.deepEqual(await listGlobDocuments(files, "/etc/*", base, allowAll), []);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S5
test("a glob lists no symbolic link and walks no linked folder", async () => {
  const files = tree();
  files.addFile(path.resolve("/project/elsewhere/z.md"), "# z\n");
  files.addSymlink(path.join(base, "link.md"), path.join(base, "a.md"));
  files.addSymlink(path.join(base, "linked"), path.resolve("/project/elsewhere"));
  files.addSymlink(path.join(base, "dangling.md"), path.join(base, "missing.md"));
  assert.deepEqual(await listGlobDocuments(files, "**", base, allowAll), [
    "a.md", "b.md", "sub/c.markdown", "sub/deep/d.myst",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
test("a glob stops at the most matches and gives nothing for a folder that cannot be read", async () => {
  const files = createPlatformMemoryFileSystem();
  for (let index = 0; index < MAX_GLOB_MATCHES + 30; index += 1) {
    files.addFile(path.join(base, `n${String(index).padStart(3, "0")}.md`), "#\n");
  }
  assert.equal((await listGlobDocuments(files, "*", base, allowAll)).length, MAX_GLOB_MATCHES);
  assert.deepEqual(await listGlobDocuments(files, "*", path.resolve("/project/none"), allowAll), []);
});

/** The expression the glob was translated to and matched with, kept as the reference. */
function referenceExpression(pattern: string): RegExp {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index]!;
    if (char === "*") {
      if (pattern[index + 1] === "*") {
        index += 1;
        if (pattern[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else if (char === "?") {
      source += "[^/]";
    } else if (char === "[") {
      const close = pattern.indexOf("]", index + 2);
      if (close === -1) {
        source += "\\[";
      } else {
        source += `[${pattern.slice(index + 1, close).replace(/^!/u, "^").replace(/\\/gu, "\\\\")}]`;
        index = close;
      }
    } else {
      source += char.replace(/[.+^${}()|\\]/gu, "\\$&");
    }
  }
  return new RegExp(`^${source}$`, "u");
}

/** True when a `[` that would open a class is directly followed by `]`: the accepted difference. */
function classStartsWithBracket(pattern: string): boolean {
  for (let index = 0; index < pattern.length; index += 1) {
    if (pattern[index] !== "[") continue;
    if (pattern[index + 1] === "]") return true;
    const close = pattern.indexOf("]", index + 2);
    if (close !== -1) index = close;
  }
  return false;
}

const thrownBy = (run: () => unknown): string | undefined => {
  try {
    run();
    return undefined;
  } catch (error) {
    return `${(error as Error).name}: ${(error as Error).message}`;
  }
};

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
test("a glob matches the names its former expression matched, and refuses the patterns it refused", () => {
  const patternPieces = ["a", "b", "/", "*", "**", "**/", "?", "[", "]", "!", "-", "z", ".", "{", "\\", "\u{1F600}", "[ab]", "[!a]"];
  const namePieces = ["a", "b", "z", "/", ".", "-", "]", "[", "!", "\\", "{", "\n", "\u{1F600}"];
  let state = 1;
  const below = (limit: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % limit;
  };
  const joined = (pieces: readonly string[], most: number): string =>
    Array.from({ length: below(most + 1) }, () => pieces[below(pieces.length)]!).join("");
  let matched = 0;
  let asked = 0;
  for (let run = 0; run < 4000; run += 1) {
    const pattern = joined(patternPieces, 6);
    if (classStartsWithBracket(pattern)) continue;
    const refused = thrownBy(() => referenceExpression(pattern));
    assert.equal(thrownBy(() => globMatcher(pattern)), refused, JSON.stringify(pattern));
    if (refused !== undefined) continue;
    const expression = referenceExpression(pattern);
    const matches = globMatcher(pattern);
    for (let turn = 0; turn < 10; turn += 1) {
      // Half of the names are the pattern with its wildcards filled, so that many match.
      const name = turn % 2 === 0
        ? joined(namePieces, 6)
        : pattern.replace(/\*\*\/|\*+|\?|\[!?[^\]]*\]?/gu, () => joined(namePieces, 2));
      assert.equal(matches(name), expression.test(name), JSON.stringify({ pattern, name }));
      asked += 1;
      if (expression.test(name)) matched += 1;
    }
  }
  assert.ok(matched > asked / 10 && matched < asked, `${matched} of ${asked} names match`);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S4
test("a glob reads a folder prefix, a class, an unclosed bracket and an emoji as before", () => {
  const cases: Array<[string, string[], string[]]> = [
    ["**/", ["", "a/", "a/b/"], ["a"]],
    ["[!a]", ["b", "/"], ["a", "bb"]],
    ["[!]", ["a", "!", "/"], ["", "ab"]],
    ["[ab", ["[ab"], ["a"]],
    ["?-*", ["\u{1F600}-\u{1F600}"], ["ab-c"]],
  ];
  for (const [pattern, yes, no] of cases) {
    const matches = globMatcher(pattern);
    for (const name of yes) assert.equal(matches(name), true, `${pattern} ${JSON.stringify(name)}`);
    for (const name of no) assert.equal(matches(name), false, `${pattern} ${JSON.stringify(name)}`);
  }
  assert.equal(thrownBy(() => globMatcher("[z-a]")), thrownBy(() => referenceExpression("[z-a]")));
  assert.match(thrownBy(() => globMatcher("[z-a]"))!, /^SyntaxError: /u);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S8
test("a glob whose class starts with ] lists no document and raises no error", async () => {
  const files = tree();
  for (const pattern of ["[]a]*", "[]", "[]*x[y]", "[]*[a]"]) {
    assert.deepEqual(await listGlobDocuments(files, pattern, base, allowAll), [], pattern);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S8
test("a toctree with a glob whose class starts with ] renders its page", async () => {
  const files = tree();
  const { html } = await renderMyst("# Title\n\n```{toctree}\n:glob:\n\n[]a]*\n```\n\nAfter the list.\n", {
    sourcePath: path.join(base, "main.md"),
    resolveInclude: () => undefined,
    listDocuments: (pattern) => listGlobDocuments(files, pattern, base, allowAll),
  });
  assert.match(html, /After the list\./u);
  assert.doesNotMatch(html, /a\.md/u);
});
