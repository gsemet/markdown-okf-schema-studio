import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { build, type BuildOptions, type Metafile, type Plugin } from "esbuild";

const root = path.resolve(__dirname, "../../..");
const bundles = require(path.join(root, "scripts", "page-bundle.mjs")) as {
  extensionBundleOptions(options?: { minify?: boolean }): BuildOptions;
  lazyModuleOptions(options: { katexEntry: string; minify?: boolean }): BuildOptions;
  mermaidBundleOptions(options?: { minify?: boolean }): BuildOptions;
  excalidrawBundleOptions(options?: { minify?: boolean }): BuildOptions;
  pageBundleOptions(options: { highlightLanguages: string[]; minify: boolean }): BuildOptions;
};
// The MyST packages are patched in memory, as in esbuild.mjs; without it a clean install does not resolve.
const { mystPatchPlugin } = require(path.join(root, "scripts", "myst-patches.mjs")) as { mystPatchPlugin: Plugin };
const katexEntry = createRequire(path.join(root, "package.json")).resolve("katex");

/** Bytes each package contributes to one output of a metafile. */
function packageBytes(output: Metafile["outputs"][string]): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const [input, detail] of Object.entries(output.inputs)) {
    const packages = [...input.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/gu)];
    const name = packages.at(-1)?.[1] ?? "(own src)";
    sizes.set(name, (sizes.get(name) ?? 0) + detail.bytesInOutput);
  }
  return sizes;
}

async function metafileOf(options: BuildOptions): Promise<Metafile> {
  return (await buildOf(options)).metafile;
}

