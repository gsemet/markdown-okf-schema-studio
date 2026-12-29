import { headTags } from "../siteHead";
import { siteHeader } from "../siteHeader";
import { REPOSITORY_URL, relativeFolderLink, relativeSitePath } from "../siteLinks";
import { escapeHtml, plainText, shareDescription, type SocialCard } from "../socialCard";
import type { Manifest, ManifestPage } from "./manifest";

/** The page around a body of the chunks: head with its social card, site header with the breadcrumb, History and Search, main, footer, search box and scripts. */

/** Folder of the requirements inside the site. */
export const REQUIREMENTS_DIR = "requirements";
/** The project the requirements are of: the chunks name it after the folder of the project, which is not its name. */
export const PROJECT_TITLE = "Markdown OKF-Schema Studio";
/** Heading and title of the home. */
export const HOME_TITLE = `Requirements of ${PROJECT_TITLE}`;
/** The stylesheet of the site for these pages, next to `viewer.css` of the chunks. */
export const SITE_STYLESHEET = "site.css";

/** Where the footer says the pages come from. */
export interface PageFooter {
  readonly sha: string;
  /** When the chunks were generated; empty when unknown. */
  readonly generatedAt: string;
}

/** Folder of a page under the site: `requirements` for the home, `requirements/<path>` for the others. */
export function pageDir(page: Pick<ManifestPage, "path">): string {
  return page.path === "" ? REQUIREMENTS_DIR : `${REQUIREMENTS_DIR}/${page.path}`;
}

/** The scope of a page, from the manifest. */
function scopeOf(manifest: Manifest, page: ManifestPage): Manifest["scopes"][number] | undefined {
  return page.scope === null ? undefined : manifest.scopes.find((scope) => scope.id === page.scope);
}

/** The tab title of a page. The chunks hold the plain title of a requirement; this site names it by its level and its full ID. */
export function pageTitle(page: ManifestPage): string {
  if (page.level === "home") return HOME_TITLE;
  if (page.level === "use-case") return `Use case ${page.id}: ${page.title}`;
  if (page.level === "behaviour") return `Behaviour ${page.id}: ${page.title}`;
  if (page.level === "scope") return `${page.title}: use cases and behaviours`;
  return page.title;
}

/** The social card of a page: its own share title and text, the picture of its scope (the index's own picture on the home and on pages without a scope). */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-012
export function shareCard(manifest: Manifest, page: ManifestPage): SocialCard {
  const scope = scopeOf(manifest, page);
  const folder = `${pageDir(page)}/`;
  const image = scope
    ? { image: `${REQUIREMENTS_DIR}/og/area-${scope.id}.png`, imageAlt: `Feature category: ${scope.title}` }
    : { image: `${REQUIREMENTS_DIR}/og/areas-card.png`, imageAlt: "Requirements: Every feature, from use case to test" };
  if (page.level === "scope") {
    return {
      title: `${page.title}: a feature category of ${PROJECT_TITLE}`,
      description: scope?.description ? `A feature category of ${PROJECT_TITLE}: ${plainText(scope.description)}` : `A feature category of ${PROJECT_TITLE}.`,
      page: folder, ...image,
    };
  }
  const description = page.level === "behaviour" ? shareDescription(page.description) : plainText(page.description);
  return { title: pageTitle(page), description, page: folder, ...image };
}

function footerText(footer: PageFooter): string {
  const commit = footer.sha === "main"
    ? `<a href="${REPOSITORY_URL}/tree/main">main</a>`
    : `<a href="${REPOSITORY_URL}/tree/${escapeHtml(footer.sha)}">${escapeHtml(footer.sha.slice(0, 8))}</a>`;
  return footer.generatedAt ? `okfreq report generated ${escapeHtml(footer.generatedAt)} at commit ${commit}` : `Built at commit ${commit}`;
}

/** The breadcrumb, from the manifest: a link to the page of each crumb that has a target, the current page last, without a link. */
function breadcrumb(page: ManifestPage): string {
  const file = `${pageDir(page)}/index.html`;
  const crumbs = page.breadcrumb.map((crumb, index) =>
    (index > 0 ? '<span class="sep">/</span>' : "")
    + (crumb.target === null
      ? `<span aria-current="page">${escapeHtml(crumb.text)}</span>`
      : `<a href="${relativeFolderLink(file, crumb.target === "" ? REQUIREMENTS_DIR : `${REQUIREMENTS_DIR}/${crumb.target}`)}">${escapeHtml(crumb.text)}</a>`)).join("");
  return `<nav class="crumbs" aria-label="Breadcrumb">${crumbs}</nav>`;
}

