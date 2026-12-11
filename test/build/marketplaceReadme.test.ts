import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

test("packaging pins Marketplace URLs to the release without editing the README", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-marketplace-"));
  const projectRoot = path.resolve(__dirname, "../../..");
  const readme = "[![Preview](images/readme/preview.png)](images/readme/preview.png)\n";
  try {
    fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(root, "node_modules/@vscode/vsce"), { recursive: true });
    fs.copyFileSync(path.join(projectRoot, "scripts/package-extension.mjs"), path.join(root, "scripts/package-extension.mjs"));
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
      version: "1.2.3", repository: { url: "https://github.com/example/studio.git" },
    }));
    fs.writeFileSync(path.join(root, "README.md"), readme);
    fs.writeFileSync(path.join(root, "node_modules/@vscode/vsce/vsce"), "console.log(JSON.stringify(process.argv.slice(2)));\n");
    // Each check of the VSIX, replaced by a script that records its arguments and exits with the code of its file.
    for (const [script, name] of [["package_secret_scan.py", "scan"], ["package_content_check.py", "content"]]) {
      fs.writeFileSync(path.join(root, "scripts", script), [
        "import pathlib, sys",
        `pathlib.Path('${name}-arguments.txt').write_text(' '.join(sys.argv[1:]))`,
        `sys.exit(int(pathlib.Path('${name}-exit').read_text()))`,
        "",
      ].join("\n"));
      fs.writeFileSync(path.join(root, `${name}-exit`), "0");
    }
    const result = spawnSync(process.execPath, ["scripts/package-extension.mjs"], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), [
      "package", "--out", "out/reports/package/markdown-okf-schema-studio.vsix", "--skip-license",
      "--baseContentUrl", "https://github.com/example/studio/blob/v1.2.3/",
      "--baseImagesUrl", "https://media.githubusercontent.com/media/example/studio/v1.2.3/",
    ]);
    assert.equal(fs.readFileSync(path.join(root, "README.md"), "utf8"), readme);
    assert.equal(fs.readFileSync(path.join(root, "scan-arguments.txt"), "utf8"), "--vsix out/reports/package/markdown-okf-schema-studio.vsix",
      "the package step scans the VSIX it wrote");
    assert.equal(fs.readFileSync(path.join(root, "content-arguments.txt"), "utf8"), "--vsix out/reports/package/markdown-okf-schema-studio.vsix",
      "the package step checks the entries of the VSIX it wrote");
    assert.ok(fs.existsSync(path.join(root, "out/reports/package")));
    fs.rmSync(path.join(root, "scan-arguments.txt"));
    fs.rmSync(path.join(root, "content-arguments.txt"));
    fs.writeFileSync(path.join(root, "node_modules/@vscode/vsce/vsce"), "process.exitCode = 7;\n");
    const failed = spawnSync(process.execPath, ["scripts/package-extension.mjs"], { cwd: root, encoding: "utf8" });
    assert.equal(failed.status, 7);
    assert.equal(fs.existsSync(path.join(root, "scan-arguments.txt")), false, "a packaging tool that failed leaves nothing to scan");
    assert.equal(fs.existsSync(path.join(root, "content-arguments.txt")), false, "a packaging tool that failed leaves nothing to check");
    // Either check fails the package step, and the other one runs too.
    // @tests_req SwRS-MDOKFSTUDIO-TRUST-095#S3
    fs.writeFileSync(path.join(root, "node_modules/@vscode/vsce/vsce"), "console.log('[]');\n");
    for (const [scanExit, contentExit] of [["1", "0"], ["0", "1"]]) {
      fs.writeFileSync(path.join(root, "scan-exit"), scanExit);
      fs.writeFileSync(path.join(root, "content-exit"), contentExit);
      fs.rmSync(path.join(root, "scan-arguments.txt"), { force: true });
      fs.rmSync(path.join(root, "content-arguments.txt"), { force: true });
      const refused = spawnSync(process.execPath, ["scripts/package-extension.mjs"], { cwd: root, encoding: "utf8" });
      assert.equal(refused.status, 1, "a failing check must fail the package step");
      assert.ok(fs.existsSync(path.join(root, "scan-arguments.txt")), "the secret scan runs whatever the content check says");
      assert.ok(fs.existsSync(path.join(root, "content-arguments.txt")), "the content check runs whatever the secret scan says");
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
