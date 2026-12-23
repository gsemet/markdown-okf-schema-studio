---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-012
uuid: a9f9569e-ed65-496f-b34c-85ea4e039f07
title: README-style HTML renders like GitHub and drops what is unsafe
description: When a document holds README-style HTML, Markdown OKF Studio SHALL
  render its allowed elements like GitHub, key caps included, keep Markdown
  after a blank line inside an HTML block rendered, and show the title,
  textarea, style, xmp, iframe, noembed, noframes, script and plaintext tags as
  text, and omit every event handler and other raw HTML outside the allow-list.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
- StRS-MDOKFSTUDIO-GFM-003
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-070
scenarios:
- id: S1
  title: README header
- id: S2
  title: Elements kept
- id: S3
  title: The allow-list of tags
- id: S5
  title: Kbd renders as a key cap
- id: S6
  title: Kbd with attributes
- id: S7
  title: Nothing active survives
- id: S8
  title: A comment cannot close itself
- id: S9
  title: Long runs and many unclosed elements
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/htmlBlockStyles.ts
- src/core/render/disallowedHtml.ts
- src/core/render/fastMystToHtml.ts
- src/core/render/mystBlockTransforms.ts
- src/core/render/mystRawHtml.ts
- src/core/render/mystRenderer.ts
tested_in_files:
- test/core/render/disallowedHtml.test.ts
- test/core/render/linearScans.test.ts
- test/core/render/mystPaletteRendering.test.ts
- test/core/render/mystRawHtml.test.ts
- test/core/render/renderReq.gfm.requirements.test.ts
- test/core/render/renderReq.renderingCore.requirements.test.ts
- test/core/render/scanEquivalence.test.ts
- test/host-web/commentEscapeInChromium.test.ts
- test/integration/readmeHtmlWindow.ts
- test/page/commentEscapeInChromium.test.ts
- test/security/mystCommentEscape.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## README-style HTML renders like GitHub and drops what is unsafe

### Normative behavior

When a document holds README-style HTML, Markdown OKF Studio SHALL render its allowed elements like
GitHub, collapsible sections and key caps included, keep Markdown after a blank line inside an HTML
block rendered, and show the title, textarea, style, xmp, iframe, noembed, noframes, script and plaintext tags as text, and omit every event handler and other raw HTML outside the allow-list.

### Scenario S1 (nominal): README header

- GIVEN a document whose first block is &lt;div align="center"&gt;, then after a blank line an &lt;img src width height alt&gt;, a Markdown heading and a Markdown badge row, then &lt;/div&gt;
- WHEN the document is rendered
- THEN the preview holds one `div` with `align="center"` whose content is the image at its width and height, the heading and the badge row, each Markdown block rendered as Markdown

### Scenario S2 (nominal): Elements kept

| Source | Rendered as |
| --- | --- |
| &lt;p align="center"&gt; | a `p` with `align` center (also left, right, justify) |
| `<br>`, `<sub>`, `<sup>`, `<kbd>` | the same element |
| &lt;a href&gt;&lt;img&gt;&lt;/a&gt; | a link around the image |
| &lt;picture&gt; with &lt;source media="(prefers-color-scheme: dark)" srcset&gt; and a fallback &lt;img&gt; | the dark image in a dark preview, the fallback image otherwise, following the preview theme and not the system |
| &lt;details&gt; (optionally `open`) with a plain &lt;summary&gt;, in one block or as a head block, the Markdown between and a closing &lt;/details&gt; block | a collapsible section, open when the attribute is set, with the summary as its title and the body rendered; an empty summary reads Details |
| a &lt;summary&gt; holding markup | not recognised |

### Scenario S3 (nominal): The allow-list of tags

