/**
 * Prepares the proof of the embeddable Studio (`just ci-embed`): the sample application
 * `examples/embed-vite/` built by a plain Vite build against the packed package. The source folder is
 * never changed: it is copied, with the `node_modules` that `npm ci` installed there, to
 * `out/embed/sample/`, where the packed `.tgz` of `npm run package:embed` is installed (`npm install
 * --no-save`) and `vite build` (no argument, no configuration file, no plugin) writes `dist/`.
 * `out/reports/embed/size.json` then holds the size of what the consuming build produced.
 *
 *     node scripts/embed-sample.mjs      copy, install the package, build, measure
 *
 * The scenarios of `test/embed/` start `serve.mjs` from the copy. Run from the repository root, after
 * `npm run package:embed`.
 */

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));

export const SAMPLE_SOURCE = "examples/embed-vite";
export const SAMPLE_FOLDER = "out/embed/sample";
export const REPORT_FOLDER = "out/reports/embed";
const PACK_FOLDER = "out/reports/package";
const PACKAGE_NAME = "markdown-okf-schema-studio-embed";

class SampleError extends Error {}

/** Runs npm through its own script: `npm` is a batch file on Windows. */
function npm(args, cwd) {
  const installed = [
    path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
    path.join(path.dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js"),
  ];
  const script = [process.env.npm_execpath, ...installed].find((file) => file?.endsWith(".js") && existsSync(file));
  if (!script) throw new SampleError("npm is not found: run this script with `npm run test:embed`");
  const run = spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new SampleError(`npm ${args.join(" ")} failed:\n${run.stdout}${run.stderr}`);
}

/** The packed package of this checkout's version. */
function tarball() {
  const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
  const file = path.join(root, PACK_FOLDER, `${PACKAGE_NAME}-${version}.tgz`);
  if (!existsSync(file)) throw new SampleError(`${path.relative(root, file)} is missing: run \`npm run package:embed\` first`);
  return file;
}

/** Every file below `folder`, relative to it, with `/` separators. */
function filesBelow(folder, prefix = "") {
  return readdirSync(path.join(folder, prefix), { withFileTypes: true }).flatMap((entry) => {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    return entry.isDirectory() ? filesBelow(folder, relative) : [relative];
  });
}

const measure = (file) => {
  const bytes = readFileSync(file);
  return { raw: bytes.length, gzip: gzipSync(bytes).length };
};

/**
 * What a chunk of the consuming build is: Vite names a chunk after the module that the dynamic
 * import loads, so the package's chunks keep the names `embed-package` gave them.
 */
function kindOf(file) {
  const name = path.basename(file).replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/u, "").replace(/-[A-Z0-9]{8}$/u, "");
  if (file.endsWith(".css")) return "application styles";
  if (name === "webStudio") return "host";
  if (name === "render-worker") return "worker";
  if (name === "styles") return "page styles";
  if (name === "runtime") return "page runtime";
  if (["mermaid", "katex", "plantuml", "vega", "drawio", "excalidraw"].includes(name)) return name;
  return name.startsWith("index") ? "application" : `other (${name})`;
}

/** The sizes of the `.tgz`, of the unpacked package and of each chunk the consuming build made. */
export function measureSample() {
  const dist = path.join(root, SAMPLE_FOLDER, "dist");
  const installed = path.join(root, SAMPLE_FOLDER, "node_modules", PACKAGE_NAME);
  const chunks = filesBelow(dist).filter((file) => /\.(js|css)$/u.test(file)).sort().map((file) => ({
    file, kind: kindOf(file), ...measure(path.join(dist, file)),
  }));
  const thin = path.join(installed, "index.js");
  const sizes = {
    tgz: measure(tarball()),
    unpacked: { raw: filesBelow(installed).reduce((sum, file) => sum + statSync(path.join(installed, file)).size, 0) },
    thinEntry: measure(thin),
    host: chunks.filter((chunk) => chunk.kind === "host"),
    // The render worker's text module, which holds KaTeX and the code highlighter (embed-Q18).
    worker: chunks.filter((chunk) => chunk.kind === "worker"),
    engines: chunks.filter((chunk) => ["mermaid", "plantuml", "vega", "drawio", "excalidraw"].includes(chunk.kind)),
    katexStyles: chunks.filter((chunk) => chunk.kind === "katex"),
    chunks,
  };
  return sizes;
}

const kilobytes = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;

/** Prints one line per size worth knowing, with the worker on its own line. */
function print(sizes) {
  const line = (name, size) => console.log(`embed-sample:   ${name.padEnd(34)} ${kilobytes(size.raw).padStart(12)} raw ${size.gzip === undefined ? "".padStart(17) : `${kilobytes(size.gzip).padStart(12)} gzip`}`);
  line("package (.tgz)", sizes.tgz);
  line("package unpacked", sizes.unpacked);
  line("thin entry (index.js, installed)", sizes.thinEntry);
  for (const group of ["host", "worker", "engines", "katexStyles"]) {
    for (const chunk of sizes[group]) line(`${chunk.kind}: ${chunk.file}`, chunk);
  }
}

/** Copies the sample, installs the package, builds with Vite and measures. */
export function prepare() {
  const source = path.join(root, SAMPLE_SOURCE);
  if (!existsSync(path.join(source, "node_modules"))) {
    throw new SampleError(`${SAMPLE_SOURCE}/node_modules is missing: run \`just dev\` (npm ci in ${SAMPLE_SOURCE})`);
  }
  const target = path.join(root, SAMPLE_FOLDER);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true, verbatimSymlinks: true, filter: (file) => file !== path.join(source, "dist") });

  npm(["install", "--no-save", "--ignore-scripts", "--no-audit", "--no-fund", tarball()], target);
  const vite = path.join(target, "node_modules/vite/bin/vite.js");
  const build = spawnSync(process.execPath, [vite, "build"], { cwd: target, encoding: "utf8" });
  if (build.status !== 0) throw new SampleError(`vite build failed:\n${build.stdout}${build.stderr}`);
  console.log(build.stdout);

  const sizes = measureSample();
  mkdirSync(path.join(root, REPORT_FOLDER), { recursive: true });
  writeFileSync(path.join(root, REPORT_FOLDER, "size.json"), `${JSON.stringify(sizes, null, 2)}\n`, "utf8");
  print(sizes);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(root);
  try {
    prepare();
  } catch (error) {
    console.error(error instanceof SampleError ? error.message : error);
    process.exit(1);
  }
}
