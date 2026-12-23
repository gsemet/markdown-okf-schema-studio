import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PAGE_CHROME_CSS } from "../../src/core/preview/styles/pageChromeStyles";
import { markTables, pageDocument } from "./buildSite";
import { categoryCardBody, levelCardBody } from "./requirementsSite/cards";
import { sampleBody, sampleManifest } from "./requirementsSite/fixture";
import { pageDocument as requirementsPageDocument } from "./requirementsSite/frame";
import { APART_COLOUR, AREA_COLOURS, FRAME_CSS, OKFREQ_SETTINGS_CSS, requirementsSiteCss } from "./requirementsSite/theme";
import { cardDocument, simpleCard } from "./socialCard";
import { SITE_CSS, SITE_FONTS, SITE_ROOT_CSS, SITE_TOKENS, SITE_TOKEN_SOURCES } from "./siteTheme";

const FOOTER = { sha: "abc", generatedAt: "" };

function viewerPage(): string {
  const manifest = sampleManifest();
  const page = manifest.pages.find((candidate) => candidate.level === "use-case");
  assert.ok(page);
  return requirementsPageDocument(manifest, page, sampleBody(page), FOOTER);
}
const FORMER_VALUES = ["#0e6974", "#084b55", "#16242c", "#f7faf9", "#f6f1e7", "#2b2620", "#e5ddce"];

function creamBlock(): Map<string, string> {
  const start = PAGE_CHROME_CSS.indexOf('html[data-sphinx-preview-theme-mode="cream"],');
  assert.ok(start >= 0, "the extension has a cream block");
  const block = PAGE_CHROME_CSS.slice(start, PAGE_CHROME_CSS.indexOf("}", start));
  return new Map([...block.matchAll(/(--[\w-]+):\s*([^;]+);/gu)].map((match) => [match[1], match[2].trim()]));
}

function siteLinks(html: string): string[] {
  const nav = /<nav class="site" aria-label="Site">(.*?)<\/nav>/su.exec(html)?.[1] ?? "";
  return [...nav.matchAll(/<a href="[^"]*">([^<]*)<\/a>/gu)].map((match) => match[1]);
}

test("every site token equals its variable in the cream block of the extension", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S4
  const cream = creamBlock();
  assert.deepEqual(Object.keys(SITE_TOKEN_SOURCES).sort(), Object.keys(SITE_TOKENS).sort());
  for (const [token, source] of Object.entries(SITE_TOKEN_SOURCES)) {
    assert.equal(SITE_TOKENS[token], cream.get(source), `${token} follows ${source}`);
    assert.ok(SITE_ROOT_CSS.includes(`${token}:${SITE_TOKENS[token]}`), token);
  }
  assert.ok(SITE_ROOT_CSS.includes("color-scheme:light"));
});

test("every setting of the requirements bodies equals its site token, its font or its scope colour", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S4
  const cream = creamBlock();
  const settings = new Map([...OKFREQ_SETTINGS_CSS.matchAll(/(--okfreq-[\w-]+):([^;}]+)/gu)].map((match) => [match[1], match[2]]));
  for (const [token, source] of Object.entries(SITE_TOKEN_SOURCES)) {
    assert.equal(settings.get(`--okfreq-${token.slice(2)}`), cream.get(source), `--okfreq-${token.slice(2)} follows ${source} of the extension`);
  }
  for (const [font, value] of Object.entries(SITE_FONTS)) assert.equal(settings.get(`--okfreq-${font.slice(2)}`), value, font);
  AREA_COLOURS.forEach((colour, index) => assert.equal(settings.get(`--okfreq-area-${index + 1}`), colour));
  assert.equal(settings.get("--okfreq-area-apart"), APART_COLOUR);
  assert.equal(settings.get("--okfreq-code-mark"), SITE_TOKENS["--code-bg"], "the marker line of a code excerpt has the code background");
  assert.equal(settings.size, Object.keys(SITE_TOKENS).length + Object.keys(SITE_FONTS).length + AREA_COLOURS.length + 2, "no setting is hand-written beyond the tokens, the fonts and the colours");
  assert.ok(requirementsSiteCss().includes(OKFREQ_SETTINGS_CSS), "the stylesheet of the pages carries the settings");
});

test("no page or stylesheet has a dark mode, a theme switch or a former palette", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S2
  const documents = [pageDocument("Studio", "index.html", "<h1>x</h1>"), viewerPage(), requirementsSiteCss()];
  for (const html of documents) {
    for (const forbidden of ["prefers-color-scheme: dark", "prefers-color-scheme:dark", "data-theme", "req-theme", 'id="theme"', ...FORMER_VALUES]) {
      assert.ok(!html.includes(forbidden), forbidden);
    }
  }
});