| Kind | Tags kept (attributes are kept per tag from a fixed list) |
| --- | --- |
| block | div, p, center, blockquote, ul, ol, li, dl, dt, dd, details, summary, figure, figcaption, hr, h1 to h6 |
| inline | span, br, img, a, picture, source, sub, sup, b, i, em, strong, u, s, del, ins, small, kbd, code, mark |
| shown as text (the tag, and the text between the tags, is written on the page) | title, textarea, style, xmp, iframe, noembed, noframes, script, plaintext |
| dropped with their content | object, embed, noscript, template, svg, math, frameset, applet |

### Scenario S5 (nominal): Kbd renders as a key cap

| Input | Outcome |
| --- | --- |
| the text 'Press' followed by a kbd element containing Ctrl | a kbd element with the key text is present |
| a kbd block holding Ctrl | a key element shows |
| a kbd element beside an unsupported tag | kbd is kept and the unsupported tag is absent |

### Scenario S6 (refusal): Kbd with attributes

- GIVEN a kbd element with an onclick attribute
- WHEN the preview is rendered
- THEN no attributed kbd element is rendered

### Scenario S7 (refusal): Nothing active survives

- GIVEN raw HTML with &lt;script&gt;, &lt;iframe&gt;, an `onclick` or `onerror` attribute, a `style` or `class` attribute, a `javascript:` link or an unknown element
- WHEN the document is rendered
- THEN the script and iframe tags are shown as text, the unknown elements are dropped and no script element, event handler, style, class or script URL reaches the page; the sanitizer allows no attribute it did not already allow

| Input | Outcome |
| --- | --- |
| a div block with text and an inline marquee element | the elements are absent from the HTML |
| a raw iframe block | its tags are shown as text and no iframe element exists |
| the nine disallowed tags alone in a block, in a sentence, in a details element, in an included file, unclosed, in mixed case, with attributes, or nested | the tags are shown as text and the page holds no such element; an unclosed tag does not drop the text after it |
| one of the nine tags inside a raw block of `object`, `embed`, `noscript`, `template`, `math`, `frameset` or `applet`, which is removed with its content | the tag and its content go with the block, and the text after the block stays |
| one of the nine tags inside an `svg` block, which is an SVG picture | the picture holds no such element; the text of a `title` stays as the title that names the picture |
| one of the nine tags inside an `svg` block cut by a blank line (`<svg>`, a blank line, the tag, a blank line, `</svg>`) | an `svg` element is in the page; the nine tags are removed and not shown as text, and the text between them stays only for `title` |
| one of the nine tags inside an element of `object`, `embed`, `noscript`, `template`, `math`, `frameset` or `applet` written in a sentence or as a raw block cut by a blank line, or inside an `svg` element written in a sentence | the container's tags go; the nine tags and the text between them are shown as text, and the page holds no such element and no container element (a limit: the container's content is not removed in these forms) |

### Scenario S8 (refusal): A comment cannot close itself

- GIVEN a `%` comment line whose text closes the comment and holds markup: a script, an event handler, an iframe, a link with a `javascript:` address, an attribute of the Studio, or an element that swallows the text after it (textarea, plaintext)
- WHEN the document is rendered
- THEN the comment text is absent from the page, whatever it holds: no element, attribute or text comes from it, in the HTML the renderer writes, in the page the sanitizer keeps (whole or in chunks) and in the page Chromium shows; the text after the comment is shown

| Input | Outcome |
| --- | --- |
| a comment text with `-->`, `--!>`, a leading `>` or `->`, a trailing `<!-`, or an inner `<!--` | the renderer writes the whole text inside one comment: the `<` and `>` of each such sequence are written as character references, as the stock MyST writer does |
| the same lines in a document long enough to be cut in chunks | the page the chunked sanitizer builds equals the page the whole-page sanitizer builds, or the document goes to the whole-page sanitizer |

### Scenario S9 (boundary): Long runs and many unclosed elements

- GIVEN `<details>` followed by a long run of spaces, `<div ` many times in one HTML block, or many `<details>`, `<kbd>` or colour `<span>` blocks never closed, too few to reach the stack limit of the known issues
- WHEN the preview renders the document
- THEN the document is read in time proportional to the text, and a block never closed wraps nothing

