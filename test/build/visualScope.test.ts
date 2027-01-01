import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { test } from "node:test";

import { build, type BuildOptions } from "esbuild";

import { SHIPPED } from "../page/editEqualityCorpus";

/**
 * The scope list of the visual stage (`scripts/visual-scope-paths.txt`) covers everything the stage
 * imports. The stage is `npm run bundle` (`node esbuild.mjs`), `visual:render`
 * (`out/test/visual/renderFixtures.js`), `capture.py`, the page tests of `test:breakout`,
 * `test:breakout-2` and `test:breakout-4` and the use case walks of `test:walks` (every `test/walks/*.test.ts`); this test bundles each entry with esbuild (every package left external) and reads the repository files
 * of the metafile. A file that no entry of the list covers fails the test, with the entry it came from.
 * The list of the equality tests (`scripts/equality-scope-paths.txt`) holds their shipped documents
 * and itself.
 */
const root = path.resolve(__dirname, "../../..");
const bundles = require(path.join(root, "scripts", "page-bundle.mjs")) as {
  pageBundleOptions(options: { highlightLanguages: readonly string[]; minify: boolean }): BuildOptions;
  extensionBundleOptions(options?: { minify?: boolean }): BuildOptions;
  lazyModuleOptions(options: { katexEntry: string; minify?: boolean }): BuildOptions;
  mermaidBundleOptions(options?: { minify?: boolean }): BuildOptions;
  excalidrawBundleOptions(options?: { minify?: boolean }): BuildOptions;
};
const { browserBundleOptions } = require(path.join(root, "scripts", "check-browser-build.mjs")) as {
  browserBundleOptions(): BuildOptions;
};
const { webHostBundleOptions } = require(path.join(root, "scripts", "web-host-bundle.mjs")) as {
  webHostBundleOptions(options?: { cwd?: string }): BuildOptions & { alias: Record<string, string> };
};
const katexEntry = createRequire(path.join(root, "package.json")).resolve("katex");

const read = (file: string): string => fs.readFileSync(path.join(root, file), "utf8");
const listOf = (file: string): string[] => read(file)
  .split(/\r?\n/u)
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));
const scopeList = listOf("scripts/visual-scope-paths.txt");

/** The rule of `scripts/visual-scope.sh`: an entry ending with "/" is a folder, any other entry is one file. */
const coveredBy = (file: string): string | undefined =>
  scopeList.find((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry));

/** The node build of a source file, as in esbuild.mjs. */
const nodeOptions = (entry: string): BuildOptions => ({ entryPoints: [entry], platform: "node", format: "cjs" });
const browserOptions = (entry: string): BuildOptions => ({ entryPoints: [entry], platform: "browser", format: "iife" });

interface Build {
  /** The source entry, as the text of esbuild.mjs or scripts/page-bundle.mjs writes it. */
  entry: string;
  /** Its `outfile`, as the text writes it; none for a build with `outdir`. */
  outfile?: string;
  options: BuildOptions;
}

/** Every build of esbuild.mjs that a visual scenario loads (the page runtime, its modules, the worker, the build-time page assets). */
const COVERED_BUILDS: Build[] = [
  { entry: "src/page/main.ts", outfile: "out/bundle/preview.js", options: bundles.pageBundleOptions({ highlightLanguages: [], minify: false }) },
  { entry: "src/page/modules/mermaidPreview.ts", options: bundles.mermaidBundleOptions() },
  { entry: "src/page/modules/vegaPreview.ts", outfile: "out/bundle/vegaPreview.js", options: browserOptions("src/page/modules/vegaPreview.ts") },
  { entry: "src/page/modules/plantumlPreview.ts", outfile: "out/bundle/plantumlPreview.js", options: browserOptions("src/page/modules/plantumlPreview.ts") },
  { entry: "src/page/modules/excalidrawPreview.ts", outfile: "out/bundle/excalidrawPreview.js", options: bundles.excalidrawBundleOptions() },
  { entry: "src/core/preview/pageBuildEntry.ts", options: nodeOptions("src/core/preview/pageBuildEntry.ts") },
  // esbuild.mjs builds the render worker with the extension's options (the js-yaml alias, the lazy requires).
  { entry: "src/node-services/renderWorker.ts", outfile: "out/bundle/renderWorker.js", options: { ...bundles.extensionBundleOptions(), entryPoints: ["src/node-services/renderWorker.ts"] } },
  // scripts/embed-page-assets.mjs builds the render worker of the embeddable page with the browser options of the check.
  { entry: "src/host-memory/browserRenderWorker.ts", options: { ...browserBundleOptions(), entryPoints: ["src/host-memory/browserRenderWorker.ts"] } },
  // The lazy modules: `lazy/highlight` is a source file, `lazy/katex` a package entry (a node_modules path).
  { entry: "src/core/render/highlight.ts", options: bundles.lazyModuleOptions({ katexEntry }) },
];

