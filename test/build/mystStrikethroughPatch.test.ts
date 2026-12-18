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

// Renders through the markdown-it the load hook patches, the one both parser paths of the renderer
// use: no code of the patch is evaluated, the rule is observed on its output.
type Renderer = { renderInline(source: string): string };

async function patchedMarkdownIt(): Promise<Renderer> {
  const entry = pathToFileURL(path.join(projectRoot, "node_modules/markdown-it/index.mjs")).href;
  const { default: MarkdownIt } = (await import(entry)) as { default: new () => Renderer };
  return new MarkdownIt();
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-014#S3
test("the glued-tilde rule of the patch and src/core/syntax/gluedTilde.ts give the same answer on the same inputs", async () => {
  const md = await patchedMarkdownIt();
  // `~a ` opens a strike; the probed tilde closes it unless the rule makes it text. The text before
  // the probed tilde ends with a letter, a digit or a mark, so it can close whatever follows it.
  const lefts = ["x", "7", "é", "日", "𝐀", "a\u0301", "z_", "Ω"];
  const rights = [
    "b", "5", "è", "語", "𝐁", "_", "-", "\u0301", "😀", " ", "\n", ".", "(", "\u00a0", "~", "~~", "~z",
  ];
  let glued = 0;
  let struck = 0;
  for (const left of lefts) {
    for (const right of rights) {
      const text = `${left}~${right}`;
      const index = left.length;
      const expectedGlued = isGluedSingleTilde(text, index);
      const html = md.renderInline(`~a ${text} `);
      // A run of two or three tildes is out of this rule: only the single tilde is compared.
      if (right.startsWith("~")) {
        assert.equal(expectedGlued, false, `${JSON.stringify(text)}: a run is never glued`);
        continue;
      }
      if (/[\p{P}\p{S}]$/u.test(left)) continue; // a punctuation before it cannot close: nothing to observe
      assert.equal(html.includes("<s>"), !expectedGlued, `${JSON.stringify(text)}: ${html}`);
      if (expectedGlued) glued++;
      else struck++;
    }
  }
  assert.ok(glued >= 10 && struck >= 10, `both outcomes are observed (${glued} glued, ${struck} struck)`);
});
