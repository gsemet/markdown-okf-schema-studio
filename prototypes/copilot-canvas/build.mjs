import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mystPatchPlugin } from "../../scripts/myst-patches.mjs";

export const prototypeRoot = dirname(fileURLToPath(import.meta.url));
export const worktree = resolve(prototypeRoot, "..", "..");
export const bundleRoot = join(worktree, "out", "bundle");

export async function buildHost(outDir) {
  const { build } = createRequire(join(worktree, "package.json"))("esbuild");
  await build({
    entryPoints: [join(prototypeRoot, "host.mjs")],
    outfile: join(outDir, "host.cjs"),
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    alias: {
      "#studio": join(worktree, "src"),
      "js-yaml": join(worktree, "scripts", "js-yaml-shim.mjs"),
    },
    plugins: [mystPatchPlugin],
  });
}