/**
 * The two builds the visual stage runs (`npm run bundle`) but no visual scenario loads, so the list
 * does not have to cover their imports:
 * - `out/bundle/extension.js` (entry `src/extension.ts`, which imports `src/host-vscode/`): the
 *   extension host bundle. The list still covers `src/extension.ts` and `src/host-vscode/`, because
 *   the workspace use case walks import them.
 * - `out/test/bundle/mystRenderer.js` (entry `src/core/render/mystRenderer.ts`): the renderer of the
 *   integration tests in the extension host. It is under `src/core/`, so it is in scope anyway.
 */
const EXCLUDED_BUILDS: Build[] = [
  { entry: "src/extension.ts", outfile: "out/bundle/extension.js", options: {} },
  { entry: "src/core/render/mystRenderer.ts", outfile: "out/test/bundle/mystRenderer.js", options: {} },
];

/** What esbuild.mjs and scripts/page-bundle.mjs hold today: a new build changes a count and fails the test below. */
const BUILD_CALLS_OF_ESBUILD_MJS = 10;
const ENTRY_POINTS_OF = { "esbuild.mjs": 5, "scripts/page-bundle.mjs": 5, "scripts/embed-page-assets.mjs": 1 } as const;

/** The build tools, bundled as Node scripts: a file they import must be in the list as well. */
const BUILD_TOOLS = [
  "esbuild.mjs", "scripts/register-myst-patches.mjs", "scripts/node-test.mjs", "scripts/e2e-campaign.mjs", "scripts/web-host-bundle.mjs",
];

/**
 * The web host bundle (`scripts/web-host-bundle.mjs`, the Chromium tests of `test/host-web/` load its
 * output) with its options, less the alias of `@studio/embed-page-assets` to the built index, which a
 * checkout that has not run `npm run bundle` lacks.
 */
function webHostBuild(): BuildOptions {
  const options = webHostBundleOptions();
  const { "@studio/embed-page-assets": assets, ...alias } = options.alias;
  assert.ok(assets.endsWith("index.js"), "the page assets resolve to the built index");
  return { ...options, alias };
}

/** The files a page test script of package.json lists (`out/test/page/<name>.test.js` is `test/page/<name>.test.ts`). */
function breakoutTests(name: "test:breakout" | "test:breakout-2" | "test:breakout-4"): string[] {
  const script = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts[name];
  const files = [...script.matchAll(/out\/(test\/[\w./-]+)\.js\b/gu)].map((match) => `${match[1]}.ts`);
  assert.ok(files.length > 0, `${name} lists its files`);
  return files;
}

/** The `test:walks` files: every test of test/walks/, so a new walk file needs no edit here. */
function walkTests(): string[] {
  const files = fs.readdirSync(path.join(root, "test/walks")).filter((name) => name.endsWith(".test.ts"));
  assert.ok(files.length > 0, "test/walks/ holds its walks");
  return files.map((name) => `test/walks/${name}`);
}

/** Every file of the repository that a bundle of `options` imports. */
async function importedFiles(options: BuildOptions): Promise<string[]> {
  const result = await build({
    ...options,
    bundle: true,
    packages: "external",
    format: options.format ?? "esm",
    outfile: undefined,
    outdir: "out/unused",
    write: false,
    metafile: true,
    sourcemap: false,
    minify: false,
    logLevel: "silent",
    absWorkingDir: root,
  });
  return Object.keys(result.metafile.inputs)
    .filter((input) => !input.startsWith("node_modules/") && fs.existsSync(path.join(root, input)))
    .sort();
}

