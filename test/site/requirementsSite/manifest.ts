import * as fs from "node:fs";
import * as path from "node:path";

/** The chunks of the requirements site, as `okfreq generate-report --html-chunks` writes them, and the reading of their manifest. */

/** Where `just requirements-chunks` writes the chunks, under the extension root. Not under `out/reports`: that folder is copied whole into the site. */
export const CHUNKS_DIR = (root: string): string => path.join(root, "out", "requirements-chunks");

/** The one manifest format this site reads. */
export const SUPPORTED_FORMAT_VERSION = 1;
const MANIFEST_FORMAT = "okfreq-report-manifest";
export const MANIFEST_FILE = "manifest.json";

export interface ManifestCrumb {
  readonly text: string;
  /** Path of the page the crumb links to, `""` for the home; `null` on the current page. */
  readonly target: string | null;
}

export interface ManifestPage {
  /** Folder of the page under the requirements folder; `""` for the home. */
  readonly path: string;
  readonly level: "home" | "scope" | "use-case" | "behaviour" | "other";
  readonly id: string | null;
  readonly title: string;
  readonly description: string;
  readonly scope: string | null;
  readonly colour: string | null;
  readonly breadcrumb: readonly ManifestCrumb[];
  /** The body file, relative to the manifest. */
  readonly body: string;
  /** Mermaid source of the use case diagram, present on a use case that has one. */
  readonly diagram?: string;
}

export interface ManifestScope {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly apart: boolean;
  readonly colour: string;
  readonly path: string;
}

export interface ManifestRequirement {
  readonly scope: string;
  /** Folder of the page; `null` for a retired requirement, which has none. */
  readonly path: string | null;
  readonly active: boolean;
  readonly file: string;
}

export interface Manifest {
  readonly manifest_format: string;
  readonly format_version: number;
  readonly generated_at: string;
  readonly title: string;
  readonly links: string;
  readonly assets: { readonly stylesheet: string; readonly script: string; readonly search_index: string };
  readonly scopes: readonly ManifestScope[];
  readonly pages: readonly ManifestPage[];
  readonly requirements: Readonly<Record<string, ManifestRequirement>>;
}

/**
 * Checks the format of a parsed manifest: the one this site reads, in the form of folder links. Any other version stops the build with the
 * message the okfreq embedding guide gives.
 */
export function checkManifestFormat(manifest: unknown): Manifest {
  const held = manifest as Partial<Manifest> | null;
  if (typeof held !== "object" || held === null || held.manifest_format !== MANIFEST_FORMAT) {
    throw new Error("okfreq report manifest: this file is not an okfreq report manifest.");
  }
  if (held.format_version !== SUPPORTED_FORMAT_VERSION) {
    throw new Error(`okfreq report manifest: format ${String(held.format_version)} is not supported by this site (supported: ${SUPPORTED_FORMAT_VERSION}).`);
  }
  if (held.links !== "folder") {
    throw new Error("okfreq report manifest: the links of the chunks are not folder links (generate them with --folder-links).");
  }
  return held as Manifest;
}

/** Reads and checks `manifest.json` of a chunks folder; throws when it is missing or refused. */
export function readManifest(chunksDir: string): Manifest {
  const file = path.join(chunksDir, MANIFEST_FILE);
  if (!fs.existsSync(file)) throw new Error(`The requirements chunks are missing: ${file} does not exist (run \`just requirements-chunks\`).`);
  return checkManifestFormat(JSON.parse(fs.readFileSync(file, "utf8")));
}

/** The manifest of a chunks folder, or undefined when the folder holds none; a manifest the site refuses still throws. */
export function readManifestIfPresent(chunksDir: string): Manifest | undefined {
  return fs.existsSync(path.join(chunksDir, MANIFEST_FILE)) ? readManifest(chunksDir) : undefined;
}

/** The body of a page, read from the chunks folder: the paths of a use case with their tested and accepted files, the scenarios of a behaviour with their tests. */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-036
export function readBody(chunksDir: string, page: Pick<ManifestPage, "body">): string {
  return fs.readFileSync(path.join(chunksDir, ...page.body.split("/")), "utf8");
}

/** Folder of the page of a requirement, or undefined when the id is unknown or retired (it has no page). */
export function requirementPagePath(manifest: Pick<Manifest, "requirements"> | undefined, id: string): string | undefined {
  return manifest?.requirements[id]?.path ?? undefined;
}