### Verification notes

- Method: test/core/render/mystRawHtml.test.ts (structure, Markdown inside an HTML block, source lines, picture themes, refusals), test/core/preview/previewStyles.test.ts (align, theme and edit-mode frame rules).
- Method: test/core/render/mystPaletteRendering.test.ts (details with summary, empty summary, kbd; the unit test "a collapsible section inserted by the edition palette renders as details with a summary"), test/core/render/renderReq.gfm.requirements.test.ts (a div block and an inline marquee element are absent while kbd stays), test/core/render/renderReq.renderingCore.requirements.test.ts (a raw iframe block is dropped and a raw kbd kept). Untested: a kbd with attributes, a lone img and context tags.
- Method: test/core/render/disallowedHtml.test.ts (the nine tags in each place, the export, the incremental update and the time limit of 100 000 unclosed tags; the nine tags inside a removed raw block and inside an SVG picture). The limit of the last row of the table (one of the nine tags inside a removed container written in a sentence or cut by a blank line, shown as text with the text between the tags) is pinned for each of the seven containers in both forms and for `svg` in a sentence; the blank-line form of an `svg` block is pinned as an SVG picture.
- Method: test/security/mystCommentEscape.test.ts (fourteen hostile comment texts, in a small document and in the middle of a chunked one, wall by wall: the renderer's HTML, the sanitized page, the chunked page against the whole page), test/page/commentEscapeInChromium.test.ts and test/host-web/commentEscapeInChromium.test.ts (the page of the VS Code webview with its policy, and the web host: no dialog, no page error, no element from the comments, the paragraphs after them shown), test/core/render/fastMystToHtml.test.ts (the fast writer writes the comments as the stock writer does).
- Method: real-window scenario test/integration/readmeHtmlWindow.ts (the painted layout in read mode, the titles in edit mode, a click that edits the block source).
- Method: test/core/render/linearScans.test.ts (scenario S9)
- Criteria: the rendered tree and CSS match the table above, no unsafe attribute or element survives, and the painted page shows a centred image and heading.
- README-style HTML: div and p with align, br, img with width, height and alt, a around img, picture with colour-scheme sources, sub, sup and kbd; a details element with an optional open attribute and a plain summary element is a collapsible section, and a kbd element without attributes is a key cap.

### Known issues

- Known issue: many inline tags in one paragraph, such as `<span>`, `<kbd>`, `<details>` or `<b>`,
  take time quadratic in their number in the Markdown parser when they are closed, with or without
  attributes, or never closed and with attributes. On Node 24, Windows: 2,000 colour spans, closed
  or not, take about 1 to 2 seconds and 4,000 closed ones about 6; 2,000 `<details open>` or
  `<kbd class="k">` never closed take about 0.5 seconds; 4,000 closed `<span>` or `<kbd>` without
  attributes take about 2 seconds. `<a>` tags stay fast.
- Known issue: about 2,300 `<details>`, `<kbd>` or `<span>` elements never closed, as separate
  blocks, as lines of one HTML block or in one paragraph, can make the render fail with "Maximum call
  stack size exceeded". The number that fails grows with the stack left (between about 2,300 and
  4,500 on Node 24, Windows).

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-002: the source lines of a block, which the HTML block shares.
- SwRS-MDOKFSTUDIO-GFM-017: raw HTML tables, which keep their own path.
- SwRS-MDOKFSTUDIO-MDEXT-004: colour spans, which keep their own path.
- SwRS-MDOKFSTUDIO-REVIEW-003: the literal-tag title of a comment block in edit mode.
- SwRS-MDOKFSTUDIO-PREVIEW-070: the literal-tag title of an HTML block in edit mode, split from this requirement.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-070](SwRS-MDOKFSTUDIO-PREVIEW-070.md): An HTML block shows its literal opening tag in edit mode
<!-- okf:links:end -->
