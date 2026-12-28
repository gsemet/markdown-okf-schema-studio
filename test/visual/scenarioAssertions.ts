/**
 * The shared parts of the screenshot scenarios (`scenarios.ts`): the content assertions, page
 * messages, viewports and the first-element gap scenarios the definitions use.
 */

import type { ContentAssertion, Scenario } from "./scenarios";

/** A scenario as written below: id (legacy) and group are resolved through `scenarioIds.ts`. */
export type ScenarioDefinition = Omit<Scenario, "group" | "legacyId" | "locks">;

/** P9 B4 assertion lists (see the scenarios at the end of SCENARIO_DEFINITIONS). */
export const MAIN = "#sphinx-myst-preview-content";

export const CJK_RTL_ASSERTIONS: ContentAssertion[] = [
  { message: "the CJK, bidirectional and unbroken-string paragraphs are rendered", selector: `${MAIN} p`, count: 7 },
  { message: "the CJK text is present", selector: MAIN, text: "日本語の段落です" },
  { message: "the Chinese and Korean paragraphs wrap inside the pane", selector: `${MAIN} p:nth-of-type(-n+3)`, insidePane: true },
  {
    message: "the Hebrew and Arabic paragraphs are right-aligned (their text ends at the right edge of the column)",
    selector: MAIN,
    expr: "(() => { const rtl = [...document.querySelectorAll('#sphinx-myst-preview-content p')].filter(p => /[\\u0590-\\u06FF]/.test(p.textContent)); if (rtl.length !== 2) return false; return rtl.every(p => { const range = document.createRange(); range.selectNodeContents(p); const right = Math.max(...[...range.getClientRects()].map(box => box.right)); return p.getBoundingClientRect().right - right < 4; }); })()",
  },
  {
    message: "every paragraph and heading carries dir=auto, and the Hebrew and Arabic paragraphs resolve to right-to-left",
    selector: MAIN,
    expr: "(() => { const blocks = [...document.querySelectorAll('#sphinx-myst-preview-content p, #sphinx-myst-preview-content h1, #sphinx-myst-preview-content h2')]; if (!blocks.every(b => b.getAttribute('dir') === 'auto')) return false; const rtl = blocks.filter(b => /[\\u0590-\\u06FF]/.test(b.textContent)); return rtl.length === 2 && rtl.every(b => getComputedStyle(b).direction === 'rtl'); })()",
  },
  {
    message: "the CJK and Latin paragraphs stay left-to-right and start at the left edge of the column",
    selector: MAIN,
    expr: "(() => { const main = document.querySelector('#sphinx-myst-preview-content'); const ltr = [...main.querySelectorAll('p')].filter(p => !/[\\u0590-\\u06FF]/.test(p.textContent)); return ltr.length === 5 && ltr.every(p => getComputedStyle(p).direction === 'ltr' && getComputedStyle(p).textAlign !== 'right' && getComputedStyle(p).textAlign !== 'end'); })()",
  },
  { message: "the page does not scroll horizontally", selector: MAIN, expr: "document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth" },
  { message: "the unbroken word and the long URL wrap inside their paragraphs", selector: `${MAIN} p:nth-of-type(n+6)`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p:nth-of-type(n+6)')].every(p => p.scrollWidth <= p.clientWidth + 1)" },
  { message: "the long URL link stays inside the pane", selector: `${MAIN} p:nth-of-type(7) a`, insidePane: true },
];

export const COMMENT_LIST_ASSERTIONS: ContentAssertion[] = [
  { message: "every comment shows as a chip (two gray, one TODO), none as a <!-- label", selector: ".okf-comment > .okf-chip", count: 3, notText: "<!--" },
  { message: "the gray comment chips are labelled comment", selector: ".okf-comment[data-okf-comment-kind='comment'] > .okf-chip", count: 2, text: "comment comment" },
  { message: "the TODO comment is a green TODO chip", selector: ".okf-comment[data-okf-comment-kind='todo'] > .okf-chip--todo", count: 1, text: "TODO" },
  { message: "the list keeps its four items", selector: "ul > li", count: 4 },
  { message: "the toolbar offers the Comments button", selector: "[data-sphinx-preview-comments-toggle]", count: 1, visible: true },
];

export const LONG_WORDS_ASSERTIONS: ContentAssertion[] = [
  { message: "the long words, URLs, list and quote are rendered", selector: `${MAIN} p, ${MAIN} li, ${MAIN} blockquote`, min: 7 },
  { message: "the page does not scroll horizontally", selector: MAIN, expr: "document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth" },
  { message: "no paragraph, list item or quote is wider than its box", selector: MAIN, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p, #sphinx-myst-preview-content li, #sphinx-myst-preview-content blockquote')].every(e => e.scrollWidth <= e.clientWidth + 1)" },
  { message: "the links stay inside the pane", selector: `${MAIN} a`, min: 3, insidePane: true },
  { message: "the text after them continues", selector: `${MAIN} > p`, text: "continues normally" },
];

const KEYS = `${MAIN} [data-okf-properties] tbody th .okf-name-text`;

export const FRONTMATTER_LONG_KEYS_ASSERTIONS: ContentAssertion[] = [
  { message: "the four keys are rendered", selector: KEYS, count: 4 },
  { message: "every key sits on one line", selector: KEYS, expr: `[...document.querySelectorAll('${KEYS}')].every(e => e.getClientRects().length === 1 && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 2)` },
  { message: "the short keys are shown whole", selector: KEYS, expr: `[...document.querySelectorAll('${KEYS}')].slice(0, 3).every(e => e.scrollWidth <= e.clientWidth)` },
  { message: "the key column is at most 40% of the table", selector: `${MAIN} [data-okf-properties] table`, expr: "(() => { const table = document.querySelector('#sphinx-myst-preview-content [data-okf-properties] table'); const th = table.querySelector('tbody th'); return th.getBoundingClientRect().width <= table.getBoundingClientRect().width * 0.4 + 1; })()" },
  { message: "the value column takes the rest and wraps", selector: `${MAIN} [data-okf-properties] tbody td`, expr: "(() => { const table = document.querySelector('#sphinx-myst-preview-content [data-okf-properties] table'); const td = table.querySelector('tbody td'); return td.getBoundingClientRect().width > table.getBoundingClientRect().width * 0.5; })()" },
  { message: "the longest key is cut with an ellipsis and keeps its full name as tooltip", selector: KEYS, expr: `(() => { const e = [...document.querySelectorAll('${KEYS}')].pop(); return getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth && e.title === e.textContent; })()` },
];

const KEY_TABLE = `'#sphinx-myst-preview-content [data-okf-properties] table'`;
/** Width of the text of `e` on one line, whatever the box around it does. */
const TEXT_WIDTH = "(e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width; }";

/** Long values (a long description, a nested block of code) must not starve the key column (CR 109, round 2). */
export const FRONTMATTER_SKILL_ASSERTIONS = (keys: number): ContentAssertion[] => [
  { message: `the ${keys} keys are rendered`, selector: KEYS, count: keys },
  { message: "every key cell is as wide as its key text and holds it on one line", selector: KEYS, expr: `(() => { const width = ${TEXT_WIDTH}; return [...document.querySelectorAll('${KEYS}')].every(e => { const th = e.closest('th'); const pad = parseFloat(getComputedStyle(th).paddingLeft) + parseFloat(getComputedStyle(th).paddingRight); return th.getBoundingClientRect().width >= width(e) + pad - 1 && e.getClientRects().length === 1 && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 2; }); })()` },
  { message: "the header label Names stays on one line", selector: `${MAIN} [data-okf-properties] thead th:first-child`, expr: `(() => { const th = document.querySelector('#sphinx-myst-preview-content [data-okf-properties] thead th'); return th.getBoundingClientRect().height < parseFloat(getComputedStyle(th).fontSize) * 3 && th.scrollWidth <= th.clientWidth + 1; })()` },
  { message: "the key column is at most 40% of the table", selector: `${MAIN} [data-okf-properties] table`, expr: `(() => { const t = document.querySelector(${KEY_TABLE}); return t.querySelector('tbody th').getBoundingClientRect().width <= t.getBoundingClientRect().width * 0.4 + 1; })()` },
  { message: "the value column takes the rest of the table", selector: `${MAIN} [data-okf-properties] tbody td`, expr: `(() => { const t = document.querySelector(${KEY_TABLE}); return t.querySelector('tbody td').getBoundingClientRect().width > t.getBoundingClientRect().width * 0.6; })()` },
  { message: "the table stays inside the pane", selector: `${MAIN} [data-okf-properties] table`, insidePane: true },
];

export const CODE_BLOCK_CAPTION_ASSERTIONS: ContentAssertion[] = [
  { message: "the two captioned code blocks and the plain fence are rendered", selector: `${MAIN} pre`, count: 3 },
  { message: "each caption is a title bar of its own code figure", selector: `${MAIN} figure > figcaption`, count: 2 },
  { message: "the plain fence keeps its left-aligned code", selector: `${MAIN} > pre`, count: 1, expr: "['left', 'start'].includes(getComputedStyle(document.querySelector('#sphinx-myst-preview-content > pre')).textAlign)" },
  { message: "the code of a captioned block is left-aligned, not centred", selector: `${MAIN} figure > pre`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content figure > pre')].every(e => ['left', 'start'].includes(getComputedStyle(e).textAlign) && ['left', 'start'].includes(getComputedStyle(e.querySelector('.myst-code-line, code')).textAlign))" },
  { message: "the caption text is left-aligned and upright", selector: `${MAIN} figure > figcaption`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content figure > figcaption')].every(e => ['left', 'start'].includes(getComputedStyle(e).textAlign) && getComputedStyle(e).fontStyle === 'normal')" },
  { message: "the caption sits above its code and has the same left edge and width", selector: `${MAIN} figure > figcaption`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content figure')].every(f => { const c = f.querySelector(':scope > figcaption').getBoundingClientRect(); const p = f.querySelector(':scope > pre').getBoundingClientRect(); return c.bottom <= p.top + 1.5 && Math.abs(c.left - p.left) < 1 && Math.abs(c.right - p.right) < 1; })" },
  { message: "the caption and the code join with a square top edge on the code and rounded top corners on the bar", selector: `${MAIN} figure > pre`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content figure')].every(f => { const c = getComputedStyle(f.querySelector(':scope > figcaption')); const p = getComputedStyle(f.querySelector(':scope > pre')); return p.borderTopLeftRadius === '0px' && p.borderTopRightRadius === '0px' && c.borderTopLeftRadius === '4px' && c.borderBottomLeftRadius === '0px'; })" },
  { message: "the numbered block keeps its line numbers and its emphasized line", selector: `${MAIN} figure .myst-code-line[data-line-number]`, min: 6 },
  { message: "the emphasized line is still marked", selector: `${MAIN} figure .myst-code-line-emphasized`, count: 1 },
  { message: "the caption text is present", selector: `${MAIN} figure > figcaption`, text: "src/export.py" },
];

export const MISSING_IMAGE_ASSERTIONS: ContentAssertion[] = [
  { message: "both image elements stay in the page", selector: `${MAIN} img`, count: 2 },
  { message: "the images keep their alt text", selector: `${MAIN} img`, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content img')].map(i => i.alt).join('|') === 'Diagram of the missing depot loop|Second missing picture'" },
  {
    message: "the paragraph after a missing image follows it in the document order",
    selector: `${MAIN} p`,
    expr: "(() => { const texts = [...document.querySelectorAll('#sphinx-myst-preview-content p')].map(p => p.textContent); return texts.findIndex(t => t.includes('Before the image')) < texts.findIndex(t => t.includes('After the image')); })()",
  },
  { message: "the images do not leave the pane", selector: `${MAIN} img`, insidePane: true },
];

export const HUGE_DOCUMENT_ASSERTIONS: ContentAssertion[] = [
  { message: "all 336 sections are rendered", selector: `${MAIN} h2`, count: 336 },
  { message: "the last paragraph is visible after scrolling to the end", selector: `${MAIN} p:last-of-type`, text: "End of the huge document", visible: true },
  {
    message: "the last paragraph lies inside the viewport above its bottom padding",
    selector: `${MAIN} p:last-of-type`,
    expr: "(() => { const box = [...document.querySelectorAll('#sphinx-myst-preview-content p')].pop().getBoundingClientRect(); return box.top >= 0 && box.bottom <= window.innerHeight - 20; })()",
  },
];

export const GFM_GALLERY_ASSERTIONS: ContentAssertion[] = [
  // @tests_req SwRS-MDOKFSTUDIO-GFM-015#S1
  { message: "five alerts with their type titles", selector: `${MAIN} aside.admonition`, count: 5, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content aside.admonition > .admonition-title')].map(t => t.textContent.trim()).join(',') === 'Note,Tip,Important,Warning,Caution'" },
  {
    message: "the Caution alert is red like the danger colour and differs from the Warning amber",
    selector: `${MAIN} aside.admonition.caution`,
    count: 1,
    expr: "(() => { const q = (s) => getComputedStyle(document.querySelector('#sphinx-myst-preview-content aside.admonition.' + s + ' > .admonition-title')).color; const probe = document.createElement('span'); probe.style.color = 'var(--studio-charts-red)'; document.body.append(probe); const red = getComputedStyle(probe).color; probe.remove(); return q('caution') === red && q('caution') !== q('warning'); })()",
  },
  // @tests_req SwRS-MDOKFSTUDIO-GFM-014#S1
  { message: "strikethrough text", selector: `${MAIN} del`, count: 1, text: "struck text" },
  // @tests_req SwRS-MDOKFSTUDIO-GFM-019#S1
  { message: "two footnote references and their texts", selector: `${MAIN} a[data-footnote-ref]`, count: 2, expr: "document.querySelector('#sphinx-myst-preview-content section.footnotes').textContent.includes('Second footnote text.')" },
  { message: "three task list checkboxes, one checked", selector: `${MAIN} input.myst-checkbox`, count: 3, expr: "document.querySelectorAll('#sphinx-myst-preview-content input.myst-checkbox:checked').length === 1" },
  // @tests_req SwRS-MDOKFSTUDIO-GFM-020#S1
  {
    message: "the table honours column alignment, on its header cell and every body cell",
    selector: `${MAIN} table:not(.myst-raw-html-table table) th:nth-child(3)`,
    css: { textAlign: "right" },
    expr: "(() => { const cells = [...document.querySelector('#sphinx-myst-preview-content table:not(.myst-raw-html-table table)').querySelectorAll('tbody td:nth-child(3)')]; return cells.length === 2 && cells.every((cell) => getComputedStyle(cell).textAlign === 'right'); })()",
  },
  // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-073#S1
  {
    message: "every cell of the table keeps a computed minimum width of 5em",
    selector: `${MAIN} table:not(.myst-raw-html-table table) :where(th, td)`,
    min: 1,
    expr: "[...document.querySelectorAll('#sphinx-myst-preview-content table:not(.myst-raw-html-table table) :where(th, td)')].every((cell) => { const style = getComputedStyle(cell); return Math.abs(parseFloat(style.minWidth) - 5 * parseFloat(style.fontSize)) < 0.5; })",
  },
  { message: "the raw HTML table is rendered", selector: `${MAIN} .myst-raw-html-table`, count: 1, text: "cell two" },
  { message: "the raw details block is rendered", selector: `${MAIN} details`, count: 1, text: "Raw details" },
  // @tests_req SwRS-MDOKFSTUDIO-GFM-013#S1
  { message: "the autolink is a link", selector: `${MAIN} a[data-sphinx-preview-navigation='https://example.com/gfm']`, count: 1 },
];

export const GRID_ASSERTIONS = (columns: number): ContentAssertion[] => [
  { message: "the outer grid has four items: item, linked card, plain card and nested-grid card", selector: `${MAIN} > .myst-grid > .myst-grid-row > .myst-grid-item`, count: 4 },
  { message: `the outer grid shows ${columns} column(s) at this pane width`, selector: `${MAIN} .myst-grid-row.myst-grid-md-2`, expr: `getComputedStyle(document.querySelector('#sphinx-myst-preview-content .myst-grid-row.myst-grid-md-2')).gridTemplateColumns.split(' ').length === ${columns}` },
  { message: "the linked card has header, body, footer and a link to its target", selector: `${MAIN} .myst-grid-card .myst-grid-card-link[data-sphinx-preview-navigation='targets/alpha.md']`, count: 1, text: "Linked card", expr: "(() => { const c = document.querySelector('#sphinx-myst-preview-content .myst-grid-card'); return ['header', 'body', 'footer'].every((p) => c.querySelector('.myst-grid-card-' + p)); })()" },
  { message: "the card text is readable (non-transparent text colour on the card)", selector: `${MAIN} .myst-grid-card-body`, visible: true },
  { message: "the nested grid shows two inner items", selector: `${MAIN} .myst-grid .myst-grid .myst-grid-item`, count: 2 },
  { message: "no grid part leaves the pane", selector: `${MAIN} .myst-grid-card`, insidePane: true },
  { message: "the text after the grid renders", selector: `${MAIN} p`, text: "Text after the grid renders normally." },
];

export const TOCTREE_ASSERTIONS: ContentAssertion[] = [
  { message: "two captions render as headings", selector: `${MAIN} .myst-toctree-caption[role='heading']`, count: 2 },
  { message: "the first tree links the target H1 and the explicit title", selector: `${MAIN} .myst-toctree-link[data-sphinx-preview-navigation='targets/alpha.md']`, min: 1, text: "Alpha target" },
  { message: "the explicit title wins over the target H1", selector: `${MAIN} .myst-toctree-link[data-sphinx-preview-navigation='targets/beta.md']`, min: 1, text: "Custom title" },
  { message: "the missing target shows as a warning entry without a link", selector: `${MAIN} .myst-toctree-missing`, count: 1, text: "targets/missing-chapter", visible: true },
  { message: "the glob lists the two documents of the folder", selector: `${MAIN} .myst-toctree:nth-of-type(2) .myst-toctree-link`, count: 2 },
  { message: "the hidden tree shows nothing", selector: `${MAIN} .myst-toctree-hidden`, count: 1, expr: "getComputedStyle(document.querySelector('#sphinx-myst-preview-content .myst-toctree-hidden')).display === 'none'" },
  { message: "the text after the trees renders", selector: `${MAIN} p`, text: "Text after the trees renders normally." },
];

export const LIST_TABLE_ASSERTIONS: ContentAssertion[] = [
  { message: "the pipe table and the two list-tables are three tables", selector: `${MAIN} table`, count: 3 },
  { message: "the list-table title is the caption of its figure", selector: `${MAIN} figure figcaption`, count: 1, text: "Fruit prices" },
  { message: "the list-table header cells look like the pipe table's", selector: `${MAIN} figure:has(figcaption) table th`, count: 2, css: { fontWeight: "600" } },
  { message: "the list-table keeps one header row and two body rows", selector: `${MAIN} figure:has(figcaption) table`, count: 1, expr: "(() => { const t = document.querySelector('#sphinx-myst-preview-content figure:has(figcaption) table'); return t.querySelectorAll('thead tr').length === 1 && t.querySelectorAll('tbody tr').length === 2; })()" },
  { message: "the list-table cell shows its inline Markdown", selector: `${MAIN} figure:has(figcaption) table td strong`, count: 1, text: "kilo" },
  { message: "the cell paragraph adds no space above or below the text", selector: `${MAIN} figure:has(figcaption) table td > p`, min: 1, css: { marginTop: "0px", marginBottom: "0px" } },
  { message: ":widths: gives the first column a quarter of the table", selector: `${MAIN} figure:has(figcaption) table col`, count: 2, expr: "(() => { const t = document.querySelector('#sphinx-myst-preview-content figure:has(figcaption) table'); const ratio = t.querySelector('th:nth-child(1)').getBoundingClientRect().width / t.getBoundingClientRect().width; return ratio > 0.2 && ratio < 0.3; })()" },
  { message: "the second list-table has two header rows", selector: `${MAIN} table`, min: 3, expr: "(() => { const tables = document.querySelectorAll('#sphinx-myst-preview-content table'); return tables[2].querySelectorAll('thead tr').length === 2 && tables[2].querySelectorAll('tbody tr').length === 2; })()" },
  { message: "every table is inside the pane", selector: `${MAIN} table`, insidePane: true },
];

export const MYST_GALLERY_ASSERTIONS: ContentAssertion[] = [
  { message: "a reference links to its label", selector: `${MAIN} a[data-sphinx-preview-navigation='#gallery-target']`, count: 1, text: "Labels and references" },
  { message: "the dropdown is a closed details block with its summary", selector: `${MAIN} details`, count: 1, text: "Read more", expr: "document.querySelector('#sphinx-myst-preview-content details').open === false" },
  { message: "the closed dropdown shows a state chevron at the right of its title", selector: `${MAIN} details > summary`, count: 1, expr: "(() => { const s = document.querySelector('#sphinx-myst-preview-content details > summary'); const after = getComputedStyle(s, '::after'); const chevron = s.getBoundingClientRect(); return s.parentElement.open === false && after.content !== 'none' && after.content !== 'normal' && after.transform !== 'none' && getComputedStyle(s).listStyleType === 'none' && parseFloat(after.marginLeft) > 0 && chevron.width > 0; })()" },
  { message: "the definition list has two terms", selector: `${MAIN} dl dt`, count: 2 },
  { message: "subscript and superscript", selector: `${MAIN} sub, ${MAIN} sup:not(.footnote-ref):not([data-footnote-ref])`, min: 2 },
  { message: "the kbd role", selector: `${MAIN} kbd`, count: 1, text: "Ctrl+S" },
  { message: "the abbreviation keeps its expansion", selector: `${MAIN} abbr`, count: 1, attr: { name: "title", value: "Heart Rate" } },
  { message: "the footnote text", selector: `${MAIN} section.footnotes`, text: "The MyST footnote text." },
  { message: "the inline math is typeset", selector: `${MAIN} .katex`, min: 1 },
];

/** The source panels `selector` matches stay in the page and none is displayed: their figures rendered. */
const hiddenSource = (selector: string, count: number, text: string): ContentAssertion => ({
  message: "the source disclosure is present and not shown", selector, count, text,
  expr: `[...document.querySelectorAll('${selector}')].every((source) => getComputedStyle(source).display === 'none')`,
});

/** The source panel `selector` matches is on the page, closed: its figure failed to render. */
export const shownSource = (selector: string, text: string): ContentAssertion => ({
  message: "the source disclosure is shown, closed", selector, count: 1, visible: true, text,
  expr: `document.querySelector('${selector}').open === false`,
});

export const MERMAID_ERROR_ASSERTIONS: ContentAssertion[] = [
  { message: "exactly one visible error message replaces the picture", selector: ".myst-mermaid-error", count: 1, visible: true, text: "Unable to render Mermaid diagram" },
  { message: "the error holds one closed details block with the parser message", selector: ".myst-mermaid-error details.myst-mermaid-error-details", count: 1, expr: "(() => { const d = document.querySelector('.myst-mermaid-error details'); return d.open === false && d.querySelector('pre').textContent.trim().length > 0; })()" },
  { message: "no rendered picture", selector: "img.myst-mermaid-image", count: 0 },
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S1
  shownSource("details.myst-mermaid-source", "flowchart TD"),
  { message: "the text after the diagram continues", selector: `${MAIN} > p`, text: "continues normally" },
];

/** The decoded SVG text of the first built-in PlantUML picture (an expression for `expr`). */
export const FIRST_PLANTUML_SVG = "decodeURIComponent(document.querySelector('img.myst-plantuml-image').getAttribute('src').split(',').slice(1).join(','))";

export function plantUmlBuiltinAssertions(dark: boolean): ContentAssertion[] {
  return [
    { message: "both diagrams are rendered by the built-in engine", selector: '.myst-plantuml-diagram[data-plantuml-engine="builtin"][data-render-state="rendered"]', count: 2 },
    { message: "each diagram is one visible picture", selector: "img.myst-plantuml-image", count: 2, visible: true, insidePane: true },
    { message: "no error message", selector: ".myst-plantuml-error", count: 0 },
    { message: `the engine drew the ${dark ? "dark" : "light"} variant`, selector: ".myst-plantuml-diagram", attr: { name: "data-plantuml-dark", value: String(dark) } },
    { message: "the picture holds the diagram labels", selector: "img.myst-plantuml-image", expr: `${FIRST_PLANTUML_SVG}.includes('>Alice<')` },
    { message: `the labels are ${dark ? "light on the dark" : "dark on the light"} page`, selector: "img.myst-plantuml-image", expr: `/<text[^>]*fill="${dark ? "#FFFFFF" : "#000000"}"[^>]*>Alice</.test(${FIRST_PLANTUML_SVG})` },
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S4
    hiddenSource("details.myst-plantuml-source", 2, "Alice -> Bob"),
    { message: "nothing is fetched from the network", selector: MAIN, expr: "performance.getEntriesByType('resource').every((entry) => entry.name.startsWith('file:'))" },
    { message: "the text after the diagrams continues", selector: `${MAIN} > p`, text: "continues normally" },
  ];
}

export const PLANTUML_THEME_SPRITE_ASSERTIONS: ContentAssertion[] = [
  { message: "the diagram is rendered by the built-in engine", selector: '.myst-plantuml-diagram[data-plantuml-engine="builtin"][data-render-state="rendered"]', count: 1 },
  { message: "no error message", selector: ".myst-plantuml-error", count: 0 },
  { message: "the class diagram is drawn with the Smetana layout", selector: "img.myst-plantuml-image", expr: `${FIRST_PLANTUML_SVG}.includes('>ThemedOrder<') && ${FIRST_PLANTUML_SVG}.includes('>ThemedItem<')` },
  { message: "the bundled theme colours the picture", selector: "img.myst-plantuml-image", expr: `${FIRST_PLANTUML_SVG}.includes('fill="#2FA4E7"')` },
  { message: "the OpenIconic sprite is drawn as a path before its label", selector: "img.myst-plantuml-image", expr: `/<path d="M[^"]+"[^>]*\\/><text[^>]*> favourite</.test(${FIRST_PLANTUML_SVG})` },
  { message: "nothing is fetched from the network", selector: MAIN, expr: "performance.getEntriesByType('resource').every((entry) => entry.name.startsWith('file:'))" },
  { message: "the text after the diagram continues", selector: `${MAIN} > p`, text: "continues normally" },
];

export const PLANTUML_UNSUPPORTED_ASSERTIONS: ContentAssertion[] = [
  { message: "the diagram is refused by the built-in engine, not drawn", selector: '.myst-plantuml-diagram[data-plantuml-engine="builtin"][data-render-state="unavailable"]', count: 1 },
  { message: "one visible message names the standard-library include and its line", selector: ".myst-plantuml-error", count: 1, visible: true, text: "!include <C4/C4_Context> (line 2)" },
  { message: "the message hints at the useJar setting", selector: ".myst-plantuml-error", text: "markdownOkfSchemaStudio.plantuml.useJar" },
  { message: "no picture, not even the engine error picture", selector: "img.myst-plantuml-image", count: 0 },
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S1
  shownSource("details.myst-plantuml-source", "!include <C4/C4_Context>"),
  { message: "the host is never asked for a file", selector: MAIN, expr: "!window.visualMessages.some((message) => message.type === 'previewPlantUmlInclude')" },
  { message: "nothing is fetched from the network", selector: MAIN, expr: "performance.getEntriesByType('resource').every((entry) => entry.name.startsWith('file:'))" },
  { message: "the text after the diagram continues", selector: `${MAIN} > p`, text: "continues normally" },
];

/** The decoded SVG text of the built-in PlantUML picture number `index` (an expression for `expr`). */
export function plantUmlSvg(index: number): string {
  return `decodeURIComponent(document.querySelectorAll('img.myst-plantuml-image')[${index}].getAttribute('src').split(',').slice(1).join(','))`;
}

export const NO_NETWORK: ContentAssertion = { message: "nothing is fetched from the network", selector: MAIN, expr: "performance.getEntriesByType('resource').every((entry) => entry.name.startsWith('file:'))" };

export function plantUmlFileAssertions(dark: boolean): ContentAssertion[] {
  return [
    { message: "both diagram files are rendered by the built-in engine", selector: '.myst-plantuml-diagram[data-plantuml-engine="builtin"][data-render-state="rendered"]', count: 2 },
    { message: "the {uml} diagram names its file", selector: '.myst-plantuml-diagram[data-plantuml-file="plantuml/sequence.puml"]', count: 1 },
    { message: "the {plantuml} directive without a body names its file", selector: '.myst-plantuml-diagram[data-plantuml-file="plantuml/classes.puml"]', count: 1 },
    { message: "each diagram is one visible picture", selector: "img.myst-plantuml-image", count: 2, visible: true, insidePane: true },
    { message: "no error message", selector: ".myst-plantuml-error", count: 0 },
    { message: `the engine drew the ${dark ? "dark" : "light"} variant`, selector: ".myst-plantuml-diagram", attr: { name: "data-plantuml-dark", value: String(dark) } },
    { message: "the first picture is the sequence read from the file", selector: "img.myst-plantuml-image", expr: `${plantUmlSvg(0)}.includes('read from sequence.puml')` },
    { message: "the second picture is the class diagram read from the file", selector: "img.myst-plantuml-image", expr: `${plantUmlSvg(1)}.includes('DiagramFile')` },
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S1
    hiddenSource("details.myst-plantuml-source", 2, "read from sequence.puml"),
    { message: "the diagram files have no include to ask the host for", selector: MAIN, expr: "!window.visualMessages.some((message) => message.type === 'previewPlantUmlInclude')" },
    NO_NETWORK,
    { message: "the text after the diagrams continues", selector: `${MAIN} > p`, text: "continues normally" },
  ];
}

export function plantUmlIncludeAssertions(dark: boolean): ContentAssertion[] {
  const requests = "window.visualMessages.filter((message) => message.type === 'previewPlantUmlInclude')";
  return [
    { message: "the diagram is rendered by the built-in engine", selector: '.myst-plantuml-diagram[data-plantuml-engine="builtin"][data-render-state="rendered"]', count: 1 },
    { message: "the diagram is marked as reading local files", selector: '.myst-plantuml-diagram[data-plantuml-includes="true"]', count: 1 },
    { message: "one visible picture", selector: "img.myst-plantuml-image", count: 1, visible: true, insidePane: true },
    { message: "no error message", selector: ".myst-plantuml-error", count: 0 },
    { message: `the engine drew the ${dark ? "dark" : "light"} variant`, selector: ".myst-plantuml-diagram", attr: { name: "data-plantuml-dark", value: String(dark) } },
    { message: "the picture holds the participant of the nested include", selector: "img.myst-plantuml-image", expr: `${plantUmlSvg(0)}.includes('Included Carol')` },
    { message: "the page asked the host for the include, then for the nested one next to it", selector: MAIN, expr: `${requests}.length === 2 && ${requests}[0].path === 'plantuml/styles/common.puml' && ${requests}[0].from === null && ${requests}[1].path === 'participants.puml' && ${requests}[1].from.endsWith('/plantuml/styles/common.puml')` },
    { message: "the include requests carry the document context and an edit id", selector: MAIN, expr: `${requests}.every((message) => message.documentId && message.requestId === 1 && /^plantuml-\\d+$/u.test(message.editId))` },
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-006#S4
    hiddenSource("details.myst-plantuml-source", 1, "!include plantuml/styles/common.puml"),
    NO_NETWORK,
    { message: "the text after the diagram continues", selector: `${MAIN} > p`, text: "continues normally" },
  ];
}

export const INVALID_YAML_ASSERTIONS: ContentAssertion[] = [
  { message: "the parse error is shown as an alert row", selector: "[data-okf-properties] tr.okf-error[role=alert], [data-okf-properties] .okf-error [role=alert]", count: 1, text: "Invalid frontmatter YAML" },
  { message: "the badge counts one error", selector: "[data-okf-badge]", count: 1, attr: { name: "data-okf-errors", value: "1" } },
  { message: "the body is still rendered", selector: `${MAIN} h1`, text: "Body after broken frontmatter" },
  { message: "the body paragraph is rendered", selector: `${MAIN} > p`, text: "still rendered below the parse error" },
];

export const STRICT_FIELD_ASSERTIONS: ContentAssertion[] = [
  { message: "the properties table is shown", selector: "[data-okf-properties]", count: 1 },
  { message: "the badge counts one warning", selector: "[data-okf-badge]", count: 1, attr: { name: "data-okf-warnings", value: "1" } },
  { message: "the undeclared field is listed", selector: "[data-okf-properties]", text: "bonus_field" },
];

const ISSUE_TABLE = `${MAIN} [data-okf-properties]`;
const fieldRow = (field: string): string => `${ISSUE_TABLE} tr[data-okf-field="${field}"]`;
/** The computed form of the colours of `STATUS_THEME_VARIABLES` (themes.ts), by the theme of the scenario. */
const STATUS_COLOURS = {
  light: { error: "rgb(248, 81, 73)", errorBackground: "rgb(242, 222, 222)", warning: "rgb(133, 95, 0)" },
  dark: { error: "rgb(248, 81, 73)", errorBackground: "rgb(90, 29, 29)", warning: "rgb(204, 167, 0)" },
} as const;

/** The colours are the VS Code theme's only in the preview mode that follows it. */
const FOLLOWS_HOST_THEME: ContentAssertion = {
  message: "the preview follows the VS Code theme", selector: "html", attr: { name: "data-sphinx-preview-theme-mode", value: "current" },
};

/** True in the page when the background of an element is the stylesheet's 14 % tint of `colour`. */
const tintedBackground = (selector: string, colour: string): string =>
  `(() => { const probe = document.createElement('div'); probe.style.backgroundColor = 'color-mix(in srgb, ${colour} 14%, transparent)'; document.body.append(probe); const tint = getComputedStyle(probe).backgroundColor; probe.remove(); return tint !== '' && tint !== 'rgba(0, 0, 0, 0)' && getComputedStyle(document.querySelector('${selector}')).backgroundColor === tint; })()`;

/** CR 513: fixture 98 with the strict setting on, one field with an error and one with a warning. */
export function fieldIssueRowAssertions(theme: keyof typeof STATUS_COLOURS): ContentAssertion[] {
  const { error, errorBackground, warning } = STATUS_COLOURS[theme];
  return [
    FOLLOWS_HOST_THEME,
    { message: "the badge counts one error", selector: "[data-okf-badge]", count: 1, attr: { name: "data-okf-errors", value: "1" } },
    { message: "the badge counts one warning", selector: "[data-okf-badge]", count: 1, attr: { name: "data-okf-warnings", value: "1" } },
    { message: "the value of the error field has a wavy underline in the theme's error colour", selector: `${fieldRow("status")}.okf-error > td.okf-error`, count: 1,
      css: { textDecorationLine: "underline", textDecorationStyle: "wavy", textDecorationColor: error } },
    { message: "the value of the warning field has a wavy underline in the theme's warning colour", selector: `${fieldRow("bonus_field")}.okf-warning > td.okf-warning`, count: 1,
      css: { textDecorationLine: "underline", textDecorationStyle: "wavy", textDecorationColor: warning } },
    { message: "the name of the error field takes the theme's error colour and error background", selector: `${fieldRow("status")} > th`, count: 1,
      css: { color: error, backgroundColor: errorBackground } },
    { message: "the name of the warning field takes the theme's warning colour on a tint of it", selector: `${fieldRow("bonus_field")} > th`, count: 1,
      css: { color: warning }, expr: tintedBackground(`${fieldRow("bonus_field")} > th`, warning) },
    { message: "each underline has the colour of the name in its row", selector: `${ISSUE_TABLE} tr[data-okf-field] > td.okf-error, ${ISSUE_TABLE} tr[data-okf-field] > td.okf-warning`, count: 2,
      expr: `[...document.querySelectorAll('${ISSUE_TABLE} tr[data-okf-field] > td.okf-error, ${ISSUE_TABLE} tr[data-okf-field] > td.okf-warning')].every((cell) => getComputedStyle(cell).textDecorationColor === getComputedStyle(cell.parentElement.querySelector(':scope > th')).color)` },
    { message: "the name of a valid field has no background", selector: `${fieldRow("title")} > th`, count: 1, css: { backgroundColor: "rgba(0, 0, 0, 0)" } },
    { message: "the value of a valid field is not underlined", selector: `${fieldRow("title")} > td[data-okf-value-cell]`, count: 1, css: { textDecorationLine: "none" } },
  ];
}

const SCHEMA_WARNING_ROW = `${ISSUE_TABLE} tr.okf-info-row.okf-warning`;

/** CR 513: fixture 99, whose schema cannot be parsed. */
export function schemaWarningRowAssertions(theme: keyof typeof STATUS_COLOURS): ContentAssertion[] {
  const { warning } = STATUS_COLOURS[theme];
  return [
    FOLLOWS_HOST_THEME,
    { message: "one warning row says that the schema could not be parsed", selector: SCHEMA_WARNING_ROW, count: 1,
      expr: `document.querySelector('${SCHEMA_WARNING_ROW}').textContent.replace(/^\\W+/, '').startsWith('Schema could not be parsed:')` },
    { message: "the badge counts one warning", selector: "[data-okf-badge]", count: 1, attr: { name: "data-okf-warnings", value: "1" } },
    { message: "the row takes the theme's warning colour on a tint of it", selector: `${SCHEMA_WARNING_ROW} th`, count: 1,
      css: { color: warning }, expr: tintedBackground(`${SCHEMA_WARNING_ROW} th`, warning) },
    { message: "the row spans every column of the table, is as wide as it and holds its message", selector: `${SCHEMA_WARNING_ROW} th`, count: 1,
      expr: `(() => { const cell = document.querySelector('${SCHEMA_WARNING_ROW} th'); const table = cell.closest('table'); const columns = [...table.querySelectorAll('thead th')].filter((header) => getComputedStyle(header).display !== 'none').length; return cell.colSpan === columns && Math.abs(cell.getBoundingClientRect().width - table.getBoundingClientRect().width) <= 2 && cell.scrollWidth <= cell.clientWidth + 1; })()` },
  ];
}

export const PROPERTIES_HIDDEN_ASSERTIONS: ContentAssertion[] = [
  { message: "no properties table", selector: "[data-okf-properties]", count: 0 },
  { message: "the heading still renders", selector: `${MAIN} h1`, text: "Frontmatter Rendering" },
  { message: "the heading is at the top of the preview", selector: MAIN, expr: "document.querySelector('#sphinx-myst-preview-content').textContent.trim().startsWith('Frontmatter Rendering')" },
  { message: "the raw YAML is not shown", selector: MAIN, notText: "Preview Team" },
];

/** P9 B5 assertion lists and mock-host messages (extension states). */
export const BARS = "[data-sphinx-preview-change-layer] > span";
export const NO_HORIZONTAL_SCROLL = "document.documentElement.scrollWidth <= window.innerWidth + 1";

/** Lines of the changed blocks of fixture 44-change-bar.md (heading, paragraph, nested bullet, bullet, number, quotation, table, code, admonition, image). */
export const CHANGE_BAR_LINES: ReadonlyArray<readonly [number, number]> = [[7, 7], [9, 9], [12, 12], [13, 13], [16, 16], [20, 20], [26, 28], [34, 36], [42, 44], [48, 48]];
export const INCOMING_CHANGES_MESSAGE = {
  data: { type: "previewIncomingChanges", enabled: true, ranges: CHANGE_BAR_LINES.map(([start, end]) => ({ start, end })) },
};
/** Three ranges that each cross several blocks: lines 7-13 (heading to bullets), 26-36 (table to code) and 48 (image). */
export const INCOMING_RANGES_MESSAGE = {
  data: { type: "previewIncomingChanges", enabled: true, ranges: [{ start: 7, end: 13 }, { start: 26, end: 36 }, { start: 48, end: 48 }] },
};

/** CR 090: the blocks of `54-readme-showcase` reported as changed since the last commit (intro, one card, admonition, figure). */
export const README_SHOWCASE_CHANGES_MESSAGE = {
  data: { type: "previewIncomingChanges", enabled: true, ranges: [{ start: 16, end: 17 }, { start: 28, end: 32 }, { start: 41, end: 47 }, { start: 49, end: 55 }] },
};

export const INCOMING_BARS_ASSERTIONS: ContentAssertion[] = [
  { message: "every block the ranges meet is marked and the blocks before them are not", selector: `${MAIN} [data-sphinx-preview-changed]`, min: 8,
    expr: "(() => { const marked = [...document.querySelectorAll('#sphinx-myst-preview-content [data-sphinx-preview-changed]')]; const first = document.querySelector('#sphinx-myst-preview-content p'); return marked.every(e => e.getBoundingClientRect().top > first.getBoundingClientRect().bottom) && !first.hasAttribute('data-sphinx-preview-changed') && !document.querySelector('#sphinx-myst-preview-content h2').hasAttribute('data-sphinx-preview-changed'); })()" },
  { message: "one bar is drawn per marked block, 3 px wide with square ends and the added-line green", selector: BARS, min: 8,
    css: { width: "3px", borderTopLeftRadius: "0px", borderBottomRightRadius: "0px", backgroundColor: "rgb(46, 160, 67)" } },
  {
    message: "every bar sits in one column at the left margin of the page, whatever the indentation of its block",
    selector: BARS,
    expr: "(() => { const lefts = [...document.querySelectorAll('[data-sphinx-preview-change-layer] > span')].map(b => Math.round(b.getBoundingClientRect().left * 10)); return new Set(lefts).size === 1 && lefts[0] >= 0 && lefts[0] <= 160; })()",
  },
  {
    message: "every bar spans the top and the full height of its block",
    selector: BARS,
    expr: "(() => { const bars = [...document.querySelectorAll('[data-sphinx-preview-change-layer] > span')]; const blocks = [...document.querySelectorAll('#sphinx-myst-preview-content [data-sphinx-preview-changed]')].map(e => (e.tagName === 'CODE' && e.parentElement.tagName === 'PRE' ? e.parentElement : e)); return bars.length === blocks.length && bars.every((bar, i) => { const a = bar.getBoundingClientRect(); const b = blocks[i].getBoundingClientRect(); return Math.abs(a.top - b.top) <= 1 && Math.abs(a.height - b.height) <= 1; }); })()",
  },
  {
    message: "no bar touches the text of its block",
    selector: BARS,
    expr: "(() => { const bars = [...document.querySelectorAll('[data-sphinx-preview-change-layer] > span')]; const heading = document.querySelector('#sphinx-myst-preview-content h2'); return bars.every(b => b.getBoundingClientRect().right + 4 <= heading.getBoundingClientRect().left + 1); })()",
  },
  { message: "the bars do not make the page scroll sideways", selector: "html", expr: NO_HORIZONTAL_SCROLL },
  { message: "the Diff toggle is pressed", selector: "[data-sphinx-preview-diff-toggle]", attr: { name: "aria-pressed", value: "true" } },
];

export const INCOMING_DIFF_OFF_ASSERTIONS: ContentAssertion[] = [
  { message: "the view preference is off", selector: "html", attr: { name: "data-sphinx-preview-incoming", value: "off" } },
  { message: "the Diff toggle shows it is not pressed", selector: "[data-sphinx-preview-diff-toggle]", attr: { name: "aria-pressed", value: "false" } },
  { message: "the host still reported ten changed blocks", selector: `${MAIN} [data-sphinx-preview-changed]`, count: 10 },
  { message: "the bar layer is hidden", selector: "[data-sphinx-preview-change-layer]", count: 1, css: { display: "none" } },
  { message: "no bar is visible", selector: BARS, expr: "[...document.querySelectorAll('[data-sphinx-preview-change-layer] > span')].every(b => b.getBoundingClientRect().width === 0)" },
];

export const THREAD_ENTRY_OPEN = {
  id: "thread-open",
  anchor: { line: 3, endLine: 3, quote: "retry budget is exceeded", prefix: "The ", suffix: " when three" },
  resolved: false,
  createdAt: "2 days ago",
  comments: [
    { id: "c1", author: "Marie Dubois", createdAt: "2 days ago", body: "Is three failures the right limit for the batch client?" },
    { id: "c2", author: "Tom Becker", createdAt: "yesterday", body: "Yes for interactive calls; the batch client sets its own budget." },
  ],
};
export const THREAD_ENTRY_RESOLVED = {
  id: "thread-resolved",
  anchor: { line: 5, endLine: 5, quote: "first request never waits", prefix: "so the ", suffix: " for a cold" },
  resolved: true,
  createdAt: "2 days ago",
  comments: [
    { id: "c3", author: "Marie Dubois", createdAt: "2 days ago", body: "Say how long the warm-up takes." },
  ],
};
export const THREAD_ENTRY_ORPHAN_OPEN = {
  id: "thread-orphan-open",
  orphaned: true,
  anchor: { line: 40, endLine: 40, quote: "the paragraph that was deleted in the last edit", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "this morning",
  comments: [{ id: "c4", author: "Tom Becker", createdAt: "this morning", body: "This sentence is gone; was that on purpose?" }],
};
export const THREAD_ENTRY_ORPHAN_RESOLVED = {
  id: "thread-orphan-resolved",
  orphaned: true,
  anchor: { line: 52, endLine: 52, quote: "an old caveat nobody wrote down again", prefix: "", suffix: "" },
  resolved: true,
  createdAt: "2 days ago",
  comments: [
    { id: "c5", author: "Marie Dubois", createdAt: "2 days ago", body: "Covered by the new section." },
    { id: "c6", author: "Tom Becker", createdAt: "yesterday", body: "Agreed, closing it." },
  ],
};
export const THREADS_MESSAGE = { data: { type: "previewComments", threads: [THREAD_ENTRY_OPEN, THREAD_ENTRY_RESOLVED] } };
/** A thread written in `45-review-threads`, as the host posts it: its lines and no quote. */
const documentThread = (id: string, line: number, endLine: number, author: string, body: string, more: Record<string, unknown> = {}) => ({
  id,
  source: "document",
  orphaned: false,
  anchor: { line, endLine, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2 days ago",
  comments: [{ id: id.replace("t_", "c_"), author, createdAt: "2 days ago", body }],
  ...more,
});
export const DOCUMENT_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [
      documentThread("t_visual01", 13, 13, "Marie Dubois", "Add the migration step for the settings file."),
      documentThread("t_visual02", 21, 21, "Tom Becker", "Test a second region before the release.", { resolved: true }),
      documentThread("t_visual03", 31, 31, "Marie Dubois", "Name the person, not only the role."),
      documentThread("t_visual04", 40, 44, "Tom Becker", "The sentence this was about is gone.",
        { orphaned: true, reason: "both markers are missing" }),
    ],
  },
};
export const ORPHAN_THREADS_MESSAGE = { data: { type: "previewComments", threads: [THREAD_ENTRY_OPEN, THREAD_ENTRY_ORPHAN_OPEN, THREAD_ENTRY_ORPHAN_RESOLVED] } };
/** The two threads on a passage of code of `45-review-threads`: one passage found, one no longer in its block. */
export const CODE_TARGET_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [
      documentThread("t_visual05", 48, 55, "Marie Dubois", "Should this round the result?",
        { target: { kind: "code", block: 1, from: 36, to: 50 }, retarget: "codeBlock" }),
      documentThread("t_visual06", 66, 73, "Tom Becker", "The arguments were in another order here.",
        { target: { kind: "code", block: 1 }, targetNotFound: true, retarget: "codeBlock" }),
    ],
  },
};

/** CR 124: one open thread (a root comment and a reply) on the intro paragraph of `54-readme-showcase`. */
export const README_SHOWCASE_THREAD_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [{
      id: "thread-readme",
      anchor: { line: 16, endLine: 16, quote: "plan the day, dispatch, observe and correct", prefix: "same loop: ", suffix: ". This page" },
      resolved: false,
      createdAt: "yesterday",
      comments: [
        { id: "c1", author: "Marie Dubois", createdAt: "yesterday", body: "Add a line on who owns the loop at night." },
        { id: "c2", author: "Tom Becker", createdAt: "this morning", body: "Good point; the control room does. I will add it to the Observe card." },
      ],
    }],
  },
};
export const POPOVER = "[data-okf-comment-popover]";
export const REVIEW_THREAD_OPEN_ASSERTIONS: ContentAssertion[] = [
  { message: "the two anchored quotes are highlighted in the text", selector: `${MAIN} mark[data-okf-comment-thread]`, count: 2 },
  { message: "only the resolved quote is marked as resolved", selector: `${MAIN} mark[data-okf-comment-resolved="true"]`, count: 1, text: "first request never waits" },
  { message: "the paragraph without a thread has no mark", selector: `${MAIN} p:nth-of-type(4) mark`, count: 0 },
  { message: "clicking the open quote shows its thread, visible, with both comments in order", selector: POPOVER, count: 1, visible: true, text: "Marie Dubois" },
  { message: "the second comment follows the first", selector: `${POPOVER} [data-okf-comment-body]`, count: 2,
    expr: "[...document.querySelectorAll('[data-okf-comment-popover] [data-okf-comment-body]')].map(e => e.textContent).join('|') === 'Is three failures the right limit for the batch client?|Yes for interactive calls; the batch client sets its own budget.'" },
  { message: "an open thread shows no Resolved state", selector: `${POPOVER} [data-okf-comment-state]`, count: 0 },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
  { message: "no orphan box is shown while every thread is anchored", selector: "[data-okf-orphans]", count: 0 },
];
// The text of an open thread popover (author, date, comment, reply placeholder, button labels) reaches WCAG AA
// 4.5:1 on the popover background in every theme mode, so a pale host colour never shows on a cream page.
const POPOVER_CONTRAST_EXPR = `(() => {
  const rgb = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const pop = document.querySelector('[data-okf-comment-popover]');
  const back = getComputedStyle(pop).backgroundColor;
  const rows = [
    ['strong', pop.querySelector('[data-okf-comment-head] strong'), back],
    ['date', pop.querySelector('[data-okf-comment-head] span'), back],
    ['body', pop.querySelector('[data-okf-comment-body]'), back],
  ];
  const input = pop.querySelector('textarea');
  if (input) {
    rows.push(['reply', input, getComputedStyle(input).backgroundColor]);
    rows.push(['placeholder', null, getComputedStyle(input).backgroundColor, getComputedStyle(input, '::placeholder').color]);
  }
  for (const button of pop.querySelectorAll('button')) rows.push(['button ' + button.textContent, button, getComputedStyle(button).backgroundColor]);
  const bad = rows.map(([name, el, bg, fg]) => [name, ratio(fg || getComputedStyle(el).color, bg)]).filter(([, r]) => r < 4.5);
  window.__popoverContrastFailures = bad.map(([n, r]) => n + ' ' + r.toFixed(2)).join(', ');
  return bad.length === 0;
})()`;
export const REVIEW_THREAD_CONTRAST_ASSERTIONS: ContentAssertion[] = [
  { message: "the thread popover is shown", selector: POPOVER, count: 1, visible: true },
  { message: "author, date, comment, placeholder and button text reach 4.5:1 on their background", selector: POPOVER, expr: POPOVER_CONTRAST_EXPR },
  { message: "no text of the popover is faded with opacity", selector: POPOVER,
    expr: "[...document.querySelectorAll('[data-okf-comment-popover] [data-okf-comment-head] span, [data-okf-comment-popover] [data-okf-comment-body]')].every(e => getComputedStyle(e).opacity === '1')" },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
];
export const REVIEW_THREAD_RESOLVED_ASSERTIONS: ContentAssertion[] = [
  { message: "the two anchored quotes are highlighted in the text", selector: `${MAIN} mark[data-okf-comment-thread]`, count: 2 },
  { message: "clicking the resolved quote shows its thread, visible", selector: POPOVER, count: 1, visible: true, text: "Say how long the warm-up takes." },
  { message: "the popover is marked resolved and says so", selector: `${POPOVER}[data-okf-comment-resolved="true"] [data-okf-comment-state="resolved"]`, count: 1, text: "Resolved" },
  { message: "the resolved quote is drawn differently from the open one", selector: `${MAIN} mark[data-okf-comment-resolved="true"]`, count: 1,
    expr: "(() => { const open = document.querySelector('#sphinx-myst-preview-content mark[data-okf-comment-thread]:not([data-okf-comment-resolved])'); const done = document.querySelector('#sphinx-myst-preview-content mark[data-okf-comment-resolved=\"true\"]'); const a = getComputedStyle(open); const b = getComputedStyle(done); return a.backgroundColor !== b.backgroundColor || a.textDecorationLine !== b.textDecorationLine || a.opacity !== b.opacity; })()" },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
];
export const DOCUMENT_THREAD_ASSERTIONS: ContentAssertion[] = [
  { message: "the passage between the markers is highlighted", selector: `${MAIN} mark[data-okf-comment-thread="t_visual01"]`, count: 1, text: "lists every breaking change" },
  { message: "the resolved passage is highlighted as resolved", selector: `${MAIN} mark[data-okf-comment-thread="t_visual02"][data-okf-comment-resolved="true"]`, count: 1, text: "tested on one region only" },
  { message: "only the words between the markers in the table cell are highlighted", selector: `${MAIN} mark[data-okf-comment-thread="t_visual03"]`, count: 1, text: "on-call",
    expr: "(() => { const mark = document.querySelector('mark[data-okf-comment-thread=\"t_visual03\"]'); const row = mark.closest('tr'); return mark.closest('td') !== null && row.cells[0].textContent.trim() === 'Drain'; })()" },
  { message: "no marker or thread block shows as text", selector: MAIN,
    expr: "!document.getElementById('sphinx-myst-preview-content').innerText.includes('COMMENT:')" },
  { message: "the thread with no marker is listed with its reason", selector: "[data-okf-orphans] button[data-okf-comment-orphan]", count: 1, visible: true, text: "both markers are missing" },
  { message: "the popover of the clicked orphan entry shows its comment", selector: POPOVER, count: 1, visible: true, text: "The sentence this was about is gone." },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
];
export const CODE_TARGET_ASSERTIONS: ContentAssertion[] = [
  { message: "exactly the commented characters of the code are highlighted", selector: MAIN,
    expr: "[...document.querySelectorAll('mark[data-okf-comment-thread=\"t_visual05\"]')].map(m => m.textContent).join('') === 'width * height'" },
  { message: "the highlight stands inside the code block", selector: MAIN,
    expr: "document.querySelector('mark[data-okf-comment-thread=\"t_visual05\"]').closest('pre') !== null" },
  { message: "the code reads as written", selector: MAIN,
    expr: "document.querySelector('#sphinx-myst-preview-content pre').textContent.includes('    return width * height')" },
  { message: "the passage that is not found is not highlighted", selector: `${MAIN} mark[data-okf-comment-thread="t_visual06"]`, count: 0 },
  { message: "it shows one badge, beside its code block", selector: "[data-okf-comment-badge=\"t_visual06\"]", count: 1, visible: true,
    expr: "(() => { const pre = [...document.querySelectorAll('#sphinx-myst-preview-content pre:not(details pre)')].at(-1).getBoundingClientRect(); const badge = document.querySelector('[data-okf-comment-badge=\"t_visual06\"]').getBoundingClientRect(); return badge.top >= pre.top - 40 && badge.top <= pre.bottom + 40; })()" },
  { message: "it is not listed with the orphaned comments", selector: "[data-okf-orphans]", count: 0 },
  { message: "its popover says that the target is not found", selector: `${POPOVER} [data-okf-comment-target="not-found"]`, count: 1, visible: true, text: "Target not found" },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
];
export const CODE_GRIP_ASSERTIONS: ContentAssertion[] = [
  { message: "the open popover is the one of the thread on the code", selector: POPOVER, count: 1, visible: true, text: "Should this round the result?" },
  { message: "the highlight has one grip at each end, each drawn", selector: MAIN,
    expr: "[...document.querySelectorAll('[data-okf-comment-grip]')].map(g => g.getAttribute('data-okf-comment-grip') + ' ' + (getComputedStyle(g, '::before').content !== 'none')).join() === 'start true,end true'" },
  { message: "the grips stand at the two ends of the highlight", selector: MAIN,
    expr: "(() => { const marks = [...document.querySelectorAll('mark[data-okf-comment-thread=\"t_visual05\"]')]; const at = e => document.querySelector('[data-okf-comment-grip=\"' + e + '\"]').getBoundingClientRect().left; return Math.abs(at('start') - marks[0].getBoundingClientRect().left) <= 1 && Math.abs(at('end') - marks.at(-1).getBoundingClientRect().right) <= 1; })()" },
  { message: "the code reads as written", selector: MAIN,
    expr: "document.querySelector('#sphinx-myst-preview-content pre').textContent.includes('    return width * height')" },
  { message: "the thread popover stays inside the pane", selector: POPOVER, insidePane: true },
];
export const SET_TARGET_ASSERTIONS: ContentAssertion[] = [
  { message: "Set target is offered for the thread whose passage is gone", selector: "[data-okf-comment-retarget] button", count: 1, visible: true, text: "Set target" },
  { message: "beside the Comment button", selector: "[data-okf-comment-create]", count: 1, visible: true },
  { message: "the two buttons do not overlap", selector: "[data-okf-comment-retarget]",
    expr: "(() => { const a = document.querySelector('[data-okf-comment-retarget]').getBoundingClientRect(); const b = document.querySelector('[data-okf-comment-create]').getBoundingClientRect(); return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top; })()" },
  { message: "Set target stays inside the pane", selector: "[data-okf-comment-retarget]", insidePane: true },
];
export const ORPHAN_LIST_ASSERTIONS: ContentAssertion[] = [
  { message: "the anchored thread is highlighted in the text", selector: `${MAIN} mark[data-okf-comment-thread]`, count: 1 },
  { message: "the Orphaned comments box is shown after the content", selector: "[data-okf-orphans]", count: 1, visible: true, text: "Orphaned comments" },
  { message: "the box lists the two threads that lost their place", selector: "[data-okf-orphans] button[data-okf-comment-orphan]", count: 2, visible: true },
  { message: "each entry quotes its text and counts its comments", selector: "[data-okf-orphans]", text: "the paragraph that was deleted in the last edit" },
  { message: "the resolved orphan says it is resolved", selector: "[data-okf-orphans] button[data-okf-comment-resolved=\"true\"]", count: 1, text: "2 comments, resolved" },
  { message: "the box sits after the content element, not inside it", selector: "[data-okf-orphans]", expr: "document.getElementById('sphinx-myst-preview-content').nextElementSibling === document.querySelector('[data-okf-orphans]')" },
  { message: "the box stays inside the pane", selector: "[data-okf-orphans]", insidePane: true },
];
export const CHIPS_HIDDEN_ASSERTIONS: ContentAssertion[] = [
  { message: "the gray comment chips are still in the document", selector: `${MAIN} .okf-comment[data-okf-comment-kind="comment"]`, min: 2 },
  { message: "the setting is off on the page", selector: "html", attr: { name: "data-okf-show-comments", value: "false" } },
  { message: "no gray comment chip is displayed", selector: `${MAIN} .okf-comment[data-okf-comment-kind="comment"]`, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content .okf-comment[data-okf-comment-kind=\"comment\"]')].every(e => getComputedStyle(e).display === 'none')" },
  { message: "the TODO chips stay visible", selector: `${MAIN} .okf-chip--todo`, min: 1, visible: true },
];

export const FORCED_DARK_ASSERTIONS: ContentAssertion[] = [
  { message: "the toolbar button put the preview in dark mode", selector: "html", attr: { name: "data-sphinx-preview-theme-mode", value: "dark" } },
  { message: "the page is dark although the host is light", selector: "body", css: { backgroundColor: "rgb(30, 30, 30)", color: "rgb(212, 212, 212)" } },
  { message: "the page asks the browser for dark controls", selector: "html", css: { colorScheme: "dark" } },
  { message: "the first admonition is drawn on a dark panel", selector: `${MAIN} .admonition`, min: 1, expr: "(() => { const m = getComputedStyle(document.querySelector('#sphinx-myst-preview-content .admonition')).backgroundColor.match(/[\\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3 < 100; })()" },
  { message: "the headings stay readable on the dark page", selector: `${MAIN} h1`, count: 1, expr: "(() => { const c = getComputedStyle(document.querySelector('#sphinx-myst-preview-content h1')).color.match(/[\\d.]+/g).map(Number); return (c[0] + c[1] + c[2]) / 3 > 150; })()" },
];

/** A fresh workspace: the built-in defaults, checked on the final frame (the first frame is checked by `check_fresh_workspace`). */
export const FRESH_WORKSPACE_ASSERTIONS: ContentAssertion[] = [
  { message: "the preview opens in the cream theme mode", selector: "html", attr: { name: "data-sphinx-preview-theme-mode", value: "cream" } },
  { message: "the theme button shows the cream mode", selector: "[data-sphinx-preview-theme-toggle]", count: 1, attr: { name: "aria-label", value: "Preview theme: Cream theme" } },
  { message: "the page is the light cream paper whatever the host theme", selector: "body", css: { backgroundColor: "rgb(245, 241, 232)", color: "rgb(43, 42, 39)" } },
  { message: "the floating toolbar is collapsed", selector: "html", attr: { name: "data-sphinx-preview-toolbar-state", value: "collapsed" } },
  { message: "the collapse button offers to show the view controls", selector: "[data-sphinx-preview-toolbar-collapse]", count: 1, visible: true, attr: { name: "aria-label", value: "Show view controls" } },
  { message: "rows 2 to 4 of the toolbar are hidden", selector: "[data-sphinx-preview-toolbar-more]", count: 1, expr: "(() => { const more = document.querySelector('[data-sphinx-preview-toolbar-more]'); return more.hidden && more.getBoundingClientRect().height === 0; })()" },
];

export const zoomAssertions = (zoom: number): ContentAssertion[] => [
  { message: `the stored zoom is ${zoom} %`, selector: "html", attr: { name: "data-sphinx-preview-zoom", value: String(zoom) } },
  { message: `the zoom variable is ${zoom / 100}`, selector: "html", expr: `Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sphinx-preview-zoom')) - ${zoom / 100}) < 0.001` },
  { message: `the body text is scaled to ${zoom} % of the base size`, selector: `${MAIN} p`, min: 1,
    expr: `(() => { const base = parseFloat(getComputedStyle(document.body).getPropertyValue('--studio-markdown-font-size')) || 14; const size = parseFloat(getComputedStyle(document.querySelector('#sphinx-myst-preview-content p')).fontSize); return Math.abs(size - base * ${zoom / 100}) <= 0.5; })()` },
  { message: "the content column is the zoomed maximum width or the pane, whichever is smaller", selector: MAIN,
    expr: `(() => { const box = document.querySelector('#sphinx-myst-preview-content').getBoundingClientRect(); const wanted = Math.min(window.innerWidth, 960 * ${zoom / 100}); return Math.abs(box.width - wanted) <= 40; })()` },
  { message: "the page does not scroll sideways", selector: "html", expr: NO_HORIZONTAL_SCROLL },
  { message: "the text column stays inside the pane", selector: `${MAIN} p`, insidePane: true },
];

const RESTRICTED_PAGE_COMMON: ContentAssertion[] = [
  { message: "the toolbar is shown", selector: "[data-sphinx-preview-toolbar]", count: 1, visible: true },
  { message: "the Edit (pencil) button is enabled in Restricted Mode", selector: "[data-sphinx-preview-edit-toggle]", count: 1, visible: true, expr: "!document.querySelector('[data-sphinx-preview-edit-toggle]').hasAttribute('aria-disabled')" },
  { message: "the Refresh button is still there", selector: "[data-sphinx-preview-refresh]", count: 1 },
  { message: "the frontmatter cells are editable", selector: "[data-okf-edit-cell]", min: 5 },
  { message: "the editable frontmatter rows say so", selector: "[data-okf-field]", min: 5, expr: "[...document.querySelectorAll('[data-okf-field]')].some(row => row.getAttribute('data-okf-editable') === 'true')" },
  { message: "the document itself is still rendered", selector: `${MAIN} h1`, count: 1, text: "Brake pedal release detection" },
];
/** Restricted Mode, before any click: the Edit button offers the edit mode and the mode is off. */
export const RESTRICTED_PAGE_ASSERTIONS: ContentAssertion[] = [
  ...RESTRICTED_PAGE_COMMON,
  { message: "the Edit button offers the edit mode, not a reason", selector: "[data-sphinx-preview-edit-toggle]", attr: { name: "title", value: "Edit mode" } },
  { message: "edit mode starts off", selector: "html", expr: "document.documentElement.getAttribute('data-sphinx-preview-edit-mode') !== 'on'" },
];
/** Restricted Mode after a click on the Edit button: the edit mode is on and the button is pressed. */
export const RESTRICTED_PAGE_EDIT_ON_ASSERTIONS: ContentAssertion[] = [
  ...RESTRICTED_PAGE_COMMON,
  { message: "the Edit button is pressed after the click", selector: "[data-sphinx-preview-edit-toggle]", attr: { name: "aria-pressed", value: "true" } },
  { message: "the click on the Edit button switched the edit mode on", selector: "html", attr: { name: "data-sphinx-preview-edit-mode", value: "on" } },
];
/** CR 238: Restricted Mode shows the images of the document folder and the workspace root. */
export const READ_ONLY_IMAGES_ASSERTIONS: ContentAssertion[] = [
  { message: "the three allowed images are in the page", selector: `${MAIN} img[src^="file:"]`, count: 3 },
  { message: "every allowed image loaded, with spaces in a file name and below a subfolder", selector: `${MAIN} img[src^="file:"]`, min: 1, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content img[src^=\"file:\"]')].every((image) => image.complete && image.naturalWidth > 0)" },
  { message: "the image below a dot-directory is refused: its source is removed", selector: `${MAIN} img[alt="Hidden image"]`, count: 1, expr: "!document.querySelector('#sphinx-myst-preview-content img[alt=\"Hidden image\"]').hasAttribute('src')" },
  { message: "the document itself is still rendered", selector: `${MAIN} h1`, count: 1, text: "Restricted Mode images" },
];
export const RESTRICTED_EDITS_ASSERTIONS: ContentAssertion[] = [
  { message: "edit mode is on", selector: "html", attr: { name: "data-sphinx-preview-edit-mode", value: "on" } },
  { message: "the Edit button is pressed and enabled", selector: "[data-sphinx-preview-edit-toggle]", count: 1, attr: { name: "aria-pressed", value: "true" }, expr: "!document.querySelector('[data-sphinx-preview-edit-toggle]').hasAttribute('aria-disabled')" },
  { message: "clicking the paragraph opened its block editor", selector: ".sphinx-preview-block-editor textarea[aria-label=\"Raw Markdown block\"]", count: 1 },
];

export const MARK_EDITOR_SELECTION_ASSERTIONS: ContentAssertion[] = [
  { message: "exactly one block carries the editor-selection marker", selector: "[data-sphinx-preview-current=\"true\"]", count: 1, visible: true },
  { message: "the marked block is the one at the editor's selection line", selector: "[data-sphinx-preview-current=\"true\"]", text: "The dispatch path is the only component",
    attr: { name: "aria-current", value: "location" } },
  { message: "the marker is an outline in the find-match colour", selector: "[data-sphinx-preview-current=\"true\"]", css: { outlineStyle: "solid", outlineWidth: "2px" } },
];

export const MARK_CONTAINING_BLOCK_ASSERTIONS: ContentAssertion[] = [
  { message: "exactly one block carries the editor-selection marker", selector: "[data-sphinx-preview-current=\"true\"]", count: 1, visible: true },
  { message: "the marked block is the long log that contains the selection line, not the paragraph that starts closer",
    selector: "[data-sphinx-preview-current=\"true\"]", text: "line 12 of the dispatch log",
    attr: { name: "aria-current", value: "location" } },
  { message: "the paragraph after the log is not marked", selector: `${MAIN} p`, text: "The paragraph right after the long log.",
    expr: "!document.evaluate(\"//p[contains(., 'right after the long log')]\", document, null, 9, null).singleNodeValue.hasAttribute('data-sphinx-preview-current')" },
];

export const STICKY_RUNNING_TEXT_ASSERTIONS: ContentAssertion[] = [
  { message: "the note's own heading exists in the page", selector: `${MAIN} .admonition h3`, count: 1 },
  { message: "the band shows the headings of the running text and not the heading inside the note",
    selector: "[data-sphinx-preview-sticky-headings]", count: 1, visible: true,
    expr: "document.querySelector('[data-sphinx-preview-sticky-headings]').textContent === '# Fleet handbook\\n## Overview'" },
];

export const STICKY_SHADOW_ASSERTIONS: ContentAssertion[] = [
  { message: "the band is marked as having content scrolled under it", selector: "[data-sphinx-preview-sticky-headings]", count: 1, visible: true,
    attr: { name: "data-scrolled-under", value: "" } },
  { message: "the band casts a soft shadow below it, offset downward and blurred",
    selector: "[data-sphinx-preview-sticky-headings]",
    expr: "(() => { const shadow = getComputedStyle(document.querySelector('[data-sphinx-preview-sticky-headings]')).boxShadow; const parts = shadow.match(/-?\\d+(?:\\.\\d+)?px/g) || []; return shadow !== 'none' && parts.length >= 3 && Number.parseFloat(parts[1]) > 0 && Number.parseFloat(parts[2]) > 0; })()" },
  { message: "the band stays fixed at the top of the pane, so the shadow shifts nothing",
    selector: "[data-sphinx-preview-sticky-headings]",
    expr: "getComputedStyle(document.querySelector('[data-sphinx-preview-sticky-headings]')).position === 'fixed' && document.querySelector('[data-sphinx-preview-sticky-headings]').getBoundingClientRect().top === 0" },
  { message: "the toolbar is stacked above the band", selector: "[data-sphinx-preview-toolbar]",
    expr: "Number.parseInt(getComputedStyle(document.querySelector('[data-sphinx-preview-toolbar]')).zIndex, 10) > Number.parseInt(getComputedStyle(document.querySelector('[data-sphinx-preview-sticky-headings]')).zIndex, 10)" },
];

export const BACK_ENABLED_ASSERTIONS: ContentAssertion[] = [
  { message: "Back is enabled once the host reports a place to go back to", selector: "[data-sphinx-preview-back]", count: 1, expr: "document.querySelector('[data-sphinx-preview-back]').disabled === false" },
  { message: "Next stays disabled", selector: "[data-sphinx-preview-next]", count: 1, expr: "document.querySelector('[data-sphinx-preview-next]').disabled === true" },
  { message: "the in-page jump scrolled the target heading into view", selector: `${MAIN} h2`, min: 1, expr: "window.scrollY > 100" },
];

export const BLOCK_SELECTION_ASSERTIONS: ContentAssertion[] = [
  { message: "two blocks are selected", selector: "[data-sphinx-preview-block-selected=\"true\"]", count: 2, visible: true },
  { message: "the selected blocks are outlined in the focus colour", selector: "[data-sphinx-preview-block-selected=\"true\"]", css: { outlineStyle: "solid", outlineWidth: "2px" } },
  { message: "the selection is announced", selector: ".sphinx-preview-selection-status", count: 1, text: "2 blocks selected" },
  { message: "no editor is open", selector: ".sphinx-preview-block-editor", count: 0 },
];

/** CR 120: after Down, Down, Enter, Escape the second block is selected by keyboard alone. */
export const KEYBOARD_SELECTION_ASSERTIONS: ContentAssertion[] = [
  { message: "one block is selected", selector: "[data-sphinx-preview-block-selected=\"true\"]", count: 1, visible: true },
  { message: "the selected block is outlined in the focus colour", selector: "[data-sphinx-preview-block-selected=\"true\"]", css: { outlineStyle: "solid", outlineWidth: "2px" } },
  { message: "the selection is announced", selector: ".sphinx-preview-selection-status", count: 1, text: "1 block selected" },
  { message: "no editor is open", selector: ".sphinx-preview-block-editor", count: 0 },
];

/** CR 157: Down selects the table, Right moves the selection to its first header cell. */
export const KEYBOARD_TABLE_CELL_ASSERTIONS: ContentAssertion[] = [
  { message: "one table cell is selected, the first header cell", selector: "[data-sphinx-preview-cell-focus=\"true\"]", count: 1, visible: true, text: "Depot" },
  { message: "the selected cell is outlined in the focus colour", selector: "[data-sphinx-preview-cell-focus=\"true\"]", css: { outlineStyle: "solid", outlineWidth: "2px" } },
  { message: "the table block itself is no longer outlined", selector: "[data-sphinx-preview-block-selected=\"true\"]", count: 0 },
  { message: "the cell is announced", selector: ".sphinx-preview-selection-status", count: 1, text: "Table cell row 1, column 1 selected" },
  { message: "no editor is open", selector: ".sphinx-preview-block-editor", count: 0 },
];

export const MAX_WIDTH_ASSERTIONS: ContentAssertion[] = [
  { message: "the content column is 1400 px wide, the configured maximum", selector: MAIN,
    expr: "Math.abs(document.querySelector('#sphinx-myst-preview-content').getBoundingClientRect().width - 1400) <= 1" },
  { message: "the column is centred in the 2000 px pane", selector: MAIN,
    expr: "(() => { const box = document.querySelector('#sphinx-myst-preview-content').getBoundingClientRect(); return Math.abs(box.left - (window.innerWidth - box.width) / 2) <= 1; })()" },
  { message: "the page does not scroll sideways", selector: "html", expr: NO_HORIZONTAL_SCROLL },
];

/** CR 050: WCAG contrast of two computed colours (resolved through a canvas, so color-mix() works). */
export const CONTRAST_JS = `(() => { const rgb = (color) => { const context = document.createElement('canvas').getContext('2d'); context.fillStyle = '#000'; context.fillStyle = color; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3); }; const luminance = (color) => { const [r, g, b] = rgb(color).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; return (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); }; })()`;

/** The properties table with a schema: no frame, a grey header band, plain data cells and readable texts. */
export const LEAN_FRAME_ASSERTIONS: ContentAssertion[] = [
  {
    message: "the section, the table and the title of the properties have no border and no background",
    selector: "[data-okf-properties]",
    count: 1,
    expr: "(() => { const bare = (element) => { const style = getComputedStyle(element); return style.backgroundColor === 'rgba(0, 0, 0, 0)' && ['Top', 'Right', 'Bottom', 'Left'].every((side) => parseFloat(style['border' + side + 'Width']) === 0); }; const section = document.querySelector('[data-okf-properties]'); return [section, section.querySelector('table'), section.querySelector('.okf-properties-title')].every(bare); })()",
  },
  {
    message: "the header cells have a translucent grey background and the data cells have none",
    selector: "[data-okf-properties] thead th",
    min: 2,
    expr: "(() => { const background = (cell) => getComputedStyle(cell).backgroundColor; const alpha = (colour) => { const parts = colour.match(/[\\d.]+/g).map(Number); return colour.startsWith('rgba') || colour.includes('/') ? parts[3] : 1; }; const grey = (colour) => { const parts = colour.match(/[\\d.]+/g).slice(0, 3).map(Number); return (Math.max(...parts) - Math.min(...parts)) / (colour.startsWith('rgb') ? 255 : 1) <= 0.03; }; const header = [...document.querySelectorAll('[data-okf-properties] thead th')]; const data = [...document.querySelectorAll('[data-okf-properties] tbody th, [data-okf-properties] tbody td')]; return header.every((cell) => alpha(background(cell)) > 0 && alpha(background(cell)) < 1 && grey(background(cell))) && data.length > 0 && data.every((cell) => background(cell) === 'rgba(0, 0, 0, 0)'); })()",
  },
  {
    message: "the title reaches 2.5:1, the smaller description text 2.2:1 and the value text 4:1",
    selector: "[data-okf-properties] td.okf-doc",
    min: 1,
    expr: `(() => { const contrast = ${CONTRAST_JS}; let page = document.querySelector('[data-okf-properties]'); while (page && getComputedStyle(page).backgroundColor === 'rgba(0, 0, 0, 0)') page = page.parentElement; const paper = getComputedStyle(page || document.documentElement).backgroundColor; const style = (selector) => getComputedStyle(document.querySelector('[data-okf-properties] ' + selector)); const title = style('.okf-properties-title'); const description = style('td.okf-doc'); const value = style('tbody td[data-okf-value-cell]'); return contrast(title.color, paper) >= 2.5 && contrast(description.color, paper) >= 2.2 && parseFloat(description.fontSize) < parseFloat(value.fontSize) && contrast(value.color, paper) >= 4; })()`,
  },
];

/** A schema that does not compile: the row that says so has the red background. */
export const SCHEMA_ERROR_ROW_ASSERTIONS: ContentAssertion[] = [
  {
    message: "the error row has the red background",
    selector: "[data-okf-properties] .okf-info-row.okf-error th",
    count: 1,
    expr: "(() => { const [red, green, blue, alpha = 1] = getComputedStyle(document.querySelector('[data-okf-properties] .okf-info-row.okf-error th')).backgroundColor.match(/[\\d.]+/g).map(Number); return red > green * 1.25 && red > blue * 1.25 && alpha > 0; })()",
  },
];

/** A schema that does not compile, in a narrow preview: one row across the two visible columns. */
export const SCHEMA_ERROR_NARROW_ASSERTIONS: ContentAssertion[] = [
  {
    message: "the compile failure row spans the two columns and its text does not overflow",
    selector: "[data-okf-properties] .okf-info-row.okf-error th",
    count: 1,
    insidePane: true,
    expr: "(() => { const cell = document.querySelector('[data-okf-properties] .okf-info-row.okf-error th'); const table = cell.closest('table'); return cell.colSpan === 2 && cell.scrollWidth <= cell.clientWidth + 1 && Math.abs(cell.getBoundingClientRect().width - table.getBoundingClientRect().width) <= 2; })()",
  },
];

export const BANNER = "[data-sphinx-preview-warning-banner]";

/** CR 050: the conf.py warning banner of a successful render, open. */
export const WARNING_BANNER_ASSERTIONS: ContentAssertion[] = [
  { message: "one warning banner is shown, as a status", selector: BANNER, count: 1, visible: true, attr: { name: "role", value: "status" } },
  { message: "the banner counts the two conf.py warnings of the page", selector: `${BANNER} [data-sphinx-preview-warning-text]`, text: "2 MyST syntax warnings from conf.py" },
  { message: "the banner has its warning icon", selector: `${BANNER} [data-sphinx-preview-warning-icon]`, count: 1, visible: true },
  { message: "the Open Problems button is offered", selector: `${BANNER} button[data-sphinx-preview-warning-problems]`, count: 1, visible: true, text: "Open Problems" },
  { message: "the close button is a labelled, focusable button", selector: `${BANNER} button[data-sphinx-preview-warning-close]`, count: 1, visible: true, attr: { name: "aria-label", value: "Close the warning" },
    expr: "(() => { const close = document.querySelector('[data-sphinx-preview-warning-close]'); close.focus(); const focused = document.activeElement === close; close.blur(); return focused; })()" },
  { message: "the banner takes no room in the flow (absolute), so the content and the scroll-sync anchors do not move", selector: BANNER, css: { position: "absolute" },
    expr: "Math.abs(document.querySelector('#sphinx-myst-preview-content > h1').getBoundingClientRect().top + scrollY - 40) <= 1" },
  { message: "the banner stays clear of the floating toolbar", selector: BANNER,
    expr: "(() => { const a = document.querySelector('[data-sphinx-preview-warning-banner]').getBoundingClientRect(); const b = document.querySelector('[data-sphinx-preview-toolbar]').getBoundingClientRect(); return a.right <= b.left - 4 || a.bottom <= b.top || a.top >= b.bottom; })()" },
  { message: "the banner sits above the first heading without covering it", selector: BANNER,
    expr: "document.querySelector('[data-sphinx-preview-warning-banner]').getBoundingClientRect().bottom <= document.querySelector('#sphinx-myst-preview-content > h1').getBoundingClientRect().top + 1" },
  { message: "the banner text and its buttons are readable on the banner (4.5:1) and the icon stands out (3:1)", selector: BANNER,
    expr: `(() => { const contrast = ${CONTRAST_JS}; const banner = document.querySelector('[data-sphinx-preview-warning-banner]'); const bg = getComputedStyle(banner).backgroundColor; const text = getComputedStyle(banner.querySelector('[data-sphinx-preview-warning-text]')).color; const link = getComputedStyle(banner.querySelector('[data-sphinx-preview-warning-problems]')).color; const close = getComputedStyle(banner.querySelector('[data-sphinx-preview-warning-close]')).color; const icon = getComputedStyle(banner.querySelector('[data-sphinx-preview-warning-icon]')).backgroundColor; return contrast(text, bg) >= 4.5 && contrast(link, bg) >= 4.5 && contrast(close, bg) >= 4.5 && contrast(icon, bg) >= 3; })()` },
  { message: "the page does not scroll sideways", selector: "html", expr: NO_HORIZONTAL_SCROLL },
];

/** CR 050: the banner after a click on its close button. */
export const WARNING_BANNER_CLOSED_ASSERTIONS: ContentAssertion[] = [
  { message: "the closed banner is gone", selector: BANNER, count: 0 },
  { message: "the page told the host which warning set was closed", selector: "html",
    expr: "window.visualMessages.filter((m) => m.type === 'previewWarningBannerClosed').length === 1 && /^[0-9a-z]+-[0-9a-f]{8}$/.test(window.visualMessages.find((m) => m.type === 'previewWarningBannerClosed').key)" },
  { message: "closing moved no content", selector: "html",
    expr: "Math.abs(document.querySelector('#sphinx-myst-preview-content > h1').getBoundingClientRect().top + scrollY - 40) <= 1" },
  { message: "the warnings stay in the status region for assistive technology", selector: "[data-sphinx-preview-status=\"success\"] li[data-sphinx-preview-diagnostic-code=\"myst-extension\"]", count: 2 },
];

/** CR 050: an image written inside a paragraph, then a standalone image. */
export const INLINE_IMAGE_ASSERTIONS: ContentAssertion[] = [
  { message: "the inline image is an inline element of its paragraph", selector: `${MAIN} p:not([data-sphinx-preview-figure]) > img`, count: 1, css: { display: "inline" } },
  { message: "the inline image sits on the text line, after the text before it and before the text after it", selector: `${MAIN} p:not([data-sphinx-preview-figure]) > img`,
    expr: "(() => { const image = document.querySelector('#sphinx-myst-preview-content p:not([data-sphinx-preview-figure]) > img'); const box = image.getBoundingClientRect(); const range = document.createRange(); const before = image.previousSibling; const after = image.nextSibling; range.selectNodeContents(before); const b = [...range.getClientRects()].pop(); range.selectNodeContents(after); const a = range.getClientRects()[0]; return b.right <= box.left + 1 && a.left >= box.right - 1 && b.bottom > box.top && b.top < box.bottom && a.bottom > box.top && a.top < box.bottom; })()" },
  { message: "the text line runs through the middle of the image, so the image reads as part of the line and not as a picture above the text", selector: `${MAIN} p:not([data-sphinx-preview-figure]) > img`,
    expr: "(() => { const image = document.querySelector('#sphinx-myst-preview-content p:not([data-sphinx-preview-figure]) > img'); const box = image.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(image.previousSibling); const text = [...range.getClientRects()].pop(); return Math.abs((text.top + text.bottom) / 2 - (box.top + box.bottom) / 2) <= Math.max(6, box.height * 0.2); })()" },
  { message: "the standalone image keeps its figure behaviour (a centred block of its own)", selector: `${MAIN} p[data-sphinx-preview-figure] > img`, count: 1,
    expr: "getComputedStyle(document.querySelector('#sphinx-myst-preview-content p[data-sphinx-preview-figure]')).textAlign === 'center'" },
  { message: "both images loaded", selector: `${MAIN} img`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content img')].every((image) => image.complete && image.naturalWidth > 0)" },
];

export const WIDE = { width: 900, height: 1000 };
export const NARROW = { width: 460, height: 900 };
export const XLARGE = { width: 1600, height: 1100 };

export const NARROW360 = { width: 360, height: 800 };

/**
 * P3: the same 40 px gap above the first element in every case. One scenario per case, state and
 * pane width; each writes its measurements to out/reports/visual/first-gap/<id>.json.
 */
export const FIRST_GAP_CASES = [
  ["paragraph", "23-first-paragraph", "element"],
  ["h1", "17-wrapped-editing", "element"],
  ["h2", "24-first-h2", "element"],
  ["h3", "25-first-h3", "element"],
  ["table", "26-first-table", "table"],
  ["image", "27-first-image", "element"],
  ["admonition", "28-first-admonition", "element"],
  ["properties", "07-frontmatter", "properties"],
  ["properties-docs", "08-okf-schema", "properties"],
  ["properties-issues", "09-okf-schema-missing-required", "properties"],
  ["empty", "20-empty-document", "empty"],
] as const;

export const FIRST_GAP_SCENARIOS: ScenarioDefinition[] = [
  // Edit mode (first block editor open, Start writing) in the three pane widths.
  // (h3 at 460 px renders exactly like h2: the harness rejects identical screenshots.)
  ...FIRST_GAP_CASES.flatMap(([name, fixture, kind]) => [WIDE, NARROW, XLARGE]
    .filter((viewport) => !(name === "h3" && viewport.width === NARROW.width)).map((viewport) => ({
    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-018#S3
    id: `first-element-gap-${name}-${viewport.width}`,
    fixture,
    theme: (name === "empty" ? "dark" : "light") as "light" | "dark",
    ...viewport,
    scroll: { kind: "top" as const },
    firstElementGap: (viewport.width === 1600 && kind === "element" ? "wide-margin" : kind) as Scenario["firstElementGap"],
    description: `First element: ${name}, edit mode, ${viewport.width}px pane. It starts 40 px below the top `
      + "(preview, edit mode and the open first-block editor with its palette); only a pane of 460 px or "
      + "less may push an interactive element below the toolbar.",
  }))),
  // Read mode, 900 px.
  // (The 07 and 09 read-mode screenshots already exist as frontmatter-light and okf-schema-missing-required-light.)
  ...FIRST_GAP_CASES.filter(([name, , kind]) => kind !== "empty" && !["properties", "properties-issues"].includes(name)).map(([name, fixture, kind]) => ({
    // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-018#S1
    id: `first-element-gap-${name}-read-900`,
    fixture,
    theme: "light" as const,
    ...WIDE,
    scroll: { kind: "top" as const },
    firstElementGap: kind as Scenario["firstElementGap"],
    firstElementGapState: "read" as const,
    description: `Read mode, first element: ${name}. It starts exactly 40 px below the top.`,
  })),
  // A 360 px pane.
  ...FIRST_GAP_CASES.filter(([name]) => ["paragraph", "h1", "table", "properties", "empty"].includes(name))
    .map(([name, fixture, kind]) => ({
      id: `first-element-gap-${name}-360`,
      fixture,
      theme: (name === "empty" ? "dark" : "light") as "light" | "dark",
      ...NARROW360,
      scroll: { kind: "top" as const },
      firstElementGap: kind as Scenario["firstElementGap"],
      description: `First element: ${name}, edit mode, 360 px pane.`,
    })),
  // P8: the floating toolbar on four rows, expanded and collapsed, in every preview theme, wide
  // and at 360 px. The expanded 360 px captures also prove the rows never overlap the text.
  ...(([
    ["light", undefined],
    ["dark", undefined],
    ["light", "white" as const],
    ["light", "cream" as const],
  ] as const).flatMap(([theme, mode]) => ([
    ["expanded", WIDE, "900"],
    ["collapsed", WIDE, "900"],
    ["expanded", NARROW360, "360"],
    ["collapsed", NARROW360, "360"],
  ] as const).map(([state, viewport, label]) => ({
    id: `toolbar-rows-${state}-${mode ?? theme}-${label}`,
    fixture: "32-readme-margin-break",
    theme,
    ...(mode ? { previewThemeMode: mode } : {}),
    ...viewport,
    scroll: { kind: "top" as const },
    ...(state === "collapsed" ? { toolbarState: "collapsed" as const } : {}),
    toolbarPlaceChecks: true,
    description: `Floating toolbar, ${state}, ${mode ?? theme} theme, ${viewport.width} px pane: row 1 Refresh, `
      + "Edit, Export and the collapse button; row 2 Anchor, Theme, Back, Next; row 3 Width, Fold, Zoom -, Zoom +; row 4 TOC, Side-by-side, Diff, Comments. "
      + (state === "collapsed" ? "Rows 2 to 4 are hidden." : "No row overlaps the text or another row."),
  })))),
  // Collapsed toolbar: the first element clears the shorter toolbar (P3) at 360 px.
  ...FIRST_GAP_CASES.filter(([name]) => ["paragraph", "table"].includes(name))
    .map(([name, fixture, kind]) => ({
      // @tests_req SwRS-MDOKFSTUDIO-PREVIEW-019#S2
      id: `first-element-gap-${name}-360-collapsed`,
      fixture,
      theme: "light" as const,
      ...NARROW360,
      scroll: { kind: "top" as const },
      toolbarState: "collapsed" as const,
      firstElementGap: kind as Scenario["firstElementGap"],
      description: `First element: ${name}, edit mode, 360 px pane, toolbar collapsed.`,
    })),
  // Auto and Full width modes at 900 px.
  ...(["auto", "full"] as const).flatMap((widthMode) => FIRST_GAP_CASES
    .filter(([name]) => ["paragraph", "properties", "empty"].includes(name))
    .map(([name, fixture, kind]) => ({
      id: `first-element-gap-${name}-${widthMode}-900`,
      fixture,
      theme: (name === "empty" ? "dark" : "light") as "light" | "dark",
      ...WIDE,
      scroll: { kind: "top" as const },
      firstElementGap: kind as Scenario["firstElementGap"],
      firstElementGapWidth: widthMode,
      description: `First element: ${name}, ${widthMode} width mode, 900 px pane: the same 40 px gap.`,
    }))),
  // Dark theme.
  ...(["paragraph", "properties", "table"] as const).map((name) => {
    const [, fixture, kind] = FIRST_GAP_CASES.find(([candidate]) => candidate === name)!;
    return {
      id: `first-element-gap-${name}-dark-900`,
      fixture,
      theme: "dark" as const,
      ...WIDE,
      scroll: { kind: "top" as const },
      firstElementGap: kind as Scenario["firstElementGap"],
      description: `First element: ${name}, dark theme, edit mode, 900 px pane: the same 40 px gap.`,
    };
  }),
];

export const RAW_TABLE_COLOUR_SPANS_ASSERTIONS: ContentAssertion[] = [
  { message: "the named, hsl, hex and rgba colours reach the spans of the raw table", selector: `${MAIN} table td span[data-okf-color]`, count: 3, expr: "(() => { const c = (t) => { const span = [...document.querySelectorAll('#sphinx-myst-preview-content td span')].find((s) => s.textContent.trim() === t); return getComputedStyle(span); }; return c('Urgent').color === 'rgb(255, 0, 0)' && c('Done').color === 'rgb(0, 153, 0)' && c('Queued').color === 'rgb(0, 85, 204)' && c('Queued').backgroundColor === 'rgba(255, 200, 0, 0.35)'; })()" },
  { message: "an unsafe var() or url() value leaves the text uncoloured", selector: `${MAIN} table td span`, count: 4, expr: "(() => { const span = [...document.querySelectorAll('#sphinx-myst-preview-content td span')].find((s) => s.textContent.trim() === 'Plain'); return !span.hasAttribute('data-okf-color') && !span.hasAttribute('data-okf-background') && !span.getAttribute('style'); })()" },
];

export const LINK_WARNING_ASSERTIONS: ContentAssertion[] = [
  { message: "the two links to a missing or blocked file are followed by a warning icon", selector: `${MAIN} a[data-sphinx-preview-link-state="blocked"] + .sphinx-preview-link-warning`, count: 2, visible: true },
  { message: "the valid link has no icon", selector: `${MAIN} a[data-sphinx-preview-link-state="local"] + .sphinx-preview-link-warning`, count: 0 },
  { message: "the icon tooltip names the problem and the link is described by it", selector: `${MAIN} a[data-sphinx-preview-link-state="blocked"]`, count: 2, expr: "(() => { const link = document.querySelector('#sphinx-myst-preview-content a[data-sphinx-preview-link-state=\"blocked\"]'); const icon = link.nextElementSibling; return icon.title === 'File not found: docs/guid.md' && link.getAttribute('aria-describedby') === icon.id && icon.getAttribute('aria-hidden') === 'true'; })()" },
  { message: "a blocked link keeps the colour and the underline of the valid link", selector: `${MAIN} a[data-sphinx-preview-navigation]`, count: 3, expr: "(() => { const [valid, ...blocked] = [...document.querySelectorAll('#sphinx-myst-preview-content a[data-sphinx-preview-navigation]')].map((a) => { const s = getComputedStyle(a); return s.color + '|' + s.textDecorationLine; }); return blocked.every((value) => value === valid); })()" },
];

export const DOLLAR_PRICES_ASSERTIONS: ContentAssertion[] = [
  { message: "the three real dollar spans are typeset as maths", selector: `${MAIN} p:nth-of-type(4) .katex`, count: 3 },
  { message: "only real spans are typeset, the price sentences hold no maths", selector: `${MAIN} .katex`, count: 3 },
  { message: "every price sentence keeps its dollar signs as text", selector: `${MAIN} p`, count: 5, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p')].slice(0, 3).every((paragraph) => paragraph.textContent.includes('$') && !paragraph.querySelector('.katex'))" },
  { message: "bold prices render as four strong text spans", selector: `${MAIN} p:last-of-type strong`, count: 4, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p:last-of-type strong')].every((strong, index) => strong.textContent === ['$671', '$402', '$85', '$216'][index])" },
  { message: "bold prices contain no literal emphasis markers", selector: `${MAIN} p:last-of-type`, count: 1, expr: "!document.querySelector('#sphinx-myst-preview-content p:last-of-type').textContent.includes('**')" },
];

export const UNCLOSED_DIRECTIVE_ASSERTIONS: ContentAssertion[] = [
  { message: "the heading before the broken blocks renders", selector: `${MAIN} h1`, count: 1, text: "Unclosed directives" },
  { message: "the open label, its target and the closing text stay paragraphs", selector: `${MAIN} p`, count: 4, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p')].map((p) => p.textContent.trim()).filter((t) => t === '(label-name' || t === ')=' || t.startsWith('The text after')).length === 3" },
  { message: "the table directive without a body is a code block of its own lines", selector: `${MAIN} pre`, count: 2, expr: "document.querySelectorAll('#sphinx-myst-preview-content pre')[0].textContent.trim() === ':::{table} Caption\\n\\n:::'" },
  { message: "the unclosed list-table at the end is a code block of its line", selector: `${MAIN} pre`, count: 2, expr: "document.querySelectorAll('#sphinx-myst-preview-content pre')[1].textContent.trim() === '```{list-table}'" },
  { message: "the code blocks are visible and inside the pane", selector: `${MAIN} pre`, count: 2, visible: true, insidePane: true },
];

export const UNCLOSED_FENCE_MID_DOCUMENT_ASSERTIONS: ContentAssertion[] = [
  { message: "the headings before and after the unclosed fence all render", selector: `${MAIN} h2`, count: 4, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content h2')].map((h) => h.textContent.trim()).join('|') === '3. Unclosed directive|4. Table|5. Colon fence|6. Last section'" },
  { message: "each unclosed fence is a code block of its opening line", selector: `${MAIN} pre`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content pre')].map((pre) => pre.textContent.trim()).join('|') === '```{list-table}|:::{table} Caption'" },
  { message: "the paragraphs after the fences render", selector: `${MAIN} p`, count: 4, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content p')].map((p) => p.textContent.trim()).join('|') === 'This paragraph should still render.|The fourth section renders too.|The fifth section is still here.|The last section renders too.'" },
  { message: "the code blocks are visible and inside the pane", selector: `${MAIN} pre`, count: 2, visible: true, insidePane: true },
];

const ROW_HANDLES = "[data-okf-row-handle-layer] .okf-table-row-handle";

/** Every handle is left of its table, inside the pane and centred on its row (2 px). */
const HANDLE_GEOMETRY = "[...document.querySelectorAll('[data-okf-row-handle-layer] .okf-table-row-handle')].every((handle) => { const table = document.querySelector('#sphinx-myst-preview-content table[data-sphinx-source-line=\"' + handle.dataset.okfRowTable + '\"]'); const row = table.rows[Number(handle.dataset.okfRow)]; const box = handle.getBoundingClientRect(); const tableBox = table.getBoundingClientRect(); const rowBox = row.getBoundingClientRect(); return box.width > 0 && box.left >= 0 && box.right <= tableBox.left + 1 && Math.abs((box.top + box.height / 2) - (rowBox.top + rowBox.height / 2)) <= 2; })";

const WHOLE_WORDS = "[...document.querySelectorAll('#sphinx-myst-preview-content table[data-okf-row-handles] :is(th, td)')].every((cell) => getComputedStyle(cell).overflowWrap === 'normal')";

export const ROW_HANDLE_ASSERTIONS: ContentAssertion[] = [
  { message: "both pipe tables offer row handles", selector: `${MAIN} table[data-okf-row-handles="true"]`, count: 2 },
  { message: "each of the seven body rows shows a handle", selector: ROW_HANDLES, count: 7, visible: true },
  { message: "the handle is the mark of the frontmatter list editor", selector: `${ROW_HANDLES}.okf-list-editor-handle`, count: 7 },
  { message: "the handles are outside the tables", selector: `${MAIN} table .okf-table-row-handle`, count: 0 },
  { message: "the header rows have no handle", selector: ROW_HANDLES, count: 7, expr: "[...document.querySelectorAll('[data-okf-row-handle-layer] .okf-table-row-handle')].every((handle) => Number(handle.dataset.okfRow) >= 1)" },
  { message: "the handle is named for assistive technology", selector: ROW_HANDLES, min: 1, attr: { name: "aria-label", value: "Move table row" } },
  { message: "every handle is left of its table, in the pane and centred on its row, never clipped", selector: ROW_HANDLES, min: 1, expr: HANDLE_GEOMETRY },
  { message: "the table that fills the column keeps its width and stays in the column", selector: `${MAIN} table[data-okf-row-handles="true"]:nth-of-type(2)`, count: 1, expr: "(() => { const column = document.querySelector('#sphinx-myst-preview-content > p').getBoundingClientRect(); const table = document.querySelectorAll('#sphinx-myst-preview-content table')[1]; const box = table.getBoundingClientRect(); return box.width >= column.width - 1 && box.left >= column.left - 1 && box.right <= column.right + 1 && table.scrollWidth <= table.clientWidth + 1; })()" },
  { message: "no word of a cell is broken", selector: `${MAIN} table[data-okf-row-handles="true"] td`, min: 1, expr: WHOLE_WORDS },
  { message: "every table is inside the pane", selector: `${MAIN} table`, insidePane: true },
];

export const NARROW_ROW_HANDLE_ASSERTIONS: ContentAssertion[] = [
  { message: "both pipe tables offer row handles", selector: `${MAIN} table[data-okf-row-handles="true"]`, count: 2 },
  { message: "each of the seven body rows shows a handle", selector: ROW_HANDLES, count: 7, visible: true },
  { message: "every handle is left of its table, in the pane and centred on its row, never clipped", selector: ROW_HANDLES, min: 1, expr: HANDLE_GEOMETRY },
  { message: "a table with no room on its left is pushed right by the handle's width", selector: `${MAIN} table[data-okf-row-handles="true"]`, count: 2, expr: "[...document.querySelectorAll('#sphinx-myst-preview-content table[data-okf-row-handles]')].every((table) => table.getBoundingClientRect().left >= 32)" },
  { message: "no word of a cell is broken", selector: `${MAIN} table[data-okf-row-handles="true"] td`, min: 1, expr: WHOLE_WORDS },
  { message: "every table is inside the pane", selector: `${MAIN} table`, insidePane: true },
];

export const ROW_DRAG_ASSERTIONS: ContentAssertion[] = [
  { message: "exactly one row is being dragged and it is dimmed", selector: `${MAIN} tr[data-okf-row-dragging="true"]`, count: 1, css: { opacity: "0.45" } },
  { message: "the row under the pointer shows the drop line below it", selector: `${MAIN} tr[data-okf-row-drop]`, count: 1, attr: { name: "data-okf-row-drop", value: "after" }, expr: "getComputedStyle(document.querySelector('#sphinx-myst-preview-content tr[data-okf-row-drop] td')).boxShadow !== 'none'" },
  { message: "the drag opened no editor", selector: "[data-sphinx-preview-block-editor]", count: 0 },
];

export const LIST_ROW_HANDLE_ASSERTIONS: ContentAssertion[] = [
  { message: "both list-tables offer row handles", selector: `${MAIN} figure table[data-okf-row-handles="true"]`, count: 2 },
  { message: "each of the five body rows shows a handle", selector: ROW_HANDLES, count: 5, visible: true },
  { message: "the handle is the mark of the frontmatter list editor", selector: `${ROW_HANDLES}.okf-list-editor-handle`, count: 5 },
  { message: "the header rows, one in the first list-table and two in the second, have no handle", selector: ROW_HANDLES, count: 5, expr: "[...document.querySelectorAll('[data-okf-row-handle-layer] .okf-table-row-handle')].every((handle) => { const table = document.querySelector('#sphinx-myst-preview-content table[data-sphinx-source-line=\"' + handle.dataset.okfRowTable + '\"]'); return Number(handle.dataset.okfRow) >= table.tHead.rows.length; })" },
  { message: "the second list-table has two header rows", selector: `${MAIN} figure table`, count: 2, expr: "document.querySelectorAll('#sphinx-myst-preview-content figure table')[1].tHead.rows.length === 2" },
  { message: "every handle is left of its table, in the pane and centred on its row, never clipped", selector: ROW_HANDLES, min: 1, expr: HANDLE_GEOMETRY },
  { message: "no word of a cell is broken", selector: `${MAIN} figure td`, min: 1, expr: WHOLE_WORDS },
  { message: "every table is inside the pane", selector: `${MAIN} table`, insidePane: true },
];

export const WIDE_ROW_HANDLE_ASSERTIONS: ContentAssertion[] = [
  { message: "the table is wider than the pane and scrolls sideways", selector: `${MAIN} table[data-okf-row-handles="true"]`, count: 1, expr: "(() => { const table = document.querySelector('#sphinx-myst-preview-content table'); table.scrollLeft = 300; return table.scrollWidth > table.clientWidth + 100 && table.scrollLeft > 0; })()" },
  { message: "each of the three body rows keeps a visible handle after the table scrolled", selector: ROW_HANDLES, count: 3, visible: true },
  { message: "every handle stays left of the table, in the pane and centred on its row, never clipped", selector: ROW_HANDLES, min: 1, expr: HANDLE_GEOMETRY },
  { message: "the handles are outside the scrolling box", selector: `${MAIN} table .okf-table-row-handle`, count: 0 },
  { message: "every table is inside the pane", selector: `${MAIN} table`, insidePane: true },
];

const BREAKOUT_TABLE = "document.querySelector('#sphinx-myst-preview-content table[data-okf-row-handles]')";

/** CR 240: a table that broke out of the margin keeps its handles on its real left edge and top. */
export const BREAKOUT_HANDLE_ASSERTIONS: ContentAssertion[] = [
  { message: "with the handles placed in edit mode, the Width button breaks the table out of the column in Auto", selector: `${MAIN} table[data-okf-row-handles="true"]`, count: 1,
    expr: `(() => { if (!document.querySelector('[data-okf-row-handle-layer] .okf-table-row-handle')) return false; const table = ${BREAKOUT_TABLE}; const before = table.getBoundingClientRect().width; const button = document.querySelector('[data-sphinx-preview-width-toggle]'); for (let click = 0; click < 3 && document.documentElement.getAttribute('data-sphinx-preview-width') !== 'auto'; click += 1) button.click(); return table.hasAttribute('data-sphinx-preview-wide') && table.getBoundingClientRect().width > before + 20; })()` },
  { message: "each of the three body rows shows a handle", selector: ROW_HANDLES, count: 3, visible: true },
  { message: "every row handle sits on the table's real left edge, centred on its row", selector: ROW_HANDLES, min: 1,
    expr: `${HANDLE_GEOMETRY} && [...document.querySelectorAll('[data-okf-row-handle-layer] .okf-table-row-handle')].every((handle) => Math.abs(handle.getBoundingClientRect().right - ${BREAKOUT_TABLE}.getBoundingClientRect().left) <= 12)` },
  { message: "each of the five columns shows a handle centred on its header cell and above the table", selector: "[data-okf-row-handle-layer] .okf-table-col-handle", count: 5, visible: true,
    expr: `(() => { const table = ${BREAKOUT_TABLE}; const top = table.getBoundingClientRect().top; return [...document.querySelectorAll('[data-okf-row-handle-layer] .okf-table-col-handle')].every((handle) => { const cell = table.rows[0].cells[Number(handle.dataset.okfCol)].getBoundingClientRect(); const box = handle.getBoundingClientRect(); return Math.abs((box.left + box.width / 2) - (cell.left + cell.width / 2)) <= 2 && box.bottom <= top + 1; }); })()` },
];

/** CR 112: the edit bar's buttons carry the slide-in tooltip, and a horizontal rule is easy to hit. */
export const EDIT_BAR_TOOLTIP_ASSERTIONS: ContentAssertion[] = [
  { message: "every button of the open edit bar carries a data-tooltip (the floating toolbar's slide-in tooltip)", selector: ".sphinx-preview-edit-palette > button", min: 5,
    expr: "[...document.querySelectorAll('.sphinx-preview-edit-palette > button')].every((button) => (button.getAttribute('data-tooltip') ?? '').length > 0)" },
  { message: "the hovered rule button shows its tooltip bubble, fully opaque, with its name", selector: ".sphinx-preview-edit-palette > button[data-edit-action=\"rule\"]", count: 1,
    expr: "(() => { const button = document.querySelector('.sphinx-preview-edit-palette > button[data-edit-action=\"rule\"]'); const bubble = getComputedStyle(button, '::after'); return bubble.opacity === '1' && bubble.visibility === 'visible' && bubble.content.includes('Horizontal rule'); })()" },
  { message: "a click 10 px above or below the line of a horizontal rule still lands on it", selector: `${MAIN} hr`, count: 1,
    expr: "[...document.querySelectorAll('#sphinx-myst-preview-content hr')].every((rule) => { const box = rule.getBoundingClientRect(); const x = box.left + box.width / 2; const y = box.top + box.height / 2; return box.height >= 24 && document.elementFromPoint(x, y - 10) === rule && document.elementFromPoint(x, y + 10) === rule; })" },
];

export const README_SHOWCASE_THREAD_ASSERTIONS: ContentAssertion[] = [
  { message: "the anchored passage of the intro paragraph is highlighted", selector: `${MAIN} mark[data-okf-comment-thread]`, count: 1, text: "plan the day, dispatch, observe and correct" },
  { message: "the open thread popover is shown, with its root comment and its reply in order", selector: POPOVER, count: 1, visible: true, text: "Marie Dubois" },
  { message: "the reply follows the root comment", selector: `${POPOVER} [data-okf-comment-body]`, count: 2,
    expr: "[...document.querySelectorAll('[data-okf-comment-popover] [data-okf-comment-body]')].map(e => e.textContent.slice(0, 5)).join('|') === 'Add a|Good '" },
  { message: "Resolve and Delete are visible", selector: `${POPOVER} [data-okf-comment-resolve], ${POPOVER} [data-okf-comment-delete]`, count: 2, visible: true },
  { message: "the reply box and its Reply button are visible", selector: `${POPOVER} [data-okf-comment-reply-input], ${POPOVER} [data-okf-comment-reply-send]`, count: 2, visible: true },
  { message: "the popover stays inside the pane", selector: POPOVER, insidePane: true },
];
