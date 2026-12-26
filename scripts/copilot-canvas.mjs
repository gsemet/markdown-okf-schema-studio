import { build } from "esbuild";
import { copyFile, cp, mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import * as path from "node:path";

import { bundledPackages } from "./embed-page-assets.mjs";
import { thirdPartyNotices } from "./embed-package.mjs";
import { mystPatchPlugin } from "./myst-patches.mjs";
import { javaScriptOutputs, pageAssets, writeShippedList } from "./shipped-list.mjs";
import { webHostBundleOptions } from "./web-host-bundle.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const extension = path.join(root, "com.github.copilot/extensions/markdown-studio");
const output = path.join(extension, "build");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

// @implements_req SwRS-MDOKFSTUDIO-DELIV-042
const host = await build({
  entryPoints: [path.join(root, "src/node-services/copilotCanvas/index.ts")],
  outfile: path.join(output, "host.cjs"), bundle: true, platform: "node", target: "node24",
  format: "cjs", plugins: [mystPatchPlugin], metafile: true,
});
const browser = await build({
  ...webHostBundleOptions({ cwd: root, minify: true }),
  entryPoints: [path.join(root, "src/host-web/canvasClient.ts")],
  outdir: path.join(output, "assets"),
  metafile: true,
});
const page = pageAssets(root);
const packages = new Map([...bundledPackages([host.metafile, browser.metafile]), ...page.packages]
  .map((item) => [`${item.name}@${item.version}`, item]));
writeShippedList("canvas", {
  // The host metafile is relative to the working directory, the browser one to the root.
  files: [...javaScriptOutputs([host.metafile], { base: process.cwd(), root }), ...javaScriptOutputs([browser.metafile], { base: root }), ...page.files],
  packages: [...packages.values()],
  root,
});
await copyFile(path.join(root, "LICENSE"), path.join(output, "LICENSE"));
await writeFile(path.join(output, "THIRD-PARTY-NOTICES.md"), `${thirdPartyNotices(
  [...packages.keys()].sort().map((key) => packages.get(key)), "markdown-okf-schema-studio Copilot canvas",
)}\n`);

if (process.argv.includes("--activate")) {
  const project = path.join(root, ".github/extensions/markdown-studio");
  await mkdir(project, { recursive: true });
  await copyFile(path.join(extension, "extension.json"), path.join(project, "extension.json"));
  await writeFile(path.join(project, "extension.mjs"), 'import "../../../com.github.copilot/extensions/markdown-studio/extension.mjs";\n');
}
if (process.argv.includes("--package")) {
  const destination = path.join(root, "out/reports/package/copilot-plugin");
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await copyFile(path.join(root, "plugin.json"), path.join(destination, "plugin.json"));
  await copyFile(path.join(root, "LICENSE"), path.join(destination, "LICENSE"));
  await cp(path.join(root, "skills"), path.join(destination, "skills"), { recursive: true });
  await cp(extension, path.join(destination, "com.github.copilot/extensions/markdown-studio"), { recursive: true });
  console.log(`Installable plugin folder: ${path.relative(root, destination)}`);
}
console.log(`Copilot canvas built: ${path.relative(root, output)}/`);
