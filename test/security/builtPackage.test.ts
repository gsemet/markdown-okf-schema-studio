/**
 * The built package, without VS Code: it reads the dependency tree installed in this checkout, builds
 * the bundles with the project's own bundle step in a temporary directory and asks the packaging tool
 * which files the VSIX would hold. It accepts no use-case path: nothing is installed again and no VSIX
 * is written.
 */
import * as assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { listFiles, PackageManager } from "@vscode/vsce";
import { networkFindings } from "./networkScan";

const repositoryRoot = path.resolve(__dirname, "../../..");

/** The files of `out/bundle` that the extension and the preview page load by name. */
const LOADED_BUNDLES = [
  "extension.js",
  "renderWorker.js",
  "lazy/highlight.js",
  "lazy/katex.js",
  "preview.js",
  "preview.css",
  "mermaidPreview.js",
  "vegaPreview.js",
  "plantumlPreview.js",
  "excalidrawPreview.js",
  "drawioPreview.js",
  "katex/katex.min.css",
  "plantuml/LICENSE",
  "excalidraw/LICENSE",
  "drawio/LICENSE",
];

/** Files a build or a test run leaves under `out/`, which no package may hold. */
const LEFTOVERS = [
  "out/test/leftover.test.js",
  "out/src/leftover.js",
  "out/boundaries/leftover.json",
  "out/reports/leftover.json",
  "out/site/index.html",
];

interface LockEntry {
  readonly version?: string;
  readonly resolved?: string;
}

function readText(...segments: string[]): string {
  return fs.readFileSync(path.join(repositoryRoot, ...segments), "utf8");
}

function lockedPackages(...segments: string[]): Record<string, LockEntry> {
  return (JSON.parse(readText(...segments)) as { packages: Record<string, LockEntry> }).packages;
}

/** The installation of this checkout: pinned Node.js, the lock file's versions, the official registry. */
function assertPinnedInstall(): void {
  assert.equal(readText(".nvmrc").trim(), "24", ".nvmrc pins another Node.js version");
  assert.equal(process.versions.node.split(".")[0], "24",
    `this run uses Node.js ${process.versions.node}, not the pinned major 24`);
  const locked = lockedPackages("package-lock.json");
  const installed = lockedPackages("node_modules", ".package-lock.json");
  assert.ok(Object.keys(installed).length > 0, "npm records no installed package");
  for (const [name, entry] of Object.entries(installed)) {
    assert.equal(entry.version, locked[name]?.version, `${name} is installed in another version than the locked one`);
  }
  for (const [name, entry] of [...Object.entries(locked), ...Object.entries(installed)]) {
    if (entry.resolved === undefined) continue;
    assert.equal(new URL(entry.resolved).origin, "https://registry.npmjs.org", `${name} comes from ${entry.resolved}`);
  }
}