async function buildOf(options: BuildOptions): Promise<{ metafile: Metafile; outputFiles: { path: string; text: string }[] }> {
  const result = await build({
    ...options,
    plugins: [mystPatchPlugin, ...(options.plugins ?? [])],
    absWorkingDir: root,
    outdir: options.outfile ? undefined : "out/unused",
    outfile: options.outfile ? "out/unused/extension.js" : undefined,
    write: false,
    metafile: true,
    sourcemap: false,
    logLevel: "silent",
  });
  return { metafile: result.metafile, outputFiles: result.outputFiles };
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S3
// @tests_req SwRS-MDOKFSTUDIO-MYST-008#S5
test("the extension bundle leaves Shiki, KaTeX and js-yaml out and loads the first two from lazy files", async () => {
  const meta = await metafileOf(bundles.extensionBundleOptions());
  const [file, output] = Object.entries(meta.outputs)[0];
  const sizes = packageBytes(output);
  assert.equal(sizes.has("@shikijs/langs"), false, "grammars are not in extension.js");
  assert.equal(sizes.has("katex"), false, "KaTeX is not in extension.js");
  assert.equal(sizes.has("js-yaml"), false, "one YAML library: js-yaml is not in extension.js");
  assert.ok((sizes.get("yaml") ?? 0) > 0, "the yaml library stays");
  assert.ok(output.bytes < 2 * 1024 * 1024, `extension.js is ${output.bytes} bytes, expected under 2 MiB (${file})`);

  const lazy = await metafileOf(bundles.lazyModuleOptions({ katexEntry }));
  const lazyNames = Object.keys(lazy.outputs).map((name) => name.split("/").slice(-2).join("/")).sort();
  assert.deepEqual(lazyNames, ["lazy/highlight.js", "lazy/katex.js"]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-046#S1
test("the Mermaid renderer is an ES module whose entry is small and whose diagram types are chunks", async () => {
  const meta = await metafileOf(bundles.mermaidBundleOptions());
  const entries = Object.entries(meta.outputs).filter(([name]) => name.endsWith("/mermaidPreview.js"));
  assert.equal(entries.length, 1);
  assert.ok(entries[0][1].bytes < 200 * 1024, `the entry is ${entries[0][1].bytes} bytes`);
  const chunks = Object.keys(meta.outputs).filter((name) => name.includes("mermaid-chunks/"));
  assert.ok(chunks.length > 10, `${chunks.length} chunks`);
  const total = Object.values(meta.outputs).reduce((sum, output) => sum + output.bytes, 0);
  assert.ok(total > 1024 * 1024, "the whole of Mermaid is still shipped");
});

/** The measured size of the Excalidraw drawer (bytes), plus 10 %: a growth beyond this is a decision, not an accident. */
const MEASURED_EXCALIDRAW_BYTES = 1_653_346;
const EXCALIDRAW_BUDGET = Math.round(MEASURED_EXCALIDRAW_BYTES * 1.1);

// @tests_req SwRS-MDOKFSTUDIO-DIAG-030#S3
test("the Excalidraw drawer is one classic script within its size budget without Mermaid, locales or the font subsetter", async () => {
  const options = bundles.excalidrawBundleOptions();
  assert.equal(options.format, "iife", "a classic script: the page loads it with a nonce, not as a module");
  const { metafile: meta, outputFiles } = await buildOf(options);
  const outputs = Object.entries(meta.outputs);
  assert.equal(outputs.length, 1, "one file, no chunk loaded at run time");
  const drawer = outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  assert.doesNotMatch(drawer, /VITE_APP_FIREBASE_CONFIG/u, "the drawer holds no Firebase web configuration of excalidraw.com");
  assert.doesNotMatch(drawer, /AIza[\w-]{35}/u, "the drawer holds no Google API key");
  const [, output] = outputs[0]!;
  assert.ok(output.bytes <= EXCALIDRAW_BUDGET, `the drawer is ${output.bytes} bytes, the budget is ${EXCALIDRAW_BUDGET}`);
  assert.ok(output.bytes > 512 * 1024, `the drawer is ${output.bytes} bytes: the engine and the fonts are in it`);
  const inputs = Object.keys(output.inputs);
  assert.ok(inputs.some((input) => input.includes("@excalidraw/excalidraw/dist/prod/index.js")), "the Excalidraw package is the engine");
  assert.deepEqual(inputs.filter((input) => /mermaid|dist\/prod\/locales\/|subset-(?:worker|shared)|pica|image-blob-reduce|harfbuzz/iu.test(input)
    && !input.startsWith("excalidraw-stub:")), [], "Mermaid, the locales, the subsetter and the picture resizer are not bundled");
  assert.ok(inputs.some((input) => input.startsWith("excalidraw-stub:")), "the stubbed modules are replaced, not dropped silently");
  const sizes = packageBytes(output);
  assert.deepEqual(inputs.filter((input) => /react-dom-client|react-dom\/client/u.test(input)), [], "no React tree is mounted: the client renderer is not bundled");
  assert.equal(sizes.has("mermaid"), false);
  assert.equal(sizes.has("@excalidraw/mermaid-to-excalidraw"), false);
  assert.equal(sizes.has("pica"), false);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-038#S2
test("the page runtime holds nothing of the draw.io viewer: the viewer is a script loaded on a page with a draw.io figure", async () => {
  const meta = await metafileOf(bundles.pageBundleOptions({ highlightLanguages: [], minify: false }));
  const [, output] = Object.entries(meta.outputs)[0]!;
  const inputs = Object.keys(output.inputs);
  assert.deepEqual(inputs.filter((input) => /vendor\/drawio|drawioPreview|drawioPrologue|viewer-static/u.test(input)), [], "no draw.io file is an input of the page bundle");
  assert.ok(output.bytes < 4 * 1024 * 1024, `preview.js is ${output.bytes} bytes: the 9 MB viewer is not in it`);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S4
// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-008#S2
// @tests_req SwRS-MDOKFSTUDIO-MYST-008#S3
test("the split bundle still highlights code, typesets maths and reads YAML directive options", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-split-"));
  try {
    const options = bundles.extensionBundleOptions({ minify: false });
    await build({
      ...options,
      plugins: [mystPatchPlugin, ...(options.plugins ?? [])],
      entryPoints: undefined,
      stdin: {
        contents: 'export { renderMyst } from "./src/core/render/mystRenderer";\n'
          + 'export { renderMathHtml } from "./test/core/render/renderMathPage";\n',
        resolveDir: root,
        loader: "ts",
      },
      absWorkingDir: root,
      outfile: path.join(directory, "bundle.js"),
      sourcemap: false,
      logLevel: "silent",
    });
    await build({
      ...bundles.lazyModuleOptions({ katexEntry, minify: false }),
      absWorkingDir: root,
      outdir: directory,
      sourcemap: false,
      logLevel: "silent",
    });
    const loaded = require(path.join(directory, "bundle.js")) as {
      renderMyst(source: string): Promise<{ html: string }>;
      renderMathHtml(html: string, stylesheetUri: string, nonce: string): string;
    };
    const highlightFile = path.join(fs.realpathSync(directory), "lazy", "highlight.js");
    await loaded.renderMyst("# No code block\n\nText.\n");
    assert.equal(require.cache[highlightFile], undefined, "a document without a code block does not load Shiki");
    const rendered = await loaded.renderMyst(
      "```{code-block} python\n---\nemphasize-lines: 1\n---\nx = 1\n```\n\nEuler $e^{i\\pi}+1=0$\n",
    );
    assert.match(rendered.html, /class="shiki/u, "the code block is highlighted by the lazy Shiki");
    assert.match(rendered.html, /data-myst-emphasize-lines="1"/u, "the YAML option is read by yaml");
    const withMath = loaded.renderMathHtml(`<html><head></head><body>${rendered.html}</body></html>`, "katex.css", "n");
    assert.match(withMath, /class="katex"/u, "the equation is typeset by the lazy KaTeX");

    // The lazy file has its own copy of the cache: the render must reach that one.
    assert.ok(require.cache[highlightFile], "the highlighter is the lazy file");
    const lazy = require(highlightFile) as { getHighlighter(): { codeToTokensWithThemes: () => unknown } };
    const blocks = Array.from({ length: 420 }, (_, index) => `\`\`\`python\nlazy_${index} = 1\n\`\`\`\n`);
    const many = [...blocks, "A note.[^one]", "", "[^one]: The note."].join("\n");
    const grammar = t.mock.method(lazy.getHighlighter(), "codeToTokensWithThemes");
    await loaded.renderMyst(many);
    assert.equal(grammar.mock.callCount(), 420);
    await loaded.renderMyst(many);
    assert.equal(grammar.mock.callCount(), 420, "the second render of more than 400 blocks runs no grammar");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
