import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { SITE_URL, escapeHtml, socialMetaTags, writeCardPictures, type SocialCard } from "../socialCard";
import { requirementCards } from "./cards";
import { REQUIREMENTS_DIR, SITE_STYLESHEET, pageDir, pageDocument, shareCard, type PageFooter } from "./frame";
import { CHUNKS_DIR, readBody, readManifest, type Manifest } from "./manifest";
import { AREA_COLOURS, requirementsSiteCss } from "./theme";

export { CHUNKS_DIR };

/** The commit of the repository at `root`; `main` when git cannot say. */
export function currentCommit(root: string): string {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || "main";
  } catch {
    return "main";
  }
}

/** The page that sends the old URL `requirements.html` to the folder of the requirements; it carries the tags of the home, since a crawler does not follow the redirect. */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-012
export function redirectDocument(card: SocialCard): string {
  const target = `${REQUIREMENTS_DIR}/`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Requirements | Markdown OKF-Schema Studio</title>
<meta http-equiv="refresh" content="0; url=${target}">
<link rel="canonical" href="${escapeHtml(SITE_URL + target)}">
${socialMetaTags(card)}
</head>
<body>
<p>The requirements moved to <a href="${target}">${target}</a>.</p>
</body>
</html>
`;
}

/** The stylesheet colours name one colour per product scope: a scope the list does not reach would have no colour. */
function checkScopeColours(manifest: Manifest): void {
  const product = manifest.scopes.filter((scope) => !scope.apart).length;
  if (product > AREA_COLOURS.length) throw new Error(`The requirements have ${product} product scopes and the site has ${AREA_COLOURS.length} scope colours: add one to AREA_COLOURS in test/site/requirementsSite/theme.ts.`);
}

/**
 * Writes the requirements under `<siteRoot>/requirements/`: one page per page of the manifest, the stylesheet and script of the chunks with the
 * search index, the stylesheet of the site, and the redirect of the old address `requirements.html`. A chunks folder that is missing, or whose
 * manifest this site does not read, throws an error that says so.
 */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-007
// @implements_req SwRS-MDOKFSTUDIO-DELIV-009
// @implements_req SwRS-MDOKFSTUDIO-DELIV-011
export function writeRequirementsPages(siteRoot: string, chunksDir: string, root: string): Manifest {
  const manifest = readManifest(chunksDir);
  checkScopeColours(manifest);
  const footer: PageFooter = { sha: currentCommit(root), generatedAt: manifest.generated_at };
  const folder = path.join(siteRoot, REQUIREMENTS_DIR);
  fs.mkdirSync(folder, { recursive: true });
  for (const asset of [manifest.assets.stylesheet, manifest.assets.script, manifest.assets.search_index]) {
    fs.copyFileSync(path.join(chunksDir, asset), path.join(folder, asset));
  }
  fs.writeFileSync(path.join(folder, SITE_STYLESHEET), requirementsSiteCss());
  for (const page of manifest.pages) {
    const file = path.join(siteRoot, ...pageDir(page).split("/"), "index.html");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, pageDocument(manifest, page, readBody(chunksDir, page), footer));
  }
  const home = manifest.pages.find((page) => page.level === "home");
  if (!home) throw new Error("okfreq report manifest: the manifest has no home page.");
  fs.writeFileSync(path.join(siteRoot, "requirements.html"), redirectDocument(shareCard(manifest, home)));
  return manifest;
}

/** The requirements pages, then the home picture and one picture per scope in `requirements/og/`. */
export async function writeRequirementsSite(siteRoot: string, chunksDir: string, root: string): Promise<void> {
  const manifest = writeRequirementsPages(siteRoot, chunksDir, root);
  await writeCardPictures(path.join(siteRoot, REQUIREMENTS_DIR), requirementCards(manifest));
}
