---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-009
uuid: fdd1ee87-2d3a-4cc3-b3cf-9142710a7fb6
title: The sanitizer removes active content and keeps the rest
description: When Markdown OKF Studio sanitizes a page, Markdown OKF Studio
  SHALL remove every active element and attribute and everything outside the
  allow-list, give an image without alternative text an empty one, and cut
  over-deep nesting with a visible marker, in time linear in the page size.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-003
depends_on: []
scenarios:
- id: S1
  title: Active elements are removed with their content
- id: S2
  title: Style elements are removed
- id: S3
  title: Automatic refresh
- id: S4
  title: Event, srcdoc and style attributes
- id: S5
  title: Alternative text of an image
- id: S6
  title: Elements and attributes outside the allow-list
- id: S7
  title: Many removals and deep nesting
- id: S8
  title: Remote references of an SVG element
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/myst-patches.mjs
- src/core/render/fastMystToHtml.ts
- src/core/render/htmlWalk.ts
- src/core/render/mystNode.ts
- src/core/security/html-sanitizer.ts
- src/core/security/svgSanitizer.ts
tested_in_files:
- test/core/render/mystTreeBound.test.ts
- test/security/html-policy.test.ts
- test/security/renderDepth.test.ts
- test/security/trustReq.pageBuild.requirements.test.ts
- test/security/trustReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The sanitizer removes active content and keeps the rest

### Normative behavior

When Markdown OKF Studio sanitizes a page, Markdown OKF Studio SHALL remove every active element and attribute and
everything outside the allow-list, give an image without alternative text an empty one, and cut
over-deep nesting with a visible marker, in time linear in the page size.

### Scenario S1 (nominal): Active elements are removed with their content

| Input | Outcome |
| --- | --- |
| an iframe | removed with its content; the diagnostic blocked-active-element is recorded |
| an SVG foreignObject | removed with its content; the diagnostic blocked-active-element is recorded |
| an embed, an object, a form | removed with their content (the five names embed, foreignObject, form, iframe and object are covered; embed, object and form are untested) |
| an image and a link beside the iframe and the foreignObject | the image and the link stay |

### Scenario S2 (nominal): Style elements are removed

- GIVEN a page with a style element in the content
- WHEN the page is sanitized
- THEN the element is gone and the diagnostic blocked-inline-style is recorded
- GIVEN a raw table with a data-myst-table-style attribute
- WHEN the page is sanitized
- THEN the style survives only as the nonce stylesheet of SwRS-MDOKFSTUDIO-GFM-017

### Scenario S3 (boundary): Automatic refresh

| Input | Outcome |
| --- | --- |
| a meta element with http-equiv set to Refresh, with surrounding spaces | removed; the diagnostic blocked-refresh is recorded |
| a meta element whose http-equiv is refresh in any other letter case | removed |
| a meta element that sets the viewport | stays |

### Scenario S4 (refusal): Event, srcdoc and style attributes

| Input | Outcome |
| --- | --- |
| onload on the body | the attribute is removed |
| onclick on an image | the attribute is removed |
| style color red on a paragraph | the attribute is removed |
| srcdoc on an element | the attribute is removed |
| the style of a span, the table style attribute | not removed here; handled by SwRS-MDOKFSTUDIO-MDEXT-004 and SwRS-MDOKFSTUDIO-GFM-017 |

The diagnostic blocked-event-attribute is recorded for each removal.

### Scenario S5 (boundary): Alternative text of an image

| Input | Outcome |
| --- | --- |
| an img element with no alt attribute | it carries alt with an empty value |
| an img element with alt set to image | the alt text is kept |

### Scenario S6 (refusal): Elements and attributes outside the allow-list

| Input | Outcome |
| --- | --- |
| a page with a base element | removed; the diagnostic blocked-element is recorded |
| a link element that is not a stylesheet, a template, a dialog, an element of an unknown name | removed with their content; the diagnostic blocked-element is recorded |
| a paragraph with a data-example attribute, an image with a ping or formaction attribute | the attribute is removed; the diagnostic blocked-attribute is recorded |
| a paragraph with a class, an aria-label, a data-line or a data-okf-color attribute | the attribute stays |

The list holds the elements and attributes the supported rendering needs: the HTML text, list, table, media and form elements, the basic SVG and MathML elements, the aria-* attributes and the data attributes written by the renderer (data-line, data-end-line, data-line-number, data-footnote*, data-plantuml-* and the prefixes data-sphinx-, data-okf- and data-myst-).

### Scenario S7 (boundary): Many removals and deep nesting

| Input | Outcome |
| --- | --- |
| 50 000 sibling elements of an unknown name | all removed, each with the diagnostic blocked-element, in well under a second |
| Nesting of 10 000 levels | no error; content deeper than 256 levels is replaced by a visible marker and the diagnostic truncated-depth is recorded |
| a Markdown document of 16 000 lines of unclosed `<div>`, `<span>` or `<details>`, or of 2 000 `:::{note}` lines | the render completes; content deeper than 256 levels is replaced by the marker, with truncated-depth |
| a Markdown document whose tree is deeper than the renderer keeps | the render completes; content deeper than 256 levels is replaced by the marker, with truncated-depth |
| a Markdown document of 16 000 lines of unclosed `<p>` | the render completes and the text is shown: an HTML parser closes an open paragraph at the next one |

