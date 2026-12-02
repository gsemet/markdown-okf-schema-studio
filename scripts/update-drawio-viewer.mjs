import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { DRAWIO_VENDOR_URL } from "./drawio-bundle.mjs";

/**
 * Replaces the vendored draw.io viewer (`vendor/drawio/`) with the files of one release tag of
 * jgraph/drawio, and records the tag, the commit, and the size and sha256 of each file in
 * `vendor/drawio/SOURCE.json`. Run as `just update-drawio TAG` (online); the files are written
 * exactly as downloaded, never edited.
 *
 * After it, run `just check`: `test/build/drawioBundle.test.ts` and the drawer page tests show
 * whether the new viewer still draws, and the notices in `scripts/drawio-notices.txt` must be
 * compared with the libraries the new viewer carries.
 */

const REPOSITORY = "jgraph/drawio";
const FILES = {
  "viewer-static.min.js": "src/main/webapp/js/viewer-static.min.js",
  "stencils.min.js": "src/main/webapp/js/stencils.min.js",
  LICENSE: "LICENSE",
};

const tag = process.argv[2];
if (tag === undefined || !/^v\d+\.\d+\.\d+$/u.test(tag)) {
  console.error("Usage: node scripts/update-drawio-viewer.mjs vX.Y.Z (a release tag of jgraph/drawio).");
  process.exit(2);
}

async function download(url, accept) {
  const response = await fetch(url, { headers: { "User-Agent": "okf-schema-studio-update-drawio", ...(accept ? { Accept: accept } : {}) } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** The commit a tag points at (an annotated tag is followed to its commit). */
async function commitOf(name) {
  const ref = JSON.parse((await download(`https://api.github.com/repos/${REPOSITORY}/git/ref/tags/${name}`, "application/vnd.github+json")).toString("utf8"));
  let object = ref.object;
  if (object.type === "tag") {
    const annotated = JSON.parse((await download(object.url, "application/vnd.github+json")).toString("utf8"));
    object = annotated.object;
  }
  return object.sha;
}

const commit = await commitOf(tag);
const files = {};
const directory = fileURLToPath(DRAWIO_VENDOR_URL);
mkdirSync(directory, { recursive: true });
for (const [name, repositoryPath] of Object.entries(FILES)) {
  const bytes = await download(`https://raw.githubusercontent.com/${REPOSITORY}/${commit}/${repositoryPath}`);
  writeFileSync(new URL(name, DRAWIO_VENDOR_URL), bytes);
  files[name] = { path: repositoryPath, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  console.log(`${name}: ${bytes.length} bytes`);
}
writeFileSync(new URL("SOURCE.json", DRAWIO_VENDOR_URL), `${JSON.stringify({ repository: REPOSITORY, tag, commit, files }, null, 2)}\n`);
console.log(`vendor/drawio/ is now ${REPOSITORY} ${tag} (${commit}).`);
