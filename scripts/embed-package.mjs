/**
 * The installable package of the embeddable Studio (experimental): `out/embed/package/`, packed into
 * `out/reports/package/markdown-okf-schema-studio-embed-<version>.tgz` (`npm run package:embed`).
 *
 * The entry `index.js` is the thin web host entry, `src/host-web/index.ts`, built by
 * `scripts/web-host-bundle.mjs` with the page assets that `npm run bundle` wrote to `out/embed/page/`
 * (so run that first): the web host, the session and the core are one chunk loaded at the first
 * `createStudio`, and the page runtime, its styles, the render worker's text and each engine one chunk
 * of their own. Nothing of the package is loaded by URL and nothing runs when it is imported.
 *
 * `index.d.ts` is one file, the public types of `src/host-web/types.ts` and the declaration of
 * `createStudio`; `docs/embed/api.d.ts` is its committed copy, and `--check-api`
 * (`just embed-api-check`) fails with the diff when they differ.
 *
 * Run from the repository root, like `esbuild.mjs`.
 *
 *     node scripts/embed-package.mjs            build, check and pack
 *     node scripts/embed-package.mjs --check-api  compare the declaration with docs/embed/api.d.ts
 */

import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { bundledPackages, renderWorkerAsset } from "./embed-page-assets.mjs";
import { javaScriptOutputs, pageAssets, writeShippedList } from "./shipped-list.mjs";
import { PAGE_ASSETS_INDEX, webHostBundleOptions } from "./web-host-bundle.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

/** The package folder, the folder of the packed file and the committed copy of the declaration. */
export const PACKAGE_FOLDER = "out/embed/package";
export const PACK_FOLDER = "out/reports/package";
export const API_SNAPSHOT = "docs/embed/api.d.ts";
export const PACKAGE_NAME = "markdown-okf-schema-studio-embed";

const DECLARATION_FOLDER = "out/embed/declaration";
/** The files of the package that are not JavaScript. */
const ALLOWED_FILES = ["package.json", "LICENSE", "THIRD-PARTY-NOTICES.md", "index.d.ts"];
/** The licence files of the engines that `embed-page` copies next to its modules. */
const ENGINE_LICENSES = ["katex", "plantuml", "excalidraw", "drawio"];
/** A package with no licence file of its own: the licence that `embed-page` copies for its engine. */
const ENGINE_LICENSE_OF = { "@excalidraw/excalidraw": "excalidraw", "draw.io": "drawio" };

class PackageError extends Error {}

/** @param {string} file relative to the repository root */
const readRoot = (file) => readFileSync(path.join(root, file), "utf8");
/** @param {string} text */
const unixLines = (text) => text.replaceAll("\r\n", "\n");

/** The modes of `src/core/protocol/studioMode.ts`, in order. */
function studioModes() {
  const found = /STUDIO_MODES = \[([^\]]*)\] as const/u.exec(readRoot("src/core/protocol/studioMode.ts"));
  const modes = found ? [...found[1].matchAll(/"([a-z]+)"/gu)].map((match) => match[1]) : [];
  if (modes.length === 0) throw new PackageError("src/core/protocol/studioMode.ts: STUDIO_MODES not found");
  return modes;
}

/**
 * The declaration file of the package: the types of `src/host-web/types.ts` with `StudioMode` written
 * out, then `createStudio`. Emitted by the project's own `tsc` from the sources, so it cannot drift from
 * them. Fails when any import remains: the file must stand alone.
 *
 * @returns {string}
 */