### Scenario S8 (refusal): Remote references of an SVG element

| Input | Outcome |
| --- | --- |
| `fill`, `stroke`, `clip-path` or `mask` on an SVG element with a `url()` that is not `url(#id)`, a scheme or a CSS escape | the attribute is removed; the diagnostic blocked-attribute is recorded |
| `fill`, `stroke`, `clip-path` or `mask` with `url(#id)`, a colour, a theme variable or a keyword | the attribute stays |
| `href` or `xlink:href` on an SVG `image` or `use` with an `http:`, `https:`, `mailto:` or `xmpp:` address | the attribute is removed and not kept as a navigation; the diagnostic blocked-resource is recorded |
| the address of an SVG link | kept, under SwRS-MDOKFSTUDIO-TRUST-010 |

### Verification notes

- Method: Unit test test/security/html-policy.test.ts (an SVG fill, stroke, clip-path or mask keeps a url() only when it names an id of the page; an SVG image or use loses a remote href or xlink:href, which is not kept as a navigation; an SVG link keeps its remote address) covers the Remote references of an SVG element scenario.
- Method: Unit test test/security/html-policy.test.ts (rewrites local resources and removes active HTML content; removes refresh metadata with surrounding whitespace; rewrites sanitized table styles into a nonce-bearing stylesheet; keeps deferred relative navigation inert and host-routable; reduced previews remove external scripts while retaining contained media) covers the iframe and foreignObject with their neighbours, the refresh with spaces, the event handlers, the style of a paragraph, the empty alt and the kept alt. The removal test asserts blocked-inline-script for the SVG script and blocked-active-element with its message for the foreignObject and the iframe.
- Method: Unit test test/security/trustReq.requirements.test.ts (the sanitizer removes style elements and records blocked-inline-style; the sanitizer keeps only listed elements and attributes; the sanitizer reports a removed element and a removed attribute) covers the style element and the elements and attributes outside the allow-list (a base element, a link, a template, a dialog, an unknown element, a data-example, ping and formaction attribute are removed, class and aria-label stay). The table-style branch (data-myst-table-style) is covered by the tests of SwRS-MDOKFSTUDIO-GFM-017.
- Method: Unit test test/security/trustReq.requirements.test.ts (an automatic refresh is removed in any letter case and the viewport meta stays; event, srcdoc and style attributes are removed and each removal is recorded; an image without an alternative text gets an empty one, an existing one is kept) checks the Automatic refresh, Event, srcdoc and style attributes and Alternative text of an image scenarios.
- Method: Unit test test/security/trustReq.pageBuild.requirements.test.ts (an embed, an object and a form are removed with their content and each records blocked-active-element) covers embed, object and form, with their content and the message of each removal.
- Method: Unit test test/security/renderDepth.test.ts renders the Markdown inputs of the Many removals and deep nesting scenario and then sanitizes them; it also renders them followed by tables, diagrams and the other constructs that have a pass of their own.
- Method: Unit test test/core/render/mystTreeBound.test.ts gives the parser tokens built in code, nested far deeper than the renderer keeps, and checks that the tree is bounded before it is read (the row of the deeper tree; the cut and its marker are those of the other rows).
- Criteria: No element of the removed names remains in the sanitized page, no meta refresh remains, and no element keeps an on* attribute, srcdoc or a style attribute, except the data-okf values of SwRS-MDOKFSTUDIO-MDEXT-004. No style element written by the document remains; the stylesheet the extension appends has the page nonce. Every img of the sanitized page has an alt attribute. The code blocked-event-attribute is also recorded when a plain style attribute is removed; a colour span style that is cleaned records removed-unsafe-style instead (visible to the test hook only). An element or attribute is removed or rewritten only by a rule of SwRS-MDOKFSTUDIO-TRUST-005, SwRS-MDOKFSTUDIO-TRUST-008 or SwRS-MDOKFSTUDIO-TRUST-010, or by SwRS-MDOKFSTUDIO-GFM-017, SwRS-MDOKFSTUDIO-MDEXT-004 or SwRS-MDOKFSTUDIO-PREVIEW-022.
- Criteria: The active elements are embed, foreignObject, form, iframe, object and style, and a meta element whose http-equiv is refresh. The active attributes are every attribute whose name starts with on, srcdoc and style, except the style of a span and the table style attribute that other rules handle.
- Criteria: Content nested deeper than 256 levels is cut with a visible marker.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-012: raw HTML outside the subset is dropped, except nine tags (title, textarea, style, xmp, iframe, noembed, noframes, script, plaintext) that are shown as text
- SwRS-MDOKFSTUDIO-GFM-017: raw HTML tables are rebuilt from an allow-list and keep a sanitised subset of styles
- SwRS-MDOKFSTUDIO-MDEXT-004: colour spans keep safe colours only, and a removed span style records a diagnostic
- SwRS-MDOKFSTUDIO-PREVIEW-022: the auto width rules also rewrite attributes

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
<!-- okf:links:end -->