/** The built-in PlantUML engine: one exact version, and that version installed. */
function assertExactEngine(): void {
  const manifest = JSON.parse(readText("package.json")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const pin = { ...manifest.dependencies, ...manifest.devDependencies }["@plantuml/core"] ?? "";
  assert.match(pin, /^\d+\.\d+\.\d+$/u, `@plantuml/core is not pinned to one exact version: "${pin}"`);
  assert.equal(lockedPackages("node_modules", ".package-lock.json")["node_modules/@plantuml/core"]?.version, pin,
    "the installed PlantUML engine is not the pinned one");
}

/** The Excalidraw drawer and the React it runs on: each pinned to one exact version, and that version installed. */
function assertExactExcalidraw(): void {
  const manifest = JSON.parse(readText("package.json")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const pins = { ...manifest.dependencies, ...manifest.devDependencies };
  for (const name of ["@excalidraw/excalidraw", "react", "react-dom"]) {
    assert.match(pins[name] ?? "", /^\d+\.\d+\.\d+$/u, `${name} is not pinned to one exact version: "${pins[name]}"`);
    assert.equal(lockedPackages("node_modules", ".package-lock.json")[`node_modules/${name}`]?.version, pins[name], `the installed ${name} is not the pinned one`);
  }
}

/** The files below `folder` of `root`, as the forward-slash paths the packaging tool prints. */
function filesUnder(root: string, folder: string): string[] {
  return fs.readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => fs.statSync(path.join(root, folder, name)).isFile())
    .map((name) => `${folder}/${name.replace(/\\/gu, "/")}`)
    .sort();
}

/**
 * The project's bundle step, run in `directory`: it writes below its working directory, which links
 * to the sources, so the `out/` folder of the checkout is left alone.
 */
function buildBundles(directory: string): void {
  const sources = path.join(directory, "src");
  fs.symlinkSync(path.join(repositoryRoot, "src"), sources, "junction");
  execFileSync(process.execPath, [path.join(repositoryRoot, "esbuild.mjs")], { cwd: directory, stdio: "pipe" });
  fs.unlinkSync(sources);
}

/**
 * The files the package ships, as the scanner reads them: the repository's shipped files outside
 * `out/` (the packaging tool's own listing of the checkout), and the bundle files built in `directory`.
 * Each line of the result is `<name in the VSIX><TAB><path on disk>`.
 */
async function shippedFilesList(directory: string, packaged: readonly string[]): Promise<string> {
  const repository = (await listFiles({ cwd: repositoryRoot, packageManager: PackageManager.None }))
    .map((file) => file.replace(/\\/gu, "/"))
    .filter((file) => !file.startsWith("out/"));
  const built = packaged.filter((file) => file.startsWith("out/"));
  return [
    ...repository.map((file) => `extension/${file}\t${path.join(repositoryRoot, file)}`),
    ...built.map((file) => `extension/${file}\t${path.join(directory, file)}`),
  ].join("\n") + "\n";
}

// The checkout runs the pinned Node.js on the locked dependencies, the bundle step writes every file
// the preview loads, with the engine's licence, and the packaging tool keeps all of out/bundle but its
// source maps.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-031#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-031#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-030#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-038#S2
test("the bundle step writes the files the preview loads and the package keeps them", async () => {
  assertPinnedInstall();
  assertExactEngine();
  assertExactExcalidraw();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-built-package-"));
  try {
    buildBundles(directory);
    const built = filesUnder(directory, "out/bundle").filter((file) => !file.endsWith(".map"));
    for (const file of LOADED_BUNDLES) {
      assert.ok(built.includes(`out/bundle/${file}`), `the build writes no out/bundle/${file}: ${built.join(", ")}`);
    }
    for (const folder of ["out/bundle/mermaid-chunks/", "out/bundle/katex/fonts/"]) {
      assert.ok(built.some((file) => file.startsWith(folder)), `the build writes nothing under ${folder}`);
    }
    assert.equal(
      fs.readFileSync(path.join(directory, "out", "bundle", "plantuml", "LICENSE"), "utf8"),
      readText("node_modules", "@plantuml", "core", "LICENSE"),
      "the bundle does not carry the licence of the installed PlantUML engine",
    );

    const licence = fs.readFileSync(path.join(directory, "out", "bundle", "excalidraw", "LICENSE"), "utf8");
    for (const notice of ["Excalidraw", "Excalifont", "Virgil", "Cascadia Code", "Liberation Sans", "Nunito", "Lilita One", "Comic Shanns", "SIL OPEN FONT LICENSE", "MIT License", "==== react ====", "==== react-dom ===="]) {
      assert.ok(licence.includes(notice), `the Excalidraw licence file does not name ${notice}`);
    }
    const drawer = fs.readFileSync(path.join(directory, "out", "bundle", "excalidrawPreview.js"), "utf8");
    assert.ok(drawer.length < 3 * 1024 * 1024, `the Excalidraw drawer is ${drawer.length} bytes, over the 3 MiB stop limit`);
    assert.doesNotMatch(drawer, /VITE_APP_FIREBASE_CONFIG/u, "the drawer holds no Firebase web configuration of excalidraw.com");
    assert.doesNotMatch(drawer, /AIza[\w-]{35}/u, "the drawer holds no Google API key");
    assert.doesNotMatch(drawer, /^import |^export \{/mu, "the drawer is a classic script, not a module");

    const drawioLicence = fs.readFileSync(path.join(directory, "out", "bundle", "drawio", "LICENSE"), "utf8");
    for (const notice of ["draw.io", "DOMPurify", "pako", "spin.js", "regenerator-runtime", "rough.js", "Apache License", "The MIT License", "The zlib License"]) {
      assert.ok(drawioLicence.includes(notice), `the draw.io licence file does not name ${notice}`);
    }
    assert.ok(drawioLicence.endsWith(readText("vendor", "drawio", "LICENSE")), "the draw.io licence file ends with the LICENSE of the vendored files");
    const drawio = fs.readFileSync(path.join(directory, "out", "bundle", "drawioPreview.js"));
    assert.ok(drawio.length < 10 * 1024 * 1024, `the draw.io drawer is ${drawio.length} bytes, over the 10 MiB stop limit`);
    for (const name of ["viewer-static.min.js", "stencils.min.js"]) {
      assert.ok(drawio.includes(fs.readFileSync(path.join(repositoryRoot, "vendor", "drawio", name))), `the draw.io drawer does not hold vendor/drawio/${name} verbatim`);
    }
    assert.match(drawio.toString("utf8", 0, 40), /^\(\(\) ?=> ?\{"use strict";/u, "the draw.io drawer starts with its prologue, a classic script, not a module");

    for (const leftover of LEFTOVERS) {
      fs.mkdirSync(path.dirname(path.join(directory, leftover)), { recursive: true });
      fs.writeFileSync(path.join(directory, leftover), "leftover\n", "utf8");
    }
    for (const file of ["package.json", ".vscodeignore"]) {
      fs.copyFileSync(path.join(repositoryRoot, file), path.join(directory, file));
    }
    const packaged = (await listFiles({ cwd: directory, packageManager: PackageManager.None }))
      .map((file) => file.replace(/\\/gu, "/"));
    assert.deepEqual(packaged.filter((file) => file.startsWith("out/")).sort(), built,
      "the package must keep all of out/bundle but its source maps, and nothing else of out/");
    assert.deepEqual(packaged.filter((file) => file.endsWith(".map")), [], "the package holds source maps");

    // The files the package ships, built from this head, hold no secret: the scan the package step
    // runs on the written VSIX (scripts/package_secret_scan.py), run here before a release is tagged.
    // @tests_req SwRS-MDOKFSTUDIO-DELIV-032#S4
    const list = path.join(directory, "shipped-files.txt");
    fs.writeFileSync(list, await shippedFilesList(directory, packaged), "utf8");
    const scan = spawnSync("uv", ["run", "--no-sync", "python", "scripts/package_secret_scan.py", "--files", list], {
      cwd: repositoryRoot,
      encoding: "utf8",
    });
    assert.equal(scan.error, undefined, `uv did not start: ${String(scan.error)}`);
    assert.equal(scan.status, 0, `the secret scan of the shipped files failed (exit ${scan.status}):\n${scan.stdout}${scan.stderr}`);
    assert.match(scan.stdout, /^package secret scan: no finding in \d+ files \(\d+ rules\)$/mu, scan.stdout);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// A local environment file, which can hold secrets, stays out of the package wherever it sits. The
// packaging tool lists a copy of this head's .vscodeignore in a temporary folder.
// @tests_req SwRS-MDOKFSTUDIO-DELIV-031#S5
test("the packaging tool lists no .env file, at the root or in a folder that ships", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-env-files-"));
  try {
    for (const file of ["package.json", ".vscodeignore"]) {
      fs.copyFileSync(path.join(repositoryRoot, file), path.join(directory, file));
    }
    // The first two show that the folder ships.
    const kept = ["images/logo.png", "images/example.env"];
    const environmentFiles = [".env", ".env.local", "images/.env", "images/.env.local"];
    for (const file of [...kept, ...environmentFiles]) {
      fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
      fs.writeFileSync(path.join(directory, file), "leftover\n", "utf8");
    }
    const packaged = (await listFiles({ cwd: directory, packageManager: PackageManager.None }))
      .map((file) => file.replace(/\\/gu, "/"));
    for (const file of kept) assert.ok(packaged.includes(file), `the package leaves out ${file}: ${packaged.join(", ")}`);
    assert.deepEqual(packaged.filter((file) => environmentFiles.includes(file)), [], "the package holds environment files");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

/** The host bundles: the files of `LOADED_BUNDLES` that the extension host loads (the page bundles are left out). */
const HOST_BUNDLES = ["extension.js", "renderWorker.js", "lazy/highlight.js", "lazy/katex.js"];

// The code the extension runs outside the preview page, and the Python files the package ships, make no
// network call of their own. It reads a rebuild of this head (the bundle step and the packaging tool's
// file list), not the VSIX file the package step writes.
// @tests_req SwRS-MDOKFSTUDIO-TRUST-021#S1
test("the host bundles and the shipped Python files load no network module and call no network API", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studio-network-free-"));
  try {
    buildBundles(directory);
    const files: Array<{ name: string; text: string }> = HOST_BUNDLES.map((file) => ({
      name: `out/bundle/${file}`,
      text: fs.readFileSync(path.join(directory, "out", "bundle", file), "utf8"),
    }));
    const python = (await listFiles({ cwd: repositoryRoot, packageManager: PackageManager.None }))
      .map((file) => file.replace(/\\/gu, "/"))
      .filter((file) => file.endsWith(".py"))
      .sort();
    assert.ok(python.length > 0, "the packaging tool lists no Python file");
    for (const file of python) files.push({ name: file, text: readText(...file.split("/")) });
    const findings = files.flatMap((file) => networkFindings(file.name, file.text));
    assert.deepEqual(findings, [], `network use in the shipped code:\n${findings.join("\n")}\nfiles read: ${files.map((file) => file.name).join(", ")}`);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