export function apiDeclaration() {
  const folder = path.join(root, DECLARATION_FOLDER);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const config = path.join(folder, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: path.join(root, "tsconfig.json"),
    compilerOptions: {
      declaration: true,
      emitDeclarationOnly: true,
      sourceMap: false,
      rootDir: root,
      outDir: path.join(folder, "out"),
    },
    include: [path.join(root, "src/host-web/index.ts"), path.join(root, "src/host-web/embedAssets.d.ts")],
  }), "utf8");
  const run = spawnSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", config], {
    cwd: root,
    encoding: "utf8",
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new PackageError(`tsc failed:\n${run.stdout}${run.stderr}`);
  const emitted = (name) => unixLines(readFileSync(path.join(folder, "out/src/host-web", `${name}.d.ts`), "utf8"));
  const modes = studioModes().map((mode) => JSON.stringify(mode)).join(" | ");
  const types = emitted("types")
    .replace(/^import type \{ StudioMode \} from "[^"]*";\n/mu, "")
    .replace(
      /^export type \{ StudioMode \} from "[^"]*";\n/mu,
      `/** The mode of a Studio, from the most to the least permissive. */\nexport type StudioMode = ${modes};\n`,
    );
  // The declaration of createStudio with its doc comment: the entry's module comment and its re-exports
  // of types.ts (which are in this file) stay out.
  const declared = /\/\*\*(?:(?!\*\/)[\s\S])*\*\/\nexport declare function createStudio[^\n]*/u.exec(emitted("index"));
  if (!declared) throw new PackageError("src/host-web/index.ts: the declaration of createStudio is not emitted");
  const header = "// Public API of markdown-okf-schema-studio-embed (experimental), generated by scripts/embed-package.mjs.\n"
    + "// docs/embed/api.d.ts is its committed copy: a change to the API updates both in the same pull request.\n\n";
  const text = `${header}${types.trimEnd()}\n\n${declared[0]}\n`;
  const leftover = /(?:^|\n)\s*(?:import|export)\b[^;{]*(?:\{[^}]*\})?[^;]*\bfrom\s+["'][^"']+["']|import\(/u.exec(text);
  if (leftover) throw new PackageError(`index.d.ts must hold every public type, but it imports another file: ${leftover[0].trim()}`);
  return text;
}

/** `git diff --no-index` of two files, as text (empty when they are equal). */
function diff(left, right) {
  const run = spawnSync("git", ["diff", "--no-index", "--no-color", "--", left, right], { cwd: root, encoding: "utf8" });
  if (run.error) throw run.error;
  return run.stdout;
}

/** `just embed-api-check`: the declaration the sources give against the committed copy. */
export function checkApi() {
  const declaration = apiDeclaration();
  const built = `${DECLARATION_FOLDER}/index.d.ts`;
  writeFileSync(path.join(root, built), declaration, "utf8");
  const snapshotPath = path.join(root, API_SNAPSHOT);
  if (!existsSync(snapshotPath)) {
    throw new PackageError(`${API_SNAPSHOT} is missing: copy ${built} there, in the same pull request as the API change`);
  }
  if (unixLines(readFileSync(snapshotPath, "utf8")) !== declaration) {
    throw new PackageError(
      `${API_SNAPSHOT} differs from the declaration of the sources; if the API change is intended, copy ${built} to ${API_SNAPSHOT}:\n`
      + diff(API_SNAPSHOT, built),
    );
  }
  console.log(`embed-api-check: ${API_SNAPSHOT} matches the declaration of the sources`);
}

