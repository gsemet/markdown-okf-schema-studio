import assert from "node:assert/strict";
import test from "node:test";

import { SITE_URL } from "../socialCard";
import { BEHAVIOUR_ID, LONG_RULE, USE_CASE_ID, sampleBody, sampleManifest } from "./fixture";
import { HOME_TITLE, homeBody, pageDir, pageDocument, pageTitle, shareCard, waivedPathsBody } from "./frame";
import type { ManifestPage } from "./manifest";

const FOOTER = { sha: "0123456789abcdef", generatedAt: "2026-12-18T10:00:00+00:00" };
const manifest = sampleManifest();

function page(level: ManifestPage["level"]): ManifestPage {
  const found = manifest.pages.find((candidate) => candidate.level === level);
  assert.ok(found, level);
  return found;
}

const document = (level: ManifestPage["level"], footer = FOOTER): string => pageDocument(manifest, page(level), sampleBody(page(level)), footer);

function metaContent(html: string, key: string): string[] {
  return [...html.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`, "gu"))].map((match) => match[1] ?? "");
}

test("every page of a level has its own tab title: the level and the full ID, a colon and the title", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S2
  assert.equal(pageTitle(page("use-case")), `Use case ${USE_CASE_ID}: A user does a thing`);
  assert.equal(pageTitle(page("behaviour")), `Behaviour ${BEHAVIOUR_ID}: The thing is done`);
  assert.equal(pageTitle(page("scope")), "An area: use cases and behaviours");
  assert.equal(pageTitle(page("home")), HOME_TITLE);
  assert.match(document("use-case"), new RegExp(`<title>Use case ${USE_CASE_ID}: A user does a thing \\| Studio requirements</title>`, "u"));
  assert.match(document("behaviour"), new RegExp(`<title>Behaviour ${BEHAVIOUR_ID}: The thing is done \\| Studio requirements</title>`, "u"));
});

test("the page of the home, a category, a use case and a behaviour carry one share tag each, with distinct titles and an absolute address", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S1
  const titles = new Set<string>();
  for (const level of ["home", "scope", "use-case", "behaviour"] as const) {
    const html = document(level);
    const title = shareCard(manifest, page(level)).title;
    assert.deepEqual(metaContent(html, "og:title"), [title], level);
    assert.deepEqual(metaContent(html, "twitter:title"), [title], level);
    assert.deepEqual(metaContent(html, "og:url"), [`${SITE_URL}${pageDir(page(level))}/`], level);
    assert.deepEqual(metaContent(html, "og:image"), metaContent(html, "twitter:image"), level);
    assert.deepEqual(metaContent(html, "og:image:width"), ["1200"]);
    assert.deepEqual(metaContent(html, "og:image:height"), ["630"]);
    assert.deepEqual(metaContent(html, "twitter:card"), ["summary_large_image"]);
    titles.add(title);
  }
  assert.equal(titles.size, 4, "every share title is distinct");
});

test("a category, its use case and its behaviour share the picture of the category, the home has its own, and no page points to a picture of a level", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S2
  const pictures = (level: ManifestPage["level"]): string[] => metaContent(document(level), "og:image");
  for (const level of ["scope", "use-case", "behaviour"] as const) assert.deepEqual(pictures(level), [`${SITE_URL}requirements/og/area-area.png`], level);
  assert.deepEqual(pictures("home"), [`${SITE_URL}requirements/og/areas-card.png`]);
  for (const level of ["home", "scope", "use-case", "behaviour"] as const) assert.ok(!/og\/(?:level|use-case|behaviour)/u.test(document(level)));
});

test("the share texts: a category says it is a feature category, a use case gives its whole need, a behaviour its rule without backticks", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S3
  const category = shareCard(manifest, page("scope"));
  assert.equal(category.title, "An area: a feature category of Markdown OKF-Schema Studio");
  assert.equal(category.description, "A feature category of Markdown OKF-Schema Studio: What area holds.");
  const useCase = shareCard(manifest, page("use-case"));
  assert.equal(useCase.title, `Use case ${USE_CASE_ID}: A user does a thing`);
  assert.equal(useCase.description, "A user needs a thing.");
  assert.equal(shareCard(manifest, page("behaviour")).title, `Behaviour ${BEHAVIOUR_ID}: The thing is done`);
});

test("a long rule is cut at a word, ends with an ellipsis and holds at most 200 characters", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-012#S4
  assert.ok(LONG_RULE.length > 200);
  const { description } = shareCard(manifest, page("behaviour"));
  assert.ok(description.length <= 200 && description.endsWith("…"));
  assert.ok(LONG_RULE.startsWith(description.slice(0, -1)) && LONG_RULE[description.length - 1] === " ", "ends at a word");
});

test("the home takes the title of the project in place of the name of the folder the chunks were written in", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  const html = document("home");
  assert.ok(html.includes("<h1>Requirements of Markdown OKF-Schema Studio</h1>"));
  assert.ok(!html.includes("some-folder"));
  assert.throws(() => homeBody("<h1>Requirements</h1>"), /has no <h1>Requirements of \.\.\.<\/h1> heading/u);
});

test("the stylesheets and scripts are linked relative to the page, the chunks' stylesheet first, from every depth", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const expected: Record<string, string> = { home: "", scope: "../", "use-case": "../../", behaviour: "../../" };
  for (const [level, up] of Object.entries(expected)) {
    const html = document(level as ManifestPage["level"]);
    const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]*)">/gu)].map((match) => match[1]);
    assert.deepEqual(links, [`${up}viewer.css`, `${up}site.css`], level);
    const scripts = [...html.matchAll(/<script src="([^"]*)"><\/script>/gu)].map((match) => match[1]);
    assert.deepEqual(scripts, [`${up}search-index.js`, `${up}viewer.js`], level);
  }
});

test("the breadcrumb of the manifest links every crumb but the current page, relative to the page", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-018#S2
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-007#S1
  const html = document("behaviour");
  const nav = /<nav class="crumbs" aria-label="Breadcrumb">(.*?)<\/nav>/su.exec(html)?.[1] ?? "";
  assert.equal(nav, `<a href="../../">Areas</a><span class="sep">/</span><a href="../">An area</a><span class="sep">/</span><a href="../${USE_CASE_ID}/">${USE_CASE_ID}</a><span class="sep">/</span><span aria-current="page">${BEHAVIOUR_ID}</span>`);
  assert.match(document("home"), /<nav class="crumbs" aria-label="Breadcrumb"><span aria-current="page">Areas<\/span><\/nav>/u);
});

test("the header holds the History box and button and the Search button, and the page the search box and its controls", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-010#S2
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-017#S1
  const html = document("use-case");
  assert.ok(html.includes('<input type="checkbox" id="history" class="hist" aria-label="Show retired requirements">'));
  assert.ok(html.includes('<label class="btn hist-label" for="history"'));
  assert.ok(html.includes('<button class="btn" id="search-open" type="button" aria-label="Search">Search <kbd>/</kbd></button>'));
  assert.ok(html.includes('<div class="okfreq-report search" id="search" hidden role="dialog"'));
  for (const id of ["q", "results", "search-close"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.includes("<noscript><style>#search-open{display:none}</style></noscript>"), "without scripts the Search button is hidden");
  assert.ok(!/<script>/u.test(html), "no inline script: the script of the chunks does History and the search");
});

test("the footer names the commit and when the chunks were written, or only the commit", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-001#S1
  assert.ok(document("home").includes('<footer><div class="in">okfreq report generated 2026-12-18T10:00:00+00:00 at commit <a href="https://github.com/gsemet/markdown-okf-schema-studio/tree/0123456789abcdef">01234567</a></div></footer>'));
  assert.ok(document("home", { sha: "main", generatedAt: "" }).includes('Built at commit <a href="https://github.com/gsemet/markdown-okf-schema-studio/tree/main">main</a>'));
});

/** A path row in the form okfreq writes it: the heading count and the content of each column follow "Tested by " and "Accepted by ". */
const pathRow = (tested: string, accepted: string, badge = ""): string =>
  `<div class="path-row"><p class="path-name"><span class="sid">S1</span>Read${badge}</p><div class="cols"><section><h3>Tested by ${tested}</section><section><h3>Accepted by ${accepted}</section></div></div>`;
const BADGE = ' <span class="tag waived">waived</span>';
const WAIVER = '<small>waived</small></h3><p><span class="tag waived">waived</span> No bench.</p>';
const FILES = '<small>1</small></h3><ul class="files"><li>tests/a.test.ts</li></ul>';
const NONE = '<small>0</small></h3><p class="hint">None.</p>';

test("a use case page with no waived path holds the body of the chunks byte for byte", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S1
  const body = `<h2>Paths <small>2</small></h2>\n${pathRow(FILES, NONE)}${pathRow(NONE, FILES)}\n`;
  assert.equal(waivedPathsBody(body, USE_CASE_ID), body);
  assert.ok(pageDocument(manifest, page("use-case"), body, FOOTER).includes(`<main>\n${body}\n</main>`));
});

test("a waived path shows the waiver in place of its tested files, whether it lists a file or none, and another path keeps its files", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S2
  const other = pathRow(FILES, NONE);
  const html = pageDocument(manifest, page("use-case"), `${pathRow(FILES, WAIVER, BADGE)}${pathRow(NONE, WAIVER, BADGE)}${other}`, FOOTER);
  assert.ok(html.includes(`<main>\n${pathRow(WAIVER, WAIVER, BADGE).repeat(2)}${other}\n</main>`), html);
});

test("a waived path whose two columns are not in the expected form stops the build, naming the use case", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-036#S2
  const others = [pathRow(FILES, NONE, BADGE), pathRow('<small>1</small></h3><ol><li>a</li></ol>', WAIVER, BADGE), pathRow(FILES, WAIVER), pathRow(WAIVER, WAIVER, BADGE)];
  for (const body of others) {
    assert.throws(() => pageDocument(manifest, page("use-case"), body, FOOTER), new RegExp(`use case ${USE_CASE_ID} has a waived path`, "u"), body);
  }
});