/**
 * The body of the home with the heading of this project: the chunks head it with the name of the folder the report was generated in. A home that
 * has no such heading is an error, so a change of the chunks cannot leave the folder name on the page unnoticed.
 */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-001
export function homeBody(body: string): string {
  const heading = /<h1>Requirements of [^<]*<\/h1>/u;
  if (!heading.test(body)) throw new Error("The home of the requirements chunks has no <h1>Requirements of ...</h1> heading to give the title of the project to.");
  return body.replace(heading, () => `<h1>${escapeHtml(HOME_TITLE)}</h1>`);
}

/**
 * A path row of a waived use case as okfreq draws it: the files of its markers under "Tested by", the waiver under "Accepted by" only.
 * The groups are what comes before the content of "Tested by", between the two columns, the content of "Accepted by" and the end of the row.
 */
const WAIVED_ROW = /(<span class="tag waived">waived<\/span><\/p><div class="cols"><section><h3>Tested by )<small>\d+<\/small><\/h3>(?:<ul class="files">(?:(?!<\/ul>)[\s\S])*<\/ul>|<p class="hint">None\.<\/p>)(<\/section><section><h3>Accepted by )(<small>waived<\/small><\/h3><p><span class="tag waived">waived<\/span>(?:(?!<\/p>)[\s\S])*<\/p>)(<\/section><\/div>)/gu;

/**
 * The body of a use case page with the acceptance waiver in place of both the tested files and the accepted files of each waived path, whether
 * or not a marker names it. A body without a waived path is returned as it is. A waived path whose two columns are not in the expected form is an
 * error, so a change of the chunks cannot leave the waiver under one column unnoticed.
 */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-036
export function waivedPathsBody(body: string, useCase: string): string {
  let rows = 0;
  const shown = body.replace(WAIVED_ROW, (_row, start: string, between: string, waiver: string, end: string) => {
    rows += 1;
    return `${start}${waiver}${between}${waiver}${end}`;
  });
  const count = (text: string): number => body.split(text).length - 1;
  if (count('<span class="tag waived">') !== 2 * rows || count("<small>waived</small>") !== rows) {
    throw new Error(`The page of the use case ${useCase} has a waived path without the "Tested by" and "Accepted by" columns in the expected form.`);
  }
  return shown;
}

/** The body of a page as this site shows it. */
function contentOf(page: ManifestPage, body: string): string {
  if (page.level === "home") return homeBody(body);
  return page.level === "use-case" ? waivedPathsBody(body, page.id ?? page.path) : body;
}

const SEARCH_BOX = '<div class="okfreq-report search" id="search" hidden role="dialog" aria-label="Search the requirements"><div class="box"><div class="bar"><input id="q" type="search" placeholder="Search use cases, behaviours, files" autocomplete="off" aria-label="Search"><button class="btn" id="search-close" type="button">Close</button></div><div id="results" class="results"></div></div></div>';

/** A page of the requirements: the body of the chunks in the frame of the site, with the crumbs naming each requirement by its full ID, the History box and the search box. */
// @implements_req SwRS-MDOKFSTUDIO-DELIV-010
// @implements_req SwRS-MDOKFSTUDIO-DELIV-017
// @implements_req SwRS-MDOKFSTUDIO-DELIV-018
export function pageDocument(manifest: Manifest, page: ManifestPage, body: string, footer: PageFooter): string {
  const file = `${pageDir(page)}/index.html`;
  const asset = (name: string): string => relativeSitePath(file, `${REQUIREMENTS_DIR}/${name}`);
  const content = contentOf(page, body);
  return `<!doctype html>
<html lang="en">
<head>
${headTags(`${pageTitle(page)} | Studio requirements`, file, shareCard(manifest, page))}
<link rel="stylesheet" href="${asset(manifest.assets.stylesheet)}">
<link rel="stylesheet" href="${asset(SITE_STYLESHEET)}">
<noscript><style>#search-open{display:none}</style></noscript>
</head>
<body>
${siteHeader(file, {
  lead: '<input type="checkbox" id="history" class="hist" aria-label="Show retired requirements">',
  middle: breadcrumb(page),
  trail: '<label class="btn hist-label" for="history" title="Show superseded and deprecated requirements">History</label><button class="btn" id="search-open" type="button" aria-label="Search">Search <kbd>/</kbd></button>',
})}
<main>
${content}
</main>
<footer><div class="in">${footerText(footer)}</div></footer>
${SEARCH_BOX}
<script src="${asset(manifest.assets.search_index)}"></script>
<script src="${asset(manifest.assets.script)}"></script>
</body>
</html>
`;
}
