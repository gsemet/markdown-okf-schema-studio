/**
 * The install and package path on the product itself: the files git tracks, as they are in the
 * checkout, are copied to a temporary folder, installed there with `npm ci` on the pinned Node.js and
 * packaged with `npm run package`; the VSIX it writes is then read. Nothing is written to the
 * checkout: the Python checks of the package step use its environment, which they do not change.
 */
import * as assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";

import { assertExactEngine, assertPinnedInstall, filesUnder, LOADED_BUNDLES, readSettingGroups, readText, type SettingGroup } from "./packageChecks";

const repositoryRoot = path.resolve(__dirname, "../../..");
const VSIX = "out/reports/package/markdown-okf-schema-studio.vsix";
const PRODUCT_NAME = "Markdown OKF-Schema Studio";
const ICON = "images/logo.png";

// A CI runner names a temporary folder of its own (RUNNER_TEMP) on the drive of the checkout, which
// the system temporary folder of a Windows runner is not on; an install writes many small files there.
const work = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "studio-install-package-"));
after(() => timed("removing the work folder", () => fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 })));

/** The VSIX the first test wrote, read by the ones after it. */
let writtenVsix: string | undefined;

/** Runs a phase of the walk and prints its time as it ends, so the log of a slow run says where it went. */
function timed<T>(phase: string, action: () => T): T {
  const started = Date.now();
  try {
    return action();
  } finally {
    console.log(`install-package: ${phase}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
  }
}

/**
 * The environment of a maintainer's shell: what the npm that runs this test added to it is taken out,
 * but for the path of its cache. A runner sets that path through another of these variables, so
 * without it `npm ci` would start from an empty cache there.
 */
function maintainerEnvironment(): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(?:npm_(?!config_cache$)|init_cwd$|node_test_context$)/iu.test(name)));
  const pathName = Object.keys(environment).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
  const inherited = (environment[pathName] ?? "").split(path.delimiter)
    .filter((entry) => entry !== "" && !path.resolve(entry).startsWith(path.join(repositoryRoot, "node_modules")));
  // The Node.js of this run is the one npm and the package step run on.
  environment[pathName] = [path.dirname(process.execPath), ...inherited].join(path.delimiter);
  environment.UV_PROJECT_ENVIRONMENT = path.resolve(repositoryRoot, process.env.UV_PROJECT_ENVIRONMENT ?? ".venv");
  return environment;
}

/** Runs npm in `folder` as the maintainer does and returns its output; fails with the end of it. */
function npm(folder: string, ...args: string[]): string {
  const cli = process.env.npm_execpath
    ?? (process.platform === "win32" ? path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js") : undefined);
  const [command, commandArgs] = cli === undefined ? ["npm", args] : [process.execPath, [cli, ...args]];
  const run = spawnSync(command, commandArgs, { cwd: folder, env: maintainerEnvironment(), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(run.error, undefined, `npm did not start: ${String(run.error)}`);
  assert.equal(run.status, 0, `npm ${args.join(" ")} failed (exit ${run.status}):\n${`${run.stdout}${run.stderr}`.slice(-8000)}`);
  return run.stdout;
}

function copyTrackedFiles(folder: string): void {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0").filter((file) => file !== "" && fs.existsSync(path.join(repositoryRoot, file)));
  for (const file of tracked) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.copyFileSync(path.join(repositoryRoot, file), path.join(folder, file));
  }
}

/** The extension folder of a VSIX: its `extension/` members, as an installation lays them out. */
function unpack(vsix: string): string {
  const folder = fs.mkdtempSync(path.join(work, "installed-"));
  execFileSync("uv", ["run", "--no-sync", "python", "-I", "scripts/unpack_vsix.py", vsix, folder], { cwd: repositoryRoot, stdio: "pipe" });
  return folder;
}

// @tests_req StRS-MDOKFSTUDIO-TRUST-006#S1
// @accepts_req StRS-MDOKFSTUDIO-TRUST-006#S1
test("a maintainer installs from the pinned dependencies and packages the bundles the preview loads", (t) => {
  const copy = path.join(work, "copy");
  timed("copying the tracked files", () => copyTrackedFiles(copy));
  console.log(`install-package: work folder ${work}, npm cache ${npm(copy, "config", "get", "cache").trim()}`);

  timed("npm ci", () => npm(copy, "ci", "--prefer-offline", "--no-audit", "--no-fund"));
  assertPinnedInstall(copy);
  assertExactEngine(copy);
  t.diagnostic(`Node.js ${process.versions.node}: npm ci succeeded on the files git tracks`);

  timed("npm run package", () => npm(copy, "run", "package"));
  const vsix = path.join(copy, VSIX);
  assert.ok(fs.existsSync(vsix), `npm run package wrote no ${VSIX}`);
  t.diagnostic(`VSIX read: ${vsix} (${fs.statSync(vsix).size} bytes)`);

  const installed = timed("unpacking the VSIX", () => unpack(vsix));
  const built = filesUnder(copy, "out/bundle").filter((file) => !file.endsWith(".map"));
  const packaged = filesUnder(installed, "out");
  for (const file of LOADED_BUNDLES) assert.ok(packaged.includes(`out/bundle/${file}`), `the VSIX holds no out/bundle/${file}`);
  assert.deepEqual(packaged, built, "the VSIX holds all of out/bundle but its source maps, and nothing else of out/");
  const maps = fs.readdirSync(installed, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".map"));
  assert.deepEqual(maps, [], "the VSIX holds source maps");
  assert.equal(readText(installed, "out", "bundle", "plantuml", "LICENSE"), readText(copy, "node_modules", "@plantuml", "core", "LICENSE"),
    "the VSIX does not carry the licence of the installed PlantUML engine");
  assert.equal(readText(installed, "LICENSE.txt"), readText(copy, "LICENSE"), "the VSIX does not carry the licence of the Studio");
  writtenVsix = vsix;
});

/** What the Extensions view shows of an installed package: its name and its icon. */
function readAsExtensionsView(vsix: string): { name: string; icon: string; width: number; height: number } {
  const installed = unpack(vsix);
  const manifest = JSON.parse(readText(installed, "package.json")) as { displayName?: string; icon?: string };
  assert.equal(manifest.displayName, PRODUCT_NAME, "the package does not declare the product name");
  assert.equal(manifest.icon, ICON, "the package does not declare the product icon");
  const file = path.join(installed, ICON);
  assert.ok(fs.existsSync(file), `the package holds no ${ICON}`);
  const icon = fs.readFileSync(file);
  assert.deepEqual(icon.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), `${ICON} is not a PNG`);
  const [width, height] = [icon.readUInt32BE(16), icon.readUInt32BE(20)];
  assert.deepEqual([width, height], [256, 256], `${ICON} is ${width} by ${height} pixels, not 256 by 256`);
  return { name: manifest.displayName, icon: manifest.icon, width, height };
}

/** A copy of `vsix` without the file `member` of the extension, or with `replacement` in its place. */
function brokenCopy(vsix: string, replacement?: Buffer, member = ICON): string {
  const folder = fs.mkdtempSync(path.join(work, "broken-"));
  const written = path.join(folder, "replacement");
  if (replacement !== undefined) fs.writeFileSync(written, replacement);
  const script = [
    "import sys, zipfile",
    "source, target, member, replacement = sys.argv[1:]",
    "with zipfile.ZipFile(source) as read, zipfile.ZipFile(target, 'w') as write:",
    "    for info in read.infolist():",
    "        if info.filename != member:",
    "            write.writestr(info, read.read(info))",
    "    if replacement:",
    "        write.write(replacement, member)",
  ].join("\n");
  const target = path.join(folder, "broken.vsix");
  execFileSync("uv", ["run", "--no-sync", "python", "-I", "-c", script, vsix, target, `extension/${member}`, replacement === undefined ? "" : written],
    { cwd: repositoryRoot, stdio: "pipe" });
  return target;
}

// An exception to the rule that a walk goes through the product, limited to this path: the packaged
// VSIX is read as the Extensions view reads it. The walk in the view itself is the acceptance test.
// @tests_req StRS-MDOKFSTUDIO-TRUST-005#S2
test("the packaged extension declares its product name and its own 256 pixel icon", (t) => {
  const vsix = writtenVsix;
  assert.ok(vsix, "the install and package test above wrote no VSIX");
  const shown = readAsExtensionsView(vsix);
  t.diagnostic(`product name "${shown.name}", icon ${shown.icon}, ${shown.width} by ${shown.height} pixels`);

  assert.throws(() => readAsExtensionsView(brokenCopy(vsix)), /the package holds no images\/logo\.png/u);
  const smaller = Buffer.from(fs.readFileSync(path.join(repositoryRoot, ICON)));
  smaller.writeUInt32BE(128, 16);
  smaller.writeUInt32BE(128, 20);
  assert.throws(() => readAsExtensionsView(brokenCopy(vsix, smaller)), /is 128 by 128 pixels, not 256 by 256/u);
});

/** The manifest of a packaged extension, which the settings editor reads. */
function packagedManifest(vsix: string): { contributes: { configuration: SettingGroup[] } } {
  return JSON.parse(readText(unpack(vsix), "package.json")) as { contributes: { configuration: SettingGroup[] } };
}

/** A copy of `vsix` whose manifest `change` has altered. */
function withManifest(vsix: string, change: (groups: SettingGroup[]) => void): string {
  const manifest = packagedManifest(vsix);
  change(manifest.contributes.configuration);
  return brokenCopy(vsix, Buffer.from(JSON.stringify(manifest)), "package.json");
}

// The same exception, for the settings: what the settings editor lists is read from the packaged
// manifest it reads. The walk in the editor itself is the acceptance test.
// @tests_req StRS-MDOKFSTUDIO-WORK-007#S1
test("the packaged extension lists its settings in titled groups, with their defaults and descriptions", (t) => {
  const vsix = writtenVsix;
  assert.ok(vsix, "the install and package test above wrote no VSIX");
  const groups = readSettingGroups(packagedManifest(vsix));
  t.diagnostic(`settings read from ${vsix}: groups ${groups.map((group) => group.title).join(", ")}, ${groups.flatMap((group) => group.settings).length} settings`);

  const reordered = withManifest(vsix, ([first, second]) => Object.assign(first!, { order: second!.order + 0.5 }));
  assert.throws(() => readSettingGroups(packagedManifest(reordered)), /the groups are not in their order/u);
  const setting = groups[0]!.settings[0]!;
  const without = (...fields: string[]): string => withManifest(vsix, (configuration) => {
    for (const group of configuration) {
      for (const field of fields) delete (group.properties[setting] as Record<string, unknown> | undefined)?.[field];
    }
  });
  assert.throws(() => readSettingGroups(packagedManifest(without("default"))), /has no default/u);
  assert.throws(() => readSettingGroups(packagedManifest(without("description", "markdownDescription"))), /has no description/u);
});
