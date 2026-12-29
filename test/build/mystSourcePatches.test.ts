import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { build } from "esbuild";

import { MAX_TREE_DEPTH } from "../../src/core/render/mystNode";

const projectRoot = path.resolve(__dirname, "../../..");
const sharedModules = path.join(projectRoot, "node_modules");
const patched = ["markdown-it-dollarmath", "myst-to-html", "myst-parser", "markdown-it-myst", "markdown-it-footnote"];
const patchedFiles = [
  "markdown-it-dollarmath/dist/index.js",
  "myst-to-html/dist/utils.js",
  "markdown-it-myst/dist/directives.js",
  "markdown-it-myst/dist/citations.js",
  "markdown-it-footnote/index.mjs",
  "myst-parser/dist/tokensToMyst.js",
];

/**
 * A scratch install with pristine MyST packages: the patched packages are copied (and put
 * back to their published content, because the shared install may carry an older postinstall
 * patch), every other package is linked to the shared node_modules, which this test never writes.
 */
function scratchInstall(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-myst-patch-"));
  fs.mkdirSync(path.join(root, "node_modules"));
  for (const entry of fs.readdirSync(sharedModules)) {
    if (entry === ".bin" || entry === ".package-lock.json") continue;
    const from = path.join(sharedModules, entry);
    const to = path.join(root, "node_modules", entry);
    if (patched.includes(entry)) fs.cpSync(from, to, { recursive: true });
    else fs.symlinkSync(from, to, "junction");
  }
  const modules = path.join(root, "node_modules");
  for (const file of ["markdown-it-dollarmath/dist/index.js", "myst-to-html/dist/utils.js"]) {
    const target = path.join(modules, file);
    fs.writeFileSync(target, fs.readFileSync(target, "utf8").replace("utils.mjs", "utils.js"));
  }
  const directives = path.join(modules, "markdown-it-myst/dist/directives.js");
  const patchedHead = /const blockLinesByState = new WeakMap\(\);\nfunction computeBlockTightness\(state, map\) \{\n(?:.*\n){6}/u;
  fs.writeFileSync(directives, fs.readFileSync(directives, "utf8")
    .replace(patchedHead, "function computeBlockTightness(src, map) {\n    const lines = src.split('\\n');\n")
    .replace("computeBlockTightness(state, token.map)", "computeBlockTightness(state.src, token.map)"));
  return root;
}

/** Blank lines around the fences give every `tight` value: false, "before", "after" and true. */
const EXPECTED_TIGHT: unknown[] = [false, "before", "after", true, false];
const SOURCE = [
  "text", "", "```{note}", "a", "```", "", "next",
  "```{note}", "b", "```", "", "after",
  "", "```{note}", "c", "```", "tight after",
  "t", "```{note}", "d", "```", "t",
  "", "```{warning}", "e", "```", "",
].join("\n");

/** A part with a line break, which the published citations rule reads with its expression for nothing. */
const CITING = "[@broken\n b] and [@seen] at www.example.org/@nobody";

/** Three footnotes: the published rule copies the whole token list once for each. */
const NOTED = "One[^a], two[^b], three[^c].\n\n[^a]: A.\n\n[^b]: B.\n\n[^c]: C.\n";

/** Far more levels than the tree keeps, for tokens built in code. */
const LEVELS = 100 * MAX_TREE_DEPTH;

/** The body shared by the bundled entry and the Node-run script: parse, count splits, reads and copies, render. */
const PROBE = `
import MarkdownIt from "markdown-it";
import footnotePlugin from "markdown-it-footnote";
import { citationsPlugin, directivePlugin } from "markdown-it-myst";
import { mystParse, tokensToMyst } from "myst-parser";
import { mystToHtml } from "myst-to-html";
export function probe(source) {
  const original = String.prototype.split;
  let splits = 0;
  String.prototype.split = function (...args) {
    if (args[0] === "\\n" && this.length === source.length) splits += 1;
    return original.apply(this, args);
  };
  try {
    const tokens = new MarkdownIt().use(directivePlugin).parse(source, {});
    const tight = tokens.filter((token) => token.type === "parsed_directive_open").map((token) => token.meta.tight);
    return { tight, splits };
  } finally {
    String.prototype.split = original;
  }
}
export function cites(source) {
  const original = String.prototype.match;
  let brokenPartsRead = 0;
  String.prototype.match = function (pattern) {
    if (pattern.source?.includes("(-)?@") && this.includes("\\n")) brokenPartsRead += 1;
    return original.call(this, pattern);
  };
  try {
    const [inline] = new MarkdownIt().use(citationsPlugin).parseInline(source, {});
    const labels = inline.children.filter((token) => token.type === "cite").map((token) => token.meta.label);
    return { labels, brokenPartsRead };
  } finally {
    String.prototype.match = original;
  }
}
export function notes(source) {
  const original = Array.prototype.concat;
  let copied = 0;
  Array.prototype.concat = function (...args) {
    const result = original.apply(this, args);
    copied += result.length;
    return result;
  };
  try {
    const tokens = JSON.stringify(new MarkdownIt().use(footnotePlugin).parse(source, {}));
    return { tokens, copied };
  } finally {
    Array.prototype.concat = original;
  }
}
export function depth(levels) {
  const tokens = [];
  for (let level = 0; level < levels; level += 1) tokens.push({ type: "blockquote_open", map: [0, 1] });
  for (let level = 0; level < levels; level += 1) tokens.push({ type: "blockquote_close" });
  let node = tokensToMyst("x", tokens, {});
  let deepest = 0;
  for (; node.children?.length; node = node.children[0]) deepest += 1;
  return deepest;
}
export function html() {
  return mystToHtml(mystParse("Euler $e^{i\\\\pi}+1=0$ and *emphasis*.", {}));
}
`;

type Probe = { tight: unknown[]; splits: number };
type Cites = { labels: string[]; brokenPartsRead: number };
type Notes = { tokens: string; copied: number };
type ProbeModule = {
  probe(source: string): Probe;
  cites(source: string): Cites;
  notes(source: string): Notes;
  depth(levels: number): number;
  html(): string;
};

async function plugin(): Promise<{
  mystPatchPlugin: import("esbuild").Plugin;
  patchMystSource(filePath: string, source: string): string | undefined;
}> {
  return import(pathToFileURL(path.join(projectRoot, "scripts/myst-patches.mjs")).href);
}

/** Only the import-path correction, so the control build shows the split count of the package alone. */
const importOnly: import("esbuild").Plugin = {
  name: "import-only",
  setup(builder) {
    builder.onResolve({ filter: /^markdown-it\/lib\/common\/utils\.js$/ }, (args) =>
      builder.resolve("markdown-it/lib/common/utils.mjs", { resolveDir: args.resolveDir, kind: args.kind }));
  },
};

async function bundle(root: string, withPlugin: boolean, extra: import("esbuild").Plugin[] = []): Promise<{ module: ProbeModule; inputs: string[] }> {
  fs.writeFileSync(path.join(root, "entry.mjs"), PROBE);
  const outfile = path.join(root, `out/bundle-${withPlugin ? "patched" : "control"}.cjs`);
  const result = await build({
    absWorkingDir: root,
    entryPoints: ["entry.mjs"],
    outfile,
    bundle: true,
    platform: "node",
    format: "cjs",
    metafile: true,
    logLevel: "silent",
    plugins: withPlugin ? [(await plugin()).mystPatchPlugin] : extra,
  });
  return {
    module: createRequire(path.join(root, "x.js"))(outfile),
    inputs: Object.keys(result.metafile.inputs),
  };
}

function fingerprint(): string[] {
  return patchedFiles.map((file) => {
    const target = path.join(sharedModules, file);
    return `${file} ${fs.statSync(target).mtimeMs} ${createHash("sha256").update(fs.readFileSync(target)).digest("hex")}`;
  });
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S5
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S6
test("the esbuild plugin patches the MyST packages in memory: one line split per parse, same tightness and citations", async () => {
  const before = fingerprint();
  const root = scratchInstall();
  try {
    const onDisk = patchedFiles.map((file) => fs.readFileSync(path.join(root, "node_modules", file), "utf8"));
    await assert.rejects(bundle(root, false), /Could not resolve "markdown-it\/lib\/common\/utils\.js"/u, "published import path");
    const control = await bundle(root, false, [importOnly]);
    assert.equal(control.module.probe(SOURCE).splits, 5, "without the plugin the package splits for every fence");

    const plugged = await bundle(root, true);
    const result = plugged.module.probe(SOURCE);
    assert.equal(result.splits, 1, "the patched package splits the source once for the whole parse");
    assert.deepEqual(result.tight, control.module.probe(SOURCE).tight);
    assert.deepEqual(result.tight, EXPECTED_TIGHT);
    const long = Array.from({ length: 200 }, (_, index) => `text ${index}\n\n\`\`\`{note}\nbody\n\`\`\``).join("\n\n");
    const many = plugged.module.probe(long);
    assert.equal(many.splits, 1, "one split for a long document with 200 directive fences");
    assert.deepEqual(many.tight, control.module.probe(long).tight);
    assert.ok(plugged.inputs.some((input) => input.endsWith("markdown-it/lib/common/utils.mjs")), "corrected import path");
    assert.ok(!plugged.inputs.some((input) => input.endsWith("markdown-it/lib/common/utils.js")));
    assert.match(plugged.module.html(), /<em>emphasis<\/em>/u);
    assert.match(plugged.module.html(), /math/u);
    const published = control.module.cites(CITING);
    const rewritten = plugged.module.cites(CITING);
    assert.ok(published.brokenPartsRead > 0, "without the plugin the rule reads a part with a line break");
    assert.equal(rewritten.brokenPartsRead, 0, "the patched rule refuses that part before the expression");
    assert.deepEqual(rewritten.labels, published.labels);
    assert.deepEqual(rewritten.labels, ["broken", "seen"]);
    const copying = control.module.notes(NOTED);
    const appending = plugged.module.notes(NOTED);
    assert.equal(appending.tokens, copying.tokens);
    assert.ok(appending.copied < copying.copied,
      `the bundle holds the patched footnotes rule: ${appending.copied} elements copied, ${copying.copied} without it`);
    assert.throws(() => control.module.depth(LEVELS), RangeError, "without the plugin the bound is absent");
    assert.equal(plugged.module.depth(LEVELS), MAX_TREE_DEPTH + 1, "the bundle holds the bound on the tree's depth");

    assert.deepEqual(
      patchedFiles.map((file) => fs.readFileSync(path.join(root, "node_modules", file), "utf8")),
      onDisk, "the packages on disk are not written");
    assert.deepEqual(fingerprint(), before, "the real node_modules is not written");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S3
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S6
test("the Node load hook patches the MyST packages for Node-run code without writing them", () => {
  const before = fingerprint();
  const root = scratchInstall();
  try {
    const print = `{ ...probe(${JSON.stringify(SOURCE)}), ...cites(${JSON.stringify(CITING)}), ...notes(${JSON.stringify(NOTED)}), depth: depth(${LEVELS}), html: html() }`;
    fs.writeFileSync(path.join(root, "run.mjs"), `${PROBE}\nconsole.log(JSON.stringify(${print}));\n`);
    const onDisk = patchedFiles.map((file) => fs.readFileSync(path.join(root, "node_modules", file), "utf8"));
    const register = pathToFileURL(path.join(projectRoot, "scripts/register-myst-patches.mjs")).href;

    const hooked = spawnSync(process.execPath, ["--import", register, "run.mjs"], { cwd: root, encoding: "utf8" });
    assert.equal(hooked.status, 0, hooked.stderr);
    const result = JSON.parse(hooked.stdout) as Probe & Cites & Notes & { depth: number; html: string };
    assert.equal(result.splits, 1);
    assert.deepEqual(result.tight, EXPECTED_TIGHT);
    assert.match(result.html, /<em>emphasis<\/em>/u);
    assert.equal(result.brokenPartsRead, 0, "the hook patches the citations rule");
    assert.deepEqual(result.labels, ["broken", "seen"]);
    assert.equal(result.depth, MAX_TREE_DEPTH + 1, "the hook bounds the depth of the tree");
    const run = spawnSync(process.execPath, ["run.mjs"], { cwd: root, encoding: "utf8" });
    assert.notEqual(run.status, 0, "without the hook the published import path does not resolve");
    assert.ok(result.tokens.includes('"footnote_block_close"'), "the hook's footnotes rule moves the notes");
    assert.deepEqual(
      patchedFiles.map((file) => fs.readFileSync(path.join(root, "node_modules", file), "utf8")),
      onDisk, "the packages on disk are not written");
    assert.deepEqual(fingerprint(), before, "the real node_modules is not written");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S3
test("a MyST package of another version or with unexpected content fails the build", async () => {
  const changes = ["version", "content", "citations", "footnotes version", "footnotes content", "tree version", "tree content"] as const;
  for (const change of changes) {
    const root = scratchInstall();
    try {
      const directory = path.join(root, "node_modules/markdown-it-myst");
      if (change === "version") {
        const manifest = path.join(directory, "package.json");
        fs.writeFileSync(manifest, fs.readFileSync(manifest, "utf8").replace('"1.1.0"', '"1.1.1"'));
      } else if (change === "content") {
        const file = path.join(directory, "dist/directives.js");
        fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("function computeBlockTightness", "function computeTightness"));
      } else if (change === "citations") {
        const file = path.join(directory, "dist/citations.js");
        fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("function isUrlContext", "function isAddressContext"));
      } else {
        const [name, manifest, content] = change.startsWith("tree")
          ? ["myst-parser", ['"1.8.1"', '"1.8.2"'], ["remove(tree, '_remove');", "remove(tree, '_drop');"]] as const
          : ["markdown-it-footnote", ['"4.0.0"', '"4.0.1"'], ["state.tokens.concat(tokens)", "state.tokens.concat(...tokens)"]] as const;
        const version = change.endsWith("version");
        const source = name === "myst-parser" ? "dist/tokensToMyst.js" : "index.mjs";
        const file = path.join(root, "node_modules", name, version ? "package.json" : source);
        const [published, changed] = version ? manifest : content;
        const before = fs.readFileSync(file, "utf8");
        assert.ok(before.includes(published), published);
        fs.writeFileSync(file, before.replace(published, changed));
      }
      const message = change === "citations"
        ? /Review the MyST source patch for markdown-it-myst@1\.1\.0: dist\/citations\.js has unexpected content/u
        : change.startsWith("footnotes")
          ? /Review the MyST source patch for markdown-it-footnote/u
          : change.startsWith("tree")
          ? /Review the MyST source patch for myst-parser/u
          : /Review the MyST source patch for markdown-it-myst/u;
      await assert.rejects(bundle(root, true), message, change);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S3
test("any changed part of the citations rule fails the patch, and a patched rule is left as is", async () => {
  const { patchMystSource } = await plugin();
  const file = path.join(sharedModules, "markdown-it-myst/dist/citations.js");
  const published = fs.readFileSync(file, "utf8");
  const patchedSource = patchMystSource(file, published) as string;
  assert.notEqual(patchedSource, published);
  assert.equal(patchMystSource(file, patchedSource), patchedSource);
  // One change in each of the three replaced parts: the head of the rule, the parts and the address check.
  for (const [part, changed] of [
    ["isLinkContext(state) || isUrlContext(state)", "isUrlContext(state)"],
    ["str.split(';')", "str.split(',')"],
    ["[a-z]{2,}", "[a-z]{3,}"],
  ]) {
    assert.ok(published.includes(part), part);
    assert.throws(
      () => patchMystSource(file, published.replace(part, changed)),
      /Review the MyST source patch for markdown-it-myst@1\.1\.0: dist\/citations\.js has unexpected content/u,
      part,
    );
  }
});

/**
 * The extension host loads no Node hook, so a file under test/integration must not reach the MyST
 * engine (directly or through a relative import): it takes rendered HTML from the bundle built by
 * esbuild.mjs (out/test/bundle/mystRenderer.js), which carries the source patches.
 */
test("no integration test imports the MyST engine unbundled", () => {
  const engine = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'](?:myst-[\w-]+|markdown-it-[\w-]+|unified)["']/u;
  // `import type` is erased by tsc: it never loads the module in the host.
  const relative = /(?<!import type[^;]*?)(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'](\.[^"']+)["']/gu;
  const resolve = (from: string, specifier: string): string | undefined => {
    const base = path.resolve(path.dirname(from), specifier);
    return [`${base}.ts`, path.join(base, "index.ts")].find((candidate) => fs.existsSync(candidate));
  };
  const listed = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { return entry.name === "fixtures" ? [] : listed(full); }
    return entry.name.endsWith(".ts") ? [full] : [];
  });
  const offenders: string[] = [];
  for (const entry of listed(path.join(projectRoot, "test", "integration"))) {
    const seen = new Set<string>();
    const stack = [entry];
    while (stack.length > 0) {
      const file = stack.pop() as string;
      if (seen.has(file)) { continue; }
      seen.add(file);
      const source = fs.readFileSync(file, "utf8");
      if (engine.test(source) || file.endsWith(path.join("render", "mystEngine.ts"))) {
        offenders.push(`${path.relative(projectRoot, entry)} -> ${path.relative(projectRoot, file)}`);
        break;
      }
      for (const match of source.matchAll(relative)) {
        const next = resolve(file, match[1]);
        if (next !== undefined) { stack.push(next); }
      }
    }
  }
  assert.deepEqual(offenders, [], "integration tests must use out/test/bundle/mystRenderer.js");
});
