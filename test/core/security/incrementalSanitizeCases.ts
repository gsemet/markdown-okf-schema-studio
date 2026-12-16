/**
 * The Markdown cases of the incremental sanitization corpus: ordinary content, hostile content that
 * the renderer lets through and hostile content it keeps out, each placed in a long document.
 *
 * `incremental`: whether the per-chunk path must be taken for a document that holds the block (it
 * returns nothing when a chunk holds a document-level tag or a table style, and the page is then
 * sanitized whole). `cached`: whether the chunk that holds the block may be served from the cache
 * (a chunk that has a security diagnostic, a refused resource or a stylesheet is never cached).
 */

export interface MarkdownCase {
  readonly name: string;
  readonly block: string;
  readonly incremental: boolean;
  readonly cached: boolean;
}

/** The images the policy of the corpus lets through (the others are refused). */
export const ALLOWED_IMAGES = ["pic.png", "images/photo.png"];

export const ORDINARY_CASES: readonly MarkdownCase[] = [
  // The reference constructs read per chunk (CR 614, step 1): the label and its reference are in one chunk.
  {
    name: "a labelled heading and its ref role",
    block: "(sanitized-target)=\n### Sanitized target\n\nSee {ref}`sanitized-target`.",
    incremental: true,
    cached: true,
  },
  {
    name: "a named figure and its numref role",
    block: ":::{figure} pic.png\n:name: sanitized-figure\n\nA numbered figure.\n:::\n\nSee {numref}`sanitized-figure`.",
    incremental: true,
    cached: true,
  },
  {
    name: "a labelled equation and its eq role",
    block: "$$\nx = 1\n$$\n:label: sanitized-equation\n\nSee {eq}`sanitized-equation`.",
    incremental: true,
    cached: true,
  },
  {
    name: "a link definition and its use",
    block: "See the [sanitized definition][sanitized-definition].\n\n[sanitized-definition]: https://example.org/sanitized \"A title\"",
    incremental: true,
    cached: true,
  },
  {
    name: "tabs",
    block: "::::{tab-set}\n:::{tab-item} One\nFirst tab.\n:::\n:::{tab-item} Two\nSecond tab.\n:::\n::::",
    incremental: true,
    cached: true,
  },
  {
    name: "radio group",
    block: "- ( ) first choice\n- (x) second choice\n- ( ) third choice",
    incremental: true,
    cached: true,
  },
  {
    name: "checkboxes",
    block: "- [ ] open task\n- [x] done task\n- [ ] another open task",
    incremental: true,
    cached: true,
  },
  {
    name: "inline and display math",
    block: "Inline $\\frac{a}{b} + \\sqrt{x}$ and display:\n\n$$\n\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}\n$$",
    incremental: true,
    cached: true,
  },
  {
    name: "table",
    block: "| Name | Value |\n| :--- | ---: |\n| alpha | 1 |\n| beta | 2 |",
    incremental: true,
    cached: true,
  },
  {
    name: "code blocks",
    block: "```python\nprint('hello')\n```\n\n```{code-block} ts\n:linenos:\nconst a = 1;\n```",
    incremental: true,
    cached: true,
  },
  {
    name: "diagrams",
    block: "```mermaid\ngraph TD\n  A --> B\n```",
    incremental: true,
    cached: true,
  },
  {
    name: "allowed images",
    block: "![a picture](pic.png)\n\n![a photo](images/photo.png)",
    incremental: true,
    cached: true,
  },
  {
    name: "links",
    block: "[anchor](#an-anchor), [relative](other.md), [[My Note]], [web](https://example.com/a?b=c), [mail](mailto:a@b.c)",
    incremental: true,
    cached: true,
  },
  {
    name: "comment thread",
    block: "<!-- COMMENT:t_1a2b3c4d:start -->a commented passage<!-- COMMENT:t_1a2b3c4d:end -->\n\n"
      + "<!-- COMMENT:t_1a2b3c4d:thread\n<comment id=\"c_5e6f7a8b\" name=\"Ada\" date=\"2026-12-03T13:00:00.000Z\">\nthe message\n</comment>\n-->",
    incremental: true,
    cached: true,
  },
  {
    name: "admonition and quote",
    block: "```{note}\nA note with **bold**.\n```\n\n> [!WARNING]\n> A GitHub alert.\n\n> a quote",
    incremental: true,
    cached: true,
  },
  {
    name: "raw HTML that is kept",
    block: "<details>\n<summary>More</summary>\n\nHidden *text*.\n\n</details>\n\n<div align=\"center\">\n\nCentred.\n\n</div>",
    incremental: true,
    cached: true,
  },
  {
    name: "grid cards",
    block: "::::{grid} 2\n:::{grid-item-card} Title one\nBody one.\n:::\n:::{grid-item-card} Title two\nBody two.\n:::\n::::",
    incremental: true,
    cached: true,
  },
];

export const HOSTILE_CASES: readonly MarkdownCase[] = [
  {
    name: "event handler on an image",
    block: "<img src=\"pic.png\" onerror=\"alert(1)\" onload=\"alert(2)\">",
    incremental: true,
    cached: true,
  },
  {
    name: "javascript link in raw HTML",
    block: "<a href=\"javascript:alert(1)\">js</a> and <a href=\" JaVaScRiPt:alert(2)\">js2</a>",
    incremental: true,
    cached: true,
  },
  {
    name: "javascript link in Markdown",
    block: "[click](javascript:alert(1)) and [data](data:text/html;base64,AAAA) and [file](file:///etc/passwd)",
    incremental: true,
    cached: true,
  },
  {
    name: "refused images",
    block: "![x](missing.png)\n\n![y](https://example.com/y.png)\n\n![z](../../outside.png)",
    incremental: true,
    cached: false,
  },
  {
    name: "inline SVG with an event handler and a foreign object",
    block: "<svg onload=\"alert(1)\" viewBox=\"0 0 10 10\"><g><foreignObject>bad</foreignObject><rect width=\"3\" height=\"3\" onclick=\"x()\"/></g></svg>",
    incremental: true,
    cached: true,
  },
  {
    name: "iframe, object and form",
    block: "<iframe src=\"https://evil.example\">frame text</iframe>\n\n<object data=\"x.swf\"></object>\n\n<form action=\"/x\"><input name=\"a\"></form>",
    incremental: true,
    cached: true,
  },
  {
    name: "unknown element and unsafe attributes",
    block: "<unknown-tag onclick=\"x()\" style=\"position:fixed\" class=\"evil\" id=\"x\">kept text</unknown-tag>",
    incremental: true,
    cached: true,
  },
  {
    name: "script element",
    block: "<script>alert(1)</script>",
    incremental: true,
    cached: true,
  },
  {
    name: "style element",
    block: "<style>body { display: none }</style>",
    incremental: true,
    cached: true,
  },
  {
    name: "linked stylesheet",
    block: "<link rel=\"stylesheet\" href=\"theme.css\">",
    incremental: true,
    cached: true,
  },
  {
    name: "meta refresh",
    block: "<meta http-equiv=\"refresh\" content=\"0;url=https://evil.example\">",
    incremental: true,
    cached: true,
  },
];
