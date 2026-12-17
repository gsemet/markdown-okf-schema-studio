import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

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