/** Every file of a folder, as paths relative to it with `/`. */
function filesOf(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

/**
 * The installed npm packages by `name@version`, nested installs included.
 *
 * @returns {Map<string, string>} the folder of each
 */
function installedPackages() {
  const found = new Map();
  const visit = (modules) => {
    for (const entry of readdirSync(modules, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const scoped = entry.name.startsWith("@") ? readdirSync(path.join(modules, entry.name)).map((name) => `${entry.name}/${name}`) : [entry.name];
      for (const name of scoped) {
        const folder = path.join(modules, name);
        const manifest = path.join(folder, "package.json");
        if (existsSync(manifest)) {
          const { version } = JSON.parse(readFileSync(manifest, "utf8"));
          found.set(`${name}@${version}`, folder);
        }
        const nested = path.join(folder, "node_modules");
        if (existsSync(nested)) visit(nested);
      }
    }
  };
  visit(path.join(root, "node_modules"));
  return found;
}

/** The text of the licence file of a package folder, or undefined. */
function licenseText(folder) {
  const file = readdirSync(folder).find((name) => /^(?:licen[cs]e|copying)(?:[.-].*)?$/iu.test(name) && statSync(path.join(folder, name)).isFile());
  return file ? unixLines(readFileSync(path.join(folder, file), "utf8")).trim() : undefined;
}

/**
 * What a package that ships no licence file says of its licence: the SPDX identifier, author and
 * repository its package.json declares; undefined when it declares no licence.
 */
function declaredLicense(folder) {
  const manifest = JSON.parse(readFileSync(path.join(folder, "package.json"), "utf8"));
  const license = manifest.license ?? manifest.licenses?.map((item) => item.type).join(" OR ");
  if (typeof license !== "string" || license === "") return undefined;
  const author = typeof manifest.author === "string" ? manifest.author : manifest.author?.name;
  const repository = typeof manifest.repository === "string" ? manifest.repository : manifest.repository?.url;
  return [
    "This package ships no licence file. Its package.json declares:",
    `licence: ${license}`,
    ...(author ? [`author: ${author}`] : []),
    ...(repository ? [`repository: ${repository}`] : []),
  ].join("\n");
}

/**
 * THIRD-PARTY-NOTICES.md: one entry per bundled package, with its licence text; fails when one has none.
 *
 * @param {{ name: string; version: string; license: string }[]} packages
 */
export function thirdPartyNotices(packages, packageName = PACKAGE_NAME) {
  const installed = installedPackages();
  const engineLicense = (engine) => unixLines(readFileSync(path.join(root, "out/embed/page", engine, "LICENSE"), "utf8")).trim();
  const entries = [];
  const missing = [];
  for (const item of packages) {
    const key = `${item.name}@${item.version}`;
    const folder = installed.get(key);
    const text = (folder && licenseText(folder))
      ?? (ENGINE_LICENSE_OF[item.name] ? engineLicense(ENGINE_LICENSE_OF[item.name]) : undefined)
      ?? (folder ? declaredLicense(folder) : undefined);
    if (text) entries.push(`## ${key} (${item.license || "licence not declared"})\n\n\`\`\`text\n${text}\n\`\`\`\n`);
    else missing.push(key);
  }
  if (missing.length > 0) throw new PackageError(`no licence text for the bundled packages: ${missing.join(", ")}`);
  const notices = ENGINE_LICENSES.map((engine) => `## Notices of the ${engine} engine\n\n\`\`\`text\n${engineLicense(engine)}\n\`\`\`\n`);
  // The page's licence files already carry these two texts; the build fails when they stop doing so.
  for (const [engine, source] of [["drawio", "scripts/drawio-notices.txt"], ["excalidraw", "scripts/excalidraw-licenses.txt"]]) {
    const head = unixLines(readRoot(source)).split("\n")[0];
    if (!engineLicense(engine).includes(head)) throw new PackageError(`out/embed/page/${engine}/LICENSE does not carry ${source}: run \`npm run bundle\``);
  }
  // The schema validator is derived from other projects' code: the notices of the repository say from which.
  if (!existsSync(path.join(root, "THIRD-PARTY-NOTICES.md"))) {
    throw new PackageError("THIRD-PARTY-NOTICES.md is missing from the repository root: it holds the notices of the code the schema validator derives from");
  }
  const derived = `## Code the schema validator derives from\n\n${unixLines(readRoot("THIRD-PARTY-NOTICES.md")).trim().replace(/^# .*\n+/u, "")}\n`;
  return [
    "# Third-party notices",
    "",
    `The ${packageName} package bundles the software below, each under its own licence.`,
    "",
    ...entries,
    ...notices,
    derived,
  ].join("\n");
}

// The names and expressions are built from parts, so this file holds no call that a scanner flags.
const EV = "ev" + "al";
const FN = "Func" + "tion";
/** The patterns of dynamic code evaluation, by the name an allowlist entry gives them. */
const EVAL_PATTERNS = [
  [`${EV}(`, new RegExp(String.raw`\b${EV}\s*\(`, "gu")],
  [`new ${FN}`, new RegExp(String.raw`\bnew\s+${FN}\b`, "gu")],
  [`${FN}(`, new RegExp(String.raw`(?<![\w$.])(?<!new\s+)${FN}\s*\(`, "gu")],
];

/**
 * The inputs of a build that hold the code of the product or of a package: those of `src/` and of
 * `node_modules/` (the engines' texts of `out/embed/page/` are scanned by the engine builds), no virtual
 * module, no stylesheet or data file.
 */
function sourceInputs(metafile) {
  return Object.keys(metafile.inputs).filter((input) => /^(?:src|node_modules)\//u.test(input) && /\.(?:[cm]?[jt]sx?)$/u.test(input));
}

/** The files that no entry of the eval allowlist may name: the schema validation path. */
const VALIDATION_PATH = ["src/core/frontmatter/", "node_modules/ajv/", "node_modules/ajv-formats/"];

/**
 * The hits of the eval patterns in the source inputs of the given metafiles, as `input` then pattern
 * name then count; an input of several builds is counted once.
 *
 * @param {import("esbuild").Metafile[]} metafiles
 * @param {string} sourceRoot the folder the inputs are relative to
 * @returns {Map<string, Map<string, number>>}
 */
export function evalHits(metafiles, sourceRoot = root) {
  const hits = new Map();
  for (const input of new Set(metafiles.flatMap(sourceInputs))) {
    const file = path.join(sourceRoot, input);
    if (!existsSync(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const [name, pattern] of EVAL_PATTERNS) {
      const count = [...text.matchAll(pattern)].length;
      if (count > 0) hits.set(input, new Map([...(hits.get(input) ?? []), [name, count]]));
    }
  }
  return hits;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-019
// @implements_req SwRS-MDOKFSTUDIO-EMBED-020
// @implements_req SwRS-MDOKFSTUDIO-EMBED-025
/**
 * The failures of the build checks on the built folder, one line each.
 *
 * @param {string} folder the built package
 * @param {{ host: import("esbuild").Metafile; worker: import("esbuild").Metafile }} builds the metafiles of
 * the host bundle and of the render worker
 * @param {{ input: string; pattern: string; count: number; reason: string }[]} allowlist the listed eval hits
 * @param {string} sourceRoot the folder the inputs of the metafiles are relative to
 */
export function buildChecks(folder, builds, allowlist = [], sourceRoot = root) {
  const failures = [];
  const allowed = new Set(ALLOWED_FILES);
  for (const file of filesOf(folder)) {
    if (file.endsWith(".js")) {
      if (readFileSync(path.join(folder, file), "utf8").includes("import.meta.url")) failures.push(`${file}: import.meta.url`);
    } else if (!allowed.has(file)) {
      failures.push(`${file}: a file that is neither JavaScript nor one of ${ALLOWED_FILES.join(", ")}`);
    }
  }
  const hits = evalHits([builds.host, builds.worker], sourceRoot);
  const listed = new Map(allowlist.map((entry) => [`${entry.input}\u0000${entry.pattern}`, entry]));
  for (const entry of allowlist) {
    if (VALIDATION_PATH.some((prefix) => entry.input.startsWith(prefix))) {
      failures.push(`${entry.input}: ${entry.pattern} is listed in the eval allowlist but the file is on the validation path`);
    }
  }
  for (const [input, patterns] of hits) {
    for (const [name, count] of patterns) {
      const entry = listed.get(`${input}\u0000${name}`);
      if (!entry) failures.push(`${input}: ${name} (${count}) is not in the eval allowlist`);
      else if (entry.count !== count) failures.push(`${input}: ${name} appears ${count} times, the eval allowlist says ${entry.count}`);
    }
  }
  for (const entry of allowlist) {
    if (hits.get(entry.input)?.get(entry.pattern) === undefined) {
      failures.push(`${entry.input}: ${entry.pattern} is in the eval allowlist but the file has none`);
    }
  }
  return failures;
}

const sizeOf = (file) => {
  const bytes = readFileSync(file);
  return { raw: bytes.length, gzip: gzipSync(bytes).length };
};
const kilobytes = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;

/**
 * Runs npm through its own script, which `npm run` and the Node.js installation both give: `npm` is a
 * batch file on Windows. It runs in this repository unless `cwd` names another folder.
 *
 * @param {string[]} args
 * @param {{ cwd?: string; maxBuffer?: number }} [options]
 */
export function spawnNpm(args, options = {}) {
  const installed = [
    path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
    path.join(path.dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js"),
  ];
  const script = [process.env.npm_execpath, ...installed].find((file) => file?.endsWith(".js") && existsSync(file));
  if (!script) throw new PackageError("npm is not found beside Node.js: run this script with `npm run`, for example `npm run package:embed`");
  return spawnSync(process.execPath, [script, ...args], { cwd: root, ...options, encoding: "utf8" });
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-018
// @implements_req SwRS-MDOKFSTUDIO-EMBED-020
// @implements_req SwRS-MDOKFSTUDIO-DELIV-027
/** Builds, checks and packs; returns the path of the `.tgz`. */
export async function buildPackage() {
  if (!existsSync(path.join(root, PAGE_ASSETS_INDEX))) {
    throw new PackageError(`${PAGE_ASSETS_INDEX} is missing: run \`npm run bundle\` first`);
  }
  const manifest = JSON.parse(readRoot("package.json"));
  const folder = path.join(root, PACKAGE_FOLDER);
  rmSync(folder, { recursive: true, force: true });

  const options = webHostBundleOptions({ cwd: root, minify: true });
  const result = await build({ ...options, outdir: folder, metafile: true, absWorkingDir: root });

  const declaration = apiDeclaration();
  writeFileSync(path.join(folder, "index.d.ts"), declaration, "utf8");
  writeFileSync(path.join(folder, "package.json"), `${JSON.stringify({
    name: PACKAGE_NAME,
    version: manifest.version,
    description: "Experimental: the Markdown OKF-Schema Studio as a component of a web application. Give it the text of a Markdown file; it gives back the changes.",
    type: "module",
    exports: { ".": { types: "./index.d.ts", import: "./index.js" } },
    sideEffects: false,
    license: "MIT",
    repository: manifest.repository,
    homepage: manifest.homepage,
  }, undefined, 2)}\n`, "utf8");
  writeFileSync(path.join(folder, "LICENSE"), readRoot("LICENSE"), "utf8");

  const own = bundledPackages([result.metafile]);
  const page = pageAssets(root);
  const packages = new Map([...own, ...page.packages].map((item) => [`${item.name}@${item.version}`, item]));
  writeShippedList("embed", {
    files: [...javaScriptOutputs([result.metafile], { base: root }), ...page.files],
    packages: [...packages.values()],
    root,
  });
  writeFileSync(
    path.join(folder, "THIRD-PARTY-NOTICES.md"),
    `${thirdPartyNotices([...packages.keys()].sort().map((key) => packages.get(key)))}\n`,
    "utf8",
  );

  const worker = await renderWorkerAsset();
  const allowlist = JSON.parse(readRoot("scripts/embed-eval-allowlist.json"));
  const builds = { host: result.metafile, worker: worker.metafile };
  console.log(
    `embed-package: ${sourceInputs(builds.host).length} inputs of the host bundle and ${sourceInputs(builds.worker).length} of the render worker scanned for dynamic code evaluation (${allowlist.length} listed in scripts/embed-eval-allowlist.json)`,
  );
  const failures = buildChecks(folder, builds, allowlist);
  if (failures.length > 0) throw new PackageError(`the package fails its checks:\n${failures.map((line) => `  ${line}`).join("\n")}`);

  const packFolder = path.join(root, PACK_FOLDER);
  mkdirSync(packFolder, { recursive: true });
  for (const name of readdirSync(packFolder)) {
    if (name.startsWith(`${PACKAGE_NAME}-`) && name.endsWith(".tgz")) rmSync(path.join(packFolder, name));
  }
  const pack = spawnNpm(["pack", folder, "--pack-destination", packFolder, "--json", "--ignore-scripts"]);
  if (pack.error) throw pack.error;
  if (pack.status !== 0) throw new PackageError(`npm pack failed:\n${pack.stdout}${pack.stderr}`);
  const tarball = path.join(packFolder, JSON.parse(pack.stdout)[0].filename.replace(/^.*\//u, ""));
  const expected = `${PACKAGE_NAME}-${manifest.version}.tgz`;
  if (path.basename(tarball) !== expected) throw new PackageError(`npm pack wrote ${path.basename(tarball)}, not ${expected}`);

  report(folder, tarball, result.metafile);
  return tarball;
}

/** One line per size worth knowing: measured and reported, never enforced. */
function report(folder, tarball, metafile) {
  const rows = [["package (.tgz)", tarball]];
  const unpacked = filesOf(folder).reduce((sum, file) => sum + statSync(path.join(folder, file)).size, 0);
  const chunks = Object.keys(metafile.outputs).map((output) => path.relative(root, path.join(root, output)));
  const label = (file) => path.basename(file).replace(/-[A-Z0-9]{8}\.js$/u, "");
  for (const chunk of chunks.sort()) {
    const name = label(chunk);
    const kind = name === "index" ? "thin entry (index.js)" : name === "webStudio" ? "host, session and core (webStudio)" : name.startsWith("chunk") || name === "dist" ? `shared (${name})` : name;
    rows.push([kind, path.join(root, chunk)]);
  }
  console.log(`embed-package: ${PACKAGE_FOLDER}/ unpacked ${kilobytes(unpacked)}`);
  for (const [name, file] of rows) {
    const { raw, gzip } = sizeOf(file);
    console.log(`embed-package:   ${name.padEnd(38)} ${kilobytes(raw).padStart(12)} raw ${kilobytes(gzip).padStart(12)} gzip`);
  }
  console.log(`embed-package: ${path.relative(root, tarball).replaceAll("\\", "/")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(root);
  const task = process.argv.includes("--check-api") ? Promise.resolve().then(checkApi) : buildPackage();
  task.then(() => undefined, (error) => {
    console.error(error instanceof PackageError ? error.message : error);
    process.exit(1);
  });
}