/** The sources of esbuild.mjs and scripts/page-bundle.mjs that write an entry or an output file. */
function builtEntries(file: string): { entries: string[]; outfiles: string[] } {
  const text = read(file);
  const literals = [...text.matchAll(/entryPoints:\s*([[{][^\]}]*[\]}])/gu)].flatMap((match) =>
    [...match[1].matchAll(/"([^"]+\.(?:[cm]?[jt]s|tsx))"/gu)].map((literal) => literal[1]));
  const defaults = [...text.matchAll(/\bentry\s*=\s*"([^"]+)"/gu)].map((match) => match[1]);
  return {
    entries: [...literals, ...defaults],
    outfiles: [...text.matchAll(/\boutfile\s*[:=]\s*"([^"]+)"/gu)].map((match) => match[1]),
  };
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("every entry of the visual scope list names a file or a folder of the repository", () => {
  assert.ok(scopeList.length > 0);
  for (const entry of scopeList) {
    const target = path.join(root, entry);
    assert.ok(fs.existsSync(target), `${entry}: no such path`);
    assert.equal(fs.statSync(target).isDirectory(), entry.endsWith("/"), `${entry}: a folder ends with "/", a file does not`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("every build of esbuild.mjs is either covered by the closure test or excluded by name", () => {
  const found = [builtEntries("esbuild.mjs"), builtEntries("scripts/page-bundle.mjs"), builtEntries("scripts/embed-page-assets.mjs")];
  const known = [...COVERED_BUILDS, ...EXCLUDED_BUILDS];
  const hint = "add the build to COVERED_BUILDS (a visual scenario loads it) or EXCLUDED_BUILDS (with its reason) in test/build/visualScope.test.ts";
  assert.deepEqual(
    [...new Set(found.flatMap((builds) => builds.entries))].sort(),
    known.map((item) => item.entry).sort(),
    `the entries written in esbuild.mjs, scripts/page-bundle.mjs and scripts/embed-page-assets.mjs differ from the known builds; ${hint}`,
  );
  assert.deepEqual(
    found.flatMap((builds) => builds.outfiles).sort(),
    known.flatMap((item) => (item.outfile ? [item.outfile] : [])).sort(),
    `the output files written in esbuild.mjs, scripts/page-bundle.mjs and scripts/embed-page-assets.mjs differ from the known builds; ${hint}`,
  );
  // A build whose entry is not a string literal would escape the two scans above.
  assert.equal(read("esbuild.mjs").match(/\bbuild\(/gu)?.length, BUILD_CALLS_OF_ESBUILD_MJS, `a build call was added to or removed from esbuild.mjs; ${hint}`);
  assert.equal(read("scripts/embed-page-assets.mjs").match(/\bbuild\(/gu)?.length, 1, `a build call was added to or removed from scripts/embed-page-assets.mjs; ${hint}`);
  for (const [file, count] of Object.entries(ENTRY_POINTS_OF)) {
    assert.equal(read(file).match(/entryPoints:/gu)?.length, count, `an entryPoints was added to or removed from ${file}; ${hint}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the scope list covers every repository file that the visual stage imports", async () => {
  const entries: { name: string; options: BuildOptions }[] = [
    ...COVERED_BUILDS.map((item) => ({ name: `${item.entry} (esbuild.mjs)`, options: item.options })),
    { name: "test/visual/renderFixtures.ts (visual:render)", options: nodeOptions("test/visual/renderFixtures.ts") },
    ...(["test:breakout", "test:breakout-2", "test:breakout-4"] as const).flatMap((script) =>
      breakoutTests(script).map((file) => ({ name: `${file} (${script})`, options: nodeOptions(file) }))),
    ...walkTests().map((file) => ({ name: `${file} (test:walks)`, options: nodeOptions(file) })),
    { name: "src/host-web/index.ts (bundle:web-host)", options: webHostBuild() },
    ...BUILD_TOOLS.map((file) => ({ name: `${file} (build tool)`, options: { entryPoints: [file], platform: "node" as const } })),
  ];
  const files = await Promise.all(entries.map(async (item) => ({ ...item, files: await importedFiles(item.options) })));
  const uncovered = files.flatMap((item) =>
    item.files.filter((file) => coveredBy(file) === undefined).map((file) => `${file}  (imported by ${item.name})`));
  assert.deepEqual(uncovered, [], "add each of these to scripts/visual-scope-paths.txt, or remove the import");
  // The closure is real: the entries reach the folders the list names first.
  const reached = new Set(files.flatMap((item) => item.files));
  for (const folder of ["src/core/", "src/page/", "src/node-services/", "test/visual/", "test/page/", "test/shared/", "test/walks/"]) {
    assert.ok([...reached].some((file) => file.startsWith(folder)), `no entry imports ${folder}`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the web host bundle starts from the entry of the web host and resolves the page assets to the built index", () => {
  const options = webHostBundleOptions({ cwd: root });
  assert.deepEqual(options.entryPoints, [path.join(root, "src/host-web/index.ts")]);
  assert.equal(options.platform, "browser");
  assert.equal(options.splitting, true);
  assert.equal(options.alias["@studio/embed-page-assets"], path.join(root, "out/embed/page/index.js"));
  for (const entry of ["src/host-web/", "test/host-web/", "scripts/web-host-bundle.mjs"]) {
    assert.notEqual(coveredBy(entry), undefined, `${entry}: not in scripts/visual-scope-paths.txt`);
  }
});

// What the stage opens without importing it. Each path is covered by the list; a path that stops
// being covered fails here. The Python drivers of test/visual/ open test/shared/geometry-checks.js,
// the fixtures and the reference pictures, which sit in covered folders.
const READ_WITHOUT_IMPORT: Record<string, string> = {
  "scripts/myst-patch-hooks.mjs": "register-myst-patches.mjs registers it by name for `node --import`",
  "scripts/js-yaml-shim.mjs": "page-bundle.mjs aliases js-yaml to it with a file URL",
  "scripts/excalidraw-licenses.txt": "esbuild.mjs reads it to write the Excalidraw LICENSE",
  "test/shared/geometry-checks.js": "capture_support.py reads it as the geometry check source",
  "test/visual/fixtures/01-handbook-overview.md": "renderFixtures.ts reads every fixture of the folder",
  "test/visual/external-img/markdown-logo.png": "capture_layout_checks.py reads it (the figures reach external-img/ with a relative path)",
  "test/visual/capture.py": "`uv run python test/visual/capture.py` is the last step of test:visual",
  "test/visual/merge_parts.py": "ci-visual runs it to merge the parts",
  "package.json": "npm runs the scripts that start the stage, test:breakout, test:breakout-2 and test:breakout-4 name their files and the walk bench reads the save key binding",
  "test/integration/fixtures/acceptance/trust-security/offline.md": "test/walks/bench.ts reads the fixtures of a walk",
  "package-lock.json": "npm ci installs the packages the bundles import",
  "pyproject.toml": "uv installs the Python groups of the capture drivers",
  "uv.lock": "uv installs the Python groups of the capture drivers",
  ".nvmrc": "setup-node reads the Node version",
  ".python-version": "uv reads the Python version",
  ".gitattributes": "it decides the LFS files and the line endings of the fixtures and reference pictures",
  "tsconfig.json": "`npm run compile` (tsc -p .) writes the files visual:render runs",
  justfile: "the recipes the jobs call",
};

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the scope list covers every file the visual stage reads without importing it", () => {
  for (const [file, reason] of Object.entries(READ_WITHOUT_IMPORT)) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file}: no such file (${reason})`);
    assert.notEqual(coveredBy(file), undefined, `${file}: not in scripts/visual-scope-paths.txt (${reason})`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the files the list leaves out are the ones the visual stage does not read", () => {
  for (const file of [
    ".github/workflows/ci.yml", "docs/how-we-test.md", "requirements/config.yml", "skills/writing-for-markdown-okf-schema-studio/SKILL.md",
    ".agents/constitution.md", "sphinx/conf.py", "test/build/visualScope.test.ts", "test/build/test_visual_scope.py",
    "test/integration/run-tests.ts", "scripts/visual-scope.sh",
  ]) {
    if (fs.existsSync(path.join(root, file))) assert.equal(coveredBy(file), undefined, `${file} is read by no part of the visual stage`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
test("the list of the equality tests holds their shipped documents and itself, nothing else", () => {
  assert.deepEqual(listOf("scripts/equality-scope-paths.txt").sort(), [...SHIPPED, "scripts/equality-scope-paths.txt"].sort());
});
