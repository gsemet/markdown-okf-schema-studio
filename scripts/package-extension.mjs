import { mkdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const repository = manifest.repository.url.replace(/\.git$/, "");
const ref = `v${manifest.version}`;
mkdirSync("out/reports/package", { recursive: true });
const result = spawnSync(process.execPath, [
  "node_modules/@vscode/vsce/vsce",
  "package",
  "--out", "out/reports/package/markdown-okf-schema-studio.vsix",
  "--skip-license",
  "--baseContentUrl", `${repository}/blob/${ref}/`,
  "--baseImagesUrl", `${repository.replace("https://github.com/", "https://media.githubusercontent.com/media/")}/${ref}/`,
], { stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) {
  process.exitCode = result.status ?? 1;
} else {
  const check = (script) => {
    const run = spawnSync("uv", [
      "run", "--no-sync", "python", script,
      "--vsix", "out/reports/package/markdown-okf-schema-studio.vsix",
    ], { stdio: "inherit" });
    if (run.error) throw run.error;
    return run.status ?? 1;
  };
  // Registries refuse a package that holds a secret; the scan runs before anything is published.
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-093
  const scan = check("scripts/package_secret_scan.py");
  // Each check runs whatever the other's result, so one run reports both.
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-095
  const content = check("scripts/package_content_check.py");
  process.exitCode = scan || content;
}
