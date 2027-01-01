import assert from "node:assert/strict";
import { test } from "node:test";

import { buildHtmlExport, snapshotHasMath, type HtmlExportInputs } from "../../../src/core/export/htmlExport";
import { isExportSnapshot, type ExportSnapshot } from "../../../src/core/export/exportSnapshot";
import { analyzeFrontmatter } from "../../../src/core/frontmatter/okfFrontmatter";
import { renderPropertiesTable } from "../../../src/core/frontmatter/propertiesTable";
import { nodeSchemaFiles } from "../../../src/node-services/schemaFiles";
import { katexExportCss, katexFontUrls } from "../../../src/core/export/exportStyles";
import { THEME_TOKEN_NAMES } from "../../../src/core/preview/themeTokens";
import { within } from "../../shared/hostileInputs";

const inputs = (overrides: Partial<HtmlExportInputs> = {}): HtmlExportInputs => ({
  stem: "notes",
  maxContentWidth: 900,
  imageData: (src) => (src === "vscode-webview://abc/pic.png" ? "data:image/png;base64,AAAA" : undefined),
  ...overrides,
});

const snapshot = (contentHtml: string, overrides: Partial<ExportSnapshot> = {}): ExportSnapshot => ({
  contentHtml: `<main id="sphinx-myst-preview-content">${contentHtml}</main>`,
  rootAttributes: { "data-sphinx-preview-theme": "2", "data-sphinx-preview-width": "fixed" },
  tokens: { "editor-background": "#101010", "editor-foreground": "#eeeeee" },
  mathStyles: "",
  shownTabs: [],
  ...overrides,
});

/** The part of the file after the style sheets, where the page content is. */
const bodyOf = (html: string): string => html.slice(html.indexOf("<body"));

