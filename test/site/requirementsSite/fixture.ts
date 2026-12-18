import * as fs from "node:fs";
import * as path from "node:path";

import { MANIFEST_FILE, type Manifest, type ManifestPage } from "./manifest";

/** A small hand-written chunks folder in the shape of `okfreq generate-report --html-chunks`, for the tests that must not run okfreq. */

export const USE_CASE_ID = "StRS-X-001";
export const BEHAVIOUR_ID = "SwRS-X-001";
export const LONG_RULE = `When a maintainer builds the site, ${"the site SHALL write a long rule that goes on and on ".repeat(6)}and ends.`;

const crumb = (text: string, target: string | null) => ({ text, target });

const PAGES: readonly ManifestPage[] = [
  { path: "", level: "home", id: null, title: "Requirements", description: "Requirements written down as use cases.", scope: null, colour: null, breadcrumb: [crumb("Areas", null)], body: "index.html" },
  { path: "area", level: "scope", id: null, title: "An area", description: "What `area` holds.", scope: "area", colour: "#0f766e", breadcrumb: [crumb("Areas", ""), crumb("An area", null)], body: "area/index.html" },
  { path: `area/${USE_CASE_ID}`, level: "use-case", id: USE_CASE_ID, title: "A user does a thing", description: "A user needs a thing.", scope: "area", colour: "#0f766e", breadcrumb: [crumb("Areas", ""), crumb("An area", "area"), crumb(USE_CASE_ID, null)], body: `area/${USE_CASE_ID}/index.html`, diagram: "flowchart LR\n    A --> B" },
  { path: `area/${BEHAVIOUR_ID}`, level: "behaviour", id: BEHAVIOUR_ID, title: "The thing is done", description: LONG_RULE, scope: "area", colour: "#0f766e", breadcrumb: [crumb("Areas", ""), crumb("An area", "area"), crumb(USE_CASE_ID, `area/${USE_CASE_ID}`), crumb(BEHAVIOUR_ID, null)], body: `area/${BEHAVIOUR_ID}/index.html` },
];

/** The manifest of the sample: a home, one area, one use case, one behaviour and one retired requirement without a page. */
export function sampleManifest(): Manifest {
  return {
    manifest_format: "okfreq-report-manifest",
    format_version: 1,
    generated_at: "2026-12-18T10:00:00+00:00",
    title: "some-folder",
    links: "folder",
    assets: { stylesheet: "viewer.css", script: "viewer.js", search_index: "search-index.js" },
    scopes: [{ id: "area", title: "An area", description: "What `area` holds.", apart: false, colour: "#0f766e", path: "area" }],
    pages: PAGES,
    requirements: {
      [USE_CASE_ID]: { scope: "area", path: `area/${USE_CASE_ID}`, active: true, file: `requirements/tiers/strs/area/${USE_CASE_ID}.md` },
      [BEHAVIOUR_ID]: { scope: "area", path: `area/${BEHAVIOUR_ID}`, active: true, file: `requirements/tiers/swrs/area/${BEHAVIOUR_ID}.md` },
      "SwRS-X-002": { scope: "area", path: null, active: false, file: "requirements/tiers/swrs/area/SwRS-X-002.md" },
    },
  };
}

/** The body of a sample page: the home carries the heading with the name of the folder, as the chunks do. */
export function sampleBody(page: ManifestPage): string {
  const heading = page.level === "home" ? "<h1>Requirements of some-folder</h1>" : `<h1>${page.title}</h1>`;
  return `<div class="okfreq-report">${heading}<p>${page.path || "home"}</p></div>`;
}

/** Writes the sample chunks (manifest, bodies and the three assets) into `dir`. */
export function writeSampleChunks(dir: string, manifest: Manifest = sampleManifest()): Manifest {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, MANIFEST_FILE), JSON.stringify(manifest));
  fs.writeFileSync(path.join(dir, "viewer.css"), ".okfreq-report{color:inherit}");
  fs.writeFileSync(path.join(dir, "viewer.js"), "/* viewer */");
  fs.writeFileSync(path.join(dir, "search-index.js"), "/* index */");
  for (const page of manifest.pages) {
    const file = path.join(dir, ...page.body.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, sampleBody(page));
  }
  return manifest;
}