test("a main page and a viewer page carry the same brand and the nine links, only the viewer has a breadcrumb", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S1
  const expected = ["Home", "Contributing", "How we ship", "How we test", "CFM", "Gallery", "Videos", "Performance", "Requirements"];
  const main = pageDocument("Studio", "index.html", "<h1>x</h1>");
  const viewer = viewerPage();
  assert.deepEqual(siteLinks(main), expected);
  assert.deepEqual(siteLinks(viewer), expected);
  assert.ok(main.includes('src="images/logo.svg" alt="" width="44" height="44"><strong>Markdown OKF-Schema Studio</strong>'));
  assert.ok(viewer.includes('src="../../../images/logo.svg" alt="" width="44" height="44"><strong>Markdown OKF-Schema Studio</strong>'));
  assert.ok(!main.includes('class="crumbs"'));
  assert.ok(viewer.includes('<nav class="crumbs" aria-label="Breadcrumb">'));
  assert.ok(!viewer.includes('class="home"'));
});

test("the main page stylesheet uses the site tokens and the viewer's typography", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S3
  const html = pageDocument("Studio", "index.html", "<h1>x</h1>");
  assert.ok(html.includes("--bg:#f5f1e8") && html.includes("--ink:#2b2a27") && html.includes("--link:#a14e32"));
  assert.ok(html.includes("main h1, main h2, main h3 { font-family: var(--serif);"));
  for (const former of ["--accent", "--warm", "#eef3f2", "#e8efed", "#fff9ef", "#10191d", "#16242ccc"]) assert.ok(!html.includes(former), former);
});

test("the social card documents are cream", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S3
  for (const html of [cardDocument(simpleCard("Eyebrow", "Headline", "Line")), cardDocument(levelCardBody()), cardDocument(categoryCardBody({ title: "MyST syntax", colour: "#7c3aed" }))]) {
    assert.ok(html.includes("#f5f1e8"));
    for (const former of [...FORMER_VALUES, "--accent", "rgba(14, 105, 116"]) assert.ok(!html.includes(former), former);
  }
});

test("the stylesheet keeps wide content and the breadcrumb inside the page", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S2
  assert.ok(/pre\{max-width:100%;overflow-x:auto;/u.test(SITE_CSS));
  assert.ok(SITE_CSS.includes("code{overflow-wrap:anywhere;") && SITE_CSS.includes("pre code{overflow-wrap:normal;"));
  assert.ok(SITE_CSS.includes(".table-scroll{max-width:100%;overflow-x:auto}"), "a wide table scrolls in its own box, not the page");
  assert.ok(FRAME_CSS.includes(".crumbs{order:5;flex:1 1 100%;min-width:0;display:flex;flex-wrap:wrap;"));
  assert.ok(!/\.crumbs\{[^}]*(overflow-x|nowrap)/u.test(FRAME_CSS));
});

const TABLE_OF = (firstCells: readonly string[], header = "<th>Role</th><th>Does</th>") =>
  `<table><thead><tr>${header}</tr></thead><tbody>${firstCells.map((cell) => `<tr><td>${cell}</td><td>x</td></tr>`).join("")}</tbody></table>`;

test("tables span their column, with left headers, and only short first-column labels do not wrap", () => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-013#S5
  assert.ok(!SITE_CSS.includes("table{display:block"), "a table is a real table");
  assert.ok(SITE_CSS.includes("table{width:100%;border-collapse:collapse}"));
  assert.ok(SITE_CSS.includes("th{text-align:left}"));
  assert.ok(SITE_CSS.includes("th,td{padding:.3rem .75rem .3rem 0;vertical-align:top}"));
  assert.ok(SITE_CSS.includes(".table-scroll{max-width:100%;overflow-x:auto}"));
  const nowrap = [...SITE_CSS.matchAll(/^([^{}]+)\{[^}]*white-space:nowrap[^}]*\}/gmu)].map((match) => match[1]);
  assert.deepEqual(nowrap, ["table.short-labels td:first-child,table.short-labels th:first-child"], "the no-wrap rule targets short-label tables only");

  const wrapped = (html: string) => (html.match(/<div class="table-scroll"><table/gu) ?? []).length;
  const short = markTables(TABLE_OF(["Chief of Staff", "<code>just check</code>", "<em>1.</em> <a href=\"#x\">Pick and grill</a>"]));
  assert.equal(wrapped(short), 1, "a table is wrapped once");
  assert.ok(short.includes('<table class="short-labels">'), "short text labels, inline code and links included, mark the table");

  const long = markTables(TABLE_OF(["Chief of Staff", "x".repeat(31)]));
  assert.equal(wrapped(long), 1);
  assert.ok(!long.includes("short-labels"), "a first-column cell of 31 characters leaves the table wrapping");
  assert.ok(markTables(TABLE_OF(["x".repeat(30)])).includes("short-labels"), "30 characters still count as short");

  const picture = markTables(TABLE_OF(["Chief of Staff", '<img src="a.png" alt="a">']));
  assert.equal(wrapped(picture), 1);
  assert.ok(!picture.includes("short-labels"), "a first-column cell holding an image leaves the table wrapping");

  assert.ok(markTables(TABLE_OF(["Row"], "<th>A very long header of the first column of this table</th><th>B</th>")).includes("short-labels"), "the header cell does not count");
  assert.equal(markTables(short), short, "a table already in its scroll box is not wrapped again");
  assert.equal(wrapped(markTables(`<p>a</p>${TABLE_OF(["a"])}<p>b</p>${TABLE_OF(["b"])}`)), 2, "each table has its own box");
  assert.equal(markTables("<p>No table here</p>"), "<p>No table here</p>");
});
