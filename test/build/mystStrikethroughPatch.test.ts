import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { isGluedSingleTilde } from "../../src/core/syntax/gluedTilde";

const projectRoot = path.resolve(__dirname, "../../..");
const FILE = "node_modules/markdown-it/lib/rules_inline/strikethrough.mjs";

type Patches = { patchMystSource(filePath: string, source: string): string | undefined };

async function patches(): Promise<Patches> {
  return import(pathToFileURL(path.join(projectRoot, "scripts/myst-patches.mjs")).href) as Promise<Patches>;
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the markdown-it strikethrough rule is patched in memory to strike one or two tildes, and only those", async () => {
  const target = path.join(projectRoot, FILE);
  const published = fs.readFileSync(target, "utf8");
  const { patchMystSource } = await patches();
  const patched = patchMystSource(target, published);
  assert.ok(patched !== undefined && patched !== published, "the rule is patched");
  assert.match(patched, /SINGLE_TILDE/u);
  assert.equal(fs.readFileSync(target, "utf8"), published, "the file in node_modules is not written");
  assert.equal(patchMystSource(target, patched), patched, "a patched source is left as it is");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("a markdown-it of another version or with another strikethrough rule fails with a review message", async () => {
  const { patchMystSource } = await patches();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-strike-patch-"));
  try {
    const directory = path.join(root, "node_modules/markdown-it");
    fs.mkdirSync(path.join(directory, "lib/rules_inline"), { recursive: true });
    const published = fs.readFileSync(path.join(projectRoot, FILE), "utf8");
    const target = path.join(directory, "lib/rules_inline/strikethrough.mjs");
    fs.writeFileSync(path.join(directory, "package.json"), JSON.stringify({ name: "markdown-it", version: "14.9.9" }));
    assert.throws(() => patchMystSource(target, published), /Review the MyST source patch for markdown-it@14\.9\.9/u);
    fs.writeFileSync(path.join(directory, "package.json"), JSON.stringify({ name: "markdown-it", version: "14.3.3" }));
    assert.throws(() => patchMystSource(target, "export default function () {}\n"), /Review the MyST source patch for markdown-it@14\.3\.3/u);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the patched rule keeps a single tilde between two letters or digits as text and nothing else", async () => {
  const target = path.join(projectRoot, FILE);
  const { patchMystSource } = await patches();
  const patched = patchMystSource(target, fs.readFileSync(target, "utf8"))!;
  assert.match(patched, /glued_single_tilde/u);
  assert.match(patched, /\\p\{L\}/u);
  // The glued test only skips the delimiter of a run of exactly one tilde.
  assert.match(patched, /len <= 2 && !glued_single_tilde\(state\.src, start, len\)/u);
  assert.match(patched, /len !== 1/u);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the glued-tilde rule of the patch and src/core/syntax/gluedTilde.ts give the same answer on the same inputs", async () => {
  const target = path.join(projectRoot, FILE);
  const { patchMystSource } = await patches();
  const patched = patchMystSource(target, fs.readFileSync(target, "utf8"))!;
  const start = patched.indexOf("const LETTER_OR_DIGIT");
  const end = patched.indexOf("function strikethrough_tokenize");
  assert.ok(start >= 0 && end > start, "the rule is found in the patched source");
  const patchedRule = new Function(`${patched.slice(start, end)}\nreturn glued_single_tilde`)() as (src: string, start: number, len: number) => boolean;
  const texts = [
    "5~10 and 20~30", "~x~", "a~b", "a~ b", "a ~b", "~a", "a~", "~", "a~~b", "a~~~b", "~~x~~", "~~~x~~~", "a~b~c", "x~~y~z",
    "é~è", "日本~語", "a_~b", "a-~-b", "1~2", "a~1", "-~-", "a~~", "~~a", "😀~😀", "a😀~b", "a~😀b", "𝐀~𝐁", "a\n~b", "a~\nb", "a\u0301~b",
  ];
  let compared = 0;
  for (const text of texts) {
    for (let index = 0; index < text.length; index++) {
      if (text[index] !== "~" || text[index - 1] === "~") continue;
      let len = 1;
      while (text[index + len] === "~") len++;
      assert.equal(isGluedSingleTilde(text, index), patchedRule(text, index, len), `${JSON.stringify(text)} at ${index}`);
      compared++;
    }
  }
  assert.ok(compared >= texts.length, "the inputs hold tilde runs");
});