const build = (contentHtml: string, overrides: Partial<ExportSnapshot> = {}, extra: Partial<HtmlExportInputs> = {}) =>
  buildHtmlExport(snapshot(contentHtml, overrides), inputs(extra));

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
test("the file is one document with no script, no linked file and no import, and no vscode- name", () => {
  const { html } = build("<h1>Title</h1><p>text</p>");
  assert.match(html, /^<!doctype html>/u);
  assert.doesNotMatch(html, /<script|<link|@import|vscode-/iu);
  assert.match(html, /<title>Title<\/title>/u);
  assert.match(html, /<meta charset="utf-8">/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S2
test("the resolved theme tokens replace the host mapping and the theme kind class goes on the body", () => {
  const { html } = build("<p>x</p>");
  assert.match(html, /--studio-editor-background: #101010;/u);
  assert.doesNotMatch(html, /var\(--vscode/u);
  assert.match(html, /<body class="studio-kind-dark">/u);
  assert.match(html, /data-sphinx-preview-width="fixed"/u);
  assert.match(html, /color-scheme: dark/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S3
test("a local image becomes a data URI and an unreadable one is counted and loses its source", () => {
  const { html, missingImages } = build(
    '<img src="vscode-webview://abc/pic.png" alt="a"><img src="vscode-webview://abc/gone.png" alt="b">'
    + '<img src="data:image/svg+xml;base64,PHN2Zz4=" alt="c">',
  );
  assert.equal(missingImages, 1);
  assert.match(html, /<img src="data:image\/png;base64,AAAA" alt="a">/u);
  assert.match(html, /<img alt="b">/u);
  assert.match(html, /src="data:image\/svg\+xml;base64,PHN2Zz4="/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-066#S1
test("links keep external and anchor targets and unwrap the others, reporting them once", () => {
  const { html, removedLinks } = build(
    '<p><a data-sphinx-preview-navigation="https://example.com/x">ext</a> '
    + '<a data-sphinx-preview-navigation="#part">here</a> '
    + '<a data-sphinx-preview-navigation="other.md">rel</a> '
    + '<a data-sphinx-preview-navigation="wiki:Page">wiki</a> '
    + '<a data-sphinx-preview-navigation="other.md">again</a> '
    + '<a data-sphinx-preview-navigation="/abs/path">abs</a></p>',
  );
  assert.match(html, /<a href="https:\/\/example\.com\/x">ext<\/a>/u);
  assert.match(html, /<a href="#part">here<\/a>/u);
  assert.match(html, /rel wiki again abs/u);
  assert.deepEqual(removedLinks, ["other.md", "wiki:Page", "/abs/path"]);
  assert.doesNotMatch(html, /data-sphinx-preview-navigation/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S3
test("folded sections are shown and the fold attributes are gone", () => {
  const { html } = build(
    '<h2 data-okf-fold="1">Head</h2><p data-okf-folded="1" hidden="until-found">was folded</p>',
  );
  assert.match(html, /was folded/u);
  assert.doesNotMatch(bodyOf(html), /hidden|data-okf-fold/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("review comments, controls and editing chrome are left out, find marks keep their text", () => {
  const { html } = build(
    '<p>keep <span class="okf-comment" data-okf-comment-kind="note"><button class="okf-chip">1</button>'
    + '<span class="okf-comment-body" hidden>secret note</span></span>'
    + '<mark data-sphinx-preview-find="1">found</mark></p>'
    + '<button>Copy</button><textarea>draft</textarea><input type="text" value="v">'
    + '<div class="sphinx-preview-insert-point">+</div>'
    + '<p data-line="3" data-sphinx-source-line="3" contenteditable="true" onclick="x()">after</p>',
  );
  assert.match(html, /keep/u);
  assert.match(html, /found/u);
  assert.match(html, /after/u);
  assert.doesNotMatch(bodyOf(html), /secret note|Copy|draft|<button|<textarea|<input|insert-point|data-line|contenteditable|onclick|<mark/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("a table cell under the cell editor is exported with its content shown and without the editor", () => {
  const { html } = build(
    '<table><tr><td data-sphinx-preview-table-cell-selected="true">'
    + '<span data-sphinx-table-cell-content="true" aria-hidden="true"><strong>y</strong></span>'
    + '<div data-sphinx-preview-block-editor="true"><textarea>typed</textarea><button>Done</button></div></td></tr></table>',
  );
  const body = bodyOf(html);
  assert.match(body, /<td><strong>y<\/strong><\/td>/u);
  assert.doesNotMatch(body, /data-sphinx-table-cell-content|aria-hidden|block-editor|textarea|typed|<button/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("a paragraph under the block editor is exported, its editor is not", () => {
  const { html } = build(
    '<p data-sphinx-preview-editing="true">Rendered paragraph</p>'
    + '<div data-sphinx-preview-block-editor-host="true"><div data-sphinx-preview-block-editor="true"><textarea>typed</textarea></div></div>',
  );
  const body = bodyOf(html);
  assert.match(body, /<p>Rendered paragraph<\/p>/u);
  assert.doesNotMatch(body, /data-sphinx-preview-editing|block-editor|textarea|typed/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("a front matter value and a key under their editors are exported shown, without the editor", () => {
  const { html } = build(
    '<section data-okf-properties="true"><table><tbody><tr data-okf-field="status">'
    + '<th data-okf-edit-cell="name" data-okf-editing="true" data-okf-key-editing="true">'
    + '<span class="okf-name-cell" hidden>status</span><div data-okf-frontmatter-editor="true"><input type="text"></div></th>'
    + '<td data-okf-edit-cell="value" data-okf-value-cell="true" data-okf-editing="true">'
    + '<span data-okf-value-display="true" hidden>draft</span><div data-okf-frontmatter-editor="true"><textarea>typed</textarea></div></td>'
    + '</tr></tbody></table></section>',
  );
  const body = bodyOf(html);
  assert.match(body, /<span class="okf-name-cell">status<\/span>/u);
  assert.match(body, /<span data-okf-value-display="true">draft<\/span>/u);
  assert.doesNotMatch(body, /hidden|data-okf-editing|data-okf-key-editing|frontmatter-editor|textarea|typed|<input/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S3
test("a task list checkbox stays, disabled and without its edit attributes", () => {
  const { html } = build('<li><input type="checkbox" checked data-myst-checkbox-line="4"> done</li>');
  assert.match(html, /<input type="checkbox" checked="" disabled="">/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S2
test("a tab set works without script: radios, labels, and the shown tab is the one the page showed", () => {
  const tabs = '<div class="myst-tab-set"><div class="myst-tab-list" role="tablist">'
    + '<button class="myst-tab" id="t1" aria-controls="p1" aria-selected="true">One</button>'
    + '<button class="myst-tab" id="t2" aria-controls="p2" aria-selected="false">Two</button></div>'
    + '<div class="myst-tab-panel" id="p1">first</div><div class="myst-tab-panel" id="p2" hidden>second</div></div>';
  const { html } = build(tabs, { shownTabs: [1] });
  assert.equal((html.match(/<input type="radio"/gu) ?? []).length, 2);
  assert.match(html, /<input type="radio" class="myst-tab-radio" name="myst-tabset-1" id="myst-tabset-1-2" data-export-tab="2" checked="">/u);
  assert.doesNotMatch(html, /id="myst-tabset-1-1"[^>]*checked/u);
  assert.match(html, /<label class="myst-tab"[^>]* for="myst-tabset-1-1"[^>]*>One<\/label>/u);
  assert.match(html, /<label class="myst-tab" role="tab" for="myst-tabset-1-1"/u, "the labels carry the tab role the list expects");
  assert.doesNotMatch(bodyOf(html), /<button|aria-selected|hidden/u);
  assert.match(html, /\.myst-tab-radio\[data-export-tab="2"\]:checked ~ \.myst-tab-panel\[data-export-tab="2"\]/u);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-033#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-033#S2
test("the line marker's attributes (marker lines, front matter end line) are left out of the export", () => {
  const { html } = build(
    '<section data-okf-properties data-okf-frontmatter-end-line="4"><table><tr data-okf-marker-line="6">'
    + '<td>a</td></tr></table></section>'
    + '<p data-okf-marker-line="9" data-okf-marker-end-line="11">kept text</p>',
  );
  const body = bodyOf(html);
  assert.match(body, /kept text/u);
  assert.doesNotMatch(body, /data-okf-marker|data-okf-frontmatter-end-line/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-020#S1
test("the properties table becomes a closed details with a summary and no editing data", () => {
  const { html } = build(
    '<section data-okf-properties="1" open><div class="okf-properties-title">Properties '
    + '<button type="button" data-okf-badge>2 issues</button></div>'
    + '<table><tbody><tr data-okf-field="title" data-okf-value="&quot;My page&quot;" data-okf-editable="1">'
    + '<th>title</th><td>My page</td></tr></tbody></table></section><h1>Heading</h1>',
  );
  assert.match(html, /<details data-okf-properties="1">/u);
  assert.match(html, /<summary class="okf-properties-title">Properties <span data-okf-badge="">2 issues<\/span><\/summary>/u);
  assert.doesNotMatch(bodyOf(html), /<details[^>]* open|data-okf-value|data-okf-editable|<button/u);
  assert.match(html, /<title>My page<\/title>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
test("the title falls back to the first heading, then to the file name", () => {
  assert.match(build("<h1>A <em>big</em> one</h1>").html, /<title>A big one<\/title>/u);
  assert.match(build("<p>none</p>").html, /<title>notes<\/title>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S3
test("the KaTeX sheet and its fonts are inline, and only for a page with math", () => {
  const css = '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main.woff2) format("woff2"),url(fonts/KaTeX_Main.woff) format("woff"),url(fonts/KaTeX_Main.ttf) format("truetype")}.katex{font:normal 1.2em KaTeX_Main}';
  assert.deepEqual(katexFontUrls(css), ["fonts/KaTeX_Main.woff2"]);
  assert.equal(
    katexExportCss(css, new Map([["fonts/KaTeX_Main.woff2", "data:font/woff2;base64,QQ=="]])),
    '@font-face{font-family:KaTeX_Main;src:url(data:font/woff2;base64,QQ==) format("woff2")}.katex{font:normal 1.2em KaTeX_Main}',
  );
  const math = snapshot('<span class="katex" data-studio-math-rendered="1">x</span>', { mathStyles: ".m1{margin:0}" });
  assert.equal(snapshotHasMath(math), true);
  const withMath = buildHtmlExport(math, inputs({ katex: { css, fonts: new Map([["fonts/KaTeX_Main.woff2", "data:font/woff2;base64,QQ=="]]) } }));
  assert.match(withMath.html, /\.katex\{font:normal 1\.2em KaTeX_Main\}/u);
  assert.match(withMath.html, /\.m1\{margin:0\}/u);
  assert.doesNotMatch(withMath.html, /url\(fonts\//u);
  const without = build("<p>no math</p>", {}, { katex: { css, fonts: new Map() } });
  assert.doesNotMatch(without.html, /KaTeX_Main/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
test("a style value cannot close the style element and a script URL is dropped", () => {
  const hostile = build(
    '<a href="javascript:alert(1)" data-sphinx-preview-navigation="https://e.com">x</a><img src="javascript:1">',
    { tokens: { "editor-background": "red;} </style><script>alert(1)</script>" } },
  );
  assert.doesNotMatch(hostile.html, /<script|javascript:/iu);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
test("the snapshot guard accepts the page shape and refuses a malformed one", () => {
  assert.equal(isExportSnapshot(snapshot("<p>x</p>")), true);
  assert.equal(isExportSnapshot({ ...snapshot("x"), shownTabs: [-1] }), false);
  assert.equal(isExportSnapshot({ ...snapshot("x"), tokens: { a: 1 } }), false);
  assert.equal(isExportSnapshot({ ...snapshot("x"), contentHtml: 4 }), false);
  assert.equal(isExportSnapshot(null), false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-066#S1
test("a mailto link is kept and a file: link, an invalid anchor and a query-only link are unwrapped and reported", () => {
  const { html, removedLinks } = build(
    '<p><a data-sphinx-preview-navigation="mailto:a@b.c">mail</a> <a data-sphinx-preview-navigation="file:///etc/x">file</a> '
    + '<a data-sphinx-preview-navigation="#bad anchor">bad</a> <a data-sphinx-preview-navigation="?q=1">query</a></p>',
  );
  assert.match(bodyOf(html), /<a href="mailto:a@b\.c">mail<\/a>/u);
  assert.match(bodyOf(html), /file bad query/u);
  assert.deepEqual(removedLinks, ["file:///etc/x", "#bad anchor", "?q=1"]);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S1
test("every candidate of a srcset is embedded and an unreadable one is dropped", () => {
  const { html, missingImages } = build(
    '<img src="vscode-webview://abc/pic.png" srcset="vscode-webview://abc/pic.png 1x, vscode-webview://abc/big.png 2x" alt="p">',
  );
  assert.match(bodyOf(html), /srcset="data:image\/png;base64,AAAA 1x"/u);
  assert.equal(missingImages, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S2
test("the width mode, the width rule and the theme mode go on the file, the zoom and clearance do not", () => {
  const { html } = build("<p>x</p>", {
    rootAttributes: {
      "data-sphinx-preview-theme-mode": "cream", "data-okf-code-dark-background": "true",
      "data-sphinx-preview-width": "auto", "data-sphinx-preview-theme": "1",
      "data-sphinx-preview-zoom": "150", "--sphinx-preview-zoom": "1.5",
    },
  });
  const root = html.slice(html.indexOf("<html"), html.indexOf(">", html.indexOf("<html")));
  assert.match(root, /data-sphinx-preview-theme-mode="cream"/u);
  assert.match(root, /data-okf-code-dark-background="true"/u);
  assert.match(root, /data-sphinx-preview-width="auto"/u);
  assert.doesNotMatch(root, /zoom/u);
  assert.match(html, /--sphinx-preview-content-max-width: 900px;/u);
  assert.match(html, /<body class="studio-kind-light">/u);
  assert.match(html, /color-scheme: light/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S2
test("the token rule follows the preview sheet and names every resolved token", () => {
  const tokens = Object.fromEntries(THEME_TOKEN_NAMES.map((name) => [name, `#${name.length}00`]));
  const { html } = build("<p>x</p>", { tokens });
  const rule = html.slice(html.indexOf("<style data-studio-export-tokens>"));
  for (const name of THEME_TOKEN_NAMES) assert.ok(rule.includes(`--studio-${name}: `), `missing ${name}`);
  assert.ok(html.indexOf("data-studio-export-preview") < html.indexOf("data-studio-export-tokens"));
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S2
test("nested tab sets get their own radio names and a dropdown keeps its open state", () => {
  const set = (id: string, inner: string): string => `<div class="myst-tab-set"><div class="myst-tab-list">`
    + `<button class="myst-tab" id="${id}a" aria-selected="true">A</button><button class="myst-tab" id="${id}b" aria-selected="false">B</button></div>`
    + `<div class="myst-tab-panel" id="${id}pa">${inner}</div><div class="myst-tab-panel" id="${id}pb" hidden>b</div></div>`;
  const { html } = build(`${set("o", set("i", "inner"))}<details open><summary>Open</summary>x</details><details><summary>Shut</summary>y</details>`,
    { shownTabs: [1, 0] });
  const names = [...html.matchAll(/name="(myst-tabset-\d+)"/gu)].map((match) => match[1]);
  assert.deepEqual([...new Set(names)], ["myst-tabset-1", "myst-tabset-2"]);
  assert.match(html, /name="myst-tabset-1" id="myst-tabset-1-2" data-export-tab="2" checked=""/u);
  assert.match(html, /name="myst-tabset-2" id="myst-tabset-2-1" data-export-tab="1" checked=""/u);
  assert.match(bodyOf(html), /<details open="">/u);
  assert.match(bodyOf(html), /<details><summary>Shut/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("a THREAD chip with its popover, a TODO chip, source-mapping attributes and the tabindex of mapped blocks are left out", () => {
  const { html } = build(
    '<p data-sphinx-source-file="a.md" data-sphinx-source-line="3" data-sphinx-preview-block="1" tabindex="0">mapped</p>'
    + '<span class="okf-comment" data-okf-comment-kind="todo"><span class="okf-chip">TODO</span></span>'
    + '<span data-okf-comment-thread="t1">highlighted</span>'
    + '<div data-okf-comment-popover="1">popover</div><div data-okf-comment-badge="1">2</div>'
    + '<pre><code>x</code><button class="copy">Copy</button></pre>'
    + '<h2>Heading<button data-okf-fold-toggle>fold</button></h2>',
  );
  const body = bodyOf(html);
  assert.match(body, /mapped/u);
  assert.match(body, /highlighted/u);
  assert.doesNotMatch(body, /data-sphinx-source|data-sphinx-preview-block|tabindex|TODO|popover|<button|fold<|data-okf-comment/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S4
test("the path the page holds for a PlantUML file is not exported", () => {
  const { html } = build(
    '<div class="myst-diagram myst-plantuml-diagram" data-plantuml-file="flow.puml" data-plantuml-base="/home/me/notes/flow.puml">'
    + "@startuml\nA -&gt; B\n@enduml</div>",
  );
  assert.match(bodyOf(html), /@startuml/u);
  assert.doesNotMatch(html, /data-plantuml-base|\/home\/me/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-019#S8
test("CR 763 C4: the line numbers in doubt of a drawing with an include are not exported", () => {
  const { html } = build(
    '<div class="myst-diagram myst-plantuml-diagram" data-plantuml-doubted-rows="2.1">'
    + "@startuml\n!include inc.puml\nFoo --&gt; Bar\n@enduml</div>",
  );
  assert.match(bodyOf(html), /@startuml/u);
  assert.doesNotMatch(html, /data-plantuml-doubted-rows/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
test("an image framed by a comment highlight is exported without the highlight and its button role", () => {
  const { html } = build(
    '<p><img src="data:image/png;base64,AAAA" alt="framed" data-okf-comment-thread="t1" data-okf-comment-resolved="true" '
    + 'tabindex="0" role="button" aria-haspopup="dialog"><img src="data:image/png;base64,AAAA" alt="own" role="presentation"></p>',
  );
  const body = bodyOf(html);
  assert.match(body, /alt="framed"/u);
  assert.match(body, /role="presentation"/u);
  assert.doesNotMatch(body, /data-okf-comment|tabindex|role="button"|aria-haspopup/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-068#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S7
test("a code block framed by a comment highlight is exported with its code and without the frame, its role and its badge", () => {
  const { html } = build(
    '<pre data-okf-comment-thread="t1" data-okf-comment-resolved="true" tabindex="0" role="button" aria-haspopup="dialog">'
    + '<code data-line="3">area = 2</code></pre><button type="button" data-okf-comment-badge="t1" aria-haspopup="dialog"></button>'
    + '<pre tabindex="0" role="note"><code>plain</code></pre>',
  );
  const body = bodyOf(html);
  assert.match(body, /area = 2/u);
  assert.match(body, /plain/u);
  assert.match(body, /role="note"/u, "a role the author gave stays");
  assert.doesNotMatch(body, /data-okf-comment|tabindex|role="button"|aria-haspopup|<button/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-020#S1
test("the Description column stays and the editing data goes, whatever the toggle state of the page", () => {
  const { html } = build(
    '<section data-okf-properties data-okf-available-keys="a,b" data-okf-available-fields="x"><div class="okf-properties-title">Frontmatter properties'
    + '<button type="button" data-okf-frontmatter-toggle>v</button></div>'
    + '<table class="okf-properties okf-properties-docs"><thead><tr><th>Name</th><th>Value</th><th class="okf-description-column">Description</th></tr></thead>'
    + '<tbody><tr data-okf-field="status" data-okf-value="&quot;draft&quot;" data-okf-value-yaml="draft" data-okf-enums="[]" data-okf-edit-cell="value">'
    + '<td>status</td><td data-okf-link-status="pending">draft</td><td class="okf-description-column">The state.</td></tr></tbody></table></section>',
    { rootAttributes: { "data-okf-descriptions-collapsed": "true" } },
  );
  const body = bodyOf(html);
  assert.match(body, /<summary class="okf-properties-title">Frontmatter properties<\/summary>/u);
  assert.match(body, /Description<\/th>/u);
  assert.match(body, /The state\./u);
  assert.doesNotMatch(html.slice(0, html.indexOf("<head>")), /data-okf-descriptions-collapsed/u);
  assert.doesNotMatch(body, /data-okf-(value|enums|link-|available|edit-cell)|<button/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-020#S1
// @tests_req SwRS-MDOKFSTUDIO-FM-020#S2
test("a properties table without a schema keeps its two columns inside the closed details", () => {
  const { html } = build(
    '<section data-okf-properties><div class="okf-properties-title">Frontmatter properties</div>'
    + '<table class="okf-properties"><thead><tr><th>Name</th><th>Value</th></tr></thead>'
    + '<tbody><tr data-okf-field="status"><td>status</td><td>draft</td></tr></tbody></table></section>',
  );
  const body = bodyOf(html);
  assert.match(body, /<details data-okf-properties="">/u);
  assert.doesNotMatch(body, /Description|okf-description-column/u);
  assert.equal((body.match(/<th>/gu) ?? []).length, 2);
  // The table as the preview draws it for a document whose schema is not found.
  const analysis = analyzeFrontmatter({ schemaFiles: nodeSchemaFiles, filePath: "/nowhere/a.md", sourceText: "---\ntype: Missing\nstatus: draft\n---\n", strictAdditionalProperties: false });
  assert.equal(analysis.schemaFound, false);
  const drawn = bodyOf(build(renderPropertiesTable(analysis, true)).html);
  assert.match(drawn, /data-okf-properties[^]*status[^]*draft/u);
  assert.doesNotMatch(drawn, /Description|okf-description-column|okf-doc/u);
});

// @tests_req SwRS-MDOKFSTUDIO-FM-020#S2
test("with the properties table turned off the exported file has no properties element", () => {
  const analysis = analyzeFrontmatter({ schemaFiles: nodeSchemaFiles, filePath: "/nowhere/a.md", sourceText: "---\ntitle: A\n---\n", strictAdditionalProperties: false });
  assert.match(renderPropertiesTable(analysis, true), /data-okf-properties/u, "with the table on there is one");
  const { html } = build(`${renderPropertiesTable(analysis, false)}<h1>A</h1>`);
  assert.doesNotMatch(bodyOf(html), /data-okf-properties|okf-properties/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S6
test("the host's list of blank runs and a blank-line block are not exported", () => {
  const { html } = build(
    '<p data-sphinx-source-line="1">A</p><div class="sphinx-preview-blank-lines" data-okf-blank-lines="2-4"></div>' +
      '<p data-sphinx-source-line="5">B</p><div hidden data-okf-blank-runs="2-4"></div>',
  );
  const body = bodyOf(html);
  assert.doesNotMatch(body, /data-okf-blank|sphinx-preview-blank-lines/u);
  assert.match(body, /A<\/p>/u);
  assert.match(body, /B<\/p>/u);
});

test("the page-only definition and footnote lines are not exported", () => {
  const { html } = build(
    '<dl><dt>T</dt><dd data-okf-definition-line="2">one</dd></dl>'
      + '<ol><li id="user-content-fn-x" data-okf-footnote-line="9">note</li></ol>',
  );
  assert.doesNotMatch(bodyOf(html), /data-okf-(?:definition|footnote)-line/u);
  assert.match(bodyOf(html), /one<\/dd>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S4
test("a disguised script URL is dropped: a tab inside the scheme, a leading control and the SMIL animation values", () => {
  const { html } = build(
    '<a href="java&#x09;script:alert(1)">tab</a><a href="java&#x0A;scr&#x0D;ipt:alert(2)">line breaks</a>'
    + '<a href="&#x01;javascript:alert(3)">control</a><a href="  &#x1F; JavaScript:alert(4)">spaces</a>'
    + '<svg><a href="#x"><text>t</text></a>'
    + '<set attributeName="href" to="javascript:alert(5)"></set>'
    + '<set attributeName="href" to="java&#x09;script:alert(6)"></set>'
    + '<animate attributeName="href" from="javascript:alert(7)" to="https://example.com/"></animate>'
    + '<animate attributeName="href" by="&#x01;javascript:alert(8)"></animate>'
    + '<animate attributeName="href" values="0;javascript:alert(9)"></animate>'
    + '<animate attributeName="href" values="https://example.com/a;java&#x09;script:alert(10)"></animate>'
    + '<animate attributeName="opacity" values="0;1" from="0" to="1"></animate></svg>'
    + '<a href="https://example.com/page">kept</a>',
  );
  assert.doesNotMatch(html, /java\s*script|javascript/iu);
  assert.doesNotMatch(html, /alert\(/u);
  assert.match(html, /<a href="https:\/\/example\.com\/page">kept<\/a>/u);
  assert.match(html, /<animate attributeName="opacity" values="0;1" from="0" to="1">/u);
  // Changed for CR-688: an animation value that holds a remote address is dropped, whatever it animates.
  assert.match(html, /<animate attributeName="href">/u);
  assert.doesNotMatch(html, /to="https:/u);
  assert.match(html, /<a href="#x">/u);
});

const EXPORT_POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
test("the file carries its own policy, once, right after the charset and before every style sheet", () => {
  const { html } = build("<p>x</p>");
  assert.equal(html.match(/Content-Security-Policy/gu)?.length, 1);
  assert.ok(html.includes(`<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${EXPORT_POLICY}">\n`), html.slice(0, 400));
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<style"));
});

const svg = (inner: string): string => `<svg>${inner}</svg>`;

/** One case per place an address can sit: the content, and the attribute that must be gone. */
const REMOTE_PLACES: ReadonlyArray<readonly [place: string, content: string, attribute: string]> = [
  ["style on an HTML element", '<p style="background: url(https://remote.test/a.png)">x</p>', "style"],
  ["style on an SVG element", svg('<rect style="fill: url(https://remote.test/a.svg#a)"></rect>'), "style"],
  ...["fill", "stroke", "clip-path", "mask", "filter", "marker-start", "marker-mid", "marker-end", "cursor"].map(
    (name) => [name, svg(`<path ${name}="url(https://remote.test/a.svg#a)"></path>`), name] as const),
  ...["image", "use", "feImage"].flatMap((element) => ["href", "xlink:href"].map(
    (name) => [`${name} on ${element}`, svg(`<${element} ${name}="https://remote.test/a.svg#a"></${element}>`), name] as const)),
  ["src", '<video src="https://remote.test/a.mp4"></video>', "src"],
  ["src with a relative path", '<video src="beside.mp4"></video>', "src"],
  ["srcset", '<picture><source srcset="data:image/png;base64,AAAA 1x, https://remote.test/b.png 2x"></picture>', "srcset"],
  ["poster", '<video poster="https://remote.test/p.png"></video>', "poster"],
  ["background", '<div background="https://remote.test/b.png">x</div>', "background"],
  ["data", '<div data="https://remote.test/d">x</div>', "data"],
  ["action", '<div action="https://remote.test/f">x</div>', "action"],
  ["formaction", '<div formaction="https://remote.test/f">x</div>', "formaction"],
  ["CSS in upper case", svg('<path fill="URL(HTTPS://remote.test/a.svg#a)"></path>'), "fill"],
  ["CSS with an escape", svg('<path fill="u\\72l(https://remote.test/a.svg#a)"></path>'), "fill"],
  ["CSS with an escape and its space", svg('<path fill="\\75 rl(https://remote.test/a.svg#a)"></path>'), "fill"],
  ["CSS with a comment", svg('<path cursor="url(#a), /* url(#b) */ url(/**/https://remote.test/c.png), auto"></path>'), "cursor"],
  ["CSS in double quotes", svg('<path fill=\'url( "https://remote.test/a.svg#a" )\'></path>'), "fill"],
  ["CSS in single quotes", '<p style="background: url(\'https://remote.test/a.png\')">x</p>', "style"],
  ["CSS image-set", '<p style="background-image: image-set(&quot;https://remote.test/a.png&quot; 1x)">x</p>', "style"],
  ["CSS -webkit-image-set", '<p style="background-image: -webkit-image-set(\'https://remote.test/a.png\' 1x)">x</p>', "style"],
  ["CSS src()", '<p style="background-image: src(\'https://remote.test/a.png\')">x</p>', "style"],
  ["CSS image-set of a variable", '<p style="--a: \'https://remote.test/a.png\'; background-image: image-set(var(--a) 1x)">x</p>', "style"],
  // Whatever can hand an address to a loading function counts, a function the guard does not know included.
  ...["if(else: 'http://remote.test/a.png')", "if(style(--a: 1): 'http://remote.test/a.png'; else: none)", "first-valid('http://remote.test/a.png')",
    "random-item(--k, 'http://remote.test/a.png', 'data:,b')", "inherit(--u)", "attr(data-u)", "env(u)", "--pick()",
    "not-yet-specified()", "\\69 f(else: 'http://remote.test/a.png')"].map(
    (call) => [`CSS image-set of ${call}`, `<p style="background-image: image-set(${call.replace(/'/gu, "&quot;")} 1x)">x</p>`, "style"] as const),
  ["CSS src() of if()", '<p style="background-image: src(if(else: \'http://remote.test/a.png\'))">x</p>', "style"],
  ["CSS a string deeper in image-set", '<p style="background-image: image-set(light-dark(\'http://remote.test/a.png\', \'data:,b\') 1x)">x</p>', "style"],
  ["CSS //host", svg('<path fill="url(//remote.test/a.svg#a)"></path>'), "fill"],
  ["CSS relative path", svg('<path fill="url(beside.svg#a)"></path>'), "fill"],
  ["CSS fallback colour", svg('<path fill="url(https://remote.test/a.svg#a) red"></path>'), "fill"],
  ["CSS one remote among several", svg('<path cursor="url(data:image/png;base64,AAAA), url(https://remote.test/c.png), auto"></path>'), "cursor"],
  ...["to", "from", "by", "values"].map(
    (name) => [`SMIL ${name}`, svg(`<animate attributeName="opacity" ${name}="https://remote.test/a"></animate>`), name] as const),
  ["SMIL one item of values", svg('<animate attributeName="href" values="#a; https://remote.test/a"></animate>'), "values"],
  ["SMIL //host", svg('<set attributeName="href" to="//remote.test/a"></set>'), "to"],
  ["SMIL inside a url()", svg('<set attributeName="fill" to="url(https://remote.test/a.svg#a) red"></set>'), "to"],
  ["SMIL inside a url() of values", svg('<animate attributeName="fill" values="red;url(\'//remote.test/a.svg#a\')"></animate>'), "values"],
  ["SMIL with a leading control and a tab", svg('<set attributeName="href" to="&#x01; ht&#x09;tps://remote.test/a"></set>'), "to"],
  // A url() the guard cannot read drops the value when an address is written in it.
  ...["url(var(--x, https://remote.test/a))", "url(var(--x,//remote.test/a))", "url(var(--x, &quot;https://remote.test/a&quot;))",
    "url(var(--x, h\\74 tps://remote.test/a))", "url(var(--x, /**/https://remote.test/a))", "url(var(--x, /&#x09;/remote.test/a))",
    "url(var(--x)) url(https://remote.test/a)", "url(http://remote.test/a b)", "image-set(var(--x, 'https://remote.test/a') 1x)",
    "image-set(if(else: 'https://remote.test/a') 1x)", "image-set(first-valid('//remote.test/a') 1x)"].map(
    (value) => [`SMIL ${value}`, svg(`<set attributeName="fill" to="${value}"></set>`), "to"] as const),
];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
for (const [place, content, attribute] of REMOTE_PLACES) {
  test(`a remote reference drops the attribute that holds it: ${place}`, () => {
    const body = bodyOf(build(content).html);
    assert.doesNotMatch(body, /remote\.test|beside\./iu);
    assert.doesNotMatch(body, new RegExp(`\\s${attribute}=`, "u"));
  });
}

/**
 * SMIL values that hand a loading function an address kept elsewhere, here in the custom property
 * `--x`: nothing is written in them, so the substitution alone drops the value.
 */
const SUBSTITUTED_VALUES: ReadonlyArray<readonly [attribute: string, value: string]> = [
  ...["to", "from", "by"].map((name) => [name, "image-set(var(--x) 1x)"] as const),
  ["to", "image-set(var(--x) 1x), auto"],
  ["values", "image-set(var(--x) 1x)"],
  ["values", "none;image-set(var(--x) 1x);none"],
  ...["-webkit-image-set(var(--x) 1x)", "IMAGE-SET(VAR(--x) 1x)", "im\\61 ge-set(v\\61 r(--x) 1x)", "image-set(/**/var(--x) 1x)",
    "image-set(var(--x) 1x", "image-set(linear-gradient(var(--x), red) 1x)", "image-set(if(style(--a: 1): var(--x)) 1x)",
    "image-set(--pick() 1x)", "src(var(--x))", "image(var(--x))", "cross-fade(var(--x), red)", "-webkit-cross-fade(var(--x), red, 50%)",
  ].map((value) => ["to", value] as const),
];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
for (const [attribute, value] of SUBSTITUTED_VALUES) {
  test(`a substitution inside a loading function drops an animation value: ${attribute}="${value}"`, () => {
    const animation = `<set attributeName="cursor" ${attribute}="${value}"></set>`;
    const body = bodyOf(build(svg(`<path style="--x:'https://remote.test/a'">${animation}</path>`)).html);
    assert.doesNotMatch(body, new RegExp(`\\s${attribute}=`, "u"));
    // A string in a custom property loads nothing by itself.
    assert.match(body, /<path style="--x:'https:\/\/remote\.test\/a'">/u);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
test("local and data references, links, animation values that are no address and text stay", () => {
  const kept = [
    'fill="url(#g)"', 'stroke="url(\'#g\') red"', 'clip-path="url( #c )"', 'mask="url(#m)"', 'filter="url(#f)"',
    'marker-end="url(\\23 m)"', 'cursor="url(data:image/png;base64,AAAA), auto"',
    'style="fill: url(#g) /* https://x.test */; font-family: \'https://x.test\'"',
    'style="background-image: image-set(&quot;data:image/png;base64,AAAA&quot; 1x type(&quot;image/png&quot;))"',
    'style="background-image: image-set(linear-gradient(rgb(0 0 0), color-mix(in srgb, red, hsl(0 0% 0%))) calc(1x * 2))"',
    'style="background-image: cross-fade(url(data:,a) 50%, repeating-conic-gradient(red, oklch(0.5 0 0)))"',
    'style="fill: url(#g); color: var(--c); width: if(else: 1px)"',
  ];
  const elements = [
    '<image href="data:image/png;base64,AAAA"></image>', '<image xlink:href="data:image/png;base64,AAAA"></image>',
    '<use href="#s"></use>', '<use xlink:href="#s"></use>', '<feImage href="#s"></feImage>',
    '<a href="https://example.com/in-svg"><text>t</text></a>',
    '<animate attributeName="opacity" values="0;1" from="0" to="1" by="0.5"></animate>',
    '<set attributeName="fill" to="#abc"></set>', '<set attributeName="fill" to="url(#g) red"></set>',
    '<set attributeName="fill" to="url(var(--x))"></set>', '<set attributeName="fill" to="url(var(--x, #abc)) red"></set>',
    '<set attributeName="href" to="beside.svg"></set>', '<set attributeName="href" to="data:image/png;base64,AAAA"></set>',
    '<animateTransform attributeName="transform" values="0 0 0;360 0 0"></animateTransform>',
  ];
  const html = [
    ...kept.map((attribute) => `<svg><path ${attribute}></path></svg>`),
    ...elements.map(svg),
    '<img src="vscode-webview://abc/pic.png" srcset="vscode-webview://abc/pic.png 1x, vscode-webview://abc/pic.png 2x" alt="p">',
    '<picture><source srcset="data:image/png;base64,AAAA 1x,data:image/png;base64,BBBB 2x"></picture>',
    '<video src="data:video/mp4;base64,AAAA" poster="data:image/png;base64,AAAA"></video>',
    '<p><a data-sphinx-preview-navigation="http://example.com/a">h</a> <a data-sphinx-preview-navigation="mailto:a@b.c">m</a> '
    + '<a data-sphinx-preview-navigation="#part">p</a></p>',
    '<p aria-label="url(https://x.test/a)" title="url(https://x.test/b)">url(https://x.test/c)</p>'
    + '<img src="data:image/png;base64,AAAA" alt="url(https://x.test/d)">',
  ].join("");
  const body = bodyOf(build(html).html);
  const count = (pattern: RegExp): number => body.match(pattern)?.length ?? 0;
  assert.equal(count(/ (?:fill|stroke|clip-path|mask|filter|marker-end|cursor)="url\(/gu), 7, body);
  assert.equal(count(/ style="/gu), 5);
  assert.equal(count(/<(?:image|use|feImage) (?:xlink:)?href="(?:#s|data:image\/png;base64,AAAA)"/gu), 5);
  assert.match(body, /<a href="https:\/\/example\.com\/in-svg">/u);
  assert.match(body, /values="0;1" from="0" to="1" by="0\.5"/u);
  assert.match(body, /to="#abc"/u);
  assert.match(body, /to="url\(#g\) red"/u);
  assert.match(body, /to="beside\.svg"/u);
  assert.match(body, /to="url\(var\(--x\)\)"/u);
  assert.match(body, /to="url\(var\(--x, #abc\)\) red"/u);
  assert.match(body, /to="data:image\/png;base64,AAAA"/u);
  assert.match(body, /values="0 0 0;360 0 0"/u);
  assert.match(body, /src="data:image\/png;base64,AAAA" srcset="data:image\/png;base64,AAAA 1x, data:image\/png;base64,AAAA 2x"/u);
  assert.match(body, /srcset="data:image\/png;base64,AAAA 1x,data:image\/png;base64,BBBB 2x"/u);
  assert.match(body, /<video src="data:video\/mp4;base64,AAAA" poster="data:image\/png;base64,AAAA">/u);
  assert.match(body, /<a href="http:\/\/example\.com\/a">h<\/a> <a href="mailto:a@b\.c">m<\/a> <a href="#part">p<\/a>/u);
  assert.match(body, /aria-label="url\(https:\/\/x\.test\/a\)" title="url\(https:\/\/x\.test\/b\)">url\(https:\/\/x\.test\/c\)/u);
  assert.match(body, /alt="url\(https:\/\/x\.test\/d\)"/u);
});

/** A value of 200,000 characters made of `piece`, between `head` and `tail`. */
const long = (piece: string, head = "", tail = ""): string =>
  `${head}${piece.repeat(Math.ceil(200_000 / piece.length))}${tail}`;

/** Hostile values of the guard, by the attribute that holds them. */
const HOSTILE_VALUES: ReadonlyArray<readonly [what: string, attribute: string, value: string]> = [
  ["unclosed url(", "style", long("url(")],
  ["unclosed url( of a long address", "style", long("a", "url(#")],
  ["unclosed string in url(", "style", long("a", 'url("#')],
  ["unclosed quoted url(", "style", long('url("a\n')],
  ["unclosed comment", "style", long("/*", "url(#a) ")],
  ["many comments", "style", long("/**/")],
  ["long run of spaces", "style", long(" ", "url(", "x")],
  ["long run of spaces before a bad url", "style", long(" ", "url(a", "b)")],
  ["long run of backslashes", "style", long("\\")],
  ["long name of escapes", "style", long("\\75 ")],
  ["nested image-set(", "style", long("image-set(")],
  ["nested parentheses", "style", long("(")],
  ["many local references", "fill", long("url(#a) ")],
  ["long srcset", "srcset", long("data:,a 1x, ")],
  ["srcset of commas", "srcset", long(",", "data:,a ")],
  ["srcset with an open parenthesis", "srcset", long("(", "data:,a ")],
  ["long values list", "values", long("0;")],
  ["long run of spaces in values", "values", long(" ", "a", "b;1")],
  ["values of unclosed url(", "values", long("url(;")],
  ["long run of functions inside image-set(", "style", long("calc(1) ", "image-set(")],
  ["unreadable url( in an animation value", "to", long("a ", "url(var(x) ")],
  ["comment marks after an unreadable url(", "to", long("*/*", "url(a b) ")],
  ["escapes after an unreadable url(", "to", long("\\2f ", "url(a b) a")],
];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
for (const [what, attribute, value] of HOSTILE_VALUES) {
  test(`the guard reads a hostile value in linear time: ${what}`, () => {
    const content = `<svg><path ${attribute}="${value.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;")}"></path></svg>`;
    within(3_000, () => build(content), what);
  });
}
