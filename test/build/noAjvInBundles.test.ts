/**
 * No bundle of the product carries Ajv: the frontmatter schema validator is the project's own
 * interpreter, so no code of Ajv (which compiles schemas with `new Function`) reaches the extension,
 * the web host or the render worker.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { build, type BuildOptions, type Metafile, type Plugin } from "esbuild";

const root = path.resolve(__dirname, "../../..");
const pageBundle = require(path.join(root, "scripts", "page-bundle.mjs")) as {
  extensionBundleOptions(options?: { minify?: boolean }): BuildOptions;
};
const webHost = require(path.join(root, "scripts", "web-host-bundle.mjs")) as {
  webHostBundleOptions(options?: { cwd?: string; minify?: boolean }): BuildOptions;
};
const embedAssets = require(path.join(root, "scripts", "embed-page-assets.mjs")) as {
  renderWorkerAsset(): Promise<{ metafile: Metafile }>;
};
// The MyST packages are patched in memory, as in esbuild.mjs; without it a clean install does not resolve.
const { mystPatchPlugin } = require(path.join(root, "scripts", "myst-patches.mjs")) as { mystPatchPlugin: Plugin };

async function metafileOf(options: BuildOptions): Promise<Metafile> {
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
  return result.metafile;
}

const ajvInputs = (meta: Metafile): string[] => Object.keys(meta.inputs).filter((input) => /node_modules\/ajv\//u.test(input));

// @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S1
test("the extension bundle carries no input of Ajv", async () => {
  assert.deepEqual(ajvInputs(await metafileOf(pageBundle.extensionBundleOptions())), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S1
test("the web host bundle carries no input of Ajv", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "no-ajv-"));
  try {
    // The page assets are a stub: only the inputs of the host are looked at.
    const stub = path.join(folder, "page-assets.js");
    fs.writeFileSync(stub, "export default {};\n");
    const options = webHost.webHostBundleOptions({ cwd: root });
    const meta = await metafileOf({ ...options, alias: { ...options.alias, "@studio/embed-page-assets": stub } });
    assert.ok(Object.keys(meta.inputs).some((input) => input.endsWith("src/core/frontmatter/schemaValidator.ts")), "the validator is in the host");
    assert.deepEqual(ajvInputs(meta), []);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-020#S1
test("the render worker carries no input of Ajv", async () => {
  const { metafile } = await embedAssets.renderWorkerAsset();
  assert.deepEqual(ajvInputs(metafile), []);
});
